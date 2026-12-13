# Rencana Backend IoT — Kebun Pintar

Dokumen ini merancang cara alat IoT (sensor kelembapan + pompa) terhubung ke backend, dan
bagaimana data satu pengguna tidak pernah bercampur dengan pengguna lain.
Status: sebagian sudah jalan di produksi (`server/index.js`), sisanya rencana bertahap.

---

## 1. Aktor dan identitas

| Aktor | Kredensial | Boleh melakukan |
|---|---|---|
| Pengguna (browser) | cookie sesi `kp_session` (HttpOnly, 30 hari) | lihat/ubah petaknya sendiri |
| Alat IoT | `x-device-uid` + `x-device-token` | kirim bacaan, ambil perintah pompa untuk dirinya |
| Admin | sesi + email di `ADMIN_EMAILS` | buat alat untuk user mana pun, rotate token |

Kunci isolasi: **alat tidak pernah menyebut pemiliknya**. Alat hanya mengirim identitas dirinya;
server menurunkan `petak_id` dan `user_id` dari kredensial alat. Klien web juga tidak pernah
mengirim `user_id`; server mengambilnya dari sesi. Dengan dua aturan itu tidak ada jalur untuk
"menitip" data ke petak orang lain.

## 2. Model data (inti)

```
users       id, google_sub, email, name
petaks      id, user_id -> users, name, variety, device_uid UNIQUE, device_token_hash,
            dry_threshold, auto_water, last_moisture, last_seen_at
readings    id, petak_id -> petaks, moisture, temperature, humidity, recorded_at
watering_events  id, petak_id, trigger(manual|schedule|auto), status, duration_min, water_liters
```

Rantai kepemilikan selalu: `readings.petak_id -> petaks.user_id`. Tidak ada tabel "device"
terpisah — 1 alat = 1 petak (keputusan sadar, karena satu alat mengukur satu bidang tanah).
Kalau nanti satu alat mengukur beberapa bidang, pecah menjadi `devices` + `petaks.device_id`.

## 3. Registrasi alat (provisioning)

1. Pengguna menekan "Tambah Alat", atau admin membuka `#/admin` → pilih user, nama petak, varietas.
2. Server membuat: `device_uid` = `KP-` + 8 hex, `device_token` = 24 byte acak base64url.
   **Yang disimpan hanya sha256(token)**; token plaintext muncul sekali di layar + QR.
3. Pengguna menempel token ke firmware (atau scan QR memakai halaman Scan yang sudah ada).
4. Alat kirim satu bacaan percobaan → `petaks.last_seen_at` terisi, kartu petak berubah "Online".
5. Token bocor? `POST /api/admin/devices/:id/rotate` → token baru, token lama langsung mati.
   Pengguna sendiri boleh rotate lewat `POST /api/petaks/:id/rotate` (belum ada, lihat §8).

Data yang ditampilkan ke pengguna hanya `device_uid`, tidak pernah `device_token`.

## 4. Protokol data dari alat (HTTP, bukan MQTT)

Alasan tidak MQTT/WebSocket: alat cukup kirim tiap 1–5 menit, HTTP sudah cukup, tidak perlu
broker tambahan di plan hosting sekarang. Kalau nanti butuh perintah realtime < 2 detik, baru
pertimbangkan long-poll (§7) atau MQTT.

**POST** `https://kebun-pintar.kii.lat/api/readings`

```http
POST /api/readings HTTP/1.1
Content-Type: application/json
x-device-uid: KP-3008FF2F
x-device-token: <token>

{
  "moisture": 27.5,
  "temperature": 30.2,          // opsional
  "humidity": 68,               // opsional
  "battery": 82,                // opsional (rencana)
  "seq": 1043,                  // nomor urut naik, untuk dedup (§6)
  "recorded_at": "2026-02-14T03:12:00Z"  // opsional; server menolak kalau menyimpang > 15 menit
}
```

Balasan `201`:

```json
{ "ok": true, "petak": "Petak A", "dry": true, "threshold": 30, "water_command": null }
```

Aturan:
- `moisture` wajib, 0–100. Kalau di luar itu → `400`.
- `recorded_at` absen → server pakai `now()`. Selisih > 15 menit ke masa lalu/depan → `400`
  (mencegah alat dengan jam rusak menulis mundur dan merusak grafik).
