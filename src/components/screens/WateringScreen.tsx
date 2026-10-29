import React, { useState } from 'react';
import {
  ChevronDown,
  LayoutGrid,
  Droplets,
  CloudFog,
  Crosshair,
  ShowerHead,
  RotateCw,
  Minus,
  Plus,
  Play,
  Check,
  Info,
  Sparkles,
  X,
} from 'lucide-react';
import { PetakData, WateringPattern } from '../../types';

// Rekomendasi pola berdasar kelembapan tanah petak terpilih:
// - <30% (kering): butuh curahan deras & cepat → Fokus/Jet
// - 30–40% (cukup): jaga lembut merata → Kabut
// - >40% (segar): cukup percik merata ringan → Menyebar
export function getRecommendedPattern(moisture: number): {
  pattern: WateringPattern;
  title: string;
  reason: string;
} {
  if (moisture < 30) {
    return {
      pattern: 'Mode Fokus / Lurus / Jet (Stream)',
      title: 'Mode Fokus / Jet',
      reason: `Tanah kering (${moisture}%) — butuh curahan deras agar cepat basah.`,
    };
  }
  if (moisture <= 40) {
    return {
      pattern: 'Mode Kabut (Mist / Embun)',
      title: 'Mode Kabut',
      reason: `Kelembapan cukup (${moisture}%) — kabut halus menjaga tanah tetap lembap tanpa becek.`,
    };
  }
  return {
    pattern: 'Mode Menyebar / Melebar (Wide / Spread)',
    title: 'Mode Menyebar',
    reason: `Tanah masih segar (${moisture}%) — sebaran lebar ringan cukup untuk menjaga merata.`,
  };
}

interface WateringScreenProps {
  petaks: PetakData[];
  selectedPetakId: string;
  onSelectPetakId: (id: string) => void;
  onToggleAutoWatering: (id: string) => void;
  onStartWatering: (petak: PetakData, durationMinutes: number, pattern: WateringPattern) => void;
}

