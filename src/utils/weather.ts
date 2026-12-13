// Cuaca live dari Open-Meteo — data terbuka (CC-BY), API open source, tanpa API key.
// ponytail: koordinat default = Bandung. Set VITE_FARM_LAT / VITE_FARM_LON di .env
// (atau ganti konstanta di bawah) untuk lokasi kebun sesungguhnya.
export interface FarmLocation {
  lat: number;
  lon: number;
  name?: string;
}

export const DEFAULT_LOCATION: FarmLocation = {
  lat: Number(import.meta.env.VITE_FARM_LAT ?? -6.9147),
  lon: Number(import.meta.env.VITE_FARM_LON ?? 107.6098),
};

const LOCATION_KEY = 'kebun:lokasi';

/** Lokasi kebun tersimpan (localStorage); jatuh ke default bila kosong/rusak. */
export function loadLocation(): FarmLocation {
  try {
    const raw = localStorage.getItem(LOCATION_KEY);
    if (!raw) return DEFAULT_LOCATION;
    const parsed = JSON.parse(raw) as Partial<FarmLocation>;
    const lat = Number(parsed.lat);
    const lon = Number(parsed.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return DEFAULT_LOCATION;
    const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : undefined;
    return { lat, lon, name };
  } catch {
    return DEFAULT_LOCATION;
  }
}

/** Validasi lalu simpan lokasi kebun. Melempar Error kalau koordinat tidak masuk akal. */
export function saveLocation(loc: FarmLocation): FarmLocation {
  if (!Number.isFinite(loc.lat) || !Number.isFinite(loc.lon)) throw new Error('Koordinat lokasi tidak valid');
  if (loc.lat < -90 || loc.lat > 90) throw new Error('Lintang harus antara -90 dan 90');
  if (loc.lon < -180 || loc.lon > 180) throw new Error('Bujur harus antara -180 dan 180');
  localStorage.setItem(LOCATION_KEY, JSON.stringify({ lat: loc.lat, lon: loc.lon, name: loc.name ?? '' }));
  return loc;
}

/** Nama tempat dari koordinat (BigDataCloud, tanpa API key). Gagal -> string kosong. */
export async function reverseGeocode(lat: number, lon: number): Promise<string> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=id`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return '';
    const d = (await res.json()) as { city?: string; locality?: string; principalSubdivision?: string };
    const place = (d.city || d.locality || '').trim();
    const region = (d.principalSubdivision || '').trim();
    return [place, region && region !== place ? region : ''].filter(Boolean).join(', ');
  } catch {
    return '';
  }
}

export type WeatherIcon = 'sun' | 'cloud-sun' | 'cloud-rain';

export interface HourlyForecast {
  time: string;
  temp: number;
  condition: string;
  icon: WeatherIcon;
  rainChance: number;
  humidity: number;
}

export interface WeatherNow {
  hourly: HourlyForecast[];
  windKmh: number;
  windDir: string;
  et0: number;
  timezone: string;
}

const WMO: Record<number, { condition: string; icon: WeatherIcon }> = {
  0: { condition: 'Cerah', icon: 'sun' },
  1: { condition: 'Cerah Berawan', icon: 'cloud-sun' },
  2: { condition: 'Berawan', icon: 'cloud-sun' },
  3: { condition: 'Mendung', icon: 'cloud-sun' },
  45: { condition: 'Berkabut', icon: 'cloud-sun' },
  48: { condition: 'Kabut Beku', icon: 'cloud-sun' },
  51: { condition: 'Gerimis Ringan', icon: 'cloud-rain' },
  53: { condition: 'Gerimis', icon: 'cloud-rain' },
  55: { condition: 'Gerimis Lebat', icon: 'cloud-rain' },
  56: { condition: 'Gerimis Beku', icon: 'cloud-rain' },
  57: { condition: 'Gerimis Beku Lebat', icon: 'cloud-rain' },
  61: { condition: 'Hujan Ringan', icon: 'cloud-rain' },
  63: { condition: 'Hujan', icon: 'cloud-rain' },
  65: { condition: 'Hujan Lebat', icon: 'cloud-rain' },
  66: { condition: 'Hujan Beku', icon: 'cloud-rain' },
  67: { condition: 'Hujan Beku Lebat', icon: 'cloud-rain' },
  71: { condition: 'Salju Ringan', icon: 'cloud-rain' },
  73: { condition: 'Salju', icon: 'cloud-rain' },
  75: { condition: 'Salju Lebat', icon: 'cloud-rain' },
  77: { condition: 'Butir Salju', icon: 'cloud-rain' },
  80: { condition: 'Hujan Lokal', icon: 'cloud-rain' },
  81: { condition: 'Hujan Lokal Sedang', icon: 'cloud-rain' },
  82: { condition: 'Hujan Lokal Lebat', icon: 'cloud-rain' },
  85: { condition: 'Hujan Salju', icon: 'cloud-rain' },
  86: { condition: 'Hujan Salju Lebat', icon: 'cloud-rain' },
  95: { condition: 'Badai Petir', icon: 'cloud-rain' },
  96: { condition: 'Badai Petir + Es', icon: 'cloud-rain' },
  99: { condition: 'Badai Petir Hebat', icon: 'cloud-rain' },
};

const COMPASS = ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'];

const compassLabel = (deg: number) => COMPASS[Math.round(deg / 45) % 8];

const describe = (code: number) => WMO[code] ?? { condition: 'Cerah', icon: 'sun' as WeatherIcon };

interface OpenMeteoResponse {
  timezone?: string;
  current?: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    weather_code: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
  };
  hourly?: {
    time: string[];
    temperature_2m: number[];
    relative_humidity_2m: number[];
    weather_code: number[];
    precipitation_probability: (number | null)[];
    et0_fao_evapotranspiration: (number | null)[];
  };
}

/** Ambil prakiraan per jam (7 jam ke depan) + kondisi sekarang dari Open-Meteo. */
export async function fetchWeather(loc: FarmLocation = loadLocation()): Promise<WeatherNow> {
  const params = new URLSearchParams({
    latitude: String(loc.lat),
    longitude: String(loc.lon),
    current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m',
    hourly: 'temperature_2m,relative_humidity_2m,weather_code,precipitation_probability,et0_fao_evapotranspiration',
    timezone: 'auto',
    forecast_days: '2',
  });

  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Open-Meteo menolak permintaan (HTTP ${res.status})`);

  const data = (await res.json()) as OpenMeteoResponse;
  const current = data.current;
  const hourly = data.hourly;
  if (!current || !hourly || !hourly.time?.length) throw new Error('Respons Open-Meteo tidak lengkap');

  // Jam berjalan = jam dari waktu lokal current
  const currentHour = current.time.slice(0, 13);
  const startIdx = Math.max(0, hourly.time.findIndex((t) => t.slice(0, 13) === currentHour));

  const rows: HourlyForecast[] = [];
  for (let i = startIdx; i < hourly.time.length && rows.length < 8; i += 1) {
    const code = hourly.weather_code[i];
    const { condition, icon } = describe(code);
    rows.push({
      time: rows.length === 0 ? 'Sekarang' : `${hourly.time[i].slice(11, 13)}:00`,
      temp: Math.round(hourly.temperature_2m[i]),
      condition,
      icon,
      rainChance: Math.round(hourly.precipitation_probability[i] ?? 0),
      humidity: Math.round(hourly.relative_humidity_2m[i]),
    });
  }

  // Baris pertama pakai angka "current" supaya cocok dengan header
  if (rows.length) {
    const now = describe(current.weather_code);
    rows[0] = {
      ...rows[0],
      temp: Math.round(current.temperature_2m),
      condition: now.condition,
      icon: now.icon,
      humidity: Math.round(current.relative_humidity_2m),
    };
  }

  return {
    hourly: rows,
    windKmh: current.wind_speed_10m,
    windDir: compassLabel(current.wind_direction_10m),
    // ET0 harian = jumlah penguapan semua jam di tanggal yang sama (mm/hari)
    et0: hourly.time.reduce(
      (sum, t, i) =>
        t.slice(0, 10) === current.time.slice(0, 10) ? sum + (hourly.et0_fao_evapotranspiration[i] ?? 0) : sum,
      0,
    ),
    timezone: data.timezone ?? 'auto',
  };
}
