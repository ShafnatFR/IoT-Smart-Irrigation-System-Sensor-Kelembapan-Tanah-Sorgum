# PRD — Backend IoT Kebun Pintar (v1)

Status: draft kerja · Pemilik: Shafnat · Repo: `IoT-Smart-Irrigation-System-Sensor-Kelembapan-Tanah-Sorgum`
Dokumen pendamping: `docs/backend-iot-plan.md` (detail teknis & tabel ancaman)

## 1. Latar belakang

Aplikasi Kebun Pintar sekarang punya frontend React (Beranda, Siram & Jadwal, Grafik, Catatan,
Pengaturan, admin) dan backend Node + Postgres yang sudah bisa login Google, menyimpan petak, dan
menerima bacaan sensor lewat `POST /api/readings`. Masalahnya:

- Hampir semua angka di UI masih data contoh (`src/data/initialData.ts`): kelembapan, grafik 7 hari,
  riwayat siram tidak berasal dari DB.
- Alat IoT belum punya jalur perintah: tombol "Mulai Siram" hanya mengubah state di browser.
- Pengamanan jalur alat masih longgar (perbandingan token tidak waktu-konstan, retry bisa
  menggandakan baris, tidak ada rate limit, jam alat tidak divalidasi).

Tujuan PRD: menyepakati perilaku backend v1, batas keamanan antar pengguna, dan urutan kerja.

## 2. Tujuan & ukuran keberhasilan

| Tujuan | Ukuran |
|---|---|
| Data nyata menggantikan mock | Beranda/Grafik/Catatan membaca `/api/petaks/:id/readings` & `/api/watering-events`; tidak ada angka contoh saat login |
| Data antar pengguna terisolasi | Uji silang: user B tidak bisa membaca/mengubah apa pun milik user A (selalu 404/kosong) |
| Alat tidak bisa menulis ke petak lain | `petak_id` hanya diturunkan dari kredensial alat; uji dengan token/UID salah → 401 |
| Perintah pompa sampai ke alat | Alat ambil perintah ≤ 30 detik, `ack` tercatat, tanpa ack 60 detik → gagal + event berhenti |
| Idempoten & tahan jaringan buruk | Retry alat dengan `seq` sama tidak menambah baris |

Bukan tujuan v1: langganan/penagihan, MQTT, bagi hasil satu petak, OTA firmware.

## 3. Pengguna & peran

1. **Petani (pengguna aplikasi)** — punya 1..N alat, ingin tahu kelembapan dan menyiram dari HP.
2. **Alat IoT** — ESP32 + sensor kelembapan tanah + relay pompa; hanya punya UID + token.
3. **Admin** — menerbitkan alat untuk pengguna, memantau pemakaian, mencabut token.

## 4. Ruang lingkup v1

### 4.1 Kebutuhan fungsional

| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-1 | Alat kirim bacaan `POST /api/readings` (moisture wajib 0–100, temperature/humidity/battery opsional, `seq`, `recorded_at` opsional) | Wajib |
| FR-2 | Server menolak `recorded_at` menyimpang > 15 menit dari jam server | Wajib |
| FR-3 | Dedup bacaan: `UNIQUE (petak_id, device_seq)`, retry tidak menambah baris | Wajib |
| FR-4 | Banding token alat dengan `crypto.timingSafeEqual` | Wajib |
| FR-5 | Rate limit: 12 req/menit per `device_uid`, 60/menit per IP, payload maks 8 KB | Wajib |
| FR-6 | Endpoint sesi: `GET /api/petaks/:id/readings?hours=24`, `GET /api/watering-events?limit=50` | Wajib |
| FR-7 | Alat ambil perintah `GET /api/device/commands`, konfirmasi `POST /api/device/commands/:id/ack` | Wajib |
| FR-8 | Pengguna memulai/menghentikan siram lewat server: `POST /api/petaks/:id/water {action:"start"\|"stop", duration_min}` | Wajib |
| FR-9 | Perintah tanpa `ack` 60 detik → `expired` (bukan `failed`), `watering_events.status='stopped'` | Wajib |
| FR-10 | Pengguna bisa ganti token alatnya sendiri: `POST /api/petaks/:id/rotate` | Wajib (M4) |
| FR-11 | Admin tetap bisa buat alat & rotate untuk pengguna mana pun | Sudah ada |
| FR-12 | Retensi bacaan 30 hari (`housekeeping()` harian di server), agregat harian untuk grafik panjang | Retensi sudah ada; agregat Nanti |

