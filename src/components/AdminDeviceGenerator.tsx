import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, QrCode, Copy, RefreshCw, Loader2, PlusCircle, CheckCircle2 } from 'lucide-react';
import QRCode from 'qrcode';

interface AdminUserOption {
  id: string;
  email: string;
  name: string | null;
  petak_count: number;
}

interface AdminDeviceRow {
  id: string;
  name: string;
  variety: string | null;
  device_uid: string;
  user_email: string;
  last_seen_at: string | null;
}

interface IssuedKey {
  petak: { id: string; name: string; device_uid: string };
  deviceUid: string;
  deviceToken: string;
  apiBase: string;
  readingsEndpoint: string;
  owner?: { email: string };
}

const card =
  'bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs';
const input =
  'w-full h-10 px-3 rounded-xl border border-[#e0e0e0] dark:border-[#2c332e] bg-white dark:bg-[#161917] text-[12px] font-semibold text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20] dark:focus:border-[#81c784]';

const qrPayload = (key: IssuedKey) =>
  JSON.stringify({ v: 1, deviceUid: key.deviceUid, token: key.deviceToken, endpoint: key.readingsEndpoint });

const lastSeen = (iso: string | null) => {
  if (!iso) return 'Belum pernah kirim data';
  const diff = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (diff < 1) return 'Baru saja';
  if (diff < 60) return `${diff} menit lalu`;
  if (diff < 1440) return `${Math.round(diff / 60)} jam lalu`;
  return `${Math.round(diff / 1440)} hari lalu`;
};

