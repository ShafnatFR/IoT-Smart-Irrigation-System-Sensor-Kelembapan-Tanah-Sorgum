import React, { useState } from 'react';
import { createPetak } from '../utils/dataApi';

interface AddDeviceFormProps {
  onDeviceAdded: () => void;
}

/** Form daftar lahan: cukup nama (POST /api/petaks). Alat IoT + token diterbitkan admin. */
export const AddDeviceForm: React.FC<AddDeviceFormProps> = ({ onDeviceAdded }) => {
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!newName.trim()) {
      setError('Nama lahan wajib diisi.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await createPetak({ name: newName.trim() });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Gagal menyimpan lahan. Pastikan sudah login.');
      return;
    }
    setNewName('');
    onDeviceAdded();
  };

  return (
    <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] space-y-2.5 text-left">
      <p className="text-[12px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Daftarkan Lahan Baru</p>
      <input
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        placeholder="Nama lahan (mis. Lahan A)"
        aria-label="Nama lahan"
        className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
      />
      {error && <p className="text-[11px] text-[#b71c1c] font-semibold">{error}</p>}
      <button
        onClick={handleCreate}
        disabled={busy}
        className="w-full h-10 rounded-xl bg-[#1b5e20] text-white font-bold text-xs disabled:opacity-60 cursor-pointer"
      >
        {busy ? 'Menyimpan...' : 'Simpan Lahan'}
      </button>
      <p className="text-[10.5px] text-[#5a6167] dark:text-[#9aa399] leading-snug">
        Lahan tersimpan tanpa alat IoT (kartu abu-abu). Pemasangan alat IoT + token dilakukan admin lewat Panel Admin → Generator Kode API Alat.
      </p>
    </div>
  );
};
