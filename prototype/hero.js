/* ALA homepage film playback and seven-link navigation. */
(() => {
  const home = document.getElementById('prototype-hero');
  if (!home) return;
  const header = home.querySelector('[data-restore-header]');
  if (window.location.protocol === 'file:') {
    for (const link of header.querySelectorAll('a[href]')) {
      if (link.protocol === 'file:' && link.pathname.endsWith('/')) link.pathname += 'index.html';
    }
  }
  const masthead = home.querySelector('[data-hero-masthead]');
  const stage = masthead?.querySelector('[data-hero-stage]');
  const visual = stage?.querySelector('[data-hero-visual]');
  if (stage && visual) {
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
    const setMobileMenu = open => {
      header.toggleAttribute('data-mobile-open', open);
      nav.inert = mobile && !open;
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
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

    nav.addEventListener('click', event => {
      if (event.target.closest('a')) setMobileMenu(false);
    });

    document.addEventListener('pointerdown', event => {
      if (!header.contains(event.target) && header.hasAttribute('data-mobile-open')) {
        setMobileMenu(false);
      }
    });

    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (header.hasAttribute('data-mobile-open')) {
        event.preventDefault();
        setMobileMenu(false);
        menuToggle.focus();
      }
    });

    header.setAttribute('data-nav-ready', '');
    window.addEventListener('resize', syncBreakpoint, { passive: true });
    syncBreakpoint();
  }
})();
