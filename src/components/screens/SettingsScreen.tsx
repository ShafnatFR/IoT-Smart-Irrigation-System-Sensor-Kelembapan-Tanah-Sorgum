import React, { useState } from 'react';
import {
  ChevronRight,
  Battery,
  Wifi,
  Fan,
  Radio,
  Copy,
  Eye,
  EyeOff,
  Activity,
  Check,
  Save,
  RotateCcw,
  MessageSquare,
  Send,
  Sun,
  Moon,
  Sliders,
  PlusCircle,
  Globe,
  Key,
} from 'lucide-react';
import { PetakData, SettingsState } from '../../types';

interface SettingsScreenProps {
  petaks: PetakData[];
  settings: SettingsState;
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
  petaks,
  settings,
  onUpdateSettings,
  onResetSettings,
  onOpenDeviceModal,
  onOpenWhatsAppPreview,
  darkMode,
  onToggleDarkMode,
  fontSizePercent,
  onFontSizeChange,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [isPinging, setIsPinging] = useState(false);
  const [phoneInput, setPhoneInput] = useState(settings.whatsappNumber);
  const [phoneSavedToast, setPhoneSavedToast] = useState(false);
  const [saveToast, setSaveToast] = useState(false);

  const handleCopyApiUrl = () => {
    navigator.clipboard.writeText(settings.apiUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleCheckConnection = () => {
    setIsPinging(true);
    setTimeout(() => {
      setIsPinging(false);
      onUpdateSettings({ isDeviceConnected: true, lastPingMs: Math.floor(32 + Math.random() * 15) });
    }, 800);
  };

  const handleSavePhone = () => {
    onUpdateSettings({ whatsappNumber: phoneInput });
    setPhoneSavedToast(true);
    setTimeout(() => setPhoneSavedToast(false), 2500);
  };

  const handleSaveAll = () => {
    onUpdateSettings({ whatsappNumber: phoneInput });
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 3000);
  };

  return (
    <div className="space-y-5 pb-20 md:pb-6 pt-1 md:pt-2">
      {/* Toast notifications */}
      {saveToast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-[#1b5e20] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <Check className="w-4 h-4" />
          <span>Pengaturan Kebun Berhasil Disimpan!</span>
        </div>
      )}

      {/* Section 1: Alat-Alat di Kebun */}
      <div className="space-y-2.5 md:grid md:grid-cols-2 md:gap-4 md:space-y-0 md:items-start">
        <div className="md:col-span-2 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784]" />
            <h2 className="text-[14.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
              Alat-Alat di Kebun
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenDeviceModal(undefined, false, true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-dashed border-[#1b5e20] dark:border-[#81c784] text-[#1b5e20] dark:text-[#81c784] hover:bg-[#e8f5e9]/70 dark:hover:bg-[#1b3d22]/30 font-bold text-[11px] transition-all cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>+ Tambah Alat</span>
            </button>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#c7ecc5] dark:bg-[#1b4322] text-[#022109] dark:text-[#91d78a] text-[11px] font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#1b5e20] dark:bg-[#81c784]" />
              <span>Semua Normal</span>
            </div>
          </div>
        </div>

        {/* List of hardware */}
        <div className="md:col-span-2 grid md:grid-cols-2 gap-2 md:gap-3">
          {/* Sensors A, B, C, etc. */}
          {petaks.map((petak) => (
            <button
              key={petak.id}
              onClick={() => onOpenDeviceModal(petak, false, false)}
              className="w-full bg-white dark:bg-[#1e2220] rounded-2xl p-3 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs flex items-center justify-between hover:border-[#1b5e20] transition-colors text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] text-[#1b5e20] dark:text-[#81c784] flex items-center justify-center shrink-0">
                  <Radio className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                      Pencatat Tanah {petak.name}
                    </span>
                    <span className="px-1.5 py-0.2 rounded-md bg-[#1b5e20] text-white text-[9px] font-bold">
                      • Aktif
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                    <span className="flex items-center gap-1">
                      <Battery className="w-3.5 h-3.5 text-[#1b5e20]" />
                      Baterai {petak.battery}%
                    </span>
                    <span className="flex items-center gap-1">
                      <Wifi className="w-3 h-3 text-blue-500" />
                      Sambungan {petak.signalStrength}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-[#1b5e20] dark:text-[#81c784] font-semibold mt-1">
                    <Globe className="w-3 h-3" />
                    <span className="truncate max-w-[200px]">
                      {petak.apiEndpoint ? petak.apiEndpoint.replace('https://', '') : 'Klik untuk isi akses API'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 text-[#5a6167] group-hover:text-[#1b5e20]">
                <span className="text-[10px] font-bold hidden sm:inline">Atur API</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </button>
          ))}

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
                  <span className="px-2 py-0.5 rounded-full bg-[#c7ecc5] text-[#022109] text-[9.5px] font-bold">
                    • Siap Pakai
                  </span>
                </div>
                <div className="text-[11px] text-[#5a6167] dark:text-[#9aa399] mt-0.5">
                  Siap Mengalirkan Air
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

        </div>
      </div>

      {/* Grid 2 kolom: koneksi+notifikasi kiri, teks+tombol kanan */}
      <div className="md:grid md:grid-cols-2 md:gap-4 md:items-start space-y-5 md:space-y-0">
      <div className="space-y-5">
      {/* Section 2: Koneksi Alat ke HP */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-[#1b5e20] dark:text-[#81c784]" />
            <h2 className="text-[14.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
              Koneksi Alat ke HP
            </h2>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1b5e20] text-white text-[10.5px] font-bold">
            <Check className="w-3 h-3 stroke-[3]" />
            <span>Alat Terhubung Baik</span>
          </div>
        </div>

        <div className="bg-white dark:bg-[#1e2220] rounded-2xl p-4 border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs space-y-3.5">
          {/* Alamat Sambungan Alat */}
          <div>
            <label className="text-[11px] font-medium text-[#5a6167] dark:text-[#9aa399] block mb-1">
              Alamat Sambungan Alat
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                readOnly
                value={settings.apiUrl}
                aria-label="Alamat Sambungan Alat API"
                className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef] pr-9"
              />
              <button
                onClick={handleCopyApiUrl}
                aria-label="Salin Alamat Sambungan Alat"
                className="absolute right-2.5 text-[#5a6167] hover:text-[#1b5e20] transition-colors"
              >
                {copiedUrl ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Kata Sandi Alat */}
          <div>
            <label className="text-[11px] font-medium text-[#5a6167] dark:text-[#9aa399] block mb-1">
              Kata Sandi Alat
            </label>
            <div className="relative flex items-center">
              <input
                type={showPassword ? 'text' : 'password'}
                readOnly
                value="secret-iot-lora-token-kelembapan-2024"
                aria-label="Kata Sandi Token Alat"
                className="w-full bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] rounded-xl px-3 py-2 text-xs font-mono text-[#1a1c1e] dark:text-[#eff1ef] pr-9"
              />
              <button
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Sembunyikan Sandi' : 'Tampilkan Sandi'}
                className="absolute right-2.5 text-[#5a6167] hover:text-[#1b5e20] transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Test Connection Button & Status (Button moved to the right) */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1b5e20] dark:text-[#81c784]">
              <span className="w-2 h-2 rounded-full bg-[#1b5e20] dark:bg-[#81c784] animate-pulse" />
              <span>Terhubung Lancar ({settings.lastPingMs}ms)</span>
            </div>

            <button
              onClick={handleCheckConnection}
              disabled={isPinging}
              className="py-2 px-3.5 rounded-xl border border-[#1b5e20] text-[#1b5e20] dark:text-[#81c784] font-bold text-xs flex items-center gap-1.5 hover:bg-[#e8f5e9] dark:hover:bg-[#1b3d22] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Activity className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`} />
              <span>{isPinging ? 'Memeriksa...' : 'Cek Sambungan Alat'}</span>
            </button>
          </div>
        </div>
      </div>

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
          onClick={handleSaveAll}
          className="w-full h-14 rounded-xl bg-[#1b5e20] hover:bg-[#102f15] active:scale-[0.99] text-white font-bold text-[15px] flex items-center justify-center gap-2 shadow-sm transition-all"
        >
          <Save className="w-4 h-4" />
          <span>Simpan Pengaturan</span>
        </button>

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
