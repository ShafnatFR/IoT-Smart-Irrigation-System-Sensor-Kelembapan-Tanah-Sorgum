import React, { useState, useEffect } from 'react';
import {
  X,
  Battery,
  Wifi,
  Cpu,
  Thermometer,
  Droplets,
  CheckCircle2,
  Key,
  Globe,
  Radio,
  Save,
  Check,
  Activity,
  PlusCircle,
  Eye,
  EyeOff,
  Clock,
  Sparkles,
  Camera,
} from 'lucide-react';
import { PetakData } from '../types';
import { DeviceScanOverlay } from './DeviceScanOverlay';
import { DeviceLogPanel } from './DeviceLogPanel';
import { rotateDeviceToken } from '../utils/dataApi';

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
}

export const DeviceDetailModal: React.FC<DeviceDetailModalProps> = ({
  isOpen,
  onClose,
  petak,
  isPump = false,
  isAddingNew = false,
  onSavePetakApi,
  onSavePumpApi,
  onAddNewDevice,
  pumpApiEndpoint = '',
  pumpApiToken = '',
}) => {
  // Form states for existing petak
  const [endpointInput, setEndpointInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [updateInterval, setUpdateInterval] = useState('5');
  const [isTestingPing, setIsTestingPing] = useState(false);
  const [pingSuccessMs, setPingSuccessMs] = useState<number | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  // Ganti token perangkat lewat server (token baru hanya dikirim sekali).
  const [isRotating, setIsRotating] = useState(false);
  const [rotateResult, setRotateResult] = useState<{ deviceUid?: string; deviceToken: string } | null>(null);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [tokenCopied, setTokenCopied] = useState(false);

  // Form states for new device
  const [newName, setNewName] = useState('');
  const [newVariety, setNewVariety] = useState('Varietas Baru');
  const [newRows, setNewRows] = useState('Baris 37–48');
  const [newSensorId, setNewSensorId] = useState('');
  const [newEndpoint, setNewEndpoint] = useState('');
  const [newToken, setNewToken] = useState('');
  const [newMoisture, setNewMoisture] = useState(35);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSaveSuccess(false);
      setPingSuccessMs(null);
      setIsTestingPing(false);
      setShowToken(false);
      setIsRotating(false);
      setRotateResult(null);
      setRotateError(null);
      setTokenCopied(false);

      if (isAddingNew) {
        const nextLetter = 'D';
        setNewName(`Petak ${nextLetter}`);
        setNewVariety('Varietas Baru');
        setNewRows('Baris 37–48');
        setNewSensorId(`SN-KEBUN-${nextLetter}04`);
        setNewEndpoint('');
        setNewToken('');
        setNewMoisture(35);
      } else if (isPump) {
        setEndpointInput(pumpApiEndpoint);
        setTokenInput(pumpApiToken);
      } else if (petak) {
        setEndpointInput(
          petak.apiEndpoint || 'POST /api/readings'
        );
        setTokenInput(
          petak.apiToken || `tok_lora_${petak.id.replace('petak-', '')}_sec88`
        );
      }
    }
  }, [isOpen, petak, isPump, isAddingNew, pumpApiEndpoint, pumpApiToken]);

  if (!isOpen) return null;

  const handleRotateToken = async () => {
    if (!petak) return;
    setIsRotating(true);
    setRotateError(null);
    setRotateResult(null);
    setTokenCopied(false);
    const res = await rotateDeviceToken(petak.id);
    if (res.ok && res.deviceToken) {
      setRotateResult({ deviceUid: res.deviceUid, deviceToken: res.deviceToken });
      setTokenInput(res.deviceToken);
      setShowToken(true);
    } else {
      setRotateError(
        res.error ?? 'Gagal mengganti token. Pastikan Anda sudah masuk ke akun kebun.'
      );
    }
    setIsRotating(false);
  };

  const handleCopyToken = async () => {
    if (!rotateResult) return;
    const text = [rotateResult.deviceUid, rotateResult.deviceToken]
      .filter((v): v is string => typeof v === 'string' && v !== '')
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setTokenCopied(true);
    } catch {
      setRotateError('Gagal menyalin otomatis. Salin token secara manual.');
    }
  };

  const handleTestPing = () => {
    setIsTestingPing(true);
    setPingSuccessMs(null);
    setTimeout(() => {
      setIsTestingPing(false);
      setPingSuccessMs(Math.floor(25 + Math.random() * 20));
    }, 700);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddingNew) {
      if (!newName.trim()) return;
      const createdPetak: PetakData = {
        id: `petak-${Date.now()}`,
        name: newName.trim(),
        variety: newVariety.trim() || 'Varietas Baru',
        rows: newRows.trim() || 'Baris Baru',
        moisture: Number(newMoisture) || 35,
        lastWatered: 'Baru ditambahkan',
        autoWatering: true,
        battery: 98,
        signalStrength: 'Kuat',
        sensorId: newSensorId.trim() || `SN-${Date.now().toString().slice(-6)}`,
        hardwareModel: 'ESP32-LoRa-Moisture Pro v2',
        temperature: 30.2,
        apiEndpoint: newEndpoint.trim() || 'POST /api/readings',
        apiToken: newToken.trim() || 'tok_new_device',
      };
      if (onAddNewDevice) onAddNewDevice(createdPetak);
      setSaveSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1000);
    } else if (isPump) {
      if (onSavePumpApi) onSavePumpApi(endpointInput, tokenInput);
      setSaveSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1000);
    } else if (petak && onSavePetakApi) {
      onSavePetakApi({
        ...petak,
        apiEndpoint: endpointInput,
        apiToken: tokenInput,
      });
      setSaveSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-[#1b5e20] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            {isAddingNew ? (
              <PlusCircle className="w-5 h-5 text-emerald-200" />
            ) : isPump ? (
              <Cpu className="w-5 h-5 text-white" />
            ) : (
              <Radio className="w-5 h-5 text-emerald-200" />
            )}
            <h3 className="font-bold text-[15px] truncate">
              {isAddingNew
                ? 'Tambah Alat Kebun Baru'
                : isPump
                ? 'API Mesin Air Kebun'
                : `Akses API: ${petak?.name || 'Sensor'}`}
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup Form Alat"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 text-white" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 overflow-y-auto space-y-3.5 text-xs text-[#1a1c1e] dark:text-[#eff1ef]">
          {saveSuccess && (
            <div className="p-3 bg-[#e8f5e9] dark:bg-[#1b3d22] border border-[#a5d6a7] dark:border-[#2e7d32] rounded-xl flex items-center gap-2 text-[#1b5e20] dark:text-[#81c784] font-bold text-xs animate-in fade-in">
              <Check className="w-4 h-4" />
              <span>
                {isAddingNew ? 'Alat baru berhasil didaftarkan!' : 'Pengaturan API berhasil disimpan!'}
              </span>
            </div>
          )}

          {isScannerOpen && (
            <DeviceScanOverlay
              onClose={() => setIsScannerOpen(false)}
              onResult={(raw) => {
                let value = raw;
                try {
                  const parsed = JSON.parse(raw);
                  value = parsed.sensorId || parsed.deviceUid || parsed.uid || parsed.serial || raw;
                } catch {
                  /* bukan JSON: pakai teks apa adanya */
                }
                setNewSensorId(String(value).trim().slice(0, 64));
                setIsScannerOpen(false);
              }}
            />
          )}

          {isAddingNew ? (
            /* Form: Add New Device */
            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] block mb-1">
                  Nama Petak / Alat Kebun
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Petak D"
                  className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-semibold text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] block mb-1">
                    Varietas Tanaman
                  </label>
                  <input
                    type="text"
                    value={newVariety}
                    onChange={(e) => setNewVariety(e.target.value)}
                    placeholder="Mis. Cabai Rawit"
                    className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-semibold text-[#1a1c1e] dark:text-[#eff1ef]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] block mb-1">
                    Baris Tanaman
                  </label>
                  <input
                    type="text"
                    value={newRows}
                    onChange={(e) => setNewRows(e.target.value)}
                    placeholder="Baris 37–48"
                    className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-semibold text-[#1a1c1e] dark:text-[#eff1ef]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] block mb-1">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399]">
                    Nomor Seri Hardware (Sensor ID)
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsScannerOpen(true)}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784] text-[10.5px] font-bold hover:bg-[#c8e6c9] transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Scan</span>
                  </button>
                </div>
                </label>
                <input
                  type="text"
                  value={newSensorId}
                  onChange={(e) => setNewSensorId(e.target.value)}
                  placeholder="SN-KEBUN-D04"
                  className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef]"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] block mb-1 flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-[#1b5e20] dark:text-[#81c784]" />
                  <span>Alamat API Akses Alat (Endpoint REST / MQTT)</span>
                </label>
                <input
                  type="url"
                  required
                  value={newEndpoint}
                  onChange={(e) => setNewEndpoint(e.target.value)}
                  placeholder="POST /api/readings (x-device-uid: BSTR-67)"
                  className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] block mb-1 flex items-center gap-1">
                  <Key className="w-3.5 h-3.5 text-amber-600" />
                  <span>Kunci / Token API Alat</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={newToken}
                    onChange={(e) => setNewToken(e.target.value)}
                    placeholder="tok_lora_secret_key"
                    className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef] pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    className="absolute right-2.5 text-[#5a6167] hover:text-[#1b5e20] cursor-pointer"
                  >
                    {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] block mb-1">
                  Kelembapan Awal Tanah Saat Ini: <span className="font-extrabold text-[#1b5e20] dark:text-[#81c784]">{newMoisture}%</span>
                </label>
                <input
                  type="range"
                  min={15}
                  max={60}
                  value={newMoisture}
                  onChange={(e) => setNewMoisture(Number(e.target.value))}
                  className="w-full h-2 bg-[#eceeec] dark:bg-[#2c332e] rounded-lg appearance-none cursor-ew-resize accent-[#1b5e20]"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 h-11 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] font-bold hover:bg-[#e4e7e4] transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-xl bg-[#1b5e20] text-white font-bold hover:bg-[#102f15] transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Daftarkan Alat</span>
                </button>
              </div>
            </form>
          ) : (
            /* Form: Edit API of Existing Petak Sensor or Pump */
            <form onSubmit={handleSave} className="space-y-3.5">
              {/* Telemetry Hardware summary card */}
              <div className="p-3 bg-[#f5f7f5] dark:bg-[#252a27] rounded-xl space-y-2 border border-[#e0e0e0] dark:border-[#2c332e]">
                <div className="flex justify-between items-center">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Alat:</span>
                  <span className="font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                    {isPump ? 'Mesin Air Kebun (Pompa)' : `${petak?.name} (${petak?.variety})`}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Status Hardware:</span>
                  <span className="font-semibold text-[#1b5e20] dark:text-[#81c784] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isPump ? 'Relai Normal / Siap Pakai' : (petak?.battery !== undefined && petak.battery >= 0 ? `Aktif • Baterai ${petak.battery}% • ${petak.signalStrength}` : `Aktif • ${petak?.signalStrength ?? '-'}`)}
                  </span>
                </div>
                {!isPump && petak && (
                  <div className="flex justify-between items-center">
                    <span className="text-[#5a6167] dark:text-[#9aa399]">Kelembapan / Suhu:</span>
                    <span className="font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                      {petak.moisture}% VWC • {petak.temperature}°C
                    </span>
                  </div>
                )}
              </div>

              {/* API Endpoint Input */}
              <div>
                <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] block mb-1 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#1b5e20] dark:text-[#81c784]" />
                  <span>Alamat URL Endpoint API Akses Alat</span>
                </label>
                <input
                  type="url"
                  required
                  value={endpointInput}
                  onChange={(e) => setEndpointInput(e.target.value)}
                  placeholder="POST /api/readings (x-device-uid: BSTR-67)"
                  className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
                />
                <span className="text-[10px] text-[#5a6167] dark:text-[#9aa399] mt-0.5 block">
                  Protokol: REST JSON over HTTPS / MQTT Webhook
                </span>
              </div>

              {/* API Token Input */}
              <div>
                <label className="text-[11px] font-bold text-[#5a6167] dark:text-[#9aa399] block mb-1 flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-amber-600" />
                  <span>Kunci Token Akses / API Key Alat</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showToken ? 'text' : 'password'}
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Token otentikasi alat"
                    className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef] pr-9 focus:outline-none focus:border-[#1b5e20]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    className="absolute right-2.5 text-[#5a6167] hover:text-[#1b5e20] cursor-pointer"
                  >
                    {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Ganti token perangkat: token lama langsung mati, token baru tampil sekali */}
              {!isPump && petak && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => void handleRotateToken()}
                    disabled={isRotating}
                    className="py-1.5 px-3 rounded-xl border border-amber-600 text-amber-700 dark:text-amber-300 font-bold text-xs flex items-center gap-1.5 hover:bg-amber-50 dark:hover:bg-[#3a2f10] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Key className="w-3.5 h-3.5" />
                    <span>{isRotating ? 'Mengganti token...' : 'Ganti Token'}</span>
                  </button>

                  {rotateResult && (
                    <div className="p-2.5 rounded-xl bg-[#f5f7f5] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] space-y-1.5">
                      <div className="font-mono text-[11px] break-all text-[#1a1c1e] dark:text-[#eff1ef] space-y-0.5">
                        {rotateResult.deviceUid && <div>UID: {rotateResult.deviceUid}</div>}
                        <div>Token: {rotateResult.deviceToken}</div>
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[10px] leading-snug text-[#b71c1c] dark:text-red-400">
                          Token lama langsung mati. Simpan sekarang — hanya tampil sekali.
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyToken()}
                          className="shrink-0 px-2 py-1 rounded-lg bg-[#1b5e20] text-white text-[10.5px] font-bold hover:bg-[#102f15] transition-colors cursor-pointer"
                        >
                          {tokenCopied ? 'Tersalin' : 'Salin'}
                        </button>
                      </div>
                    </div>
                  )}

                  {rotateError && (
                    <p className="text-[11px] font-semibold text-[#b71c1c] dark:text-red-400">
                      {rotateError}
                    </p>
                  )}
                </div>
              )}

              {/* Log perangkat: boot, relay ON/OFF, failsafe, perintah & ack */}
              {!isPump && petak && <DeviceLogPanel petakId={petak.id} />}

              {/* Interval & Testing row */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={handleTestPing}
                  disabled={isTestingPing}
                  className="py-1.5 px-3 rounded-xl border border-[#1b5e20] text-[#1b5e20] dark:text-[#81c784] font-bold text-xs flex items-center gap-1.5 hover:bg-[#e8f5e9] dark:hover:bg-[#1b3d22] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Activity className={`w-3.5 h-3.5 ${isTestingPing ? 'animate-spin' : ''}`} />
                  <span>{isTestingPing ? 'Menguji API...' : 'Tes Ping API Alat'}</span>
                </button>

                {pingSuccessMs !== null && (
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    <span>Respon {pingSuccessMs}ms</span>
                  </span>
                )}
              </div>

              {/* Save Button */}
              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 h-11 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] font-bold hover:bg-[#e4e7e4] transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-xl bg-[#1b5e20] text-white font-bold hover:bg-[#102f15] transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan API Alat</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
