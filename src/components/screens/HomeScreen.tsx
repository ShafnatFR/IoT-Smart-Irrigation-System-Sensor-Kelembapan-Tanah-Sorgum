import React, { useEffect, useState } from 'react';
import {
  Sun,
  CloudSun,
  CloudRain,
  Check,
  AlertCircle,
  Droplets,
  Wind,
  Gauge,
  ChevronRight,
} from 'lucide-react';
import {
  fetchWeather,
  loadLocation,
  type FarmLocation,
  type HourlyForecast,
  type WeatherNow,
  type WeatherIcon,
} from '../../utils/weather';
import { LocationBar } from '../LocationBar';
import { PlusCircle } from 'lucide-react';
import { AddDeviceForm } from '../AddDeviceForm';
import { PetakData, WaterLogEntry } from '../../types';
import { fetchPetakMoisture, isServerPetakId } from '../../utils/dataApi';
import { isPetakTerhubung, hasAlatIoT } from '../../utils/petaks';

interface HomeScreenProps {
  petaks: PetakData[];
  /** Semua riwayat siram (untuk badge Sudah/Belum Disiram per petak). */
  logs: WaterLogEntry[];
  recentLogs: WaterLogEntry[];
  onQuickWater: (petak: PetakData) => void;
  onSelectPetakToWater: (petakId: string) => void;
  onOpenDeviceModal: (petak?: PetakData, isPump?: boolean) => void;
  onViewAllLogs: () => void;
  onDeviceAdded: () => void;
}

