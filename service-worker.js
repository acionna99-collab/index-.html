'use strict';

var CACHE_PREFIX = 'reniscanner-pwa-';
var CACHE_VERSION = 'v4';
var APP_CACHE = CACHE_PREFIX + CACHE_VERSION + '-app';
var RUNTIME_CACHE = CACHE_PREFIX + CACHE_VERSION + '-runtime';
var PDF_LIBRARY_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
var APP_FILES = [
  './manifest.webmanifest',
  './reniscanner.js',
  './pwa-register.js',
  './logo_reniscanner/screen.jpeg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './reniscanner_pemindai_dokumen/code.html',
  './reniscanner_riwayat_dokumen/code.html',
  './reniscanner_detail_dokumen/code.html',
  './reniscanner_mobile_pemindai/code.html',
  './reniscanner_mobile_riwayat/code.html',
  './reniscanner_panduan_instalasi/code.html'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(function (cache) {
        var requests = APP_FILES.map(function (file) {
          return new Request(file, { cache: 'reload' });
        });
        return cache.addAll(requests);
      })
      .then(function () {
        return caches.open(RUNTIME_CACHE).then(function (cache) {
          return fetch(PDF_LIBRARY_URL, { mode: 'no-cors' }).then(function (response) {
            return cache.put(PDF_LIBRARY_URL, response);
          }).catch(function (error) {
            console.warn('Reniscanner: pustaka PDF tidak dapat disimpan untuk penggunaan offline.', error);
          });
        });
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf(CACHE_PREFIX) === 0 && key !== APP_CACHE && key !== RUNTIME_CACHE) {
          return caches.delete(key);
        }
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(function (cache) {
        return cache.match(request).then(function (cached) {
          var networkRequest = fetch(request).then(function (response) {
            if (response.ok || response.type === 'opaque') {
              cache.put(request, response.clone());
            }
            return response;
          });
          return cached || networkRequest;
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (response.ok && requestUrl.origin === self.location.origin) {
          return caches.open(RUNTIME_CACHE).then(function (cache) {
            cache.put(request, response.clone());
            return response;
          });
        }
        return response;
      }).catch(function (error) {
        if (request.mode === 'navigate') {
          return caches.match('./reniscanner_pemindai_dokumen/code.html');
        }
        throw error;
      });
    })
  );
});
