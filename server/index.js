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
        // Cukup untuk polling web (status tiap 1-2 dtk) + long-poll alat + klik user bersamaan.
        max: 10,
        connectionTimeoutMillis: 8000,
      })
    : null;

const db = async (text, params = [], runner = pool) => {
  if (!pool) throw new HttpError(503, 'Database belum dikonfigurasi (DATABASE_URL kosong).');
  try {
    return await runner.query(text, params);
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

// Semua perubahan perintah pompa satu petak berjalan BERGILIRAN: satu transaksi
// + advisory lock per petak. Klik ganda, start/stop beruntun, dan polling alat
// tidak bisa saling tabrak. Gagal di tengah -> ROLLBACK, tidak ada status setengah jadi.
const PETAK_LOCK_TIMEOUT = '5s';
// tryOnly: kalau lock sedang dipakai, JANGAN menunggu -> fn tidak dijalankan, balikan null.
// Dipakai untuk pekerjaan opsional (sapuan saat UI membaca status) supaya baca status
// tidak pernah antre di belakang perintah pompa.
const withPetakLock = async (petakId, fn, { tryOnly = false } = {}) => {
  if (!pool) throw new HttpError(503, 'Database belum dikonfigurasi (DATABASE_URL kosong).');
  let client;
  try {
    client = await pool.connect();
  } catch (err) {
    console.error('[db] connect', err.message);
    throw new HttpError(503, 'Database tidak bisa dihubungi.');
  }
  const q = (text, params = []) => db(text, params, client);
  try {
    await q('BEGIN');
    // Jangan menunggu selamanya kalau ada transaksi lain yang macet.
    await q(`SET LOCAL lock_timeout = '${PETAK_LOCK_TIMEOUT}'`);
    if (tryOnly) {
      const { rows } = await q('SELECT pg_try_advisory_xact_lock(hashtext($1)) AS got', [`petak:${petakId}`]);
      if (!rows[0].got) {
        await q('COMMIT');
        return null;
      }
    } else {
      await q('SELECT pg_advisory_xact_lock(hashtext($1))', [`petak:${petakId}`]);
    }
    const out = await fn(q);
    await q('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    // 55P03 = lock_timeout: ada perintah lain yang sedang diproses.
    if (err.code === '55P03') throw new HttpError(409, 'Perintah lain sedang diproses, coba lagi sebentar.');
    // 23505 = index "satu perintah aktif per petak" (pengaman terakhir).
    if (err.code === '23505') throw new HttpError(409, 'Sudah ada perintah pompa yang sedang diproses.');
    throw err;
  } finally {
    client.release();
  }
};

// Catat kejadian alat/server. Gagal mencatat TIDAK boleh menggagalkan perintah pompa,
// jadi di dalam transaksi pakai SAVEPOINT supaya error log tidak membatalkan transaksinya.
const devLog = async (q, petakId, source, level, event, message, data = null) => {
  const inTx = q !== db;
  try {
    if (inTx) await q('SAVEPOINT devlog');
    await q(
      `INSERT INTO device_logs (petak_id, source, level, event, message, data) VALUES ($1, $2, $3, $4, $5, $6)`,
      [petakId, source, level, event, message, data === null ? null : JSON.stringify(data)]
    );
    if (inTx) await q('RELEASE SAVEPOINT devlog');
  } catch (err) {
    if (inTx) await q('ROLLBACK TO SAVEPOINT devlog').catch(() => {});
    console.error('[devlog]', event, err.message);
  }
};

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
const sweepExpiredCommands = async (petakId, q = db) => {
  // Dua statement terpisah: perubahan CTE tidak terlihat oleh query utama dalam satu statement.
  const { rows: expired } = await q(
    `UPDATE watering_commands SET status = 'expired'
      WHERE petak_id = $1 AND status IN ('pending', 'sent') AND expires_at < now()
      RETURNING id`,
    [petakId]
  );
  if (!expired.length) return;
  await q(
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
const sweepFinishedWaterings = async (petakId, q = db) => {
  const { rows: done } = await q(
    `UPDATE watering_events
        SET status = 'done',
            finished_at = started_at + (COALESCE(duration_min, 0)::text || ' minutes')::interval
      WHERE petak_id = $1 AND status = 'running' AND duration_min IS NOT NULL
        AND started_at + (duration_min::text || ' minutes')::interval < now()
      RETURNING id`,
    [petakId]
  );
  if (!done.length) return;
  await q(
    `UPDATE watering_commands SET status = 'expired'
      WHERE petak_id = $1 AND action = 'start' AND status = 'acked'`,
    [petakId]
  );
};

// Alat dianggap ONLINE kalau menghubungi server dalam DEVICE_ONLINE_S terakhir.
// Long-poll ditahan maks LONG_POLL_MAX_S (5 dtk) -> alat "berdetak" tiap ~5-6 dtk,
// jadi alat mati/putus terdeteksi offline dalam ~12 dtk. Firmware lama poll tiap 5 dtk.
const DEVICE_ONLINE_S = 12;
// Lewat batas ini alat pasti sudah mematikan pompa sendiri (FAILSAFE 60 dtk) -> sesi ditutup.
const DEVICE_LOST_S = 75;
const isOnlineSql = `(last_seen_at IS NOT NULL AND last_seen_at > now() - interval '${DEVICE_ONLINE_S} seconds')`;

// Alat hilang lama: perintah yang belum jalan dibatalkan, sesi siram ditutup.
// Status yang tidak bisa dipastikan tidak boleh tampil sebagai "menyiram".
const sweepOfflineDevice = async (petakId, q = db) => {
  const { rows } = await q(
    `SELECT 1 FROM petaks WHERE id = $1
        AND (last_seen_at IS NULL OR last_seen_at < now() - interval '${DEVICE_LOST_S} seconds')`,
    [petakId]
  );
  if (!rows[0]) return;
  const { rows: cmds } = await q(
    `UPDATE watering_commands SET status = 'expired'
      WHERE petak_id = $1 AND status IN ('pending', 'sent', 'acked') RETURNING id`,
    [petakId]
  );
  const { rows: evs } = await q(
    `UPDATE watering_events SET status = 'stopped', finished_at = now()
      WHERE petak_id = $1 AND status = 'running' RETURNING id`,
    [petakId]
  );
  if (cmds.length || evs.length) {
    await devLog(q, petakId, 'server', 'warn', 'device_offline', 'Alat offline: perintah dibatalkan, sesi siram ditutup (pompa mati oleh failsafe alat)');
  }
};

// Sapuan gabungan: dipanggil pada endpoint yang sering dihubungi alat/user.
const sweepPetak = async (petakId, q = db) => {
  await sweepOfflineDevice(petakId, q);
  await sweepFinishedWaterings(petakId, q);
  await sweepExpiredCommands(petakId, q);
  // Perintah yang sudah di-ack tapi sesinya sudah selesai/dihentikan (mis. start lalu stop)
  // dilepas, supaya guard "perintah aktif" tidak memblok start berikutnya selamanya.
  await q(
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
// Log request kontrol pompa yang lambat (> 1,5 dtk) atau gagal, supaya gangguan bisa dilacak.
// Long-poll alat sengaja ditahan server, jadi tidak ikut dicatat.
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/') || req.path === '/api/device/commands') return next();
  const t0 = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - t0;
    const isPumpPath = /\/(water|pump)$/.test(req.path);
    if (ms > 1500 || res.statusCode >= 500 || (isPumpPath && res.statusCode >= 400)) {
      console.warn(`[req] ${req.method} ${req.path} ${res.statusCode} ${ms}ms`);
    }
  });
  res.on('close', () => {
    if (!res.writableFinished) console.warn(`[req] ${req.method} ${req.path} PUTUS sebelum dijawab ${Date.now() - t0}ms`);
  });
  next();
});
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// --- Akses petak: pemilik ATAU anggota yang dibagikan (petak_members) ---
// accessSql('p', 2) -> kondisi SQL "user $2 boleh memakai petak p".
const accessSql = (alias, n) =>
  `(${alias}.user_id = $${n} OR EXISTS (SELECT 1 FROM petak_members m WHERE m.petak_id = ${alias}.id AND m.user_id = $${n}))`;
// Pastikan user boleh memakai petak ini; kembalikan peran ('owner' / 'member').
const requirePetakAccess = async (petakId, userId) => {
  if (!UUID_RE.test(petakId)) throw new HttpError(404, 'Petak tidak ditemukan.');
  const { rows } = await db(
    `SELECT CASE WHEN p.user_id = $2 THEN 'owner' ELSE 'member' END AS role
       FROM petaks p WHERE p.id = $1 AND ${accessSql('p', 2)}`,
    [petakId, userId]
  );
  if (!rows[0]) throw new HttpError(404, 'Petak tidak ditemukan.');
  return rows[0].role;
};
const requirePetakOwner = async (petakId, userId) => {
  if ((await requirePetakAccess(petakId, userId)) !== 'owner') {
    throw new HttpError(403, 'Hanya pemilik petak yang boleh melakukan ini.');
  }
};

// --- Petak milik user + yang dibagikan ke user ---
app.get(
  '/api/petaks',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { rows } = await db(
      `SELECT p.id, p.name, p.variety, p.device_uid, p.dry_threshold, p.auto_water,
              p.battery, p.last_moisture, p.last_seen_at, p.pump_state,
              ${isOnlineSql.replaceAll('last_seen_at', 'p.last_seen_at')} AS online,
              EXISTS (SELECT 1 FROM watering_events e WHERE e.petak_id = p.id AND e.status = 'running') AS watering,
              (SELECT moisture FROM readings r WHERE r.petak_id = p.id
                ORDER BY r.recorded_at DESC LIMIT 1) AS latest_moisture,
              CASE WHEN p.user_id = $1 THEN 'owner' ELSE 'member' END AS role,
              CASE WHEN p.user_id = $1 THEN NULL ELSE (SELECT email FROM users WHERE id = p.user_id) END AS owner_email,
              (SELECT count(*) FROM petak_members m WHERE m.petak_id = p.id)::int AS member_count
         FROM petaks p WHERE ${accessSql('p', 1)} ORDER BY p.created_at`,
      [req.user.id]
    );
    res.json({ petaks: rows });
  })
);

app.post(
  '/api/petaks',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { name, variety = null } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'Nama petak wajib diisi.');

    // Alat IoT (device_uid + token) hanya diterbitkan admin lewat POST /api/admin/devices.
    let created;
    try {
      created = await db(
        `INSERT INTO petaks (user_id, name, variety)
         VALUES ($1, $2, $3)
         RETURNING id, name, variety, device_uid, dry_threshold, auto_water`,
        [req.user.id, name.trim(), variety]
      );
    } catch (err) {
      // 23505 = unique violation (nama petak sudah dipakai).
      if (err instanceof HttpError && err.code === '23505') {
        throw new HttpError(409, 'Nama petak itu sudah dipakai.');
      }
      throw err;
    }
    res.status(201).json({ petak: created.rows[0] });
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
    let rows;
    try {
      ({ rows } = await db(
        `UPDATE petaks SET
           name = COALESCE($1, name),
           variety = COALESCE($2, variety),
           dry_threshold = COALESCE($3, dry_threshold),
           auto_water = COALESCE($4, auto_water)
         WHERE id = $5 AND user_id = $6
         RETURNING id, name, variety, dry_threshold, auto_water`,
        [name === undefined ? null : name.trim(), variety ?? null, dry, autoWater ?? null, req.params.id, req.user.id]
      ));
    } catch (err) {
      // 23505 = unique violation (nama lahan sudah dipakai user itu).
      if (err instanceof HttpError && err.code === '23505') {
        throw new HttpError(409, 'Nama lahan itu sudah dipakai.');
      }
      throw err;
    }
    if (!rows[0]) {
      await requirePetakOwner(req.params.id, req.user.id); // 404 / 403 yang tepat
      throw new HttpError(404, 'Petak tidak ditemukan.');
    }
    res.json({ petak: rows[0] });
  })
);

