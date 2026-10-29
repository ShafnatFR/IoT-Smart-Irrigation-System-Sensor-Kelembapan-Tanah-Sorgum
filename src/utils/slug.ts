import { TabType } from '../types';

// Slug per halaman — dipakai di hash URL (#/beranda, #/siram, ...).
export const TAB_SLUGS: Record<TabType, string> = {
  beranda: 'beranda',
  siram: 'siram-jadwal',
  riwayat: 'riwayat-grafik',
  pengaturan: 'pengaturan',
};

export const SLUG_TABS: Record<string, TabType> = Object.fromEntries(
  Object.entries(TAB_SLUGS).map(([tab, slug]) => [slug, tab as TabType])
) as Record<string, TabType>;

export const ALL_LOGS_SLUG = 'semua-catatan';

export function parseHash(): { tab: TabType; showAllLogs: boolean } {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (raw === ALL_LOGS_SLUG) return { tab: 'riwayat', showAllLogs: true };
  if (raw && raw in SLUG_TABS) return { tab: SLUG_TABS[raw], showAllLogs: false };
  return { tab: 'beranda', showAllLogs: false };
}

export function hashFor(tab: TabType, showAllLogs = false): string {
  if (showAllLogs) return `#/${ALL_LOGS_SLUG}`;
  return `#/${TAB_SLUGS[tab]}`;
}
