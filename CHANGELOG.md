# Changelog

Semua perubahan penting pada proyek **GeoCam** akan dicatat di file ini.

Format mengacu pada [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) dan proyek ini mengikuti [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] - 2026-12-17

### Added
- **Fase 1 (`v0.2.0`):** `server.js`, `package.json`, `.env.example`, `src/db/schema.sql`, `src/db/database.js` (`better-sqlite3`), autentikasi PIN dengan signed *HttpOnly cookie* (`src/middleware/auth.js`), serta CRUD `/api/settings`, `/api/presets`, dan `/api/history` (`src/routes/presets.routes.js`).
- **Fase 2 (`v0.3.0`):** Google Maps reverse geocoding + Time Zone API dengan cache 5 desimal di SQLite, same-origin Static Map PNG proxy dengan cache lokal `cache/maps/` (`src/services/googleMaps.service.js`, `src/routes/location.routes.js`), serta layanan cuaca & elevasi Open-Meteo Forecast/Archive (`src/services/weather.service.js`, `src/routes/weather.routes.js`).
- **Fase 3 (`v0.4.0`):** Engine rendering HTML5 `<canvas>` beresolusi penuh dengan *Smart Scaling*, bendera negara vektor, dan 4 lapisan overlay (`public/js/canvasRenderer.js`).
- **Fase 4 (`v0.5.0`):** Antarmuka responsif Desktop Split-View & Mobile Vertical (`public/index.html`, `public/css/style.css`), Google Maps Picker interaktif + Places Autocomplete (`public/js/mapPicker.js`), state management 4 tab (`public/js/app.js`), dan inspeksi EXIF otomatis (`src/routes/photo.routes.js`).
- **Fase 5 (`v1.0.0`):** Konversi `.heic` & koreksi orientasi EXIF otomatis via `sharp`, penanaman ulang EXIF GPS & `DateTimeOriginal` via `piexifjs` (`public/js/exifWriter.js`), dukungan Mode Batch (waktu seragam atau bertahap), `DEPLOYMENT.md` (PC lokal, Raspberry Pi, VPS via `pm2`/`systemd`, Nginx/Cloudflare Tunnel), serta suite pengujian otomatis (`tests/*.test.js`).

---

## [0.1.0] - 2026-12-17

### Added
- `blueprint.md`: Spesifikasi lengkap arsitektur sistem (Node.js + Express + SQLite), tech stack, strategi keamanan 2 API Key Google Maps, skema 4 tabel SQLite, rancangan endpoint REST API, desain UI responsif Desktop & Mobile, struktur folder proyek, alur rendering foto resolusi penuh, dan rencana 5 tahap pengerjaan.
- `ROADMAP.md`: Roadmap implementasi terstruktur dari Fase 0 hingga rilis `v1.0.0` lengkap dengan deliverables dan kriteria selesai tiap fase.
- `README.md`: Dokumentasi utama proyek mencakup ringkasan fitur, arsitektur, strategi caching, struktur direktori target, daftar endpoint API, dan konfigurasi `.env`.
- `CHANGELOG.md`: Inisialisasi log perubahan proyek.
