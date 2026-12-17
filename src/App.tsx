import { useState, useEffect } from 'react';
import { PlusCircle } from 'lucide-react';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { AccessibilityFab } from './components/AccessibilityFab';
import { DesktopSidebar } from './components/DesktopSidebar';
import { HomeScreen } from './components/screens/HomeScreen';
import { WateringScreen } from './components/screens/WateringScreen';
import { HistoryScreen } from './components/screens/HistoryScreen';
import { HistoryTableScreen } from './components/screens/HistoryTableScreen';
import { AllLogsScreen } from './components/screens/AllLogsScreen';
import { SettingsScreen } from './components/screens/SettingsScreen';
import { AdminScreen } from './components/screens/AdminScreen';
import { WateringModal } from './components/WateringModal';
import { DeviceDetailModal } from './components/DeviceDetailModal';
import { WhatsAppPreviewModal } from './components/WhatsAppPreviewModal';
import {
  INITIAL_PETAKS,
  INITIAL_7_DAYS,
  INITIAL_LOGS,
  INITIAL_SETTINGS,
} from './data/initialData';
import {
  PetakData,
  WaterLogEntry,
  DayMoisturePoint,
  SettingsState,
  TabType,
} from './types';
import { formatWhatsAppMessage } from './utils/telemetry';
import { parseHash, hashFor, isTabVisible } from './utils/slug';
import { fetchPetaks } from './utils/petaks';
import { AddDeviceForm } from './components/AddDeviceForm';
import {
  fetchWateringEvents,
  createWateringEvent,
  patchPetak,
  fetchPumpStatus,
  isServerPetakId,
  type ApiWateringEvent,
} from './utils/dataApi';

