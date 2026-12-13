import React from 'react';
import { Radio, Droplets, History, Settings, ArrowLeft, RefreshCw } from 'lucide-react';
import { TabType } from '../types';
import { AuthButton } from './AuthButton';

interface HeaderProps {
  currentTab: TabType;
  showAllLogs: boolean;
  onBackFromAllLogs: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  showAllLogs,
  onBackFromAllLogs,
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
    <div className="flex flex-col transition-colors">
      <header className="bg-white/95 dark:bg-[#191c1b]/95 backdrop-blur-md border-b border-[#e0e0e0] dark:border-[#2c332e] px-4 md:px-6 py-3 md:py-4 flex items-center justify-between transition-colors">
        <div className="flex items-center gap-3">
          {getHeaderIcon()}
          {getTitle()}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Refresh button */}
          <button
            onClick={onRefresh}
            aria-label="Segarkan Data Telemetri"
            title="Segarkan Data"
            className="w-9 h-9 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] hover:bg-[#e4e7e4] text-[#41493e] dark:text-[#c4e9c2] flex items-center justify-center transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#1b5e20]' : ''}`} />
          </button>

          {/* Masuk / profil user: paling kanan header */}
          <AuthButton />
        </div>
      </header>

    </div>
  );
};
