import React from 'react';
import { X, Battery, Wifi, Cpu, Thermometer, Droplets, CheckCircle2 } from 'lucide-react';
import { PetakData } from '../types';

interface DeviceDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  petak?: PetakData | null;
  isPump?: boolean;
}

export const DeviceDetailModal: React.FC<DeviceDetailModalProps> = ({
  isOpen,
  onClose,
  petak,
  isPump = false,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] overflow-hidden shadow-2xl">
        <div className="bg-[#1b5e20] text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-white" />
            <h3 className="font-bold text-[15px]">
              {isPump ? 'Detail Mesin Air Kebun' : `Detail ${petak?.name || 'Sensor'}`}
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup Detail Alat"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4 text-white" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-[#1a1c1e] dark:text-[#eff1ef] text-xs">
          {isPump ? (
            <>
              <div className="p-3 bg-[#f5f7f5] dark:bg-[#252a27] rounded-xl space-y-2 border border-[#e0e0e0] dark:border-[#2c332e]">
                <div className="flex justify-between">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Tipe Mesin:</span>
                  <span className="font-semibold">Submersible Pump 2HP - DC Solar</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Status Relai:</span>
                  <span className="font-semibold text-[#1b5e20] dark:text-[#81c784] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Normal / Siaga
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Level Tangki Air:</span>
                  <span className="font-semibold text-blue-600">88% (Cukup untuk 4x siram)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Protokol:</span>
                  <span className="font-mono">MQTT over TLS / LoRa 915MHz</span>
                </div>
              </div>
            </>
          ) : petak ? (
            <>
              <div className="p-3 bg-[#f5f7f5] dark:bg-[#252a27] rounded-xl space-y-2 border border-[#e0e0e0] dark:border-[#2c332e]">
                <div className="flex justify-between">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Nomor Serial:</span>
                  <span className="font-mono font-semibold">{petak.sensorId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Perangkat Keras:</span>
                  <span className="font-semibold">{petak.hardwareModel}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Daya Baterai:</span>
                  <span className="font-bold text-[#1b5e20] dark:text-[#81c784] flex items-center gap-1">
                    <Battery className="w-4 h-4" /> {petak.battery}%
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Koneksi Sinyal:</span>
                  <span className="font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1">
                    <Wifi className="w-3.5 h-3.5" /> {petak.signalStrength} (-68 dBm)
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Suhu Tanah Lapangan:</span>
                  <span className="font-semibold flex items-center gap-1">
                    <Thermometer className="w-3.5 h-3.5 text-amber-500" /> {petak.temperature}°C
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5a6167] dark:text-[#9aa399]">Kelembapan Volumetrik:</span>
                  <span className="font-bold text-[#1b5e20] dark:text-[#81c784] flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5" /> {petak.moisture}% VWC
                  </span>
                </div>
              </div>
            </>
          ) : null}

          <button
            onClick={onClose}
            className="w-full h-10 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] text-[#191c1b] dark:text-[#eff1ef] font-bold text-xs hover:bg-[#e4e7e4] transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
