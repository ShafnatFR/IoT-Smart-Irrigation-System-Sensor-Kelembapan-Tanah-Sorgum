import { WateringPattern } from '../types';

// Label ringkas agar tabel catatan tidak penuh teks.
// Dipakai di halaman Semua Catatan & tabel ringkas Riwayat.
export const SHORT_PATTERN: Record<string, string> = {
  'Mode Kabut (Mist / Embun)': 'Kabut',
  'Mode Menyebar / Melebar (Wide / Spread)': 'Menyebar',
  'Mode Rotasi 360 Derajat': 'Rotasi 360°',
  'Mode Fokus / Lurus / Jet (Stream)': 'Fokus / Jet',
};

export const shortPattern = (p: WateringPattern | string) => SHORT_PATTERN[p] ?? p;
export const shortTime = (t: string) => t.replace(/^Pukul\s+/, '');

// Nama hari Indonesia dari tanggal (data 2024); di luar Hari Ini/Kemarin tampil nama hari
const DAY_NAME: Record<string, string> = {
  '28 Okt': 'Sen',
  '27 Okt': 'Min',
  '26 Okt': 'Sab',
  '25 Okt': 'Jum',
  '24 Okt': 'Kam',
  '23 Okt': 'Rab',
  '22 Okt': 'Sel',
  '21 Okt': 'Sen',
};

export const shortDateGroup = (d: string) => {
  if (d.startsWith('Hari Ini')) return 'Hari Ini';
  if (d.startsWith('Kemarin')) return 'Kemarin';
  const m = d.match(/(\d+ Okt)/);
  const key = m ? m[1] : '';
  const day = DAY_NAME[key] ?? '';
  const noYear = d.replace(/ \d{4}$/, '');
  return day ? `${day} • ${noYear}` : noYear;
};
