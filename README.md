# Web Application Firewall (WAF) & Security Command Center

Proyek ini menggabungkan WAF berbasis Node.js/Express dengan dashboard SOC berbasis React untuk memeriksa request, memblokir aktivitas mencurigakan, menyimpan telemetri di MongoDB, dan membantu admin meninjau insiden.

## Arsitektur

```mermaid
flowchart LR
    Browser[Browser Admin] -->|UI dan /api| Nginx[Nginx Dashboard :80]
    Nginx -->|/api reverse proxy| WAF[WAF Backend :3000]
    WAF -->|Mongoose| Mongo[MongoDB :27017]
    Mongo --> Volume[(Persistent Volume)]
    WAF -.->|Alert opsional| Discord[Discord Webhook]
```

Dalam deployment Docker Compose, hanya port dashboard `80` yang dipublikasikan ke host. Nginx meneruskan request `/api/` ke `waf-backend:3000`; backend dan MongoDB hanya tersedia di jaringan internal Compose. Pada mode pengembangan lokal, Vite berjalan di port `5173`, backend di `3000`, dan MongoDB lokal di `27017`.

## Fitur keamanan

- **SQL Injection:** mendeteksi signature SQL berbahaya pada URL dan memblokir request dengan HTTP `403`.
- **Cross-Site Scripting (XSS):** mendeteksi pola script/event handler mencurigakan dan memblokir request dengan HTTP `403`.
- **Path Traversal:** mendeteksi traversal direktori dan memblokir request dengan HTTP `403`.
- **Honeypot:** endpoint `/wp-admin` mencatat pemindaian dan merespons HTTP `401`.
- **Rate Limiting:** membatasi 15 request per menit per IP dan mencatat pelanggaran dengan HTTP `429`.
- **JWT Authentication:** login admin menghasilkan token 8 jam; API log, blacklist IP, dan aturan dinamis dilindungi token.
- **Discord Alerting:** mengirim alert untuk ancaman terdeteksi dan honeypot, dengan mention opsional melalui `DISCORD_USER_ID`.
- **IP Blacklist:** admin dapat memblokir IP dan mengaktifkan kembali akses melalui dashboard.
- **Forensic Log Export:** mengunduh log yang ditampilkan sebagai CSV atau JSON.
- **Dynamic Detection Rules:** admin dapat menambah, menonaktifkan/mengaktifkan, dan menghapus signature regex tersimpan di MongoDB.

Dashboard menampilkan ringkasan insiden, log keamanan yang diperbarui berkala, kontrol blacklist, dan manajemen aturan deteksi.

## Konfigurasi environment

Salin template root ke `.env`, lalu isi nilai yang sesuai. Di PowerShell, salin template hanya jika `.env` belum ada:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Jangan commit `.env` atau menggunakan placeholder untuk deployment.

```text
MONGO_URI=mongodb://127.0.0.1:27017/waf_security
JWT_SECRET=<secret-random-yang-panjang>
ADMIN_USERNAME=<username-admin>
ADMIN_PASSWORD=<password-admin-yang-kuat>
DISCORD_WEBHOOK_URL=<opsional>
DISCORD_USER_ID=<opsional>
```

Template tersedia di `.env.example`. `MONGO_URI` dapat dihilangkan saat backend lokal memakai fallback bawaan. Pada Docker Compose, URI backend diatur ke `mongodb://mongodb:27017/waf_security` agar menggunakan DNS layanan MongoDB internal. Kredensial admin dan `JWT_SECRET` harus ditentukan sebelum deployment Compose.

Dashboard menggunakan `VITE_API_URL` saat build. Jika tidak disetel, URL API lokal adalah `http://localhost:3000`; Compose mengaturnya menjadi string kosong agar request memakai path relatif dan melewati proxy Nginx.

## Menjalankan secara lokal

Prasyarat: Node.js 22 atau lebih baru, npm, dan MongoDB yang berjalan di `127.0.0.1:27017`.

1. Pastikan `.env` sudah disiapkan (jangan menimpa berkas yang sudah ada), kemudian ganti placeholder `JWT_SECRET`, `ADMIN_USERNAME`, dan `ADMIN_PASSWORD`.
2. Dari direktori root, instal dependencies dan jalankan backend:

   ```bash
   npm install
   node index.js
   ```

3. Di terminal lain, jalankan dashboard development server:

   ```bash
   cd dasbor-keamanan
   npm install
   npm run dev
   ```

4. Buka `http://localhost:5173` dan masuk menggunakan `ADMIN_USERNAME` serta `ADMIN_PASSWORD` dari `.env`.

Backend lokal tersedia di `http://localhost:3000`. Jika `VITE_API_URL` tidak ditentukan, dashboard memakai alamat tersebut secara otomatis. Pastikan MongoDB berjalan sebelum mengakses fitur yang menyimpan atau membaca data.

## Deployment dengan Docker Compose

Prasyarat: Docker Engine dan Docker Compose v2.

1. Pastikan `.env` root tersedia (jangan menimpa `.env` yang sudah ada). Jika belum ada, salin `.env.example` menjadi `.env`, lalu atur `JWT_SECRET` dan `ADMIN_PASSWORD` ke nilai rahasia yang kuat.
2. Bangun image dan jalankan layanan:

   ```bash
   docker compose up --build -d
   ```

3. Akses dashboard di `http://localhost`. Login menggunakan kredensial admin dari `.env`.
4. Periksa status dan log layanan:

   ```bash
   docker compose ps
   docker compose logs -f waf-backend waf-dashboard mongodb
   ```

Compose menjalankan:

- `waf-dashboard`: Nginx dan berkas statis React, dipublikasikan pada host port `80`.
- `waf-backend`: Express pada port container `3000`, hanya tersedia di jaringan internal Compose.
- `mongodb`: MongoDB pada port container `27017`, hanya tersedia di jaringan internal dengan volume bernama `mongodb_data`.

Menghentikan stack dengan `docker compose down` mempertahankan data MongoDB. Perintah `docker compose down -v` menghapus volume dan seluruh data persisten; gunakan hanya jika memang ingin menghapus data tersebut.

Untuk memeriksa file Compose pada lingkungan yang memiliki Docker, jalankan `docker compose config`. Untuk deployment publik, siapkan HTTPS/TLS pada reverse proxy atau load balancer di depan dashboard dan kelola secret melalui secret manager yang sesuai.

## Pemeriksaan kualitas

```bash
npx eslint .
cd dasbor-keamanan
npm run lint
npm run build
```

## Catatan keamanan

Proyek ini ditujukan untuk pembelajaran dan pengujian pada lingkungan terkontrol. Signature deteksi bersifat dasar dan tidak menjamin perlindungan dari seluruh serangan. Tinjau aturan, kredensial, jaringan, HTTPS, dan kebutuhan operasional sebelum digunakan di lingkungan produksi.
