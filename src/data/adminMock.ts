// Data contoh panel admin. Belum tersambung ke database: bentuknya mengikuti
// tabel di db/schema.sql (profiles, petaks, readings, watering_events).
// ponytail: angka statis supaya UI bisa dipakai sekarang; ganti dengan query
// Supabase (RLS service role) saat backend siap.

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  plan: 'Gratis' | 'Pro' | 'Bisnis';
  deviceCount: number;
  water30d: number;
  lastActive: string;
  joined: string;
  status: 'Aktif' | 'Nonaktif' | 'Ditangguhkan';
}

export const ADMIN_USERS: AdminUser[] = [
  {
    id: 'u-001',
    name: 'Shafnat Kebun',
    email: 'shafnat@kebunpintar.id',
    plan: 'Bisnis',
    deviceCount: 3,
    water30d: 1840,
    lastActive: 'Hari ini, 09.12',
    joined: '12 Agu 2026',
    status: 'Aktif',
  },
  {
    id: 'u-002',
    name: 'Rina Tani',
    email: 'rina.tani@gmail.com',
    plan: 'Pro',
    deviceCount: 2,
    water30d: 960,
    lastActive: 'Hari ini, 07.40',
    joined: '03 Sep 2026',
    status: 'Aktif',
  },
  {
    id: 'u-003',
    name: 'Budi Santoso',
    email: 'budi.s@kebunhijau.id',
    plan: 'Pro',
    deviceCount: 4,
    water30d: 2310,
    lastActive: 'Kemarin, 18.05',
    joined: '21 Jul 2026',
    status: 'Aktif',
  },
  {
    id: 'u-004',
    name: 'Sari Melati',
    email: 'sari.melati@yahoo.com',
    plan: 'Gratis',
    deviceCount: 1,
    water30d: 210,
    lastActive: '6 hari lalu',
    joined: '02 Okt 2026',
    status: 'Nonaktif',
  },
  {
    id: 'u-005',
    name: 'Agus Prayitno',
    email: 'agus.p@kebunpintar.id',
    plan: 'Gratis',
    deviceCount: 1,
    water30d: 145,
    lastActive: '19 hari lalu',
    joined: '14 Jun 2026',
    status: 'Ditangguhkan',
  },
];

export interface AdminDevice {
  id: string;
  name: string;
  owner: string;
  variety: string;
  moisture: number;
  battery: number;
  signal: 'Kuat' | 'Baik' | 'Cukup' | 'Lemah';
  status: 'Online' | 'Offline';
  lastSeen: string;
}

export const ADMIN_DEVICES: AdminDevice[] = [
  { id: 'DEV-0001', name: 'Petak A', owner: 'Shafnat Kebun', variety: 'Cabai Rawit', moisture: 32, battery: 86, signal: 'Kuat', status: 'Online', lastSeen: '12 dtk lalu' },
  { id: 'DEV-0002', name: 'Petak B', owner: 'Shafnat Kebun', variety: 'Tomat Servo', moisture: 24, battery: 61, signal: 'Baik', status: 'Online', lastSeen: '40 dtk lalu' },
  { id: 'DEV-0003', name: 'Petak C', owner: 'Shafnat Kebun', variety: 'Terung Ungu', moisture: 41, battery: 44, signal: 'Cukup', status: 'Online', lastSeen: '2 mnt lalu' },
  { id: 'DEV-0004', name: 'Kebun Belakang', owner: 'Rina Tani', variety: 'Selada', moisture: 37, battery: 78, signal: 'Kuat', status: 'Online', lastSeen: '1 mnt lalu' },
  { id: 'DEV-0005', name: 'Bedeng 2', owner: 'Rina Tani', variety: 'Bayam', moisture: 52, battery: 22, signal: 'Cukup', status: 'Online', lastSeen: '5 mnt lalu' },
  { id: 'DEV-0006', name: 'Blok Utara', owner: 'Budi Santoso', variety: 'Jagung', moisture: 18, battery: 90, signal: 'Kuat', status: 'Online', lastSeen: '8 dtk lalu' },
  { id: 'DEV-0007', name: 'Blok Selatan', owner: 'Budi Santoso', variety: 'Kedelai', moisture: 29, battery: 55, signal: 'Baik', status: 'Online', lastSeen: '3 mnt lalu' },
  { id: 'DEV-0008', name: 'Pot Teras', owner: 'Sari Melati', variety: 'Cabai Rawit', moisture: 0, battery: 3, signal: 'Lemah', status: 'Offline', lastSeen: '4 hari lalu' },
];

export interface AdminActivity {
  id: string;
  at: string;
  user: string;
  action: string;
}

export const ADMIN_ACTIVITY: AdminActivity[] = [
  { id: 'a-1', at: '09.12', user: 'Shafnat Kebun', action: 'Penyiraman manual Petak B 15 mnt (30 L)' },
  { id: 'a-2', at: '08.55', user: 'Budi Santoso', action: 'Alat Blok Utara melaporkan kelembapan 18% — di bawah ambang' },
  { id: 'a-3', at: '08.40', user: 'Rina Tani', action: 'Menambahkan alat baru "Bedeng 2"' },
  { id: 'a-4', at: '07.58', user: 'sistem', action: 'Jadwal otomatis Petak A dijalankan (10 mnt)' },
  { id: 'a-5', at: '07.40', user: 'Rina Tani', action: 'Masuk aplikasi' },
  { id: 'a-6', at: '06.30', user: 'sistem', action: 'Notifikasi WhatsApp terkirim ke +62 812-3456-7890' },
  { id: 'a-7', at: 'Kemarin', user: 'Agus Prayitno', action: 'Akun ditangguhkan (tidak aktif 19 hari)' },
];

export interface AdminUsageDay {
  label: string;
  liters: number;
}

export const ADMIN_USAGE_7D: AdminUsageDay[] = [
  { label: 'Sen', liters: 420 },
  { label: 'Sel', liters: 385 },
  { label: 'Rab', liters: 610 },
  { label: 'Kam', liters: 505 },
  { label: 'Jum', liters: 470 },
  { label: 'Sab', liters: 720 },
  { label: 'Min', liters: 640 },
];

export const ADMIN_STORAGE = {
  readingsRows: 1_284_300,
  readingLimitRows: 2_000_000,
  dbSizeMb: 412,
  dbLimitMb: 1024,
  backupAt: 'Hari ini, 02.00',
};
