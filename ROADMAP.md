# Roadmap Pengembangan GeoCam

Roadmap ini disusun berdasarkan spesifikasi teknis pada [blueprint.md](./blueprint.md) untuk membangun aplikasi web geotagging foto berbasis **Node.js + Express + SQLite** yang aman, bebas CORS, hemat kuota Google Maps API, dan menghasilkan gambar beresolusi penuh dengan metadata EXIF.

---

## Ringkasan Fase Rilis

| Fase | Target Versi | Fokus Utama | Status |
| --- | --- | --- | --- |
| **Fase 0** | `v0.1.0` | Blueprint arsitektur & dokumentasi awal | Selesai |
| **Fase 1** | `v0.2.0` | Pondasi backend, database SQLite, & autentikasi PIN | Selesai |
| **Fase 2** | `v0.3.0` | Integrasi Google Maps Proxy, caching, & Open-Meteo | Selesai |
| **Fase 3** | `v0.4.0` | Canvas Rendering Engine (Hi-Res & Smart Scaling) | Selesai |
| **Fase 4** | `v0.5.0` | UI responsif (Desktop & Mobile), Map Picker, & Preset | Selesai |
| **Fase 5** | `v1.0.0` | EXIF Writer, dukungan HEIC, mode batch, & deployment | Selesai |

---

## Fase 0: Dokumentasi & Perencanaan (`v0.1.0`) — Selesai
- [x] Menyusun arsitektur sistem, tech stack, dan strategi keamanan API Key (`blueprint.md`).
- [x] Merancang skema 4 tabel SQLite (`presets`, `location_cache`, `render_history`, `app_settings`).
- [x] Merancang kontrak endpoint REST API dan struktur folder proyek.
- [x] Menyusun `ROADMAP.md`, `README.md`, dan `CHANGELOG.md`.

---

## Fase 1: Pondasi Backend, Database, & Auth (`v0.2.0`) — Selesai
**Tujuan:** Menyiapkan server Express yang aman, terhubung ke SQLite, dan memiliki proteksi akses pribadi sebelum integrasi API eksternal.

### Deliverables
1. **Inisialisasi Proyek Node.js (`v20+`)**
   - [x] Konfigurasi `package.json` dengan dependensi inti (`express`, `better-sqlite3`, `dotenv`, `cookie-parser`, dll.).
   - [x] Struktur folder proyek (`src/db`, `src/middleware`, `src/routes`, `src/services`, `cache/maps`, `data`, `public`).
   - [x] Template `.env.example` untuk `GOOGLE_SERVER_KEY`, `GOOGLE_BROWSER_KEY`, `APP_PIN`, dan `PORT`.
2. **Database SQLite (`src/db/database.js` & `src/db/schema.sql`)**
   - [x] Koneksi `better-sqlite3` ke `data/geotag.db`.
   - [x] Auto-inisialisasi 4 tabel utama: `presets`, `location_cache`, `render_history`, dan `app_settings`.
3. **Autentikasi PIN Pribadi (`src/middleware/auth.js`)**
   - [x] Endpoint `POST /api/auth/login` untuk verifikasi `APP_PIN` dan menyimpan sesi pada *HttpOnly cookie*.
   - [x] Middleware proteksi seluruh endpoint `/api/*` (kecuali `/api/auth/*`) agar kuota API tidak disalahgunakan pihak luar.
4. **Pengaturan & Preset Dasar (`src/routes/presets.routes.js`)**
   - [x] Endpoint `GET/PUT /api/settings` untuk preferensi default aplikasi.
   - [x] Endpoint `GET/POST/DELETE /api/presets` untuk manajemen lokasi favorit.
   - [x] Endpoint `GET/POST /api/history` untuk pencatatan riwayat render.

### Kriteria Selesai
- Server berjalan di lokal, seluruh tabel SQLite terbuat otomatis saat startup, dan endpoint terproteksi mengembalikan `401 Unauthorized` tanpa sesi valid.

---

## Fase 2: Integrasi API Eksternal & Caching (`v0.3.0`) — Selesai
**Tujuan:** Menghubungkan backend ke Google Maps Platform dan Open-Meteo melalui *same-origin proxy* dengan mekanisme cache SQLite & file lokal.

