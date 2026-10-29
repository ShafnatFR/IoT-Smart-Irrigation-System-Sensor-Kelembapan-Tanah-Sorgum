import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  ChevronDown,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Radio,
} from 'lucide-react';
import { PetakData, WaterLogEntry, DayMoisturePoint } from '../../types';
import { shortPattern, shortTime } from '../../utils/logFormat';

// Warna garis tiap petak — dipakai di legenda & SVG + tabel
const PETAK_COLORS = ['#1b5e20', '#005395', '#c2410c', '#6d28d9', '#0e7490', '#b71c1c'];

const petakColor = (index: number) => PETAK_COLORS[index % PETAK_COLORS.length];

// Deret 7 hari tiruan per petak, dijangkar dari kelembapan live petak.
function seriesForPetak(base: number, offset: number, n = 30): number[] {
  const vals: number[] = [];
  for (let i = 0; i < n; i++) {
    const wave = Math.sin(i / 3.1) * 5 + Math.cos(i / 5.7) * 3;
    const dip = i === n - 4 ? -9 : i === n - 1 ? -14 : 0;
    vals.push(Math.max(15, Math.min(55, base + wave + dip - offset)));
  }
  return vals;
}

type ModeFilter = 'live' | '7 Hari Terakhir' | '30 Hari' | 'Bulan Ini';

const LIVE_PRESETS: { label: string; seconds: number }[] = [
  { label: '5 dtk', seconds: 5 },
  { label: '10 dtk', seconds: 10 },
  { label: '30 dtk', seconds: 30 },
  { label: '1 mnt', seconds: 60 },
  { label: '5 mnt', seconds: 300 },
];

const formatInterval = (s: number) =>
  s < 60 ? `${s} detik` : s < 3600 ? `${Math.round(s / 60)} menit` : `${+(s / 3600).toFixed(1)} jam`;

