export interface Petak {
  id: string;
  name: string;
  variety: string;
  rows: string;
  moisture: number; // percentage 0-100
  lastWatered: string;
  autoWatering: boolean;
  battery: number;
  signal: 'Kuat' | 'Baik' | 'Lemah';
  status: 'optimal' | 'kering' | 'basah';
}

export interface WaterLog {
  id: string;
  petakId: string;
  petakName: string;
  variety: string;
  dateStr: string; // e.g. "28 Okt 2024"
  timeStr: string; // e.g. "06.00 Pagi"
  timestamp: number;
  durationMinutes: number;
  mode: 'Otomatis' | 'Siram Sendiri';
  pattern: 'Tetes Pelan' | 'Embun Halus' | 'Semprot Biasa' | 'Atur Sendiri';
}

export interface MoistureHistoryPoint {
  day: string; // e.g. "Sen 22"
  fullDate: string;
  moisture: number;
  wasWatered: boolean;
}

export function evaluateMoistureStatus(moisture: number, threshold = 30): {
  status: 'kering' | 'optimal' | 'basah';
  badgeText: string;
  conditionDesc: string;
  isAlert: boolean;
} {
  if (moisture < threshold) {
    return {
      status: 'kering',
      badgeText: 'Tanah Haus / Kering',
      conditionDesc: 'Kurang air (Tanah mulai kering)',
      isAlert: true,
    };
  } else if (moisture <= 42) {
    return {
      status: 'optimal',
      badgeText: 'Tanah Basah Segar',
      conditionDesc: 'Kondisi: Aman & Cukup Air',
      isAlert: false,
    };
  } else {
    return {
      status: 'basah',
      badgeText: 'Tanah Masih Segar',
      conditionDesc: 'Kondisi: Segar, belum perlu disiram',
      isAlert: false,
    };
  }
}

export function calculateEstimatedWater(durationMinutes: number, pattern: string): number {
  let rateLitersPerMinute = 2.0; // default for Tetes Pelan
  if (pattern.includes('Embun')) rateLitersPerMinute = 1.2;
  if (pattern.includes('Semprot')) rateLitersPerMinute = 3.5;
  if (pattern.includes('Atur')) rateLitersPerMinute = 2.5;

  return Math.round(durationMinutes * rateLitersPerMinute * 10) / 10;
}

export function filterLogs(
  logs: WaterLog[],
  petakFilter: string,
  timeFilter: 'Bulan Ini' | 'Bulan Lalu' | 'Pilih Tanggal',
  modeFilter: 'Semua' | 'Otomatis' | 'Siram Sendiri'
): WaterLog[] {
  return logs.filter((log) => {
    // Petak filter
    if (petakFilter !== 'Semua Petak' && petakFilter !== 'all') {
      if (log.petakId !== petakFilter && !log.petakName.toLowerCase().includes(petakFilter.toLowerCase())) {
        return false;
      }
    }

    // Mode filter
    if (modeFilter !== 'Semua') {
      if (log.mode !== modeFilter) return false;
    }

    // Time filter mock checks
    if (timeFilter === 'Bulan Lalu') {
      return log.dateStr.includes('Sep') || log.dateStr.includes('Agt');
    }

    return true;
  });
}

export function formatWhatsAppMessage(petakName: string, variety: string, currentMoisture: number, threshold: number): string {
  return `⚠️ [PERINGATAN KEBUN SORGUM]\n${petakName} (${variety}) terdeteksi KERING (${currentMoisture}%).\nBatas minimum kelembapan: ${threshold}%.\nSilakan lakukan penyiraman segera melalui aplikasi Smart Farm atau periksa suplai pompa air.`;
}
