import React, { useEffect, useState } from 'react';
import { LogIn, LogOut } from 'lucide-react';

interface Me {
  id: string;
  name: string | null;
  email: string;
  avatar_url: string | null;
}

// Tombol login Google. Disembunyikan total kalau backend /api tidak ada
// (mis. `npm run dev` tanpa server Node), supaya dev tetap bersih.
export const AuthButton: React.FC = () => {
  const [me, setMe] = useState<Me | null>(null);
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/me', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(async (res) => {
        const type = res.headers.get('content-type') || '';
        if (!res.ok || !type.includes('application/json')) return null;
        return res.json();
      })
      .then((data) => {
        if (!alive) return;
        setMe((data?.user as Me) ?? null);
        setAvailable(true);
      })
      .catch(() => {
        if (alive) setAvailable(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const handleLogout = async () => {
    setBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      window.location.reload();
    }
  };

  if (!available) return null;

  if (!me) {
    return (
      <a
        href="/api/auth/google"
        title="Masuk dengan Google"
        aria-label="Masuk dengan Google"
        className="h-9 px-2.5 rounded-xl bg-[#1b5e20] hover:bg-[#154a19] text-white flex items-center gap-1.5 text-[11.5px] font-bold transition-colors"
      >
        <LogIn className="w-4 h-4" />
        <span>Masuk</span>
      </a>
    );
  }

  const label = me.name || me.email;
  return (
    <div className="flex items-center gap-1">
      {me.avatar_url ? (
        <img
          src={me.avatar_url}
          alt={label}
          title={me.email}
          className="w-9 h-9 rounded-xl object-cover border border-[#c8e6c9] dark:border-[#2f4f34]"
        />
      ) : (
        <div
          title={me.email}
          className="w-9 h-9 rounded-xl bg-[#e8f5e9] dark:bg-[#1b3d22] text-[#1b5e20] dark:text-[#81c784] flex items-center justify-center text-[13px] font-extrabold"
        >
          {label.slice(0, 1).toUpperCase()}
        </div>
      )}
      <button
        onClick={handleLogout}
        disabled={busy}
        title="Keluar"
        aria-label="Keluar"
        className="w-9 h-9 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] hover:bg-[#e4e7e4] text-[#41493e] dark:text-[#c4e9c2] flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
      </button>
    </div>
  );
};
