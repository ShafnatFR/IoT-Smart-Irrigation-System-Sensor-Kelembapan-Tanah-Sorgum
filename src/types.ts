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
  apiToken?: string;
}

export type WateringPattern =
  | 'Mode Kabut (Mist / Embun)'
  | 'Mode Fokus / Lurus / Jet (Stream)'
  | 'Mode Menyebar / Melebar (Wide / Spread)'
  | 'Mode Rotasi 360 Derajat'
  | 'Tetes Pelan'
  | 'Embun Halus'
  | 'Semprot Biasa'
  | 'Atur Sendiri';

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
  pattern: WateringPattern;
  waterVolumeLiters: number;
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
}

export type TabType = 'beranda' | 'siram' | 'riwayat' | 'pengaturan';