export const AdminDeviceGenerator: React.FC = () => {
  const [users, setUsers] = useState<AdminUserOption[]>([]);
  const [devices, setDevices] = useState<AdminDeviceRow[]>([]);
  const [ownerId, setOwnerId] = useState('');
  const [name, setName] = useState('');
  const [variety, setVariety] = useState('');
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedKey | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const api = async (path: string, init?: RequestInit) => {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
      ...init,
    });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new Error('Backend tidak merespons JSON (server API belum aktif).');
    }
    if (!res.ok) throw new Error(String(data.error || `Permintaan gagal (${res.status}).`));
    return data;
  };

  const load = async () => {
    try {
      const [u, d] = await Promise.all([
        api('/api/admin/users') as Promise<{ users: AdminUserOption[] }>,
        api('/api/admin/devices') as Promise<{ devices: AdminDeviceRow[] }>,
      ]);
      setUsers(u.users || []);
      setDevices(d.devices || []);
      setOwnerId((prev) => prev || u.users?.[0]?.id || '');
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!issued) {
      setQr(null);
      return;
    }
    QRCode.toDataURL(qrPayload(issued), { width: 320, margin: 1, errorCorrectionLevel: 'M' })
      .then(setQr)
      .catch(() => setQr(null));
  }, [issued]);

  const owner = useMemo(() => users.find((u) => u.id === ownerId) || null, [users, ownerId]);

  const generate = async () => {
    if (!ownerId) return setError('Pilih user pemilik alat dulu.');
    if (!name.trim()) return setError('Nama alat wajib diisi.');
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const data = (await api('/api/admin/devices', {
        method: 'POST',
        body: JSON.stringify({ userId: ownerId, name: name.trim(), variety: variety.trim() || null }),
      })) as unknown as IssuedKey;
      setIssued(data);
      setName('');
      setVariety('');
      setNote(`Kode alat dibuat untuk ${data.owner?.email || owner?.email || 'user'}.`);
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const rotate = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const data = (await api(`/api/admin/devices/${id}/rotate`, { method: 'POST' })) as unknown as IssuedKey;
      setIssued(data);
      setNote('Token baru terbit. Token lama langsung tidak berlaku.');
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNote(`${label} disalin.`);
    } catch {
      setNote('Gagal menyalin — salin manual dari kotak di atas.');
    }
  };

  return (
    <div className="space-y-3">
      <div className={`${card} p-4`}>
        <div className="flex items-center gap-2 mb-1">
          <KeyRound className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784]" />
          <h2 className="text-[14px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef]">Generator Kode API Alat</h2>
        </div>
        <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] leading-snug mb-3">
          Tiap alat dapat kode sendiri (device UID + token) dan terikat ke satu user. Alat hanya bisa menulis data ke
          petak miliknya; user lain tidak bisa melihat atau memakainya. Token hanya muncul sekali — simpan atau cetak QR-nya.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="block">
            <span className="block text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-[#8c938b] dark:text-[#6b7470] mb-1">
              Pemilik Alat
            </span>
            <select className={input} value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              {users.length === 0 && <option value="">Belum ada user terdaftar</option>}
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.email} ({u.petak_count} alat)
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-[#8c938b] dark:text-[#6b7470] mb-1">
              Nama Alat
            </span>
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Petak Melon 1" />
          </label>
          <label className="block">
            <span className="block text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-[#8c938b] dark:text-[#6b7470] mb-1">
              Varietas (opsional)
            </span>
            <input className={input} value={variety} onChange={(e) => setVariety(e.target.value)} placeholder="Mis. Melon Emas" />
          </label>
        </div>

        <button
          onClick={generate}
          disabled={busy}
          className="mt-3 h-10 px-4 rounded-xl bg-[#1b5e20] text-white text-[12px] font-bold flex items-center gap-1.5 hover:bg-[#144718] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlusCircle className="w-4 h-4" />}
          Buat Kode Alat
        </button>

        {error && <p className="mt-2 text-[11px] font-semibold text-[#b71c1c] dark:text-[#ef9a9a]">{error}</p>}
        {note && !error && (
          <p className="mt-2 text-[11px] font-semibold text-[#1b5e20] dark:text-[#81c784] flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {note}
          </p>
        )}
      </div>

      {issued && (
        <div className={`${card} p-4`}>
          <div className="flex items-center gap-2 mb-3">
            <QrCode className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784]" />
            <h3 className="text-[13px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef]">
              Kode untuk {issued.petak.name} — {issued.owner?.email || owner?.email || 'user'}
            </h3>
          </div>
          <div className="flex flex-col sm:flex-row gap-4">
            {qr ? (
              <img src={qr} alt="QR kode alat" className="w-[160px] h-[160px] rounded-xl border border-[#e0e0e0] dark:border-[#2c332e] bg-white p-1" />
            ) : (
              <div className="w-[160px] h-[160px] rounded-xl border border-dashed border-[#e0e0e0] dark:border-[#2c332e] flex items-center justify-center text-[11px] text-[#8c938b]">
                QR gagal dibuat
              </div>
            )}
            <div className="flex-1 space-y-2">
              {[
                ['Device UID', issued.deviceUid],
                ['Token Alat', issued.deviceToken],
                ['Endpoint Data', issued.readingsEndpoint],
              ].map(([label, value]) => (
                <div key={label}>
                  <span className="block text-[10px] font-extrabold uppercase tracking-[0.06em] text-[#8c938b] dark:text-[#6b7470]">
                    {label}
                  </span>
                  <code className="block mt-0.5 px-2 py-1.5 rounded-lg bg-[#f2f4f2] dark:bg-[#252a27] text-[11px] font-mono break-all text-[#1a1c1e] dark:text-[#eff1ef]">
                    {value}
                  </code>
                </div>
              ))}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => copy(qrPayload(issued), 'Kode alat (JSON)')}
                  className="h-9 px-3 rounded-lg bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784] text-[11px] font-bold flex items-center gap-1 hover:opacity-90 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Salin JSON
                </button>
                <button
                  onClick={() => copy(`${issued.deviceUid}:${issued.deviceToken}`, 'UID:Token')}
                  className="h-9 px-3 rounded-lg bg-[#f1f3f1] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] text-[11px] font-bold flex items-center gap-1 hover:opacity-90 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Salin UID:Token
                </button>
                {qr && (
                  <a
                    href={qr}
                    download={`qr-${issued.deviceUid}.png`}
                    className="h-9 px-3 rounded-lg bg-[#f1f3f1] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] text-[11px] font-bold flex items-center gap-1 hover:opacity-90"
                  >
                    Unduh QR
                  </a>
                )}
              </div>
            </div>
          </div>
          <p className="mt-3 text-[10.5px] text-[#8c938b] dark:text-[#6b7470] leading-snug">
            Kirim alat: <code className="font-mono">POST {issued.readingsEndpoint}</code> dengan header{' '}
            <code className="font-mono">x-device-uid: {issued.deviceUid}</code> dan{' '}
            <code className="font-mono">x-device-token: &lt;token&gt;</code>.
          </p>
        </div>
      )}

      <div className={`${card} p-4`}>
        <h3 className="text-[13px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] mb-2">Alat Terdaftar ({devices.length})</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse">
            <thead>
              <tr className="border-b border-[#e0e0e0] dark:border-[#2c332e]">
                {['Alat', 'Device UID', 'Pemilik', 'Terakhir Kirim', ''].map((h) => (
                  <th
                    key={h}
                    className="text-left text-[10.5px] font-extrabold tracking-[0.08em] uppercase text-[#8c938b] dark:text-[#6b7470] px-2 py-2 whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.id} className="border-b border-[#f1f3f1] dark:border-[#252a27]">
                  <td className="px-2 py-2 text-[12px] font-semibold text-[#1a1c1e] dark:text-[#eff1ef]">
                    {d.name}
                    {d.variety && <span className="block text-[10.5px] text-[#8c938b] dark:text-[#6b7470]">{d.variety}</span>}
                  </td>
                  <td className="px-2 py-2 text-[11px] font-mono text-[#5a6167] dark:text-[#9aa399]">{d.device_uid}</td>
                  <td className="px-2 py-2 text-[11px] text-[#5a6167] dark:text-[#9aa399]">{d.user_email}</td>
                  <td className="px-2 py-2 text-[11px] text-[#5a6167] dark:text-[#9aa399] whitespace-nowrap">{lastSeen(d.last_seen_at)}</td>
                  <td className="px-2 py-2 text-right">
                    <button
                      onClick={() => rotate(d.id)}
                      disabled={busy}
                      className="h-8 px-2.5 rounded-lg bg-[#fdecea] dark:bg-[#3a1a17] text-[#b71c1c] dark:text-[#ef9a9a] text-[11px] font-bold flex items-center gap-1 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> Ganti Token
                    </button>
                  </td>
                </tr>
              ))}
              {devices.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-2 py-6 text-center text-[11.5px] text-[#8c938b] dark:text-[#6b7470]">
                    Belum ada alat. Buat kode alat di form atas.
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
