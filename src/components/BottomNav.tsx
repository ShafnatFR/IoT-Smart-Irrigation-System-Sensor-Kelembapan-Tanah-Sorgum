import React from 'react';
import { Home, Droplets, History, Settings } from 'lucide-react';
import { TabType } from '../types';

interface BottomNavProps {
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
  urgentCount?: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentTab, onSelectTab, urgentCount = 0 }) => {
  const tabs = [
    {
      id: 'beranda' as TabType,
      label: 'Beranda',
      icon: Home,
    },
    {
      id: 'siram' as TabType,
      label: 'Siram & Jadwal',
      icon: Droplets,
      badge: urgentCount > 0 ? urgentCount : undefined,
    },
    {
      id: 'riwayat' as TabType,
      label: 'Riwayat',
      icon: History,
    },
    {
      id: 'pengaturan' as TabType,
      label: 'Pengaturan',
      icon: Settings,
    },
  ];

  return (
    <nav
      aria-label="Navigasi Utama"
      className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#191c1b]/95 backdrop-blur-md border-t border-[#e0e0e0] dark:border-[#2c332e] h-16 flex items-center justify-around px-2 max-w-md mx-auto"
    >
      {tabs.map((tab) => {
        const isActive = currentTab === tab.id;
        const Icon = tab.icon;

        return (
          <button
            key={tab.id}
            onClick={() => onSelectTab(tab.id)}
            role="tab"
            aria-selected={isActive}
            className={`relative flex flex-col items-center justify-center flex-1 py-1.5 transition-all select-none ${
              isActive
                ? 'text-[#1b5e20] dark:text-[#81c784] font-bold'
                : 'text-[#5a6167] dark:text-[#9aa399] hover:text-[#1b5e20] font-medium'
            }`}
          >
            <div className="relative">
              <Icon
                className={`w-5 h-5 transition-transform ${
                  isActive ? 'scale-110 stroke-[2.4]' : 'stroke-[1.8]'
                }`}
              />
              {tab.badge && (
                <span className="absolute -top-1 -right-2 w-2 h-2 rounded-full bg-[#b71c1c] ring-2 ring-white dark:ring-[#191c1b]" />
              )}
            </div>
            <span className="text-[11px] mt-1 tracking-tight leading-none">
              {tab.label}
            </span>
            {isActive && (
              <span className="absolute bottom-1 w-1 h-1 rounded-full bg-[#1b5e20] dark:bg-[#81c784]" />
            )}
          </button>
        );
      })}
    </nav>
  );
};
