// Opening a page from disk has no web server to resolve directory URLs.
(() => {
  if (window.location.protocol !== 'file:') return;

  for (const link of document.querySelectorAll('a[href]')) {
    if (link.protocol === 'file:' && link.host === window.location.host && link.pathname.endsWith('/')) {
      link.pathname += 'index.html';
    }
  }
})();