interface HistoryScreenProps {
  petaks: PetakData[];
  selectedPetakId: string;
  onSelectPetakId: (id: string) => void;
  logs: WaterLogEntry[];
  sevenDayPoints: DayMoisturePoint[];
  onViewAllLogs: () => void;
  onExportLogs: () => void;
}

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  petaks,
  selectedPetakId,
  onSelectPetakId,
  logs,
  sevenDayPoints,
  onViewAllLogs,
  onExportLogs,
}) => {
  const [timeRange, setTimeRange] = useState<ModeFilter>('7 Hari Terakhir');
  const [activePointIndex, setActivePointIndex] = useState<number | null>(6);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isRangeOpen, setIsRangeOpen] = useState(false);
  // liveTick memicu simulasi realtime; interval bisa diatur user (detik)
  const [liveTick, setLiveTick] = useState(0);
  const [liveSeconds, setLiveSeconds] = useState<number>(10);
  const [customInput, setCustomInput] = useState<string>('10');
  const [customUnit, setCustomUnit] = useState<'detik' | 'menit' | 'jam'>('detik');
  // Mode "semua petak": dropdown diganti opsi Semua Petak
  const [viewAllPetaks, setViewAllPetaks] = useState(false);

  const currentPetak = petaks.find((p) => p.id === selectedPetakId) || petaks[1] || petaks[0];
  const isCurrentDry = currentPetak.moisture < 30;

  useEffect(() => {
    if (timeRange !== 'live') return;
    const ms = Math.max(1, liveSeconds) * 1000;
    const id = window.setInterval(() => setLiveTick((t) => t + 1), ms);
    return () => window.clearInterval(id);
  }, [timeRange, liveSeconds]);

  const shownPetaks = useMemo(
    () => (viewAllPetaks ? petaks : [currentPetak]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewAllPetaks, selectedPetakId, petaks]
  );

  // jumlah titik + label ikut filter
  const N = timeRange === 'live' ? 24 : timeRange === '7 Hari Terakhir' ? 7 : 30;
  const dayLabels: string[] = Array.from({ length: N }, (_, i) => {
    if (timeRange === 'live') return '';
    return `${i + 1}`;
  });

  const allSeries = useMemo(() => {
    return shownPetaks.map((petak, pi) => {
      if (timeRange === 'live') {
        // gaya trading: deret bergeser tiap tick, titik baru = live + noise kecil
        const now = new Date();
        const seed = now.getMinutes() + liveTick + pi * 7;
        const vals: number[] = [];
        for (let i = 0; i < N; i++) {
          const wave = Math.sin((i + liveTick * 0.6) / 2.2 + pi) * 2.2;
          const last = i === N - 1;
          const v = petak.moisture + wave - pi * 2 + (last ? Math.sin(seed) * 1.2 : 0);
          vals.push(Math.max(15, Math.min(55, v)));
        }
        return vals;
      }
      const vals = seriesForPetak(petak.moisture, pi * 3, N);
      if (timeRange === '30 Hari') return vals.map((v) => v - 1.5);
      if (timeRange === 'Bulan Ini') return vals.map((v) => v + 1);
      return vals;
    });
  }, [shownPetaks, timeRange, liveTick]);

  // Chart coordinates mapping — plot simetris kiri-kanan
  const minMoisture = 20;
  const maxMoisture = 55;
  const chartHeight = 130;
  const startY = 15;
  const svgW = 380;
  const svgH = 185;
  const PLOT_L = 34; // label % + margin 10
  const PLOT_R = 370; // margin kanan 10, simetris
  const coord = (value: number, index: number, total: number) => {
    const x = PLOT_L + (index / Math.max(1, total - 1)) * (PLOT_R - PLOT_L);
    const clamped = Math.max(minMoisture, Math.min(maxMoisture, value));
    const y = startY + chartHeight - ((clamped - minMoisture) / (maxMoisture - minMoisture)) * chartHeight;
    return { x, y };
  };

  const linePathFor = (vals: number[]) =>
    vals
      .map((v, i) => {
        const { x, y } = coord(v, i, vals.length);
        return i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`;
      })
      .join(' ');

  const areaPathFor = (vals: number[]) => {
    const line = linePathFor(vals);
    const first = coord(vals[0], 0, vals.length);
    const last = coord(vals[vals.length - 1], vals.length - 1, vals.length);
    return `${line} L ${last.x} ${startY + chartHeight} L ${first.x} ${startY + chartHeight} Z`;
  };

  const isLive = timeRange === 'live';

  // Recent 4 entries
  const recentLogs = logs.slice(0, 4);

  return (
    <div className="space-y-4 md:space-y-6 pb-20 md:pb-6 pt-1 md:pt-2">
      {/* Baris atas: 3 kartu (2 metrik + kontrol) */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4 items-stretch">
      

      {/* Metric Cards — kolom 2 & 3, sejajar kartu kontrol */}
        {/* Card 1: Penyiraman */}
        <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl p-3.5 md:p-5 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs relative text-center flex flex-col justify-center">
          <div className="flex justify-center items-center gap-2">
            <span className="text-sm md:text-base font-semibold text-[#5a6167] dark:text-[#9aa399]">
              Penyiraman
            </span>
            <RefreshCw className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784]" />
          </div>
          <div className="mt-2">
            <div className="text-3xl md:text-4xl font-extrabold text-[#1a1c1e] dark:text-[#eff1ef]">
              6 Kali
            </div>
            <div className="text-sm md:text-sm text-[#5a6167] dark:text-[#9aa399] mt-0.5">
              Disiram
            </div>
          </div>
        </div>

        {/* Card 2: Kondisi Tanah */}
        <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl p-3.5 md:p-5 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs relative text-center flex flex-col justify-center">
          <div className="flex justify-center items-center gap-2">
            <span className="text-sm md:text-base font-semibold text-[#5a6167] dark:text-[#9aa399]">
              Kondisi Tanah
            </span>
            <AlertTriangle className="w-4 h-4 text-[#c2410c]" />
          </div>
          <div className="mt-2">
            <div className="text-2xl md:text-3xl font-extrabold text-[#c2410c] dark:text-[#fb923c] leading-tight">
              Cukup Lembap
            </div>
            <div className="text-sm md:text-sm text-[#5a6167] dark:text-[#9aa399] mt-0.5">
              Rata-rata 29.4%
            </div>
          </div>
        </div>

      {/* Kartu 1: kontrol grafik (petak + rentang + unduh) */}
      <div className="lift col-span-2 md:col-span-1 bg-white dark:bg-[#1e2220] rounded-2xl p-3 md:p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-2.5 flex flex-col justify-center">
      <div className="flex items-center gap-2 flex-1">
        <div className="relative flex-1">
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            aria-label="Pilih petak kebun untuk grafik"
            className="w-full bg-white dark:bg-[#1e2220] rounded-2xl p-3 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs flex items-center justify-between text-left"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#e8f5e9] dark:bg-[#1b3d22] flex items-center justify-center text-[#1b5e20] dark:text-[#81c784] font-bold text-xs">
                {viewAllPetaks ? 'Σ' : currentPetak.name.replace('Petak ', '')}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                    {viewAllPetaks ? 'Semua Petak' : `${currentPetak.name} (${currentPetak.variety})`}
                  </span>
                  {!viewAllPetaks && (
                    <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                      isCurrentDry ? 'bg-[#ffdad6] text-[#b71c1c]' : 'bg-[#e8f5e9] text-[#1b5e20]'
                    }`}>
                      {currentPetak.moisture}%
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">
                  {viewAllPetaks ? `${petaks.length} garis per petak` : isCurrentDry ? 'Butuh Disiram Segera' : 'Kondisi Aman'}
                </div>
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-[#5a6167]" />
          </button>

          {isDropdownOpen && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] shadow-xl z-20 overflow-hidden divide-y divide-[#f2f4f2] dark:divide-[#2c332e]">
              <button
                onClick={() => {
                  setViewAllPetaks(true);
                  setIsDropdownOpen(false);
                }}
                className={`w-full p-3 text-left flex items-center justify-between hover:bg-[#f5f7f5] dark:hover:bg-[#252a27] transition-colors ${
                  viewAllPetaks ? 'bg-[#f0fdf4] dark:bg-[#1b3d22]/50' : ''
                }`}
              >
                <div className="font-bold text-xs text-[#1a1c1e] dark:text-[#eff1ef]">
                  Semua Petak
                </div>
                <span className="text-xs font-semibold text-[#1b5e20]">
                  {petaks.length} garis
                </span>
              </button>
              {petaks.map((petak) => (
                <button
                  key={petak.id}
                  onClick={() => {
                    setViewAllPetaks(false);
                    onSelectPetakId(petak.id);
                    setIsDropdownOpen(false);
                  }}
                  className={`w-full p-3 text-left flex items-center justify-between hover:bg-[#f5f7f5] dark:hover:bg-[#252a27] transition-colors ${
                    !viewAllPetaks && petak.id === currentPetak.id ? 'bg-[#f0fdf4] dark:bg-[#1b3d22]/50' : ''
                  }`}
                >
                  <div className="font-bold text-xs text-[#1a1c1e] dark:text-[#eff1ef]">
                    {petak.name} ({petak.variety})
                  </div>
                  <span className="text-xs font-semibold text-[#1b5e20]">
                    {petak.moisture}%
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

      </div>

      {/* Dropdown rentang waktu */}
      <div className="relative">
        <button
          onClick={() => setIsRangeOpen(!isRangeOpen)}
          aria-expanded={isRangeOpen}
          aria-label="Pilih rentang waktu grafik"
          className="w-full bg-[#f8faf8] dark:bg-[#252a27] rounded-xl p-2.5 border border-[#e0e0e0] dark:border-[#2c332e] flex items-center gap-2.5 text-left hover:border-[#a5d6a7] transition-colors"
        >
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
            isLive
              ? 'bg-[#ffdad6] dark:bg-[#5c1d1d] text-[#b71c1c] dark:text-[#ffb4ab]'
              : 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]'
          }`}>
            {isLive ? '●' : <Clock className="w-4 h-4" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] flex items-center gap-2">
              {isLive ? '● Live' : timeRange}
              {isLive && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#b71c1c] animate-pulse shrink-0" />
              )}
            </div>
            <div className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">
              {isLive ? 'Data live per 10 menit' : 'Rentang waktu grafik'}
            </div>
          </div>
          <ChevronDown className={`w-4 h-4 text-[#5a6167] shrink-0 transition-transform ${isRangeOpen ? 'rotate-180' : ''}`} />
        </button>

        {isRangeOpen && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] shadow-xl z-20 overflow-hidden divide-y divide-[#f2f4f2] dark:divide-[#2c332e]">
            {(['live', '7 Hari Terakhir', '30 Hari', 'Bulan Ini'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setTimeRange(tab);
                  setIsRangeOpen(false);
                }}
                className={`w-full p-3 text-left flex items-center justify-between hover:bg-[#f5f7f5] dark:hover:bg-[#252a27] transition-colors ${
                  timeRange === tab ? 'bg-[#f0fdf4] dark:bg-[#1b3d22]/50' : ''
                }`}
              >
                <span className="font-bold text-xs text-[#1a1c1e] dark:text-[#eff1ef]">
                  {tab === 'live' ? '● Live' : tab}
                </span>
                {timeRange === tab && <Check className="w-4 h-4 text-[#1b5e20]" />}
              </button>
            ))}
          </div>
        )}
      </div>

        <button
          onClick={onExportLogs}
          className="w-full h-11 rounded-xl border-2 border-dashed border-[#1b5e20] dark:border-[#81c784] text-[#1b5e20] dark:text-[#81c784] hover:bg-[#e8f5e9]/70 dark:hover:bg-[#1b3d22]/30 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Unduh Data Grafik</span>
        </button>
      </div>
      </div>


      {/* Moisture Line Chart Card — full-bleed kanan-kiri */}
      <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl md:rounded-3xl p-4 md:px-8 md:py-6 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-3 md:-mx-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[14.5px] md:text-base font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
            Catatan Basah Tanah {isLive ? 'Live' : timeRange === '7 Hari Terakhir' ? '7 Hari' : timeRange}
          </h3>
          <div className="flex items-center gap-1.5">
            {isLive && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ffdad6] dark:bg-[#5c1d1d] text-[#b71c1c] dark:text-[#ffb4ab] text-[11px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-[#b71c1c] animate-pulse" />
                Live
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-full bg-[#f2f4f2] dark:bg-[#2a302c] text-[#5a6167] dark:text-[#9aa399] text-[11px] font-semibold hidden md:inline-flex">
              {shownPetaks.length} garis
            </span>
          </div>
        </div>

        {/* Badge cuaca — desktop saja */}
        <div className="hidden md:flex flex-wrap items-center gap-2 text-[12px]">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-900/30 text-amber-800 dark:text-amber-200 font-bold">
            ☀ 31°C Cerah
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 dark:bg-sky-950/40 border border-sky-200/60 dark:border-sky-900/30 text-sky-800 dark:text-sky-200 font-semibold">
            Peluang hujan 10%
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/40 border border-teal-200/60 dark:border-teal-900/30 text-teal-800 dark:text-teal-200 font-semibold">
            Lengas udara 55%
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] text-[#41493e] dark:text-[#c4e9c2] font-semibold">
            Penguapan 4.1 mm/hari
          </span>
        </div>

        {/* Chart Legends — warna per petak */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#5a6167] dark:text-[#9aa399]">
          {shownPetaks.map((petak, pi) => (
            <div key={petak.id} className="flex items-center gap-1.5">
              <span
                className="w-3 h-1 rounded-full inline-block"
                style={{ backgroundColor: petakColor(pi) }}
              />
              <span className="font-semibold text-[#1a1c1e] dark:text-[#eff1ef]">{petak.name}</span>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-0.5 border-t border-dashed border-[#b71c1c] inline-block" />
            <span className="text-[#b71c1c] dark:text-[#f87171] font-semibold">Garis Kering (30%)</span>
          </div>
        </div>

        {/* Interactive SVG Chart — lebar penuh */}
        <div className="relative pt-2">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full md:h-72 h-44 overflow-visible">
            <defs>
              <linearGradient id="moistureGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1b5e20" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#1b5e20" stopOpacity="0.0" />
              </linearGradient>
              {shownPetaks.map((petak, pi) => (
                <linearGradient key={`fill-${petak.id}`} id={`areaFill-${pi}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={petakColor(pi)} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={petakColor(pi)} stopOpacity="0.0" />
                </linearGradient>
              ))}
            </defs>

            {/* Y axis horizontal grid lines */}
            {[50, 40, 30, 20].map((val) => {
              const y = startY + chartHeight - ((val - minMoisture) / (maxMoisture - minMoisture)) * chartHeight;
              const isThreshold = val === 30;
              return (
                <g key={val}>
                  <line
                    x1={PLOT_L - 4}
                    y1={y}
                    x2={PLOT_R + 4}
                    y2={y}
                    stroke={isThreshold ? '#b71c1c' : '#e0e0e0'}
                    strokeDasharray={isThreshold ? '4,4' : 'none'}
                    strokeWidth={isThreshold ? 1.5 : 0.8}
                    className={isThreshold ? 'opacity-80' : 'opacity-40'}
                  />
                  <text
                    x="26"
                    y={y + 3}
                    textAnchor="end"
                    fontSize="9"
                    fill={isThreshold ? '#b71c1c' : '#8c938b'}
                    fontWeight={isThreshold ? 'bold' : 'normal'}
                  >
                    {val}%
                  </text>
                </g>
              );
            })}

            {allSeries.map((vals, pi) => (
              <g key={shownPetaks[pi].id}>
                <path d={areaPathFor(vals)} fill={`url(#areaFill-${pi})`} />
                <path
                  d={linePathFor(vals)}
                  fill="none"
                  stroke={petakColor(pi)}
                  strokeWidth={pi === 0 && !viewAllPetaks ? 2.5 : 2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={viewAllPetaks ? 0.9 : 1}
                />
                {vals.map((v, idx) => {
                  const { x, y } = coord(v, idx, vals.length);
                  const isDryPoint = v < 30;
                  const isHovered = activePointIndex === idx && pi === 0;
                  return (
                    <g
                      key={`${shownPetaks[pi].id}-${idx}`}
                      onClick={() => setActivePointIndex(idx)}
                      className="cursor-pointer"
                    >
                      {pi === 0 && (
                        <text
                          x={x}
                          y={startY + chartHeight + 15}
                          textAnchor="middle"
                          fontSize="7.5"
                          fill={isDryPoint ? '#b71c1c' : '#5a6167'}
                          fontWeight={isDryPoint || isHovered ? 'bold' : '500'}
                        >
                          {dayLabels[idx]}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            ))}
          </svg>
        </div>
      </div>

      {/* Catatan Siram Terakhir — tabel */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h3 className="text-[14.5px] md:text-base font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
              Catatan Siram Terakhir
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] text-[11px] font-semibold">
              {logs.length} entri
            </span>
          </div>
          <button
            onClick={onViewAllLogs}
            className="text-xs md:text-[13px] font-bold text-[#1b5e20] dark:text-[#81c784] hover:underline flex items-center gap-1 cursor-pointer"
          >
            Lihat Semua
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs md:text-[13px] min-w-[620px]">
              <thead>
                <tr className="text-[#5a6167] dark:text-[#9aa399] text-[10.5px] md:text-[11.5px] uppercase tracking-wide border-b border-[#f0f2f0] dark:border-[#2c332e]">
                  <th className="font-bold px-4 md:px-5 py-2.5">Tanggal</th>
                  <th className="font-bold px-4 md:px-5 py-2.5">Petak</th>
                  <th className="font-bold px-4 md:px-5 py-2.5">Pola</th>
                  <th className="font-bold px-4 md:px-5 py-2.5 text-right">Durasi</th>
                  <th className="font-bold px-4 md:px-5 py-2.5 text-right">Mode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f2f0] dark:divide-[#2c332e]">
                {recentLogs.map((log) => {
                  const isAuto = log.mode === 'Otomatis';
                  return (
                    <tr key={log.id} className="hover:bg-[#f8faf8] dark:hover:bg-[#1a1e1c] transition-colors">
                      <td className="px-4 md:px-5 py-3 whitespace-nowrap">
                        <div>
                          <div className="font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                            {log.dateGroup}
                          </div>
                          <div className="text-[11px] md:text-xs text-[#5a6167] dark:text-[#9aa399]">
                            {shortTime(log.shortDate.split(', ')[1] ?? log.shortDate)}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 md:px-5 py-3">
                        <div className="font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                          {log.petakName}
                        </div>
                        <div className="text-[11px] md:text-xs text-[#5a6167] dark:text-[#9aa399]">
                          {log.variety}
                        </div>
                      </td>
                      <td className="px-4 md:px-5 py-3 text-[#41493e] dark:text-[#c4e9c2]">
                        {shortPattern(log.pattern)}
                      </td>
                      <td className="px-4 md:px-5 py-3 text-right font-bold text-[#1a1c1e] dark:text-[#eff1ef] whitespace-nowrap">
                        {log.durationMinutes} mnt
                      </td>
                      <td className="px-4 md:px-5 py-3 text-right">
                        <span className={`inline-block px-2.5 py-1 rounded-full text-[10.5px] md:text-[11px] font-bold ${
                          isAuto
                            ? 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]'
                            : 'bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399]'
                        }`}>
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

        {/* Panel atur interval live */}
        {isLive && (
          <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs p-3 md:p-4 space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="flex items-center gap-1.5 text-xs md:text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                <Radio className="w-3.5 h-3.5 text-[#b71c1c] animate-pulse" />
                Interval Realtime
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#ffdad6] dark:bg-[#5c1d1d] text-[#b71c1c] dark:text-[#ffb4ab] text-[11px] font-bold">
                Tiap {formatInterval(liveSeconds)}
              </span>
            </div>

            {/* Preset cepat */}
            <div className="flex flex-wrap gap-2">
              {LIVE_PRESETS.map((preset) => {
                const active = liveSeconds === preset.seconds;
                return (
                  <button
                    key={preset.label}
                    onClick={() => {
                      setLiveSeconds(preset.seconds);
                      setCustomInput(String(preset.seconds < 60 ? preset.seconds : preset.seconds < 3600 ? preset.seconds / 60 : preset.seconds / 3600));
                      setCustomUnit(preset.seconds < 60 ? 'detik' : preset.seconds < 3600 ? 'menit' : 'jam');
                      setLiveTick((t) => t + 1);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#1b5e20] text-white shadow-xs'
                        : 'bg-[#f2f4f2] dark:bg-[#252a27] text-[#41493e] dark:text-[#9aa399] hover:text-[#1b5e20]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Input custom dinamis */}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const num = Number(customInput.replace(',', '.'));
                if (!num || num <= 0) return;
                const mult = customUnit === 'detik' ? 1 : customUnit === 'menit' ? 60 : 3600;
                setLiveSeconds(Math.max(1, Math.round(num * mult)));
                setLiveTick((t) => t + 1);
              }}
            >
              <input
                type="number"
                min={1}
                step="any"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                aria-label="Nilai interval custom"
                placeholder="cth: 15"
                className="flex-1 min-w-0 bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs md:text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
              />
              <select
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value as 'detik' | 'menit' | 'jam')}
                aria-label="Satuan interval"
                className="bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-2.5 py-2 text-xs md:text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20] cursor-pointer"
              >
                <option value="detik">Detik</option>
                <option value="menit">Menit</option>
                <option value="jam">Jam</option>
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1b5e20] hover:bg-[#102f15] text-white font-bold text-xs md:text-[13px] transition-colors cursor-pointer shrink-0"
              >
                Terapkan
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
