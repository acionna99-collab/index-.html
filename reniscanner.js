(function () {
  'use strict';

  var HISTORY_KEY = 'reniscanner.history.v1';
  var DRAFT_KEY = 'reniscanner.draft.v1';
  var MAX_FILE_SIZE = 20 * 1024 * 1024;
  var ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  var ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
  var scanPage = document.getElementById('file-upload-input') || document.getElementById('m-file-input');
  var mobile = !!document.getElementById('m-file-input') ||
    !!document.getElementById('m-search') || !!document.getElementById('m-lib-snackbar');
  var detailPage = !!document.getElementById('detail-doc-img');
  var libraryPage = !!document.getElementById('search-docs') || !!document.getElementById('m-search');

  function readJson(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function historyItems() {
    var value = readJson(HISTORY_KEY, []);
    return Array.isArray(value) ? value : [];
  }

  function toast(message) {
    var mobileToast = mobile || !!document.getElementById('m-lib-snackbar');
    var box = document.getElementById(mobileToast ? 'm-snackbar' : 'snackbar') ||
      document.getElementById('m-lib-snackbar');
    var label = document.getElementById(mobileToast ? 'm-snackbar-text' : 'snackbar-text') ||
      document.getElementById('m-lib-snackbar-text');
    if (!box || !label) {
      box = document.createElement('div');
      label = document.createElement('span');
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      box.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:1000;background:#292929;color:white;padding:12px 20px;border-radius:999px';
      box.appendChild(label);
      document.body.appendChild(box);
    }
    label.textContent = message;
    box.hidden = false;
    clearTimeout(box._toastTimer);
    box._toastTimer = setTimeout(function () { box.hidden = true; }, 3000);
  }

  function saveDraft(draft) {
    if (!writeJson(DRAFT_KEY, draft)) {
      toast('Penyimpanan lokal penuh; dokumen tetap tersedia selama halaman terbuka.');
    }
  }

  function downloadBlob(blob, filename) {
    var link = document.createElement('a');
    var url = URL.createObjectURL(blob);
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function safeName(value) {
    return (value || 'Dokumen-' + new Date().toISOString().slice(0, 10))
      .trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-') || 'Dokumen';
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !(ALLOWED_TYPES.indexOf(file.type) !== -1 || ALLOWED_EXTENSIONS.test(file.name))) {
        reject(new Error('Format file tidak didukung. Pilih JPG, PNG, atau WEBP.'));
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        reject(new Error('Ukuran file melebihi batas 20 MB.'));
        return;
      }
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result)); };
      reader.onerror = function () { reject(new Error('File tidak dapat dibaca.')); };
      reader.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var image = new Image();
      image.onload = function () { resolve(image); };
      image.onerror = function () { reject(new Error('Gambar tidak dapat dimuat untuk diekspor.')); };
      image.src = src;
    });
  }

  function renderCanvas(page) {
    return loadImage(page.src).then(function (image) {
      var sideways = Math.abs(page.rotation || 0) % 180 === 90;
      var canvas = document.createElement('canvas');
      canvas.width = sideways ? image.naturalHeight : image.naturalWidth;
      canvas.height = sideways ? image.naturalWidth : image.naturalHeight;
      var context = canvas.getContext('2d', { willReadFrequently: true });
      context.save();
      context.translate(canvas.width / 2, canvas.height / 2);
      context.rotate((page.rotation || 0) * Math.PI / 180);
      context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
      context.restore();

      var pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      var data = pixels.data;
      for (var i = 0; i < data.length; i += 4) {
        var r = data[i], g = data[i + 1], b = data[i + 2];
        if (page.filter === 'grayscale' || page.filter === 'bw') {
          var gray = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
          if (page.filter === 'bw') gray = gray > 160 ? 255 : 0;
          data[i] = data[i + 1] = data[i + 2] = gray;
        } else if (page.filter === 'crisp') {
          data[i] = Math.max(0, Math.min(255, (r - 128) * 1.22 + 134));
          data[i + 1] = Math.max(0, Math.min(255, (g - 128) * 1.22 + 134));
          data[i + 2] = Math.max(0, Math.min(255, (b - 128) * 1.22 + 134));
        }
      }
      context.putImageData(pixels, 0, 0);
      return canvas;
    });
  }

  function dataUrl(page, mime, quality) {
    return renderCanvas(page).then(function (canvas) {
      return canvas.toDataURL(mime, quality);
    });
  }

  function loadPdfLibrary() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    if (window._reniscannerPdfPromise) return window._reniscannerPdfPromise;
    window._reniscannerPdfPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
      script.onload = function () {
        if (window.jspdf && window.jspdf.jsPDF) resolve(window.jspdf.jsPDF);
        else reject(new Error('Pustaka PDF tidak tersedia.'));
      };
      script.onerror = function () { reject(new Error('Pustaka PDF gagal dimuat. Periksa koneksi internet.')); };
      document.head.appendChild(script);
    });
    return window._reniscannerPdfPromise;
  }

  function paperDimensions(paper) {
    if (/letter/i.test(paper || '')) return [216, 279];
    if (/folio|f4/i.test(paper || '')) return [210, 330];
    return [210, 297];
  }

  function exportPdf(pages, filename, paper) {
    if (!pages.length) return Promise.reject(new Error('Belum ada halaman untuk diekspor.'));
    return loadPdfLibrary().then(function (JsPDF) {
      var dimensions = paperDimensions(paper);
      var pdf = new JsPDF({ orientation: 'portrait', unit: 'mm', format: dimensions });
      return pages.reduce(function (chain, page, index) {
        return chain.then(function () {
          return dataUrl(page, 'image/jpeg', 0.92).then(function (imageData) {
            if (index) pdf.addPage(dimensions, 'portrait');
            var image = new Image();
            image.src = imageData;
            var ratio = Math.min(dimensions[0] / image.width, dimensions[1] / image.height);
            var width = image.width * ratio, height = image.height * ratio;
            pdf.addImage(imageData, 'JPEG', (dimensions[0] - width) / 2, (dimensions[1] - height) / 2, width, height);
          });
        });
      }, Promise.resolve()).then(function () { pdf.save(filename + '.pdf'); });
    });
  }

  function filterPreview(chip, chips, selectedClass, regularClass) {
    var filter = chip.getAttribute('data-filter') || 'original';
    chips.forEach(function (item) {
      item.setAttribute('aria-pressed', item === chip ? 'true' : 'false');
      item.className = item === chip ? selectedClass : regularClass;
    });
    return filter;
  }

  function startScanner() {
    var controlsToReset = document.querySelectorAll(
      '#file-upload-input,#m-file-input,#tab-upload,#tab-camera,#m-tab-upload,#m-tab-camera,' +
      '#btn-switch-to-camera,#btn-start-camera,#btn-capture-photo,#btn-rotate-left,#btn-rotate-right,' +
      '#btn-auto-crop,#btn-download-pdf,#btn-download-image,#btn-new-scan,#m-btn-rotate,#m-btn-pdf,#m-btn-jpg,' +
      '.filter-chip,.m-filter'
    );
    Array.prototype.forEach.call(controlsToReset, function (control) {
      control.parentNode.replaceChild(control.cloneNode(true), control);
    });
    var fileInput = document.getElementById(mobile ? 'm-file-input' : 'file-upload-input');
    var image = document.getElementById(mobile ? 'm-doc-img' : 'active-doc-img');
    var empty = document.getElementById(mobile ? 'm-empty-stage' : 'empty-stage');
    var frame = document.getElementById(mobile ? 'm-doc-frame' : 'doc-frame');
    var badge = document.getElementById(mobile ? 'm-page-badge' : 'page-count-badge');
    var filterButtons = document.querySelectorAll(mobile ? '.m-filter' : '.filter-chip');
    var draft = readJson(DRAFT_KEY, { pages: [], selected: 0, name: '', paper: 'A4', format: 'JPG', filter: 'original' });
    if (!Array.isArray(draft.pages)) draft.pages = [];
    var rotationButton = document.getElementById(mobile ? 'm-btn-rotate' : 'btn-rotate-right');
    var rotateLeft = document.getElementById('btn-rotate-left');
    var rotateRight = document.getElementById('btn-rotate-right');
    var pdfButton = document.getElementById(mobile ? 'm-btn-pdf' : 'btn-download-pdf');
    var imageButton = document.getElementById(mobile ? 'm-btn-jpg' : 'btn-download-image');
    var nameInput = document.getElementById('doc-filename');
    var paperSelect = document.getElementById('paper-size');
    var formatSelect = document.getElementById('image-format');
    var pageSelector = document.getElementById('page-selector');
    if (!pageSelector && frame && frame.parentNode) {
      pageSelector = document.createElement('div');
      pageSelector.id = 'page-selector';
      pageSelector.className = 'flex items-center gap-2 overflow-x-auto';
      frame.parentNode.insertBefore(pageSelector, frame.nextSibling);
    }
    var stream = null;
    var currentPage = function () { return draft.pages[draft.selected] || null; };

    function updateView() {
      var page = currentPage();
      if (badge) badge.textContent = mobile ? draft.pages.length + ' Hal. • Siap' : draft.pages.length + (draft.pages.length === 1 ? ' Halaman' : ' Halaman');
      if (empty) empty.hidden = !!page;
      if (frame) frame.hidden = !page;
      if (pdfButton) pdfButton.disabled = !page;
      if (imageButton) imageButton.disabled = !page;
      if (rotationButton) rotationButton.disabled = !page;
      if (rotateLeft) rotateLeft.disabled = !page;
      if (rotateRight) rotateRight.disabled = !page;
      if (pageSelector) {
        pageSelector.hidden = draft.pages.length < 2;
        pageSelector.replaceChildren();
        draft.pages.forEach(function (item, index) {
          var pageButton = document.createElement('button');
          pageButton.type = 'button';
          pageButton.id = 'page-selector-' + (index + 1);
          pageButton.textContent = 'Hal. ' + (index + 1);
          pageButton.setAttribute('aria-pressed', index === draft.selected ? 'true' : 'false');
          pageButton.className = index === draft.selected
            ? 'rounded-full px-3 py-1 bg-light-secondary-container text-light-on-secondary-container'
            : 'rounded-full px-3 py-1 border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant';
          pageButton.addEventListener('click', function () {
            draft.selected = index;
            updateView();
          });
          pageSelector.appendChild(pageButton);
        });
      }
      if (!page || !image) return Promise.resolve();
      return dataUrl(page, 'image/png').then(function (preview) {
        image.src = preview;
        image.style.transform = 'none';
        image.style.filter = 'none';
        saveDraft(draft);
      }).catch(function (error) { toast(error.message); });
    }

    function addPage(src, name) {
      draft.pages.push({ src: src, name: name || 'Pindaian-Kamera', rotation: 0, filter: draft.filter || 'original' });
      draft.selected = draft.pages.length - 1;
      if (nameInput && !nameInput.value) nameInput.value = 'Dokumen-' + new Date().toISOString().slice(0, 10);
      updateView();
      saveDraft(draft);
    }

    if (fileInput) {
      fileInput.setAttribute('accept', '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp');
      if (mobile) fileInput.setAttribute('capture', 'environment');
      fileInput.addEventListener('change', function () {
        var files = Array.prototype.slice.call(fileInput.files || []);
        files.reduce(function (chain, file) {
          return chain.then(function () { return readFile(file).then(function (src) { addPage(src, file.name); }); });
        }, Promise.resolve()).then(function () {
          if (files.length) toast(files.length + (files.length === 1 ? ' foto berhasil dimuat.' : ' foto berhasil dimuat.'));
        }).catch(function (error) { toast(error.message); });
        fileInput.value = '';
      });
    }

    var dropTarget = document.querySelector('[data-component-id="cloud_upload"]') ||
      document.querySelector('[aria-label*="seret"],[class*="border-dashed"]');
    if (dropTarget && !mobile) {
      dropTarget.id = 'drop-zone';
      ['dragenter', 'dragover'].forEach(function (name) {
        dropTarget.addEventListener(name, function (event) { event.preventDefault(); });
      });
      dropTarget.addEventListener('drop', function (event) {
        event.preventDefault();
        Array.prototype.slice.call(event.dataTransfer.files || []).reduce(function (chain, file) {
          return chain.then(function () { return readFile(file).then(function (src) { addPage(src, file.name); }); });
        }, Promise.resolve()).then(function () { toast('Foto berhasil ditambahkan.'); })
          .catch(function (error) { toast(error.message); });
      });
    }

    function rotate(delta) {
      var page = currentPage();
      if (!page) return;
      page.rotation = ((page.rotation || 0) + delta + 360) % 360;
      updateView();
    }
    if (rotateLeft) rotateLeft.addEventListener('click', function () { rotate(-90); });
    if (rotateRight) rotateRight.addEventListener('click', function () { rotate(90); });
    if (rotationButton && mobile) rotationButton.addEventListener('click', function () { rotate(90); });

    filterButtons.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var filter = chip.getAttribute('data-filter');
        var selected = mobile
          ? 'm-filter shrink-0 px-4 py-2 rounded-sm bg-light-secondary-container text-light-on-secondary-container font-label text-label-md'
          : 'filter-chip inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-light-secondary-container text-light-on-secondary-container font-label text-label-md transition-colors duration-state-change ease-state-change';
        var regular = mobile
          ? 'm-filter shrink-0 px-4 py-2 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-label text-label-md'
          : 'filter-chip inline-flex items-center gap-1.5 px-4 py-2 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-surface-container';
        draft.filter = filterPreview(chip, filterButtons, selected, regular);
        if (currentPage()) {
          currentPage().filter = draft.filter;
          updateView();
        }
        saveDraft(draft);
      });
    });
    var savedFilter = currentPage() && currentPage().filter || draft.filter;
    var selectedFilterChip = Array.prototype.find.call(filterButtons, function (chip) {
      return chip.getAttribute('data-filter') === savedFilter;
    });
    if (selectedFilterChip) {
      filterPreview(
        selectedFilterChip,
        filterButtons,
        mobile
          ? 'm-filter shrink-0 px-4 py-2 rounded-sm bg-light-secondary-container text-light-on-secondary-container font-label text-label-md'
          : 'filter-chip inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-light-secondary-container text-light-on-secondary-container font-label text-label-md transition-colors duration-state-change ease-state-change',
        mobile
          ? 'm-filter shrink-0 px-4 py-2 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-label text-label-md'
          : 'filter-chip inline-flex items-center gap-1.5 px-4 py-2 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-surface-container'
      );
    }

    var autoCrop = document.getElementById('btn-auto-crop');
    if (autoCrop) autoCrop.addEventListener('click', function () {
      var page = currentPage();
      if (!page) return;
      loadImage(page.src).then(function (img) {
        var source = document.createElement('canvas');
        source.width = img.naturalWidth;
        source.height = img.naturalHeight;
        var sourceContext = source.getContext('2d', { willReadFrequently: true });
        sourceContext.drawImage(img, 0, 0);
        var pixels = sourceContext.getImageData(0, 0, source.width, source.height).data;
        var corners = [
          0,
          (source.width - 1) * 4,
          (source.height - 1) * source.width * 4,
          (source.height * source.width - 1) * 4
        ];
        var background = [0, 0, 0];
        corners.forEach(function (offset) {
          for (var channel = 0; channel < 3; channel++) background[channel] += pixels[offset + channel] / corners.length;
        });
        var minX = source.width, minY = source.height, maxX = -1, maxY = -1;
        for (var y = 0; y < source.height; y++) {
          for (var x = 0; x < source.width; x++) {
            var offset = (y * source.width + x) * 4;
            var contrast = Math.max(
              Math.abs(pixels[offset] - background[0]),
              Math.abs(pixels[offset + 1] - background[1]),
              Math.abs(pixels[offset + 2] - background[2])
            );
            if (pixels[offset + 3] > 16 && contrast > 28) {
              minX = Math.min(minX, x);
              minY = Math.min(minY, y);
              maxX = Math.max(maxX, x);
              maxY = Math.max(maxY, y);
            }
          }
        }
        if (maxX < minX || maxY < minY || maxX - minX < source.width * 0.35 || maxY - minY < source.height * 0.35) {
          minX = Math.round(source.width * 0.05);
          minY = Math.round(source.height * 0.05);
          maxX = Math.round(source.width * 0.95);
          maxY = Math.round(source.height * 0.95);
        }
        var marginX = Math.round((maxX - minX) * 0.025);
        var marginY = Math.round((maxY - minY) * 0.025);
        minX = Math.max(0, minX - marginX);
        minY = Math.max(0, minY - marginY);
        maxX = Math.min(source.width, maxX + marginX);
        maxY = Math.min(source.height, maxY + marginY);
        var canvas = document.createElement('canvas');
        canvas.width = maxX - minX;
        canvas.height = maxY - minY;
        canvas.getContext('2d').drawImage(source, minX, minY, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
        page.src = canvas.toDataURL('image/png');
        updateView();
        toast('Potong otomatis sederhana memakai kontras; tepi kertas mungkin perlu dirapikan manual.');
      }).catch(function (error) { toast(error.message); });
    });

    var switchCamera = document.getElementById('btn-switch-to-camera');
    var tabUpload = document.getElementById(mobile ? 'm-tab-upload' : 'tab-upload');
    var tabCamera = document.getElementById(mobile ? 'm-tab-camera' : 'tab-camera');
    var uploadPanel = document.getElementById('panel-upload');
    var cameraPanel = document.getElementById('panel-camera');
    var video = document.getElementById('camera-video');
    var startCamera = document.getElementById('btn-start-camera');
    var capture = document.getElementById('btn-capture-photo');
    var cameraCanvas = document.getElementById('camera-canvas');

    if (mobile && tabUpload && tabCamera) {
      var main = document.querySelector('main');
      var uploadRoot = main && Array.prototype.find.call(main.children, function (child) { return child.contains(fileInput); });
      var mobileCamera = document.createElement('section');
      mobileCamera.id = 'm-camera-panel';
      mobileCamera.hidden = true;
      mobileCamera.className = 'rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col gap-4';
      mobileCamera.innerHTML = '<video id="m-camera-video" autoplay playsinline muted class="w-full max-h-96 object-cover rounded-lg" hidden></video><p id="m-camera-message">Arahkan dokumen ke kamera.</p><button id="m-camera-start" type="button" class="rounded-full bg-light-primary px-5 py-3 text-white">Mulai Kamera</button><button id="m-camera-capture" type="button" class="rounded-full bg-light-secondary-container px-5 py-3" hidden>Ambil Foto Dokumen</button>';
      if (main) main.appendChild(mobileCamera);
      cameraPanel = mobileCamera;
      video = mobileCamera.querySelector('video');
      startCamera = mobileCamera.querySelector('#m-camera-start');
      capture = mobileCamera.querySelector('#m-camera-capture');
      cameraCanvas = document.createElement('canvas');
      if (uploadRoot) uploadRoot.id = 'm-upload-panel';
      uploadPanel = uploadRoot;
    }

    function switchTab(camera) {
      if (uploadPanel) uploadPanel.hidden = camera;
      if (cameraPanel) cameraPanel.hidden = !camera;
      if (tabUpload) tabUpload.setAttribute('aria-selected', camera ? 'false' : 'true');
      if (tabCamera) tabCamera.setAttribute('aria-selected', camera ? 'true' : 'false');
      if (tabUpload) tabUpload.className = camera
        ? (mobile ? 'inline-flex items-center gap-1 px-3 py-1 rounded-full text-light-on-surface-variant font-label text-label-md' : 'inline-flex items-center gap-2 px-5 py-2 rounded-full text-light-on-surface-variant font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high')
        : (mobile ? 'inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-md' : 'inline-flex items-center gap-2 px-5 py-2 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-lg transition-colors duration-state-change ease-state-change');
      if (tabCamera) tabCamera.className = camera
        ? (mobile ? 'inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-md' : 'inline-flex items-center gap-2 px-5 py-2 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-lg transition-colors duration-state-change ease-state-change')
        : (mobile ? 'inline-flex items-center gap-1 px-3 py-1 rounded-full text-light-on-surface-variant font-label text-label-md' : 'inline-flex items-center gap-2 px-5 py-2 rounded-full text-light-on-surface-variant font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-high');
    }
    if (tabUpload) tabUpload.addEventListener('click', function () { switchTab(false); });
    if (tabCamera) tabCamera.addEventListener('click', function () { switchTab(true); });
    if (switchCamera) switchCamera.addEventListener('click', function () { switchTab(true); });

    function stopCamera() {
      if (stream) stream.getTracks().forEach(function (track) { track.stop(); });
      stream = null;
      if (video) video.srcObject = null;
      if (video) video.hidden = true;
      if (startCamera) {
        startCamera.textContent = 'Mulai Kamera';
        startCamera.classList.remove('hidden');
      }
      if (capture) capture.hidden = true;
      var standby = document.getElementById('camera-standby');
      if (standby) standby.classList.remove('hidden');
    }

    if (startCamera) startCamera.addEventListener('click', function () {
      if (stream) {
        stopCamera();
        var status = document.getElementById('camera-status-text');
        if (status) status.textContent = 'Kamera dihentikan.';
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        toast('Kamera tidak tersedia. Gunakan unggah foto.');
        return;
      }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (newStream) {
        stream = newStream;
        video.srcObject = stream;
        video.hidden = false;
        video.classList.remove('hidden');
        if (startCamera) startCamera.textContent = 'Hentikan Kamera';
        if (capture) capture.hidden = false;
        var standby = document.getElementById('camera-standby');
        if (standby) standby.classList.add('hidden');
        var status = document.getElementById('camera-status-text');
        if (status) status.textContent = 'Kamera aktif; siap mengambil foto dokumen.';
      }).catch(function () { toast('Izin kamera ditolak atau kamera sedang digunakan.'); });
    });
    if (capture) capture.addEventListener('click', function () {
      if (!stream || !video.videoWidth) {
        toast('Kamera belum siap.');
        return;
      }
      cameraCanvas.width = video.videoWidth;
      cameraCanvas.height = video.videoHeight;
      cameraCanvas.getContext('2d').drawImage(video, 0, 0);
      addPage(cameraCanvas.toDataURL('image/jpeg', 0.92), 'Pindaian-Kamera');
      if (!mobile) switchTab(false);
      toast('Foto berhasil ditambahkan sebagai halaman.');
    });
    window.addEventListener('pagehide', stopCamera);

    if (nameInput) {
      if (!nameInput.value) nameInput.value = draft.name || 'Dokumen-' + new Date().toISOString().slice(0, 10);
      nameInput.addEventListener('input', function () { draft.name = nameInput.value; saveDraft(draft); });
    }
    if (paperSelect) {
      if (draft.paper) paperSelect.value = draft.paper;
      paperSelect.addEventListener('change', function () { draft.paper = paperSelect.value; saveDraft(draft); updateEstimate(); });
    }
    if (formatSelect) {
      if (draft.format) formatSelect.value = draft.format;
      formatSelect.addEventListener('change', function () {
        draft.format = formatSelect.value;
        var label = document.getElementById('btn-download-image-label');
        if (label) label.textContent = 'Unduh Gambar (' + formatSelect.value + ')';
        saveDraft(draft);
        updateEstimate();
      });
    }
    function updateEstimate() {
      var estimate = document.getElementById('doc-size-estimate');
      if (estimate) estimate.textContent = draft.pages.length ? (draft.format === 'PNG' ? 'Estimasi 1–3 MB • 300 DPI' : 'Estimasi 300–900 KB • 300 DPI') : '0 MB • 300 DPI';
    }

    function saveToHistory(format) {
      var entry = {
        id: 'doc-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        name: safeName(nameInput && nameInput.value || draft.name || 'Dokumen-' + new Date().toISOString().slice(0, 10)),
        format: format,
        paper: paperSelect ? paperSelect.value : draft.paper || 'A4',
        createdAt: new Date().toISOString(),
        pages: draft.pages.map(function (page) {
          return { src: page.src, rotation: page.rotation || 0, filter: page.filter || 'original', name: page.name || '' };
        })
      };
      var entries = historyItems();
      entries.unshift(entry);
      if (!writeJson(HISTORY_KEY, entries)) toast('Unduhan berhasil, tetapi riwayat tidak dapat disimpan karena penyimpanan perangkat penuh.');
      return entry;
    }

    if (pdfButton) pdfButton.addEventListener('click', function () {
      var pages = draft.pages.slice();
      var name = safeName(nameInput && nameInput.value || draft.name);
      exportPdf(pages, name, paperSelect && paperSelect.value || draft.paper)
        .then(function () { saveToHistory('pdf'); toast('Dokumen berhasil diunduh.'); })
        .catch(function (error) { toast(error.message); });
    });
    if (imageButton) imageButton.addEventListener('click', function () {
      var page = currentPage();
      if (!page) return;
      var png = !mobile && formatSelect && /png/i.test(formatSelect.value);
      var mime = png ? 'image/png' : 'image/jpeg';
      var ext = png ? 'png' : 'jpg';
      dataUrl(page, mime, 0.92).then(function (url) {
        return fetch(url).then(function (response) { return response.blob(); });
      }).then(function (blob) {
        downloadBlob(blob, safeName(nameInput && nameInput.value || draft.name) + '.' + ext);
        saveToHistory('image');
        toast('Gambar berhasil diunduh.');
      }).catch(function (error) { toast(error.message || 'Gambar gagal diunduh.'); });
    });

    var resetButton = document.getElementById('btn-new-scan');
    if (resetButton) resetButton.addEventListener('click', function () {
      draft = { pages: [], selected: 0, name: 'Dokumen-' + new Date().toISOString().slice(0, 10), paper: 'A4', format: 'JPG', filter: 'original' };
      if (nameInput) nameInput.value = draft.name;
      saveDraft(draft);
      updateView();
      switchTab(false);
      toast('Pemindaian baru siap.');
    });

    var editId = new URLSearchParams(location.search).get('edit');
    if (editId) {
      var existing = historyItems().find(function (entry) { return entry.id === editId; });
      if (existing && existing.pages) {
        draft.pages = existing.pages.map(function (page) { return Object.assign({}, page); });
        draft.selected = 0;
        draft.name = existing.name;
        if (nameInput) nameInput.value = existing.name;
        saveDraft(draft);
      }
    }
    if (draft.pages.length) updateView();
    updateEstimate();
  }

  function startLibrary() {
    var desktop = !mobile;
    var controlsToReset = document.querySelectorAll(
      '#search-docs,#m-search,.archive-chip,.m-cat,.btn-export,.m-dl'
    );
    Array.prototype.forEach.call(controlsToReset, function (control) {
      control.parentNode.replaceChild(control.cloneNode(true), control);
    });
    var search = document.getElementById(desktop ? 'search-docs' : 'm-search');
    var searchContainer = search && search.parentElement;
    var categories = document.querySelectorAll(desktop ? '.archive-chip' : '.m-cat');
    var empty = document.getElementById('empty-state') || document.getElementById('m-empty-state');
    if (!empty && mobile) {
      empty = Array.prototype.find.call(document.querySelectorAll('section,div'), function (node) {
        return node.textContent.indexOf('Belum ada riwayat pindaian') !== -1;
      });
    }
    var count = document.getElementById('doc-count-label');
    var activeCategory = 'all';
    var list = document.createElement('div');
    list.id = desktop ? 'history-list' : 'm-history-list';
    list.className = desktop ? 'grid gap-4' : 'flex flex-col gap-3';
    if (empty && empty.parentNode) empty.parentNode.insertBefore(list, empty);
    else if (document.querySelector('main')) document.querySelector('main').appendChild(list);

    function render() {
      var q = (search && search.value || '').toLowerCase().trim();
      var entries = historyItems().filter(function (entry) {
        var type = entry.format === 'pdf' ? 'pdf' : 'image';
        return (!q || (entry.name || '').toLowerCase().indexOf(q) !== -1) &&
          (activeCategory === 'all' || activeCategory === type || activeCategory === 'receipt' && type === 'image');
      });
      list.replaceChildren();
      entries.forEach(function (entry) {
        var card = document.createElement('article');
        card.className = desktop
          ? 'doc-card rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex items-center justify-between gap-4'
          : 'm-doc rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex items-center justify-between gap-3';
        card.setAttribute('data-title', (entry.name || '').toLowerCase());
        card.setAttribute('data-cat', entry.format === 'pdf' ? 'pdf' : 'image');
        card.id = (desktop ? 'history-' : 'm-history-') + entry.id;
        var details = document.createElement('div');
        var title = document.createElement('p');
        title.className = 'font-label text-light-on-surface';
        title.textContent = entry.name + '.' + (entry.format === 'pdf' ? 'pdf' : 'jpg');
        var meta = document.createElement('p');
        meta.className = 'text-sm text-light-on-surface-variant';
        meta.textContent = new Date(entry.createdAt).toLocaleDateString('id-ID') + ' • ' + entry.pages.length + ' halaman';
        details.appendChild(title);
        details.appendChild(meta);
        var actions = document.createElement('div');
        actions.className = 'flex items-center gap-2';
        var download = document.createElement('button');
        download.id = 'download-' + entry.id;
        download.type = 'button';
        download.textContent = 'Unduh';
        download.className = 'btn-export m-dl rounded-full px-3 py-2 bg-light-secondary-container text-light-on-secondary-container';
        download.addEventListener('click', function () {
          if (entry.format === 'pdf') {
            exportPdf(entry.pages, safeName(entry.name), entry.paper).then(function () { toast('Dokumen berhasil diunduh ulang.'); }).catch(function (error) { toast(error.message); });
          } else {
            dataUrl(entry.pages[0], 'image/jpeg', 0.92).then(function (url) {
              return fetch(url).then(function (response) { return response.blob(); });
            }).then(function (blob) { downloadBlob(blob, safeName(entry.name) + '.jpg'); toast('Gambar berhasil diunduh ulang.'); })
              .catch(function (error) { toast(error.message); });
          }
        });
        var remove = document.createElement('button');
        remove.id = 'delete-' + entry.id;
        remove.type = 'button';
        remove.textContent = 'Hapus';
        remove.className = 'rounded-full px-3 py-2 border border-light-outline-variant text-light-on-surface';
        remove.addEventListener('click', function () {
          if (!window.confirm('Hapus dokumen "' + entry.name + '" dari riwayat?')) return;
          var remaining = historyItems().filter(function (item) { return item.id !== entry.id; });
          if (!writeJson(HISTORY_KEY, remaining)) {
            toast('Dokumen tidak dapat dihapus dari penyimpanan perangkat.');
            return;
          }
          render();
          toast('Dokumen dihapus dari riwayat.');
        });
        actions.appendChild(download);
        actions.appendChild(remove);
        card.appendChild(details);
        card.appendChild(actions);
        list.appendChild(card);
      });
      if (empty) empty.hidden = entries.length > 0;
      if (count) count.textContent = entries.length + ' dokumen tersimpan';
    }

    categories.forEach(function (chip) {
      chip.addEventListener('click', function () {
        activeCategory = chip.getAttribute(desktop ? 'data-category' : 'data-cat') || 'all';
        categories.forEach(function (item) {
          item.setAttribute('aria-pressed', item === chip ? 'true' : 'false');
          if (desktop) {
            item.className = item === chip
              ? 'archive-chip inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-light-secondary-container text-light-on-secondary-container font-label text-label-md transition-colors duration-state-change ease-state-change'
              : 'archive-chip inline-flex items-center gap-1.5 px-4 py-2 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-surface-container';
          } else {
            item.className = item === chip
              ? 'm-cat shrink-0 px-4 py-1.5 rounded-sm bg-light-secondary-container text-light-on-secondary-container font-label text-label-md'
              : 'm-cat shrink-0 px-4 py-1.5 rounded-sm border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-label text-label-md';
          }
        });
        render();
      });
    });
    if (search) search.addEventListener('input', render);

    if (!desktop) {
      var searchIcons = Array.prototype.filter.call(document.querySelectorAll('.material-symbols-outlined'), function (icon) { return icon.textContent.trim() === 'search'; });
      var searchButton = document.getElementById('m-search-toggle');
      searchIcons.some(function (icon) {
        if (!searchButton) searchButton = icon.closest('button');
        return !!searchButton;
      });
      if (searchContainer) searchContainer.hidden = true;
      if (search && searchButton) {
        search.id = 'm-search';
        searchButton.id = 'm-search-toggle';
        searchButton.addEventListener('click', function () {
          searchContainer.hidden = !searchContainer.hidden;
          if (!searchContainer.hidden) search.focus();
        });
      }
    }
    render();
  }

  function startDetail() {
    var controlsToReset = document.querySelectorAll(
      '#detail-rotate-left,#detail-rotate-right,#detail-download-pdf,#detail-download-jpg,#detail-download-png,.detail-thumb'
    );
    Array.prototype.forEach.call(controlsToReset, function (control) {
      control.parentNode.replaceChild(control.cloneNode(true), control);
    });
    var image = document.getElementById('detail-doc-img');
    var thumbs = Array.prototype.slice.call(document.querySelectorAll('.detail-thumb'));
    var badge = document.getElementById('detail-page-badge');
    var selected = 0;
    var rotations = [];
    var docId = new URLSearchParams(location.search).get('id');
    var entry = historyItems().find(function (item) { return item.id === docId; });
    var pages = entry && entry.pages.length ? entry.pages : thumbs.map(function (thumb) {
      return { src: thumb.querySelector('img') && thumb.querySelector('img').src || thumb.getAttribute('data-src'), rotation: 0, filter: 'original' };
    });

    if (entry) {
      var parent = thumbs[0] && thumbs[0].parentNode;
      if (parent) {
        parent.replaceChildren();
        thumbs = pages.map(function (page, index) {
          var button = document.createElement('button');
          button.type = 'button';
          button.className = 'detail-thumb flex items-center gap-2 px-3 py-2 rounded-DEFAULT bg-light-surface-container border border-light-outline-variant shrink-0';
          button.setAttribute('data-page', String(index + 1));
          var label = document.createElement('span');
          label.textContent = 'Hal. ' + (index + 1);
          button.appendChild(label);
          parent.appendChild(button);
          return button;
        });
      }
    }
    rotations = pages.map(function (page) { return page.rotation || 0; });

    function displayPage(index) {
      selected = index;
      var page = pages[index];
      if (!page) return;
      thumbs.forEach(function (thumb, i) {
        thumb.className = i === index
          ? 'detail-thumb flex items-center gap-2 px-3 py-2 rounded-DEFAULT bg-light-surface-container-lowest border-2 border-light-primary shrink-0'
          : 'detail-thumb flex items-center gap-2 px-3 py-2 rounded-DEFAULT bg-light-surface-container border border-light-outline-variant shrink-0 hover:bg-light-surface-container-lowest';
      });
      if (badge) badge.textContent = 'Halaman ' + (index + 1) + ' dari ' + pages.length;
      if (entry) {
        dataUrl(page, 'image/png').then(function (url) { image.src = url; image.style.transform = 'none'; })
          .catch(function (error) { toast(error.message); });
      } else {
        image.src = page.src;
        image.style.transform = 'rotate(' + rotations[index] + 'deg)';
      }
    }
    thumbs.forEach(function (thumb, index) {
      thumb.addEventListener('click', function () {
        displayPage(index);
      });
    });
    function rotate(delta) {
      rotations[selected] = ((rotations[selected] || 0) + delta + 360) % 360;
      pages[selected].rotation = rotations[selected];
      if (entry) {
        dataUrl(pages[selected], 'image/png').then(function (url) { image.src = url; })
          .catch(function (error) { toast(error.message); });
        var stored = historyItems();
        var found = stored.find(function (item) { return item.id === entry.id; });
        if (found) {
          found.pages[selected].rotation = rotations[selected];
          writeJson(HISTORY_KEY, stored);
        }
      } else image.style.transform = 'rotate(' + rotations[selected] + 'deg)';
    }
    document.getElementById('detail-rotate-left').addEventListener('click', function () { rotate(-90); });
    document.getElementById('detail-rotate-right').addEventListener('click', function () { rotate(90); });
    var pdfButton = document.getElementById('detail-download-pdf');
    var jpgButton = document.getElementById('detail-download-jpg');
    var pngButton = document.getElementById('detail-download-png');
    if (pdfButton) {
      var label = pdfButton.querySelector('[data-design-text-token="label-lg"]');
      if (label) label.textContent = 'Unduh PDF (' + pages.length + ' Halaman)';
      pdfButton.addEventListener('click', function () {
        exportPdf(pages, safeName(entry && entry.name || 'Dokumen-Reniscanner'), entry && entry.paper)
          .then(function () { toast('Dokumen berhasil diunduh.'); })
          .catch(function (error) { toast(error.message); });
      });
    }
    function downloadSelected(format) {
      dataUrl(pages[selected], format === 'png' ? 'image/png' : 'image/jpeg', 0.92).then(function (url) {
        return fetch(url).then(function (response) { return response.blob(); });
      }).then(function (blob) {
        downloadBlob(blob, safeName(entry && entry.name || 'Dokumen-Reniscanner') + '-halaman-' + (selected + 1) + '.' + format);
        toast('Gambar berhasil diunduh.');
      }).catch(function (error) { toast(error.message); });
    }
    if (jpgButton) jpgButton.addEventListener('click', function () { downloadSelected('jpg'); });
    if (pngButton) pngButton.addEventListener('click', function () { downloadSelected('png'); });
    var editLink = Array.prototype.find.call(document.querySelectorAll('a'), function (anchor) { return anchor.textContent.indexOf('Sunting di Pemindai') !== -1; });
    if (editLink && entry) editLink.href = '../reniscanner_pemindai_dokumen/code.html?edit=' + encodeURIComponent(entry.id);
    displayPage(0);
  }

  if (scanPage) startScanner();
  else if (detailPage) startDetail();
  else if (libraryPage) startLibrary();
})();
