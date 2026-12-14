import React, { useState } from 'react';
import {
  ChevronRight,
  Fan,
  Radio,
  PlusCircle,
  Check,
  RotateCcw,
  MessageSquare,
  Send,
  Sun,
  Moon,
  Sliders,
  Globe,
  Key,
} from 'lucide-react';
import { LocationBar } from '../LocationBar';
import { createPetak } from '../../utils/dataApi';
import { PetakData, SettingsState } from '../../types';

interface SettingsScreenProps {
  settings: SettingsState;
  petaks: PetakData[];
  onDeviceAdded: () => void;
  onUpdateSettings: (newSettings: Partial<SettingsState>) => void;
  onResetSettings: () => void;
  onOpenDeviceModal: (petak?: PetakData, isPump?: boolean, isAddingNew?: boolean) => void;
  onOpenWhatsAppPreview: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  fontSizePercent: number;
  onFontSizeChange: (val: number) => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  petaks,
  onDeviceAdded,
  onUpdateSettings,
  onResetSettings,
  onOpenDeviceModal,
  onOpenWhatsAppPreview,
  darkMode,
  onToggleDarkMode,
  fontSizePercent,
  onFontSizeChange,
}) => {
  const [phoneInput, setPhoneInput] = useState(settings.whatsappNumber);
  const [phoneSavedToast, setPhoneSavedToast] = useState(false);

  const handleSavePhone = () => {
    onUpdateSettings({ whatsappNumber: phoneInput });
    setPhoneSavedToast(true);
    setTimeout(() => setPhoneSavedToast(false), 2500);
  };

  // Tambah alat: simpan ke server (POST /api/petaks), token tampil sekali.
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUid, setNewUid] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ deviceUid: string; deviceToken: string } | null>(null);

  const handleCreateDevice = async () => {
    if (!newName.trim() || !newUid.trim()) {
      setAddError('Nama petak dan Device UID wajib diisi.');
      return;
    }
    setAddBusy(true);
    setAddError(null);
    const res = await createPetak({ name: newName.trim(), deviceUid: newUid.trim() });
    setAddBusy(false);
    if (!res.ok) {
      setAddError(res.error ?? 'Gagal menyimpan alat. Pastikan sudah login.');
      return;
    }
    setIssued({ deviceUid: res.petak?.device_uid ?? newUid.trim(), deviceToken: res.deviceToken ?? '' });
    setNewName('');
    setNewUid('');
    onDeviceAdded();
  };


  // Status koneksi dihitung dari alat akun (GET /api/petaks), bukan label tetap.
  const connectedPetaks = petaks.filter((p) => p.lastWatered !== 'Belum pernah terhubung').length;
  const connectionLabel = petaks.length === 0
    ? 'Belum Ada Alat'
    : connectedPetaks === 0
      ? 'Alat Belum Terhubung'
      : 'Semua Normal';
  const connectionOk = connectedPetaks > 0;

  return (
    <div className="space-y-5 pb-20 md:pb-6 pt-1 md:pt-2">
      {/* Section 0: Lokasi Kebun (dipakai cuaca live) */}
      <div className="space-y-2.5">
        <LocationBar variant="full" />
      </div>

      {/* Section 1: Koneksi IoT Penyiraman */}
      <div className="space-y-2.5 md:grid md:grid-cols-2 md:gap-4 md:space-y-0 md:items-start">
        <div className="md:col-span-2 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784]" />
            <h2 className="text-[14.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
              Koneksi IoT Penyiraman
            </h2>
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-semibold ${
                connectionOk
                  ? 'bg-[#c7ecc5] dark:bg-[#1b4322] text-[#022109] dark:text-[#91d78a]'
                  : 'bg-[#ffdad6] dark:bg-[#3a1b18] text-[#b71c1c] dark:text-[#ffb4ab]'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${connectionOk ? 'bg-[#1b5e20] dark:bg-[#81c784]' : 'bg-[#b71c1c]'}`} />
              <span>{connectionLabel}</span>
            </div>
          </div>
        </div>

        {/* List of hardware */}
        <div className="md:col-span-2 grid md:grid-cols-2 gap-2 md:gap-3">
          {/* Petak nyata dari akun (GET /api/petaks) */}
          {petaks.map((petak) => {
            const belumTerhubung = petak.lastWatered === 'Belum pernah terhubung';
            return (
              <button
                key={petak.id}
                onClick={() => onOpenDeviceModal(petak, false, false)}
                className="w-full bg-white dark:bg-[#1e2220] rounded-2xl p-3 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs flex items-center justify-between hover:border-[#1b5e20] transition-colors text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] text-[#41493e] dark:text-[#c4e9c2] flex items-center justify-center shrink-0">
                    <Radio className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[13.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                        {petak.name}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold ${belumTerhubung ? 'bg-[#ffdad6] text-[#b71c1c]' : 'bg-[#c7ecc5] text-[#022109]'}`}>
                        {belumTerhubung ? 'Belum Terhubung' : 'Aktif'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                      {petak.lastWatered}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-[#1b5e20] dark:text-[#81c784] font-semibold mt-1">
                      <Globe className="w-3 h-3" />
                      <span className="truncate max-w-[200px]">{petak.sensorId}</span>
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#5a6167] group-hover:text-[#1b5e20]" />
              </button>
            );
          })}
          {petaks.length === 0 && (
            <div className="md:col-span-2 rounded-2xl border border-dashed border-[#c8d6c8] dark:border-[#33503a] bg-white dark:bg-[#1a231c] px-4 py-5 text-center">
              <p className="text-[12px] text-[#5a6167] dark:text-[#9aa399]">
                Belum ada alat. Tekan Tambah Alat untuk mendaftarkan UID perangkat.
              </p>
            </div>
          )}

          {/* Mesin Air Kebun */}
          <button
            onClick={() => onOpenDeviceModal(undefined, true, false)}
            className="w-full bg-white dark:bg-[#1e2220] rounded-2xl p-3 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs flex items-center justify-between hover:border-[#1b5e20] transition-colors text-left cursor-pointer group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] text-[#41493e] dark:text-[#c4e9c2] flex items-center justify-center shrink-0">
                <Fan className="w-5 h-5 animate-[spin_10s_linear_infinite]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[13.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                    Mesin Air Kebun
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold ${connectionOk ? 'bg-[#c7ecc5] text-[#022109]' : 'bg-[#ffdad6] text-[#b71c1c]'}`}>
                    {connectionOk ? 'Siap Pakai' : 'Belum Terhubung'}
                  </span>
                </div>
                <div className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                  {connectionOk ? 'Siap Mengalirkan Air' : 'Belum ada alat yang kirim data'}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-[#1b5e20] dark:text-[#81c784] font-semibold mt-1">
                  <Globe className="w-3 h-3" />
                  <span className="truncate max-w-[200px]">
                    {settings.pumpApiEndpoint ? settings.pumpApiEndpoint.replace('https://', '') : 'Klik untuk isi API Pompa'}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 text-[#5a6167] group-hover:text-[#1b5e20]">
              <span className="text-[10px] font-bold hidden sm:inline">Atur API</span>
              <ChevronRight className="w-4 h-4" />
            </div>
          </button>
          {/* Tombol tambah alat di bawah daftar */}
          <button
            type="button"
            onClick={() => {
              setAddOpen((v) => !v);
              setAddError(null);
            }}
            className="md:col-span-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl border-2 border-dashed border-[#1b5e20] dark:border-[#81c784] text-[#1b5e20] dark:text-[#81c784] hover:bg-[#e8f5e9]/70 dark:hover:bg-[#1b3d22]/30 font-bold text-[12px] transition-all cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Tambah Alat</span>
          </button>

          {/* Form daftar alat: nama petak + Device UID */}
          {addOpen && (
            <div className="md:col-span-2 bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] space-y-2.5">
              <p className="text-[12px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Daftarkan Alat Baru</p>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama petak (mis. Petak A)"
                className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
              />
              <input
                value={newUid}
                onChange={(e) => setNewUid(e.target.value)}
                placeholder="Device UID (mis. KP-ESP32-01)"
                className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
              />
              {addError && <p className="text-[11px] text-[#b71c1c] font-semibold">{addError}</p>}
              <button
                onClick={handleCreateDevice}
                disabled={addBusy}
                className="w-full h-10 rounded-xl bg-[#1b5e20] text-white font-bold text-xs disabled:opacity-60"
              >
                {addBusy ? 'Menyimpan...' : 'Simpan & Terbitkan Token Alat'}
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
          )}

        </div>
      </div>

      {/* Grid 2 kolom: koneksi+notifikasi kiri, teks+tombol kanan */}
      <div className="md:grid md:grid-cols-2 md:gap-4 md:items-start space-y-5 md:space-y-0">
      <div className="space-y-5">
      {/* Section 3: Aturan Pengingat & Notifikasi */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 px-1">
          <MessageSquare className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784]" />
          <h2 className="text-[14.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
            Aturan Pengingat & Notifikasi
          </h2>
        </div>

        <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-4">
          {/* Kirim Kabar Jika Tanah Kering Di Bawah */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                Kirim Kabar Jika Tanah Kering Di Bawah:
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#ffdad6] text-[#b71c1c] text-xs font-extrabold">
                {settings.dryThreshold}% Batas Kering
              </span>
            </div>

            {/* Slider */}
            <input
              type="range"
              min={15}
              max={50}
              value={settings.dryThreshold}
              onChange={(e) => onUpdateSettings({ dryThreshold: Number(e.target.value) })}
              aria-label="Ambang batas kelembapan kering"
              className="w-full h-2 bg-[#eceeec] dark:bg-[#2c332e] rounded-lg appearance-none cursor-pointer accent-[#1b5e20]"
            />
            <div className="flex justify-between text-[11px] text-[#5a6167] dark:text-[#9aa399]">
              <span>15%</span>
              <span className="text-[#1b5e20] dark:text-[#81c784] font-medium">Rekomendasi: 28–35%</span>
              <span>50%</span>
            </div>
          </div>

          <hr className="border-[#f2f4f2] dark:border-[#2c332e]" />

          {/* Tampilan halaman Riwayat: grafik lama atau tabel */}
          <div className="space-y-2">
            <div>
              <h4 className="text-xs font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                Tampilan halaman Riwayat
              </h4>
              <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                Pilih grafik (versi lama) atau tabel untuk halaman Grafik
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['grafik', 'tabel'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => onUpdateSettings({ riwayatTampilan: mode })}
                  className={`px-3 py-2 rounded-xl text-xs font-bold capitalize transition-colors cursor-pointer ${
                    settings.riwayatTampilan === mode
                      ? 'bg-[#1b5e20] text-white'
                      : 'bg-[#f8faf8] dark:bg-[#252a27] text-[#1a1c1e] dark:text-[#eff1ef] border border-[#e0e0e0] dark:border-[#2c332e]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Toggle Kirim pesan ke WhatsApp */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                  Kirim pesan ke WhatsApp
                </h4>
                <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                  Kirim kabar langsung ke HP jika tanah mulai kering
                </p>
              </div>

              <button
                onClick={() => onUpdateSettings({ enableWhatsApp: !settings.enableWhatsApp })}
                role="switch"
                aria-checked={settings.enableWhatsApp}
                aria-label="Saklar notifikasi WhatsApp"
                className={`w-13 h-7 rounded-full p-1 transition-colors duration-200 cursor-pointer ${
                  settings.enableWhatsApp ? 'bg-[#1b5e20]' : 'bg-[#e0e0e0] dark:bg-[#383e39]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                    settings.enableWhatsApp ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Phone Number Input Row */}
            {settings.enableWhatsApp && (
              <div className="space-y-2 pt-1">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="+62 812-3456-7890"
                      aria-label="Nomor WhatsApp Penerima Notifikasi"
                      className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-medium text-[#1a1c1e] dark:text-[#eff1ef] focus:outline-none focus:border-[#1b5e20]"
                    />
                  </div>
                  <button
                    onClick={handleSavePhone}
                    className="px-4 py-2 rounded-xl bg-[#1b5e20] hover:bg-[#102f15] text-white font-bold text-xs flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{phoneSavedToast ? 'Tersimpan!' : 'Simpan'}</span>
                  </button>
                </div>

                {/* Pratinjau Alert Button */}
                <button
                  onClick={onOpenWhatsAppPreview}
                  className="text-xs text-[#075e54] dark:text-[#25d366] hover:underline font-bold flex items-center gap-1.5 pt-0.5 cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  Lihat Contoh Pesan Peringatan WhatsApp
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      </div>
      <div className="space-y-5">
      {/* Section 4: Ukuran Teks Aplikasi (Bisa digeser kanan & kiri) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784]" />
            <h2 className="text-[14.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
              Ukuran Teks Aplikasi
            </h2>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784]">
            {fontSizePercent}% {fontSizePercent === 100 ? '(Standar)' : fontSizePercent < 100 ? '(Kecil)' : fontSizePercent > 115 ? '(Sangat Besar)' : '(Besar)'}
          </span>
        </div>

        <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5a6167] dark:text-[#9aa399]">
              Geser slider ke kanan atau kiri:
            </span>
            {fontSizePercent !== 100 && (
              <button
                type="button"
                onClick={() => onFontSizeChange(100)}
                className="text-[11px] font-semibold text-[#1b5e20] dark:text-[#81c784] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Atur ke Standar</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <span className="text-[12px] font-bold text-[#5a6167] dark:text-[#9aa399]">A-</span>
            <input
              type="range"
              min={85}
              max={130}
              step={5}
              value={fontSizePercent}
              onChange={(e) => onFontSizeChange(Number(e.target.value))}
              aria-label="Geser untuk mengatur ukuran font aplikasi"
              className="w-full h-2.5 bg-[#eceeec] dark:bg-[#2c332e] rounded-lg appearance-none cursor-ew-resize accent-[#1b5e20] dark:accent-[#81c784]"
            />
            <span className="text-[16px] font-extrabold text-[#1a1c1e] dark:text-[#eff1ef]">A+</span>
          </div>

          <div className="flex justify-between text-[11px] text-[#5a6167] dark:text-[#9aa399]">
            <button type="button" onClick={() => onFontSizeChange(85)} className="hover:text-[#1b5e20] cursor-pointer">85% (Kecil)</button>
            <button type="button" onClick={() => onFontSizeChange(100)} className="hover:text-[#1b5e20] cursor-pointer font-bold">100% (Normal)</button>
            <button type="button" onClick={() => onFontSizeChange(115)} className="hover:text-[#1b5e20] cursor-pointer">115% (Besar)</button>
            <button type="button" onClick={() => onFontSizeChange(130)} className="hover:text-[#1b5e20] cursor-pointer">130% (Ekstra)</button>
          </div>

          <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] pt-1 border-t border-[#f2f4f2] dark:border-[#2c332e]">
            Contoh tampilan: Teks ini otomatis menyesuaikan ukuran font saat digeser ke kanan atau kiri.
          </p>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="space-y-2.5 pt-2">
        <button
          onClick={onResetSettings}
          className="w-full h-12 rounded-xl bg-white dark:bg-[#1e2220] border border-[#e0e0e0] dark:border-[#2c332e] text-[#41493e] dark:text-[#eff1ef] hover:bg-[#f2f4f2] active:scale-[0.99] font-semibold text-xs flex items-center justify-center gap-2 transition-all"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Kembalikan ke Setelan Awal</span>
        </button>
      </div>
      </div>
      </div>
    </div>
  );
};
