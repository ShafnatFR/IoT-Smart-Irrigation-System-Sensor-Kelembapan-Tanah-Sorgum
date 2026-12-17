/**
 * API data layer untuk frontend Kebun Pintar.
 * Semua fetch pakai credentials: 'include' + AbortSignal.timeout(8000).
 * Gagal/non-JSON → null / {} agar UI bisa fallback ke data contoh.
 */

export interface ApiReading {
  t: string;
  moisture: number;
  temperature?: number | null;
  humidity?: number | null;
}

/** Batas atas jam yang dilayani server (validasi 1..168). */
export const MAX_READING_HOURS = 168;

/** Bentuk mentah satu baris readings dari server. */
interface RawReading {
  t?: unknown;
  recorded_at?: unknown;
  moisture?: unknown;
  temperature?: unknown;
  humidity?: unknown;
}

const numOrNull = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  // pg numeric dikirim sebagai string ("22.50")
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

/**
 * Ambil bacaan sensor untuk satu petak dalam rentang jam terakhir.
 * @param petakId ID petak (encodeURIComponent dipakai di URL)
 * @param hours   jam ke belakang (default 24, dijepit 1..168)
 * @returns array ApiReading urut NAIK (terlama → terbaru), [] kalau sukses tapi kosong,
 *          null kalau gagal/non-JSON
 */
export async function fetchReadings(
  petakId: string,
  hours = 24
): Promise<ApiReading[] | null> {
  try {
    const safeHours = Math.min(MAX_READING_HOURS, Math.max(1, Math.round(hours) || 1));
    const url = `/api/petaks/${encodeURIComponent(petakId)}/readings?hours=${safeHours}`;
    const signal = AbortSignal.timeout(8000);
    const res = await fetch(url, { credentials: 'include', signal });
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('application/json')) return null;
    if (!res.ok) return null;
    const data = await res.json();
    const raw: RawReading[] = Array.isArray(data?.readings) ? data.readings : [];
    const readings: ApiReading[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const moisture = numOrNull(item.moisture);
      if (moisture === null) continue; // buang baris tanpa moisture angka
      // kontrak server: recorded_at; klien lama: t
      const tRaw = typeof item.t === 'string' && item.t ? item.t : item.recorded_at;
      if (typeof tRaw !== 'string' || !tRaw) continue;
      if (Number.isNaN(new Date(tRaw).getTime())) continue; // tanggal tidak valid
      readings.push({
        t: tRaw,
        moisture,
        temperature: numOrNull(item.temperature),
        humidity: numOrNull(item.humidity),
      });
    }
    // server sudah mengirim naik, tapi jangan bergantung: urutkan sendiri
    readings.sort((a, b) => new Date(a.t).getTime() - new Date(b.t).getTime());
    return readings;
  } catch {
    return null;
  }
}

/** Batas durasi penyiraman yang diterima server (menit). */
export const MIN_WATER_MINUTES = 5;
export const MAX_WATER_MINUTES = 15; // sama dengan batas pengaman firmware pompa

