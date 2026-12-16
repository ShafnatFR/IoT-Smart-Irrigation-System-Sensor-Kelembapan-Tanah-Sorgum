import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, Radio, Droplets, Key, QrCode, Loader2 } from 'lucide-react';
import { PetakData } from '../types';
import { DeviceLogPanel } from './DeviceLogPanel';
import { DeviceScanOverlay } from './DeviceScanOverlay';
import { isPetakTerhubung, hasAlatIoT } from '../utils/petaks';
import { bindPetakToken, isServerPetakId, patchPetak } from '../utils/dataApi';
import { PetakShareSection } from './PetakShareSection';

interface DeviceDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  petak?: PetakData | null;
  isPump?: boolean;
  isAddingNew?: boolean;
  onSavePetakApi?: (updatedPetak: PetakData) => void;
  onSavePumpApi?: (endpoint: string, token: string) => void;
  onAddNewDevice?: (newPetak: PetakData) => void;
  pumpApiEndpoint?: string;
  pumpApiToken?: string;
  onDeviceAdded?: () => void;
  /** Daftar akses petak berubah (mis. keluar dari petak bersama) -> muat ulang petak. */
  onAccessChanged?: () => void;
}

export const DeviceDetailModal: React.FC<DeviceDetailModalProps> = ({
  isOpen,
  onClose,
  petak,
  onDeviceAdded,
  onAccessChanged,
}) => {
  const [tokenInput, setTokenInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTokenInput('');
      setNameInput(petak?.name ?? '');
      setNameError(null);
      setSavingName(false);
      setScanning(false);
      setBusy(false);
      setError(null);
    }
  }, [isOpen, petak?.id, petak?.name]);

  if (!isOpen || !petak) return null;
  const terhubung = isPetakTerhubung(petak);
  const adaAlat = hasAlatIoT(petak);

  const handleRename = async () => {
    const next = nameInput.trim();
    if (!next) {
      setNameError('Nama lahan wajib diisi.');
      return;
    }
    if (next === petak.name) return;
    setSavingName(true);
    setNameError(null);
    const ok = await patchPetak(petak.id, { name: next });
    setSavingName(false);
    if (!ok) {
      setNameError('Gagal mengganti nama (mungkin sudah dipakai lahan lain, atau belum masuk akun).');
      return;
    }
    onDeviceAdded?.();
  };

  const handleBind = async () => {
    if (!tokenInput.trim()) {
      setError('Tempel token alat atau scan QR-nya dulu.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await bindPetakToken(petak.id, tokenInput);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Gagal memasang alat.');
      return;
    }
    onDeviceAdded?.();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
        <div className="bg-[#1b5e20] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-emerald-200" />
            <h3 className="font-bold text-[15px] truncate">
              Detail Alat: {petak.name}{petak.variety ? ` (${petak.variety})` : ''}
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup Detail Alat"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 text-white" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3.5 text-xs text-[#1a1c1e] dark:text-[#eff1ef]">
          {scanning && (
            <DeviceScanOverlay
              onClose={() => setScanning(false)}
              onResult={(raw) => {
                setTokenInput(raw);
                setScanning(false);
                setError(null);
              }}
            />
          )}

          <div className="p-3 bg-[#f5f7f5] dark:bg-[#252a27] rounded-xl space-y-2 border border-[#e0e0e0] dark:border-[#2c332e]">
            <div className="space-y-1.5">
              <label
                htmlFor="rename-petak"
                className="text-[#5a6167] dark:text-[#9aa399] font-semibold block"
              >
                Nama Lahan:
              </label>
              <div className="flex gap-2">
                <input
                  id="rename-petak"
                  readOnly={petak.role === 'member'}
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    setNameError(null);
                  }}
                  maxLength={60}
                  placeholder="Nama lahan"
                  className="flex-1 min-w-0 bg-white dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-lg px-2.5 py-2 text-xs text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
                />
                {petak.role !== 'member' && <button
                  type="button"
                  onClick={() => void handleRename()}
                  disabled={savingName || !nameInput.trim() || nameInput.trim() === petak.name}
                  className="px-3 h-9 rounded-lg bg-[#1b5e20] text-white font-bold hover:bg-[#102f15] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {savingName ? 'Menyimpan...' : 'Ganti Nama'}
                </button>}
              </div>
              {nameError && (
                <p className="text-[11px] font-semibold text-[#b71c1c] dark:text-red-400 leading-snug">{nameError}</p>
              )}
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#5a6167] dark:text-[#9aa399]">Status Hardware:</span>
              {adaAlat ? (
                <span className="font-semibold text-[#1b5e20] dark:text-[#81c784] flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {petak.battery >= 0 ? `Aktif • Baterai ${petak.battery}%` : terhubung ? 'Aktif' : 'Menunggu data'}
                </span>
              ) : (
                <span className="font-semibold text-[#b71c1c] dark:text-red-400">Belum ada alat IoT</span>
              )}
            </div>
            {terhubung && (
              <>
                <div className="flex justify-between items-center">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Kelembapan / Suhu:</span>
                  <span className="font-bold text-[#1a1c1e] dark:text-[#eff1ef] flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5 text-[#1b5e20] dark:text-[#81c784]" />
                    {petak.moisture}% VWC • {petak.temperature}°C
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Status Terakhir:</span>
                  <span className="font-semibold text-[#1a1c1e] dark:text-[#eff1ef]">{petak.lastWatered}</span>
                </div>
              </>
            )}
          </div>

          {/* Berbagi akses ke akun lain (hanya lahan asli di server) */}
          {isServerPetakId(petak.id) && (
            <PetakShareSection petakId={petak.id} onChanged={onAccessChanged} />
          )}

          {adaAlat ? (
            <DeviceLogPanel petakId={petak.id} />
          ) : (
            <div className="space-y-2.5">
              <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-amber-600" />
                <span>Token Alat (dari QR / Panel Admin)</span>
              </label>
              <textarea
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                rows={2}
                placeholder="Tempel token, JSON QR, atau UID:token"
                aria-label="Token alat IoT"
                className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
              />
              <button
                type="button"
                onClick={() => setScanning(true)}
                className="w-full h-10 rounded-xl border border-[#1b5e20] dark:border-[#81c784] text-[#1b5e20] dark:text-[#81c784] font-bold flex items-center justify-center gap-1.5 hover:bg-[#e8f5e9] dark:hover:bg-[#1b3d22] transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>Scan QR Token</span>
              </button>
              {error && (
                <p className="text-[11px] font-semibold text-[#b71c1c] dark:text-red-400 leading-snug">{error}</p>
              )}
            </div>
          )}

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] font-bold hover:bg-[#e4e7e4] transition-colors cursor-pointer"
            >
              Tutup
            </button>
            {!adaAlat && (
              <button
                type="button"
                onClick={() => void handleBind()}
                disabled={busy}
                className="flex-1 h-11 rounded-xl bg-[#1b5e20] text-white font-bold hover:bg-[#102f15] transition-colors flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60 cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Pasang Alat</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