### Deliverables
1. **Layanan Google Maps (`src/services/googleMaps.service.js` & `src/routes/location.routes.js`)**
   - [x] `GET /api/location/reverse?lat=&lng=`:
     - Pembulatan koordinat ke **5 angka desimal** (`lat5_lng5`, akurasi ~1 meter) sebagai `cache_key`.
     - Cek `location_cache` terlebih dahulu; jika belum ada, panggil Google Geocoding API + Time Zone API menggunakan `GOOGLE_SERVER_KEY`.
     - Simpan hasil (`title`, `full_address`, `plus_code`, `country_code`, `timezone_id`, `utc_offset`, `elevation`, `raw_json`) ke SQLite.
   - [x] `GET /api/location/static-map?lat=&lng=&zoom=&type=`:
     - Image proxy ke Google Maps Static API (mendukung `satellite`, `hybrid`, `roadmap`, zoom `14–20`).
     - Cache hasil gambar PNG di `cache/maps/` berdasarkan koordinat 5 desimal + zoom + tipe peta.
     - Kirim gambar dengan header *same-origin* agar aman dirender pada `<canvas>` tanpa masalah CORS.
2. **Layanan Cuaca & Elevasi (`src/services/weather.service.js` & `src/routes/weather.routes.js`)**
   - [x] `GET /api/weather?lat=&lng=&datetime=`:
     - Gunakan Open-Meteo Forecast API untuk waktu hari ini/terkini.
     - Gunakan Open-Meteo Archive API untuk tanggal di masa lalu (cuaca historis per jam).
     - Kembalikan suhu, kelembapan, kecepatan angin, dan elevasi (*altitude*).

### Kriteria Selesai
- Permintaan ulang koordinat & zoom yang sama tidak memicu panggilan ulang ke Google API.
- Data cuaca historis tampil sesuai tanggal & jam lampau yang dipilih.

---

## Fase 3: Engine Rendering Canvas Hi-Res (`v0.4.0`) — Selesai
**Tujuan:** Memastikan hasil visual kartu geotag identik dengan foto referensi dan tetap tajam di berbagai resolusi serta orientasi foto.

### Deliverables
1. **Canvas Renderer (`public/js/canvasRenderer.js`)**
   - [x] Memuat foto pada **resolusi penuh asli** (misal `3000 × 4000 px`), bukan resolusi tampilan layar.
   - [x] **Smart Scaling:** Menghitung skala dinamis (`scale = photoWidth / 1080`) untuk ukuran kartu, *rounded corners*, kotak peta mini, dan tipografi pada foto potret (`3:4`, `9:16`) maupun lanskap (`4:3`).
   - [x] Rendering berurutan 4 lapisan:
     1. Foto asli (sudah dikoreksi orientasinya).
     2. Kartu semi-transparan (`rgba(0, 0, 0, 0.55)`) di bagian bawah dengan *rounded corners* + *badge* kecil di pojok kanan atas.
     3. Gambar peta mini dari `/api/location/static-map` (termasuk pin merah & logo Google) di sisi kiri kartu.
     4. Tipografi sisi kanan: judul wilayah + ikon bendera vektor, *auto-wrap* alamat lengkap + *Plus Code*, koordinat `Lat/Long`, tanggal & waktu (`12/24 jam` + `GMT`), info elevasi/kompas/cuaca, serta baris `Note`.
   - [x] Dukungan *toggle* on/off tiap komponen (cuaca, kompas, elevasi, peta mini, badge, note).
   - [x] Export ke JPEG kualitas `0.92` dengan penamaan rapi (contoh: `GEOTAG_20260302_073100.jpg`).

### Kriteria Selesai
- Output gambar memiliki proporsi kartu, ketajaman teks, dan tata letak konsisten pada foto 1 MP hingga 12+ MP.

---

## Fase 4: UI Responsif, Map Picker, & Kontrol Lengkap (`v0.5.0`) — Selesai
**Tujuan:** Menghadirkan antarmuka *mobile-first* dan *desktop split-view* yang nyaman digunakan di HP maupun laptop.

