# Database Kebun Pintar

**Satu sumber kebenaran: `db/schema-node.sql`** (PostgreSQL 15+). Dijalankan manual ke DB produksi;
semua pernyataan idempoten (`IF NOT EXISTS`) supaya aman diulang.

```bash
psql "$DATABASE_URL" -f db/schema-node.sql
```

Skema Supabase lama (`profiles`, `user_settings`, RLS `auth.uid()`) sudah dihapus: aplikasi memakai
auth sendiri (Google OAuth di `server/index.js`, sesi di cookie `kp_session`), jadi RLS tidak dipakai
dan otorisasi dilakukan server per request.

## Tabel

```
users 1─n petaks 1─n readings
                 ├─n watering_events
                 └─n watering_commands
users 1─n sessions
```

| Tabel | Isi | Catatan |
|---|---|---|
| `users` | akun Google (`google_sub` unik, email, nama, avatar) | dibuat saat login pertama |
| `sessions` | `token_hash` (sha256 cookie), `expires_at` 30 hari | sesi kedaluwarsa dihapus `housekeeping()` |
| `petaks` | 1 alat = 1 petak: `device_uid` unik global, `device_token_hash`, `dry_threshold`, `auto_water`, `last_moisture`, `last_seen_at`, `battery` | `UNIQUE (user_id, name)`; token mentah hanya tampil sekali saat dibuat/rotate |
| `readings` | `moisture` wajib 0–100, `temperature`, `humidity`, `device_seq`, `recorded_at` | `UNIQUE (petak_id, device_seq)` = dedup retry; index `(petak_id, recorded_at DESC)` |
| `watering_commands` | perintah pompa `start`/`stop`, status `pending→sent→acked` atau `failed`/`expired`, `expires_at` 60 detik | dipakai pola *pull* oleh alat |
| `watering_events` | sesi siram (`trigger` manual/schedule/auto, `status` running/done/stopped, `duration_min`, `water_liters`) | ditutup otomatis setelah durasi lewat |
| `device_logs` | log perangkat: `source` device/server, `level` info/warn/error, `event`, `message`, `created_at` | alat kirim lewat `POST /api/device/logs`; dibaca `GET /api/petaks/:id/device-logs`; dihapus setelah 30 hari |

## Aturan yang tidak boleh dilanggar

- `petak_id` **tidak pernah** berasal dari body/query alat; selalu diturunkan dari `x-device-uid` +
  `x-device-token` (`devicePetak()` di `server/index.js`). Ini yang mencegah data nyasar ke petak lain.
- Query web selalu difilter `user_id = <sesi>`; objek milik orang lain dijawab `404`, bukan `403`.
- Token alat disimpan sebagai sha256 dan dibandingkan `crypto.timingSafeEqual`.
- Perintah pompa satu petak diproses bergiliran (transaksi + `pg_advisory_xact_lock`), dan index
  `watering_commands_one_inflight_uq` menjamin paling banyak satu perintah `pending`/`sent` per petak.
- Bacaan disimpan maksimal 30 hari (`housekeeping()` harian); agregat harian belum dibuat.
