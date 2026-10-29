import React, { useState } from 'react';
import {
  Download,
  ChevronDown,
  RefreshCw,
  AlertTriangle,
  Info,
  Sparkles,
  ArrowRight,
  Droplets,
  Hand,
  Clock,
} from 'lucide-react';
import { PetakData, WaterLogEntry, DayMoisturePoint } from '../../types';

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
  const [timeRange, setTimeRange] = useState<'7 Hari Terakhir' | '30 Hari' | 'Bulan Ini'>('7 Hari Terakhir');
  const [activePointIndex, setActivePointIndex] = useState<number | null>(6);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const currentPetak = petaks.find((p) => p.id === selectedPetakId) || petaks[1] || petaks[0];
  const isCurrentDry = currentPetak.moisture < 30;

  // Chart coordinates mapping (SVG 320x160)
  // X from 30 to 290, Y from 20 (50%) to 130 (20%)
  const minMoisture = 20;
  const maxMoisture = 50;
  const chartWidth = 290;
  const chartHeight = 120;
  const startX = 35;
  const startY = 15;

  const getCoordinates = (point: DayMoisturePoint, index: number, total: number) => {
    const x = startX + (index / (total - 1)) * (chartWidth - startX);
    const clampedM = Math.max(minMoisture, Math.min(maxMoisture, point.moisture));
    const y = startY + chartHeight - ((clampedM - minMoisture) / (maxMoisture - minMoisture)) * chartHeight;
    return { x, y };
  };

  const pointsWithCoords = sevenDayPoints.map((pt, idx) => ({
    ...pt,
    ...getCoordinates(pt, idx, sevenDayPoints.length),
  }));

  const linePath = pointsWithCoords.reduce((acc, curr, idx) => {
    return idx === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`;
  }, '');

  const areaPath = `${linePath} L ${pointsWithCoords[pointsWithCoords.length - 1].x} ${
    startY + chartHeight
  } L ${pointsWithCoords[0].x} ${startY + chartHeight} Z`;

  // 30% reference line Y position
  const y30 = startY + chartHeight - ((30 - minMoisture) / (maxMoisture - minMoisture)) * chartHeight;

  // Recent 4 entries
  const recentLogs = logs.slice(0, 4);

  return (
    <div className="space-y-4 md:space-y-6 pb-20 md:pb-6 pt-1 md:pt-2">
      {/* Filter 2 kolom: pilih petak (kiri) + rentang waktu (kanan) + tombol unduh */}
      <div className="md:grid md:grid-cols-[1fr_1fr_auto] md:gap-4 md:items-stretch space-y-3 md:space-y-0">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            aria-label="Pilih petak kebun untuk grafik"
            className="w-full bg-white dark:bg-[#1e2220] rounded-2xl p-3 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs flex items-center justify-between text-left"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#e8f5e9] dark:bg-[#1b3d22] flex items-center justify-center text-[#1b5e20] dark:text-[#81c784] font-bold text-xs">
                {currentPetak.name.replace('Petak ', '')}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                    {currentPetak.name} ({currentPetak.variety})
                  </span>
                  <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                    isCurrentDry ? 'bg-[#ffdad6] text-[#b71c1c]' : 'bg-[#e8f5e9] text-[#1b5e20]'
                  }`}>
                    {currentPetak.moisture}%
                  </span>
                </div>
                <div className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">
                  {isCurrentDry ? 'Butuh Disiram Segera' : 'Kondisi Aman'}
                </div>
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-[#5a6167]" />
          </button>

          {isDropdownOpen && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] shadow-xl z-20 overflow-hidden divide-y divide-[#f2f4f2] dark:divide-[#2c332e]">
              {petaks.map((petak) => (
                <button
                  key={petak.id}
                  onClick={() => {
                    onSelectPetakId(petak.id);
                    setIsDropdownOpen(false);
                  }}
                  className={`w-full p-3 text-left flex items-center justify-between hover:bg-[#f5f7f5] dark:hover:bg-[#252a27] transition-colors ${
                    petak.id === currentPetak.id ? 'bg-[#f0fdf4] dark:bg-[#1b3d22]/50' : ''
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

      {/* Segmented Filter Buttons */}
      <div className="flex bg-[#e8eae8] dark:bg-[#252a27] p-1 rounded-xl gap-1 md:self-center">
        {(['7 Hari Terakhir', '30 Hari', 'Bulan Ini'] as const).map((tab) => {
          const isActive = timeRange === tab;
          return (
            <button
              key={tab}
              onClick={() => setTimeRange(tab)}
              className={`flex-1 py-1.5 md:py-2.5 px-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-[#1b5e20] text-white shadow-xs'
                  : 'text-[#41493e] dark:text-[#9aa399] hover:text-[#1a1c1e]'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

        <button
          onClick={onExportLogs}
          aria-label="Unduh Catatan Riwayat"
          title="Unduh Catatan"
          className="w-full md:w-12 md:h-auto md:min-h-[64px] h-12 rounded-2xl bg-white dark:bg-[#1e2220] border border-[#e0e0e0] dark:border-[#2c332e] flex items-center justify-center gap-2 text-[#1a1c1e] dark:text-[#eff1ef] hover:bg-[#f5f7f5] shadow-xs transition-colors shrink-0 text-xs font-bold md:text-[0px]"
        >
          <Download className="w-5 h-5 text-[#1a1c1e] dark:text-[#eff1ef]" />
          <span className="md:hidden">Unduh Catatan</span>
        </button>
      </div>

      {/* Metric Cards — paling atas, rata tengah */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 max-w-md md:max-w-xl mx-auto w-full">
        {/* Card 1: Penyiraman */}
        <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl p-3.5 md:p-5 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs relative text-center">
          <div className="flex justify-center items-center gap-2">
            <span className="text-xs md:text-sm font-medium text-[#5a6167] dark:text-[#9aa399]">
              Penyiraman
            </span>
            <RefreshCw className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784]" />
          </div>
          <div className="mt-2">
            <div className="text-xl md:text-2xl font-extrabold text-[#1a1c1e] dark:text-[#eff1ef]">
              6 Kali
            </div>
            <div className="text-[11px] md:text-xs text-[#5a6167] dark:text-[#9aa399] mt-0.5">
              Disiram
            </div>
          </div>
        </div>

        {/* Card 2: Kondisi Tanah */}
        <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl p-3.5 md:p-5 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs relative text-center">
          <div className="flex justify-center items-center gap-2">
            <span className="text-xs md:text-sm font-medium text-[#5a6167] dark:text-[#9aa399]">
              Kondisi Tanah
            </span>
            <AlertTriangle className="w-4 h-4 text-[#c2410c]" />
          </div>
          <div className="mt-2">
            <div className="text-[15px] md:text-lg font-extrabold text-[#c2410c] dark:text-[#fb923c] leading-tight">
              Cukup Lembap
            </div>
            <div className="text-[11px] md:text-xs text-[#5a6167] dark:text-[#9aa399] mt-0.5">
              Rata-rata 29.4%
            </div>
          </div>
        </div>
      </div>

      {/* Moisture Line Chart Card */}
      <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[14.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
            Catatan Basah Tanah 7 Hari
          </h3>
          <span className="px-2.5 py-0.5 rounded-full bg-[#f2f4f2] dark:bg-[#2a302c] text-[#5a6167] dark:text-[#9aa399] text-[11px] font-semibold">
            7 Hari
          </span>
        </div>

        {/* Chart Legends */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#5a6167] dark:text-[#9aa399]">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-1 bg-[#1b5e20] rounded-full inline-block" />
            <span>Basah Tanah</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#005395] inline-block" />
            <span>Waktu Disiram</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-0.5 border-t border-dashed border-[#b71c1c] inline-block" />
            <span className="text-[#b71c1c] dark:text-[#f87171] font-semibold">Garis Kering (30%)</span>
          </div>
        </div>

        {/* Interactive SVG Chart */}
        <div className="relative pt-2">
          <svg viewBox="0 0 310 170" className="w-full h-44 overflow-visible">
            <defs>
              <linearGradient id="moistureGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1b5e20" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#1b5e20" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Y axis horizontal grid lines */}
            {[50, 40, 30, 20].map((val) => {
              const y = startY + chartHeight - ((val - minMoisture) / (maxMoisture - minMoisture)) * chartHeight;
              const isThreshold = val === 30;
              return (
                <g key={val}>
                  <line
                    x1="28"
                    y1={y}
                    x2="295"
                    y2={y}
                    stroke={isThreshold ? '#b71c1c' : '#e0e0e0'}
                    strokeDasharray={isThreshold ? '4,4' : 'none'}
                    strokeWidth={isThreshold ? 1.5 : 0.8}
                    className={isThreshold ? 'opacity-80' : 'opacity-40'}
                  />
                  <text
                    x="24"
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

            {/* Area fill */}
            <path d={areaPath} fill="url(#moistureGradient)" />

            {/* Line connecting points */}
            <path
              d={linePath}
              fill="none"
              stroke="#1b5e20"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Drop line for dry day (Min 28) */}
            <line
              x1={pointsWithCoords[6].x}
              y1={pointsWithCoords[6].y}
              x2={pointsWithCoords[6].x}
              y2={startY + chartHeight}
              stroke="#b71c1c"
              strokeDasharray="2,2"
              strokeWidth="1.2"
            />

            {/* Render data points */}
            {pointsWithCoords.map((pt, idx) => {
              const isDryPoint = pt.moisture < 30;
              const isWatered = pt.wasWatered;
              const isHovered = activePointIndex === idx;

              return (
                <g
                  key={pt.dayLabel}
                  onClick={() => setActivePointIndex(idx)}
                  className="cursor-pointer"
                >
                  {/* Point Outer Glow */}
                  {isHovered && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="7"
                      fill={isDryPoint ? '#ffdad6' : '#c8e6c9'}
                      opacity="0.8"
                    />
                  )}

                  {/* Circle point */}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? '4.5' : '3.5'}
                    fill={isDryPoint ? '#b71c1c' : isWatered ? '#005395' : '#1b5e20'}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />

                  {/* Day label below chart */}
                  <text
                    x={pt.x}
                    y={startY + chartHeight + 15}
                    textAnchor="middle"
                    fontSize="9.5"
                    fill={isDryPoint ? '#b71c1c' : '#5a6167'}
                    fontWeight={isDryPoint || isHovered ? 'bold' : '500'}
                  >
                    {pt.dayLabel}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Active tooltip indicator banner */}
          {activePointIndex !== null && (
            <div className="mt-1 flex items-center justify-between p-2 rounded-xl bg-[#f5f7f5] dark:bg-[#252a27] text-xs border border-[#e0e0e0] dark:border-[#2c332e]">
              <div>
                <span className="font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                  {sevenDayPoints[activePointIndex].dayLabel} ({sevenDayPoints[activePointIndex].dateFull}):
                </span>{' '}
                <span className={`font-bold ${
                  sevenDayPoints[activePointIndex].moisture < 30 ? 'text-[#b71c1c]' : 'text-[#1b5e20] dark:text-[#81c784]'
                }`}>
                  {sevenDayPoints[activePointIndex].moisture}%
                </span>{' '}
                <span className="text-[#5a6167] dark:text-[#9aa399]">
                  {sevenDayPoints[activePointIndex].moisture < 30 ? '(Kering)' : '(Aman)'}
                </span>
              </div>
              {sevenDayPoints[activePointIndex].wasWatered ? (
                <span className="px-2 py-0.5 rounded-full bg-[#d3e4ff] text-[#003c6e] text-[10px] font-bold">
                  Disiram
                </span>
              ) : (
                <span className="text-[10px] text-[#5a6167]">Tanpa Siram</span>
              )}
            </div>
          )}
        </div>

        {/* Advice banner inside card */}
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] text-xs">
          <Info className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784] shrink-0 mt-0.5" />
          <p className="text-[#1a1c1e] dark:text-[#eff1ef] leading-relaxed">
            <span className="font-bold">Saran {currentPetak.name}:</span> Paling bagus jika tanah selalu lembap segar (32% – 42%)
          </p>
        </div>
      </div>

      {/* Optimal Highlights Banner */}
      <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-3.5 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-[#e8f5e9] dark:bg-[#1b3d22] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784]" />
          </div>
          <p className="text-xs text-[#1a1c1e] dark:text-[#eff1ef] leading-snug">
            Alhamdulillah, <span className="font-bold text-[#1b5e20] dark:text-[#81c784]">penyiraman optimal</span> minggu ini karena disiram pas saat dibutuhkan
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#f2f4f2] dark:bg-[#2a302c] text-[#41493e] dark:text-[#c4e9c2] text-[11px] font-bold shrink-0">
          Optimum
        </span>
      </div>

      {/* Catatan Siram Terakhir Section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h3 className="text-[14.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
              Catatan Siram Terakhir
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] text-[11px] font-semibold">
              {logs.length} entri
            </span>
          </div>
          <button
            onClick={onViewAllLogs}
            className="text-xs font-bold text-[#1b5e20] dark:text-[#81c784] hover:underline flex items-center gap-1"
          >
            Lihat Semua
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 4 Items preview */}
        <div className="space-y-2 md:space-y-0 md:grid md:grid-cols-[repeat(auto-fit,minmax(260px,1fr))] md:gap-4">
          {recentLogs.map((log) => {
            const isManual = log.mode === 'Siram Sendiri';

            return (
              <div
                key={log.id}
                className="bg-white dark:bg-[#1e2220] rounded-2xl p-3 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isManual
                      ? 'bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167]'
                      : 'bg-[#c7ecc5] dark:bg-[#1b4322] text-[#1b5e20] dark:text-[#91d78a]'
                  }`}>
                    {isManual ? <Hand className="w-4 h-4" /> : <Droplets className="w-4 h-4" />}
                  </div>

                  <div>
                    <div className="text-xs font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                      {log.petakName} — {log.variety}
                    </div>
                    <div className="text-[11px] text-[#5a6167] dark:text-[#9aa399] flex items-center gap-1.5 mt-0.5">
                      <span>{log.shortDate}</span>
                      <span>•</span>
                      <span>{log.pattern} ({log.durationMinutes} menit)</span>
                    </div>
                  </div>
                </div>

                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  isManual
                    ? 'bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399]'
                    : 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]'
                }`}>
                  {log.mode === 'Otomatis' ? 'Otomatis' : 'Siram Sendiri'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
