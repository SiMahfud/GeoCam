# GeoCam

Aplikasi web geotagging foto pribadi berbasis **Node.js + Express + SQLite** yang dirancang untuk menghasilkan foto dengan kartu overlay geotag (peta satelit mini, alamat, *Plus Code*, koordinat, waktu, cuaca historis, kompas, elevasi, dan catatan) beresolusi penuh serta menyuntikkan ulang metadata EXIF ke file hasil export.

> **Status Proyek:** Implementasi **v1.0.0** selesai (Fase 0–5). Lihat [ROADMAP.md](./ROADMAP.md), [DEPLOYMENT.md](./DEPLOYMENT.md), dan [blueprint.md](./blueprint.md).

---

## Fitur Utama (Sesuai Blueprint)

### Fitur Inti
- **Input Foto Fleksibel:** *Drag & drop*, *file picker*, dan pengambilan langsung dari kamera HP.
- **Kontrol Lokasi Ganda:**
  - Input manual `Latitude` dan `Longitude` (mendukung tempel cepat format Google Maps, misal `-8.250082, 112.487974`).
  - *Map Picker* interaktif berbasis Google Maps JS API (geser pin, pencarian tempat via Places Autocomplete, dan tombol GPS perangkat).
- **Kontrol Waktu Penuh:** Pengaturan tanggal, jam, format 12/24 jam, dan zona waktu (`GMT +07:00`, dll.) secara otomatis maupun manual.
- **Kartu Geotag Identik & Real-Time Preview:** Kotak peta satelit mini, judul wilayah + bendera negara SVG, alamat lengkap + *Plus Code*, koordinat `Lat/Long`, waktu, elevasi, kompas, cuaca, *badge* aplikasi, dan baris `Note`.

### Fitur Tambahan
1. **Auto-Ekstrak EXIF:** Otomatis membaca GPS dan waktu pengambilan foto asli (`exifr`) saat foto diunggah.
2. **EXIF Injection pada Hasil Export:** Menanamkan ulang koordinat GPS dan *timestamp* ke metadata EXIF file JPG hasil export (`piexifjs`) agar terbaca di Galeri HP / Google Photos.
3. **Sinkronisasi Cuaca Historis:** Mengambil data cuaca terkini atau historis sesuai tanggal/jam foto dari Open-Meteo (tanpa API Key).
4. **Edit Manual & Toggle Elemen:** Semua nilai *auto-fetch* dapat diubah manual, serta tersedia sakelar on/off tiap komponen, jenis peta (`satellite`/`hybrid`/`roadmap`), dan *zoom* (`14–20`).
5. **Preset Lokasi & Riwayat:** Simpan preset lokasi favorit (misal *"Rumah"*) dan riwayat parameter render di SQLite.
6. **Smart Scaling & Anti-Rotasi:** Skala kartu proporsional (`photoWidth / 1080`) untuk berbagai resolusi & rasio foto serta perbaikan orientasi EXIF otomatis.
7. **Dukungan HEIC (iPhone):** Konversi otomatis `.heic` ke `.jpg` di backend menggunakan `sharp`.
8. **Proteksi Akses Pribadi:** Autentikasi PIN/password dengan *HttpOnly cookie* untuk melindungi kuota API pribadi.
9. **Mode Batch (Opsional):** Proses beberapa foto sekaligus pada satu lokasi dengan waktu seragam atau bertahap otomatis.

---

## Arsitektur & Tech Stack

Menggunakan **Node.js + SQLite** memecahkan 3 tantangan utama geotag berbasis web: keamanan `GOOGLE_SERVER_KEY`, bebas **CORS** saat menggambar peta statis ke `<canvas>`, dan penghematan kuota lewat *caching*.

```text
[ Browser / HP (Responsive UI) ]
   │  • Upload File Foto / Kamera
   │  • Map Picker (Google Maps JS API)
   │  • Live Preview & Render Overlay (HTML5 Canvas)
   │
   ▼  (HTTP/JSON & Image Proxy - Same Origin, Bebas CORS)
[ Node.js Backend (Express) ]
   ├── Auth Middleware (PIN / Login Pribadi)
   ├── /api/location/static-map  ──► Cek Cache ──► Google Maps Static API
   ├── /api/location/reverse     ──► Cek Cache ──► Google Geocoding + Time Zone API
   ├── /api/weather              ──► Open-Meteo API (Live & Historis)
   ├── /api/photo/inspect        ──► Baca EXIF & Konversi HEIC (sharp / exifr)
   └── /api/presets & /history   ──► SQLite (better-sqlite3)
```