// Empty state bersama: akun tanpa alat IoT tidak boleh bikin layar crash (petaks kosong).
const NoDeviceNotice = ({ onDeviceAdded }: { onDeviceAdded: () => void }) => {
  const [formOpen, setFormOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-dashed border-[#c8d6c8] dark:border-[#33503a] bg-white dark:bg-[#1a231c] px-5 py-8 text-center">
      <p className="text-[13.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Belum ada lahan terdaftar</p>
      <p className="text-[12px] text-[#5a6167] dark:text-[#9aa399] mt-1 leading-snug">
        Tambahkan lahan di bawah ini (cukup nama) atau daftarkan alat IoT di menu Pengaturan supaya kelembapan tanahnya muncul di sini.
      </p>
      <button
        type="button"
        onClick={() => setFormOpen((v) => !v)}
        className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1b5e20] hover:bg-[#102f15] text-white font-bold text-[12px] transition-colors cursor-pointer"
      >
        <PlusCircle className="w-4 h-4" />
        <span>{formOpen ? 'Tutup Form' : 'Tambah Lahan'}</span>
      </button>
      {formOpen && (
        <div className="mt-3 max-w-md mx-auto">
          <AddDeviceForm onDeviceAdded={onDeviceAdded} />
        </div>
      )}
    </div>
  );
};

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const SETTINGS_KEY = 'kebun_settings_v2'; // v2: nilai contoh palsu (apiUrl/apiKey/pumpApi) dibuang
// Sesi siram alat asli yang sedang berjalan — dipulihkan setelah refresh supaya banner melayang tidak hilang.
const WATERING_KEY = 'kebun_watering_active';

// Baris events server -> entri riwayat UI (tanggal & jam dihitung dari waktu asli).
const mapWateringEvent = (e: ApiWateringEvent): WaterLogEntry => {
  const d = new Date(e.started_at);
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86400000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  const tgl = `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
  const dateGroup = d.toDateString() === now.toDateString()
    ? `Hari Ini — ${tgl}`
    : d.toDateString() === yesterday.toDateString()
      ? `Kemarin — ${tgl}`
      : tgl;
  const jam = d.getHours();
  const bagian = jam < 11 ? 'Pagi' : jam < 15 ? 'Siang' : jam < 18 ? 'Sore' : 'Malam';
  const durasi = Math.round(Number(e.duration_min ?? 0));
  return {
    id: e.id,
    petakId: e.petak_id,
    petakName: e.petak_name,
    variety: '',
    dateGroup,
    timeStr: `Pukul ${p2(jam)}.${p2(d.getMinutes())} ${bagian}`,
    shortDate: `${d.getDate()} ${BULAN[d.getMonth()]}, ${p2(jam)}.${p2(d.getMinutes())} ${bagian}`,
    durationMinutes: durasi,
    mode: e.trigger === 'manual' ? 'Siram Sendiri' : 'Otomatis',
    waterVolumeLiters: Number(e.water_liters ?? durasi * 2),
    at: e.started_at,
  };
};

export default function App() {
  const [currentTab, setCurrentTab] = useState<TabType>('beranda');
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [petaks, setPetaks] = useState<PetakData[]>(INITIAL_PETAKS);
  const [selectedPetakId, setSelectedPetakId] = useState<string>('petak-a');
  const [sevenDayPoints, setSevenDayPoints] = useState<DayMoisturePoint[]>(INITIAL_7_DAYS);
  const [logs, setLogs] = useState<WaterLogEntry[]>(INITIAL_LOGS);
  const [settings, setSettings] = useState<SettingsState>(() => {
    // Setelan dibaca dari perangkat, bukan nilai contoh yang hilang tiap reload.
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      if (saved) return { ...INITIAL_SETTINGS, ...(JSON.parse(saved) as Partial<SettingsState>) };
    } catch {
      // JSON rusak / localStorage diblokir: pakai default
    }
    return INITIAL_SETTINGS;
  });

  // UI display options
  const [fontSizePercent, setFontSizePercent] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('app_font_size_percent');
      if (saved) {
        const parsed = Number(saved);
        if (!isNaN(parsed) && parsed >= 85 && parsed <= 130) return parsed;
      }
    }
    return 100;
  });
  const [isFontSizeOpen, setIsFontSizeOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme_preference');
      if (saved) return saved === 'dark';
    }
    return false; // Default to Light Mode!
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals
  const [isWateringModalOpen, setIsWateringModalOpen] = useState(false);
  const [isWateringMinimized, setIsWateringMinimized] = useState(false);
  const [wateringTargetPetak, setWateringTargetPetak] = useState<PetakData>(INITIAL_PETAKS[0]);
  const [wateringDuration, setWateringDuration] = useState<number>(15);
  // true = modal dipulihkan setelah refresh; WateringModal sinkron ke status pompa server.
  const [isResumingWatering, setIsResumingWatering] = useState(false);

  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  const [deviceModalPetak, setDeviceModalPetak] = useState<PetakData | null>(null);
  const [deviceModalIsPump, setDeviceModalIsPump] = useState(false);
  const [deviceModalIsAdding, setDeviceModalIsAdding] = useState(false);

  const [whatsAppModalOpen, setWhatsAppModalOpen] = useState(false);

  // Jumlah petak mengikuti alat IoT yang terdaftar di akun (GET /api/petaks).
  // Kalau backend tidak ada atau belum login, data contoh tetap dipakai.
  const reloadPetaks = () => {
    void fetchPetaks().then((list) => {
      if (!list) return;
      // Data sama -> jangan render ulang (refresh otomatis tiap 5 dtk).
      setPetaks((prev) => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
      // Ambang kering di Pengaturan mengikuti nilai di server (petaks.dry_threshold).
      const serverThreshold = list.find((p) => typeof p.dryThreshold === 'number')?.dryThreshold;
      if (typeof serverThreshold === 'number') {
        setSettings((s) => (s.dryThreshold === serverThreshold ? s : { ...s, dryThreshold: serverThreshold }));
      }
      setSelectedPetakId((prev) => (list.some((p) => p.id === prev) ? prev : list[0]?.id ?? ''));
      setWateringTargetPetak((prev) => {
        const next = list.find((p) => p.id === prev.id) ?? list[0] ?? prev;
        return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
      });
    });
  };

  // Riwayat siram nyata dari server (GET /api/watering-events).
  const reloadLogs = () => {
    void fetchWateringEvents(200).then((events) => {
      if (!events) return;
      setLogs(events.map(mapWateringEvent));
    });
  };

  // Hapus penanda sesi siram tersimpan (dipanggil saat stop / selesai).
  const clearSavedWatering = () => {
    try {
      localStorage.removeItem(WATERING_KEY);
    } catch {
      // abaikan
    }
  };

  useEffect(() => {
    reloadPetaks();
    reloadLogs();
    // Pulihkan sesi siram (refresh / buka ulang PWA) HANYA kalau server bilang pompa masih
    // berjalan. Tanpa cek ini, sesi lama yang sudah selesai memunculkan pop up "Penyiraman
    // Selesai!" tiap kali aplikasi dibuka.
    try {
      const raw = localStorage.getItem(WATERING_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { petak?: PetakData; durationMinutes?: number };
        const petak = saved.petak;
        if (petak && isServerPetakId(petak.id)) {
          void fetchPumpStatus(petak.id).then((s) => {
            if (s?.running) {
              setWateringTargetPetak(petak);
              setWateringDuration(saved.durationMinutes ?? 15);
              setIsResumingWatering(true);
              setIsWateringMinimized(true);
              setIsWateringModalOpen(true);
            } else {
              localStorage.removeItem(WATERING_KEY);
            }
          });
        } else {
          localStorage.removeItem(WATERING_KEY);
        }
      }
    } catch {
      // localStorage rusak/diblokir: abaikan
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // mode privat / kuota penuh: abaikan
    }
  }, [settings]);
  const mainRef = useState<HTMLDivElement | null>(null);

  // Read URL params / hash slug if any
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam && ['beranda', 'siram', 'riwayat', 'pengaturan'].includes(tabParam)) {
      setCurrentTab(tabParam as TabType);
    }
    if (params.get('view') === 'all-logs') {
      setCurrentTab('riwayat');
      setShowAllLogs(true);
    }
    if (params.get('theme') === 'dark') {
      setDarkMode(true);
    } else if (params.get('theme') === 'light') {
      setDarkMode(false);
    }
    // Slug hash (#/beranda dsb.) mengalahkan query lama bila ada
    if (window.location.hash && window.location.hash.length > 1) {
      const parsed = parseHash();
      setCurrentTab(parsed.tab);
      setShowAllLogs(parsed.showAllLogs);
    }
  }, []);

  // Sinkron hash slug setiap ganti halaman (back/forward browser ikut jalan)
  useEffect(() => {
    const target = hashFor(currentTab, showAllLogs);
    if (window.location.hash !== target) {
      window.history.replaceState(null, '', target);
    }
  }, [currentTab, showAllLogs]);

  // Tab tersembunyi tetap ada kodenya, tapi tidak bisa diakses
  useEffect(() => {
    if (!isTabVisible(currentTab)) setCurrentTab('beranda');
  }, [currentTab]);

  // Ikuti tombol back/forward browser
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash();
      setCurrentTab(parsed.tab);
      setShowAllLogs(parsed.showAllLogs);
    };
    window.addEventListener('hashchange', onHashChange);

  return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Functional Font Size Scaling (live update via left-right slider)
  useEffect(() => {
    try {
      localStorage.setItem('app_font_size_percent', String(fontSizePercent));
    } catch (e) {
      // ignore
    }
  }, [fontSizePercent]);

  // Scroll to top on tab or subview change
  useEffect(() => {
    const mainEl = document.querySelector('main');
    if (mainEl) {
      mainEl.scrollTop = 0;
    }
    window.scrollTo(0, 0);
  }, [currentTab, showAllLogs]);

  // Sync dark mode class reliably across html, body, and storage
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
      document.body.classList.add('dark');
      document.body.classList.remove('light');
      try {
        localStorage.setItem('theme_preference', 'dark');
      } catch (e) {
        // ignore storage error
      }
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      document.body.classList.remove('dark');
      document.body.classList.add('light');
      try {
        localStorage.setItem('theme_preference', 'light');
      } catch (e) {
        // ignore storage error
      }
    }
  }, [darkMode]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  const handleFontSizeChange = (val: number) => {
    const clamped = Math.max(85, Math.min(130, val));
    setFontSizePercent(clamped);
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
      showToast('✓ Data telemetri sensor & pompa diperbarui');
    }, 600);
  };

  const handleQuickWater = (petak: PetakData) => {
    setWateringTargetPetak(petak);
    setWateringDuration(15);
    setIsWateringMinimized(false);
    setIsWateringModalOpen(true);
  };

  const handleStartWateringFromScreen = (
    petak: PetakData,
    duration: number,
  ) => {
    setWateringTargetPetak(petak);
    setWateringDuration(duration);
    setIsWateringMinimized(false);
    setIsWateringModalOpen(true);
  };

  // Kartu petak ikut naik selama menyiram (dipanggil modal tiap detik).
  // Hanya petak contoh: petak asli memakai kelembapan dari sensor, bukan simulasi.
  // Nilai sama -> state tidak diganti (mencegah loop render: modal -> App -> modal ...).
  const handleWateringMoisture = (petakId: string, moisture: number) => {
    if (isServerPetakId(petakId)) return;
    const m = Math.round(moisture);
    setPetaks((prev) =>
      prev.some((p) => p.id === petakId && p.moisture !== m)
        ? prev.map((p) => (p.id === petakId ? { ...p, moisture: m } : p))
        : prev
    );
  };

  const handleCompleteWatering = (
    petakId: string,
    duration: number,
    loggedByServer = false,
  ) => {
    // 1. Update petak moisture to safe 38%
    setPetaks((prev) =>
      prev.map((p) => {
        if (p.id === petakId) {
          return {
            ...p,
            moisture: 38,
            lastWatered: 'Hari Ini, Baru Saja',
          };
        }
        return p;
      })
    );

    // 2. Prepend entry into logs
    const target = petaks.find((p) => p.id === petakId) || wateringTargetPetak;
    const nowW = new Date();
    const p2w = (n: number) => String(n).padStart(2, '0');
    const jamW = nowW.getHours();
    const bagianW = jamW < 11 ? 'Pagi' : jamW < 15 ? 'Siang' : jamW < 18 ? 'Sore' : 'Malam';
    const newLog: WaterLogEntry = {
      id: `log-${Date.now()}`,
      petakId: target.id,
      petakName: target.name,
      variety: target.variety,
      dateGroup: `Hari Ini — ${nowW.getDate()} ${BULAN[nowW.getMonth()]} ${nowW.getFullYear()}`,
      timeStr: `Pukul ${p2w(jamW)}.${p2w(nowW.getMinutes())} ${bagianW}`,
      shortDate: `${nowW.getDate()} ${BULAN[nowW.getMonth()]}, ${p2w(jamW)}.${p2w(nowW.getMinutes())} ${bagianW}`,
      at: nowW.toISOString(),
      durationMinutes: duration,
      mode: 'Siram Sendiri',
      waterVolumeLiters: duration * 2,
    };
    setLogs((prev) => [newLog, ...prev]);

    // Catat ke server (kalau login) lalu tarik ulang riwayat nyata.
    if (loggedByServer) {
      reloadLogs();
    } else {
      void createWateringEvent({
        petakId: target.id,
        trigger: 'manual',
        status: 'done',
        durationMinutes: duration,
        waterLiters: duration * 2,
      }).then(() => reloadLogs());
    }

    // 3. Update chart point Min 28
    setSevenDayPoints((prev) =>
      prev.map((pt, idx) => {
        if (idx === 6) {
          return {
            ...pt,
            moisture: 38,
            wasWatered: true,
          };
        }
        return pt;
      })
    );

    clearSavedWatering();
    setIsResumingWatering(false);
    setIsWateringModalOpen(false);
    setIsWateringMinimized(false);
    showToast(`✓ Berhasil menyiram ${target.name}! Kelembapan kini 38%`);
  };

  const handleToggleAutoWatering = (petakId: string) => {
    setPetaks((prev) =>
      prev.map((p) => {
        if (p.id === petakId) {
          const nextState = !p.autoWatering;
          showToast(
            nextState
              ? `Jadwal otomatis ${p.name} diaktifkan`
              : `Jadwal otomatis ${p.name} dinonaktifkan`
          );
          void patchPetak(p.id, { autoWater: nextState });
          return { ...p, autoWatering: nextState };
        }
        return p;
      })
    );
  };

  // Ambang kering khusus satu lahan (dipakai saat Siram Otomatis aktif).
  const handleChangeDryThreshold = (petakId: string, value: number) => {
    setPetaks((prev) => prev.map((p) => (p.id === petakId ? { ...p, dryThreshold: value } : p)));
    void patchPetak(petakId, { dryThreshold: value });
  };

  const handleOpenDeviceModal = (petak?: PetakData, isPump = false, isAddingNew = false) => {
    setDeviceModalPetak(petak || null);
    setDeviceModalIsPump(isPump);
    setDeviceModalOpen(true);
    setDeviceModalIsAdding(isAddingNew);
  };

  const handleExportLogs = () => {
    // Generate CSV content
    const header = 'ID,Petak,Varietas,Tanggal,Waktu,Mode,Durasi_Menit,Volume_Liter\n';
    const rows = logs
      .map(
        (l) =>
          `"${l.id}","${l.petakName}","${l.variety}","${l.dateGroup}","${l.timeStr}","${l.mode}",${l.durationMinutes},${l.waterVolumeLiters}`
      )
      .join('\n');
    // BOM UTF-8 wajib: tanpa ini Excel/Google Sheets membaca "—" sebagai cp1252 (â□□).
    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'catatan-siram-kebun.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('✓ Laporan riwayat berhasil diunduh (CSV/Excel)');
  };

  const handleToggleTheme = () => {
    const nextState = !darkMode;
    setDarkMode(nextState);
    showToast(nextState ? '🌙 Mode Gelap diaktifkan' : '☀️ Mode Terang (Light Mode) diaktifkan');
  };

  const countDryPetaks = petaks.filter((p) => p.moisture < (p.dryThreshold ?? 30)).length;

  // Petak terkering dipakai untuk pratinjau pesan WhatsApp (bukan id contoh 'petak-a').
  const driestPetak = petaks.length
    ? petaks.reduce((a, b) => (b.moisture < a.moisture ? b : a))
    : null;

  return (
    <div
      className={`min-h-screen bg-[#edf1ed] dark:bg-[#0c0e0d] flex flex-col md:block items-center justify-start py-0 sm:py-6 md:py-0 md:px-0 md:bg-[#f5f7f5] md:dark:bg-[#121413] selection:bg-[#c4e9c2] selection:text-[#1b5e20] ${darkMode ? 'dark' : ''}`}
    >
      {/* Quick Desktop Screen Switcher (visible on desktop viewports to easily preview all 5 screens in Light Mode) */}
      <header className="hidden sm:flex md:hidden items-center justify-between w-full mb-2 px-1 text-xs text-[#5a6167] dark:text-[#9aa399]">
        <button
          onClick={handleToggleTheme}
          title="Klik untuk beralih mode terang/gelap"
          className="flex items-center gap-1.5 font-bold text-[#1b5e20] dark:text-[#81c784] hover:opacity-80 transition-opacity cursor-pointer bg-white dark:bg-[#1e2220] px-2.5 py-1 rounded-lg border border-[#e0e0e0] dark:border-[#2c332e] shadow-xs"
        >
          <span className="w-2 h-2 rounded-full bg-[#1b5e20] dark:bg-[#81c784]" />
          <span>{darkMode ? '🌙 Mode Gelap' : '☀️ Mode Terang'}</span>
        </button>
        <div className="flex items-center gap-1">
          <button
            onClick={() => { setShowAllLogs(false); setCurrentTab('beranda'); }}
            className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
              currentTab === 'beranda' && !showAllLogs
                ? 'bg-[#1b5e20] text-white'
                : 'hover:bg-white/80 dark:hover:bg-[#1e2220]'
            }`}
          >
            Beranda
          </button>
          {isTabVisible('siram') && (<button
            onClick={() => { setShowAllLogs(false); setCurrentTab('siram'); }}
            className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
              currentTab === 'siram' && !showAllLogs
                ? 'bg-[#1b5e20] text-white'
                : 'hover:bg-white/80 dark:hover:bg-[#1e2220]'
            }`}
          >
            Siram
          </button>)}
          <button
            onClick={() => { setShowAllLogs(false); setCurrentTab('riwayat'); }}
            className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
              currentTab === 'riwayat' && !showAllLogs
                ? 'bg-[#1b5e20] text-white'
                : 'hover:bg-white/80 dark:hover:bg-[#1e2220]'
            }`}
          >
            Grafik
          </button>
          <button
            onClick={() => { setShowAllLogs(true); setCurrentTab('riwayat'); }}
            className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
              showAllLogs
                ? 'bg-[#1b5e20] text-white'
                : 'hover:bg-white/80 dark:hover:bg-[#1e2220]'
            }`}
          >
            Catatan
          </button>
          <button
            onClick={() => { setShowAllLogs(false); setCurrentTab('pengaturan'); }}
            className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
              currentTab === 'pengaturan' && !showAllLogs
                ? 'bg-[#1b5e20] text-white'
                : 'hover:bg-white/80 dark:hover:bg-[#1e2220]'
            }`}
          >
            Pengaturan
          </button>
        </div>
      </header>

      {/* Main Frame: phone look on mobile, wide panel on tablet/desktop */}
      <div
        style={{ zoom: fontSizePercent / 100 }}
        className="w-full max-w-md md:max-w-none mx-auto sm:mx-auto md:mx-0 bg-[#f5f7f5] dark:bg-[#121413] min-h-screen flex flex-col md:flex-row md:items-stretch relative overflow-visible md:overflow-visible transition-[zoom] duration-150 sm:rounded-3xl sm:shadow-2xl sm:border border-[#e0e0e0] dark:border-[#202522] md:rounded-none md:border-0 md:shadow-none"
      >
        {/* Sidebar nav for tablet & desktop */}
        <DesktopSidebar
          currentTab={currentTab}
          showAllLogs={showAllLogs}
          onSelectTab={(tab) => {
            setShowAllLogs(false);
            setCurrentTab(tab);
          }}
          onShowAllLogs={() => {
            setCurrentTab('riwayat');
            setShowAllLogs(true);
          }}
          urgentCount={countDryPetaks}
          totalPetaks={petaks.length}
          darkMode={darkMode}
          onToggleDarkMode={handleToggleTheme}
        />

        <div className="flex-1 flex flex-col min-w-0">
        {/* Toast notification */}
        {toastMessage && (
          <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-[#1b5e20] text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-3 max-w-xs text-center">
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Header + banner siram: satu container sticky, satu instance modal (timer tidak reset) */}
        <div className="sticky top-0 z-40 flex flex-col">
        {/* Global Header */}
        <Header
          currentTab={currentTab}
          showAllLogs={showAllLogs}
          onBackFromAllLogs={() => setShowAllLogs(false)}
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
        />

        {/* Banner siram melayang (PIP) mengikuti header saat halaman digulir */}
        {isWateringModalOpen && (
          <WateringModal
            isOpen={true}
            isMinimized={isWateringMinimized}
            onMinimize={() => setIsWateringMinimized(true)}
            onMaximize={() => setIsWateringMinimized(false)}
            onStopWatering={() => {
              clearSavedWatering();
              setIsResumingWatering(false);
              setIsWateringModalOpen(false);
              setIsWateringMinimized(false);
              showToast('Penyiraman dihentikan');
            }}
            petak={wateringTargetPetak}
            durationMinutes={wateringDuration}
            onCompleteWatering={handleCompleteWatering}
            onMoistureChange={handleWateringMoisture}
            resume={isResumingWatering}
            onSessionStart={() => {
              try {
                localStorage.setItem(
                  WATERING_KEY,
                  JSON.stringify({ petak: wateringTargetPetak, durationMinutes: wateringDuration })
                );
              } catch {
                // abaikan
              }
            }}
          />
        )}
        </div>

        {/* Main Body */}
        <main className="flex-1 px-4 md:px-8 py-2 md:py-6 overflow-y-auto md:bg-[#e9efe9] md:dark:bg-[#0e100f]">
          <div className="mx-auto w-full max-w-[1180px]">
          {showAllLogs ? (
            <AllLogsScreen
              logs={logs}
              onExport={handleExportLogs}
              onShareWhatsApp={() => setWhatsAppModalOpen(true)}
            />
          ) : (
            <>
              {currentTab === 'beranda' && (
                <HomeScreen
                  petaks={petaks}
                  logs={logs}
                  recentLogs={logs.slice(0, 5)}
                  onQuickWater={handleQuickWater}
                  onSelectPetakToWater={(id) => {
                    setSelectedPetakId(id);
                    setCurrentTab('siram');
                  }}
                  onOpenDeviceModal={handleOpenDeviceModal}
                  onDeviceAdded={reloadPetaks}
                  onViewAllLogs={() => {
                    setCurrentTab('riwayat');
                    setShowAllLogs(true);
                  }}
                />
              )}

              {currentTab === 'siram' && petaks.length === 0 && <NoDeviceNotice onDeviceAdded={reloadPetaks} />}
              {currentTab === 'siram' && petaks.length > 0 && (
                <WateringScreen
                  petaks={petaks}
                  selectedPetakId={selectedPetakId}
                  onSelectPetakId={setSelectedPetakId}
                  onToggleAutoWatering={handleToggleAutoWatering}
                  onChangeDryThreshold={handleChangeDryThreshold}
                  onStartWatering={handleStartWateringFromScreen}
                  onDeviceAdded={reloadPetaks}
                />
              )}
              {currentTab === 'riwayat' && settings.riwayatTampilan === 'grafik' && petaks.length === 0 && <NoDeviceNotice onDeviceAdded={reloadPetaks} />}
              {currentTab === 'riwayat' && settings.riwayatTampilan === 'grafik' && petaks.length > 0 && (
                <HistoryScreen
                  petaks={petaks}
                  selectedPetakId={selectedPetakId}
                  onSelectPetakId={setSelectedPetakId}
                  logs={logs}
                  sevenDayPoints={sevenDayPoints}
                  onViewAllLogs={() => setShowAllLogs(true)}
                  onExportLogs={handleExportLogs}
                />
              )}

              {currentTab === 'riwayat' && settings.riwayatTampilan === 'tabel' && (
                <HistoryTableScreen logs={logs} onExportLogs={handleExportLogs} />
              )}

              {currentTab === 'admin' && (
                <AdminScreen onBack={() => setCurrentTab('beranda')} />
              )}

              {currentTab === 'pengaturan' && (
                <SettingsScreen
                  settings={settings}
                  petaks={petaks}
                  onDeviceAdded={() => {
                    reloadPetaks();
                    reloadLogs();
                  }}
                  onUpdateSettings={(newVals) => {
                    setSettings((s) => ({ ...s, ...newVals }));
                    // Ambang kering ikut dikirim ke server: acuan pompa otomatis.
                    const threshold = newVals.dryThreshold;
                    if (typeof threshold === 'number') {
                      petaks.forEach((p) => void patchPetak(p.id, { dryThreshold: threshold }));
                    }
                  }}
                  onOpenDeviceModal={handleOpenDeviceModal}
                  onOpenWhatsAppPreview={() => setWhatsAppModalOpen(true)}
                  darkMode={darkMode}
                  onToggleDarkMode={handleToggleTheme}
                />
              )}
            </>
          )}
          </div>
        </main>

        {/* Docked Bottom Navigation */}
        <BottomNav
          currentTab={showAllLogs ? 'riwayat' : currentTab}
          onSelectTab={(tab) => {
            setShowAllLogs(false);
            setCurrentTab(tab);
          }}
          urgentCount={countDryPetaks}
        />


        <AccessibilityFab
          fontSizePercent={fontSizePercent}
          onFontSizeChange={handleFontSizeChange}
          darkMode={darkMode}
          onToggleDarkMode={handleToggleTheme}
        />

        <DeviceDetailModal
          isOpen={deviceModalOpen}
          onClose={() => setDeviceModalOpen(false)}
          petak={deviceModalPetak}
          isPump={deviceModalIsPump}
          isAddingNew={deviceModalIsAdding}
          onAddNewDevice={(newPetak) => {
            setPetaks((prev) => [...prev, newPetak]);
            showToast(`Alat ${newPetak.name} ditambahkan`);
            reloadPetaks();
          }}
          onDeviceAdded={reloadPetaks}
          onAccessChanged={reloadPetaks}
        />

        <WhatsAppPreviewModal
          isOpen={whatsAppModalOpen}
          onClose={() => setWhatsAppModalOpen(false)}
          phoneNumber={settings.whatsappNumber}
          messageText={formatWhatsAppMessage(
            driestPetak?.name ?? 'Belum ada petak terdaftar',
            driestPetak?.variety ?? 'Tanaman',
            driestPetak?.moisture ?? 0,
            settings.dryThreshold
          )}
        />
        </div>
      </div>
    </div>
  );
}
