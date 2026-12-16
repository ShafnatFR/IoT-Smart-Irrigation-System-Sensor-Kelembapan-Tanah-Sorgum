import React from 'react';
import { X, CheckCircle2, Radio, Droplets } from 'lucide-react';
import { PetakData } from '../types';
import { DeviceLogPanel } from './DeviceLogPanel';
import { isPetakTerhubung } from '../utils/petaks';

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

// Hanya menampilkan detail telemetri. UID alat + token diterbitkan admin lewat Panel Admin.
export const DeviceDetailModal: React.FC<DeviceDetailModalProps> = ({ isOpen, onClose, petak }) => {
  if (!isOpen || !petak) return null;
  const terhubung = isPetakTerhubung(petak);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
        <div className="bg-[#1b5e20] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-emerald-200" />
            <h3 className="font-bold text-[15px] truncate">Detail Alat: {petak.name}</h3>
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
          <div className="p-3 bg-[#f5f7f5] dark:bg-[#252a27] rounded-xl space-y-2 border border-[#e0e0e0] dark:border-[#2c332e]">
            <div className="flex justify-between items-center">
              <span className="text-[#5a6167] dark:text-[#9aa399]">Lahan:</span>
              <span className="font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                {petak.name}{petak.variety ? ' (' + petak.variety + ')' : ''}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#5a6167] dark:text-[#9aa399]">Status Hardware:</span>
              {terhubung ? (
                <span className="font-semibold text-[#1b5e20] dark:text-[#81c784] flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {petak.battery >= 0 ? `Aktif • Baterai ${petak.battery}%` : 'Aktif'}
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

          {terhubung ? (
            <DeviceLogPanel petakId={petak.id} />
          ) : (
            <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399]">
              Pemasangan alat IoT dan penerbitan token dilakukan admin lewat Panel Admin → Generator Kode API Alat.
            </p>
          )}

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] font-bold hover:bg-[#e4e7e4] transition-colors cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
