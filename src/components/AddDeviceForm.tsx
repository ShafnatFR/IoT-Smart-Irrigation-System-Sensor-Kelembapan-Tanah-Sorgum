import React, { useState } from 'react';
import { createPetak } from '../utils/dataApi';

interface AddDeviceFormProps {
  onDeviceAdded: () => void;
}

/** Form daftar alat IoT: POST /api/petaks, token perangkat hanya tampil sekali. */
export const AddDeviceForm: React.FC<AddDeviceFormProps> = ({ onDeviceAdded }) => {
  const [newName, setNewName] = useState('');
  const [newUid, setNewUid] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ deviceUid: string; deviceToken: string } | null>(null);

  const handleCreate = async () => {
    if (!newName.trim() || !newUid.trim()) {
      setError('Nama petak dan Device UID wajib diisi.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await createPetak({ name: newName.trim(), deviceUid: newUid.trim() });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Gagal menyimpan alat. Pastikan sudah login.');
      return;
    }
    setIssued({ deviceUid: res.petak?.device_uid ?? newUid.trim(), deviceToken: res.deviceToken ?? '' });
    setNewName('');
    setNewUid('');
    onDeviceAdded();
  };

  return (
    <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] space-y-2.5 text-left">
      <p className="text-[12px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Daftarkan Alat Baru</p>
      <input
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        placeholder="Nama petak (mis. Petak A)"
        aria-label="Nama petak"
        className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
      />
      <input
        value={newUid}
        onChange={(e) => setNewUid(e.target.value)}
        placeholder="Device UID (mis. KP-ESP32-01)"
        aria-label="Device UID"
        className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
      />
      {error && <p className="text-[11px] text-[#b71c1c] font-semibold">{error}</p>}
      <button
        onClick={handleCreate}
        disabled={busy}
        className="w-full h-10 rounded-xl bg-[#1b5e20] text-white font-bold text-xs disabled:opacity-60 cursor-pointer"
      >
        {busy ? 'Menyimpan...' : 'Simpan & Terbitkan Token Alat'}
      </button>
      {issued && (
        <div className="p-2.5 rounded-xl bg-[#f5f7f5] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] space-y-1">
          <div className="font-mono text-[11px] break-all text-[#1a1c1e] dark:text-[#eff1ef]">
            UID: {issued.deviceUid}
            <br />
            Token: {issued.deviceToken}
          </div>
          <p className="text-[10.5px] text-[#5a6167] dark:text-[#9aa399]">
            Token hanya tampil sekali. Simpan di perangkat keras.
          </p>
        </div>
      )}
    </div>
  );
};
