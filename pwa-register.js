(function () {
  'use strict';

  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;

  window.addEventListener('load', function () {
    navigator.serviceWorker.register('../service-worker.js', { scope: '../' })
      .catch(function (error) {
        console.error('Reniscanner: service worker gagal didaftarkan.', error);
      });
  });
})();
