import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Users,
  Cpu,
  Droplets,
  Database,
  Search,
  AlertTriangle,
  CheckCircle2,
  Power,
  BarChart3,
  Activity,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { AdminDeviceGenerator } from '../AdminDeviceGenerator';
import {
  ADMIN_ACTIVITY,
  ADMIN_DEVICES,
  ADMIN_STORAGE,
  ADMIN_USAGE_7D,
  ADMIN_USERS,
  type AdminDevice,
  type AdminUser,
} from '../../data/adminMock';

interface AdminScreenProps {
  onBack: () => void;
}

const card =
  'lift bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs';
const th =
  'text-left text-[10.5px] font-extrabold tracking-[0.08em] uppercase text-[#8c938b] dark:text-[#6b7470] px-3 py-2 whitespace-nowrap';
const td = 'px-3 py-2.5 align-middle text-[12px] text-[#1a1c1e] dark:text-[#eff1ef]';

const number = (n: number) => n.toLocaleString('id-ID');

const planClass: Record<AdminUser['plan'], string> = {
  Gratis: 'bg-[#f1f3f1] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399]',
  Pro: 'bg-[#e3f2fd] dark:bg-[#12283a] text-[#005395] dark:text-[#90caf9]',
  Bisnis: 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]',
};

const statusClass: Record<AdminUser['status'], string> = {
  Aktif: 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]',
  Nonaktif: 'bg-[#f1f3f1] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399]',
  Ditangguhkan: 'bg-[#fdecea] dark:bg-[#3a1a17] text-[#b71c1c] dark:text-[#ef9a9a]',
};

const signalClass: Record<AdminDevice['signal'], string> = {
  Kuat: 'text-[#1b5e20] dark:text-[#81c784]',
  Baik: 'text-[#005395] dark:text-[#90caf9]',
  Cukup: 'text-amber-600 dark:text-amber-400',
  Lemah: 'text-[#b71c1c] dark:text-[#ef9a9a]',
};

