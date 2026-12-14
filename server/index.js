// Server Node (Express) untuk Kebun Pintar.
// Tugas: serve build React (dist/) + API same-origin di /api + login Google OAuth.
// Tanpa env DB/OAuth server tetap hidup dan hanya melayani frontend statis,
// endpoint yang butuh DB membalas 503 supaya deploy tidak pernah gagal total.

import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';
import { Pool } from 'pg';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Panel menulis variabel ke .env tapi proses PM2 bisa jalan tanpa env itu;
// baca file-nya sendiri (cwd dulu, lalu akar situs). Tidak menimpa env asli.
dotenv.config();
dotenv.config({ path: path.join(ROOT, '.env') });
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const {
  DATABASE_URL,
  DB_HOST,
  DB_PORT,
  DB_NAME,
  DB_USER,
  DB_PASSWORD,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI,
  SESSION_COOKIE_SECURE,
} = process.env;

// ---------- Database ----------
const pool =
  DATABASE_URL || DB_HOST
    ? new Pool({
        connectionString: DATABASE_URL || undefined,
        host: DB_HOST || undefined,
        port: DB_PORT ? Number(DB_PORT) : undefined,
        database: DB_NAME || undefined,
        user: DB_USER || undefined,
        password: DB_PASSWORD || undefined,
        max: 5,
        connectionTimeoutMillis: 8000,
      })
    : null;

const db = async (text, params = []) => {
  if (!pool) throw new HttpError(503, 'Database belum dikonfigurasi (DATABASE_URL kosong).');
  try {
    return await pool.query(text, params);
  } catch (err) {
    console.error('[db]', err.code || '', err.message);
    // Kelas 22/23 = data/constraint (mis. unique, CHECK) → salah input, bukan gangguan DB.
    const isDataError = /^2[23]/.test(err.code || '');
    const wrapped = new HttpError(isDataError ? 400 : 503, isDataError ? 'Data tidak valid untuk disimpan.' : 'Database tidak bisa dihubungi.');
    // Kode Postgres dibawa serta supaya pemanggil bisa membedakan unique violation (23505).
    wrapped.code = err.code;
    throw wrapped;
  }
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------- Util ----------
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

const parseCookies = (req) => {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
};

const setCookie = (res, name, value, maxAgeSec, extra = '') => {
  const secure = SESSION_COOKIE_SECURE !== 'false' && IS_PROD ? '; Secure' : '';
  res.append(
    'Set-Cookie',
    `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}${extra}`
  );
};

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Banding token waktu-konstan atas hash hex; beda panjang tidak melempar.
const timingSafeHashEqual = (a, b) => {
  const ba = Buffer.from(String(a || ''), 'hex');
  const bb = Buffer.from(String(b || ''), 'hex');
  return ba.length === bb.length && ba.length > 0 && crypto.timingSafeEqual(ba, bb);
};

// Rate limit in-memory per kunci (jendela bergeser 1 menit). Entri lama dibersihkan.
const rateHits = new Map();
const rateLimited = (key, limit) => {
  const now = Date.now();
  const fresh = (rateHits.get(key) || []).filter((t) => now - t < 60000);
  if (fresh.length >= limit) {
    rateHits.set(key, fresh);
    throw new HttpError(429, 'Terlalu banyak permintaan. Coba lagi nanti.');
  }
  fresh.push(now);
  rateHits.set(key, fresh);
  if (rateHits.size > 1000) {
    for (const [k, v] of rateHits) if (!v.length || now - v[v.length - 1] >= 60000) rateHits.delete(k);
  }
};

// Validasi angka alat: wajib/opsional, tolak boolean & di luar rentang.
const numInRange = (v, label, min, max, { required = false, integer = false } = {}) => {
  if (v === undefined || v === null || v === '') {
    if (required) throw new HttpError(400, `${label} wajib angka ${min}-${max}.`);
    return null;
  }
  const n = typeof v === 'boolean' ? NaN : Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
    throw new HttpError(400, `${label} harus angka ${integer ? 'bulat ' : ''}${min}-${max}.`);
  }
  return n;
};

