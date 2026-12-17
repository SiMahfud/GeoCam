## 1. Arsitektur Sistem & Tech Stack

Menggunakan **Node.js + SQLite** adalah keputusan tepat karena memecahkan tiga masalah utama aplikasi geotag berbasis web sekaligus: **keamanan Google Maps API Key**, **masalah CORS saat menggabungkan peta ke gambar**, dan **penghematan kuota API lewat *caching***.

```text
[ Browser / HP (Responsive UI) ]
   │  • Upload File Foto / Kamera
   │  • Map Picker (Google Maps JS API)
   │  • Live Preview & Render Overlay (HTML5 Canvas)
   │
   ▼  (HTTP/JSON & Image Proxy - Same Origin, Bebas CORS)
[ Node.js Backend (Express) ]
   ├── Auth Middleware (PIN / Login Pribadi)
   ├── /api/static-map  ──► Cek Cache ──► Google Maps Static API
   ├── /api/geocode     ──► Cek Cache ──► Google Geocoding API
   ├── /api/weather     ──► Open-Meteo API (Live & Historis sesuai tanggal)
   ├── /api/exif        ──► Baca/Tulis EXIF & Konversi HEIC (sharp/exifr)
   └── /api/presets     ──► SQLite (better-sqlite3)

```

| Komponen | Rekomendasi Teknologi | Alasan Pemilihan |
| --- | --- | --- |
| **Backend Runtime** | **Node.js (v20+) + Express** | Ringan, mudah di-deploy di PC lokal/Raspberry Pi/VPS, ekosistem pengolahan gambar lengkap. |
| **Database** | **SQLite (`better-sqlite3`)** | Cukup 1 file database (`.db`), sangat cepat, tanpa perlu instalasi server database terpisah. |
| **Frontend UI** | **HTML5 + Tailwind CSS + Alpine.js / Vanilla JS** | Tanpa proses *build* rumit, sangat ringan di browser HP, tata letak responsif cepat dibuat. |
| **Peta & Alamat** | **Google Maps Platform** (Maps JS, Static Maps, Geocoding, Places) | Alamat, *Plus Code*, pin merah, dan peta satelit identik dengan foto referensi.

 |
| **Cuaca & Elevasi** | **Open-Meteo API** (Gratis tanpa API Key) | Menyediakan suhu, kelembapan, kecepatan angin, dan ketinggian (*altitude*), termasuk **data cuaca historis** saat tanggal diubah ke masa lalu.

 |
| **Olah Gambar & EXIF** | **HTML5 `<canvas>` + `exifr` + `piexifjs` + `sharp`** | Preview instan di browser, baca/tulis metadata EXIF JPG, dan konversi format HEIC dari iPhone. |

---

## 2. Daftar Fitur Lengkap (Inti + Tambahan Penting)

### Fitur Inti (Sesuai Kebutuhanmu)

* **Input Foto Fleksibel:** Unggah foto dari galeri/file (*drag & drop* atau *file picker*), ditambah opsi sekunder untuk langsung mengambil dari kamera HP.
* **Kontrol Lokasi Ganda:**
* **Input Manual:** Ketik langsung nilai `Latitude` dan `Longitude` (mendukung tempel cepat format dari Google Maps seperti `-8.250082, 112.487974`).
* **Map Picker Interaktif:** Geser pin langsung di peta Google Maps, pencarian nama tempat (*Places Autocomplete*), atau tombol *"Ambil Lokasi Saya Saat Ini"* (GPS).


* **Kontrol Waktu Penuh:** Atur tanggal, jam, format 12/24 jam (seperti `02/03/26 07:31 AM`), dan zona waktu (misal `GMT +07:00`) secara manual maupun otomatis.


* **Layout Kartu Geotag Identik:** Kotak peta satelit mini di kiri bawah, judul wilayah + bendera negara, alamat lengkap + *Plus Code*, koordinat `Lat/Long`, waktu, ketinggian, kompas, data cuaca, *badge* aplikasi, dan baris `Note`.



### Fitur Tambahan Penting (Yang Sering Terlewat)