/** UUID = petak asli dari server; selain itu (mis. "petak-a") = data contoh/demo. */
export const isServerPetakId = (id: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export type PumpStatus = {
  running: boolean;
  started_at: string | null;
  duration_min: number | null;
  command: { id: string; action: 'start' | 'stop'; status: string } | null;
  last_seen_at: string | null;
  /** Alat menghubungi server dalam 12 dtk terakhir (dihitung server). */
  online?: boolean;
  pump_state?: 'on' | 'off' | null;
  /** Status sesi siram terakhir: 'done' = selesai normal, 'stopped' = dihentikan alat/putus. */
  event_status?: 'running' | 'done' | 'stopped' | null;
  server_time: string;
};

/** Status pompa dari server. `null` = gagal jaringan / belum login. */
export async function fetchPumpStatus(petakId: string): Promise<PumpStatus | null> {
  try {
    const res = await fetch(`/api/petaks/${encodeURIComponent(petakId)}/pump`, {
      credentials: 'include',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    return (await res.json()) as PumpStatus;
  } catch {
    return null;
  }
}

/** Ambil `error` (string) dari body JSON server, kalau ada. */
const readError = (data: unknown): string | undefined => {
  if (!data || typeof data !== 'object') return undefined;
  const err = (data as { error?: unknown }).error;
  return typeof err === 'string' && err.trim() ? err.trim() : undefined;
};

/** Ambil field string dari body JSON server, kalau ada. */
const readString = (data: unknown, key: string): string | undefined => {
  if (!data || typeof data !== 'object') return undefined;
  const value = (data as Record<string, unknown>)[key];
  return typeof value === 'string' && value ? value : undefined;
};

/**
 * POST JSON ke server. Gagal jaringan / non-JSON / body rusak → `{res:null,data:null}`
 * supaya pemanggil bisa fallback ke mode lokal tanpa pesan error.
 */
const postJson = async (
  url: string,
  body?: unknown
): Promise<{ res: Response | null; data: unknown; why?: string }> => {
  try {
    const res = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const type = res.headers.get('content-type') ?? '';
    // why = alasan teknis singkat, ditampilkan supaya gangguan bisa dilacak.
    if (!type.includes('application/json')) return { res: null, data: null, why: `HTTP ${res.status}, bukan JSON` };
    try {
      return { res, data: await res.json() };
    } catch {
      return { res: null, data: null, why: `HTTP ${res.status}, JSON rusak` };
    }
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    return { res: null, data: null, why: name === 'TimeoutError' ? 'timeout 8 dtk' : 'jaringan putus' };
  }
};

const sleepMs = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Mulai penyiraman di server (butuh sesi login).
 * `error` hanya diisi kalau server benar-benar menjawab JSON non-2xx (mis. 409 sesi aktif);
 * gagal jaringan / belum login → `{ok:false}` tanpa `error`, UI lanjut mode lokal.
 */
export async function startWatering(
  petakId: string,
  durationMinutes: number
): Promise<{ ok: boolean; error?: string; commandId?: string }> {
  const raw = Math.round(durationMinutes);
  const duration = Math.min(
    MAX_WATER_MINUTES,
    Math.max(MIN_WATER_MINUTES, Number.isFinite(raw) ? raw : MIN_WATER_MINUTES)
  );
  const { res, data, why } = await postJson(
    `/api/petaks/${encodeURIComponent(petakId)}/water`,
    { action: 'start', duration_min: duration }
  );
  if (!res) return { ok: false, error: `Tidak terhubung ke server (${why}). Cek internet atau login ulang.` };
  if (!res.ok) return { ok: false, error: readError(data) ?? `Server menolak (${res.status})` };
  return { ok: true, commandId: readString(data, 'command_id') };
}

/**
 * Hentikan penyiraman. `cancelled` terisi kalau perintah masih antre dan dibatalkan.
 * STOP dicoba ulang otomatis (maks 4x) kalau jaringan/server sedang gangguan:
 * server menyimpan stop secara idempoten, jadi kirim ulang tidak menumpuk perintah.
 */
export async function stopWatering(
  petakId: string,
  onRetry?: (attempt: number) => void
): Promise<{ ok: boolean; error?: string; cancelled?: number }> {
  let res: Response | null = null;
  let data: unknown = null;
  let why: string | undefined;
  for (let attempt = 1; attempt <= 4; attempt++) {
    if (attempt > 1) {
      onRetry?.(attempt);
      await sleepMs(1000);
    }
    ({ res, data, why } = await postJson(`/api/petaks/${encodeURIComponent(petakId)}/water`, { action: 'stop' }));
    // Ulangi hanya untuk gangguan sementara: tidak terhubung, 5xx, atau 409 "sedang diproses".
    const transient = !res || res.status >= 500 || (res.status === 409 && /sedang diproses/i.test(readError(data) ?? ''));
    if (!transient) break;
  }
  if (!res) return { ok: false, error: `Tidak terhubung ke server (${why}). Stop belum terkirim — coba lagi, atau cabut steker pompa.` };
  if (!res.ok) return { ok: false, error: readError(data) ?? `Server menolak (${res.status})` };
  const cancelled = data && typeof data === 'object' ? (data as { cancelled?: unknown }).cancelled : undefined;
  return {
    ok: true,
    cancelled: typeof cancelled === 'number' ? cancelled : undefined,
  };
}

/**
 * Ganti token perangkat petak. Token baru hanya ditampilkan sekali oleh server.
 */
export async function rotateDeviceToken(
  petakId: string
): Promise<{ ok: boolean; error?: string; deviceUid?: string; deviceToken?: string }> {
  const { res, data } = await postJson(
    `/api/petaks/${encodeURIComponent(petakId)}/rotate`
  );
  if (!res) return { ok: false };
  if (!res.ok) return { ok: false, error: readError(data) ?? `Server menolak (${res.status})` };
  const deviceUid = readString(data, 'deviceUid');
  const deviceToken = readString(data, 'deviceToken');
  if (!deviceToken) {
    return { ok: false, error: 'Server tidak mengirim token baru.', deviceUid };
  }
  return { ok: true, deviceUid, deviceToken };
}

/**
 * Pasang alat IoT ke lahan pakai token dari admin (QR/ketik manual).
 * Token juga bisa dibaca dari QR JSON `{deviceUid, token}` atau teks `UID:Token`.
 */
export async function bindPetakToken(petakId: string, raw: string): Promise<{ ok: boolean; error?: string }> {
  const text = raw.trim();
  let token = text;
  let deviceUid: string | undefined;
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as { token?: unknown; deviceToken?: unknown; deviceUid?: unknown };
      token = typeof parsed.token === 'string' ? parsed.token : typeof parsed.deviceToken === 'string' ? parsed.deviceToken : '';
      deviceUid = typeof parsed.deviceUid === 'string' ? parsed.deviceUid : undefined;
    } catch {
      /* bukan JSON: pakai teks apa adanya */
    }
  } else if (text.includes(':')) {
    const [uid, ...rest] = text.split(':');
    deviceUid = uid.trim() || undefined;
    token = rest.join(':').trim();
  }
  if (!token) return { ok: false, error: 'Token alat wajib diisi.' };
  const { res, data } = await postJson(
    `/api/petaks/${encodeURIComponent(petakId)}/bind`,
    deviceUid ? { token, deviceUid } : { token }
  );
  if (!res) return { ok: false, error: 'Tidak bisa menghubungi server.' };
  if (!res.ok) return { ok: false, error: readError(data) ?? `Server menolak (${res.status})` };
  return { ok: true };
}

/**
 * Daftarkan lahan (petak) baru milik user yang login (POST /api/petaks).
 * Alat IoT (device_uid + token) hanya bisa diterbitkan admin lewat /api/admin/devices.
 */
export async function createPetak(input: {
  name: string;
  variety?: string | null;
}): Promise<{
  ok: boolean;
  error?: string;
  petak?: { id: string; name: string; device_uid: string | null };
}> {
  const { res, data } = await postJson('/api/petaks', input);
  if (!res) return { ok: false, error: 'Tidak bisa menghubungi server.' };
  if (!res.ok) return { ok: false, error: readError(data) ?? `Server menolak (${res.status})` };
  const body = data as { petak?: { id: string; name: string; device_uid: string | null } } | null;
  return { ok: true, petak: body?.petak };
}

/** Satu baris events penyiraman dari server (GET /api/watering-events). */
export interface ApiWateringEvent {
  id: string;
  petak_id: string;
  petak_name: string;
  trigger: 'manual' | 'schedule' | 'auto';
  status: 'running' | 'done' | 'stopped';
  duration_min: number | null;
  water_liters: number | null;
  started_at: string;
  finished_at: string | null;
}

/**
 * Riwayat penyiraman milik user yang login.
 * @returns [] kalau sukses tapi kosong, null kalau gagal/belum login.
 */
export async function fetchWateringEvents(limit = 100): Promise<ApiWateringEvent[] | null> {
  try {
    const res = await fetch(`/api/watering-events?limit=${Math.min(500, Math.max(1, limit))}`, {
      credentials: 'include',
      signal: AbortSignal.timeout(8000),
    });
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('application/json')) return null;
    if (!res.ok) return null;
    const data = await res.json();
    const rows: ApiWateringEvent[] = Array.isArray(data?.events) ? data.events : [];
    return rows.filter((r) => r && typeof r.id === 'string');
  } catch {
    return null;
  }
}