### 4.2 Kebutuhan non-fungsional

- **Isolasi**: tidak ada endpoint yang menerima `user_id`/`petak_id` dari klien alat; semua query web
  difilter `user_id = sesi`; objek milik orang lain → `404`.
- **Ketahanan**: 1 alat gagal kirim tidak memengaruhi alat lain; retry idempoten; balasan konsisten JSON.
- **Performa**: 500 alat × interval 5 menit (≈ 1,7 req/detik) tetap < 300 ms p95 dengan index sekarang.
- **Operasional**: perubahan skema harus idempoten (`IF NOT EXISTS`) karena dijalankan manual ke DB produksi.
- **Audit**: log server mencatat `petak_id` + hasil, tidak pernah token.
- **Kompatibilitas**: firmware cukup HTTP/JSON; tanpa SDK baru.

## 5. Arsitektur

```
Alat IoT ──HTTP──> /api/readings        (token alat)  ─┐
Alat IoT ──HTTP──> /api/device/commands (token alat)  ─┤
Browser  ──HTTP──> /api/*               (cookie sesi) ─┤──> Express (server/index.js) ──> Postgres
Admin    ──HTTP──> /api/admin/*         (sesi admin)  ─┘
```

Satu proses Node di Kroombox (port 5128, path `/api`), build React statis dari `dist/`.
Tidak ada broker. Perintah pompa memakai pola *pull* oleh alat.

## 6. Model data (perubahan v1)

```
petaks    + device_token_hash (ada), last_moisture, last_seen_at (ada)
readings  + device_seq bigint NULL, UNIQUE (petak_id, device_seq), index (petak_id, device_seq)
watering_commands  id uuid PK, petak_id -> petaks, action ('start'|'stop'),
                   duration_min int, status ('pending'|'sent'|'acked'|'failed'|'expired'),
                   requested_by uuid NULL, created_at, picked_at, acked_at, expires_at
```

Tidak ada tabel `devices`: 1 alat = 1 petak (diputuskan sadar, lihat `docs/backend-iot-plan.md` §2).

## 7. Kontrak API v1

| Endpoint | Kredensial | Ringkas |
|---|---|---|
| `POST /api/readings` | token alat | `{moisture, temperature?, humidity?, battery?, seq?, recorded_at?}` → `201 {ok, petak, dry, threshold, water_command}` |
| `GET /api/petaks` | sesi | alat milik user: `id, name, variety, device_uid, dry_threshold, auto_water, last_moisture, battery, last_seen_at, latest_moisture` |
| `POST /api/petaks` | sesi | `{name, variety?, deviceUid}` → `201 {petak, deviceToken}` (token sekali tampil; nama duplikat → `409`) |
| `PATCH /api/petaks/:id` | sesi | `{name?, variety?, dryThreshold? (0–100), autoWater? (bool)}`, salah tipe → `400` |
| `GET /api/device/commands` | token alat | daftar perintah `pending` milik petak alat, ditandai `sent` |
| `POST /api/device/commands/:id/ack` | token alat | `{result:"ok"\|"failed"}`; ack `stop` berhasil → event `stopped` |
| `GET /api/device/status` | token alat | `{petak, threshold, auto_water, last_moisture}` untuk firmware |
| `POST /api/petaks/:id/water` | sesi | `start` → `201 {command_id, status:"pending"}` (+event `running`), `stop` → `201` perintah `stop` bila pompa aktif, selain itu `409` |
| `GET /api/petaks/:id/readings` | sesi | `?hours=1..168` (default 24), `?limit` (default 500) → `{readings:[{t, moisture, temperature, humidity}]}` urut naik |
| `GET /api/watering-events` | sesi | `{events:[...]}` |
| `POST /api/petaks/:id/rotate` | sesi | token baru (sekali tampil) |
| `GET/POST /api/admin/devices`, `POST /api/admin/devices/:id/rotate` | sesi admin | sudah ada |

