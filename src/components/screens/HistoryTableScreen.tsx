import React, { useMemo, useState } from 'react';
import { Download, Droplets, RefreshCw, Timer } from 'lucide-react';
import { WaterLogEntry } from '../../types';
import { shortDateGroup, shortTime } from '../../utils/logFormat';

interface HistoryTableScreenProps {
  logs: WaterLogEntry[];
  onExportLogs: () => void;
}

// Warna tetap per petak (sinkron dengan HistoryScreen).
const PETAK_COLORS = ['#1b5e20', '#005395', '#c2410c', '#6d28d9', '#0e7490', '#b71c1c'];

const petakColor = (petakId: string) => {
  const i = petakId.charCodeAt(petakId.length - 1) - 97; // petak-a → 0
  return PETAK_COLORS[(i >= 0 ? i : 0) % PETAK_COLORS.length];
};

const ModeBadge: React.FC<{ mode: WaterLogEntry['mode'] }> = ({ mode }) => (
  <span
    className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap ${
      mode === 'Otomatis'
        ? 'bg-[#e6f4ea] text-[#1b5e20] dark:bg-[#1b5e20]/25 dark:text-[#8fd694]'
        : 'bg-[#e5f0fa] text-[#005395] dark:bg-[#005395]/25 dark:text-[#8ec4ee]'
    }`}
  >
    {mode}
  </span>
);

const SummaryCard: React.FC<{ label: string; value: string; sub?: string; icon: React.ElementType }> = ({
  label,
  value,
  sub,
  icon: Icon,
}) => (
  <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-3 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs">
    <div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wide font-bold text-[#5a6167] dark:text-[#9aa399]">
      <Icon className="w-3 h-3" />
      {label}
    </div>
    <p className="mt-1 text-[17px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] leading-tight">{value}</p>
    {sub && <p className="text-[10.5px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">{sub}</p>}
  </div>
);

// Tampilan riwayat versi tabel — pengganti grafik, dipilih di Pengaturan.
export const HistoryTableScreen: React.FC<HistoryTableScreenProps> = ({ logs, onExportLogs }) => {
  const [petakFilter, setPetakFilter] = useState<string>('semua');

  const petakList = useMemo(() => {
    const seen = new Map<string, string>(); // petakId → petakName
    logs.forEach((l) => seen.set(l.petakId, l.petakName));
    return [...seen].map(([id, name]) => ({ id, name }));
  }, [logs]);

  const shown = petakFilter === 'semua' ? logs : logs.filter((l) => l.petakId === petakFilter);

  const totalAir = shown.reduce((sum, l) => sum + l.waterVolumeLiters, 0);
  const totalMenit = shown.reduce((sum, l) => sum + l.durationMinutes, 0);
  const rataDurasi = shown.length ? Math.round(totalMenit / shown.length) : 0;

  const frekuensi = new Map<string, number>();
  shown.forEach((l) => frekuensi.set(l.petakName, (frekuensi.get(l.petakName) ?? 0) + 1));
  let petakFavorit = '—';
  let petakFavoritN = 0;
  frekuensi.forEach((n, name) => {
    if (n > petakFavoritN) {
      petakFavoritN = n;
      petakFavorit = name;
    }
  });

  return (
    <div className="space-y-4 md:space-y-6 pb-20 md:pb-6 pt-1 md:pt-2">
      {/* Ringkasan */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-4">
        <SummaryCard label="Total Siram" value={`${shown.length}x`} icon={Droplets} />
        <SummaryCard label="Total Air" value={`${totalAir.toFixed(0)} L`} icon={Droplets} />
        <SummaryCard label="Rata Durasi" value={`${rataDurasi} mnt`} icon={Timer} />
        <SummaryCard
          label="Paling Sering"
          value={petakFavorit}
          sub={petakFavoritN ? `${petakFavoritN} kali` : undefined}
          icon={RefreshCw}
        />
      </div>

      <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-[15px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef]">
              Riwayat Penyiraman
            </h3>
            <p className="text-[12px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
              {shown.length} catatan tercatat
            </p>
          </div>
          <button
            onClick={onExportLogs}
            className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1b5e20] text-white text-[11.5px] font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor
          </button>
        </div>

        {/* Filter petak */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {[{ id: 'semua', name: 'Semua Petak' }, ...petakList].map((p) => {
            const active = petakFilter === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setPetakFilter(p.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1b5e20] text-white'
                    : 'bg-[#f1f3f2] dark:bg-[#262b28] text-[#3d443f] dark:text-[#c3ccc4] hover:bg-[#e6e9e7] dark:hover:bg-[#2f3632]'
                }`}
              >
                {p.id !== 'semua' && (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: active ? '#ffffff' : petakColor(p.id) }}
                  />
                )}
                {p.name}
              </button>
            );
          })}
        </div>

        <div className="overflow-x-auto -mx-1">
          <table className="w-full min-w-[480px] text-left border-collapse">
            <thead>
              <tr className="text-[10.5px] uppercase tracking-wide text-[#5a6167] dark:text-[#9aa399]">
                <th className="py-2 px-2 font-bold">Petak</th>
                <th className="py-2 px-2 font-bold">Tanggal</th>
                <th className="py-2 px-2 font-bold">Waktu</th>
                <th className="py-2 px-2 font-bold text-right">Durasi</th>
                <th className="py-2 px-2 font-bold text-right">Air</th>
                <th className="py-2 px-2 font-bold">Mode</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((log, i) => (
                <tr
                  key={log.id}
                  className={`border-t border-[#e0e0e0] dark:border-[#2c332e] text-[11.5px] text-[#1a1c1e] dark:text-[#eff1ef] transition-colors hover:bg-[#f4f7f4] dark:hover:bg-[#252b27] ${
                    i % 2 === 1 ? 'bg-[#fafbfa] dark:bg-[#1b1f1d]' : ''
                  }`}
                >
                  <td className="py-2.5 px-2">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: petakColor(log.petakId) }}
                      />
                      <span className="font-bold">{log.petakName}</span>
                    </span>
                    <span className="block text-[10.5px] text-[#5a6167] dark:text-[#9aa399] pl-3.5">
                      {log.variety}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 whitespace-nowrap">{shortDateGroup(log.dateGroup)}</td>
                  <td className="py-2.5 px-2 whitespace-nowrap">{shortTime(log.timeStr)}</td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">{log.durationMinutes} mnt</td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">
                    {log.waterVolumeLiters.toFixed(1)} L
                  </td>
                  <td className="py-2.5 px-2 whitespace-nowrap">
                    <ModeBadge mode={log.mode} />
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-[#5a6167] dark:text-[#9aa399]">
                    Belum ada catatan penyiraman
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
