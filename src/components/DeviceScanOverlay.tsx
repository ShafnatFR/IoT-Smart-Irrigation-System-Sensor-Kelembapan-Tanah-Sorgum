import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImageUp, X } from 'lucide-react';

interface DeviceScanOverlayProps {
  onClose: () => void;
  onResult: (value: string) => void;
}

interface DetectedBarcode {
  rawValue: string;
}

type BarcodeDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]>;
};

type DetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

type JsQrFn = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { inversionAttempts?: 'dontInvert' | 'attemptBoth' | 'invertFirst' }
) => { data: string } | null;

const SCAN_FORMATS = ['qr_code', 'code_128', 'ean_13', 'data_matrix', 'code_39', 'upc_a'];

/**
 * Pemindai kode alat.
 * 1) BarcodeDetector bawaan Chromium (QR + barcode 1D) bila tersedia.
 * 2) Fallback jsQR (murni JS, hanya QR) untuk Safari/Firefox — di-load dinamis
 *    supaya bundle utama tetap ringan.
 * 3) Unggah foto kode, untuk perangkat tanpa kamera atau izin kamera ditolak.
 * ponytail: barcode 1D di Safari/Firefox belum terbaca (butuh zxing-wasm);
 * tambahkan kalau label alat benar-benar memakai Code128.
 */
export const DeviceScanOverlay: React.FC<DeviceScanOverlayProps> = ({ onClose, onResult }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFileMode, setIsFileMode] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: number | null = null;
    let stopped = false;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const DetectorCtor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    let nativeDetector: BarcodeDetectorLike | null = null;
    let jsQr: JsQrFn | null = null;

    const decodeFrame = async (): Promise<string | null> => {
      const video = videoRef.current;
      if (!video || !ctx || !video.videoWidth) return null;

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      if (nativeDetector) {
        try {
          const found = await nativeDetector.detect(canvas);
          return found[0]?.rawValue?.trim() || null;
        } catch {
          return null;
        }
      }
      if (jsQr) {
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return jsQr(frame.data, frame.width, frame.height, { inversionAttempts: 'attemptBoth' })?.data?.trim() || null;
      }
      return null;
    };

    const start = async () => {
      if (DetectorCtor) {
        try {
          nativeDetector = new DetectorCtor({ formats: SCAN_FORMATS });
        } catch {
          nativeDetector = null;
        }
      }
      if (!nativeDetector) {
        try {
          const mod = await import('jsqr');
          jsQr = (mod.default || mod) as unknown as JsQrFn;
        } catch {
          setError('Pemindai kode tidak bisa dimuat. Ketik nomor seri manual atau unggah foto kode.');
          return;
        }
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Kamera tidak tersedia di perangkat ini. Unggah foto kode alat di bawah.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        setError('Izin kamera ditolak. Unggah foto kode alat di bawah, atau ketik nomor seri manual.');
        return;
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }

      const tick = async () => {
        if (stopped) return;
        const raw = await decodeFrame();
        if (raw) {
          stopped = true;
          onResult(raw);
          return;
        }
        if (!stopped) timer = window.setTimeout(tick, 300);
      };
      tick();
    };

    start();

    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [onResult]);

  const handleFile = async (file: File) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    try {
      const bitmap = await createImageBitmap(file);
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      ctx.drawImage(bitmap, 0, 0);

      const DetectorCtor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
      if (DetectorCtor) {
        try {
          const found = await new DetectorCtor({ formats: SCAN_FORMATS }).detect(canvas);
          const raw = found[0]?.rawValue?.trim();
          if (raw) {
            onResult(raw);
            return;
          }
        } catch {
          /* lanjut ke jsQR */
        }
      }

      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const mod = await import('jsqr');
      const jsQr = (mod.default || mod) as unknown as JsQrFn;
      const code = jsQr(frame.data, frame.width, frame.height, { inversionAttempts: 'attemptBoth' });
      if (code?.data?.trim()) {
        onResult(code.data.trim());
        return;
      }
      setError('Kode pada gambar tidak terbaca. Coba foto lebih dekat dan jelas, atau ketik manual.');
    } catch {
      setError('Gambar tidak bisa dibaca. Coba format JPG/PNG lain.');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-sm bg-white dark:bg-[#1e2220] rounded-2xl overflow-hidden shadow-2xl">
        <div className="bg-[#1b5e20] text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-emerald-200" />
            <h3 className="font-bold text-[14px]">Scan Kode Alat</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup kamera"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 text-white" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {!isFileMode && (
            <div className="relative aspect-4/3 bg-black rounded-xl overflow-hidden">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-6 border-2 border-white/70 rounded-xl pointer-events-none" />
            </div>
          )}

          {error && <p className="text-[11px] font-semibold text-red-600 dark:text-red-400 leading-snug">{error}</p>}

          {!error && (
            <p className="text-[11px] text-[#5a6167] dark:text-[#9aa399] leading-snug">
              Arahkan kamera ke QR / barcode pada alat. Nomor seri terisi otomatis.
            </p>
          )}

          <label className="w-full h-10 rounded-xl border border-dashed border-[#1b5e20] dark:border-[#81c784] text-[#1b5e20] dark:text-[#81c784] font-bold flex items-center justify-center gap-1.5 hover:bg-[#e8f5e9] dark:hover:bg-[#1b3d22] transition-colors cursor-pointer text-xs">
            <ImageUp className="w-4 h-4" />
            <span>Unggah Foto Kode</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  setIsFileMode(true);
                  handleFile(file);
                }
              }}
            />
          </label>

          <button
            type="button"
            onClick={onClose}
            className="w-full h-10 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] text-[#5a6167] dark:text-[#9aa399] font-bold hover:bg-[#e4e7e4] transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