Kode kesalahan: `400` input salah, `401` kredensial alat salah, `403` bukan admin, `404` objek
milik orang lain/tidak ada, `429` kena rate limit.

## 8. Alur utama

1. **Registrasi**: admin/pengguna buat petak → server buat UID + token (hash disimpan) → QR/token
   dipasang di firmware → alat kirim bacaan pertama → `last_seen_at` terisi, kartu "Online".
2. **Kirim data**: alat POST tiap 60–300 dtk; server validasi, dedup, update `last_moisture`,
   `last_seen_at`; balasan memberi tahu `dry` sehingga firmware bisa nyiram sendiri saat mode otomatis.
3. **Siram manual**: pengguna tekan Mulai → server buat `watering_commands(pending)` +
   `watering_events(running)` → alat ambil perintah → relay nyala → `ack` → pengguna lihat progres.
   Stop membuat perintah `stop`; pompa baru berhenti saat alat `ack` perintah itu dan event jadi `stopped`.
   Tanpa ack 60 dtk → `expired` + event `stopped`. Sesi dianggap selesai (`done`) otomatis setelah
   `duration_min` lewat, sehingga start berikutnya tidak diblokir.
4. **Grafik**: UI minta readings 24 jam/7 hari per petak; kalau kosong tampilkan status "belum ada data".

## 9. Keamanan

Mengikuti daftar periksa `docs/backend-iot-plan.md` §9. Ringkas: token hanya hash, `timingSafeEqual`,
`401` seragam, `recorded_at` maks 15 menit, rate limit per UID & IP, `petak_id` tidak dari klien alat,
`404` untuk objek asing, cookie `SameSite=Lax` + `Content-Type: application/json`, log tanpa token.

## 10. Milestone

| M | Isi | Definisi selesai | Status |
|---|---|---|---|
| M1 | Pengerasan ingest (FR-1..FR-5) | curl uji: valid 201, token salah 401, humidity 150 → 400, retry `seq` sama → 1 baris | Selesai |
| M2 | Perintah pompa (FR-7..FR-9) | alat simulasi: ambil perintah ≤ 30 dtk, ack tercatat, tanpa ack → expired + event stopped | Selesai |
| M3 | Data nyata di UI (FR-6) | Grafik & Catatan membaca DB; Beranda menampilkan kelembapan terakhir DB | Selesai |
| M4 | Rotate mandiri + retensi (FR-10, FR-12) | token lama langsung 401; job hapus baris > 30 hari | Selesai |

Setiap M harus: `npx tsc --noEmit` bersih, uji isolasi silang dua akun lulus, tidak mengubah
perilaku tampilan bagi pengguna yang belum punya alat (tetap data contoh).

## 11. Di luar cakupan

MQTT/WebSocket, multi-user per petak, OTA firmware, penagihan/kuota paket, aplikasi mobile native,
notifikasi WhatsApp nyata (masih pratinjau).

## 12. Risiko

| Risiko | Dampak | Rencana |
|---|---|---|
| Skema diubah saat data produksi ada | downtime/kehilangan data | migrasi idempoten + backup sebelum `ALTER TABLE` |
| Firmware salah jam | grafik mundur | `recorded_at` ditolak bila menyimpang > 15 menit |
| Token bocor di screenshot/chat | alat disalahgunakan | rotate token; token ditampilkan sekali |
| Env panel tidak terbaca PM2 | endpoint 503 | dotenv eksplisit di `server/index.js` (sudah) |
| Alat offline lama | data bolong | buffer di flash + kirim batch saat online |