### Deliverables
1. **Layout & Styling (`public/index.html`, `public/css/style.css`)**
   - [x] **Desktop (2 Kolom):** Panel kiri (60%, *sticky*) untuk area *drag & drop* + Live Canvas Preview + tombol *Download JPG* & *Reset*; Panel kanan (40%, *scrollable*) dengan 4 tab navigasi.
   - [x] **Mobile (1 Kolom Vertikal):** Preview foto di atas (dapat diciutkan/diperbesar 1 ketukan), Tab Kontrol *touch-friendly* di tengah, dan Action Bar melayang di bawah (*Simpan Preset* & *Download Foto*).
   - [x] Halaman/modal login PIN.
2. **State Management & 4 Tab Kontrol (`public/js/app.js`)**
   - [x] **Tab Foto & Preset:** *Drag & drop*, *file picker*, input kamera HP langsung, dan dropdown preset tersimpan.
   - [x] **Tab Lokasi & Peta:** Integrasi `mapPicker.js` (Google Maps JS API + marker drag + Places Autocomplete menggunakan `GOOGLE_BROWSER_KEY`), tombol GPS *"Ambil Lokasi Saya Saat Ini"*, input manual `Lat`/`Long` (termasuk *quick paste* format `-8.250082, 112.487974`), pilihan jenis peta & *zoom*, serta edit manual alamat & *Plus Code*.
   - [x] **Tab Waktu & Sensor:** *Datetime picker*, format 12/24 jam, zona waktu, tombol *"Ambil Cuaca Otomatis"*, serta input manual suhu, kelembapan, angin, kompas (`0°–360°`), dan ketinggian.
   - [x] **Tab Tampilan & Note:** Input `Note`, teks *badge* kanan atas, *toggle* visibilitas elemen, dan skala ukuran kartu overlay.
3. **Auto-Ekstrak EXIF (`src/routes/photo.routes.js`)**
   - [x] Endpoint `POST /api/photo/inspect` menggunakan `exifr` untuk membaca GPS, `dateTimeOriginal`, dimensi, dan orientasi agar form otomatis terisi saat foto dipilih.

### Kriteria Selesai
- Semua kontrol form memperbarui Live Canvas Preview secara *real-time* di desktop dan mobile.

---

## Fase 5: EXIF Writer, Dukungan HEIC, Batch Mode, & Deployment (`v1.0.0`) — Selesai
**Tujuan:** Menyempurnakan kompatibilitas foto iPhone/Android, penanaman ulang metadata EXIF, pengolahan banyak foto, dan kesiapan produksi.

### Deliverables
1. **Dukungan Foto HEIC & Anti-Rotasi (`src/routes/photo.routes.js`)**
   - [x] Konversi otomatis `.heic` dari iPhone ke `.jpg` di backend menggunakan `sharp`.
   - [x] Koreksi otomatis orientasi EXIF agar foto tidak terbalik atau miring saat dirender di canvas.
2. **Penanaman Ulang EXIF (`public/js/exifWriter.js`)**
   - [x] Menyuntikkan kembali koordinat GPS dan *timestamp* hasil suntingan ke metadata EXIF file JPG hasil export menggunakan `piexifjs` agar akurat terbaca di Galeri HP maupun Google Photos.
3. **Mode Batch (Opsional / Lanjutan)**
   - [x] Unggah beberapa foto sekaligus untuk satu titik lokasi dengan opsi waktu seragam atau penambahan selisih waktu otomatis per foto.
4. **Hardening & Deployment**
   - [x] Pembatasan *HTTP Referrer* untuk `GOOGLE_BROWSER_KEY` dan pembatasan API + kuota bulanan pada `GOOGLE_SERVER_KEY` di Google Cloud Console (`DEPLOYMENT.md`).
   - [x] Panduan/konfigurasi deploy ([DEPLOYMENT.md](./DEPLOYMENT.md) untuk PC lokal, Raspberry Pi, atau VPS dengan `pm2`/`systemd` dan HTTPS via Nginx atau Cloudflare Tunnel).

### Kriteria Selesai
- Foto `.heic` dapat diunggah dan di-export sebagai `.jpg` valid dengan EXIF GPS & waktu yang terbaca di Galeri/Google Photos.
- Aplikasi berjalan stabil di belakang HTTPS dengan proteksi PIN aktif.
