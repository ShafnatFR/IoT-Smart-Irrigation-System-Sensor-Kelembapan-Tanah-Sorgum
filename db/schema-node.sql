-- Skema untuk mode Node (self-hosted auth di situs Kroombox).
-- Beda dengan db/schema.sql (Supabase): tidak ada auth.users, tidak ada RLS.
-- Otorisasi dilakukan di server (server/index.js) lewat cookie sesi.
-- Jalankan: psql "$DATABASE_URL" -f db/schema-node.sql

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub    text NOT NULL UNIQUE,
  email         text NOT NULL,
  name          text,
  avatar_url    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

-- Sesi disimpan di server; cookie hanya berisi token acak (hash yang disimpan).
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS petaks (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name              text NOT NULL,
  variety           text,
  device_uid        text UNIQUE,
  device_token_hash text,
  dry_threshold     int  NOT NULL DEFAULT 30 CHECK (dry_threshold BETWEEN 0 AND 100),
  auto_water        boolean NOT NULL DEFAULT false,
  last_moisture     numeric(5,2),
  last_seen_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS readings (
  id          bigserial PRIMARY KEY,
  petak_id    uuid NOT NULL REFERENCES petaks(id) ON DELETE CASCADE,
  moisture    numeric(5,2) NOT NULL,
  temperature numeric(5,2),
  humidity    numeric(5,2),
  device_seq  bigint,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
-- device_seq untuk dedup retry alat (M1); NULL tidak menabrak unique.
ALTER TABLE readings ADD COLUMN IF NOT EXISTS device_seq bigint;
CREATE UNIQUE INDEX IF NOT EXISTS readings_petak_seq_uq ON readings(petak_id, device_seq);
CREATE INDEX IF NOT EXISTS readings_petak_time_idx ON readings(petak_id, recorded_at DESC);

-- Baterai alat terakhir (M1); disimpan di petak, bukan per-bacaan.
ALTER TABLE petaks ADD COLUMN IF NOT EXISTS battery int;

CREATE TABLE IF NOT EXISTS watering_commands (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  petak_id      uuid NOT NULL REFERENCES petaks(id) ON DELETE CASCADE,
  action        text NOT NULL CHECK (action IN ('start', 'stop')),
  duration_min  int,
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'sent', 'acked', 'failed', 'expired')),
  requested_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  picked_at     timestamptz,
  acked_at      timestamptz,
  expires_at    timestamptz
);
CREATE INDEX IF NOT EXISTS watering_commands_petak_status_idx
  ON watering_commands(petak_id, status);

CREATE TABLE IF NOT EXISTS watering_events (
  id             bigserial PRIMARY KEY,
  petak_id       uuid NOT NULL REFERENCES petaks(id) ON DELETE CASCADE,
  trigger        text NOT NULL CHECK (trigger IN ('manual', 'schedule', 'auto')),
  status         text NOT NULL CHECK (status IN ('running', 'done', 'stopped')),
  duration_min   int,
  water_liters   numeric(7,2),
  started_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz
);
CREATE INDEX IF NOT EXISTS watering_events_petak_time_idx ON watering_events(petak_id, started_at DESC);

-- Pengaman perintah pompa: paling banyak SATU perintah dalam perjalanan (pending/sent) per petak.
-- Perintah ganda lama dikedaluwarsakan dulu supaya index bisa dibuat.
UPDATE watering_commands c SET status = 'expired'
 WHERE c.status IN ('pending', 'sent')
   AND EXISTS (SELECT 1 FROM watering_commands d
                WHERE d.petak_id = c.petak_id AND d.status IN ('pending', 'sent')
                  AND (d.created_at, d.id) > (c.created_at, c.id));
CREATE UNIQUE INDEX IF NOT EXISTS watering_commands_one_inflight_uq
  ON watering_commands(petak_id) WHERE status IN ('pending', 'sent');

-- Keadaan relay terakhir yang dilaporkan alat (header x-pump-state).
ALTER TABLE petaks ADD COLUMN IF NOT EXISTS pump_state text;

-- Log perangkat: kejadian dari alat (source 'device') dan dari server (source 'server').
CREATE TABLE IF NOT EXISTS device_logs (
  id          bigserial PRIMARY KEY,
  petak_id    uuid NOT NULL REFERENCES petaks(id) ON DELETE CASCADE,
  source      text NOT NULL CHECK (source IN ('device', 'server')),
  level       text NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'warn', 'error')),
  event       text NOT NULL,
  message     text,
  data        jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS device_logs_petak_time_idx ON device_logs(petak_id, created_at DESC);

-- Berbagi petak: akun lain (anggota) boleh melihat & menyiram; pengaturan/token tetap milik pemilik.
CREATE TABLE IF NOT EXISTS petak_members (
  petak_id    uuid NOT NULL REFERENCES petaks(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  added_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (petak_id, user_id)
);
CREATE INDEX IF NOT EXISTS petak_members_user_idx ON petak_members(user_id);
