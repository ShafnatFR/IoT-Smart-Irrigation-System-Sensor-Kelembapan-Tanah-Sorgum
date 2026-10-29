import React from 'react';
import { Radio, Droplets, History, Settings, ArrowLeft, Moon, Sun, RefreshCw, SlidersHorizontal, RotateCcw, X } from 'lucide-react';
import { TabType } from '../types';

interface HeaderProps {
  currentTab: TabType;
  showAllLogs: boolean;
  onBackFromAllLogs: () => void;
  fontSizePercent: number;
  onFontSizeChange: (val: number) => void;
  isFontSizeOpen: boolean;
  onToggleFontSize: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  showAllLogs,
  onBackFromAllLogs,
  fontSizePercent,
  onFontSizeChange,
  isFontSizeOpen,
  onToggleFontSize,
  darkMode,
  onToggleDarkMode,
  onRefresh,
  isRefreshing,
}) => {
  const getHeaderIcon = () => {
    if (showAllLogs) {
      return (
        <button
          onClick={onBackFromAllLogs}
          aria-label="Kembali ke Riwayat"
          className="w-10 h-10 rounded-xl bg-[#e8f5e9] dark:bg-[#1b3d22] flex items-center justify-center text-[#1b5e20] dark:text-[#81c784] hover:bg-[#c8e6c9] transition-colors"
        >
          <ArrowLeft className="w-5 h-5 stroke-[2.5]" />
        </button>
      );
    }

    let Icon = Radio;
    if (currentTab === 'siram') Icon = Droplets;
    if (currentTab === 'riwayat') Icon = History;
    if (currentTab === 'pengaturan') Icon = Settings;

    return (
      <div className="w-10 h-10 rounded-xl bg-[#e8f5e9] dark:bg-[#1b3d22] flex items-center justify-center text-[#1b5e20] dark:text-[#81c784]">
        <Icon className="w-5 h-5 stroke-[2.2]" />
      </div>
    );
  };

  const getTitle = () => {
    if (showAllLogs) {
      return (
        <div>
          <h1 className="text-[17px] md:text-lg font-bold text-[#1a1c1e] dark:text-[#eff1ef] leading-tight">
            Semua Catatan Siram
          </h1>
          <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] leading-tight">
            Pantau jadwal & riwayat air
          </p>
        </div>
      );
    }

    switch (currentTab) {
      case 'beranda':
        return (
          <h1 className="text-[19px] md:text-[22px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] tracking-normal">
            Kebun Saya
          </h1>
        );
      case 'siram':
        return (
          <h1 className="text-[19px] md:text-[22px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] tracking-normal">
            Siram & Jadwal
          </h1>
        );
      case 'riwayat':
        return (
          <h1 className="text-[19px] md:text-[22px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] tracking-normal">
            Catatan Siram Keb...
          </h1>
        );
      case 'pengaturan':
        return (
          <h1 className="text-[19px] md:text-[22px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] tracking-normal">
            Pengaturan Kebun
          </h1>
        );
    }
  };

  return (
    <div className="sticky top-0 z-30 flex flex-col transition-colors">
      <header className="bg-white/95 dark:bg-[#191c1b]/95 backdrop-blur-md border-b border-[#e0e0e0] dark:border-[#2c332e] px-4 md:px-6 py-3 md:py-4 flex items-center justify-between transition-colors">
        <div className="flex items-center gap-3">
          {getHeaderIcon()}
          {getTitle()}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Font scale slider toggle */}
          <button
            onClick={onToggleFontSize}
            aria-label={`Buka penggeser ukuran teks (sekarang: ${fontSizePercent}%)`}
            title={`Atur Ukuran Teks (Geser Kiri/Kanan: ${fontSizePercent}%)`}
            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs tracking-tight transition-all cursor-pointer ${
              isFontSizeOpen
                ? 'bg-[#1b5e20] text-white shadow-xs'
                : 'bg-[#f2f4f2] dark:bg-[#252a27] hover:bg-[#e4e7e4] text-[#41493e] dark:text-[#c4e9c2]'
            }`}
          >
            <span className="text-[12px]">a</span>
            <span className="text-[15px] font-extrabold -ml-0.5">A</span>
          </button>

          {/* Mode Terang / Gelap toggle */}
          <button
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Beralih ke Mode Terang (Light Mode)' : 'Beralih ke Mode Gelap (Dark Mode)'}
            title={darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              !darkMode
                ? 'bg-[#f2f4f2] text-[#41493e] hover:bg-[#e4e7e4]'
                : 'bg-[#252a27] text-amber-400 hover:bg-[#323935]'
            }`}
          >
            {darkMode ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-[#41493e]" />
            )}
          </button>

          {/* Refresh button */}
          <button
            onClick={onRefresh}
            aria-label="Segarkan Data Telemetri"
            title="Segarkan Data"
            className="w-9 h-9 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] hover:bg-[#e4e7e4] text-[#41493e] dark:text-[#c4e9c2] flex items-center justify-center transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#1b5e20]' : ''}`} />
          </button>
        </div>
      </header>

      {/* Interactive Horizontal Text Size Slider Bar (bisa digeser kanan dan kiri) */}
      {isFontSizeOpen && (
        <div className="bg-[#f0f7f0] dark:bg-[#1a231c] border-b border-[#c8e6c9] dark:border-[#27442a] px-4 py-2.5 shadow-sm animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#1b5e20] dark:text-[#81c784]" />
              <span className="text-[12px] font-bold text-[#1b5e20] dark:text-[#81c784]">
                Atur Ukuran Teks:
              </span>
              <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white dark:bg-[#253328] text-[#1b5e20] dark:text-[#81c784] border border-[#c8e6c9] dark:border-[#2f4f34]">
                {fontSizePercent}% {fontSizePercent === 100 ? '(Standar)' : fontSizePercent < 100 ? '(Kecil)' : fontSizePercent > 115 ? '(Sangat Besar)' : '(Besar)'}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {fontSizePercent !== 100 && (
                <button
                  onClick={() => onFontSizeChange(100)}
                  title="Kembalikan ke standar 100%"
                  className="px-2 py-0.5 rounded bg-white dark:bg-[#253328] border border-[#c8e6c9] dark:border-[#2f4f34] text-[10.5px] font-semibold text-[#5a6167] dark:text-[#9aa399] hover:text-[#1b5e20] flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Reset</span>
                </button>
              )}
              <button
                onClick={onToggleFontSize}
                aria-label="Tutup penggeser ukuran teks"
                className="w-6 h-6 rounded-md hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center text-[#5a6167] dark:text-[#9aa399] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Slider input control (geser ke kiri untuk mengecilkan, geser ke kanan untuk membesarkan) */}
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] select-none">
              A-
            </span>
            <div className="relative flex-1 flex items-center">
              <input
                type="range"
                min={85}
                max={130}
                step={5}
                value={fontSizePercent}
                onChange={(e) => onFontSizeChange(Number(e.target.value))}
                aria-label="Geser ke kiri atau kanan untuk mengubah ukuran font"
                className="w-full h-2 bg-[#d7e6d8] dark:bg-[#2d3f31] rounded-lg appearance-none cursor-ew-resize accent-[#1b5e20] dark:accent-[#81c784]"
              />
            </div>
            <span className="text-[14px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] select-none">
              A+
            </span>
          </div>

          <div className="flex justify-between items-center text-[10px] text-[#5a6167] dark:text-[#9aa399] pt-1 px-1">
            <span className="cursor-pointer hover:underline" onClick={() => onFontSizeChange(85)}>85% Kecil</span>
            <span className="cursor-pointer hover:underline" onClick={() => onFontSizeChange(100)}>100% Normal</span>
            <span className="cursor-pointer hover:underline" onClick={() => onFontSizeChange(115)}>115% Besar</span>
            <span className="cursor-pointer hover:underline" onClick={() => onFontSizeChange(130)}>130% Ekstra</span>
          </div>
        </div>
      )}
    </div>
  );
};
