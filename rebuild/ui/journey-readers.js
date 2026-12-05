 


(function () {
  'use strict';
  const shell = document.getElementById('game-shell'), root = document.documentElement;
  if (!shell) return;
  function fit() {
    const zoom = Math.max(1, Math.min(2, shell.getBoundingClientRect().width / 1280));
    root.style.setProperty('--reader-zoom', zoom.toFixed(4));
    root.classList.toggle('reader-zoomed', zoom > 1.01);
  }
  fit();
  addEventListener('resize', fit);
  if (window.ResizeObserver) new ResizeObserver(fit).observe(shell);
})();
