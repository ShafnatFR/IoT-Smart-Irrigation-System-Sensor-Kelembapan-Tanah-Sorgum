export interface PetakData {
  id: string;
  name: string;
  variety: string;
  rows: string;
  moisture: number;
  lastWatered: string;
  autoWatering: boolean;
  battery: number;
  signalStrength: 'Kuat' | 'Baik' | 'Cukup';
  sensorId: string;
  hardwareModel: string;
  temperature: number;
  apiEndpoint?: string;
  dryThreshold?: number; // nilai dari server (petaks.dry_threshold)
  // Hanya petak server: status alat menurut server (online = kontak < 12 dtk).
  online?: boolean;
  lastSeenAt?: string | null;
  pumpState?: 'on' | 'off' | null;
  watering?: boolean;
  // Berbagi: 'member' = petak milik akun lain yang dibagikan ke user ini.
  role?: 'owner' | 'member';
  ownerEmail?: string | null;
  apiToken?: string;
}

export interface WaterLogEntry {
  id: string;
  petakId: string;
  petakName: string;
  variety: string;
  dateGroup: string; // e.g., "Hari Ini — 28 Okt 2024", "Kemarin — 27 Okt 2024", "26 Okt 2024"
  timeStr: string; // e.g., "Pukul 06.00 Pagi", "Pukul 17.20 Sore"
  shortDate: string; // e.g., "28 Okt, 06.00 Pagi"
  durationMinutes: number;
  mode: 'Otomatis' | 'Siram Sendiri';
  waterVolumeLiters: number;
  at?: string; // ISO waktu mulai dari /api/watering-events (dipakai filter tanggal)
}

export interface DayMoisturePoint {
  dayLabel: string; // "Sen 22", "Sel 23", etc.
  dateFull: string;
  moisture: number;
  wasWatered: boolean;
}

export interface SettingsState {
  apiUrl: string;
  apiKey: string;
  dryThreshold: number; // default 30%
  enableWhatsApp: boolean;
  whatsappNumber: string;
  autoCutoffEmptyTank: boolean;
  tankWaterLevel: number; // e.g., 85%
  isDeviceConnected: boolean;
  lastPingMs: number;
  pumpApiEndpoint?: string;
  pumpApiToken?: string;
  // Tampilan halaman riwayat: grafik (lama) atau tabel
  riwayatTampilan: 'grafik' | 'tabel';
}

export type TabType = 'beranda' | 'siram' | 'riwayat' | 'pengaturan' | 'admin';