// Perintah kedaluwarsa -> expired; event running terkait -> stopped (sapuan tanpa scheduler).
const sweepExpiredCommands = async (petakId) => {
  // Dua statement terpisah: perubahan CTE tidak terlihat oleh query utama dalam satu statement.
  const { rows: expired } = await db(
    `UPDATE watering_commands SET status = 'expired'
      WHERE petak_id = $1 AND status IN ('pending', 'sent') AND expires_at < now()
      RETURNING id`,
    [petakId]
  );
  if (!expired.length) return;
  await db(
    `UPDATE watering_events e SET status = 'stopped', finished_at = now()
      WHERE e.petak_id = $1 AND e.status = 'running'
        -- Sesi yang durasinya lewat diselesaikan sweepFinishedWaterings (status 'done');
        -- di sini sesi yang perintahnya kedaluwarsa tanpa sempat dijalankan alat.
        AND NOT EXISTS (SELECT 1 FROM watering_commands c
                         WHERE c.petak_id = e.petak_id AND c.action = 'start'
                           AND c.status IN ('pending', 'sent', 'acked'))`,
    [petakId]
  );
};

// Sesi siram yang durasinya sudah lewat -> done, lalu perintah start-nya dilepas
// supaya guard "sudah ada perintah aktif" tidak memblok start berikutnya.
const sweepFinishedWaterings = async (petakId) => {
  const { rows: done } = await db(
    `UPDATE watering_events
        SET status = 'done',
            finished_at = started_at + (COALESCE(duration_min, 0)::text || ' minutes')::interval
      WHERE petak_id = $1 AND status = 'running' AND duration_min IS NOT NULL
        AND started_at + (duration_min::text || ' minutes')::interval < now()
      RETURNING id`,
    [petakId]
  );
  if (!done.length) return;
  await db(
    `UPDATE watering_commands SET status = 'expired'
      WHERE petak_id = $1 AND action = 'start' AND status = 'acked'`,
    [petakId]
  );
};

// Sapuan gabungan: dipanggil pada endpoint yang sering dihubungi alat/user.
const sweepPetak = async (petakId) => {
  await sweepFinishedWaterings(petakId);
  await sweepExpiredCommands(petakId);
  // Perintah yang sudah di-ack tapi sesinya sudah selesai/dihentikan (mis. start lalu stop)
  // dilepas, supaya guard "perintah aktif" tidak memblok start berikutnya selamanya.
  await db(
    `UPDATE watering_commands SET status = 'expired'
      WHERE petak_id = $1 AND status = 'acked'
        AND NOT EXISTS (SELECT 1 FROM watering_events e
                         WHERE e.petak_id = $1 AND e.status = 'running')`,
    [petakId]
  );
};

// Autentikasi alat: petak hanya diturunkan dari UID+token, tidak dari body.
async function devicePetak(req) {
  const deviceUid = req.get('x-device-uid');
  const deviceToken = req.get('x-device-token');
  if (!deviceUid || !deviceToken) throw new HttpError(401, 'Header x-device-uid dan x-device-token wajib.');
  const { rows } = await db(
    'SELECT id, name, device_token_hash, dry_threshold, auto_water, last_moisture FROM petaks WHERE device_uid = $1',
    [deviceUid]
  );
  const petak = rows[0];
  if (!petak || !petak.device_token_hash || !timingSafeHashEqual(sha256(deviceToken), petak.device_token_hash)) {
    throw new HttpError(401, 'Token alat tidak valid.');
  }
  req.deviceUid = deviceUid;
  return petak;
}
const requireDevice = asyncRoute(async (req, _res, next) => {
  req.petak = await devicePetak(req);
  next();
});

// ---------- Sesi ----------
const SESSION_DAYS = 30;

async function currentUser(req) {
  const token = parseCookies(req).kp_session;
  if (!token) return null;
  const { rows } = await db(
    `SELECT u.id, u.email, u.name, u.avatar_url
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)]
  );
  return rows[0] || null;
}

async function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + ($3 || ' days')::interval)`,
    [sha256(token), userId, String(SESSION_DAYS)]
  );
  setCookie(res, 'kp_session', token, SESSION_DAYS * 86400);
}

// Admin = email Google yang terdaftar di env ADMIN_EMAILS (dipisah koma).
// Kosong = tidak ada admin sama sekali (default aman).
const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);
const isAdmin = (user) => Boolean(user?.email) && ADMIN_EMAILS.has(user.email.toLowerCase());

