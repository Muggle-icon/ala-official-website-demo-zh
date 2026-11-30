// The opening links fade with the filmed introduction and return when scrolling back.
const filmStage = document.querySelector('[data-hero-stage]');
const openingCopy = filmStage?.querySelector('.tech-hero-copy');
if (filmStage && openingCopy) {
  const syncOpening = () => {
    const animated = document.querySelector('#prototype-hero').hasAttribute('data-hero-motion');
    const fade = Number(filmStage.style.getPropertyValue('--hero-copy-exit'));
    openingCopy.inert = animated && fade >= 0.94;
  };
  const observer = new MutationObserver(syncOpening);
  observer.observe(filmStage, { attributes: true, attributeFilter: ['style'] });
  observer.observe(document.querySelector('#prototype-hero'), {
    attributes: true, attributeFilter: ['data-hero-motion']
  });
  syncOpening();
}
