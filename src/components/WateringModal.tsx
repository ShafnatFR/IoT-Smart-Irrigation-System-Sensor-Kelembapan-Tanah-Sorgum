import React, { useState, useEffect, useRef } from 'react';
import {
  Droplets,
  CheckCircle,
  Minimize2,
  X,
  Play,
  Square,
  Pause,
} from 'lucide-react';
import { PetakData } from '../types';
import { fetchPumpStatus, isServerPetakId, startWatering, stopWatering } from '../utils/dataApi';

interface WateringModalProps {
  isOpen: boolean;
  isMinimized: boolean;
  onMinimize: () => void;
  onMaximize: () => void;
  onStopWatering: () => void;
  petak: PetakData;
  durationMinutes: number;
  onCompleteWatering: (petakId: string, durationMinutes: number, loggedByServer?: boolean) => void;
  onMoistureChange?: (petakId: string, moisture: number) => void;
  // true = dipulihkan setelah refresh: langsung anggap sesi server sedang berjalan.
  resume?: boolean;
  onSessionStart?: () => void;
}

export const WateringModal: React.FC<WateringModalProps> = ({
  isOpen,
  isMinimized,
  onMinimize,
  onMaximize,
  onStopWatering,
  petak,
  durationMinutes,
  onCompleteWatering,
  onMoistureChange,
  resume = false,
  onSessionStart,
}) => {
  const [secondsRemaining, setSecondsRemaining] = useState(durationMinutes * 60);
  const [isCompleted, setIsCompleted] = useState(false);
  // true = sesi ditutup alat/server (restart/putus), bukan selesai 15 menit: pompa bisa masih nyala.
  const [stoppedEarly, setStoppedEarly] = useState(false);
  const [isRunning, setIsRunning] = useState(Boolean(resume));
  const [flowRate, setFlowRate] = useState(2.1);
  // true kalau server sudah menerima perintah 'start' sesi ini, supaya jeda/lanjutkan
  // tidak mengirim start berulang (server akan menjawab 409).
  const [serverSession, setServerSession] = useState(Boolean(resume));
  const [serverError, setServerError] = useState<string | null>(null);
  // Petak asli (UUID) dikendalikan alat lewat server; petak contoh hanya simulasi lokal.
  const isDemo = !isServerPetakId(petak.id);
  // waiting = perintah terkirim, alat belum konfirmasi; on = alat sudah menyalakan pompa.
  const [pumpPhase, setPumpPhase] = useState<'idle' | 'waiting' | 'on'>(resume ? 'waiting' : 'idle');
  const [busy, setBusy] = useState(false);
  const pumpPhaseRef = useRef(pumpPhase);
  pumpPhaseRef.current = pumpPhase;
  // Koneksi alat menurut server: true online, false offline, null belum tahu / gagal cek.
  const [deviceOnline, setDeviceOnline] = useState<boolean | null>(null);
  // Cek status gagal berturut-turut (server restart / jaringan HP). 1-2 kali gagal = abaikan,
  // tetap pakai status terakhir; >= 3 kali baru diberi tahu.
  const [statusFails, setStatusFails] = useState(0);
  const noteStatus = (s: { online?: boolean } | null) => {
    if (!s) {
      setStatusFails((n) => n + 1);
      return;
    }
    setStatusFails(0);
    setDeviceOnline(s.online ?? null);
  };

  useEffect(() => {
    if (!isOpen) {
      setSecondsRemaining(durationMinutes * 60);
      setIsCompleted(false);
      setStoppedEarly(false);
      setIsRunning(false);
      setServerSession(false);
      setServerError(null);
      setPumpPhase('idle');
      setDeviceOnline(null);
      setStatusFails(0);
      return;
    }

    if (!isRunning) return;

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setIsCompleted(true);
          return 0;
        }
        return prev - 1;
      });


      // slight jitter in flow rate for realism
      setFlowRate((prev) => +(2.0 + Math.random() * 0.3).toFixed(1));
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, durationMinutes, petak.moisture, isRunning]);

  // Kelembapan naik proporsional terhadap waktu: mulai dari nilai awal petak,
  // berakhir tepat di target saat hitungan mundur habis.
  const totalSeconds = Math.max(1, durationMinutes * 60);
  const elapsedSeconds = Math.min(totalSeconds, totalSeconds - secondsRemaining);
  const targetMoisture = Math.max(38, petak.moisture);
  const currentMoisture =
    petak.moisture + (targetMoisture - petak.moisture) * (elapsedSeconds / totalSeconds);

  // Kartu petak di Beranda ikut naik selama menyiram (petak contoh saja).
  // Callback disimpan di ref: fungsi baru dari induk tiap render TIDAK memicu efek ini lagi.
  const onMoistureChangeRef = useRef(onMoistureChange);
  onMoistureChangeRef.current = onMoistureChange;
  const roundedMoisture = Math.round(currentMoisture);
  useEffect(() => {
    if (!isDemo) return;
    onMoistureChangeRef.current?.(petak.id, roundedMoisture);
  }, [roundedMoisture, petak.id, isDemo]);

  // Pantau status pompa di server selama sesi berjalan: konfirmasi alat, sisa waktu,
  // dan hentikan tampilan kalau alat tidak merespons (perintah kedaluwarsa/gagal).
  useEffect(() => {
    if (!isOpen || !serverSession) return;
    let stopped = false;
    const check = async () => {
      const s = await fetchPumpStatus(petak.id);
      if (stopped) return;
      noteStatus(s);
      if (!s) return;
      const cmd = s.command;
      if (s.running) {
        if (cmd?.action === 'start' && cmd.status === 'acked') setPumpPhase('on');
        if (s.started_at && s.duration_min) {
          const drift = Date.now() - new Date(s.server_time).getTime();
          const endMs = new Date(s.started_at).getTime() + s.duration_min * 60000 + drift;
          setSecondsRemaining(Math.max(0, Math.round((endMs - Date.now()) / 1000)));
        }
        return;
      }
      // Sesi sudah tidak berjalan di server.
      setServerSession(false);
      setIsRunning(false);
      setPumpPhase('idle');
      if (cmd?.action === 'start' && (cmd.status === 'expired' || cmd.status === 'failed') && pumpPhaseRef.current !== 'on') {
        setServerError('Alat tidak merespons dalam 60 detik (offline?). Pompa tidak menyala.');
      } else if (s.event_status === 'stopped') {
        // Alat melapor pompa OFF / restart: sesi ditutup server tapi bukan berarti selesai.
        setStoppedEarly(true);
      } else {
        setIsCompleted(true);
      }
    };
    // Menunggu konfirmasi alat: cek tiap 1 dtk (alat long-poll, biasanya < 1 dtk). Sudah nyala: tiap 3 dtk.
    let t: ReturnType<typeof setTimeout>;
    const loop = async () => {
      await check();
      if (!stopped) t = setTimeout(loop, pumpPhaseRef.current === 'on' ? 2000 : 1000);
    };
    void loop();
    return () => {
      stopped = true;
      clearTimeout(t);
    };
  }, [isOpen, serverSession, petak.id]);

  // Sebelum mulai: cek koneksi alat tiap 2 dtk. Mulai hanya boleh kalau alat ONLINE.
  useEffect(() => {
    if (!isOpen || isDemo || serverSession) return;
    let stopped = false;
    const check = async () => {
      const s = await fetchPumpStatus(petak.id);
      if (!stopped) noteStatus(s);
    };
    void check();
    const t = setInterval(check, 2000);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [isOpen, isDemo, serverSession, petak.id]);

  if (!isOpen) return null;

  // Mulai: petak asli harus diterima server dulu; tampilan tidak boleh "menyiram"
  // kalau perintah tidak sampai ke alat.
  const handleStart = async () => {
    setServerError(null);
    if (isDemo) {
      setIsRunning(true);
      return;
    }
    if (serverSession) {
      setIsRunning(true);
      return;
    }
    setBusy(true);
    const res = await startWatering(petak.id, durationMinutes);
    setBusy(false);
    if (!res.ok) {
      setServerError(res.error ?? 'Perintah ditolak server.');
      return;
    }
    setServerSession(true);
    setPumpPhase('waiting');
    setIsRunning(true);
    onSessionStart?.();
  };

  // Hentikan: petak asli kirim stop ke server; modal hanya ditutup kalau stop terkirim.
  const handleStop = async () => {
    setServerError(null);
    // Alat asli: stop SELALU dikirim (server idempoten, dan tetap meneruskan stop ke alat
    // walau server sudah menutup sesi) supaya pompa pasti mati.
    if (!isDemo) {
      setBusy(true);
      const res = await stopWatering(petak.id, (n) => setServerError(`Gangguan koneksi, mengirim ulang stop (percobaan ${n}/4)…`));
      setBusy(false);
      if (!res.ok && res.error && !/Tidak ada penyiraman/i.test(res.error)) {
        setServerError(res.error);
        return;
      }
      setServerSession(false);
      setPumpPhase('idle');
    }
    onStopWatering();
  };

  // Alat asli tidak bisa "dijeda": tombol utama hanya Mulai, berhenti lewat Stop.
  const canPause = isDemo;
  // Alat asli offline / belum pasti: tombol Mulai dikunci (server juga menolak).
  const startBlocked = !isDemo && !isRunning && deviceOnline !== true;
  const onPrimary = () => (isRunning ? (canPause ? setIsRunning(false) : undefined) : startBlocked ? undefined : void handleStart());
  const statusText = stoppedEarly
    ? 'Penyiraman terhenti (alat restart / koneksi putus). Tekan Stop untuk memastikan pompa mati.'
    : isDemo
    ? 'Mode contoh — tidak terhubung ke alat'
    : statusFails >= 3
      ? 'Server tidak bisa dihubungi, mencoba lagi…'
    : deviceOnline === false && isRunning
      ? 'Koneksi alat terputus — pompa mati otomatis maks. 60 dtk'
    : deviceOnline === false
      ? 'Alat offline — pompa tidak bisa dinyalakan'
    : deviceOnline === null && !isRunning
      ? 'Memeriksa koneksi alat…'
    : pumpPhase === 'on'
      ? 'Pompa menyala (dikonfirmasi alat)'
      : pumpPhase === 'waiting'
        ? 'Menunggu alat menyalakan pompa…'
        : 'Tekan Mulai untuk menyalakan pompa';

  const handleFinish = () => {
    // Petak asli: riwayat sudah dicatat server (watering_events), jangan dobel.
    onCompleteWatering(petak.id, durationMinutes, !isDemo);
  };

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const timeFormatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const progressPercent = Math.min(
    100,
    Math.round(((durationMinutes * 60 - secondsRemaining) / (durationMinutes * 60)) * 100)
  );


  // 1. Minimized floating PIP banner (YouTube/Chrome style) with zero visual defects
  if (isMinimized) {
    return (
      <div className="px-3 pb-2 transition-all duration-200">
        <div
          onClick={onMaximize}
          className="w-full bg-[#14532d] dark:bg-[#0f3d20] text-white rounded-2xl shadow-lg border border-emerald-600/40 overflow-hidden cursor-pointer transition-all hover:bg-[#114726]"
        >
          <div className="p-2.5 flex items-center justify-between gap-2.5">
            {/* Left: animated icon without rogue overflow */}
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Droplets className="w-4 h-4 text-emerald-200 fill-emerald-200" />
            </div>

            {/* Middle: text and time info */}
            <div className="flex-1 min-w-0 text-left">
              <div className="flex items-center gap-1.5">
                <span className="text-[12.5px] font-bold truncate leading-tight text-white">
                  {isCompleted ? 'Penyiraman Selesai' : stoppedEarly ? (petak.name + ' — Terhenti') : isRunning ? `Menyiram ${petak.name}` : `${petak.name} — ${isDemo ? 'Dijeda' : 'Siap'}`}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-black/30 text-emerald-200 font-mono font-bold shrink-0">
                  {timeFormatted}
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/85 truncate leading-tight mt-0.5">
                {petak.variety ? petak.variety + ' · ' : ''}{Math.round(currentMoisture)}%
              </p>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
              {isCompleted ? (
                <button
                  onClick={handleFinish}
                  className="px-3 py-1.5 rounded-xl bg-white text-[#14532d] text-xs font-extrabold hover:bg-emerald-50 transition-colors shadow-xs cursor-pointer"
                >
                  Terapkan
                </button>
              ) : (
                <>
                  {(!isRunning || canPause) && (
                  <button
                    onClick={onPrimary}
                    disabled={busy || startBlocked}
                    title={isRunning ? 'Jeda Penyiraman' : 'Mulai Penyiraman'}
                    aria-label={isRunning ? 'Jeda penyiraman' : 'Lanjutkan penyiraman'}
                    className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {isRunning ? (
                      <Pause className="w-3.5 h-3.5 text-white fill-white" />
                    ) : (
                      <Play className="w-3.5 h-3.5 text-white fill-white" />
                    )}
                  </button>
                  )}
                  <button
                    onClick={() => void handleStop()}
                    title="Hentikan Penyiraman"
                    aria-label="Hentikan Penyiraman"
                    className="w-8 h-8 rounded-xl bg-[#b71c1c] hover:bg-red-700 flex items-center justify-center transition-colors shadow-xs cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 text-white fill-white" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Progress bar seamlessly embedded inside the card at the bottom */}
          <div className="w-full bg-[#0a2916] h-1.5 overflow-hidden">
            <div
              className="bg-emerald-400 h-full transition-all duration-500 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // 2. Full Expanded Modal
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="bg-[#1b5e20] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
              <Droplets className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-[15px] leading-tight">
                {isCompleted ? 'Penyiraman Selesai!' : isRunning ? 'Mesin Air Menyiram...' : 'Siram Petak'}
              </h3>
              <p className="text-[12px] text-green-100">
                {petak.name}{petak.variety ? ' • ' + petak.variety : ''}
              </p>
            </div>
          </div>

          {/* Minimize and Close controls */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={onMinimize}
              title="Kecilkan (Menempel di Atas)"
              aria-label="Kecilkan Jendela Penyiraman"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <Minimize2 className="w-4 h-4 text-white" />
            </button>
            <button
              onClick={onMinimize}
              title="Tutup & Kecilkan"
              aria-label="Tutup Jendela"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 text-center">
          {/* Animated Water Graphic — animasi berbeda per status */}
          <div className="relative w-28 h-28 mx-auto my-3 flex items-center justify-center">
            {/* Ripple: hanya saat air mengalir */}
            {isRunning && (
              <>
                <span className="absolute inset-0 rounded-full border-2 border-[#0284c7]/50 wm-ripple" />
                <span
                  className="absolute inset-0 rounded-full border-2 border-[#0284c7]/30 wm-ripple"
                  style={{ animationDelay: '1.2s' }}
                />
              </>
            )}
            <div
              className={`absolute inset-0 rounded-full border-4 border-dashed transition-colors ${
                isCompleted
                  ? 'border-[#1b5e20] dark:border-[#81c784] wm-pop'
                  : isRunning
                    ? 'border-[#1b5e20] animate-spin'
                    : 'border-amber-500/60'
              }`}
              style={isRunning ? { animationDuration: '8s' } : undefined}
            />
            <div
              className={`w-20 h-20 rounded-full ${
                isCompleted
                  ? 'bg-[#e8f5e9] dark:bg-[#1b3d22] wm-pop'
                  : isRunning
                    ? 'bg-[#e0f2fe] dark:bg-[#003c6e]'
                    : 'bg-[#fef3c7] dark:bg-[#3a2f10]'
              } flex flex-col items-center justify-center transition-colors`}
            >
              {isCompleted ? (
                <CheckCircle className="w-10 h-10 text-[#1b5e20] dark:text-[#81c784]" />
              ) : (
                <>
                  <Droplets
                    className={`w-8 h-8 ${isRunning ? 'text-[#0284c7] wm-bob' : 'text-amber-500 wm-breathe'}`}
                  />
                  <span
                    className={`text-[10px] font-bold mt-1 ${
                      isRunning ? 'text-[#0369a1] dark:text-[#7dd3fc]' : 'text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    {isRunning ? 'Menyiram' : isDemo ? 'Dijeda' : 'Siap'}
                  </span>
                </>
              )}
            </div>
          </div>


          {/* Time & Progress */}
          {!isCompleted ? (
            <>
              <div className="text-3xl font-extrabold text-[#1a1c1e] dark:text-[#eff1ef] tracking-tight font-mono">
                {timeFormatted}
              </div>
              <p className="text-xs text-[#5a6167] dark:text-[#9aa399] mt-1">
                Sisa waktu penyiraman petak kebun
              </p>
              <p className={`text-[12px] font-semibold mt-1 ${stoppedEarly || (deviceOnline === false && !isDemo) ? 'text-[#b71c1c] dark:text-red-300' : pumpPhase === 'on' ? 'text-[#1b5e20] dark:text-[#81c784]' : isDemo ? 'text-amber-600 dark:text-amber-300' : 'text-[#5a6167] dark:text-[#9aa399]'}`}>
                {statusText}
              </p>

              {/* Progress Bar */}
              <div className="w-full bg-[#eceeec] dark:bg-[#2a302c] rounded-full h-2.5 my-3 overflow-hidden">
                <div
                  className="h-2.5 rounded-full transition-all duration-500 ease-out bg-[#1b5e20]"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Kontrol penyiraman: Play (mulai) / Pause (jeda) + Stop */}
              <div className="flex items-center justify-center gap-2.5 my-3">
                {(!isRunning || canPause) && (
                <button
                  onClick={onPrimary}
                  disabled={busy || startBlocked}
                  aria-label={isRunning ? 'Jeda penyiraman' : 'Mulai penyiraman'}
                  className={`h-12 px-5 rounded-full text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isRunning ? 'bg-amber-500 hover:bg-amber-600' : 'bg-[#1b5e20] hover:bg-[#102f15]'
                  }`}
                >
                  {isRunning ? (
                    <Pause className="w-5 h-5 fill-white text-white" />
                  ) : (
                    <Play className="w-5 h-5 fill-white text-white" />
                  )}
                  {busy ? 'Mengirim…' : isRunning ? 'Pause' : 'Mulai'}
                </button>
                )}
                <button
                  onClick={() => void handleStop()}
                  disabled={busy}
                  aria-label="Hentikan penyiraman"
                  className="h-12 px-5 rounded-full bg-[#b71c1c] hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-white text-white" />
                  Stop
                </button>
              </div>

              {serverError && (
                <p className="text-[11px] font-semibold text-[#b71c1c] dark:text-red-400 text-center -mt-1 mb-2">
                  {serverError}
                </p>
              )}

              {/* Telemetry live cards */}
              <div className="grid grid-cols-2 gap-2 my-4 text-left">
                <div className="p-2.5 rounded-xl bg-[#f5f7f5] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e]">
                  <span className="text-[11px] text-[#5a6167] dark:text-[#9aa399] block">
                    Kelembapan Tanah
                  </span>
                  <span className="text-[15px] font-bold text-[#1b5e20] dark:text-[#81c784]">
                    {Math.round(currentMoisture)}%
                  </span>
                  <span className="text-[10px] text-green-700 dark:text-green-400 block">
                    +{(currentMoisture - petak.moisture).toFixed(1)}% naik
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-[#f5f7f5] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e]">
                  <span className="text-[11px] text-[#5a6167] dark:text-[#9aa399] block">
                    Debit Air Pompa
                  </span>
                  <span className="text-[15px] font-bold text-[#0369a1] dark:text-[#7dd3fc]">
                    {flowRate} L/mnt
                  </span>
                  <span className="text-[10px] text-blue-700 dark:text-blue-400 block">
                    Tekanan 2.4 Bar
                  </span>
                </div>
              </div>

              <button
                onClick={onMinimize}
                className="w-full py-2.5 px-3 mt-3 rounded-xl bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784] hover:bg-[#c8e6c9] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
                Kecilkan (Menempel di Atas Halaman)
              </button>
            </>
          ) : (
            <div className="my-4">
              <div className="p-3 bg-[#e8f5e9] dark:bg-[#1b3d22] border border-[#a5d6a7] dark:border-[#2e7d32] rounded-xl text-left mb-4">
                <p className="text-xs font-bold text-[#1b5e20] dark:text-[#81c784]">
                  ✓ Tanah Berhasil Disiram Sempurna
                </p>
                <p className="text-[11px] text-[#2e4e31] dark:text-[#c7ecc5] mt-0.5">
                  Kelembapan tanah meningkat ke <strong>38%</strong> (Kondisi: Aman & Cukup Air). Catatan penyiraman telah ditambahkan ke riwayat kebun.
                </p>
              </div>

              <button
                onClick={handleFinish}
                className="w-full h-12 rounded-xl bg-[#1b5e20] text-white font-bold text-sm hover:bg-[#102f15] transition-colors cursor-pointer"
              >
                Tutup & Terapkan Status
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
