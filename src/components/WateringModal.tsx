import React, { useState, useEffect } from 'react';
import {
  Droplets,
  CheckCircle,
  AlertOctagon,
  Minimize2,
  Maximize2,
  X,
  Play,
  Pause,
  Square,
} from 'lucide-react';
import { PetakData, WateringPattern } from '../types';

const MODES: WateringPattern[] = [
  'Mode Kabut (Mist / Embun)',
  'Mode Fokus / Lurus / Jet (Stream)',
  'Mode Menyebar / Melebar (Wide / Spread)',
  'Mode Rotasi 360 Derajat',
];

const shortMode = (m: WateringPattern) =>
  m.replace('Mode ', '').replace(' (Mist / Embun)', '').replace(' (Stream)', '').replace(' / Lurus / Jet', '').replace(' / Melebar (Wide / Spread)', '').replace(' Derajat', '°');

interface WateringModalProps {
  isOpen: boolean;
  isMinimized: boolean;
  onMinimize: () => void;
  onMaximize: () => void;
  onStopWatering: () => void;
  petak: PetakData;
  durationMinutes: number;
  pattern: WateringPattern;
  onCompleteWatering: (petakId: string, durationMinutes: number, pattern: WateringPattern) => void;
}

export const WateringModal: React.FC<WateringModalProps> = ({
  isOpen,
  isMinimized,
  onMinimize,
  onMaximize,
  onStopWatering,
  petak,
  durationMinutes,
  pattern,
  onCompleteWatering,
}) => {
  const [secondsRemaining, setSecondsRemaining] = useState(durationMinutes * 60);
  const [currentMoisture, setCurrentMoisture] = useState(petak.moisture);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activePattern, setActivePattern] = useState<WateringPattern>(pattern);
  const [flowRate, setFlowRate] = useState(2.1);

  useEffect(() => {
    if (!isOpen) {
      setSecondsRemaining(durationMinutes * 60);
      setCurrentMoisture(petak.moisture);
      setIsCompleted(false);
      setIsPaused(false);
      setActivePattern(pattern);
      return;
    }

    if (isPaused) return;

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setIsCompleted(true);
          return 0;
        }
        return prev - 1;
      });

      // Slowly increase simulated moisture towards ~38%
      setCurrentMoisture((prev) => {
        if (prev < 38) return Math.min(38, prev + 0.1);
        return prev;
      });

      // slight jitter in flow rate for realism
      setFlowRate((prev) => +(2.0 + Math.random() * 0.3).toFixed(1));
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, durationMinutes, petak.moisture, isPaused]);

  if (!isOpen) return null;

  const handleFinish = () => {
    onCompleteWatering(petak.id, durationMinutes, activePattern);
  };

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const timeFormatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const progressPercent = Math.min(
    100,
    Math.round(((durationMinutes * 60 - secondsRemaining) / (durationMinutes * 60)) * 100)
  );

  // 1. Minimized floating PIP banner (YouTube/Chrome style) with zero visual defects
  if (isMinimized) {
    return (
      <div className="mx-3 my-2 z-30 transition-all duration-200">
        <div
          onClick={onMaximize}
          className="w-full bg-[#14532d] dark:bg-[#0f3d20] text-white rounded-2xl shadow-lg border border-emerald-600/40 overflow-hidden cursor-pointer transition-all hover:bg-[#114726]"
        >
          <div className="p-2.5 flex items-center justify-between gap-2.5">
            {/* Left: animated icon without rogue overflow */}
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Droplets className="w-4 h-4 text-emerald-200 fill-emerald-200 animate-bounce" />
            </div>

            {/* Middle: text and time info */}
            <div className="flex-1 min-w-0 text-left">
              <div className="flex items-center gap-1.5">
                <span className="text-[12.5px] font-bold truncate leading-tight text-white">
                  {isCompleted ? 'Penyiraman Selesai' : `Menyiram ${petak.name}`}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-black/30 text-emerald-200 font-mono font-bold shrink-0">
                  {timeFormatted}
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/85 truncate leading-tight mt-0.5">
                {petak.variety} • {activePattern} • {Math.round(currentMoisture)}%
              </p>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
              {isCompleted ? (
                <button
                  onClick={handleFinish}
                  className="px-3 py-1.5 rounded-xl bg-white text-[#14532d] text-xs font-extrabold hover:bg-emerald-50 transition-colors shadow-xs cursor-pointer"
                >
                  Terapkan
                </button>
              ) : (
                <>
                  <button
                    onClick={onMaximize}
                    title="Perbesar Tampilan Siram"
                    aria-label="Perbesar Tampilan Siram"
                    className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-white" />
                  </button>
                  <button
                    onClick={onStopWatering}
                    title="Hentikan Penyiraman"
                    aria-label="Hentikan Penyiraman"
                    className="w-8 h-8 rounded-xl bg-[#b71c1c] hover:bg-red-700 flex items-center justify-center transition-colors shadow-xs cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 text-white fill-white" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Progress bar seamlessly embedded inside the card at the bottom */}
          <div className="w-full bg-[#0a2916] h-1.5 overflow-hidden">
            <div
              className="bg-emerald-400 h-full transition-all duration-500 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 2. Full Expanded Modal
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="bg-[#1b5e20] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
              <Droplets className="w-5 h-5 text-white animate-bounce" />
            </div>
            <div>
              <h3 className="font-bold text-[15px] leading-tight">
                {isCompleted ? 'Penyiraman Selesai!' : 'Mesin Air Menyiram...'}
              </h3>
              <p className="text-[12px] text-green-100">
                {petak.name} • {petak.variety}
              </p>
            </div>
          </div>

          {/* Minimize and Close controls */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={onMinimize}
              title="Kecilkan (Menempel di Atas)"
              aria-label="Kecilkan Jendela Penyiraman"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <Minimize2 className="w-4 h-4 text-white" />
            </button>
            <button
              onClick={onMinimize}
              title="Tutup & Kecilkan"
              aria-label="Tutup Jendela"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 text-center">
          {/* Animated Water Graphic */}
          <div className="relative w-28 h-28 mx-auto my-3 flex items-center justify-center">
            <div
              className={`absolute inset-0 rounded-full border-4 border-dashed border-[#1b5e20] ${
                isCompleted ? '' : 'animate-spin'
              }`}
              style={{ animationDuration: '8s' }}
            />
            <div
              className={`w-20 h-20 rounded-full ${
                isCompleted
                  ? 'bg-[#e8f5e9] dark:bg-[#1b3d22]'
                  : 'bg-[#e0f2fe] dark:bg-[#003c6e]'
              } flex flex-col items-center justify-center transition-colors`}
            >
              {isCompleted ? (
                <CheckCircle className="w-10 h-10 text-[#1b5e20] dark:text-[#81c784]" />
              ) : (
                <>
                  <Droplets className="w-8 h-8 text-[#0284c7] animate-pulse" />
                  <span className="text-[10px] font-bold text-[#0369a1] dark:text-[#7dd3fc] mt-1">
                    {shortMode(activePattern)}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Time & Progress */}
          {!isCompleted ? (
            <>
              <div className="text-3xl font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] tracking-tight font-mono">
                {timeFormatted}
              </div>
              <p className="text-xs text-[#5a6167] dark:text-[#9aa399] mt-1">
                Sisa waktu penyiraman petak kebun
              </p>

              {/* Progress Bar */}
              <div className="w-full bg-[#eceeec] dark:bg-[#2a302c] rounded-full h-2.5 my-3 overflow-hidden">
                <div
                  className={`h-2.5 rounded-full transition-all duration-500 ease-out ${isPaused ? 'bg-amber-500' : 'bg-[#1b5e20]'}`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Play/Pause + pilih mode */}
              <div className="flex items-center justify-center gap-2 my-3">
                <button
                  onClick={() => setIsPaused((p) => !p)}
                  aria-label={isPaused ? 'Lanjutkan penyiraman' : 'Jeda penyiraman'}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md ${
                    isPaused
                      ? 'bg-[#1b5e20] hover:bg-[#102f15] text-white'
                      : 'bg-amber-500 hover:bg-amber-600 text-white'
                  }`}
                >
                  {isPaused ? (
                    <Play className="w-5 h-5 fill-white text-white" />
                  ) : (
                    <Pause className="w-5 h-5 fill-white text-white" />
                  )}
                </button>
                <span className="text-xs font-bold text-[#41493e] dark:text-[#c4e9c2]">
                  {isPaused ? 'Dijeda — ketuk play untuk lanjut' : 'Menyiram — ketuk pause untuk jeda'}
                </span>
              </div>

              {/* Pilihan mode saat berjalan */}
              <div className="text-left">
                <p className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] mb-1.5 px-1">
                  Ganti Mode Saat Menyiram
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {MODES.map((m) => {
                    const active = activePattern === m;
                    return (
                      <button
                        key={m}
                        onClick={() => setActivePattern(m)}
                        className={`px-2.5 py-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer border ${
                          active
                            ? 'bg-[#1b5e20] text-white border-[#1b5e20]'
                            : 'bg-white dark:bg-[#252a27] text-[#41493e] dark:text-[#c4e9c2] border-[#e0e0e0] dark:border-[#2c332e] hover:border-[#1b5e20]'
                        }`}
                      >
                        {shortMode(m)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Telemetry live cards */}
              <div className="grid grid-cols-2 gap-2 my-4 text-left">
                <div className="p-2.5 rounded-xl bg-[#f5f7f5] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e]">
                  <span className="text-[11px] text-[#5a6167] dark:text-[#9aa399] block">
                    Kelembapan Tanah
                  </span>
                  <span className="text-[15px] font-bold text-[#1b5e20] dark:text-[#81c784]">
                    {Math.round(currentMoisture)}%
                  </span>
                  <span className="text-[10px] text-green-700 dark:text-green-400 block">
                    +{(currentMoisture - petak.moisture).toFixed(1)}% naik
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-[#f5f7f5] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e]">
                  <span className="text-[11px] text-[#5a6167] dark:text-[#9aa399] block">
                    Debit Air Pompa
                  </span>
                  <span className="text-[15px] font-bold text-[#0369a1] dark:text-[#7dd3fc]">
                    {flowRate} L/mnt
                  </span>
                  <span className="text-[10px] text-blue-700 dark:text-blue-400 block">
                    Tekanan 2.4 Bar
                  </span>
                </div>
              </div>

              {/* Action Buttons: Button Selesai Cepat removed per request, only Stop and Minimize */}
              <div className="space-y-2 mt-4">
                <button
                  onClick={onMinimize}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784] hover:bg-[#c8e6c9] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Minimize2 className="w-4 h-4" />
                  Kecilkan (Menempel di Atas Halaman)
                </button>

                <button
                  onClick={onStopWatering}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#ffdad6] text-[#b71c1c] hover:bg-[#ffcdd2] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <AlertOctagon className="w-4 h-4" />
                  Hentikan Siram Sekarang (Darurat)
                </button>
              </div>
            </>
          ) : (
            <div className="my-4">
              <div className="p-3 bg-[#e8f5e9] dark:bg-[#1b3d22] border border-[#a5d6a7] dark:border-[#2e7d32] rounded-xl text-left mb-4">
                <p className="text-xs font-bold text-[#1b5e20] dark:text-[#81c784]">
                  ✓ Tanah Berhasil Disiram Sempurna
                </p>
                <p className="text-[11px] text-[#2e4e31] dark:text-[#c7ecc5] mt-0.5">
                  Kelembapan tanah meningkat ke <strong>38%</strong> (Kondisi: Aman & Cukup Air). Catatan penyiraman telah ditambahkan ke riwayat kebun.
                </p>
              </div>

              <button
                onClick={handleFinish}
                className="w-full h-12 rounded-xl bg-[#1b5e20] text-white font-bold text-sm hover:bg-[#102f15] transition-colors cursor-pointer"
              >
                Tutup & Terapkan Status
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
