import React from 'react';
import { Radio, Droplets, History, Settings, ArrowLeft, Moon, Sun, RefreshCw, Layers } from 'lucide-react';
import { TabType } from '../types';

interface HeaderProps {
  currentTab: TabType;
  showAllLogs: boolean;
  onBackFromAllLogs: () => void;
  fontScale: 'normal' | 'large' | 'xlarge';
  onToggleFontScale: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  showAllLogs,
  onBackFromAllLogs,
  fontScale,
  onToggleFontScale,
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
          <h1 className="text-[17px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] leading-tight">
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
          <h1 className="text-[19px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] tracking-normal">
            Kebun Saya
          </h1>
        );
      case 'siram':
        return (
          <h1 className="text-[19px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] tracking-normal">
            Siram & Jadwal
          </h1>
        );
      case 'riwayat':
        return (
          <h1 className="text-[19px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] tracking-normal">
            Catatan Siram Keb...
          </h1>
        );
      case 'pengaturan':
        return (
          <h1 className="text-[19px] font-bold text-[#1a1c1e] dark:text-[#eff1ef] tracking-normal">
            Pengaturan Kebun
          </h1>
        );
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#191c1b]/95 backdrop-blur-md border-b border-[#e0e0e0] dark:border-[#2c332e] px-4 py-3 flex items-center justify-between transition-colors">
      <div className="flex items-center gap-3">
        {getHeaderIcon()}
        {getTitle()}
      </div>

      <div className="flex items-center gap-1.5">
        {/* Font scale toggle */}
        <button
          onClick={onToggleFontScale}
          aria-label={`Ubah ukuran font (sekarang: ${fontScale})`}
          title={`Ukuran Font: ${fontScale}`}
          className="w-9 h-9 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] hover:bg-[#e4e7e4] text-[#41493e] dark:text-[#c4e9c2] flex items-center justify-center font-bold text-xs tracking-tight transition-colors"
        >
          <span className="text-[13px]">a</span>
          <span className="text-[15px] font-extrabold -ml-0.5">A</span>
        </button>

        {/* Mode Terang / Gelap toggle */}
        <button
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Beralih ke Mode Terang (Light Mode)' : 'Beralih ke Mode Gelap (Dark Mode)'}
          title={darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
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
          className="w-9 h-9 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] hover:bg-[#e4e7e4] text-[#41493e] dark:text-[#c4e9c2] flex items-center justify-center transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#1b5e20]' : ''}`} />
        </button>
      </div>
    </header>
  );
};
