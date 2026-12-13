import { useState } from 'react';
import { Accessibility, Moon, Sun, X } from 'lucide-react';

interface AccessibilityFabProps {
  fontSizePercent: number;
  onFontSizeChange: (percent: number) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const STEPS = [85, 100, 115, 130];

/**
 * Tombol aksesibilitas melayang di pojok kanan bawah, di atas bottom nav (mobile)
 * dan di atas area konten (desktop). Isinya ukuran teks + mode gelap.
 */
export function AccessibilityFab({
  fontSizePercent,
  onFontSizeChange,
  darkMode,
  onToggleDarkMode,
}: AccessibilityFabProps) {
  const [open, setOpen] = useState(false);

  const step = (dir: -1 | 1) => {
    const current = STEPS.reduce(
      (best, s) => (Math.abs(s - fontSizePercent) < Math.abs(best - fontSizePercent) ? s : best),
      STEPS[0]
    );
    const index = Math.min(Math.max(STEPS.indexOf(current) + dir, 0), STEPS.length - 1);
    onFontSizeChange(STEPS[index]);
  };

  return (
    <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex flex-col items-end gap-2 print:hidden">
      {open && (
        <div
          role="dialog"
          aria-label="Pengaturan aksesibilitas"
          className="w-[230px] rounded-2xl bg-white dark:bg-[#1e2220] border border-[#e0e0e0] dark:border-[#2c332e] shadow-xl p-3 space-y-3"
        >
          <div className="flex items-center justify-between">
            <p className="text-[12.5px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">Aksesibilitas</p>
            <button
              onClick={() => setOpen(false)}
              aria-label="Tutup pengaturan aksesibilitas"
              className="w-6 h-6 rounded-md hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center text-[#5a6167] dark:text-[#9aa399] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-[#5a6167] dark:text-[#9aa399] mb-1.5">Ukuran Teks</p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => step(-1)}
                disabled={fontSizePercent <= STEPS[0]}
                aria-label="Perkecil ukuran teks"
                className="w-9 h-9 rounded-xl border border-[#d9e8d9] dark:border-[#33503a] text-[13px] font-bold text-[#1b5e20] dark:text-[#81c784] disabled:opacity-40 cursor-pointer"
              >
                A-
              </button>
              <span className="flex-1 text-center text-[13px] font-bold text-[#1a1c1e] dark:text-[#eff1ef]">
                {fontSizePercent}%
              </span>
              <button
                onClick={() => step(1)}
                disabled={fontSizePercent >= STEPS[STEPS.length - 1]}
                aria-label="Perbesar ukuran teks"
                className="w-9 h-9 rounded-xl border border-[#d9e8d9] dark:border-[#33503a] text-[15px] font-bold text-[#1b5e20] dark:text-[#81c784] disabled:opacity-40 cursor-pointer"
              >
                A+
              </button>
            </div>
            {fontSizePercent !== 100 && (
              <button
                onClick={() => onFontSizeChange(100)}
                className="mt-1.5 text-[11px] font-semibold text-[#1b5e20] dark:text-[#81c784] underline cursor-pointer"
              >
                Kembalikan ukuran normal
              </button>
            )}
          </div>

          <button
            onClick={onToggleDarkMode}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl border border-[#e0e0e0] dark:border-[#2c332e] text-[11.5px] font-semibold text-[#1a1c1e] dark:text-[#eff1ef] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {darkMode ? 'Mode Terang' : 'Mode Gelap'}
            </span>
            <span
              className={`w-8 h-4 rounded-full relative transition-colors ${
                darkMode ? 'bg-[#1b5e20] dark:bg-[#81c784]' : 'bg-[#d5dbd5] dark:bg-[#3a4340]'
              }`}
            >
              <span
                className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                  darkMode ? 'left-4' : 'left-0.5'
                }`}
              />
            </span>
          </button>
        </div>
      )}

      <button
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? 'Tutup pengaturan aksesibilitas' : 'Buka pengaturan aksesibilitas'}
        title="Aksesibilitas"
        className={`w-12 h-12 rounded-full shadow-lg flex items-center justify-center transition-transform cursor-pointer ${
          open
            ? 'bg-[#0f3d14] text-white dark:bg-[#81c784] dark:text-[#0c2a10] scale-95'
            : 'bg-[#1b5e20] text-white dark:bg-[#2e7d32] hover:scale-105'
        }`}
      >
        <Accessibility className="w-6 h-6" />
      </button>
    </div>
  );
}
