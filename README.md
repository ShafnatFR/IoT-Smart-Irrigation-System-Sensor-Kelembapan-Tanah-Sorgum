# Kebun Pintar — IoT Smart Irrigation Sorgum

Aplikasi web + alat IoT untuk memantau dan menyiram lahan sorgum dari HP.
Dipakai di lahan sorgum **KWT Melati** (PKM).

**Live:** https://kebun-pintar.kii.lat

## Fitur

- Login Google, tiap pengguna hanya melihat petak/alat miliknya.
- Beranda: kondisi petak, kelembapan terakhir, status alat online/offline, cuaca lokasi (Open-Meteo).
- Siram & Jadwal: mulai/hentikan pompa dari jarak jauh, pilih durasi.
- Grafik & Catatan: riwayat kelembapan dan riwayat penyiraman dari database.
- Panel admin: buat alat baru (UID + token), ganti token, pantau semua alat.

## Arsitektur

```
ESP32 (relay pompa / sensor) ──HTTPS──> /api/device/*, /api/readings   (UID + token alat)
Browser (HP)                 ──HTTPS──> /api/*                         (cookie sesi Google)
                                         │
                              Express (server/index.js) ──> PostgreSQL
                              + build React statis (dist/)
```

Tidak memakai broker: alat mengambil perintah dengan pola *pull* (polling tiap 5 detik).
Polling itu sekaligus heartbeat, jadi alat pompa tanpa sensor tetap tampil online.

| Bagian | Teknologi | Lokasi |
|---|---|---|
| Frontend | React 19, Vite, Tailwind 4, TypeScript | `src/` |
| Backend | Node.js, Express, `pg` | `server/index.js` |
| Database | PostgreSQL 15+ | `db/schema-node.sql` |
| Firmware | ESP32 (Arduino), ArduinoJson | `firmware/kebun_pintar/` |
| Hosting | Kroombox Panel (situs `kebun-pintar` + backend `kebun-pintar-api`, port 5128) | — |

## Menjalankan lokal

Butuh Node.js 20+ dan PostgreSQL.

```bash
npm install
cp .env.example .env              # isi DATABASE_URL, GOOGLE_CLIENT_ID/SECRET, ADMIN_EMAILS
psql "$DATABASE_URL" -f db/schema-node.sql
npm run build                     # build frontend ke dist/
npm start                         # server + API di http://localhost:3000
```

Untuk mengembangkan UI saja: `npm run dev` (Vite, port 3000).
Tanpa `DATABASE_URL` server tetap hidup, endpoint yang butuh DB membalas `503`.

### Variabel lingkungan

| Nama | Isi |
|---|---|
| `DATABASE_URL` | koneksi Postgres (di Kroombox diisi panel) |
| `PORT` | port server (produksi 5128) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google OAuth, lihat `docs/oauth-google-setup.md` |
| `ADMIN_EMAILS` | email Google admin, dipisah koma |
| `SESSION_COOKIE_SECURE` | `false` kalau diakses lewat http lokal |
| `VITE_FARM_LAT`, `VITE_FARM_LON` | koordinat kebun untuk cuaca |

File `.env` tidak boleh di-commit.

## API

Kredensial alat dikirim lewat header `x-device-uid` dan `x-device-token`.

| Endpoint | Kredensial | Fungsi |
|---|---|---|
| `GET /api/device/commands` | alat | ambil perintah `start`/`stop` yang tertunda (juga heartbeat) |
| `POST /api/device/commands/:id/ack` | alat | `{ "result": "ok" \| "failed" }` |
| `GET /api/device/status` | alat | ambang kering, mode otomatis, kelembapan terakhir |
| `POST /api/readings` | alat | kirim bacaan sensor `{ moisture, temperature?, humidity?, battery?, seq? }` |
| `GET/POST /api/petaks`, `PATCH /api/petaks/:id` | sesi | kelola petak milik pengguna |
| `POST /api/petaks/:id/water` | sesi | `{ "action": "start", "duration_min": 5-60 }` atau `{ "action": "stop" }` |
| `GET /api/petaks/:id/readings?hours=24` | sesi | data grafik |
| `GET /api/watering-events` | sesi | riwayat penyiraman |
| `POST /api/petaks/:id/rotate` | sesi | ganti token alat |
| `GET/POST /api/admin/devices`, `GET /api/admin/users` | admin | generator & daftar alat |
| `GET /api/health` | — | cek server dan database |

Alur perintah pompa: web membuat perintah `pending` → alat mengambilnya (`sent`) →
alat menyalakan relay lalu `ack` (`acked`). Perintah tanpa ack 60 detik menjadi `expired`.
Detail desain dan keamanan: `docs/PRD-backend-iot.md`, `docs/backend-iot-plan.md`, `db/README.md`.

## Firmware ESP32

Sketch: [`firmware/kebun_pintar/`](firmware/kebun_pintar/)

Perangkat keras yang sudah dites: ESP32 DevKit 30 pin, modul relay 1 channel 5 V (**aktif LOW**)
di pin **D26**, pompa celup 220 V 300 W (relay memutus kabel fasa/L).

1. Buat alat di web: **Admin → Generator alat**. Catat UID dan token (token hanya tampil sekali).
2. Salin `config.example.h` menjadi `config.h`, isi WiFi, `SERVER_URL`, `DEVICE_UID`, `DEVICE_TOKEN`.
3. Arduino IDE → board **ESP32 Dev Module** → install library **ArduinoJson** → Upload.
   Kalau muncul "Failed to connect", tahan tombol BOOT saat "Connecting...".
4. Buka Serial Monitor (115200). Alat akan tampil online di web dalam ±5 detik.

Pengaman di firmware:

- Relay di-set OFF **sebelum** pin dijadikan OUTPUT saat boot.
- Pompa maksimal 15 menit per perintah (durasi lebih panjang dari web dipotong).
- Failsafe: pompa mati kalau 60 detik tidak terhubung ke server.
- Tiap perintah dijalankan sekali; kalau ack `start` gagal, pompa dimatikan.

`config.h` berisi rahasia dan sudah di-`.gitignore`.

## Keselamatan listrik

Instalasi di lapangan **tanpa arde dan RCBO**. Cabut steker sebelum menyentuh kolam, pompa, atau
rangkaian 220 V, dan jangan menyalakan pompa dari jarak jauh saat ada orang yang sedang memegang rangkaian.

## Deploy (Kroombox)

Situs `kebun-pintar` mengambil kode dari branch `Shafnat/responsive-tablet-desktop`,
build `npm install --include=dev && npm run build`, lalu backend `kebun-pintar-api`
dijalankan dari folder yang sama (PM2, port 5128, path `/api`).
Setelah push, jalankan **Redeploy** di panel kalau deploy otomatis tidak terpicu.
Perubahan skema dijalankan manual dengan `db/schema-node.sql` (idempoten).

## Tim

PKM IoT Penyiraman Sorgum — KWT Melati.