const FALLBACK_HOURLY: HourlyForecast[] = [
  { time: 'Sekarang', temp: 31, condition: 'Cerah', icon: 'sun', rainChance: 10, humidity: 55 },
  { time: '13:00', temp: 33, condition: 'Panas Terik', icon: 'sun', rainChance: 5, humidity: 48 },
  { time: '14:00', temp: 33, condition: 'Panas', icon: 'sun', rainChance: 10, humidity: 50 },
  { time: '15:00', temp: 32, condition: 'Cerah Berawan', icon: 'cloud-sun', rainChance: 15, humidity: 54 },
  { time: '16:00', temp: 30, condition: 'Berawan', icon: 'cloud-sun', rainChance: 25, humidity: 60 },
  { time: '17:00', temp: 28, condition: 'Cerah Sore', icon: 'cloud-sun', rainChance: 20, humidity: 65 },
  { time: '18:00', temp: 26, condition: 'Sejuk', icon: 'cloud-sun', rainChance: 15, humidity: 72 },
  { time: '19:00', temp: 25, condition: 'Malam Cerah', icon: 'sun', rainChance: 10, humidity: 75 },
];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  petaks,
  logs,
  recentLogs,
  onQuickWater,
  onSelectPetakToWater,
  onViewAllLogs,
  onDeviceAdded,
}) => {
  const [selectedHour, setSelectedHour] = useState<number>(0);
  const [addLahanOpen, setAddLahanOpen] = useState(false);

  const [weather, setWeather] = useState<WeatherNow | null>(null);
  const [location, setLocation] = useState<FarmLocation>(() => loadLocation());

  // State untuk kelembapan real dari API (override data contoh)
  const [realMoisture, setRealMoisture] = useState<Record<string, number>>({});
  const [moistureLoaded, setMoistureLoaded] = useState(false);

  // Cuaca live Open-Meteo; kalau offline/gagal tetap pakai FALLBACK_HOURLY
  useEffect(() => {
    let alive = true;
    const load = () => {
      fetchWeather(location)
        .then((data) => {
          if (alive) setWeather(data);
        })
        .catch(() => {
          /* diamkan: data contoh tetap ditampilkan */
        });
    };
    load();
    const id = setInterval(load, 15 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [location]);

  // Ambil kelembapan terakhir nyata saat DAFTAR petak server berubah (bukan tiap render:
  // dulu bergantung pada array petaks -> tiap render baru memicu request /readings lagi).
  const serverIdsKey = petaks.filter((p) => isServerPetakId(p.id)).map((p) => p.id).join(',');
  useEffect(() => {
    if (!serverIdsKey) return;
    let alive = true;
    fetchPetakMoisture(serverIdsKey.split(',')).then((map) => {
      if (alive) {
        setRealMoisture(map);
        setMoistureLoaded(true);
      }
    });
    return () => {
      alive = false;
    };
  }, [serverIdsKey]);

  const hourly = weather?.hourly?.length ? weather.hourly : FALLBACK_HOURLY;
  const activeHourly = hourly[Math.min(selectedHour, hourly.length - 1)];

  const renderWeatherIcon = (icon: WeatherIcon, sizeClass = 'w-5 h-5') => {
    switch (icon) {
      case 'cloud-sun':
        return <CloudSun className={`${sizeClass} text-amber-500`} />;
      case 'cloud-rain':
        return <CloudRain className={`${sizeClass} text-blue-500`} />;
      default:
        return <Sun className={`${sizeClass} text-amber-500 animate-[spin_20s_linear_infinite]`} />;
    }
  };

  // Helper: ambil moisture (real jika ada, fallback ke prop petak)
  const getMoisture = (petakId: string, fallback: number) => {
    if (moistureLoaded && realMoisture[petakId] !== undefined) {
      return realMoisture[petakId];
    }
    return fallback;
  };

  // Helper: cek apakah pakai data nyata untuk badge "Data nyata"
  const isUsingRealData = (petakId: string) => moistureLoaded && realMoisture[petakId] !== undefined;

  return (
    <div className="space-y-4 md:space-y-6 pb-20 md:pb-6 pt-1 md:pt-2">
      {/* Detailed Weather Card with Hourly Forecast */}
      <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl p-4 md:p-6 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-3.5 md:space-y-5">
        {/* Weather Main Header */}
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/40 flex items-center justify-center shrink-0 border border-amber-200/50 dark:border-amber-900/30">
            {renderWeatherIcon(activeHourly.icon, 'w-6 h-6')}
          </div>
          <div className="flex items-baseline gap-2">
            <h2 className="text-[14.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] leading-tight">
              {activeHourly.condition}
            </h2>
            <span className="font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] text-base">
              {activeHourly.temp}°C
            </span>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                weather
                  ? 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]'
                  : 'bg-[#f1f3f1] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399]'
              }`}
            >
              {weather ? 'Live' : 'Perkiraan'}
            </span>
          </div>
        </div>

        <LocationBar variant="compact" current={location} onSaved={setLocation} />

        {/* Agritech Field Telemetry Metrics row — tablet/desktop saja */}
        <div className="hidden md:grid grid-cols-3 gap-2 py-2 px-3 rounded-xl bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] text-xs">
          <div className="flex flex-col">
            <span className="text-[10.5px] text-[#5a6167] dark:text-[#9aa399] flex items-center gap-1">
              <Droplets className="w-3 h-3 text-blue-500" /> Lengas Udara
            </span>
            <span className="font-bold text-[#1a1c1e] dark:text-[#eff1ef] mt-0.5">
              {activeHourly.humidity}% RH
            </span>
          </div>

          <div className="flex flex-col border-x border-[#e0e0e0] dark:border-[#2c332e] px-2">
            <span className="text-[10.5px] text-[#5a6167] dark:text-[#9aa399] flex items-center gap-1">
              <Wind className="w-3 h-3 text-teal-600" /> Angin
            </span>
            <span className="font-bold text-[#1a1c1e] dark:text-[#eff1ef] mt-0.5">
              {weather ? `${Math.round(weather.windKmh)} km/j (${weather.windDir})` : '9 km/j (Timur)'}
            </span>
          </div>

          <div className="flex flex-col pl-1">
            <span className="text-[10.5px] text-[#5a6167] dark:text-[#9aa399] flex items-center gap-1">
              <Gauge className="w-3 h-3 text-amber-600" /> Penguapan
            </span>
            <span className="font-bold text-[#1a1c1e] dark:text-[#eff1ef] mt-0.5">
              {weather ? `${weather.et0.toFixed(1)} mm/hari` : '4.1 mm/hari'}
            </span>
          </div>
        </div>

        {/* Hourly Forecast Strip */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
              Prediksi Cuaca Per Jam
            </span>
            <span className="text-[10.5px] text-[#5a6167] dark:text-[#9aa399] md:hidden">
              Geser untuk melihat →
            </span>
          </div>

          <div className="flex md:grid md:grid-cols-[repeat(auto-fit,minmax(60px,1fr))] gap-2 overflow-x-auto md:overflow-visible pb-1 scrollbar-none -mx-1 px-1">
            {hourly.map((item, idx) => {
              const isSelected = selectedHour === idx;
              return (
                <button
                  key={item.time}
                  onClick={() => setSelectedHour(idx)}
                  className={`flex flex-col items-center justify-between p-2 min-w-[62px] rounded-xl border text-center transition-all ${
                    isSelected
                      ? 'bg-[#e8f5e9] dark:bg-[#1b3d22] border-[#1b5e20] dark:border-[#81c784] shadow-xs'
                      : 'bg-[#f8faf8] dark:bg-[#252a27] border-[#e0e0e0] dark:border-[#2c332e] hover:border-[#a5d6a7]'
                  }`}
                >
                  <span className={`text-[10.5px] font-semibold ${
                    isSelected ? 'text-[#1b5e20] dark:text-[#81c784]' : 'text-[#5a6167] dark:text-[#9aa399]'
                  }`}>
                    {item.time}
                  </span>

                  <div className="my-1.5">
                    {renderWeatherIcon(item.icon, 'w-5 h-5')}
                  </div>

                  <span className="text-[12.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                    {item.temp}°
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section Header: Status Zona */}
      <div className="flex items-center justify-between px-1 md:pt-2">
        <div>
          <h2 className="text-[17px] md:text-xl font-bold text-[#1a1c1e] dark:text-[#eff1ef] tracking-normal">
            Status Zona
          </h2>
          <p className="hidden md:block text-[12.5px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
            Pantau kelembapan tiap petak secara live
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#c7ecc5] dark:bg-[#1b4322] text-[#022109] dark:text-[#91d78a] text-[11px] font-semibold">
            <span className="w-2 h-2 rounded-full bg-[#1b5e20] dark:bg-[#81c784] animate-pulse" />
            <span>{petaks.length} Petak Terpantau</span>
          </div>
          <button
            type="button"
            onClick={() => setAddLahanOpen((v) => !v)}
            aria-expanded={addLahanOpen}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1b5e20] hover:bg-[#102f15] text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{addLahanOpen ? 'Tutup' : 'Tambah Lahan'}</span>
          </button>
        </div>
      </div>

      {addLahanOpen && (
        <div className="max-w-md mx-auto">
          <AddDeviceForm onDeviceAdded={onDeviceAdded} />
        </div>
      )}

      {/* Zone Cards */}
      <div className="space-y-3.5 md:space-y-0 md:grid md:grid-cols-[repeat(auto-fit,minmax(270px,1fr))] md:gap-4 md:items-stretch items-stretch">
        {petaks.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#c8d6c8] dark:border-[#33503a] bg-white dark:bg-[#1a231c] px-5 py-8 text-center md:col-span-full">
            <p className="text-[13.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Belum ada lahan terdaftar</p>
            <p className="text-[12px] text-[#5a6167] dark:text-[#9aa399] mt-1 leading-snug">
              Tekan Tambah Lahan di atas (cukup nama) atau daftarkan alat IoT di menu Pengaturan supaya petak dan kelembapan tanahnya muncul di sini.
            </p>
          </div>
        )}
        {petaks.map((petak) => {
          const moisture = getMoisture(petak.id, petak.moisture);
          const terhubung = isPetakTerhubung(petak);
          const adaAlat = hasAlatIoT(petak);
          const isDry = terhubung && moisture < (petak.dryThreshold ?? 30);
          const usingReal = isUsingRealData(petak.id);
          const lastLog = logs.find((l) => l.petakId === petak.id);
          // Ada riwayat siram dalam 24 jam terakhir => Sudah Disiram (indikator urgensi).
          const sudahDisiram = lastLog
            ? !lastLog.at || Date.now() - new Date(lastLog.at).getTime() < 86400000
            : false;
          const siramBadge = (
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                sudahDisiram
                  ? 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]'
                  : 'bg-[#fff3e0] dark:bg-[#3a2c15] text-[#a15c00] dark:text-[#ffb74d]'
              }`}
            >
              {sudahDisiram ? 'Sudah Disiram' : 'Belum Disiram'}
            </span>
          );

          // Lahan belum terhubung ke IoT: kartu abu-abu, kelembapan belum terbaca.
          if (!terhubung) {
            return (
              <div
                key={petak.id}
                className="lift h-full flex flex-col bg-[#f2f4f2] dark:bg-[#202422] rounded-2xl p-4 md:p-5 border border-dashed border-[#c8d0cc] dark:border-[#3a423d] shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-bold text-[#6b7378] dark:text-[#9aa399] leading-snug">
                      {petak.name}
                    </h3>
                    <p className="text-[12px] font-medium text-[#8a939b] dark:text-[#7f8a84]">
                      {adaAlat ? 'Alat terpasang, menunggu data' : 'Belum terhubung ke IoT'}
                    </p>
                  </div>
                  <div className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e4e8e6] dark:bg-[#2c332e] text-[#6b7378] dark:text-[#9aa399] text-[11px] font-semibold">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{adaAlat ? 'Menunggu Data' : 'Tanpa Alat IoT'}</span>
                  </div>
                </div>
                <div className="flex items-baseline gap-2 pt-1">
                  <span className="text-[34px] font-extrabold text-[#9aa399] dark:text-[#858e89] tracking-tight leading-none">
                    {'\u2014'}
                  </span>
                  {siramBadge}
                </div>
                <p className="text-[11.5px] text-[#8a939b] dark:text-[#7f8a84] leading-snug">
                  {adaAlat ? 'Alat IoT sudah terpasang. Kelembapan muncul setelah alat mengirim data pertama.' : 'Kelembapan belum bisa dibaca. Buka menu Pengaturan, klik lahan ini, lalu pasang token atau scan QR alat IoT.'}
                </p>
              </div>
            );
          }

          if (isDry) {
            // Critical dry card with red border and red button
            return (
              <div
                key={petak.id}
                className="lift h-full flex flex-col bg-white dark:bg-[#1e2220] rounded-2xl p-4 md:p-5 border-2 border-[#b71c1c] dark:border-[#ef4444] shadow-xs space-y-3 transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] leading-snug">
                      {petak.name}{petak.variety ? ' (' + petak.variety + ')' : ''}
                    </h3>
                    <p className="text-[12px] font-medium text-[#b71c1c] dark:text-[#f87171]">
                      Perlu Disiram
                    </p>
                  </div>

                  {/* Red badge */}
                  <div className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#b71c1c] text-white text-[11px] font-bold shadow-xs">
                    <AlertCircle className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Tanah Haus / Kering</span>
                  </div>
                </div>

                {/* Big moisture metric */}
                <div className="flex items-baseline gap-2 pt-1">
                  <span className="text-[34px] font-extrabold text-[#b71c1c] dark:text-[#ef4444] tracking-tight leading-none">
                    {moisture}%
                  </span>
                  {usingReal && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]">
                      Data nyata
                    </span>
                  )}
                  {siramBadge}
                </div>

                {/* Progress bar */}
                <div className="w-full bg-[#f2f4f2] dark:bg-[#2c332e] rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-[#b71c1c] h-2 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, moisture)}%` }}
                  />
                </div>

                {/* Primary Danger Action Button */}
                <button
                  onClick={() => onQuickWater(petak)}
                  className="mt-auto w-full h-12 rounded-xl bg-[#b71c1c] hover:bg-[#8e1515] active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <Droplets className="w-4 h-4 fill-white text-white" />
                  <span>Siram Petak Ini Sekarang</span>
                </button>
              </div>
            );
          }

          // Normal healthy cards
          const isFresh = moisture > 40;

          return (
            <div
              key={petak.id}
              onClick={() => onSelectPetakToWater(petak.id)}
              className="lift h-full flex flex-col bg-white dark:bg-[#1e2220] rounded-2xl p-4 md:p-5 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-2.5 transition-all hover:border-[#a5d6a7] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] leading-snug">
                    {petak.name}{petak.variety ? ' (' + petak.variety + ')' : ''}
                  </h3>
                </div>

                {/* Green badge */}
                <div className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784] text-[11px] font-semibold">
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>{isFresh ? 'Tanah Masih Segar' : 'Tanah Basah Segar'}</span>
                </div>
              </div>

              {/* Moisture metric */}
              <div className="flex items-baseline gap-2 pt-0.5">
                <span className="text-[34px] font-extrabold text-[#1b5e20] dark:text-[#81c784] tracking-tight leading-none">
                  {moisture}%
                </span>
                {usingReal && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]">
                    Data nyata
                  </span>
                )}
                {siramBadge}
              </div>

              {/* Progress bar */}
              <div className="w-full bg-[#f2f4f2] dark:bg-[#2c332e] rounded-full h-2 overflow-hidden">
                <div
                  className="bg-[#1b5e20] h-2 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, moisture)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabel Riwayat Siram Terbaru — tablet/desktop saja */}
      <div className="hidden md:block lift bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-4 md:px-6 py-3.5 border-b border-[#f0f2f0] dark:border-[#2c332e]">
          <div>
            <h3 className="text-[14.5px] md:text-base font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
              Riwayat Siram Terbaru
            </h3>
            <p className="hidden md:block text-[12px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
              {recentLogs.length} penyiraman terakhir tercatat
            </p>
          </div>
          <button
            onClick={onViewAllLogs}
            className="inline-flex items-center gap-1 text-xs md:text-[13px] font-bold text-[#1b5e20] dark:text-[#81c784] hover:underline cursor-pointer"
          >
            Lihat Semua
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs md:text-[13px] min-w-[560px]">
            <thead>
              <tr className="text-[#5a6167] dark:text-[#9aa399] text-[10.5px] md:text-[11.5px] uppercase tracking-wide">
                <th className="font-bold px-4 md:px-6 py-2.5">Petak</th>
                <th className="font-bold px-4 md:px-6 py-2.5">Waktu</th>
                <th className="font-bold px-4 md:px-6 py-2.5 text-right">Durasi</th>
                <th className="font-bold px-4 md:px-6 py-2.5 text-right">Mode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f2f0] dark:divide-[#2c332e]">
              {recentLogs.slice(0, 5).map((log) => {
                const isAuto = log.mode === 'Otomatis';
                return (
                  <tr
                    key={log.id}
                    className="hover:bg-[#f8faf8] dark:hover:bg-[#1a1e1c] transition-colors"
                  >
                    <td className="px-4 md:px-6 py-3">
                      <div className="font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                        {log.petakName}
                      </div>
                      <div className="text-[11px] md:text-xs text-[#5a6167] dark:text-[#9aa399]">
                        {log.variety}
                      </div>
                    </td>
                    <td className="px-4 md:px-6 py-3 text-[#41493e] dark:text-[#c4e9c2] whitespace-nowrap">
                      {log.shortDate}
                    </td>
                    <td className="px-4 md:px-6 py-3 text-right font-bold text-[#1a1c1e] dark:text-[#eff1ef] whitespace-nowrap">
                      {log.durationMinutes} mnt
                    </td>
                    <td className="px-4 md:px-6 py-3 text-right">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10.5px] md:text-[11px] font-bold ${
                          isAuto
                            ? 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]'
                            : 'bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399]'
                        }`}
                      >
                        {log.mode}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};