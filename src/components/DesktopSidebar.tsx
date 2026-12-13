import React from 'react';
import {
  Droplets,
  FileText,
  Home,
  Moon,
  Settings,
  Sprout,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { TabType } from '../types';
import { isTabVisible } from '../utils/slug';

interface DesktopSidebarProps {
  currentTab: TabType;
  showAllLogs: boolean;
  onSelectTab: (tab: TabType) => void;
  onShowAllLogs: () => void;
  urgentCount?: number;
  totalPetaks?: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  currentTab,
  showAllLogs,
  onSelectTab,
  onShowAllLogs,
  urgentCount = 0,
  totalPetaks = 3,
  darkMode,
  onToggleDarkMode,
}) => {
  const allOk = urgentCount === 0;

  const itemClass = (active: boolean) =>
    `group relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold transition-all cursor-pointer ${
      active
        ? 'bg-gradient-to-r from-[#1b5e20] to-[#2e7d32] text-white shadow-md shadow-green-900/25'
        : 'text-[#41493e] dark:text-[#c4e9c2] hover:bg-[#edf1ed] dark:hover:bg-[#1e2220]'
    }`;

  return (
    <aside
      aria-label="Navigasi Tablet dan Desktop"
      className="hidden md:flex w-60 lg:w-72 shrink-0 self-stretch flex-col gap-1 border-r border-[#e0e0e0] dark:border-[#202522] bg-white md:dark:bg-[#161816] p-4 lg:p-5 md:sticky md:top-0 md:h-screen md:max-h-screen md:overflow-y-auto"
    >
      {/* Brand */}
      <div className="flex items-center gap-3 px-1.5 pb-4">
        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#1b5e20] to-[#43a047] flex items-center justify-center text-white shadow-md shadow-green-900/25 shrink-0">
          <Sprout className="w-6 h-6" />
        </div>
        <div className="min-w-0">
          <p className="text-[15px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] leading-tight truncate">
            Kebun Saya
          </p>
          <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5 flex items-center gap-1.5">
            <span className="relative flex w-1.5 h-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-600" />
            </span>
            {allOk ? 'Semua sensor live' : `${urgentCount} petak perlu air`}
          </p>
        </div>
      </div>

      <p className="px-2 text-[10.5px] font-extrabold tracking-[0.12em] text-[#8c938b] dark:text-[#6b7470] uppercase">
        Menu Utama
      </p>

      <button
        onClick={() => onSelectTab('beranda')}
        className={itemClass(currentTab === 'beranda' && !showAllLogs)}
      >
        <Home className="w-5 h-5 shrink-0" />
        <span>Beranda</span>
      </button>

      {isTabVisible('siram') && (<button
        onClick={() => onSelectTab('siram')}
        className={itemClass(currentTab === 'siram' && !showAllLogs)}
      >
        <Droplets className="w-5 h-5 shrink-0" />
        <span className="flex-1 text-left">Siram & Jadwal</span>
        {urgentCount > 0 && (
          <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#ff5252] text-white text-[10.5px] font-extrabold flex items-center justify-center shadow-sm">
            {urgentCount}
          </span>
        )}
      </button>)}

      <button
        onClick={() => onSelectTab('riwayat')}
        className={itemClass(currentTab === 'riwayat' && !showAllLogs)}
      >
        <TrendingUp className="w-5 h-5 shrink-0" />
        <span>Grafik</span>
      </button>

      <button onClick={onShowAllLogs} className={itemClass(showAllLogs)}>
        <FileText className="w-5 h-5 shrink-0" />
        <span>Catatan</span>
      </button>

      <button
        onClick={() => onSelectTab('pengaturan')}
        className={itemClass(currentTab === 'pengaturan' && !showAllLogs)}
      >
        <Settings className="w-5 h-5 shrink-0" />
        <span>Pengaturan</span>
      </button>

      <div className="mt-auto pt-4 space-y-3">
        {/* Status ringkas */}
        <div className="rounded-2xl p-3.5 bg-[#f0f7f0] dark:bg-[#1a231c] border border-[#d9e8d9] dark:border-[#27442a]">
          <p className="text-[11px] font-bold text-[#1b5e20] dark:text-[#81c784]">
            {totalPetaks} Petak Terpantau
          </p>
          <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5 leading-snug">
            {allOk
              ? 'Kelembapan tanah semua petak aman.'
              : `${urgentCount} petak di bawah batas kering.`}
          </p>
        </div>

        <button
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-bold text-[#41493e] dark:text-[#c4e9c2] hover:bg-[#edf1ed] dark:hover:bg-[#1e2220] transition-all cursor-pointer"
        >
          {darkMode ? (
            <Sun className="w-5 h-5 text-amber-400 shrink-0" />
          ) : (
            <Moon className="w-5 h-5 shrink-0" />
          )}
          <span>{darkMode ? 'Mode Gelap' : 'Mode Terang'}</span>
        </button>
      </div>
    </aside>
  );
};
