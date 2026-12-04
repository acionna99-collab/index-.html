---
name: "Reniscanner Material 3"
description: "Sistem desain Material 3 yang bersih, presisi, dan responsif untuk aplikasi web pemindai dokumen Reniscanner."
---

## Overview

**Reniscanner** adalah aplikasi web pemindai dokumen berbasis Material 3 yang dirancang untuk kecepatan, kejernihan, dan kemudahan penggunaan. Antarmuka mengutamakan ruang kerja pemindaian yang fokus—memungkinkan pengguna mengambil foto dokumen lewat kamera atau mengunggah berkas, merapikan sudut dan filter warna, lalu mengunduh hasilnya dalam format PDF atau gambar (JPG/PNG) tanpa hambatan.

Gaya visual menggabungkan **Corporate / Modern (Material 3)** dengan hierarki permukaan tonal (*surface-container* bertingkat), sudut membulat yang ramah namun terstruktur, dan tipografi geometris yang tajam. Tema utama menggunakan **mode terang** (*light mode*) agar dokumen kertas dan hasil pindaian tampil kontras dan akurat secara warna, dengan dukungan palet *dark mode* yang setara.

## Colors

Palet warna diturunkan dari warna utama **Cobalt Blue (`#0061A4`)** yang merepresentasikan ketepatan, produktivitas, dan keandalan alat dokumen, dipadukan dengan aksen **Warm Amber (`#713700` / `#944A00`)** untuk penanda status pemrosesan dan sorotan sekunder.

- **Primary:** Digunakan untuk aksi utama (seperti tombol *Ambil Foto*, *Unduh PDF*, dan indikator tab aktif).
- **Surface Container Tiers:** Memisahkan area navigasi, kanvas pratinjau dokumen, dan panel kontrol tanpa bergantung pada garis batas tebal.
- **Outline & Outline Variant:** Memberikan pemisah halus untuk area unggah (*dropzone*) dan kontrol pengaturan.

```yaml
colors:
  success: "#146C2E"
  on-success: "#FFFFFF"
  warning: "#8A5300"
  on-warning: "#FFFFFF"
  light:
    primary: "#00497D"
    on-primary: "#FFFFFF"
    primary-container: "#0061A4"
    on-primary-container: "#C0DBFF"
    secondary: "#4A607C"
    on-secondary: "#FFFFFF"
    secondary-container: "#C8DFFF"
    on-secondary-container: "#4C627E"
    tertiary: "#713700"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#944A00"
    on-tertiary-container: "#FFCEAF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F8F9FF"
    on-background: "#191C20"
    surface: "#F8F9FF"
    surface-dim: "#D8DAE0"
    surface-bright: "#F8F9FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F3FA"
    surface-container: "#ECEEF4"
    surface-container-high: "#E6E8EE"
    surface-container-highest: "#E1E2E8"
    on-surface: "#191C20"
    surface-variant: "#DDE3EE"
    on-surface-variant: "#414750"
    outline: "#717782"
    outline-variant: "#C1C7D2"
    inverse-surface: "#2E3135"
    inverse-on-surface: "#EFF0F7"
    inverse-primary: "#9FCAFF"
  dark:
    primary: "#9FCAFF"
    on-primary: "#003258"
    primary-container: "#0061A4"
    on-primary-container: "#C0DBFF"
    secondary: "#B1C8E8"
    on-secondary: "#1A324B"
    secondary-container: "#324863"
    on-secondary-container: "#A0B7D6"
    tertiary: "#FFB784"
    on-tertiary: "#4F2500"
    tertiary-container: "#944A00"
    on-tertiary-container: "#FFCEAF"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#111418"
    on-background: "#E1E2E8"
    surface: "#111418"
    surface-dim: "#111418"
    surface-bright: "#36393E"
    surface-container-lowest: "#0B0E13"
    surface-container-low: "#191C20"
    surface-container: "#1D2024"
    surface-container-high: "#272A2F"
    surface-container-highest: "#32353A"
    on-surface: "#E1E2E8"
    surface-variant: "#414750"
    on-surface-variant: "#C1C7D2"
    outline: "#8B919C"
    outline-variant: "#414750"
    inverse-surface: "#E1E2E8"
    inverse-on-surface: "#2E3135"
    inverse-primary: "#0061A4"
```

## Typography

Sistem tipografi memadukan **Wix Madefor Display** untuk judul yang berkarakter geometris dan modern, **Instrument Sans** untuk seluruh teks antarmuka yang sangat terbaca di berbagai ukuran, serta **Spline Sans Mono** untuk metadata teknis (ukuran berkas, resolusi DPI, dimensi halaman).

```yaml
typography:
  display-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-md-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0.1px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0.1px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.2px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.3px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Tata letak menggunakan **Grid 12-kolom** pada layar desktop (`max-w-7xl` / 1280px) dengan pembagian proporsional antara area kanvas pemindaian (8 kolom) dan panel kontrol pengaturan & ekspor (4 kolom). Pada layar seluler, tata letak menyusun ulang menjadi satu kolom vertikal dengan bilah aksi cepat di bagian bawah.

Skala spasi mengikuti kelipatan dasar **4px / 8px** agar jarak antar tombol, kartu, dan margin halaman selalu selaras.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Mengikuti prinsip **Material 3 Tonal Elevation**: hierarki kedalaman dibangun melalui perbedaan tingkat kecerahan *surface container* (`surface` → `surface-container-low` → `surface-container` → `surface-container-lowest` untuk kartu pratinjau dokumen). Bayangan (*ambient shadow*) yang sangat lembut hanya dipakai pada elemen melayang (*Floating Action Button* atau menu *dropdown*), sedangkan kartu statis dan panel samping mengandalkan kontras tonal dan garis `outline-variant` tipis bila diperlukan.

## Shapes

Bahasa bentuk Material 3 memadukan tombol berbentuk pil penuh (`full`) dengan kontainer dan kartu yang memiliki sudut membulat lembut (`lg` hingga `xl`). Lembar pratinjau dokumen menggunakan radius lebih kecil (`sm` atau `DEFAULT`) agar tetap terasa seperti kertas fisik yang rapi.

```yaml
rounded:
  sm: 6px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 28px
  full: 9999px
```

## Motion & Micro-interaction

Gerakan terasa responsif dan terukur ala Material 3. Perubahan status tombol dan chip terjadi instan (`100ms`), sementara kemunculan panel atau dialog menggunakan kurva *emphasized decelerate* (`250ms`) agar transisi terasa mulus tanpa menghambat alur kerja pemindaian.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.05, 0.7, 0.1, 1)
  surface-exit:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Nada bicara:** Ringkas, membantu, dan langsung pada tindakan (*action-oriented*). Seluruh teks antarmuka menggunakan Bahasa Indonesia yang natural dan konsisten.
- **Kapitalisasi:** Gunakan *sentence case* untuk judul bagian, label tombol, dan opsi filter (misalnya: *"Ambil dari kamera"*, *"Unggah foto"*, *"Unduh PDF"*).
- **Label aksi:** Gunakan kata kerja aktif yang menjelaskan hasil akhir (*"Simpan sebagai PDF"*, *"Putar 90°"*, *"Potong otomatis"*), hindari label generik seperti *"OK"* atau *"Kirim"*.
- **Format angka & unit:** Gunakan format metrik yang jelas (`2,4 MB`, `300 DPI`, `A4 • 210 × 297 mm`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
