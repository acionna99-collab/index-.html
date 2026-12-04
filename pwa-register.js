(function () {
  'use strict';

  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;

  window.addEventListener('load', function () {
    navigator.serviceWorker.register('../service-worker.js', { scope: '../' })
      .then(function (registration) {
        var hadController = !!navigator.serviceWorker.controller;
        var reloading = false;

        navigator.serviceWorker.addEventListener('controllerchange', function () {
          if (!hadController || reloading) return;
          reloading = true;
          window.location.reload();
        });

        function checkForUpdates() {
          if (document.visibilityState !== 'visible') return;
          registration.update().catch(function (error) {
            console.error('Reniscanner: pemeriksaan pembaruan gagal.', error);
          });
        }

        checkForUpdates();
        window.setInterval(checkForUpdates, 60 * 60 * 1000);
        document.addEventListener('visibilitychange', checkForUpdates);
      })
      .catch(function (error) {
        console.error('Reniscanner: service worker gagal didaftarkan.', error);
      });
  });
})();