export const AdminScreen: React.FC<AdminScreenProps> = ({ onBack }) => {
  const [userQuery, setUserQuery] = useState('');
  const [access, setAccess] = useState<'checking' | 'admin' | 'denied' | 'offline'>('checking');

  useEffect(() => {
    let alive = true;
    fetch('/api/me', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((d: { isAdmin?: boolean }) => alive && setAccess(d?.isAdmin ? 'admin' : 'denied'))
      .catch(() => alive && setAccess('offline'));
    return () => {
      alive = false;
    };
  }, []);
  const [userStatus, setUserStatus] = useState<'semua' | AdminUser['status']>('semua');
  const [deviceStatus, setDeviceStatus] = useState<'semua' | AdminDevice['status']>('semua');

  const users = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    return ADMIN_USERS.filter(
      (u) =>
        (userStatus === 'semua' || u.status === userStatus) &&
        (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
    );
  }, [userQuery, userStatus]);

  const devices = useMemo(
    () => ADMIN_DEVICES.filter((d) => deviceStatus === 'semua' || d.status === deviceStatus),
    [deviceStatus]
  );

  const totalWater30d = ADMIN_USERS.reduce((sum, u) => sum + u.water30d, 0);
  const activeUsers = ADMIN_USERS.filter((u) => u.status === 'Aktif').length;
  const offlineDevices = ADMIN_DEVICES.filter((d) => d.status === 'Offline').length;
  const dryDevices = ADMIN_DEVICES.filter((d) => d.status === 'Online' && d.moisture < 30).length;
  const usageMax = Math.max(...ADMIN_USAGE_7D.map((d) => d.liters));
  const topUsers = [...ADMIN_USERS].sort((a, b) => b.water30d - a.water30d).slice(0, 5);
  const readingsPct = Math.round((ADMIN_STORAGE.readingsRows / ADMIN_STORAGE.readingLimitRows) * 100);
  const dbPct = Math.round((ADMIN_STORAGE.dbSizeMb / ADMIN_STORAGE.dbLimitMb) * 100);

  const summary = [
    { label: 'Total Pengguna', value: number(ADMIN_USERS.length), sub: `${activeUsers} aktif`, icon: Users, tint: 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]' },
    { label: 'Total Alat', value: number(ADMIN_DEVICES.length), sub: `${offlineDevices} offline`, icon: Cpu, tint: 'bg-[#e3f2fd] dark:bg-[#12283a] text-[#005395] dark:text-[#90caf9]' },
    { label: 'Air 30 Hari', value: `${number(totalWater30d)} L`, sub: `${dryDevices} petak kering`, icon: Droplets, tint: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400' },
    { label: 'Baris Telemetri', value: number(ADMIN_STORAGE.readingsRows), sub: `${readingsPct}% dari kuota`, icon: Database, tint: 'bg-[#f3e5f5] dark:bg-[#2a1b2e] text-[#6d28d9] dark:text-[#c4b5fd]' },
  ];

  if (access === 'checking') {
    return (
      <div className={`${card} p-6 flex items-center justify-center gap-2 text-[12px] font-semibold text-[#5a6167] dark:text-[#9aa399]`}>
        <Loader2 className="w-4 h-4 animate-spin" /> Memeriksa akses admin…
      </div>
    );
  }

  if (access === 'denied') {
    return (
      <div className={`${card} p-6 text-center space-y-3`}>
        <ShieldAlert className="w-8 h-8 mx-auto text-[#b71c1c] dark:text-[#ef9a9a]" />
        <h2 className="text-[14px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef]">Panel ini hanya untuk admin</h2>
        <p className="text-[11.5px] text-[#5a6167] dark:text-[#9aa399] leading-snug max-w-md mx-auto">
          Masuk dengan akun Google yang terdaftar di <code className="font-mono">ADMIN_EMAILS</code> pada server. Akun lain
          tidak bisa membuka panel ini maupun membuat kode alat.
        </p>
        <button
          onClick={onBack}
          className="h-9 px-3 rounded-xl bg-[#1b5e20] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#144718] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-5 pb-20 md:pb-6 pt-1 md:pt-2">
      {/* Header panel */}
      <div className={`${card} p-4 md:p-5 flex flex-wrap items-center gap-3`}>
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1b5e20] to-[#43a047] text-white flex items-center justify-center shadow-sm shrink-0">
          <Database className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] leading-tight">
            Panel Admin
          </h2>
          <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
            Pantau pengguna, alat, laporan air, dan aktivitas sistem
          </p>
        </div>
        <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3" /> Data contoh (belum dari DB)
        </span>
        <button
          onClick={onBack}
          className="h-9 px-3 rounded-xl bg-white dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] text-[#41493e] dark:text-[#eff1ef] hover:bg-[#f2f4f2] text-xs font-semibold flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Beranda
        </button>
      </div>

      {/* Generator kode API alat (butuh backend + admin) */}
      <AdminDeviceGenerator />

      {/* Ringkasan */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {summary.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className={`${card} p-3.5`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#5a6167] dark:text-[#9aa399]">
                  {item.label}
                </span>
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.tint}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="mt-1.5 text-lg font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] leading-none">
                {item.value}
              </p>
              <p className="mt-1 text-[10.5px] text-[#5a6167] dark:text-[#9aa399]">{item.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Pengguna */}
      <div className={`${card} overflow-hidden`}>
        <div className="px-4 pt-4 pb-3 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784] shrink-0" />
            <h3 className="text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Pengguna</h3>
            <span className="text-[10.5px] text-[#8c938b] dark:text-[#6b7470]">{users.length} baris</span>
          </div>
          <div className="flex-1" />
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8c938b] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Cari nama atau email"
              aria-label="Cari pengguna"
              className="h-8 w-44 pl-8 pr-2 rounded-lg border border-[#e0e0e0] dark:border-[#2c332e] bg-white dark:bg-[#252a27] text-[11.5px] text-[#1a1c1e] dark:text-[#eff1ef]"
            />
          </div>
          <div className="flex items-center gap-1">
            {(['semua', 'Aktif', 'Nonaktif', 'Ditangguhkan'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setUserStatus(s)}
                className={`h-7 px-2 rounded-full text-[10.5px] font-bold transition-colors ${
                  userStatus === s
                    ? 'bg-[#1b5e20] text-white'
                    : 'bg-[#f1f3f1] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] hover:bg-[#e6eae6]'
                }`}
              >
                {s === 'semua' ? 'Semua' : s}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse">
            <thead className="bg-[#f8faf8] dark:bg-[#252a27]">
              <tr>
                <th className={th}>Pengguna</th>
                <th className={th}>Paket</th>
                <th className={th}>Alat</th>
                <th className={th}>Air 30 Hari</th>
                <th className={th}>Terakhir Aktif</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-[#eef1ee] dark:border-[#262b28]">
                  <td className={td}>
                    <p className="font-bold leading-tight">{u.name}</p>
                    <p className="text-[10.5px] text-[#5a6167] dark:text-[#9aa399]">{u.email}</p>
                  </td>
                  <td className={td}>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${planClass[u.plan]}`}>
                      {u.plan}
                    </span>
                  </td>
                  <td className={td}>{u.deviceCount}</td>
                  <td className={td}>{number(u.water30d)} L</td>
                  <td className={`${td} whitespace-nowrap text-[#5a6167] dark:text-[#9aa399]`}>{u.lastActive}</td>
                  <td className={td}>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${statusClass[u.status]}`}>
                      {u.status}
                    </span>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr className="border-t border-[#eef1ee] dark:border-[#262b28]">
                  <td className={`${td} text-center text-[#5a6167] dark:text-[#9aa399]`} colSpan={6}>
                    Tidak ada pengguna yang cocok dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Alat */}
      <div className={`${card} overflow-hidden`}>
        <div className="px-4 pt-4 pb-3 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="w-4 h-4 text-[#005395] dark:text-[#90caf9] shrink-0" />
            <h3 className="text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Alat Terdaftar</h3>
            <span className="text-[10.5px] text-[#8c938b] dark:text-[#6b7470]">{devices.length} baris</span>
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-1">
            {(['semua', 'Online', 'Offline'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setDeviceStatus(s)}
                className={`h-7 px-2 rounded-full text-[10.5px] font-bold transition-colors ${
                  deviceStatus === s
                    ? 'bg-[#005395] text-white'
                    : 'bg-[#f1f3f1] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] hover:bg-[#e6eae6]'
                }`}
              >
                {s === 'semua' ? 'Semua' : s}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse">
            <thead className="bg-[#f8faf8] dark:bg-[#252a27]">
              <tr>
                <th className={th}>Alat</th>
                <th className={th}>Pemilik</th>
                <th className={th}>Kelembapan</th>
                <th className={th}>Baterai</th>
                <th className={th}>Sinyal</th>
                <th className={th}>Terakhir Kirim</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.id} className="border-t border-[#eef1ee] dark:border-[#262b28]">
                  <td className={td}>
                    <p className="font-bold leading-tight">{d.name}</p>
                    <p className="text-[10.5px] text-[#5a6167] dark:text-[#9aa399]">
                      {d.variety} • {d.id}
                    </p>
                  </td>
                  <td className={td}>{d.owner}</td>
                  <td className={td}>
                    <span
                      className={`font-bold ${
                        d.moisture < 30 ? 'text-[#b71c1c] dark:text-[#ef9a9a]' : 'text-[#1a1c1e] dark:text-[#eff1ef]'
                      }`}
                    >
                      {d.moisture}%
                    </span>
                  </td>
                  <td className={td}>{d.battery}%</td>
                  <td className={`${td} font-semibold ${signalClass[d.signal]}`}>{d.signal}</td>
                  <td className={`${td} whitespace-nowrap text-[#5a6167] dark:text-[#9aa399]`}>{d.lastSeen}</td>
                  <td className={td}>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit ${
                        d.status === 'Online'
                          ? 'bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]'
                          : 'bg-[#fdecea] dark:bg-[#3a1a17] text-[#b71c1c] dark:text-[#ef9a9a]'
                      }`}
                    >
                      <Power className="w-2.5 h-2.5" /> {d.status}
                    </span>
                  </td>
                </tr>
              ))}
              {devices.length === 0 && (
                <tr className="border-t border-[#eef1ee] dark:border-[#262b28]">
                  <td className={`${td} text-center text-[#5a6167] dark:text-[#9aa399]`} colSpan={7}>
                    Tidak ada alat dengan status itu.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Laporan pemakaian air */}
        <div className={`${card} p-4`}>
          <div className="flex items-center gap-2 mb-3">
            <BarChart3 className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784] shrink-0" />
            <h3 className="text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Laporan Air 7 Hari</h3>
            <span className="text-[10.5px] text-[#8c938b] dark:text-[#6b7470] ml-auto">
              {number(ADMIN_USAGE_7D.reduce((s, d) => s + d.liters, 0))} L
            </span>
          </div>
          <div className="flex items-end gap-2 h-32">
            {ADMIN_USAGE_7D.map((d) => (
              <div key={d.label} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-[9.5px] font-bold text-[#5a6167] dark:text-[#9aa399]">{d.liters}</span>
                <div
                  className="w-full rounded-t-md bg-gradient-to-t from-[#1b5e20] to-[#43a047]"
                  style={{ height: `${Math.max(6, (d.liters / usageMax) * 100)}%` }}
                  role="img"
                  aria-label={`${d.label} ${d.liters} liter`}
                />
                <span className="text-[10px] text-[#5a6167] dark:text-[#9aa399]">{d.label}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-1.5">
            <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#8c938b] dark:text-[#6b7470]">
              Pengguna Paling Banyak Memakai Air
            </p>
            {topUsers.map((u) => (
              <div key={u.id} className="flex items-center gap-2 text-[11.5px]">
                <span className="w-28 truncate text-[#1a1c1e] dark:text-[#eff1ef] font-semibold">{u.name}</span>
                <div className="flex-1 h-1.5 rounded-full bg-[#f1f3f1] dark:bg-[#252a27] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#43a047]"
                    style={{ width: `${(u.water30d / topUsers[0].water30d) * 100}%` }}
                  />
                </div>
                <span className="w-16 text-right text-[#5a6167] dark:text-[#9aa399]">{number(u.water30d)} L</span>
              </div>
            ))}
          </div>
        </div>

        {/* Kesehatan database + aktivitas */}
        <div className="space-y-4">
          <div className={`${card} p-4`}>
            <div className="flex items-center gap-2 mb-3">
              <Database className="w-4 h-4 text-[#6d28d9] dark:text-[#c4b5fd] shrink-0" />
              <h3 className="text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Kesehatan Database</h3>
              <span className="text-[10.5px] text-[#8c938b] dark:text-[#6b7470] ml-auto flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-[#1b5e20] dark:text-[#81c784]" /> Backup {ADMIN_STORAGE.backupAt}
              </span>
            </div>

            {[
              { label: 'Baris telemetri', used: ADMIN_STORAGE.readingsRows, limit: ADMIN_STORAGE.readingLimitRows, pct: readingsPct, unit: '' },
              { label: 'Ukuran database', used: ADMIN_STORAGE.dbSizeMb, limit: ADMIN_STORAGE.dbLimitMb, pct: dbPct, unit: ' MB' },
            ].map((row) => (
              <div key={row.label} className="mb-2.5 last:mb-0">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">{row.label}</span>
                  <span className="font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                    {number(row.used)}
                    {row.unit} / {number(row.limit)}
                    {row.unit} ({row.pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#f1f3f1] dark:bg-[#252a27] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${row.pct > 80 ? 'bg-[#b71c1c]' : 'bg-[#1b5e20]'}`}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
            <p className="mt-3 text-[10.5px] text-[#5a6167] dark:text-[#9aa399] leading-relaxed">
              Retensi telemetri 30 hari. Hapus otomatis lewat job harian; agregat harian disimpan untuk laporan bulanan.
            </p>
          </div>

          <div className={`${card} p-4`}>
            <div className="flex items-center gap-2 mb-2">
              <Activity className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h3 className="text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Log Aktivitas</h3>
            </div>
            <ul className="space-y-2">
              {ADMIN_ACTIVITY.map((a) => (
                <li key={a.id} className="flex items-start gap-2 text-[11.5px] leading-snug">
                  <span className="w-14 shrink-0 text-[10.5px] font-mono text-[#8c938b] dark:text-[#6b7470]">{a.at}</span>
                  <span className="text-[#1a1c1e] dark:text-[#eff1ef]">
                    <span className="font-bold">{a.user}</span> — {a.action}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