- Satu request = satu transaksi: insert `readings` + update `petaks.last_moisture, last_seen_at`.
- Alat tidak perlu tahu `petak_id`. Tidak ada parameter lain yang bisa dipakai untuk memilih petak.
- Firmware: kirim tiap 60–300 detik, retry 3× backoff 5/15/60 detik, simpan di flash kalau offline
  lalu kirim batch (`[{...},{...}]` maks 50) saat jaringan kembali.

## 5. Cara server memastikan data tidak nyasar

Urutan di `POST /api/readings` (sudah diterapkan di `server/index.js:320-350`):

1. Ambil `x-device-uid` + `x-device-token`; kosong → `401`.
2. `SELECT id, device_token_hash FROM petaks WHERE device_uid = $1`. Tidak ada → `401`.
3. Bandingkan `sha256(token)` **dengan perbandingan waktu-konstan** (`crypto.timingSafeEqual`),
   bukan `!==`. Ini satu-satunya perbaikan keamanan yang masih tertunda di kode sekarang.
4. `INSERT INTO readings (petak_id, ...) VALUES (<id dari langkah 2>, ...)`. Nilai `petak_id`
   tidak pernah dibaca dari body/query.

Semua endpoint web memakai `requireAuth` lalu menyaring `WHERE user_id = $sesi`
(`/api/petaks`, `/api/petaks/:id/readings`, `/api/watering-events`). Endpoint dengan `:id` milik
user lain menjawab `404` (bukan `403`) supaya keberadaan data tidak bocor — sudah diuji: user B
`PATCH` petak user A → `404`.

Lapisan kedua (opsional, bila pindah ke Supabase): aktifkan RLS di Postgres dengan policy
`auth.uid() = user_id`, sehingga bug query di server pun tidak bisa membaca baris user lain.
Skema RLS tidak lagi disimpan di repo (dulu `db/schema.sql`, sudah dihapus) — sumber tunggal
sekarang `db/schema-node.sql` + `db/README.md`.

## 6. Duplikat, urutan, dan volume

- `readings` diberi kolom `device_seq bigint` + `UNIQUE (petak_id, device_seq)`. Alat yang retry
  mengirim seq sama → `ON CONFLICT DO NOTHING` (idempoten). Tanpa ini, retry membuat grafik
  bergerigi dan rata-rata kacau.
- Index `(petak_id, recorded_at DESC)` sudah ada; tambah `(petak_id, device_seq)`.
- Retensi: hapus `readings` > 30 hari via job harian (`DELETE ... WHERE recorded_at < now() - interval '30 days'`
  dalam batch 5000). Grafik hanya butuh 7 hari; agregat harian bisa disimpan terpisah nanti.
- Volume: 1 alat × 300 detik = 288 baris/hari ≈ 8,6 rb/bulan. 100 alat ≈ 864 rb baris/bulan,
  masih nyaman untuk Postgres plan sekarang. Ambang pindah ke tabel harian: ±50 juta baris.

## 7. Arah sebaliknya: perintah pompa

Sekarang pompa hanya disimulasikan di UI. Rencana antrean perintah (pull, bukan push ke alat):

```
Tabel watering_commands
  id, petak_id, action ('start'|'stop'), duration_min, status ('pending'|'sent'|'acked'|'failed'),
  requested_by uuid (users.id, null = otomatis), created_at, picked_at, acked_at
```

- Pengguna menekan "Mulai Siram" → server insert `pending` + insert `watering_events (status='running')`.
- Alat memanggil `GET /api/device/commands` (header alat yang sama) tiap 10–30 detik, atau
  long-poll 25 detik. Server hanya mengembalikan perintah milik `petak_id` alat itu, ubah status
  menjadi `sent`.
- Setelah relay pompa menyala, alat `POST /api/device/commands/:id/ack` → `acked`.
- Alat kabur/tidak ack dalam 60 detik → `failed`, event jadi `stopped`, pengguna dapat notifikasi.
  Ini juga pengaman "pompa menyala tanpa ada yang memantau".
- Batas aman yang dipaksa server, bukan alat: durasi maks 60 menit, satu perintah aktif per petak,
  tolak `start` kalau level tangki di bawah ambang.

## 8. Daftar endpoint (target)