const requireAuth = asyncRoute(async (req, _res, next) => {
  const user = await currentUser(req);
  if (!user) throw new HttpError(401, 'Belum masuk. Silakan login dengan Google.');
  req.user = user;
  next();
});

const requireAdmin = asyncRoute(async (req, res, next) => {
  await requireAuth(req, res, () => {});
  if (!isAdmin(req.user)) throw new HttpError(403, 'Hanya admin yang boleh mengakses ini.');
  next();
});

// ---------- App ----------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
// Jalur alat dibatasi 8 KB; endpoint lain tetap 256 KB.
const isDevicePath = (p) => p === '/api/readings' || p.startsWith('/api/device/');
app.use(
  express.json({
    limit: '256kb',
    type: (req) => !isDevicePath(req.path) && (req.headers['content-type'] || '').includes('json'),
  })
);
const deviceJsonLimit = express.json({ limit: '8kb' });

const baseUrl = (req) => {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').toString().split(',')[0];
  return `${proto}://${host}`;
};

const redirectUri = (req) => GOOGLE_REDIRECT_URI || `${baseUrl(req)}/api/auth/google/callback`;

// --- Health ---
app.get(
  '/api/health',
  asyncRoute(async (_req, res) => {
    let database = 'off';
    if (pool) {
      try {
        await pool.query('SELECT 1');
        database = 'ok';
      } catch {
        database = 'error';
      }
    }
    res.json({
      ok: true,
      database,
      oauth: Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET),
      time: new Date().toISOString(),
    });
  })
);

// --- Login Google ---
app.get(
  '/api/auth/google',
  asyncRoute(async (req, res) => {
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      throw new HttpError(503, 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET belum diisi di .env.');
    }
    const state = crypto.randomBytes(16).toString('base64url');
    setCookie(res, 'kp_oauth_state', state, 600);
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', GOOGLE_CLIENT_ID);
    url.searchParams.set('redirect_uri', redirectUri(req));
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('prompt', 'select_account');
    res.redirect(url.toString());
  })
);

app.get(
  '/api/auth/google/callback',
  asyncRoute(async (req, res) => {
    const { code, state, error } = req.query;
    const expected = parseCookies(req).kp_oauth_state;
    setCookie(res, 'kp_oauth_state', '', 0);
    if (error) throw new HttpError(400, `Login dibatalkan Google (${error}).`);
    if (!code || !state || !expected || state !== expected) {
      throw new HttpError(400, 'State OAuth tidak cocok. Ulangi login.');
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri(req),
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) {
      console.error('[oauth] token exchange failed', tokenRes.status, await tokenRes.text());
      throw new HttpError(502, 'Gagal menukar kode OAuth dengan Google.');
    }
    const tokens = await tokenRes.json();

    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!infoRes.ok) throw new HttpError(502, 'Gagal mengambil profil Google.');
    const profile = await infoRes.json();
    if (!profile.sub || !profile.email) throw new HttpError(502, 'Profil Google tidak lengkap.');

    const { rows } = await db(
      `INSERT INTO users (google_sub, email, name, avatar_url, last_login_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (google_sub) DO UPDATE
         SET email = EXCLUDED.email,
             name = COALESCE(EXCLUDED.name, users.name),
             avatar_url = EXCLUDED.avatar_url,
             last_login_at = now()
       RETURNING id`,
      [profile.sub, profile.email, profile.name || null, profile.picture || null]
    );
    await createSession(res, rows[0].id);
    res.redirect('/');
  })
);

app.post(
  '/api/auth/logout',
  asyncRoute(async (req, res) => {
    const token = parseCookies(req).kp_session;
    if (token) await db('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
    setCookie(res, 'kp_session', '', 0);
    res.json({ ok: true });
  })
);

app.get(
  '/api/me',
  asyncRoute(async (req, res) => {
    const user = await currentUser(req);
    res.json({ user, isAdmin: isAdmin(user) });
  })
);

// --- Petak milik user ---
app.get(
  '/api/petaks',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { rows } = await db(
      `SELECT p.id, p.name, p.variety, p.device_uid, p.dry_threshold, p.auto_water,
              p.battery, p.last_moisture, p.last_seen_at,
              (SELECT moisture FROM readings r WHERE r.petak_id = p.id
                ORDER BY r.recorded_at DESC LIMIT 1) AS latest_moisture
         FROM petaks p WHERE p.user_id = $1 ORDER BY p.created_at`,
      [req.user.id]
    );
    res.json({ petaks: rows });
  })
);

