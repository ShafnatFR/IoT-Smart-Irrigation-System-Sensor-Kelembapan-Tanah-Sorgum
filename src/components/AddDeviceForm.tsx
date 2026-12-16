import React, { useState } from 'react';
import { createPetak } from '../utils/dataApi';

interface AddDeviceFormProps {
  onDeviceAdded: () => void;
  /** 'lahan' = daftar lahan saja (nama); 'device' = sekaligus UID + token alat IoT. */
  mode?: 'lahan' | 'device';
}

/** Form daftar lahan/alat: POST /api/petaks (token alat hanya tampil sekali). */
export const AddDeviceForm: React.FC<AddDeviceFormProps> = ({ onDeviceAdded, mode = 'lahan' }) => {
  const withDevice = mode === 'device';
  const [newName, setNewName] = useState('');
  const [newUid, setNewUid] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ deviceUid: string; deviceToken: string } | null>(null);

  const handleCreate = async () => {
    if (!newName.trim() || (withDevice && !newUid.trim())) {
      setError(withDevice ? 'Nama petak dan Device UID wajib diisi.' : 'Nama lahan wajib diisi.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await createPetak(
      withDevice
        ? { name: newName.trim(), deviceUid: newUid.trim() }
        : { name: newName.trim() }
    );
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? (withDevice ? 'Gagal menyimpan alat. Pastikan sudah login.' : 'Gagal menyimpan lahan. Pastikan sudah login.'));
      return;
    }
    setIssued(
      withDevice
        ? { deviceUid: res.petak?.device_uid ?? newUid.trim(), deviceToken: res.deviceToken ?? '' }
        : null
    );
    setNewName('');
    setNewUid('');
    onDeviceAdded();
  };

  return (
    <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] space-y-2.5 text-left">
      <p className="text-[12px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
        {withDevice ? 'Daftarkan Alat Baru' : 'Daftarkan Lahan Baru'}
      </p>
      <input
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        placeholder={withDevice ? 'Nama petak (mis. Petak A)' : 'Nama lahan (mis. Lahan A)'}
        aria-label={withDevice ? 'Nama petak' : 'Nama lahan'}
        className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
      />
      {withDevice && (
        <input
          value={newUid}
          onChange={(e) => setNewUid(e.target.value)}
          placeholder="Device UID (mis. KP-ESP32-01)"
          aria-label="Device UID"
          className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
        />
      )}
      {error && <p className="text-[11px] text-[#b71c1c] font-semibold">{error}</p>}
      <button
        onClick={handleCreate}
        disabled={busy}
        className="w-full h-10 rounded-xl bg-[#1b5e20] text-white font-bold text-xs disabled:opacity-60 cursor-pointer"
      >
        {busy ? 'Menyimpan...' : withDevice ? 'Simpan & Terbitkan Token Alat' : 'Simpan Lahan'}
      </button>
      {!withDevice && (
        <p className="text-[10.5px] text-[#5a6167] dark:text-[#9aa399] leading-snug">
          Lahan tersimpan tanpa alat IoT; kartunya tampil abu-abu sampai alat dihubungkan di menu Pengaturan.
        </p>
      )}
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