// Pasang alat IoT ke lahan milik user pakai token dari admin (QR / ketik).
// Alat (device_uid + token) dipindahkan dari petak hasil generator admin ke lahan ini.
app.post(
  '/api/petaks/:id/bind',
  requireAuth,
  asyncRoute(async (req, res) => {
    const petakId = req.params.id;
    if (!UUID_RE.test(petakId)) throw new HttpError(404, 'Lahan tidak ditemukan.');
    const { token, deviceUid } = req.body || {};
    if (!token || typeof token !== 'string' || !token.trim()) throw new HttpError(400, 'Token alat wajib diisi.');
    if (deviceUid !== undefined && typeof deviceUid !== 'string') throw new HttpError(400, 'deviceUid harus teks.');
    if (!pool) throw new HttpError(503, 'Database belum dikonfigurasi (DATABASE_URL kosong).');

    let client;
    try {
      client = await pool.connect();
    } catch (err) {
      console.error('[db] connect', err.message);
      throw new HttpError(503, 'Database tidak bisa dihubungi.');
    }
    const q = (text, params = []) => db(text, params, client);
    try {
      await q('BEGIN');
      const { rows: target } = await q(
        'SELECT id, device_uid FROM petaks WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [petakId, req.user.id]
      );
      if (!target[0]) throw new HttpError(404, 'Lahan tidak ditemukan.');
      if (target[0].device_uid) throw new HttpError(409, 'Lahan ini sudah terpasang alat IoT.');
      const { rows: src } = await q(
        `SELECT id, device_uid, device_token_hash, battery, last_moisture, last_seen_at, pump_state
           FROM petaks WHERE user_id = $1 AND device_token_hash = $2 FOR UPDATE`,
        [req.user.id, sha256(token.trim())]
      );
      if (!src[0]) throw new HttpError(404, 'Token alat tidak dikenali di akun ini.');
      if (deviceUid && deviceUid.trim() && deviceUid.trim() !== src[0].device_uid) {
        throw new HttpError(400, 'Device UID tidak cocok dengan token.');
      }
      const { rows: used } = await q(
        `SELECT ((SELECT count(*) FROM readings WHERE petak_id = $1)
               + (SELECT count(*) FROM watering_events WHERE petak_id = $1))::int AS n`,
        [src[0].id]
      );
      if (used[0].n > 0) {
        throw new HttpError(409, 'Alat itu sudah dipakai lahan lain yang berisi data. Minta admin ganti token.');
      }
      // Lepas UID dulu supaya unique(device_uid) tidak bentrok saat dipindah.
      const s = src[0];
      await q('UPDATE petaks SET device_uid = NULL, device_token_hash = NULL WHERE id = $1', [s.id]);
      const { rows: moved } = await q(
        `UPDATE petaks SET
           device_uid = $1, device_token_hash = $2,
           battery = COALESCE($3, battery),
           last_moisture = COALESCE($4, last_moisture),
           last_seen_at = COALESCE($5, last_seen_at),
           pump_state = COALESCE($6, pump_state)
         WHERE id = $7
         RETURNING id, name, variety, device_uid, dry_threshold, auto_water`,
        [s.device_uid, s.device_token_hash, s.battery, s.last_moisture, s.last_seen_at, s.pump_state, petakId]
      );
      await q('DELETE FROM petaks WHERE id = $1', [s.id]);
      await q('COMMIT');
      res.json({ petak: moved[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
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
    await requirePetakAccess(petakId, req.user.id);

    let durationMin = null;
    if (action === 'start') {
      const raw = duration_min ?? durationMinutes ?? 10;
      // Maks 15 menit: sama dengan batas pengaman firmware pompa (MAX_DURASI_DETIK).
      if (raw === null || typeof raw === 'boolean' || !Number.isInteger(Number(raw)) || Number(raw) < 5 || Number(raw) > 15) {
        throw new HttpError(400, 'duration_min harus bilangan bulat 5-15.');
      }
      durationMin = Number(raw);
    }

    // Satu perintah per petak dalam satu waktu (lihat withPetakLock).
    const out = await withPetakLock(petakId, async (q) => {
      await sweepPetak(petakId, q);

      if (action === 'start') {
        // Alat offline: jangan antrekan start (bisa menyala tiba-tiba saat alat kembali).
        const { rows: dev } = await q(
          `SELECT ${isOnlineSql} AS online,
                  floor(extract(epoch FROM now() - last_seen_at))::int AS ago_s
             FROM petaks WHERE id = $1`,
          [petakId]
        );
        if (!dev[0]?.online) {
          const ago = dev[0]?.ago_s;
          throw new HttpError(
            409,
            ago == null
              ? 'Alat belum pernah terhubung. Pompa tidak bisa dinyalakan.'
              : `Alat offline (terakhir terhubung ${ago < 120 ? `${ago} detik` : `${Math.round(ago / 60)} menit`} lalu). Pompa tidak bisa dinyalakan.`
          );
        }
        const { rows: active } = await q(
          `SELECT action, status FROM watering_commands
            WHERE petak_id = $1 AND status IN ('pending', 'sent', 'acked')
            ORDER BY created_at DESC LIMIT 1`,
          [petakId]
        );
        if (active[0]) {
          throw new HttpError(
            409,
            active[0].action === 'stop'
              ? 'Pompa sedang dimatikan, tunggu sebentar lalu coba lagi.'
              : 'Sudah ada perintah/pompa aktif untuk petak ini.'
          );
        }
        const { rows: created } = await q(
          `INSERT INTO watering_commands (petak_id, action, duration_min, status, requested_by, expires_at)
           VALUES ($1, 'start', $2, 'pending', $3, now() + interval '60 seconds') RETURNING id`,
          [petakId, durationMin, req.user.id]
        );
        await q(
          `INSERT INTO watering_events (petak_id, trigger, status, duration_min) VALUES ($1, 'manual', 'running', $2)`,
          [petakId, durationMin]
        );
        return { code: 201, body: { ok: true, command_id: created[0].id, status: 'pending', action, duration_min: durationMin } };
      }

      // stop yang sama sudah antre -> kembalikan yang itu (klik ganda tidak menumpuk perintah).
      const { rows: inflightStop } = await q(
        `SELECT id, status FROM watering_commands
          WHERE petak_id = $1 AND action = 'stop' AND status IN ('pending', 'sent')
          ORDER BY created_at DESC LIMIT 1`,
        [petakId]
      );
      if (inflightStop[0]) {
        return { code: 200, body: { ok: true, command_id: inflightStop[0].id, status: inflightStop[0].status, action: 'stop', duplicate: true } };
      }

      // stop: pompa yang sudah menyala butuh perintah stop sungguhan (event 'running'
      // ditutup saat alat ack); perintah yang masih antre cukup dibatalkan.
      const { rows: before } = await q(
        `SELECT EXISTS (SELECT 1 FROM watering_commands
                         WHERE petak_id = $1 AND action = 'start' AND status = 'acked') AS pumping,
                EXISTS (SELECT 1 FROM watering_events WHERE petak_id = $1 AND status = 'running') AS running`,
        [petakId]
      );
      if (!before[0].pumping && !before[0].running) {
        // Tidak ada sesi tercatat (mis. alat restart lalu lapor pompa OFF padahal relay masih nyala):
        // selama alat online tetap kirim perintah stop supaya pompa selalu bisa dimatikan dari aplikasi.
        const { rows: dev } = await q(`SELECT ${isOnlineSql} AS online FROM petaks WHERE id = $1`, [petakId]);
        if (!dev[0]?.online) throw new HttpError(409, 'Tidak ada penyiraman yang berjalan.');
        const { rows: forced } = await q(
          `INSERT INTO watering_commands (petak_id, action, status, requested_by, expires_at)
           VALUES ($1, 'stop', 'pending', $2, now() + interval '60 seconds') RETURNING id`,
          [petakId, req.user.id]
        );
        return { code: 201, body: { ok: true, command_id: forced[0].id, status: 'pending', action: 'stop', forced: true } };
      }

      const { rows: queued } = await q(
        // RETURNING melihat nilai BARU, jadi status lama diambil lewat subquery.
        `UPDATE watering_commands c SET status = 'expired'
           FROM (SELECT id, status AS old_status FROM watering_commands
                  WHERE petak_id = $1 AND action = 'start' AND status IN ('pending', 'sent')) o
          WHERE c.id = o.id
          RETURNING c.id, (o.old_status = 'sent') AS was_sent`,
        [petakId]
      );
      // Start yang sudah 'sent' mungkin sudah sempat menyalakan pompa: tetap kirim stop sungguhan.
      const maybeOn = before[0].pumping || queued.some((c) => c.was_sent);
      if (!maybeOn) {
        await q(
          `UPDATE watering_events SET status = 'stopped', finished_at = now()
            WHERE petak_id = $1 AND status = 'running'`,
          [petakId]
        );
        return { code: 200, body: { ok: true, status: 'cancelled', action: 'stop', cancelled: queued.length } };
      }

      const { rows: created } = await q(
        `INSERT INTO watering_commands (petak_id, action, status, requested_by, expires_at)
         VALUES ($1, 'stop', 'pending', $2, now() + interval '60 seconds')
         RETURNING id`,
        [petakId, req.user.id]
      );
      return { code: 201, body: { ok: true, command_id: created[0].id, status: 'pending', action: 'stop' } };
    });
    // Perintah baru sudah COMMIT: bangunkan long-poll alat supaya langsung diambil.
    if (out.code === 201) notifyCommand(petakId);
    res.status(out.code).json(out.body);
  })
);

// Status pompa untuk UI: sesi siram yang berjalan + perintah terakhir (pending/sent/acked/...).
app.get(
  '/api/petaks/:id/pump',
  requireAuth,
  asyncRoute(async (req, res) => {
    const petakId = req.params.id;
    await requirePetakAccess(petakId, req.user.id);
    // Sapuan hanya kalau lock bebas: baca status tidak boleh antre di belakang perintah pompa.
    await withPetakLock(petakId, (q) => sweepPetak(petakId, q), { tryOnly: true });
    const { rows } = await db(`SELECT last_seen_at, pump_state, ${isOnlineSql} AS online FROM petaks WHERE id = $1`, [petakId]);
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
    const { rows: lastEv } = await db(
      `SELECT status FROM watering_events WHERE petak_id = $1 ORDER BY started_at DESC, id DESC LIMIT 1`,
      [petakId]
    );
    res.json({
      running: Boolean(ev[0]),
      started_at: ev[0]?.started_at ?? null,
      duration_min: ev[0]?.duration_min ?? null,
      command: cmd[0] ?? null,
      event_status: lastEv[0]?.status ?? null,
      last_seen_at: rows[0].last_seen_at,
      online: rows[0].online,
      pump_state: rows[0].pump_state,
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
    await withPetakLock(req.petak.id, (q) => sweepPetak(req.petak.id, q));
    res.json({
      petak: { id: req.petak.id, name: req.petak.name },
      threshold: req.petak.dry_threshold,
      auto_water: req.petak.auto_water,
      last_moisture: req.petak.last_moisture,
    });
  })
);

// Laporan keadaan dari firmware (opsional; firmware lama tidak mengirim):
//   x-pump-state: on|off   -> keadaan relay sebenarnya
//   x-uptime-s:  detik     -> lama alat menyala sejak boot
const deviceReport = (req) => {
  const st = String(req.get('x-pump-state') || '').toLowerCase();
  const up = Number(req.get('x-uptime-s'));
  return {
    pumpState: st === 'on' || st === 'off' ? st : null,
    uptimeS: Number.isFinite(up) && up >= 0 && up < 10 * 365 * 86400 ? Math.floor(up) : null,
  };
};

// Samakan server dengan keadaan alat sebelum perintah baru dibagikan.
const reconcileWithDevice = async (petakId, report, q) => {
  // 1) Alat baru menyala: perintah yang dibuat SEBELUM alat boot sudah basi -> jangan dijalankan.
  if (report.uptimeS !== null && report.uptimeS < 120) {
    const { rows: stale } = await q(
      `UPDATE watering_commands SET status = 'expired'
        WHERE petak_id = $1 AND status IN ('pending', 'sent')
          AND created_at < now() - ($2::text || ' seconds')::interval
        RETURNING id, action`,
      [petakId, report.uptimeS]
    );
    for (const c of stale) {
      await devLog(q, petakId, 'server', 'warn', 'command_stale_after_boot', `${c.action} dibatalkan: dibuat sebelum alat menyala`, { command_id: c.id });
    }
  }
  if (report.pumpState !== 'off') return;
  // 2) Firmware meng-ack SEBELUM poll berikutnya. Masih 'sent' di poll baru = respons poll hilang.
  const { rows: lost } = await q(
    `UPDATE watering_commands SET status = 'failed', acked_at = now()
      WHERE petak_id = $1 AND status = 'sent' RETURNING id, action`,
    [petakId]
  );
  for (const c of lost) {
    await devLog(q, petakId, 'server', 'warn', 'command_lost', `${c.action} tidak sampai ke alat`, { command_id: c.id });
  }
  // 3) Pompa sebenarnya OFF (durasi habis, failsafe, listrik putus) tapi server masih anggap jalan.
  const { rows: hasPending } = await q(
    `SELECT 1 FROM watering_commands WHERE petak_id = $1 AND action = 'start' AND status = 'pending' LIMIT 1`,
    [petakId]
  );
  if (hasPending[0]) return; // start baru menunggu diambil: sesi 'running' itu sah
  const { rows: closed } = await q(
    `UPDATE watering_events SET status = 'stopped', finished_at = now()
      WHERE petak_id = $1 AND status = 'running' RETURNING id`,
    [petakId]
  );
  await q(`UPDATE watering_commands SET status = 'expired' WHERE petak_id = $1 AND status = 'acked'`, [petakId]);
  if (closed.length) {
    await devLog(q, petakId, 'server', 'warn', 'state_resync', 'Alat melapor pompa OFF, sesi siram ditutup');
  }
};

// --- Long-poll perintah ---
// Alat memanggil GET /api/device/commands?wait=20: kalau belum ada perintah, request
// DITAHAN (tanpa memegang koneksi DB) sampai user menekan Mulai/Stop atau waktu habis.
// Perintah sampai ke alat < 1 dtk tanpa polling rapat. Tanpa ?wait = perilaku lama.
// Cukup in-memory: backend berjalan 1 proses PM2. Restart server = request putus,
// alat langsung poll lagi.
// Sengaja pendek: tiap balikan poll = detak "online". Alat boleh minta ?wait=20,
// server tetap membatasi ke nilai ini (tanpa perlu upload firmware).
const LONG_POLL_MAX_S = 5;
const LONG_POLL_MAX_WAITERS = 2; // per petak; token alat tidak bisa menumpuk request menggantung
const commandWaiters = new Map(); // petakId -> Set<wake()>
const notifyCommand = (petakId) => {
  const set = commandWaiters.get(petakId);
  if (set) for (const wake of [...set]) wake();
};
const waitForCommand = (petakId, ms, res) =>
  new Promise((resolve) => {
    let set = commandWaiters.get(petakId);
    if (!set) commandWaiters.set(petakId, (set = new Set()));
    if (set.size >= LONG_POLL_MAX_WAITERS) return resolve();
    const wake = () => {
      clearTimeout(timer);
      res.off('close', wake);
      set.delete(wake);
      if (!set.size) commandWaiters.delete(petakId);
      resolve();
    };
    const timer = setTimeout(wake, ms);
    res.on('close', wake); // alat putus di tengah tunggu
    set.add(wake);
  });

const pollCommands = (petakId, report) =>
  withPetakLock(petakId, async (q) => {
      await sweepPetak(petakId, q);
      await reconcileWithDevice(petakId, report, q);
      // Polling perintah = heartbeat: alat pompa tanpa sensor tetap terlihat online.
      await q(
        `UPDATE petaks SET last_seen_at = now(), pump_state = COALESCE($2, pump_state) WHERE id = $1`,
        [petakId, report.pumpState]
      );
      // SATU perintah per poll (yang terlama), tidak pernah start+stop sekaligus.
      const { rows: picked } = await q(
        `UPDATE watering_commands SET status = 'sent', picked_at = now()
          WHERE id = (SELECT id FROM watering_commands
                       WHERE petak_id = $1 AND status = 'pending'
                         AND (expires_at IS NULL OR expires_at >= now())
                       ORDER BY created_at LIMIT 1)
          RETURNING id, action, duration_min, status, requested_by, created_at, picked_at, expires_at`,
        [petakId]
      );
      for (const c of picked) {
        await devLog(q, petakId, 'server', 'info', 'command_sent', `${c.action} dikirim ke alat`, { command_id: c.id, duration_min: c.duration_min });
      }
      return picked;
  });

app.get(
  '/api/device/commands',
  requireDevice,
  asyncRoute(async (req, res) => {
    const petakId = req.petak.id;
    const report = deviceReport(req);
    const waitS = Math.min(Math.max(Math.floor(Number(req.query.wait) || 0), 0), LONG_POLL_MAX_S);
    let rows = await pollCommands(petakId, report);
    if (!rows.length && waitS > 0) {
      await waitForCommand(petakId, waitS * 1000, res);
      // Alat sudah putus: jangan tandai perintah 'sent' ke koneksi yang mati.
      if (res.destroyed || res.writableEnded) return;
      // Laporan relay di header sudah basi (dibuat sebelum menunggu): jangan dipakai reconcile lagi.
      rows = await pollCommands(petakId, { pumpState: null, uptimeS: null });
    }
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
    if (!UUID_RE.test(req.params.id)) throw new HttpError(404, 'Perintah tidak ditemukan.');
    const petakId = req.petak.id;
    const row = await withPetakLock(petakId, async (q) => {
      const { rows } = await q(
        `UPDATE watering_commands SET status = $3, acked_at = now()
          WHERE id = $1 AND petak_id = $2 AND status IN ('pending', 'sent', 'acked')
          RETURNING id, action, status`,
        [req.params.id, petakId, result === 'ok' ? 'acked' : 'failed']
      );
      if (!rows[0]) {
        // Perintah sudah kedaluwarsa/dibatalkan: alat akan mematikan pompa sendiri (aman).
        await devLog(q, petakId, 'server', 'warn', 'ack_rejected', 'Ack untuk perintah yang sudah tidak berlaku', { command_id: req.params.id, result });
        return null;
      }
      await devLog(q, petakId, 'server', result === 'ok' ? 'info' : 'warn', `ack_${result}`, `${rows[0].action} ${result === 'ok' ? 'dijalankan' : 'gagal'} di alat`, { command_id: rows[0].id });
      if (result === 'failed' && rows[0].action === 'start') {
        await q(
          `UPDATE watering_events SET status = 'stopped', finished_at = now()
            WHERE petak_id = $1 AND status = 'running'`,
          [petakId]
        );
      }
      // Pompa benar-benar berhenti saat alat meng-ack perintah stop.
      if (result === 'ok' && rows[0].action === 'stop') {
        await q(
          `UPDATE watering_events SET status = 'stopped', finished_at = now()
            WHERE petak_id = $1 AND status = 'running'`,
          [petakId]
        );
        // Sesi selesai: lepas start + stop yang sudah di-ack supaya bisa mulai lagi.
        await q(`UPDATE watering_commands SET status = 'expired' WHERE petak_id = $1 AND status = 'acked'`, [petakId]);
      }
      return rows[0];
    });
    if (!row) throw new HttpError(404, 'Perintah tidak ditemukan.');
    res.json({ ok: true, command_id: row.id, status: row.status, action: row.action });
  })
);

// --- Log perangkat ---
// Alat mengirim catatan kejadiannya (boot, relay ON/OFF, failsafe, WiFi putus, ...).
const LOG_LEVELS = ['info', 'warn', 'error'];
const LOG_EVENT_RE = /^[a-z0-9_]{1,40}$/;
app.post(
  '/api/device/logs',
  deviceJsonLimit,
  requireDevice,
  asyncRoute(async (req, res) => {
    rateLimited(`log:${req.deviceUid}`, 20);
    const items = Array.isArray(req.body?.logs) ? req.body.logs : [req.body];
    if (!items.length || items.length > 20) throw new HttpError(400, 'logs harus 1-20 entri.');
    const clean = items.map((it) => {
      const event = String(it?.event || '');
      if (!LOG_EVENT_RE.test(event)) throw new HttpError(400, 'event harus huruf kecil/angka/_ (maks 40).');
      const level = LOG_LEVELS.includes(it?.level) ? it.level : 'info';
      const message = it?.message == null ? null : String(it.message).slice(0, 200);
      const up = Number(it?.uptime_s);
      // Waktu kejadian = sekarang - (uptime saat kirim - uptime saat kejadian).
      const ago = Number.isFinite(up) && Number.isFinite(Number(req.body?.uptime_s))
        ? Math.max(0, Math.min(3600, Number(req.body.uptime_s) - up)) : 0;
      return { event, level, message, ago, uptime: Number.isFinite(up) ? Math.floor(up) : null };
    });
    for (const c of clean) {
      await db(
        `INSERT INTO device_logs (petak_id, source, level, event, message, data, created_at)
         VALUES ($1, 'device', $2, $3, $4, $5, now() - ($6::text || ' seconds')::interval)`,
        [req.petak.id, c.level, c.event, c.message, c.uptime === null ? null : JSON.stringify({ uptime_s: c.uptime }), c.ago]
      );
    }
    res.status(201).json({ ok: true, saved: clean.length });
  })
);

app.get(
  '/api/petaks/:id/device-logs',
  requireAuth,
  asyncRoute(async (req, res) => {
    const petakId = req.params.id;
    const limit = numInRange(req.query.limit || 100, 'limit', 1, 500, { required: true, integer: true });
    await requirePetakAccess(petakId, req.user.id);
    const { rows: own } = await db('SELECT id, pump_state, last_seen_at FROM petaks WHERE id = $1', [petakId]);
    const { rows } = await db(
      `SELECT id, source, level, event, message, data, created_at FROM device_logs
        WHERE petak_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2`,
      [petakId, limit]
    );
    res.json({ logs: rows, pump_state: own[0].pump_state, last_seen_at: own[0].last_seen_at });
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
        WHERE r.petak_id = $1 AND ${accessSql('p', 2)}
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

// --- Berbagi petak ke akun lain (pemilik yang mengatur) ---
app.get(
  '/api/petaks/:id/members',
  requireAuth,
  asyncRoute(async (req, res) => {
    const role = await requirePetakAccess(req.params.id, req.user.id);
    const { rows } = await db(
      `SELECT u.id AS user_id, u.email, u.name, m.created_at
         FROM petak_members m JOIN users u ON u.id = m.user_id
        WHERE m.petak_id = $1 ORDER BY m.created_at`,
      [req.params.id]
    );
    const { rows: owner } = await db(
      `SELECT u.email, u.name FROM petaks p JOIN users u ON u.id = p.user_id WHERE p.id = $1`,
      [req.params.id]
    );
    res.json({ role, me: req.user.id, owner: owner[0], members: rows });
  })
);

app.post(
  '/api/petaks/:id/members',
  requireAuth,
  asyncRoute(async (req, res) => {
    await requirePetakOwner(req.params.id, req.user.id);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) throw new HttpError(400, 'Email tidak valid.');
    const { rows: users } = await db('SELECT id, email, name FROM users WHERE lower(email) = $1', [email]);
    if (!users[0]) {
      throw new HttpError(404, 'Akun dengan email itu belum ada. Minta dia masuk dengan Google di web ini sekali dulu.');
    }
    if (users[0].id === req.user.id) throw new HttpError(400, 'Itu akun Anda sendiri (pemilik).');
    const { rows } = await db(
      `INSERT INTO petak_members (petak_id, user_id, added_by) VALUES ($1, $2, $3)
       ON CONFLICT (petak_id, user_id) DO NOTHING RETURNING created_at`,
      [req.params.id, users[0].id, req.user.id]
    );
    if (!rows[0]) throw new HttpError(409, 'Akun itu sudah punya akses ke petak ini.');
    res.status(201).json({ member: { user_id: users[0].id, email: users[0].email, name: users[0].name, created_at: rows[0].created_at } });
  })
);

// Pemilik mencabut anggota, atau anggota keluar sendiri.
app.delete(
  '/api/petaks/:id/members/:userId',
  requireAuth,
  asyncRoute(async (req, res) => {
    const role = await requirePetakAccess(req.params.id, req.user.id);
    if (role !== 'owner' && req.params.userId !== req.user.id) {
      throw new HttpError(403, 'Hanya pemilik petak yang boleh mencabut akses orang lain.');
    }
    if (!UUID_RE.test(req.params.userId)) throw new HttpError(404, 'Anggota tidak ditemukan.');
    const { rowCount } = await db('DELETE FROM petak_members WHERE petak_id = $1 AND user_id = $2', [req.params.id, req.params.userId]);
    if (!rowCount) throw new HttpError(404, 'Anggota tidak ditemukan.');
    res.json({ ok: true });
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
         FROM petaks p WHERE p.id = $1 AND ${accessSql('p', 6)}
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
        WHERE ${accessSql('p', 1)}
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
// Migrasi kecil yang dibutuhkan kode ini (salinan idempoten dari akhir db/schema-node.sql),
// supaya server tetap jalan walau schema belum dijalankan manual.
const ensurePumpSchema = async () => {
  if (!pool) return;
  const steps = [
    `ALTER TABLE petaks ADD COLUMN IF NOT EXISTS pump_state text`,
    `CREATE TABLE IF NOT EXISTS device_logs (
       id bigserial PRIMARY KEY,
       petak_id uuid NOT NULL REFERENCES petaks(id) ON DELETE CASCADE,
       source text NOT NULL CHECK (source IN ('device', 'server')),
       level text NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'warn', 'error')),
       event text NOT NULL, message text, data jsonb,
       created_at timestamptz NOT NULL DEFAULT now())`,
    `CREATE INDEX IF NOT EXISTS device_logs_petak_time_idx ON device_logs(petak_id, created_at DESC)`,
    `UPDATE watering_commands c SET status = 'expired'
      WHERE c.status IN ('pending', 'sent')
        AND EXISTS (SELECT 1 FROM watering_commands d
                     WHERE d.petak_id = c.petak_id AND d.status IN ('pending', 'sent')
                       AND (d.created_at, d.id) > (c.created_at, c.id))`,
    `CREATE UNIQUE INDEX IF NOT EXISTS watering_commands_one_inflight_uq
       ON watering_commands(petak_id) WHERE status IN ('pending', 'sent')`,
    `CREATE TABLE IF NOT EXISTS petak_members (
       petak_id uuid NOT NULL REFERENCES petaks(id) ON DELETE CASCADE,
       user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
       added_by uuid REFERENCES users(id) ON DELETE SET NULL,
       created_at timestamptz NOT NULL DEFAULT now(),
       PRIMARY KEY (petak_id, user_id))`,
    `CREATE INDEX IF NOT EXISTS petak_members_user_idx ON petak_members(user_id)`,
  ];
  for (const sql of steps) {
    try {
      await pool.query(sql);
    } catch (err) {
      console.error('[schema]', err.code || '', err.message);
    }
  }
};

const housekeeping = async () => {
  if (!pool) return;
  try {
    await pool.query(`DELETE FROM readings WHERE recorded_at < now() - interval '30 days'`);
    await pool.query(`DELETE FROM device_logs WHERE created_at < now() - interval '30 days'`);
    await pool.query('DELETE FROM sessions WHERE expires_at < now()');
  } catch (err) {
    console.error('[housekeeping]', err.code || '', err.message);
  }
};

app.listen(PORT, () => {
  console.log(`Kebun Pintar jalan di :${PORT} | db=${pool ? 'on' : 'off'} | oauth=${GOOGLE_CLIENT_ID ? 'on' : 'off'}`);
  ensurePumpSchema().then(housekeeping);
  setInterval(housekeeping, 24 * 60 * 60 * 1000).unref?.();
});