app.post(
  '/api/petaks',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { name, variety = null, deviceUid } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'Nama petak wajib diisi.');
    if (!deviceUid || typeof deviceUid !== 'string') throw new HttpError(400, 'deviceUid alat wajib diisi.');

    // Token alat hanya dikirim sekali ke perangkat keras; yang disimpan hash-nya.
    const deviceToken = crypto.randomBytes(24).toString('base64url');
    let created;
    try {
      created = await db(
        `INSERT INTO petaks (user_id, name, variety, device_uid, device_token_hash)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, variety, device_uid, dry_threshold, auto_water`,
        [req.user.id, name.trim(), variety, deviceUid.trim(), sha256(deviceToken)]
      );
    } catch (err) {
      // 23505 = unique violation (nama petak / device_uid sudah dipakai).
      if (err instanceof HttpError && err.code === '23505') {
        throw new HttpError(409, 'Nama petak itu sudah dipakai.');
      }
      throw err;
    }
    res.status(201).json({ petak: created.rows[0], deviceToken });
  })
);

app.patch(
  '/api/petaks/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { name, variety, dryThreshold, autoWater } = req.body || {};
    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      throw new HttpError(400, 'Nama petak wajib diisi.');
    }
    const dry = dryThreshold === undefined
      ? null
      : numInRange(dryThreshold, 'dryThreshold', 0, 100, { required: true, integer: true });
    if (autoWater !== undefined && typeof autoWater !== 'boolean') {
      throw new HttpError(400, 'autoWater harus boolean (true/false).');
    }
    const { rows } = await db(
      `UPDATE petaks SET
         name = COALESCE($1, name),
         variety = COALESCE($2, variety),
         dry_threshold = COALESCE($3, dry_threshold),
         auto_water = COALESCE($4, auto_water)
       WHERE id = $5 AND user_id = $6
       RETURNING id, name, variety, dry_threshold, auto_water`,
      [name === undefined ? null : name.trim(), variety ?? null, dry, autoWater ?? null, req.params.id, req.user.id]
    );
    if (!rows[0]) throw new HttpError(404, 'Petak tidak ditemukan.');
    res.json({ petak: rows[0] });
  })
);

// --- Perintah pompa dari sesi user (M2) ---
app.post(
  '/api/petaks/:id/water',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { action, duration_min, durationMinutes } = req.body || {};
    if (!['start', 'stop'].includes(action)) throw new HttpError(400, 'action harus "start" atau "stop".');
    const petakId = req.params.id;
    const { rows } = await db('SELECT id FROM petaks WHERE id = $1 AND user_id = $2', [petakId, req.user.id]);
    if (!rows[0]) throw new HttpError(404, 'Petak tidak ditemukan.');
    await sweepPetak(petakId);

    if (action === 'start') {
      const raw = duration_min ?? durationMinutes ?? 10;
      // Maks 15 menit: sama dengan batas pengaman firmware pompa (MAX_DURASI_DETIK).
      if (raw === null || typeof raw === 'boolean' || !Number.isInteger(Number(raw)) || Number(raw) < 5 || Number(raw) > 15) {
        throw new HttpError(400, 'duration_min harus bilangan bulat 5-15.');
      }
      const durationMin = Number(raw);
      const { rows: created } = await db(
        `WITH ins AS (
           INSERT INTO watering_commands (petak_id, action, duration_min, status, requested_by, expires_at)
           SELECT $1, 'start', $2, 'pending', $3, now() + interval '60 seconds'
            WHERE NOT EXISTS (SELECT 1 FROM watering_commands c
                               WHERE c.petak_id = $1 AND c.status IN ('pending', 'sent', 'acked'))
           RETURNING id
         ), ev AS (
           INSERT INTO watering_events (petak_id, trigger, status, duration_min)
           SELECT $1, 'manual', 'running', $2 FROM ins RETURNING id
         )
         SELECT id FROM ins`,
        [petakId, durationMin, req.user.id]
      );
      if (!created[0]) throw new HttpError(409, 'Sudah ada perintah/pompa aktif untuk petak ini.');
      return res.status(201).json({ ok: true, command_id: created[0].id, status: 'pending', action, duration_min: durationMin });
    }

    // stop: pompa yang sudah menyala butuh perintah stop sungguhan (event 'running'
    // ditutup saat alat ack); perintah yang masih antre cukup dibatalkan.
    const { rows: before } = await db(
      `SELECT EXISTS (SELECT 1 FROM watering_commands
                       WHERE petak_id = $1 AND action = 'start' AND status = 'acked') AS pumping,
              EXISTS (SELECT 1 FROM watering_events WHERE petak_id = $1 AND status = 'running') AS running`,
      [petakId]
    );
    if (!before[0].pumping && !before[0].running) throw new HttpError(409, 'Tidak ada penyiraman yang berjalan.');

    const { rows: queued } = await db(
      `UPDATE watering_commands SET status = 'expired'
        WHERE petak_id = $1 AND action = 'start' AND status IN ('pending', 'sent') RETURNING id`,
      [petakId]
    );
    if (!before[0].pumping) {
      await db(
        `UPDATE watering_events SET status = 'stopped', finished_at = now()
          WHERE petak_id = $1 AND status = 'running'`,
        [petakId]
      );
      return res.json({ ok: true, status: 'cancelled', action: 'stop', cancelled: queued.length });
    }

    const { rows: created } = await db(
      `INSERT INTO watering_commands (petak_id, action, status, requested_by, expires_at)
       VALUES ($1, 'stop', 'pending', $2, now() + interval '60 seconds')
       RETURNING id`,
      [petakId, req.user.id]
    );
    res.status(201).json({ ok: true, command_id: created[0].id, status: 'pending', action: 'stop' });
  })
);

