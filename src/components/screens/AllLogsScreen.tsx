import React, { useState } from 'react';
import {
  CheckCircle,
  Download,
  Calendar,
  Zap,
  Hand,
  Clock,
  Droplets,
  Share2,
} from 'lucide-react';
import { WaterLogEntry } from '../../types';

interface AllLogsScreenProps {
  logs: WaterLogEntry[];
  onExport: () => void;
  onShareWhatsApp: () => void;
}

export const AllLogsScreen: React.FC<AllLogsScreenProps> = ({
  logs,
  onExport,
  onShareWhatsApp,
}) => {
  const [petakFilter, setPetakFilter] = useState<string>('Semua Petak');
  const [timeFilter, setTimeFilter] = useState<'Bulan Ini' | 'Bulan Lalu' | 'Pilih Tanggal'>('Bulan Ini');
  const [modeFilter, setModeFilter] = useState<'Semua' | 'Otomatis' | 'Siram Sendiri'>('Semua');

  // Filter logic
  const filteredLogs = logs.filter((log) => {
    if (petakFilter !== 'Semua Petak' && !log.petakName.includes(petakFilter)) {
      return false;
    }
    if (modeFilter !== 'Semua' && log.mode !== modeFilter) {
      return false;
    }
    return true;
  });

  // Group by dateGroup
  const groupedLogs = filteredLogs.reduce((acc, log) => {
    if (!acc[log.dateGroup]) {
      acc[log.dateGroup] = [];
    }
    acc[log.dateGroup].push(log);
    return acc;
  }, {} as Record<string, WaterLogEntry[]>);

  return (
    <div className="space-y-4 md:space-y-6 pb-20 md:pb-6 pt-1 md:pt-2">
      {/* Filter Card */}
      <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-3.5">
        {/* Pilih Petak Kebun */}
        <div>
          <label className="text-[11px] font-semibold text-[#5a6167] dark:text-[#9aa399] block mb-1">
            Pilih Petak Kebun
          </label>
          <select
            value={petakFilter}
            onChange={(e) => setPetakFilter(e.target.value)}
            className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-bold text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
          >
            <option value="Semua Petak">Semua Petak</option>
            <option value="Petak A">Petak A (Sorgum Kawali)</option>
            <option value="Petak B">Petak B (Sorgum Numbu)</option>
            <option value="Petak C">Petak C (Sorgum Bioguma)</option>
          </select>
        </div>

        {/* Waktu Siram */}
        <div>
          <label className="text-[11px] font-semibold text-[#5a6167] dark:text-[#9aa399] block mb-1">
            Waktu Siram
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => setTimeFilter('Bulan Ini')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                timeFilter === 'Bulan Ini'
                  ? 'bg-[#1b5e20] text-white'
                  : 'bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399]'
              }`}
            >
              Bulan Ini
            </button>
            <button
              onClick={() => setTimeFilter('Bulan Lalu')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                timeFilter === 'Bulan Lalu'
                  ? 'bg-[#1b5e20] text-white'
                  : 'bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399]'
              }`}
            >
              Bulan Lalu
            </button>
            <button
              onClick={() => setTimeFilter('Pilih Tanggal')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1 transition-all ${
                timeFilter === 'Pilih Tanggal'
                  ? 'bg-[#1b5e20] text-white'
                  : 'bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Pilih Tanggal</span>
            </button>
          </div>
        </div>

        {/* Cara Penyiraman */}
        <div>
          <label className="text-[11px] font-semibold text-[#5a6167] dark:text-[#9aa399] block mb-1">
            Cara Penyiraman
          </label>
          <div className="flex bg-[#f2f4f2] dark:bg-[#252a27] p-1 rounded-xl gap-1">
            {(['Semua', 'Otomatis', 'Siram Sendiri'] as const).map((mode) => {
              const isActive = modeFilter === mode;
              return (
                <button
                  key={mode}
                  onClick={() => setModeFilter(mode)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-white dark:bg-[#1e2220] text-[#1b5e20] dark:text-[#81c784] shadow-xs'
                      : 'text-[#5a6167] dark:text-[#9aa399]'
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Laporan Ringkas Summary Card */}
      <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#e8f5e9] dark:bg-[#1b3d22] flex items-center justify-center shrink-0">
            <CheckCircle className="w-6 h-6 text-[#1b5e20] dark:text-[#81c784]" />
          </div>
          <div>
            <span className="text-[11px] text-[#5a6167] dark:text-[#9aa399] font-medium block">
              Laporan Ringkas
            </span>
            <h3 className="text-[15px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] leading-tight">
              Total 18 Kali Disiram
            </h3>
            <p className="text-[11px] text-[#1b5e20] dark:text-[#81c784] font-medium mt-0.5">
              Tanaman Terawat Baik
            </p>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-[#f2f4f2] dark:bg-[#2a302c] text-[#5a6167] dark:text-[#9aa399] text-[11px] font-bold">
          Bulan Ini
        </span>
      </div>

      {/* Grouped Logs List */}
      <div className="space-y-4 md:grid md:grid-cols-[repeat(auto-fit,minmax(300px,1fr))] md:gap-4 md:space-y-0">
        {Object.entries(groupedLogs).map(([dateGroup, items]) => (
          <div key={dateGroup} className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                {dateGroup}
              </span>
              <span className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">
                {items.length} kali siram
              </span>
            </div>

            <div className="space-y-2">
              {items.map((log) => {
                const isAuto = log.mode === 'Otomatis';

                return (
                  <div
                    key={log.id}
                    className="bg-white dark:bg-[#1e2220] rounded-2xl p-3.5 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-[13.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                          {log.petakName}
                        </h4>
                        <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">
                          {log.variety}
                        </p>
                      </div>

                      <div className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        isAuto
                          ? 'bg-[#c7ecc5] dark:bg-[#1b4322] text-[#022109] dark:text-[#91d78a]'
                          : 'bg-[#f2f4f2] dark:bg-[#2a302c] text-[#41493e] dark:text-[#c4e9c2]'
                      }`}>
                        {isAuto ? <Zap className="w-3 h-3 fill-current" /> : <Hand className="w-3 h-3" />}
                        <span>{log.mode}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-[11px] text-[#5a6167] dark:text-[#9aa399] pt-0.5">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{log.timeStr}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Droplets className="w-3.5 h-3.5 text-blue-500" />
                        <span>{log.pattern} ({log.durationMinutes} menit)</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Unduh Catatan Button */}
      <div className="pt-2 space-y-2 text-center">
        <button
          onClick={onExport}
          className="w-full h-13 rounded-2xl bg-white dark:bg-[#1e2220] border-2 border-[#1b5e20] dark:border-[#81c784] text-[#1b5e20] dark:text-[#81c784] hover:bg-[#e8f5e9] dark:hover:bg-[#1b3d22] active:scale-[0.99] font-bold text-sm flex items-center justify-center gap-2 shadow-xs transition-all"
        >
          <Download className="w-4 h-4 stroke-[2.5]" />
          <span>Unduh Catatan (PDF/Excel)</span>
        </button>

        <p className="text-[11.5px] text-[#5a6167] dark:text-[#9aa399]">
          Bisa disimpan di HP atau dibagikan ke WhatsApp
        </p>

        <button
          onClick={onShareWhatsApp}
          className="inline-flex items-center gap-1.5 text-xs text-[#25d366] hover:underline font-semibold"
        >
          <Share2 className="w-3.5 h-3.5" />
          Bagikan Ringkasan ke WhatsApp
        </button>
      </div>
    </div>
  );
};