1. **Auto-Ekstrak EXIF Saat Upload Foto:** Begitu file foto dipilih, sistem otomatis membaca metadata EXIF aslinya (GPS & tanggal pengambilan foto) untuk mengisi form secara otomatis—kamu tinggal koreksi jika perlu.
2. **EXIF Injection pada File Hasil:** Selain menempelkan stiker visual di bawah foto, koordinat GPS dan *timestamp* yang sudah diatur juga **ditanamkan ulang ke metadata EXIF file JPG hasil export** agar tetap terbaca akurat di Galeri HP atau Google Photos.
3. **Sinkronisasi Cuaca Historis:** Jika kamu mengatur waktu ke tanggal lampau (misalnya 2 minggu lalu pukul 07:31), backend otomatis mengambil data cuaca historis dari Open-Meteo pada jam dan lokasi tersebut agar suhu, kelembapan, dan angin tetap realistis.


4. **Edit Teks & Toggle Elemen Bebas:**
* Semua hasil *auto-fetch* (alamat, *Plus Code*, suhu, kelembapan, angin, kompas, ketinggian) tetap bisa diedit manual di form.
* Sakelar (*toggle*) untuk menyembunyikan/menampilkan elemen tertentu (misal: matikan cuaca/kompas, ubah teks `Note`, pilih jenis peta `satellite`/`hybrid`/`roadmap`, atur *zoom* peta mini 14–20).


5. **Preset Lokasi & Template (SQLite):** Simpan kombinasi lokasi, alamat kustom, dan catatan yang sering dipakai (misal: preset *"Rumah"*) agar cukup 1 klik saat butuh.


6. **Smart Scaling & Anti-Rotasi:** Ukuran kotak overlay, peta mini, dan *font* diskalakan proporsional berdasarkan lebar piksel foto asli (potret 3:4, 9:16, maupun lanskap 4:3) agar hasilnya tetap tajam dan tidak kekecilan, serta otomatis memperbaiki rotasi orientasi EXIF foto HP.
7. **Dukungan Foto HEIC (iPhone):** Jika file yang diunggah berformat `.heic`, backend otomatis mengonversinya ke `.jpg` menggunakan `sharp` agar bisa dirender browser.
8. **Proteksi Akses Pribadi (PIN/Password):** Mencegah orang lain yang menemukan alamat webmu menguras kuota Google Maps API.
9. **Mode Batch (Opsional):** Unggah beberapa foto sekaligus untuk satu titik lokasi yang sama (dengan pilihan waktu seragam atau ditambah selisih otomatis beberapa menit per foto).

---

## 3. Strategi Keamanan & Penghematan Google Maps API

Gunakan **2 API Key terpisah** di Google Cloud Console:

| Jenis Key | Lokasi Penyimpanan | API yang Diaktifkan | Pembatasan Wajib (Restriction) |
| --- | --- | --- | --- |
| **Server Key** | File `.env` di Node.js (tidak pernah dikirim ke browser) | Geocoding API, Maps Static API, Time Zone API | Batasi hanya untuk 3 API tersebut + pasang *quota limit* di bawah 10.000/bulan. |
| **Browser Key** | Frontend HTML/JS | Maps JavaScript API, Places API (opsional) | Batasi *HTTP Referrer* khusus ke domain pribadimu (misal `[https://geotag.domainmu.com/](https://geotag.domainmu.com/)*`). |

**Mekanisme Caching SQLite:** Koordinat dibulatkan ke 5 angka desimal (akurasi ~1 meter). Jika koordinat + level *zoom* pernah diminta sebelumnya, Node.js langsung mengambil alamat dan file gambar peta mini dari cache lokal tanpa memanggil Google Maps API lagi.

---

## 4. Skema Database SQLite

Cukup 4 tabel ringan untuk mendukung *preset*, *caching*, riwayat, dan pengaturan bawaan:

```sql
-- 1. Preset lokasi yang sering digunakan
CREATE TABLE presets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,                  -- misal: "Rumah"
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    title_override TEXT,                 -- misal: "Sumbermanjing Kulon, Jawa Timur, Indonesia"
    address_override TEXT,               -- alamat lengkap + plus code
    default_note TEXT,                   -- misal: "Rumah"
    map_zoom INTEGER DEFAULT 17,
    map_type TEXT DEFAULT 'hybrid',      -- satellite | hybrid | roadmap
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Cache Google Geocoding & Static Map (hemat kuota API)
CREATE TABLE location_cache (
    cache_key TEXT PRIMARY KEY,          -- format: "lat5_lng5" misal "-8.25008_112.48797"
    title TEXT,
    full_address TEXT,
    plus_code TEXT,
    country_code TEXT,                   -- untuk ikon bendera (misal: "ID")
    timezone_id TEXT,                    -- misal: "Asia/Jakarta"
    utc_offset TEXT,                     -- misal: "GMT +07:00"
    elevation REAL,
    raw_json TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. Riwayat pembuatan foto (metadata saja agar disk hemat)
CREATE TABLE render_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    original_filename TEXT,
    lat REAL,
    lng REAL,
    captured_at TEXT,                    -- waktu yang tercetak di foto
    note TEXT,
    overlay_config_json TEXT,            -- snapshot data cuaca, alamat, kompas, dll.
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 4. Pengaturan default aplikasi
CREATE TABLE app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

```

---

## 5. Rancangan Endpoint API (Node.js)

| Method & Endpoint | Fungsi |
| --- | --- |
| `POST /api/auth/login` | Verifikasi PIN/password pribadi (simpan sesi di *HttpOnly cookie*). |
| `POST /api/photo/inspect` | Menerima file foto (termasuk HEIC), konversi jika perlu, lalu mengembalikan data EXIF (`lat`, `lng`, `dateTimeOriginal`, dimensi) agar form terisi otomatis. |
| `GET /api/location/reverse?lat=&lng=` | Cek tabel `location_cache`; jika belum ada, panggil Google Geocoding + Time Zone API, simpan ke SQLite, lalu kembalikan alamat, *Plus Code*, kode negara, dan zona waktu. |
| `GET /api/location/static-map?lat=&lng=&zoom=&type=` | **Image Proxy** untuk Google Maps Static API. Menyimpan file PNG sementara di folder `/cache/maps/` dan mengirimkannya ke browser dengan header *same-origin* sehingga aman dirender ke `<canvas>`. |
| `GET /api/weather?lat=&lng=&datetime=` | Memanggil Open-Meteo (Forecast API untuk hari ini, Archive API untuk tanggal lalu) untuk mendapatkan suhu, kelembapan, kecepatan angin, dan elevasi.

 |
| `GET/POST/DELETE /api/presets` | CRUD lokasi favorit. |
| `GET/POST /api/history` | Menyimpan dan menampilkan riwayat parameter foto terakhir agar mudah diulang. |
| `GET/PUT /api/settings` | Menyimpan preferensi bawaan (teks *badge*, format jam, kualitas JPEG export, visibilitas elemen). |

---

## 6. Desain UI Responsif (Mobile-First & Desktop)

Tampilan dirancang agar nyaman dipakai cepat dari HP maupun diedit detail dari laptop:

* **Tampilan Desktop (2 Kolom / *Split View*):**
* **Panel Kiri (60% lebar, *sticky*):** Area *drag & drop* foto sekaligus **Live Canvas Preview** yang langsung berubah *real-time* setiap kali koordinat, waktu, atau catatan diketik. Dilengkapi tombol cepat *Download JPG* (resolusi penuh) dan *Reset*.
* **Panel Kanan (40% lebar, *scrollable*):** Navigasi 4 Tab ringkas:
1. **Foto & Preset:** Pilih file / kamera + dropdown pilih preset tersimpan.
2. **Lokasi & Peta:** Peta Google Maps interaktif (*click/drag marker* + kotak cari alamat), tombol GPS, input manual `Lat`/`Long`, jenis peta & *zoom* peta mini, plus kotak edit alamat & *Plus Code*.
3. **Waktu & Sensor:** Pemilih tanggal/jam (*datetime picker*), zona waktu, tombol *"Ambil Cuaca Otomatis"*, serta input manual suhu, kelembapan, angin, kompas (`0°–360°`), dan ketinggian.
4. **Tampilan & Note:** Input teks `Note`, teks *badge* kanan atas, *toggle* on/off tiap komponen, dan skala ukuran kartu overlay.




* **Tampilan Mobile (1 Kolom Vertikal):**
* Bagian atas menampilkan **Preview Foto** (bisa diciutkan/diperbesar dengan 1 ketukan agar tidak menghalangi keyboard saat mengetik).
* Bagian tengah berupa **Tab Kontrol** yang sama dengan tombol berukuran ramah jari (*touch-friendly*).
* Bagian bawah berupa **Action Bar melayang** berisi tombol *"Simpan Preset"* dan *"Download Foto"*.



