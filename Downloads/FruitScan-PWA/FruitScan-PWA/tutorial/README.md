# Tutorial FruitScan

## A. Menjalankan FruitScan di komputer

1. Pasang Python 3.10 atau lebih baru.
2. Buka PowerShell pada folder proyek, lalu jalankan:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   py -m pip install -r requirements.txt
   py app.py
   ```

3. Buka `http://127.0.0.1:3000`.
4. Pilih menu **Scan**, lalu ambil foto dengan kamera atau pilih gambar dari galeri.
5. Untuk menguji tiga gambar contoh, pilih **Profil & Model → Uji Semua**.

Tanpa konfigurasi tambahan, aplikasi memakai klasifikasi offline. Untuk mengaktifkan Gemini, salin `.env.example` menjadi `.env`, masukkan `GEMINI_API_KEY`, lalu jalankan ulang aplikasi. Jangan bagikan file `.env`.

## B. Membuat link publik dengan Netlify dan Render

Frontend PWA di-host oleh Netlify. API Python dan OpenCV di-host oleh Render.

1. Buat repository GitHub kosong, misalnya `fruitscan`.
2. Dari PowerShell pada folder proyek, unggah source:

   ```powershell
   git init
   git add .
   git status --short
   git commit -m "Prepare FruitScan deployment"
   git branch -M main
   git remote add origin https://github.com/USERNAME/fruitscan.git
   git push -u origin main
   ```

   Ganti `USERNAME` dengan username GitHub. Pastikan `.env` tidak muncul dalam `git status`.

3. Di [Render Blueprints](https://dashboard.render.com/blueprints), hubungkan repository dan deploy `render.yaml`.
4. Setelah service `fruitscan-api` berstatus **Live**, salin URL HTTPS-nya, misalnya `https://fruitscan-api-xxxx.onrender.com`.
5. Di [Netlify](https://app.netlify.com/), pilih **Add new site → Import an existing project**, lalu hubungkan repository yang sama.
6. Di pengaturan Environment variables Netlify, tambahkan:

   - Key: `FRUITSCAN_API_URL`
   - Value: URL HTTPS Render yang disalin tadi, tanpa `/api` di ujungnya.

7. Deploy atau ulangi deploy Netlify. URL publik akan berbentuk `https://nama-situs.netlify.app`.
8. Jika memakai Gemini, simpan `GEMINI_API_KEY` hanya di **Environment** Render—jangan masukkan key ke GitHub atau Netlify.

## C. Memasang di ponsel

- **Android:** buka URL HTTPS Netlify di Chrome, pilih **⋮ → Install app** atau **Tambahkan ke layar utama**.
- **iPhone:** buka URL HTTPS Netlify di Safari, pilih **Bagikan → Tambahkan ke Layar Utama**.

Paket gratis Render dapat tidur saat lama tidak digunakan, jadi permintaan API pertama setelah idle mungkin memerlukan waktu lebih lama.