// Status pompa untuk UI: sesi siram yang berjalan + perintah terakhir (pending/sent/acked/...).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
app.get(
  '/api/petaks/:id/pump',
  requireAuth,
  asyncRoute(async (req, res) => {
    const petakId = req.params.id;
    if (!UUID_RE.test(petakId)) throw new HttpError(404, 'Petak tidak ditemukan.');
    const { rows } = await db('SELECT id, last_seen_at FROM petaks WHERE id = $1 AND user_id = $2', [petakId, req.user.id]);
    if (!rows[0]) throw new HttpError(404, 'Petak tidak ditemukan.');
    await sweepPetak(petakId);
    const { rows: ev } = await db(
      `SELECT started_at, duration_min FROM watering_events
        WHERE petak_id = $1 AND status = 'running' ORDER BY started_at DESC LIMIT 1`,
      [petakId]
    );
    const { rows: cmd } = await db(
      `SELECT id, action, status, created_at, acked_at FROM watering_commands
        WHERE petak_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [petakId]
    );
    res.json({
      running: Boolean(ev[0]),
      started_at: ev[0]?.started_at ?? null,
      duration_min: ev[0]?.duration_min ?? null,
      command: cmd[0] ?? null,
      last_seen_at: rows[0].last_seen_at,
      server_time: new Date().toISOString(),
    });
  })
);

// --- Data & perintah dari alat (tanpa sesi, pakai token alat) ---
app.post(
  '/api/readings',
  deviceJsonLimit,
  requireDevice,
  asyncRoute(async (req, res) => {
    const petak = req.petak;
    rateLimited(`uid:${req.deviceUid}`, 12);
    rateLimited(`ip:${req.ip || 'unknown'}`, 60);

    const moisture = numInRange(req.body?.moisture, 'moisture', 0, 100, { required: true });
    const temperature = numInRange(req.body?.temperature, 'temperature', -20, 80);
    const humidity = numInRange(req.body?.humidity, 'humidity', 0, 100);
    const battery = numInRange(req.body?.battery, 'battery', 0, 100, { integer: true });
    const seq = numInRange(req.body?.seq, 'seq', 0, Number.MAX_SAFE_INTEGER, { integer: true });

    // recorded_at: harus ISO 8601 dan dalam 15 menit dari jam server.
    let recordedAt = null;
    if (req.body?.recorded_at !== undefined && req.body?.recorded_at !== null && req.body?.recorded_at !== '') {
      const t = Date.parse(req.body.recorded_at);
      if (!Number.isFinite(t) || Math.abs(Date.now() - t) > 15 * 60 * 1000) {
        throw new HttpError(400, 'recorded_at tidak valid atau menyimpang lebih dari 15 menit dari jam server.');
      }
      recordedAt = new Date(t).toISOString();
    }

    const { rows: ins } = await db(
      `INSERT INTO readings (petak_id, moisture, temperature, humidity, device_seq, recorded_at)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6::timestamptz, now()))
       ON CONFLICT (petak_id, device_seq) DO NOTHING RETURNING id`,
      [petak.id, moisture, temperature, humidity, seq, recordedAt]
    );
    const duplicate = !ins.length;
    if (!duplicate) {
      await db(
        `UPDATE petaks SET last_moisture = $1, last_seen_at = now(),
                battery = COALESCE($2, battery) WHERE id = $3`,
        [moisture, battery, petak.id]
      );
    } else if (battery !== null) {
      await db('UPDATE petaks SET battery = $1 WHERE id = $2', [battery, petak.id]);
    }

    const { rows: pending } = await db(
      `SELECT id, action, duration_min FROM watering_commands
        WHERE petak_id = $1 AND status = 'pending' ORDER BY created_at LIMIT 1`,
      [petak.id]
    );
    res.status(201).json({
      ok: true,
      ...(duplicate ? { duplicate: true } : {}),
      petak: petak.name,
      dry: moisture < petak.dry_threshold,
      threshold: petak.dry_threshold,
      dryThreshold: petak.dry_threshold,
      water_command: pending[0] || null,
    });
  })
);

app.get(
  '/api/device/status',
  requireDevice,
  asyncRoute(async (req, res) => {
    await sweepPetak(req.petak.id);
    res.json({
      petak: { id: req.petak.id, name: req.petak.name },
      threshold: req.petak.dry_threshold,
      auto_water: req.petak.auto_water,
      last_moisture: req.petak.last_moisture,
    });
  })
);

app.get(
  '/api/device/commands',
  requireDevice,
  asyncRoute(async (req, res) => {
    await sweepPetak(req.petak.id);
    // Polling perintah = heartbeat: alat pompa tanpa sensor tetap terlihat online.
    await db('UPDATE petaks SET last_seen_at = now() WHERE id = $1', [req.petak.id]);
    const { rows } = await db(
      `UPDATE watering_commands SET status = 'sent', picked_at = now()
        WHERE id IN (SELECT id FROM watering_commands
                      WHERE petak_id = $1 AND status = 'pending'
                        AND (expires_at IS NULL OR expires_at >= now())
                      ORDER BY created_at)
        RETURNING id, action, duration_min, status, requested_by, created_at, picked_at, expires_at`,
      [req.petak.id]
    );
    res.json({ commands: rows });
  })
);

app.post(
  '/api/device/commands/:id/ack',
  deviceJsonLimit,
  requireDevice,
  asyncRoute(async (req, res) => {
    const result = req.body?.result;
    if (!['ok', 'failed'].includes(result)) throw new HttpError(400, 'result harus "ok" atau "failed".');
    const { rows } = await db(
      `UPDATE watering_commands SET status = $3, acked_at = now()
        WHERE id = $1 AND petak_id = $2 AND status IN ('pending', 'sent', 'acked')
        RETURNING id, action, status`,
      [req.params.id, req.petak.id, result === 'ok' ? 'acked' : 'failed']
    );
    if (!rows[0]) throw new HttpError(404, 'Perintah tidak ditemukan.');
    if (result === 'failed' && rows[0].action === 'start') {
      await db(
        `UPDATE watering_events SET status = 'stopped', finished_at = now()
          WHERE petak_id = $1 AND status = 'running'`,
        [req.petak.id]
      );
    }
    // Pompa benar-benar berhenti saat alat meng-ack perintah stop.
    if (result === 'ok' && rows[0].action === 'stop') {
      await db(
        `UPDATE watering_events SET status = 'stopped', finished_at = now()
          WHERE petak_id = $1 AND status = 'running'`,
        [req.petak.id]
      );
      // Sesi selesai: lepas start + stop yang sudah di-ack supaya bisa mulai lagi.
      await db(
        `UPDATE watering_commands SET status = 'expired'
          WHERE petak_id = $1 AND status = 'acked'`,
        [req.petak.id]
      );
    }
    res.json({ ok: true, command_id: rows[0].id, status: rows[0].status, action: rows[0].action });
  })
);

app.get(
  '/api/petaks/:id/readings',
  requireAuth,
  asyncRoute(async (req, res) => {
    const hours = numInRange(req.query.hours || 24, 'hours', 1, 168, { required: true, integer: true });
    const limit = numInRange(req.query.limit || 500, 'limit', 1, 2000, { required: true, integer: true });
    const { rows } = await db(
      `SELECT r.recorded_at AS t, r.recorded_at, r.moisture, r.temperature, r.humidity
         FROM readings r JOIN petaks p ON p.id = r.petak_id
        WHERE r.petak_id = $1 AND p.user_id = $2
          AND r.recorded_at >= now() - $3::interval
        ORDER BY r.recorded_at ASC LIMIT $4`,
      [req.params.id, req.user.id, `${hours} hours`, limit]
    );
    res.json({ readings: rows });
  })
);

// Ganti token alat oleh pemiliknya (label hilang / alat dipindah tangan).
// Token lama langsung mati; token baru hanya dikirim sekali di respons ini.
app.post(
  '/api/petaks/:id/rotate',
  requireAuth,
  asyncRoute(async (req, res) => {
    const deviceToken = crypto.randomBytes(24).toString('base64url');
    const { rows } = await db(
      `UPDATE petaks SET device_token_hash = $1 WHERE id = $2 AND user_id = $3
       RETURNING id, name, device_uid`,
      [sha256(deviceToken), req.params.id, req.user.id]
    );
    if (!rows[0]) throw new HttpError(404, 'Petak tidak ditemukan.');
    res.json({ petak: rows[0], deviceUid: rows[0].device_uid, deviceToken });
  })
);

// --- Riwayat penyiraman ---
app.post(
  '/api/watering-events',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { petakId, trigger = 'manual', status = 'running', durationMinutes = null, waterLiters = null } = req.body || {};
    if (!petakId) throw new HttpError(400, 'petakId wajib.');
    if (!['manual', 'schedule', 'auto'].includes(trigger)) throw new HttpError(400, 'trigger tidak valid.');
    if (!['running', 'done', 'stopped'].includes(status)) throw new HttpError(400, 'status tidak valid.');

    const { rows } = await db(
      `INSERT INTO watering_events (petak_id, trigger, status, duration_min, water_liters, finished_at)
       SELECT p.id, $2, $3, $4, $5, CASE WHEN $3 = 'running' THEN NULL ELSE now() END
         FROM petaks p WHERE p.id = $1 AND p.user_id = $6
       RETURNING id`,
      [petakId, trigger, status, durationMinutes, waterLiters, req.user.id]
    );
    if (!rows[0]) throw new HttpError(404, 'Petak tidak ditemukan.');
    res.status(201).json({ id: rows[0].id });
  })
);

app.get(
  '/api/watering-events',
  requireAuth,
  asyncRoute(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 50, 500);
    const { rows } = await db(
      `SELECT e.id, e.petak_id, p.name AS petak_name, e.trigger, e.status,
              e.duration_min, e.water_liters, e.started_at, e.finished_at
         FROM watering_events e JOIN petaks p ON p.id = e.petak_id
        WHERE p.user_id = $1
        ORDER BY e.started_at DESC LIMIT $2`,
      [req.user.id, limit]
    );
    res.json({ events: rows });
  })
);

// --- Admin: daftar user & generator kode alat ---
app.get(
  '/api/admin/users',
  requireAdmin,
  asyncRoute(async (_req, res) => {
    const { rows } = await db(
      `SELECT u.id, u.email, u.name, u.created_at, u.last_login_at,
              (SELECT count(*) FROM petaks p WHERE p.user_id = u.id)::int AS petak_count
         FROM users u ORDER BY u.created_at DESC LIMIT 500`
    );
    res.json({ users: rows });
  })
);

app.get(
  '/api/admin/devices',
  requireAdmin,
  asyncRoute(async (_req, res) => {
    const { rows } = await db(
      `SELECT p.id, p.name, p.variety, p.device_uid, p.dry_threshold, p.auto_water,
              p.last_moisture, p.last_seen_at, p.created_at,
              u.id AS user_id, u.email AS user_email, u.name AS user_name
         FROM petaks p JOIN users u ON u.id = p.user_id
        ORDER BY p.created_at DESC LIMIT 500`
    );
    res.json({ devices: rows });
  })
);

// Buat alat baru milik satu user + terbitkan kode API sekali pakai.
// device_uid + token inilah yang ditanam di firmware alat; token hanya
// disimpan sebagai hash sehingga tidak bisa dibaca ulang dari database.
app.post(
  '/api/admin/devices',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const { userId, name, variety = null } = req.body || {};
    if (!userId || typeof userId !== 'string') throw new HttpError(400, 'userId wajib.');
    if (!name || typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'Nama alat wajib diisi.');

    const { rows: ownerRows } = await db('SELECT id, email FROM users WHERE id = $1', [userId]);
    if (!ownerRows[0]) throw new HttpError(404, 'User tidak ditemukan.');

    const deviceToken = crypto.randomBytes(24).toString('base64url');
    let petak = null;
    for (let attempt = 0; attempt < 5 && !petak; attempt += 1) {
      const deviceUid = `KP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      try {
        const { rows } = await db(
          `INSERT INTO petaks (user_id, name, variety, device_uid, device_token_hash)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, name, variety, device_uid, dry_threshold, auto_water, created_at`,
          [userId, name.trim(), variety, deviceUid, sha256(deviceToken)]
        );
        petak = rows[0];
      } catch (err) {
        if (err instanceof HttpError) throw err;
        // 23505 = unique violation (device_uid atau nama petak sudah dipakai user itu)
        if (err.code !== '23505') throw err;
        if (String(err.detail || '').includes('device_uid')) continue;
        throw new HttpError(409, 'Nama alat itu sudah dipakai user tersebut.');
      }
    }
    if (!petak) throw new HttpError(500, 'Gagal membuat id alat, coba lagi.');

    res.status(201).json({
      petak,
      owner: ownerRows[0],
      deviceUid: petak.device_uid,
      deviceToken,
      apiBase: `${baseUrl(req)}/api`,
      readingsEndpoint: `${baseUrl(req)}/api/readings`,
    });
  })
);

