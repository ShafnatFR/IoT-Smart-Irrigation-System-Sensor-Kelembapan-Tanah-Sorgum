import React, { useEffect, useState } from 'react';
import { Users, UserPlus, X } from 'lucide-react';
import {
  addPetakMember,
  fetchPetakMembers,
  removePetakMember,
  type PetakMembers,
} from '../utils/dataApi';

/**
 * Berbagi petak ke akun lain (lewat email Google).
 * Pemilik: tambah/cabut anggota. Anggota: lihat pemilik & bisa keluar.
 * Anggota boleh melihat dan menyiram; pengaturan & token tetap milik pemilik.
 */
export const PetakShareSection: React.FC<{ petakId: string; onChanged?: () => void }> = ({
  petakId,
  onChanged,
}) => {
  const [data, setData] = useState<PetakMembers | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const load = async () => {
    const res = await fetchPetakMembers(petakId);
    setData(res);
    setLoadFailed(res === null);
  };

  useEffect(() => {
    setData(null);
    setEmail('');
    setError(null);
    setInfo(null);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [petakId]);

  const handleAdd = async () => {
    const value = email.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    const res = await addPetakMember(petakId, value);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Gagal menambahkan.');
      return;
    }
    setEmail('');
    setInfo(`${value} sekarang bisa melihat & menyiram petak ini.`);
    await load();
    onChanged?.();
  };

  const handleRemove = async (userId: string, label: string, self: boolean) => {
    const question = self
      ? 'Keluar dari petak bersama ini? Petak akan hilang dari akun Anda.'
      : `Cabut akses ${label}?`;
    if (!window.confirm(question)) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    const res = await removePetakMember(petakId, userId);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Gagal mencabut akses.');
      return;
    }
    if (!self) await load();
    onChanged?.();
  };

  const box =
    'p-3 rounded-xl bg-[#f5f7f5] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] space-y-2';
  const title = (
    <div className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] flex items-center gap-1.5">
      <Users className="w-3.5 h-3.5 text-[#1b5e20] dark:text-[#81c784]" />
      <span>Berbagi Akses</span>
    </div>
  );

  if (loadFailed) {
    return (
      <div className={box}>
        {title}
        <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">Daftar akses tidak bisa dimuat.</p>
      </div>
    );
  }
  if (!data) {
    return (
      <div className={box}>
        {title}
        <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">Memuat…</p>
      </div>
    );
  }

  const isOwner = data.role === 'owner';

  return (
    <div className={box}>
      {title}

      {!isOwner && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#1a1c1e] dark:text-[#eff1ef]">
            Dibagikan oleh <b>{data.owner?.email ?? 'pemilik'}</b>
          </span>
          {data.me && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRemove(data.me as string, '', true)}
              className="shrink-0 px-2 py-1 rounded-lg border border-[#b71c1c] text-[#b71c1c] dark:text-red-400 text-[10.5px] font-bold disabled:opacity-50 cursor-pointer"
            >
              Keluar
            </button>
          )}
        </div>
      )}

      {isOwner && (
        <>
          {data.members.length === 0 ? (
            <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">Belum dibagikan ke siapa pun.</p>
          ) : (
            <ul className="space-y-1">
              {data.members.map((m) => (
                <li key={m.user_id} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] truncate text-[#1a1c1e] dark:text-[#eff1ef]">
                    {m.name ? `${m.name} · ` : ''}
                    {m.email}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Cabut akses ${m.email}`}
                    onClick={() => void handleRemove(m.user_id, m.email, false)}
                    className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[#b71c1c] dark:text-red-400 hover:bg-red-50 dark:hover:bg-[#3a1a1a] disabled:opacity-50 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex gap-1.5">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAdd();
                }
              }}
              placeholder="email Google akun lain"
              className="flex-1 min-w-0 bg-white dark:bg-[#1e2220] border border-[#e0e0e0] dark:border-[#2c332e] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#1b5e20]"
            />
            <button
              type="button"
              disabled={busy || !email.trim()}
              onClick={() => void handleAdd()}
              className="shrink-0 px-2.5 rounded-lg bg-[#1b5e20] text-white text-[11px] font-bold flex items-center gap-1 hover:bg-[#102f15] disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Bagikan</span>
            </button>
          </div>
          <p className="text-[10px] leading-snug text-[#5a6167] dark:text-[#9aa399]">
            Akun itu harus sudah pernah masuk dengan Google di web ini. Ia bisa melihat dan menyalakan pompa —
            bagikan hanya ke orang yang dipercaya.
          </p>
        </>
      )}

      {info && <p className="text-[11px] font-semibold text-[#1b5e20] dark:text-[#81c784]">{info}</p>}
      {error && <p className="text-[11px] font-semibold text-[#b71c1c] dark:text-red-400">{error}</p>}
    </div>
  );
};