export const WateringScreen: React.FC<WateringScreenProps> = ({
  petaks,
  selectedPetakId,
  onSelectPetakId,
  onToggleAutoWatering,
  onStartWatering,
}) => {
  const currentPetak = petaks.find((p) => p.id === selectedPetakId) || petaks[1] || petaks[0];
  const [selectedPattern, setSelectedPattern] = useState<WateringPattern>('Mode Kabut (Mist / Embun)');
  const [durationMinutes, setDurationMinutes] = useState<number>(15);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [infoPattern, setInfoPattern] = useState<{
    id: WateringPattern;
    title: string;
    subtitle: string;
    description: string;
    icon: React.ElementType;
  } | null>(null);

  const hasDryPetak = petaks.some((p) => p.moisture < 30);
  const isCurrentDry = currentPetak.moisture < 30;

  const patterns: {
    id: WateringPattern;
    title: string;
    subtitle: string;
    description: string;
    icon: React.ElementType;
  }[] = [
    {
      id: 'Mode Kabut (Mist / Embun)',
      title: 'Mode Kabut',
      subtitle: 'Mist / Embun',
      description: 'Menghasilkan butiran air yang sangat halus seperti kabut. Cocok untuk menyiram tanaman muda, bibit, atau tanaman hias sensitif agar daunnya tidak rusak.',
      icon: CloudFog,
    },
    {
      id: 'Mode Fokus / Lurus / Jet (Stream)',
      title: 'Mode Fokus / Jet',
      subtitle: 'Lurus / Stream',
      description: 'Menghasilkan semprotan air yang terpusat, kuat, dan lurus. Cocok untuk menjangkau jarak yang lebih jauh, pembersihan taman, atau tanaman butuh curahan deras.',
      icon: Crosshair,
    },
    {
      id: 'Mode Menyebar / Melebar (Wide / Spread)',
      title: 'Mode Menyebar',
      subtitle: 'Wide / Spread',
      description: 'Menghasilkan sebaran air yang lebih luas untuk membasahi area permukaan tanah atau rumpun tanaman secara menyeluruh.',
      icon: ShowerHead,
    },
    {
      id: 'Mode Rotasi 360 Derajat',
      title: 'Mode Rotasi 360°',
      subtitle: 'Sprinkler Putar',
      description: 'Menyemprotkan air secara berputar otomatis ke segala arah untuk mencakup area halaman yang luas.',
      icon: RotateCw,
    },
  ];

  const handleDecreaseDuration = () => {
    setDurationMinutes((prev) => Math.max(5, prev - 5));
  };

  const handleIncreaseDuration = () => {
    setDurationMinutes((prev) => Math.min(60, prev + 5));
  };

  return (
    <div className="space-y-4 pb-20 md:pb-6 pt-1 md:pt-2">
      {/* Top Section Header — HP saja (desktop pakai judul kolom kanan) */}
      <div className="flex items-center justify-between px-1 md:hidden">
        <label htmlFor="petak-dropdown-btn" className="text-xs font-semibold text-[#5a6167] dark:text-[#9aa399]">
          Pilih Petak Kebun
        </label>
        {hasDryPetak && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ffdad6] dark:bg-[#5c1d1d] text-[#b71c1c] dark:text-[#ffb4ab] text-[11px] font-semibold">
            <span className="w-2 h-2 rounded-full bg-[#b71c1c] dark:bg-[#ef4444] animate-ping" />
            <span>Ada petak yang haus</span>
          </div>
        )}
      </div>

      <div className="md:grid md:grid-cols-2 md:gap-5 md:items-start space-y-4 md:space-y-0">
        {/* ===== Kolom kanan (desktop) / atas (HP): pilih petak + otomatis ===== */}
        <div className="space-y-4 md:col-start-2 md:row-start-1">
          {/* Judul kolom kanan — desktop saja */}
          <div className="hidden md:flex items-center justify-between px-1">
            <div>
              <h3 className="text-[15px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef]">
                Siram & Jadwal Penyiraman
              </h3>
              <p className="text-[12px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                Pilih petak, lalu atur pola dan durasi di kiri
              </p>
            </div>
            {hasDryPetak && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ffdad6] dark:bg-[#5c1d1d] text-[#b71c1c] dark:text-[#ffb4ab] text-[11px] font-semibold shrink-0">
                <span className="w-2 h-2 rounded-full bg-[#b71c1c] dark:bg-[#ef4444] animate-ping" />
                <span>Ada petak yang haus</span>
              </div>
            )}
          </div>

          {/* Dropdown pilih petak — HP saja */}
          <div className="relative md:hidden">
            <button
              id="petak-dropdown-btn"
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              aria-expanded={isDropdownOpen}
              aria-label="Pilih petak kebun yang ingin dikontrol"
              className={`w-full bg-white dark:bg-[#1e2220] rounded-2xl p-3.5 border transition-all text-left flex items-center justify-between shadow-xs ${
                isCurrentDry
                  ? 'border-[#ff8a80] dark:border-[#b71c1c] ring-1 ring-[#ff8a80]/30'
                  : 'border-[#e0e0e0] dark:border-[#2c332e]'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  isCurrentDry ? 'bg-[#ffdad6] text-[#b71c1c]' : 'bg-[#e8f5e9] text-[#1b5e20]'
                }`}>
                  <LayoutGrid className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                      {currentPetak.name} ({currentPetak.variety})
                    </span>
                    {isCurrentDry && (
                      <span className="px-2 py-0.5 rounded-full bg-[#b71c1c] text-white text-[10px] font-bold">
                        BUTUH
                      </span>
                    )}
                  </div>
                  <p className={`text-[12px] font-medium mt-0.5 ${
                    isCurrentDry ? 'text-[#b71c1c] dark:text-[#f87171]' : 'text-[#5a6167] dark:text-[#9aa399]'
                  }`}>
                    {currentPetak.moisture}% Kelembapan {isCurrentDry ? '(Tanah Kering)' : '(Tanah Cukup)'}
                  </p>
                </div>
              </div>
              <ChevronDown className={`w-5 h-5 text-[#5a6167] transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Dropdown Options */}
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
                    <div>
                      <div className="font-bold text-xs text-[#1a1c1e] dark:text-[#eff1ef]">
                        {petak.name} ({petak.variety})
                      </div>
                      <div className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">
                        {petak.rows} • Kelembapan: {petak.moisture}%
                      </div>
                    </div>
                    {petak.moisture < 30 ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#ffdad6] text-[#b71c1c] text-[10px] font-bold">
                        Butuh Air
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#1b5e20] font-semibold">
                        Optimal
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Card list pilih petak — desktop saja */}
          <div className="hidden md:block space-y-2.5">
            {petaks.map((petak) => {
              const isSelected = petak.id === currentPetak.id;
              const isDry = petak.moisture < 30;
              return (
                <button
                  key={petak.id}
                  onClick={() => onSelectPetakId(petak.id)}
                  aria-pressed={isSelected}
                  className={`lift w-full text-left rounded-2xl p-3.5 border-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#1b5e20] dark:border-[#81c784] bg-[#f0fdf4] dark:bg-[#1b3d22]/40 shadow-sm'
                      : isDry
                        ? 'border-[#ff8a80] dark:border-[#b71c1c] bg-white dark:bg-[#1e2220] hover:border-[#b71c1c]'
                        : 'border-[#e0e0e0] dark:border-[#2c332e] bg-white dark:bg-[#1e2220] hover:border-[#a5d6a7]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isDry ? 'bg-[#ffdad6] text-[#b71c1c]' : 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]'
                    }`}>
                      <LayoutGrid className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] truncate">
                          {petak.name} ({petak.variety})
                        </span>
                        {isDry ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#b71c1c] text-white text-[10px] font-bold shrink-0">
                            BUTUH AIR
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#1b5e20] dark:text-[#81c784] font-semibold shrink-0">
                            Optimal
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5">
                        <div className="flex-1 bg-[#eef1ee] dark:bg-[#2c332e] rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-1.5 rounded-full transition-all duration-500 ${isDry ? 'bg-[#b71c1c]' : 'bg-[#1b5e20]'}`}
                            style={{ width: `${Math.min(100, petak.moisture)}%` }}
                          />
                        </div>
                        <span className={`text-[12px] font-extrabold shrink-0 ${isDry ? 'text-[#b71c1c]' : 'text-[#1b5e20] dark:text-[#81c784]'}`}>
                          {petak.moisture}%
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-1">
                        {petak.rows}
                      </p>
                    </div>
                    {isSelected && (
                      <div className="w-6 h-6 rounded-full bg-[#1b5e20] dark:bg-[#81c784] text-white dark:text-[#191c1b] flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4 stroke-[3]" />
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Auto Watering Card with Switch */}
          <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs flex items-center justify-between">
            <div>
              <h3 className="text-[14.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] leading-snug">
                Nyalakan Siram Otomatis {currentPetak.name}
              </h3>
              <p className="text-[12px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                Varietas {currentPetak.variety.replace('Sorgum ', '')} (Masa Pertumbuhan)
              </p>
            </div>

            {/* Big Switch */}
            <button
              onClick={() => onToggleAutoWatering(currentPetak.id)}
              role="switch"
              aria-checked={currentPetak.autoWatering}
              aria-label={`Saklar Siram Otomatis ${currentPetak.name}`}
              className={`w-14 h-8 rounded-full p-1 transition-colors duration-200 ease-in-out cursor-pointer ${
                currentPetak.autoWatering ? 'bg-[#1b5e20]' : 'bg-[#e0e0e0] dark:bg-[#383e39]'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out ${
                  currentPetak.autoWatering ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* ===== Kolom kiri (desktop) / bawah (HP): pola siram + durasi ===== */}
        <div className="space-y-4 md:col-start-1 md:row-start-1">
          {/* Pola Siram Tanaman */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[14px] md:text-[15px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                Pola Siram Tanaman
              </h3>
              <span className="text-xs text-[#5a6167] dark:text-[#9aa399]">
                Pilih cara semprot
              </span>
            </div>

            {/* Banner rekomendasi pola berdasar kelembapan petak terpilih */}
            {(() => {
              const rec = getRecommendedPattern(currentPetak.moisture);
              const alreadySelected = selectedPattern === rec.pattern;
              return (
                <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#f0f7f0] dark:bg-[#1a231c] border border-[#c8e6c9] dark:border-[#2f4f34]">
                  <div className="w-8 h-8 rounded-xl bg-[#1b5e20] dark:bg-[#81c784] text-white dark:text-[#191c1b] flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs md:text-[13px] text-[#1a1c1e] dark:text-[#eff1ef] leading-snug">
                      <span className="font-bold">Rekomendasi {currentPetak.name}: {rec.title}.</span>{' '}
                      {rec.reason}
                    </p>
                    {!alreadySelected && (
                      <button
                        onClick={() => setSelectedPattern(rec.pattern)}
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b5e20] hover:bg-[#102f15] text-white text-[11.5px] md:text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        <span>Pakai {rec.title}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-2 md:grid-cols-2 gap-2.5 md:gap-3">
              {patterns.map((pat) => {
                const isSelected = selectedPattern === pat.id;
                const Icon = pat.icon;

                return (
                  <button
                    key={pat.id}
                    onClick={() => setSelectedPattern(pat.id)}
                    className={`lift relative p-3.5 rounded-2xl text-left border transition-all shadow-xs cursor-pointer ${
                      isSelected
                        ? 'border-2 border-[#1b5e20] dark:border-[#81c784] bg-white dark:bg-[#1e2220]'
                        : 'border-[#e0e0e0] dark:border-[#2c332e] bg-white dark:bg-[#1e2220] hover:border-[#b0bec5]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                          isSelected
                            ? 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]'
                            : 'bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399]'
                        }`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] leading-tight">
                            {pat.title}
                          </div>
                          <div className="text-[10.5px] font-semibold text-[#1b5e20] dark:text-[#81c784] mt-0.5">
                            {pat.subtitle}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInfoPattern(pat);
                          }}
                          aria-label={`Info ${pat.title}`}
                          className="w-6 h-6 rounded-full bg-[#f2f4f2] dark:bg-[#252a27] hover:bg-[#e8f5e9] dark:hover:bg-[#1b3d22] text-[#5a6167] dark:text-[#9aa399] hover:text-[#1b5e20] dark:hover:text-[#81c784] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-[#1b5e20] dark:bg-[#81c784] text-white dark:text-[#191c1b] flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lama Menyiram Card */}
          <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-[14px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                  Lama Menyiram
                </h4>
                <p className="text-[12px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                  Cukup untuk membasahi tanah
                </p>
              </div>

              {/* Stepper */}
              <div className="flex items-center gap-2 bg-[#f2f4f2] dark:bg-[#252a27] p-1.5 rounded-xl border border-[#e0e0e0] dark:border-[#2c332e]">
                <button
                  onClick={handleDecreaseDuration}
                  aria-label="Kurangi 5 Menit"
                  className="w-7 h-7 rounded-lg bg-white dark:bg-[#1e2220] flex items-center justify-center text-[#1a1c1e] dark:text-[#eff1ef] shadow-xs hover:bg-[#e0e0e0]"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <div className="px-2 font-bold text-[#1b5e20] dark:text-[#81c784] text-sm whitespace-nowrap">
                  {durationMinutes} <span className="text-xs font-normal text-[#5a6167] dark:text-[#9aa399]">Mnt</span>
                </div>
                <button
                  onClick={handleIncreaseDuration}
                  aria-label="Tambah 5 Menit"
                  className="w-7 h-7 rounded-lg bg-white dark:bg-[#1e2220] flex items-center justify-center text-[#1a1c1e] dark:text-[#eff1ef] shadow-xs hover:bg-[#e0e0e0]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Range Slider */}
            <div className="pt-2">
              <input
                type="range"
                min={5}
                max={60}
                step={5}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                aria-label="Geser durasi penyiraman dalam menit"
                className="w-full h-2 bg-[#eceeec] dark:bg-[#2c332e] rounded-lg appearance-none cursor-pointer accent-[#1b5e20]"
              />
              <div className="flex justify-between text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-1.5">
                <span>5 mnt (cepat)</span>
                <span>30 mnt</span>
                <span>60 mnt (lama)</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Action Button */}
      <button
        onClick={() => onStartWatering(currentPetak, durationMinutes, selectedPattern)}
        className="w-full h-14 md:h-16 rounded-xl bg-gradient-to-r from-[#1b5e20] to-[#2e7d32] hover:from-[#102f15] hover:to-[#1b5e20] active:scale-[0.99] text-white font-bold text-[15px] md:text-base flex items-center justify-center gap-2 shadow-md shadow-green-900/25 transition-all"
      >
        <Play className="w-4 h-4 fill-white text-white" />
        <span>Mulai Siram {currentPetak.name} ({durationMinutes} Menit)</span>
      </button>

      {/* Modal info pola siram */}
      {infoPattern && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setInfoPattern(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 p-4 border-b border-[#f0f2f0] dark:border-[#2c332e]">
              <div className="w-10 h-10 rounded-xl bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784] flex items-center justify-center shrink-0">
                <infoPattern.icon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-[15px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                  {infoPattern.title}
                </h3>
                <p className="text-xs font-semibold text-[#1b5e20] dark:text-[#81c784]">
                  {infoPattern.subtitle}
                </p>
              </div>
              <button
                onClick={() => setInfoPattern(null)}
                aria-label="Tutup info pola"
                className="w-8 h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center text-[#5a6167] dark:text-[#9aa399] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-[13px] text-[#41493e] dark:text-[#c4e9c2] leading-relaxed">
                {infoPattern.description}
              </p>
              <button
                onClick={() => {
                  setSelectedPattern(infoPattern.id);
                  setInfoPattern(null);
                }}
                className="w-full h-11 rounded-xl bg-[#1b5e20] hover:bg-[#102f15] text-white font-bold text-sm transition-colors cursor-pointer"
              >
                Pakai {infoPattern.title}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