| Endpoint | Kredensial | Fungsi |
|---|---|---|
| `GET /api/health` | – | status db/oauth |
| `GET /api/me` | sesi | user + isAdmin |
| `GET/POST /api/petaks`, `PATCH /api/petaks/:id` | sesi | petak milik sendiri |
| `POST /api/petaks/:id/rotate` | sesi | ganti token alat sendiri (baru) |
| `GET /api/petaks/:id/readings?hours=24` | sesi | grafik |
| `GET/POST /api/watering-events` | sesi | riwayat siram |
| `POST /api/readings` | token alat | masuk data sensor |
| `GET /api/device/commands`, `POST /api/device/commands/:id/ack` | token alat | ambil/konfirmasi perintah pompa (baru) |
| `GET /api/device/status` | token alat | ambang kering + status petak (dipakai firmware) |
| `GET /api/admin/users`, `/api/admin/devices` | sesi admin | panel admin |
| `POST /api/admin/devices`, `/api/admin/devices/:id/rotate` | sesi admin | provisioning |

## 9. Keamanan — daftar periksa

| Risiko | Mitigasi |
|---|---|
| Token alat bocor | hanya hash tersimpan, rotate kapan saja, token tidak pernah di URL/log/UI |
| Tebak `device_uid` | UID saja tidak cukup; butuh token 192-bit; balasan tetap `401` seragam |
| Replay data lama | `recorded_at` maks 15 menit, `UNIQUE (petak_id, device_seq)` |
| Alat mengaku petak lain | `petak_id` tidak pernah dari input alat |
| Baca data user lain | filter `user_id = sesi`; `404` untuk objek asing; RLS opsional |
| CSRF pada endpoint sesi | cookie `SameSite=Lax` + wajib `Content-Type: application/json` |
| Banjir data / DoS | rate limit: 12 request/menit per `device_uid`, 60/menit per IP; payload maks 8 KB |
| Timing attack token | bandingkan dengan `crypto.timingSafeEqual` |
| Log membocorkan token | log hanya `petak_id` + hasil, jangan header |
| Alat dipakai bersama | token per alat, bukan per user; mencabut alat = rotate/nonaktifkan petak |

Kuota mengikuti plan hosting sekarang (30 situs, DB 9/30) — batas praktis ±500 alat aktif dengan
interval 5 menit sebelum perlu tuning index/partisi.

## 10. Urutan pengerjaan

1. **Keras-kan yang sudah ada** — selesai: `timingSafeEqual`, `device_seq` + unique index,
   validasi rentang nilai, rate limit in-memory per `device_uid`, tolak `recorded_at` menyimpang.
2. **Pompa nyata** — selesai: tabel `watering_commands`, `GET /api/device/commands`, `ack`,
   timeout 60 detik → `expired`, perintah `stop` nyata (event berhenti saat alat ack), sesi
   ditutup otomatis setelah `duration_min` lewat.
3. **Ganti mock di frontend** — selesai untuk Beranda/Grafik: `fetchPetaks`, `fetchReadings`,
   `fetchPetakMoisture` membaca DB dengan fallback `initialData.ts`. Sisa: `fetchWateringEvents`
   belum dipakai daftar Catatan.
4. **Rotate token oleh pengguna** — endpoint `POST /api/petaks/:id/rotate` selesai; tombol di
   modal alat belum dipasang.
5. **Retensi** — selesai lewat `housekeeping()` harian (>30 hari dibersihkan, sesi kedaluwarsa
   ikut dihapus). Agregat harian `readings_daily` belum dibuat.
6. Baru pertimbangkan WebSocket/MQTT kalau kebutuhan latensi < 2 detik benar-benar muncul.

## 11. Sengaja belum dibuat

- MQTT broker / WebSocket — HTTP 1–5 menit cukup untuk penyiraman.
- Satu petak dimiliki beberapa user (`petak_members`) — belum ada kebutuhan bagi hasil.
- OTA firmware, TLS pinning, sertifikat per alat — token bearer + HTTPS dianggap memadai.
- Multi-alat per petak (gabung beberapa sensor) — model sekarang 1 alat : 1 petak.
- Kuota alat per paket langganan — belum ada penagihan.

## 12. Cara menguji isolasi (sudah pernah dijalankan, ulangi tiap perubahan)

```bash
# data valid
curl -sS -X POST https://kebun-pintar.kii.lat/api/readings \
  -H 'content-type: application/json' -H 'x-device-uid: KP-XXXX' -H 'x-device-token: <token>' \
  -d '{"moisture":27}'                        # 201 {ok:true,dry:...}

# token salah / uid palsu
curl -sS -o /dev/null -w '%{http_code}\n' -X POST .../api/readings -H 'x-device-uid: KP-XXXX' -H 'x-device-token: salah' -d '{"moisture":27}'   # 401

# user lain: tanpa cookie -> 403; dengan sesi user B membaca petak user A -> 404 / []
```