// Ganti token alat (mis. label hilang / alat dipindah tangan). Token lama langsung mati.
app.post(
  '/api/admin/devices/:id/rotate',
  requireAdmin,
  asyncRoute(async (req, res) => {
    const deviceToken = crypto.randomBytes(24).toString('base64url');
    const { rows } = await db(
      `UPDATE petaks SET device_token_hash = $1 WHERE id = $2
       RETURNING id, name, device_uid`,
      [sha256(deviceToken), req.params.id]
    );
    if (!rows[0]) throw new HttpError(404, 'Alat tidak ditemukan.');
    res.json({
      petak: rows[0],
      deviceUid: rows[0].device_uid,
      deviceToken,
      apiBase: `${baseUrl(req)}/api`,
      readingsEndpoint: `${baseUrl(req)}/api/readings`,
    });
  })
);

// ---------- Frontend statis ----------
const dist = path.join(ROOT, 'dist');
app.use(express.static(dist, { index: false, maxAge: IS_PROD ? '1h' : 0 }));
app.get('*', (_req, res, next) => {
  if (_req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(dist, 'index.html'), (err) => (err ? next(err) : undefined));
});

app.use((_req, res) => res.status(404).json({ error: 'Tidak ditemukan.' }));

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', err.message);
  res.status(status).json({ error: err.message || 'Kesalahan server.' });
});

// ponytail: retensi 30 hari, ganti job terjadwal kalau data membesar.
const housekeeping = async () => {
  if (!pool) return;
  try {
    await pool.query(`DELETE FROM readings WHERE recorded_at < now() - interval '30 days'`);
    await pool.query('DELETE FROM sessions WHERE expires_at < now()');
  } catch (err) {
    console.error('[housekeeping]', err.code || '', err.message);
  }
};

app.listen(PORT, () => {
  console.log(`Kebun Pintar jalan di :${PORT} | db=${pool ? 'on' : 'off'} | oauth=${GOOGLE_CLIENT_ID ? 'on' : 'off'}`);
  housekeeping();
  setInterval(housekeeping, 24 * 60 * 60 * 1000).unref?.();
});