---

## 7. Struktur Folder Proyek

```text
geotag-app/
├── .env                        # GOOGLE_SERVER_KEY, GOOGLE_BROWSER_KEY, APP_PIN, PORT
├── package.json
├── server.js                   # Entry point Express
├── src/
│   ├── db/
│   │   ├── database.js         # Koneksi better-sqlite3 & auto-init tabel
│   │   └── schema.sql
│   ├── middleware/
│   │   └── auth.js             # Proteksi PIN / session cookie
│   ├── routes/
│   │   ├── location.routes.js  # Geocode & Static Map proxy + cache
│   │   ├── weather.routes.js   # Integrasi Open-Meteo (live & historis)
│   │   ├── photo.routes.js     # Konversi HEIC & ekstrak EXIF
│   │   └── presets.routes.js   # CRUD Preset, History, Settings
│   └── services/
│       ├── googleMaps.service.js
│       └── weather.service.js
├── cache/
│   └── maps/                   # Cache PNG peta satelit mini
├── data/
│   └── geotag.db               # File database SQLite
└── public/
    ├── index.html              # UI Responsif
    ├── css/
    │   └── style.css
    └── js/
        ├── app.js              # State management form & API calls
        ├── mapPicker.js        # Kontrol Google Maps JS & marker drag
        ├── canvasRenderer.js   # Engine gambar overlay persis referensi (Hi-Res)
        └── exifWriter.js       # Penanaman metadata EXIF GPS & waktu ke JPG

```

---

## 8. Alur Rendering Foto (Agar Tajam & Persis Aslinya)

1. **Baca Foto Asli:** Foto dimuat pada resolusi penuh aslinya (misal `3000 × 4000 px`), bukan resolusi tampilan layar.
2. **Hitung Skala Dinamis:** Tentukan faktor skala `scale = photoWidth / 1080` agar tinggi kartu, radius sudut membulat, ukuran kotak peta mini, dan ukuran font selalu terlihat identik baik di foto 1 MP maupun 12 MP.
3. **Gambar Lapisan Secara Berurutan di `<canvas>`:**
* **Layer 1:** Foto asli.
* **Layer 2:** Kotak latar belakang semi-transparan (`rgba(0, 0, 0, 0.55)`) di bagian bawah dengan *rounded corners* + *badge* kecil di pojok kanan atas kartu.


* **Layer 3:** Gambar peta mini dari `/api/location/static-map` (sudah termasuk pin merah & logo Google, aman dari CORS) di sisi kiri kartu.


* **Layer 4:** Tipografi sisi kanan — judul wilayah + ikon bendera SVG, *auto-wrap* alamat lengkap + *Plus Code*, koordinat `Lat/Long`, tanggal & waktu, info elevasi/kompas/cuaca, dan garis/baris `Note`.




4. **Export & Tanam EXIF:** Ekspor canvas ke JPEG (kualitas `0.92`), suntikkan metadata EXIF GPS + tanggal kustom via `piexifjs`, lalu picu unduhan otomatis dengan nama file rapi seperti `GEOTAG_20260302_073100.jpg`.

---

## 9. Rencana Tahap Pengerjaan (Roadmap)

1. **Tahap 1 (Pondasi):** Setup Node.js, Express, SQLite, `.env`, dan middleware login PIN.
2. **Tahap 2 (Integrasi API & Cache):** Bangun proxy Static Maps, Reverse Geocoding + cache SQLite, dan integrasi Open-Meteo.
3. **Tahap 3 (Canvas Engine):** Bangun `canvasRenderer.js` hingga tata letak, font, bendera, dan proporsi kartunya cocok dengan fotomu.


4. **Tahap 4 (UI Responsif & Map Picker):** Integrasikan upload file + baca EXIF, Google Maps picker, kontrol waktu/cuaca, dan manajemen preset.
5. **Tahap 5 (EXIF Writer & Deploy):** Tambahkan penulisan ulang EXIF, dukungan HEIC, lalu *deploy* (bisa jalan lokal di PC, Raspberry Pi, atau VPS dengan HTTPS via Nginx/Cloudflare Tunnel).