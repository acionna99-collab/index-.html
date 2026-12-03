# FruitScan

FruitScan adalah PWA klasifikasi buah dengan backend Python Flask. Aplikasi menerima foto dari kamera atau galeri, menjalankan preprocessing dan deteksi objek dengan OpenCV, lalu mengklasifikasikan buah secara offline atau melalui Gemini Vision.

## Instalasi dan menjalankan

Gunakan Python 3.10 atau lebih baru. Dari folder proyek:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
py -m pip install -r requirements.txt
py app.py
```

Di macOS/Linux, ganti `py` dengan `python3`, lalu aktifkan environment dengan:

```sh
source .venv/bin/activate
```

Buka `http://127.0.0.1:3000`. Untuk memakai klasifikasi Gemini, salin `.env.example` menjadi `.env` dan isi `GEMINI_API_KEY`. Tanpa API key, aplikasi menggunakan klasifikasi offline.

## Input dan contoh permintaan

Input klasifikasi berupa foto JPEG, PNG, atau format gambar yang dapat dibaca Pillow, maksimal 10 MB. Dari antarmuka, ambil foto dengan kamera atau pilih gambar dari galeri. API `POST /api/classify` menerima JSON berisi properti `image` dengan data URL atau string base64.

Contoh permintaan dari PowerShell menggunakan foto sampel bawaan:

```powershell
py -c "import base64,json,urllib.request; p='static/assets/images/fruit_apel_1796140101859.jpg'; image=base64.b64encode(open(p,'rb').read()).decode(); req=urllib.request.Request('http://127.0.0.1:3000/api/classify',data=json.dumps({'image':'data:image/jpeg;base64,'+image}).encode(),headers={'Content-Type':'application/json'}); print(urllib.request.urlopen(req).read().decode())"
```

## Struktur proyek

```text
app.py                       Flask routes dan klasifikasi
image_processing.py          preprocessing, segmentasi, kontur, dan metrik citra
requirements.txt              dependensi backend Python
.env.example                  contoh konfigurasi opsional untuk Gemini
render.yaml                   konfigurasi backend Flask/OpenCV di Render
netlify.toml                  konfigurasi build frontend Netlify
scripts/build_netlify.py      menyiapkan file statis dan proxy API Netlify
templates/index.html          dokumen antarmuka PWA
static/app.js                 interaksi, kamera, hasil, dan riwayat
static/app.css                gaya antarmuka
static/manifest.json          metadata PWA
static/sw.js                  cache aset untuk akses offline
static/assets/images/         gambar sampel untuk katalog dan pengujian
public/                       ikon PWA
tests/test_app.py             pengujian endpoint dan sampel klasifikasi
```

Model Gemini diakses melalui API; tidak ada berkas model lokal. Foto uji tersimpan sebagai aset statis, sedangkan foto pengguna dan riwayat scan disimpan di browser.
Petunjuk instalasi lokal dan deploy tersedia di folder [tutorial](./tutorial/README.md).

## Pipeline pengolahan citra

`image_processing.py` mengubah input ke grayscale, mengurangi noise dengan Gaussian blur, mendeteksi tepi memakai Sobel dan threshold, melakukan segmentasi HSV dengan operasi morfologi, lalu mencari kontur dan bounding box. Endpoint mengembalikan preview setiap tahap bersama hasil klasifikasi.

## Pengujian

Jalankan pengujian otomatis dari root proyek:

```powershell
py -m unittest discover -s tests -v
```

Pengujian menggunakan tiga sampel gambar bawaan—Apel, Pisang, dan Jeruk—serta memeriksa kategori prediksi dan tahapan pipeline. Ini adalah pemeriksaan fungsional pada sampel tersebut, bukan tolok ukur akurasi untuk semua kondisi foto.

## Deploy publik ke Netlify

Netlify menyajikan frontend PWA dengan HTTPS. Karena Netlify tidak menjalankan backend Flask aplikasi ini secara langsung, `render.yaml` menyiapkan API Python/OpenCV di Render dan Netlify meneruskan `/api/*` ke backend tersebut.

1. Unggah proyek ke repository GitHub milik Anda. Jangan unggah `.env` atau API key.
2. Deploy backend di Render: pilih **New → Blueprint**, hubungkan repository, lalu jalankan `render.yaml`. Salin URL HTTPS service `fruitscan-api` yang diberikan Render.
3. Di Netlify pilih **Add new site → Import an existing project**, lalu hubungkan repository yang sama. Build command dan publish directory dibaca dari `netlify.toml`.
4. Di pengaturan Environment variables Netlify, tambahkan `FRUITSCAN_API_URL` dengan origin backend Render, misalnya `https://fruitscan-api-xxxx.onrender.com` (tanpa path `/api`), lalu deploy ulang.
5. Jika menggunakan Gemini, tambahkan `GEMINI_API_KEY` sebagai environment variable di Render. Tanpa key, API tetap menggunakan klasifikasi offline.
6. Buka URL HTTPS `*.netlify.app` di HP. Android Chrome: **⋮ → Install app** atau **Tambahkan ke layar utama**. iPhone Safari: **Bagikan → Tambahkan ke Layar Utama**.

Untuk memeriksa build frontend Netlify secara lokal, isi URL backend terlebih dahulu:

```powershell
$env:FRUITSCAN_API_URL = "https://fruitscan-api-xxxx.onrender.com"
py scripts/build_netlify.py
```

Paket gratis Render dapat berhenti sementara saat tidak digunakan, sehingga API mungkin lambat pada permintaan pertama setelah idle.