| Komponen | Teknologi |
| --- | --- |
| **Backend Runtime** | Node.js (v20+) + Express |
| **Database** | SQLite (`better-sqlite3`) |
| **Frontend UI** | HTML5 + Tailwind CSS + Alpine.js / Vanilla JS |
| **Peta & Alamat** | Google Maps Platform (Maps JS, Static Maps, Geocoding, Time Zone, Places) |
| **Cuaca & Elevasi** | Open-Meteo API (Forecast & Archive) |
| **Olah Gambar & EXIF** | HTML5 `<canvas>`, `exifr`, `piexifjs`, `sharp` |

---

## Strategi Keamanan & Caching API

Aplikasi memisahkan penggunaan API Key Google Cloud Console menjadi dua:
- **Server Key (`.env`, tidak pernah dikirim ke browser):** Hanya diaktifkan untuk Geocoding API, Maps Static API, dan Time Zone API dengan pembatasan kuota.
- **Browser Key (Frontend):** Untuk Maps JavaScript API dan Places API dengan pembatasan *HTTP Referrer* khusus ke domain pribadi.

**Caching SQLite & Lokal:** Koordinat dibulatkan ke **5 angka desimal** (`lat5_lng5`, akurasi ~1 meter). Permintaan alamat dan gambar peta mini dengan koordinat + level *zoom* yang sama akan dilayani dari tabel `location_cache` dan folder `cache/maps/` tanpa memanggil Google API ulang.

---

## Struktur Proyek (Target Implementasi)

```text
geotag-app/
├── .env                        # GOOGLE_SERVER_KEY, GOOGLE_BROWSER_KEY, APP_PIN, PORT
├── package.json
├── server.js                   # Entry point Express
├── src/
│   ├── db/
│   │   ├── database.js         # Koneksi better-sqlite3 & auto-init tabel
│   │   └── schema.sql          # Skema presets, location_cache, render_history, app_settings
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
        ├── canvasRenderer.js   # Engine gambar overlay Hi-Res
        └── exifWriter.js       # Penanaman metadata EXIF GPS & waktu ke JPG
```

---

## Rancangan Endpoint API

| Method & Endpoint | Deskripsi |
| --- | --- |
| `POST /api/auth/login` | Verifikasi `APP_PIN` dan menyimpan sesi pada *HttpOnly cookie*. |
| `POST /api/photo/inspect` | Menerima file foto (termasuk HEIC), konversi jika perlu, dan ekstrak EXIF (`lat`, `lng`, `dateTimeOriginal`, dimensi). |
| `GET /api/location/reverse?lat=&lng=` | Reverse geocoding & zona waktu dengan cache SQLite (`location_cache`). |
| `GET /api/location/static-map?lat=&lng=&zoom=&type=` | Image proxy untuk Google Maps Static API dengan cache PNG lokal. |
| `GET /api/weather?lat=&lng=&datetime=` | Mengambil suhu, kelembapan, kecepatan angin, dan elevasi dari Open-Meteo. |
| `GET/POST/DELETE /api/presets` | CRUD preset lokasi favorit. |
| `GET/POST /api/history` | Menyimpan dan menampilkan riwayat parameter foto. |
| `GET/PUT /api/settings` | Mengelola pengaturan default aplikasi. |

---

## Konfigurasi Environment (`.env`)

Saat implementasi dimulai (Fase 1), buat file `.env` pada root proyek:

```env
PORT=3000
APP_PIN=123456
GOOGLE_SERVER_KEY=your_server_api_key_here
GOOGLE_BROWSER_KEY=your_browser_api_key_here
```

---

## Dokumentasi Terkait
- [blueprint.md](./blueprint.md) — Dokumen spesifikasi arsitektur, skema database, UI, dan alur rendering.
- [ROADMAP.md](./ROADMAP.md) — Rencana pengembangan bertahap dari pondasi hingga rilis `v1.0.0`.
- [CHANGELOG.md](./CHANGELOG.md) — Catatan perubahan proyek per versi.