/** Catat satu events penyiraman. Best-effort: gagal tidak mengganggu UI. */
export async function createWateringEvent(input: {
  petakId: string;
  trigger: 'manual' | 'schedule' | 'auto';
  status: 'running' | 'done' | 'stopped';
  durationMinutes?: number;
  waterLiters?: number;
}): Promise<boolean> {
  const { res } = await postJson('/api/watering-events', input);
  return Boolean(res && res.ok);
}

/**
 * Ubah setelan petak (ambang kering / siram otomatis).
 * Best-effort: false kalau belum login atau server menolak.
 */
export async function patchPetak(
  petakId: string,
  patch: { name?: string; dryThreshold?: number; autoWater?: boolean }
): Promise<boolean> {
  try {
    const res = await fetch(`/api/petaks/${encodeURIComponent(petakId)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Ambil kelembapan terakhir (1 jam) untuk banyak petak secara paralel.
 * Dibatasi maks 10 petak sekaligus.
 * @returns Record<petakId, moisture> — petak tanpa data tidak masuk objek.
 * Gagal total → {}.
 */
export async function fetchPetakMoisture(
  petakIds: string[]
): Promise<Record<string, number>> {
  const limitedIds = petakIds.slice(0, 10);
  try {
    const results = await Promise.all(
      limitedIds.map(async (id) => {
        const readings = await fetchReadings(id, 1);
        if (!readings || readings.length === 0) return null;
        // ambil moisture terakhir (fetchReadings sudah urut naik by t)
        const last = readings[readings.length - 1];
        return { id, moisture: last.moisture };
      })
    );
    const map: Record<string, number> = {};
    for (const r of results) {
      if (r) map[r.id] = r.moisture;
    }
    return map;
  } catch {
    return {};
  }
}
/** Satu baris log perangkat (GET /api/petaks/:id/device-logs). */
export type DeviceLog = {
  id: number;
  source: 'device' | 'server';
  level: 'info' | 'warn' | 'error';
  event: string;
  message: string | null;
  created_at: string;
};

export type DeviceLogs = {
  logs: DeviceLog[];
  pump_state: 'on' | 'off' | null;
  last_seen_at: string | null;
};

/** Log perangkat terbaru dulu. `null` = gagal jaringan / bukan petak server. */
export async function fetchDeviceLogs(petakId: string, limit = 50): Promise<DeviceLogs | null> {
  if (!isServerPetakId(petakId)) return null;
  try {
    const res = await fetch(
      `/api/petaks/${encodeURIComponent(petakId)}/device-logs?limit=${Math.min(500, Math.max(1, limit))}`,
      { credentials: 'include', signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    const data = (await res.json()) as Partial<DeviceLogs>;
    return {
      logs: Array.isArray(data.logs) ? data.logs : [],
      pump_state: data.pump_state === 'on' || data.pump_state === 'off' ? data.pump_state : null,
      last_seen_at: typeof data.last_seen_at === 'string' ? data.last_seen_at : null,
    };
  } catch {
    return null;
  }
}

// --- Berbagi petak ke akun lain ---
export interface PetakMember {
  user_id: string;
  email: string;
  name: string | null;
}
export interface PetakMembers {
  role: 'owner' | 'member';
  me?: string;
  owner?: { email: string; name: string | null };
  members: PetakMember[];
}

const membersUrl = (petakId: string, userId?: string) =>
  `/api/petaks/${encodeURIComponent(petakId)}/members${userId ? `/${encodeURIComponent(userId)}` : ''}`;

/** Daftar akun yang boleh memakai petak. null = gagal. */
export async function fetchPetakMembers(petakId: string): Promise<PetakMembers | null> {
  try {
    const res = await fetch(membersUrl(petakId), { credentials: 'include', signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = (await res.json()) as PetakMembers;
    return Array.isArray(data?.members) ? data : null;
  } catch {
    return null;
  }
}

/** Beri akses ke akun lain lewat email (akun harus sudah pernah login). */
export async function addPetakMember(petakId: string, email: string): Promise<{ ok: boolean; error?: string }> {
  const { res, data, why } = await postJson(membersUrl(petakId), { email });
  if (!res) return { ok: false, error: `Tidak terhubung ke server (${why}).` };
  if (!res.ok) return { ok: false, error: readError(data) ?? `Server menolak (${res.status})` };
  return { ok: true };
}

/** Cabut akses anggota (pemilik), atau keluar dari petak bersama (anggota, userId = diri sendiri). */
export async function removePetakMember(petakId: string, userId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(membersUrl(petakId, userId), {
      method: 'DELETE',
      credentials: 'include',
      signal: AbortSignal.timeout(8000),
    });
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: readError(data) ?? `Server menolak (${res.status})` };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Tidak terhubung ke server.' };
  }
}
