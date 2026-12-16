import { PetakData } from '../types';
import { isServerPetakId } from './dataApi';

type ApiPetak = {
  id: string;
  name: string;
  variety: string | null;
  device_uid: string | null;
  dry_threshold: number | null;
  auto_water: boolean | null;
  last_moisture: number | null;
  last_seen_at: string | null;
  latest_moisture: number | null;
  battery: number | null;
  online?: boolean;
  pump_state?: 'on' | 'off' | null;
  watering?: boolean;
  role?: 'owner' | 'member';
  owner_email?: string | null;
};

/** "12 dtk lalu" / "5 menit lalu" — untuk status alat yang berubah tiap detik. */
export const agoText = (iso: string | null | undefined): string => {
  if (!iso) return 'belum pernah terhubung';
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (Number.isNaN(s)) return 'belum pernah terhubung';
  if (s < 60) return `${s} dtk lalu`;
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
};

const lastSeenText = (iso: string | null): string => {
  if (!iso) return 'Belum pernah terhubung';
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (Number.isNaN(diffMin)) return 'Belum pernah terhubung';
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const hours = Math.floor(diffMin / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return `${Math.floor(hours / 24)} hari lalu`;
};

const mapApiPetak = (p: ApiPetak, index: number): PetakData => ({
  id: p.id,
  name: p.name,
  variety: p.variety?.trim() || '',
  rows: `Baris ${index * 12 + 1}–${index * 12 + 12}`,
  moisture: Number(p.latest_moisture ?? p.last_moisture ?? 0),
  lastWatered: lastSeenText(p.last_seen_at),
  autoWatering: Boolean(p.auto_water),
  battery: p.battery === null || p.battery === undefined ? -1 : Number(p.battery),
  signalStrength: p.last_seen_at ? 'Kuat' : 'Cukup',
  sensorId: p.device_uid ?? '-',
  hardwareModel: 'Perangkat IoT Kebun',
  dryThreshold: p.dry_threshold === null || p.dry_threshold === undefined ? undefined : Number(p.dry_threshold),
  temperature: 0,
  apiEndpoint: p.device_uid ? `POST /api/readings (x-device-uid: ${p.device_uid})` : undefined,
  online: Boolean(p.online),
  lastSeenAt: p.last_seen_at,
  pumpState: p.pump_state === 'on' || p.pump_state === 'off' ? p.pump_state : null,
  watering: Boolean(p.watering),
  role: p.role === 'member' ? 'member' : 'owner',
  ownerEmail: p.owner_email ?? null,
});

/** Petak sudah punya device_uid (alat terpasang) — belum tentu sudah mengirim data. */
export const hasAlatIoT = (p: PetakData): boolean =>
  !isServerPetakId(p.id) || (p.sensorId !== '-' && p.sensorId !== '');

/** Petak punya alat IoT yang sudah pernah mengirim data; lahan tanpa IoT tampil abu-abu. */
export const isPetakTerhubung = (p: PetakData): boolean =>
  hasAlatIoT(p) && p.lastWatered !== 'Belum pernah terhubung';

/**
 * Alat IoT milik user yang sedang login. `null` = tidak ada backend/ belum login,
 * jadi pemanggil tetap memakai data contoh.
 */
export const fetchPetaks = async (): Promise<PetakData[] | null> => {
  try {
    const res = await fetch('/api/petaks', { credentials: 'include' });
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('application/json')) return null;
    if (!res.ok) return null;
    const data = await res.json();
    const rows: ApiPetak[] = Array.isArray(data?.petaks) ? data.petaks : [];
    return rows.map(mapApiPetak);
  } catch {
    return null;
  }
};
