import React from 'react';
import {
  Droplets,
  FileText,
  Home,
  Moon,
  Settings,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { TabType } from '../types';

interface DesktopSidebarProps {
  currentTab: TabType;
  showAllLogs: boolean;
  onSelectTab: (tab: TabType) => void;
  onShowAllLogs: () => void;
  urgentCount?: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  currentTab,
  showAllLogs,
  onSelectTab,
  onShowAllLogs,
  urgentCount = 0,
  darkMode,
  onToggleDarkMode,
}) => {
  const itemClass = (active: boolean) =>
    `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-bold transition-all cursor-pointer ${
      active
        ? 'bg-[#1b5e20] text-white shadow-xs'
        : 'text-[#41493e] dark:text-[#c4e9c2] hover:bg-[#edf1ed] dark:hover:bg-[#1e2220]'
    }`;

  return (
    <aside
      aria-label="Navigasi Tablet dan Desktop"
      className="hidden md:flex w-56 lg:w-64 shrink-0 flex-col gap-1 border-r border-[#e0e0e0] dark:border-[#202522] bg-white/70 dark:bg-[#121413]/70 p-4 lg:p-5 md:sticky md:top-0 md:h-screen"
    >
      <div className="px-1.5 pb-3">
        <p className="text-[15px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] leading-tight">
          Kebun Sorgum
        </p>
        <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
          Panel tablet & desktop
        </p>
      </div>

      <button
        onClick={() => onSelectTab('beranda')}
        className={itemClass(currentTab === 'beranda' && !showAllLogs)}
      >
        <Home className="w-5 h-5 shrink-0" />
        <span>Beranda</span>
      </button>

      <button
        onClick={() => onSelectTab('siram')}
        className={itemClass(currentTab === 'siram' && !showAllLogs)}
      >
        <Droplets className="w-5 h-5 shrink-0" />
        <span className="flex-1 text-left">Siram & Jadwal</span>
        {urgentCount > 0 && (
          <span className="min-w-5 h-5 px-1 rounded-full bg-[#b71c1c] text-white text-[10.5px] font-extrabold flex items-center justify-center">
            {urgentCount}
          </span>
        )}
      </button>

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

      <div className="mt-auto pt-4">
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
