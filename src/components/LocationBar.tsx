import React, { useEffect, useState } from 'react';
import { MapPin, LocateFixed, RefreshCw, Pencil, Check } from 'lucide-react';
import { fetchWeather, loadLocation, reverseGeocode, saveLocation, type FarmLocation } from '../utils/weather';

interface LocationBarProps {
  variant?: 'compact' | 'full';
  current?: FarmLocation;
  onSaved?: (loc: FarmLocation) => void;
}

/**
 * Satu sumber logika lokasi kebun: dipakai ringkas di Beranda (variant="compact")
 * dan lengkap di Pengaturan (variant="full"). Ditampilkan sebagai nama tempat,
 * koordinat hanya muncul di tooltip & saat mengedit.
 */
export const LocationBar: React.FC<LocationBarProps> = ({ variant = 'compact', current, onSaved }) => {
  const start = current ?? loadLocation();
  const [loc, setLoc] = useState<FarmLocation>(start);
  const [open, setOpen] = useState<boolean>(variant === 'full');
  const [latInput, setLatInput] = useState<string>(String(start.lat));
  const [lonInput, setLonInput] = useState<string>(String(start.lon));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const compact = variant === 'compact';

  // Lengkapi nama tempat sekali saat mount kalau lokasi tersimpan belum punya nama.
  useEffect(() => {
    if (loc.name) return;
    let alive = true;
    reverseGeocode(loc.lat, loc.lon).then((name) => {
      if (alive && name) setLoc((prev) => ({ ...prev, name }));
    });
    return () => {
      alive = false;
    };
    // sengaja sekali jalan
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const readInput = (): FarmLocation | null => {
    const lat = Number(latInput);
    const lon = Number(lonInput);
    if (!latInput.trim() || !lonInput.trim() || Number.isNaN(lat) || Number.isNaN(lon)) {
      setMessage({ ok: false, text: 'Isi lintang dan bujur dulu' });
      return null;
    }
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      setMessage({ ok: false, text: 'Lintang maks 90, bujur maks 180' });
      return null;
    }
    return { lat, lon };
  };

  const handleSave = async () => {
    const input = readInput();
    if (!input) return;
    setBusy(true);
    setMessage(null);
    try {
      const place = await reverseGeocode(input.lat, input.lon);
      const next = saveLocation({ ...input, name: place || undefined });
      setLoc(next);
      onSaved?.(next);
      setMessage({ ok: true, text: place ? `Tersimpan: ${place}` : 'Lokasi tersimpan' });
      if (compact) setOpen(false);
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Lokasi gagal disimpan' });
    } finally {
      setBusy(false);
    }
  };

  const handleCheck = async () => {
    const input = readInput();
    if (!input) return;
    setBusy(true);
    setMessage(null);
    try {
      const [w, place] = await Promise.all([fetchWeather(input), reverseGeocode(input.lat, input.lon)]);
      const now = w.hourly[0];
      const where = place ? ` di ${place}` : '';
      setMessage({ ok: true, text: `Lokasi OK${where} - ${now.temp}\u00b0C ${now.condition}` });
    } catch {
      setMessage({ ok: false, text: 'Gagal cek lokasi, coba lagi' });
    } finally {
      setBusy(false);
    }
  };

  const handleUseDeviceLocation = () => {
    if (!navigator.geolocation) {
      setMessage({ ok: false, text: 'Perangkat ini tidak punya GPS' });
      return;
    }
    setBusy(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        setLatInput(String(lat));
        setLonInput(String(lon));
        try {
          const [w, place] = await Promise.all([fetchWeather({ lat, lon }), reverseGeocode(lat, lon)]);
          const now = w.hourly[0];
          setMessage({
            ok: true,
            text: place ? `GPS: ${place} - ${now.temp}\u00b0C ${now.condition}` : `GPS OK - ${now.temp}\u00b0C ${now.condition}`,
          });
        } catch {
          setMessage({ ok: false, text: 'GPS dapat, cuaca gagal dimuat' });
        } finally {
          setBusy(false);
        }
      },
      (err) => {
        setBusy(false);
        setMessage({
          ok: false,
          text: err.code === err.PERMISSION_DENIED ? 'Izin lokasi ditolak' : 'Lokasi perangkat gagal dibaca',
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const messageLine = message && (
    <span
      className={`${compact ? 'text-[10.5px]' : 'text-[11.5px]'} font-bold ${
        message.ok ? 'text-[#1b5e20] dark:text-[#81c784]' : 'text-red-600'
      }`}
    >
      {message.text}
    </span>
  );

  const coordLabel = `${loc.lat.toFixed(4)}\u00b0, ${loc.lon.toFixed(4)}\u00b0`;
  const placeLabel = loc.name || coordLabel;

  if (compact && !open) {
    return (
      <div className="flex items-center gap-2 text-[11px] rounded-xl bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] px-3 py-2">
        <MapPin className="w-3.5 h-3.5 text-[#1b5e20] dark:text-[#81c784] shrink-0" />
        <span className="text-[#5a6167] dark:text-[#9aa399] font-semibold shrink-0">Lokasi Kebun</span>
        <span className="font-semibold text-[#1a1c1e] dark:text-[#eff1ef] truncate" title={coordLabel}>
          {placeLabel}
        </span>
        <button
          onClick={() => {
            setOpen(true);
            setMessage(null);
          }}
          className="ml-auto inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-[#1b5e20] dark:text-[#81c784] font-bold hover:bg-[#e8f5e9] dark:hover:bg-[#1b3d22] transition-colors shrink-0"
        >
          <Pencil className="w-3 h-3" /> Ubah
        </button>
      </div>
    );
  }

  const inputClass = `px-2 py-1 rounded-lg border border-[#e0e0e0] dark:border-[#2c332e] bg-white dark:bg-[#1e2220] text-[#1a1c1e] dark:text-[#eff1ef] font-mono ${
    compact ? 'w-20 text-[11px]' : 'w-28 text-[12.5px]'
  }`;

  return (
    <div
      className={`rounded-xl bg-[#f8faf8] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] ${
        compact ? 'px-3 py-2 space-y-1.5' : 'p-3.5 space-y-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <MapPin className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#1b5e20] dark:text-[#81c784] shrink-0`} />
        <span
          className={`${compact ? 'text-[11px]' : 'text-[12.5px]'} text-[#5a6167] dark:text-[#9aa399] font-semibold`}
        >
          Lokasi Kebun
        </span>
        <span
          className={`${compact ? 'text-[11px]' : 'text-[12.5px]'} font-bold text-[#1a1c1e] dark:text-[#eff1ef] truncate max-w-[52%]`}
          title={coordLabel}
        >
          {placeLabel}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`${compact ? 'text-[10px]' : 'text-[11px]'} text-[#9aa399] font-semibold`}>Koordinat:</span>
        <div className="inline-flex items-center gap-1 rounded-lg border border-[#e0e0e0] dark:border-[#2c332e] bg-white dark:bg-[#1e2220] px-1.5 py-0.5">
          <input
            value={latInput}
            onChange={(e) => setLatInput(e.target.value)}
            inputMode="decimal"
            aria-label="Lintang kebun"
            placeholder="Lintang"
            className="w-16 bg-transparent text-[#1a1c1e] dark:text-[#eff1ef] font-mono outline-none"
          />
          <span className="text-[#9aa399] font-mono">{'\u00b0'}</span>
        </div>
        <div className="inline-flex items-center gap-1 rounded-lg border border-[#e0e0e0] dark:border-[#2c332e] bg-white dark:bg-[#1e2220] px-1.5 py-0.5">
          <input
            value={lonInput}
            onChange={(e) => setLonInput(e.target.value)}
            inputMode="decimal"
            aria-label="Bujur kebun"
            placeholder="Bujur"
            className="w-16 bg-transparent text-[#1a1c1e] dark:text-[#eff1ef] font-mono outline-none"
          />
          <span className="text-[#9aa399] font-mono">{'\u00b0'}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={handleUseDeviceLocation}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1b5e20] hover:bg-[#102f15] text-white text-[11px] font-bold transition-colors disabled:opacity-60"
        >
          <LocateFixed className="w-3.5 h-3.5" /> {busy ? 'Membaca...' : 'Lokasi Perangkat'}
        </button>
        <button
          onClick={handleCheck}
          disabled={busy}
          title="Cek lokasi ke cuaca"
          aria-label="Cek lokasi ke cuaca"
          className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white dark:bg-[#1e2220] border border-[#e0e0e0] dark:border-[#2c332e] text-[#5a6167] dark:text-[#9aa399] hover:text-[#1b5e20] dark:hover:text-[#81c784] transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
        </button>
        <button
          onClick={handleSave}
          disabled={busy}
          className="inline-flex items-center gap-1 text-[#1b5e20] dark:text-[#81c784] text-[11px] font-bold underline underline-offset-2 hover:no-underline transition-all disabled:opacity-60"
        >
          <Check className="w-3.5 h-3.5" /> Simpan Lokasi
        </button>
        {compact && (
          <button
            onClick={() => {
              setOpen(false);
              setMessage(null);
              setLatInput(String(loc.lat));
              setLonInput(String(loc.lon));
            }}
            className="text-[11px] font-semibold text-[#5a6167] dark:text-[#9aa399] hover:text-[#1a1c1e] dark:hover:text-[#eff1ef]"
          >
            Batal
          </button>
        )}
      </div>

      {messageLine}
    </div>
  );
};
