(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scrollBehavior = () => reducedMotion.matches ? 'instant' : 'smooth';

  const legacySections = new Map(Object.entries({
    'ala-content': 'tech-content',
    contenido: 'tech-content',
    credito: 'tech-content',
    requisitos: 'tech-producto',
    'como-solicitar': 'tech-producto',
    'como-funciona': 'tech-producto',
    costos: 'tech-costos',
    pagos: 'tech-pagos',
    ayuda: 'tech-ayuda',
    seguridad: 'tech-seguridad',
    educacion: 'tech-educacion',
    'more-articles': 'tech-educacion',
    descargar: 'tech-descargar',
    'documentos-legales': 'tech-legal',
    'informacion-legal': 'tech-legal',
    'finance-main': 'tech-content',
    'finance-beneficios': 'tech-producto',
    'finance-requisitos': 'tech-producto',
    'finance-costos': 'tech-costos',
    'finance-articulos': 'tech-educacion',
    'finance-seguridad': 'tech-seguridad',
    'finance-pagos': 'tech-pagos',
    'finance-ayuda': 'tech-ayuda',
    'finance-descarga': 'tech-descargar',
    'finance-legal': 'tech-legal',
  }));
  const scrollToLegacySection = behavior => {
    const target = legacySections.get(window.location.hash.slice(1));
    if (target) document.getElementById(target)?.scrollIntoView({ behavior });
  };
  window.addEventListener('load', () => scrollToLegacySection('instant'), { once: true });
  window.addEventListener('hashchange', () => scrollToLegacySection(scrollBehavior()));

  const header = document.querySelector('[data-restore-header]');
  const masthead = document.querySelector('[data-hero-masthead]');
  const stage = masthead?.querySelector('[data-hero-stage]');
  const visual = stage?.querySelector('[data-hero-visual]');
  if (stage && visual) {
    const home = masthead.closest('#tech');
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 360px)');
    const narrow = window.matchMedia('(max-width: 670px)');
    const film = visual.querySelector('[data-hero-film]');
    const filmContext = film?.getContext('2d', { alpha: false });
    const cuts = [...visual.querySelectorAll('picture [data-cut]')].map(element => ({
      name: element.dataset.cut,
      media: element.media ? window.matchMedia(element.media) : null,
    }));
    const mediaURL = cut => `${film.dataset.mediaRoot}/${cut}.mp4?v=${film.dataset.mediaVersion}`;
    const finalFrame = Number(film?.dataset.frames) - 1;
    const clamp = value => Math.min(1, Math.max(0, value));
    const ease = (value, start, end) => {
      const t = clamp((value - start) / (end - start));
      return t * t * (3 - 2 * t);
    };

    let geometry;
    let lastOffset;
    let frame;
    let filmNeedsPaint = false;
    let movie;
    let detail;
    let detailFailed = false;
    let filmSettleTimer;
    let requestedFrame = -1;
    let settledFrame = -1;
    let holdingAfterReversal = false;
    let playingCut;
    let unavailableCut;
    let drawnAt = -1;
    let sharp = false;
    const poster = visual.querySelector('.tech-hero-photo');

    const queuePaint = () => {
      if (!geometry || frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        paint();
      });
    };

    const available = () => {
      filmNeedsPaint = true;
      queuePaint();
    };

    // The whole stage is covered by the film after the opening expands. Count
    // both axes in device pixels: a tall Retina window crops a wide source.
    const displayCut = (portrait, viewport) => {
      const pixels = Math.max(stage.clientWidth, viewport * (portrait ? 960 / 2100 : 4402 / 1884))
        * window.devicePixelRatio;
      if (portrait) return navigator.connection?.saveData || pixels <= 640 ? 'portrait-motion' : 'portrait';
      if (navigator.connection?.saveData || pixels <= 1682) return 'wide-motion';
      return pixels <= 2560 ? 'wide' : 'wide-native';
    };

    const posterRate = () => {
      const entry = performance.getEntriesByName(poster.currentSrc, 'resource').at(-1);
      if (!entry?.transferSize || !entry.responseStart || entry.encodedBodySize < 32768) return null;
      return entry.encodedBodySize * 1000 / Math.max(1, entry.responseEnd - entry.responseStart);
    };

    const startMovie = ({cut}) => {
      // Keep the same pixel grid while scrolling and stopped. On a Retina
      // display the compact 4K encode saves bandwidth without upscaling.
      const sizes = cut.startsWith('portrait')
        ? ['portrait', 'portrait-motion'] : ['wide-native', 'wide', 'wide-motion'];
      const renditions = sizes.slice(sizes.indexOf(cut));
      if (cut === 'wide-native' && location.protocol !== 'file:' && !(posterRate() >= 4_800_000)) {
        renditions.unshift('wide-native-scrub');
      }
      const open = index => {
        const rendition = renditions[index];
        playingCut = rendition;
        movie = createHeroMedia(mediaURL(rendition), available, () => {
          if (index + 1 === renditions.length) {
            // Do not pin a still photograph for the duration of a missing film.
            unavailableCut = cut;
            resetMovie();
            measure();
            return;
          }
          // Older native players can reject the largest H.264 profile.
          movie?.dispose();
          open(index + 1);
          available();
        });
      };
      open(0);
    };

    const warmMovie = () => {
      if (movie || !geometry?.storyLength || navigator.connection?.saveData
        || document.hidden || window.location.hash || window.scrollY > geometry.top + geometry.viewport) return;
      startMovie(geometry);
    };

    const startDetail = (cut, position) => {
      detail = createHeroMedia(mediaURL(cut), available, () => {
        detail?.dispose();
        detail = undefined;
        detailFailed = true;
      }, { initialFrame: position, detailOnly: true });
    };

    const paintMovie = (offset, position) => {
      if (!geometry.storyLength) return;
      const inView = offset < geometry.runway + geometry.storyLength + geometry.viewport;
      if (inView && !movie && offset > 0) startMovie(geometry);
      if (position !== requestedFrame || !inView) {
        clearTimeout(filmSettleTimer);
        // A late frame can still be ahead of the screen when the wheel turns
        // back. Hold the last pixels until the gesture catches up or pauses.
        holdingAfterReversal = inView && drawnAt >= 0 && requestedFrame >= 0
          && Math.sign(position - requestedFrame) * (position - drawnAt) < 0;
        requestedFrame = inView ? position : -1;
        settledFrame = -1;
        if (inView && position > 0 && (holdingAfterReversal || (playingCut === 'wide-native-scrub' && !detailFailed))) {
          filmSettleTimer = setTimeout(() => {
            holdingAfterReversal = false;
            settledFrame = position;
            if (playingCut === 'wide-native-scrub' && !detailFailed && !detail) startDetail(geometry.cut, position);
            available();
          }, holdingAfterReversal ? 110 : 280);
        }
      }
      if (!inView) return;
      const motionFrame = movie?.frameAt(position, drawnAt, offset > 0);
      if (!position) {
        if (drawnAt !== -1) film.removeAttribute('data-frame-ready');
        drawnAt = -1;
        sharp = false;
        return;
      }
      if (holdingAfterReversal) return;
      const exactFrame = detail?.cachedFrame(position)
        || (settledFrame === position ? detail?.frameAt(position, drawnAt) : null);
      const native = exactFrame?.index === position;
      const ready = native ? exactFrame : motionFrame;
      if (!ready || (ready.index === drawnAt && (!native || sharp))) return;
      const { image, index } = ready;
      const width = image.displayWidth || image.videoWidth;
      const height = image.displayHeight || image.videoHeight;
      if (film.width !== width || film.height !== height) {
        film.width = width;
        film.height = height;
      }
      filmContext.drawImage(image, 0, 0, film.width, film.height);
      film.setAttribute('data-frame-ready', String(index));
      drawnAt = index;
      sharp = native;
    };

    const paint = () => {
      if (!geometry) return;
      const { runway, top, storyLength, viewport } = geometry;
      const offset = Math.min(runway + storyLength + viewport, Math.max(0, window.scrollY - top));
      if (lastOffset === offset && !filmNeedsPaint) return;
      filmNeedsPaint = false;

      const expansion = runway ? clamp(offset / runway) : 0;
      const position = storyLength ? Math.round(finalFrame * clamp((offset - runway) / storyLength)) : 0;
      paintMovie(offset, position);
      // The mask and the wheel share one reversible coordinate. The remaining
      // 25% linear component keeps the final millimetres of the mask moving.
      const expand = expansion * (1.25 - .25 * expansion);
      const displayed = Math.max(0, drawnAt);
      const leave = (offset - runway - storyLength) / viewport;
      // Hand off to the caption as the camera approaches the seated woman.
      // Use the frame on screen so pausing or reversing retraces both lines.
      const copyExit = Math.min(.28 * expansion + ease(displayed, 5, 33), 1);
      const firstLine = ease(displayed, 13, 34) * (1 - ease(leave, .24, .52));
      const secondLine = ease(displayed, 25, 48) * (1 - ease(leave, .13, .41));
      stage.style.setProperty('--hero-expand', expand);
      stage.style.setProperty('--hero-copy-exit', copyExit);
      stage.style.setProperty('--hero-camera-turn', ease(displayed, 65, 172));
      stage.style.setProperty('--hero-close-first', firstLine);
      stage.style.setProperty('--hero-close-second', secondLine);
      lastOffset = offset;

      if (offset > 8) home.removeAttribute('data-hero-enter');
    };

    const resetMovie = () => {
      clearTimeout(filmSettleTimer);
      movie?.dispose();
      detail?.dispose();
      movie = detail = playingCut = undefined;
      requestedFrame = settledFrame = drawnAt = -1;
      detailFailed = sharp = false;
      holdingAfterReversal = false;
      film?.removeAttribute('data-frame-ready');
    };

    const measure = () => {
      home.toggleAttribute('data-hero-motion', motion.matches);
      if (!motion.matches) {
        resetMovie();
        geometry = undefined;
        home.removeAttribute('data-hero-enter');
        home.removeAttribute('data-hero-scrub');
        return;
      }

      const mobile = narrow.matches;
      const artDirection = cuts.find(option => !option.media || option.media.matches)?.name;
      // A stable small viewport keeps Safari's moving toolbar out of the timeline.
      const viewport = stage.clientHeight;
      const cut = displayCut(artDirection === 'portrait', viewport);
      const playable = filmContext && finalFrame > 0 && cut !== unavailableCut;
      const runway = playable ? Math.round(viewport * (mobile ? .28 : .54)) : 0;
      const storyLength = playable
        ? Math.round(viewport * (mobile ? 1.5 : 1.72))
        : 0;
      home.toggleAttribute('data-hero-scrub', storyLength > 0);
      if (storyLength && geometry?.cut !== cut) {
        resetMovie();
      }
      // Read the original grid slot; the animated mask is a different element.
      const initial = visual.getBoundingClientRect();
      const bounds = stage.getBoundingClientRect();
      stage.style.setProperty('--hero-photo-top', `${initial.top - bounds.top}px`);
      stage.style.setProperty('--hero-photo-right', `${bounds.right - initial.right}px`);
      stage.style.setProperty('--hero-photo-bottom', `${bounds.bottom - initial.bottom}px`);
      stage.style.setProperty('--hero-photo-left', `${initial.left - bounds.left}px`);
      masthead.style.setProperty('--hero-runway', `${runway + storyLength}px`);
      geometry = { runway, viewport, cut, storyLength, top: masthead.getBoundingClientRect().top + window.scrollY };
      lastOffset = undefined;
      paint();
      if (poster?.complete && poster.naturalWidth) warmMovie();
    };

    poster?.addEventListener('load', warmMovie);
    window.addEventListener('scroll', queuePaint, { passive: true });
    window.addEventListener('resize', measure, { passive: true });
    window.addEventListener('pageshow', measure);
    motion.addEventListener('change', measure);
    cuts.forEach(cut => cut.media?.addEventListener('change', measure));
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(measure);
      observer.observe(stage);
      observer.observe(visual);
    }
    visual.querySelector('img')?.addEventListener('animationend', () =>
      home.removeAttribute('data-hero-enter'), { once: true });
    if (motion.matches && window.scrollY < 2 && !window.location.hash) {
      home.setAttribute('data-hero-enter', '');
    }
    measure();
  }

  const nav = header?.querySelector('[data-restore-nav]');
  const menuToggle = header?.querySelector('[data-mobile-menu]');
  if (nav && menuToggle) {
    let previousScroll = window.scrollY;
    let accumulatedScroll = 0;
    let mobile = false;
    window.addEventListener('scroll', () => {
      if (mobile) return;
      const currentScroll = Math.max(0, window.scrollY);
      const delta = currentScroll - previousScroll;
      previousScroll = currentScroll;
      if (currentScroll < 20) {
        header.removeAttribute('data-scroll-hidden');
        accumulatedScroll = 0;
        return;
      }
      if (header.hasAttribute('data-mobile-open')) return;
      if (Math.sign(delta) !== Math.sign(accumulatedScroll)) accumulatedScroll = 0;
      accumulatedScroll += delta;
      if (Math.abs(accumulatedScroll) < 12) return;
      header.toggleAttribute('data-scroll-hidden', accumulatedScroll > 0);
      accumulatedScroll = 0;
    }, { passive: true });
    const disclosures = [...nav.querySelectorAll('.tech-nav-disclosure')];

    const closeDisclosures = except => {
      for (const disclosure of disclosures) {
        if (disclosure !== except) disclosure.open = false;
      }
    };

    const setMobileMenu = open => {
      header.toggleAttribute('data-mobile-open', open);
      nav.inert = mobile && !open;
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
      if (!open) closeDisclosures();
    };

    const syncBreakpoint = () => {
      const nextMobile = getComputedStyle(menuToggle).display !== 'none';
      if (mobile === nextMobile) return;
      mobile = nextMobile;
      previousScroll = window.scrollY;
      accumulatedScroll = 0;
      header.removeAttribute('data-scroll-hidden');
      setMobileMenu(false);
    };

    menuToggle.addEventListener('click', () => {
      setMobileMenu(!header.hasAttribute('data-mobile-open'));
    });

    for (const disclosure of disclosures) {
      disclosure.addEventListener('toggle', () => {
        if (disclosure.open) closeDisclosures(disclosure);
      });
    }

    nav.addEventListener('click', event => {
      if (event.target.closest('a')) setMobileMenu(false);
    });

    document.addEventListener('pointerdown', event => {
      for (const disclosure of disclosures) {
        if (!disclosure.contains(event.target)) disclosure.open = false;
      }
      if (!header.contains(event.target) && header.hasAttribute('data-mobile-open')) {
        setMobileMenu(false);
      }
    });

    nav.addEventListener('focusout', event => {
      const disclosure = event.target.closest('details');
      if (disclosure && event.relatedTarget && !disclosure.contains(event.relatedTarget)) {
        disclosure.open = false;
      }
    });

    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      const openDisclosure = disclosures.find(disclosure => disclosure.open);
      if (openDisclosure) {
        event.preventDefault();
        openDisclosure.open = false;
        openDisclosure.querySelector('summary')?.focus();
      } else if (header.hasAttribute('data-mobile-open')) {
        event.preventDefault();
        setMobileMenu(false);
        menuToggle.focus();
      }
    });

    header.setAttribute('data-nav-ready', '');
    window.addEventListener('resize', syncBreakpoint, { passive: true });
    syncBreakpoint();
  }

  const initializeCarousel = carousel => {
    const track = carousel.querySelector('[data-track]');
    if (!track?.children.length) return;

    const previous = carousel.querySelector('[data-carousel-prev]');
    const next = carousel.querySelector('[data-carousel-next]');
    const indicators = [...carousel.querySelectorAll('[data-slide-to]')];
    const slides = [...track.children];
    let positions = [];
    let settledTarget = null;
    let drag = null;
    let settleTimer;
    let updateFrame;

    const measure = () => {
      const snapshot = track.scrollLeft;
      // The first card starts at the shared page inset. Treat it as scroll zero.
      const origin = slides[0].getBoundingClientRect().left + snapshot;
      const max = Math.max(0, track.scrollWidth - track.clientWidth);
      positions = slides.map(slide => Math.max(0, Math.min(max, slide.getBoundingClientRect().left - origin + snapshot)));
    };

    const nearestSlide = scroll => positions.reduce((nearest, position, index) => {
      return Math.abs(position - scroll) < Math.abs(positions[nearest] - scroll) ? index : nearest;
    }, 0);

    const paintControls = () => {
      const current = settledTarget ?? track.scrollLeft;
      previous?.setAttribute('aria-disabled', String(current <= 2));
      next?.setAttribute('aria-disabled', String(current >= positions.at(-1) - 2));

      const activeSlide = nearestSlide(current);
      for (const indicator of indicators) {
        indicator.setAttribute('aria-current', String(Number(indicator.dataset.slideTo) === activeSlide));
      }
    };

    const updateControls = () => {
      if (updateFrame !== undefined) return;
      updateFrame = requestAnimationFrame(() => {
        updateFrame = undefined;
        paintControls();
      });
    };

    const clearTarget = () => {
      settledTarget = null;
      window.clearTimeout(settleTimer);
      updateControls();
    };

    const scrollTo = position => {
      settledTarget = position;
      track.scrollTo({ left: position, behavior: scrollBehavior() });
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(clearTarget, 480);
      updateControls();
    };

    const step = direction => {
      const current = settledTarget ?? track.scrollLeft;
      const destination = direction > 0
        ? positions.find(position => position > current + 2)
        : positions.findLast(position => position < current - 2);
      if (destination !== undefined) scrollTo(destination);
    };

    previous?.addEventListener('click', () => step(-1));
    next?.addEventListener('click', () => step(1));
    for (const indicator of indicators) {
      indicator.addEventListener('click', () => {
        const destination = positions[Number(indicator.dataset.slideTo)];
        if (destination !== undefined) scrollTo(destination);
      });
    }

    track.addEventListener('keydown', event => {
      if (event.target !== track) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        step(event.key === 'ArrowRight' ? 1 : -1);
      }
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        scrollTo(event.key === 'Home' ? positions[0] : positions.at(-1));
      }
    });

    track.addEventListener('scroll', updateControls, { passive: true });
    track.addEventListener('scrollend', () => {
      if (settledTarget === null || Math.abs(settledTarget - track.scrollLeft) < 4) clearTarget();
    }, { passive: true });
    track.addEventListener('wheel', clearTarget, { passive: true });

    track.addEventListener('pointerdown', event => {
      clearTarget();
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      const control = event.target.closest('a, button, input, select, textarea');
      if (control && !control.closest('.tech-story')) return;
      drag = { id: event.pointerId, start: event.clientX, left: track.scrollLeft };
    });

    track.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      if (!(event.buttons & 1)) {
        finishDrag(event);
        return;
      }
      const offset = event.clientX - drag.start;
      if (!track.hasAttribute('data-dragging')) {
        if (Math.abs(offset) < 8) return;
        track.setAttribute('data-dragging', '');
        track.setPointerCapture(event.pointerId);
        window.getSelection()?.removeAllRanges();
      }
      event.preventDefault();
      track.scrollLeft = drag.left - offset;
    });

    function finishDrag(event) {
      if (drag?.id !== event.pointerId) return;
      drag = null;
      if (!track.hasAttribute('data-dragging')) return;
      const target = positions[nearestSlide(track.scrollLeft)];
      track.removeAttribute('data-dragging');
      if (track.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId);
      scrollTo(target);
    }

    track.addEventListener('pointerup', finishDrag);
    track.addEventListener('pointercancel', finishDrag);
    track.addEventListener('lostpointercapture', finishDrag);
    track.addEventListener('pointerleave', event => {
      if (!track.hasAttribute('data-dragging')) finishDrag(event);
    });
    track.addEventListener('dragstart', event => {
      if (drag) event.preventDefault();
    });

    const resize = () => {
      measure();
      clearTarget();
    };
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(track);
    else window.addEventListener('resize', resize, { passive: true });

    measure();
    paintControls();
  };

  document.querySelectorAll('[data-carousel]').forEach(initializeCarousel);

  document.querySelectorAll('[data-faq-tabs]').forEach((group, groupIndex) => {
    const pairs = Array.from(group.querySelectorAll('[data-faq-tab]'))
      .map(button => ({ button, panel: document.getElementById(button.getAttribute('aria-controls')) }))
      .filter(({ panel }) => panel);
    if (!pairs.length) return;

    group.setAttribute('role', 'tablist');
    for (const [index, { button, panel }] of pairs.entries()) {
      button.id ||= `restore-faq-tab-${groupIndex + 1}-${index + 1}`;
      button.setAttribute('role', 'tab');
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', button.id);
    }

    const select = current => {
      for (const { button, panel } of pairs) {
        const isSelected = button === current;
        button.setAttribute('aria-selected', String(isSelected));
        button.tabIndex = isSelected ? 0 : -1;
        panel.hidden = !isSelected;
      }
    };

    pairs.forEach(({ button }, index) => {
      button.addEventListener('click', () => select(button));
      button.addEventListener('keydown', event => {
        let target;
        if (event.key === 'ArrowLeft') target = (index + pairs.length - 1) % pairs.length;
        if (event.key === 'ArrowRight') target = (index + 1) % pairs.length;
        if (event.key === 'Home') target = 0;
        if (event.key === 'End') target = pairs.length - 1;
        if (target === undefined) return;
        event.preventDefault();
        const nextTab = pairs[target].button;
        select(nextTab);
        nextTab.focus();
      });
    });

    const initial = pairs.find(({ button }) => button.getAttribute('aria-selected') === 'true');
    select(initial?.button ?? pairs[0].button);
  });

  const downloadDialog = document.getElementById('download-dialog');
  if (typeof downloadDialog?.showModal !== 'function') return;
  let downloadTrigger;
  let backdropPointerDown = false;

  for (const trigger of document.querySelectorAll('[data-download]')) {
    trigger.addEventListener('click', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (downloadDialog.open) return;
      downloadTrigger = trigger;
      downloadDialog.showModal();
    });
  }

  for (const closeButton of downloadDialog.querySelectorAll('[data-close-dialog], .dialog-close')) {
    closeButton.addEventListener('click', () => downloadDialog.close());
  }

  const onBackdrop = event => {
    if (event.target !== downloadDialog) return false;
    const { left, top, right, bottom } = downloadDialog.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  };

  downloadDialog.addEventListener('pointerdown', event => {
    backdropPointerDown = onBackdrop(event);
  });

  downloadDialog.addEventListener('click', event => {
    if (backdropPointerDown && onBackdrop(event)) downloadDialog.close();
    backdropPointerDown = false;
  });

  downloadDialog.addEventListener('close', () => {
    backdropPointerDown = false;
    downloadTrigger?.focus({ preventScroll: true });
  });
})();
