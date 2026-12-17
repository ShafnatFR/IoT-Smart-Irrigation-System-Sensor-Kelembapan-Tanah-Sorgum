import React, { useState } from 'react';
import {
  ChevronDown,
  LayoutGrid,
  Minus,
  Plus,
  Play,
  Check,
  PlusCircle,
} from 'lucide-react';
import { PetakData } from '../../types';
import { isPetakTerhubung } from '../../utils/petaks';
import { AddDeviceForm } from '../AddDeviceForm';

interface WateringScreenProps {
  petaks: PetakData[];
  selectedPetakId: string;
  onSelectPetakId: (id: string) => void;
  onToggleAutoWatering: (id: string) => void;
  onChangeDryThreshold: (id: string, value: number) => void;
  onStartWatering: (petak: PetakData, durationMinutes: number) => void;
  onDeviceAdded: () => void;
}

// Ambang kering per lahan; fallback 30% untuk data contoh / petak lama.
const thresholdOf = (p: PetakData): number => p.dryThreshold ?? 30;

export const WateringScreen: React.FC<WateringScreenProps> = ({
  petaks,
  selectedPetakId,
  onSelectPetakId,
  onToggleAutoWatering,
  onChangeDryThreshold,
  onStartWatering,
  onDeviceAdded,
}) => {
  const currentPetak = petaks.find((p) => p.id === selectedPetakId) || petaks[1] || petaks[0];
  const [durationMinutes, setDurationMinutes] = useState<number>(15);
  // Teks input menit (boleh kosong saat diketik); durasi sah baru dipakai setelah valid 5-15.
  const [durationText, setDurationText] = useState<string>('15');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [addLahanOpen, setAddLahanOpen] = useState(false);

  const terhubung = isPetakTerhubung(currentPetak);
  const hasDryPetak = petaks.some((p) => isPetakTerhubung(p) && p.moisture < thresholdOf(p));
  const isCurrentDry = terhubung && currentPetak.moisture < thresholdOf(currentPetak);
  const threshold = thresholdOf(currentPetak);
  const setDuration = (n: number) => {
    const v = Math.min(15, Math.max(5, Math.round(n) || 5));
    setDurationMinutes(v);
    setDurationText(String(v));
  };
  const handleDecreaseDuration = () => setDuration(durationMinutes - 1);
  const handleIncreaseDuration = () => setDuration(durationMinutes + 1);
  const handleDurationTyped = (raw: string) => {
    setDurationText(raw.replace(/[^0-9]/g, '').slice(0, 2));
    const n = Number(raw);
    if (raw !== '' && Number.isInteger(n) && n >= 5 && n <= 15) setDurationMinutes(n);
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
                Pilih petak, lalu atur durasi di kiri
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
                !terhubung
                  ? 'border-[#c8d0cc] dark:border-[#3a423d] bg-[#f2f4f2] dark:bg-[#202422]'
                  : isCurrentDry
                    ? 'border-[#ff8a80] dark:border-[#b71c1c] ring-1 ring-[#ff8a80]/30'
                    : 'border-[#e0e0e0] dark:border-[#2c332e]'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  !terhubung
                    ? 'bg-[#e4e8e6] dark:bg-[#2c332e] text-[#8a939b]'
                    : isCurrentDry
                      ? 'bg-[#ffdad6] text-[#b71c1c]'
                      : 'bg-[#e8f5e9] text-[#1b5e20]'
                }`}>
                  <LayoutGrid className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[15px] font-bold ${terhubung ? 'text-[#1a1c1e] dark:text-[#eff1ef]' : 'text-[#6b7378] dark:text-[#9aa399]'}`}>
                      {currentPetak.name}{currentPetak.variety ? ' (' + currentPetak.variety + ')' : ''}
                    </span>
                    {!terhubung ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#e4e8e6] dark:bg-[#2c332e] text-[#6b7378] dark:text-[#9aa399] text-[10px] font-bold">
                        BELUM TERHUBUNG
                      </span>
                    ) : isCurrentDry ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#b71c1c] text-white text-[10px] font-bold">
                        BUTUH
                      </span>
                    ) : null}
                  </div>
                  <p className={`text-[12px] font-medium mt-0.5 ${
                    !terhubung
                      ? 'text-[#8a939b] dark:text-[#7f8a84]'
                      : isCurrentDry
                        ? 'text-[#b71c1c] dark:text-[#f87171]'
                        : 'text-[#5a6167] dark:text-[#9aa399]'
                  }`}>
                    {terhubung
                      ? `${currentPetak.moisture}% Kelembapan ${isCurrentDry ? '(Tanah Kering)' : '(Tanah Cukup)'}`
                      : 'Belum terhubung ke IoT (tanpa alat)'}
                  </p>
                </div>
              </div>
              <ChevronDown className={`w-5 h-5 text-[#5a6167] transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Dropdown Options */}
            {isDropdownOpen && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] shadow-xl z-20 overflow-hidden divide-y divide-[#f2f4f2] dark:divide-[#2c332e]">
                {petaks.map((petak) => {
                  const optTerhubung = isPetakTerhubung(petak);
                  return (
                  <button
                    key={petak.id}
                    onClick={() => {
                      onSelectPetakId(petak.id);
                      setIsDropdownOpen(false);
                    }}
                    className={`w-full p-3 text-left flex items-center justify-between hover:bg-[#f5f7f5] dark:hover:bg-[#252a27] transition-colors ${
                      !optTerhubung
                        ? 'bg-[#f2f4f2] dark:bg-[#202422]'
                        : petak.id === currentPetak.id
                          ? 'bg-[#f0fdf4] dark:bg-[#1b3d22]/50'
                          : ''
                    }`}
                  >
                    <div>
                      <div className={`font-bold text-xs ${optTerhubung ? 'text-[#1a1c1e] dark:text-[#eff1ef]' : 'text-[#6b7378] dark:text-[#9aa399]'}`}>
                        {petak.name}{petak.variety ? ' (' + petak.variety + ')' : ''}
                      </div>
                      <div className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">
                        {optTerhubung
                          ? `${petak.rows} • Kelembapan: ${petak.moisture}%`
                          : 'Belum terhubung ke IoT'}
                      </div>
                    </div>
                    {!optTerhubung ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#e4e8e6] dark:bg-[#2c332e] text-[#6b7378] dark:text-[#9aa399] text-[10px] font-bold">
                        Tanpa IoT
                      </span>
                    ) : petak.moisture < thresholdOf(petak) ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#ffdad6] text-[#b71c1c] text-[10px] font-bold">
                        Butuh Air
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#1b5e20] font-semibold">
                        Optimal
                      </span>
                    )}
                  </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Card list pilih petak — desktop saja */}
          <div className="hidden md:block space-y-2.5">
            {petaks.map((petak) => {
              const isSelected = petak.id === currentPetak.id;
              const petakTerhubung = isPetakTerhubung(petak);
              const isDry = petakTerhubung && petak.moisture < thresholdOf(petak);
              return (
                <button
                  key={petak.id}
                  onClick={() => onSelectPetakId(petak.id)}
                  aria-pressed={isSelected}
                  className={`lift w-full text-left rounded-2xl p-3.5 border-2 transition-all cursor-pointer ${
                    !petakTerhubung
                      ? isSelected
                        ? 'border-[#9aa399] dark:border-[#6b7378] bg-[#f2f4f2] dark:bg-[#202422] shadow-sm'
                        : 'border-[#e0e0e0] dark:border-[#2c332e] bg-[#f2f4f2] dark:bg-[#202422] hover:border-[#b8c0bc]'
                      : isSelected
                        ? 'border-[#1b5e20] dark:border-[#81c784] bg-[#f0fdf4] dark:bg-[#1b3d22]/40 shadow-sm'
                        : isDry
                          ? 'border-[#ff8a80] dark:border-[#b71c1c] bg-white dark:bg-[#1e2220] hover:border-[#b71c1c]'
                          : 'border-[#e0e0e0] dark:border-[#2c332e] bg-white dark:bg-[#1e2220] hover:border-[#a5d6a7]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      !petakTerhubung
                        ? 'bg-[#e4e8e6] dark:bg-[#2c332e] text-[#8a939b]'
                        : isDry
                          ? 'bg-[#ffdad6] text-[#b71c1c]'
                          : 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]'
                    }`}>
                      <LayoutGrid className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-[14px] font-bold truncate ${petakTerhubung ? 'text-[#1a1c1e] dark:text-[#eff1ef]' : 'text-[#6b7378] dark:text-[#9aa399]'}`}>
                          {petak.name}{petak.variety ? ' (' + petak.variety + ')' : ''}
                        </span>
                        {!petakTerhubung ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#e4e8e6] dark:bg-[#2c332e] text-[#6b7378] dark:text-[#9aa399] text-[10px] font-bold shrink-0">
                            BELUM TERHUBUNG
                          </span>
                        ) : isDry ? (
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
                            className={`h-1.5 rounded-full transition-all duration-500 ${!petakTerhubung ? 'bg-[#c8d0cc] dark:bg-[#3a423d]' : isDry ? 'bg-[#b71c1c]' : 'bg-[#1b5e20]'}`}
                            style={{ width: `${petakTerhubung ? Math.min(100, petak.moisture) : 0}%` }}
                          />
                        </div>
                        <span className={`text-[12px] font-extrabold shrink-0 ${!petakTerhubung ? 'text-[#8a939b]' : isDry ? 'text-[#b71c1c]' : 'text-[#1b5e20] dark:text-[#81c784]'}`}>
                          {petakTerhubung ? `${petak.moisture}%` : '\u2014'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-1">
                        {petakTerhubung ? petak.rows : 'Tanpa alat IoT — belum terkoneksi'}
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
          <div className="lift bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-[14.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] leading-snug">
                  Nyalakan Siram Otomatis {currentPetak.name}
                </h3>
                <p className="text-[12px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                  {currentPetak.variety ? 'Varietas ' + currentPetak.variety + ' ' : ''}(Masa Pertumbuhan)
                </p>
              </div>

              {/* Big Switch */}
              <button
                onClick={() => onToggleAutoWatering(currentPetak.id)}
                role="switch"
                aria-checked={currentPetak.autoWatering}
                aria-label={`Saklar Siram Otomatis ${currentPetak.name}`}
                className={`w-14 h-8 rounded-full p-1 transition-colors duration-200 ease-in-out cursor-pointer shrink-0 ${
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

            {/* Ambang kering per lahan — muncul saat siram otomatis aktif */}
            {currentPetak.autoWatering && (
              <div className="pt-3 border-t border-[#eef1ee] dark:border-[#2c332e] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                      Siram Otomatis Jika Kelembapan
                    </h4>
                    <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                      Alat menyiram saat kelembapan turun di bawah angka ini
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#ffdad6] text-[#b71c1c] text-xs font-extrabold shrink-0">
                    {threshold}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={threshold}
                  onChange={(e) => onChangeDryThreshold(currentPetak.id, Number(e.target.value))}
                  aria-label={`Ambang batas kelembapan kering untuk ${currentPetak.name} (persen)`}
                  className="w-full h-2 bg-[#eceeec] dark:bg-[#2c332e] rounded-lg appearance-none cursor-pointer accent-[#1b5e20]"
                />
                <div className="flex justify-between text-[11px] text-[#5a6167] dark:text-[#9aa399]">
                  <span>10% (sering)</span>
                  <span>35%</span>
                  <span>60% (jarang)</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ===== Kolom kiri (desktop) / bawah (HP): durasi ===== */}
        <div className="space-y-4 md:col-start-1 md:row-start-1">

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
                  aria-label="Kurangi 1 Menit"
                  className="w-7 h-7 rounded-lg bg-white dark:bg-[#1e2220] flex items-center justify-center text-[#1a1c1e] dark:text-[#eff1ef] shadow-xs hover:bg-[#e0e0e0]"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={5}
                  max={15}
                  step={1}
                  value={durationText}
                  onChange={(e) => handleDurationTyped(e.target.value)}
                  onBlur={() => setDurationText(String(durationMinutes))}
                  aria-label="Lama menyiram dalam menit"
                  className="w-12 text-center bg-transparent font-bold text-[#1b5e20] dark:text-[#81c784] text-sm outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <span className="text-xs font-normal text-[#5a6167] dark:text-[#9aa399] -ml-2">Mnt</span>
                <button
                  onClick={handleIncreaseDuration}
                  aria-label="Tambah 1 Menit"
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
                max={15}
                step={1}
                value={durationMinutes}
                onChange={(e) => setDuration(Number(e.target.value))}
                aria-label="Geser durasi penyiraman dalam menit"
                className="w-full h-2 bg-[#eceeec] dark:bg-[#2c332e] rounded-lg appearance-none cursor-pointer accent-[#1b5e20]"
              />
              <div className="flex justify-between text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-1.5">
                <span>5 mnt (cepat)</span>
                <span>10 mnt</span>
                <span>15 mnt (maks)</span>
              </div>
            </div>
          </div>

          {/* Tambah lahan langsung dari layar Siram (cukup nama; kartu abu-abu sampai IoT terhubung) */}
          <button
            type="button"
            onClick={() => setAddLahanOpen((v) => !v)}
            aria-expanded={addLahanOpen}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl border-2 border-dashed border-[#1b5e20] dark:border-[#81c784] text-[#1b5e20] dark:text-[#81c784] hover:bg-[#e8f5e9]/70 dark:hover:bg-[#1b3d22]/30 font-bold text-[12px] transition-all cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{addLahanOpen ? 'Tutup Form Lahan' : 'Tambah Lahan'}</span>
          </button>
          {addLahanOpen && <AddDeviceForm onDeviceAdded={onDeviceAdded} />}
        </div>
      </div>

      {/* Primary Action Button */}
      <button
        onClick={() => onStartWatering(currentPetak, durationMinutes)}
        disabled={!terhubung}
        className={`w-full h-14 md:h-16 rounded-xl font-bold text-[15px] md:text-base flex items-center justify-center gap-2 transition-all ${
          terhubung
            ? 'bg-gradient-to-r from-[#1b5e20] to-[#2e7d32] hover:from-[#102f15] hover:to-[#1b5e20] active:scale-[0.99] text-white shadow-md shadow-green-900/25'
            : 'bg-[#c8d0cc] dark:bg-[#383e39] text-[#6b7378] dark:text-[#9aa399] cursor-not-allowed'
        }`}
      >
        <Play className="w-4 h-4 fill-current" />
        <span>
          {terhubung
            ? `Mulai Siram ${currentPetak.name} (${durationMinutes} Menit)`
            : `IoT Belum Terpasang untuk ${currentPetak.name}`}
        </span>
      </button>

    </div>
  );
};
