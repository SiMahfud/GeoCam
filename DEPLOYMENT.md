# Panduan Keamanan & Deployment GeoCam

Dokumen ini menjelaskan langkah *hardening* Google Maps API Key dan opsi deployment **GeoCam** secara native (Node.js) di PC lokal, Raspberry Pi, atau VPS dengan HTTPS.

---

## 1. Hardening Google Cloud Console (Wajib)

Gunakan **2 API Key terpisah** pada proyek Google Cloud Console agar kuota aman:

| Jenis Key | Lokasi | API yang Diaktifkan | Pembatasan (Restrictions) |
| --- | --- | --- | --- |
| `GOOGLE_SERVER_KEY` | Hanya di `.env` server | **Geocoding API**, **Maps Static API**, **Time Zone API** | **API restrictions:** hanya 3 API tersebut.<br>**Application restrictions:** IP Address server VPS (jika IP statis).<br>**Quotas:** batasi kuota harian/bulanan (misal < 10.000/bulan). |
| `GOOGLE_BROWSER_KEY` | Dikirim ke frontend setelah login PIN | **Maps JavaScript API**, **Places API** | **API restrictions:** hanya 2 API tersebut.<br>**Application restrictions:** **HTTP referrers** khusus domain pribadimu (contoh: `https://geocam.domainmu.com/*` dan `http://localhost:3000/*`). |

---

## 2. Konfigurasi `.env` Produksi

```env
NODE_ENV=production
PORT=3000
APP_PIN=ganti_dengan_pin_kuat
SESSION_SECRET=ganti_dengan_string_acak_panjang_minimal_32_karakter
GOOGLE_SERVER_KEY=AIza...server_key...
GOOGLE_BROWSER_KEY=AIza...browser_key...
```

> **Catatan Keamanan:** Pastikan `APP_PIN` dan `SESSION_SECRET` diganti sebelum mengekspos layanan ke internet.

---

## 3. Opsi Deployment

### A. PC Lokal / Raspberry Pi (Node.js Langsung)
```bash
npm ci --omit=dev
cp .env.example .env
# Edit .env sesuai API Key dan PIN pribadi
npm start
```
Untuk menjaga proses tetap berjalan di latar belakang pada Raspberry Pi / Linux, gunakan `pm2`:
```bash
npm install -g pm2
pm2 start server.js --name geocam
pm2 save
```

### B. VPS Linux (`systemd` Service)
Buat unit service di `/etc/systemd/system/geocam.service` agar server berjalan otomatis saat boot tanpa container:
```ini
[Unit]
Description=GeoCam Node.js Server
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/geocam
ExecStart=/usr/bin/node /var/www/geocam/server.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```
Aktifkan dan jalankan service:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now geocam
```
Folder `data/` (database `geotag.db`) dan `cache/maps/` (cache PNG peta statis) tersimpan langsung di disk lokal server.

---

## 4. HTTPS via Nginx atau Cloudflare Tunnel

### Opsi 1: Nginx Reverse Proxy + Certbot
```nginx
server {
    listen 443 ssl http2;
    server_name geocam.domainmu.com;

    client_max_body_size 55M;

    ssl_certificate /etc/letsencrypt/live/geocam.domainmu.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/geocam.domainmu.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Opsi 2: Cloudflare Tunnel (Cocok untuk PC Rumah / Raspberry Pi tanpa IP Publik)
```bash
cloudflared tunnel --url http://localhost:3000
```
Atau arahkan hostname permanen di Cloudflare Zero Trust ke `http://localhost:3000`. HTTPS otomatis aktif sehingga fitur GPS browser (`navigator.geolocation`) dapat berjalan di HP.
