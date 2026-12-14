import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ScrollText } from 'lucide-react';
import { DeviceLogs, fetchDeviceLogs, isServerPetakId } from '../utils/dataApi';

const LEVEL_STYLE: Record<string, string> = {
  info: 'text-[#1b5e20] dark:text-[#81c784]',
  warn: 'text-amber-700 dark:text-amber-300',
  error: 'text-[#b71c1c] dark:text-red-400',
};

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Log perangkat: kejadian dari alat (boot, relay, failsafe, WiFi) dan dari server (perintah, ack). */
export const DeviceLogPanel: React.FC<{ petakId: string }> = ({ petakId }) => {
  const [data, setData] = useState<DeviceLogs | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchDeviceLogs(petakId, 50);
    setFailed(res === null);
    if (res) setData(res);
    setLoading(false);
  }, [petakId]);

  useEffect(() => {
    if (!isServerPetakId(petakId)) return;
    void load();
    const t = setInterval(() => void load(), 10000);
    return () => clearInterval(t);
  }, [petakId, load]);

  if (!isServerPetakId(petakId)) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold flex items-center gap-1.5 text-[#1a1c1e] dark:text-[#eff1ef]">
          <ScrollText className="w-3.5 h-3.5" />
          Log Perangkat
          {data?.pump_state && (
            <span
              className={`ml-1 px-1.5 py-0.5 rounded-md text-[10px] ${
                data.pump_state === 'on' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-[#eceff1] text-[#455a64] dark:bg-[#2c332e] dark:text-[#b0bec5]'
              }`}
            >
              Relay {data.pump_state === 'on' ? 'ON' : 'OFF'}
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="p-1 rounded-lg hover:bg-[#e8f5e9] dark:hover:bg-[#1b3d22] disabled:opacity-50 cursor-pointer"
          aria-label="Muat ulang log"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="max-h-48 overflow-y-auto rounded-xl bg-[#f5f7f5] dark:bg-[#252a27] border border-[#e0e0e0] dark:border-[#2c332e] divide-y divide-[#e0e0e0] dark:divide-[#2c332e]">
        {failed && !data && <p className="p-2.5 text-[11px] text-[#b71c1c] dark:text-red-400">Log belum bisa dimuat.</p>}
        {data && data.logs.length === 0 && <p className="p-2.5 text-[11px] text-[#5f6368]">Belum ada log dari alat ini.</p>}
        {data?.logs.map((l) => (
          <div key={l.id} className="px-2.5 py-1.5 text-[11px] leading-snug">
            <div className="flex items-center justify-between gap-2">
              <span className={`font-mono font-bold ${LEVEL_STYLE[l.level] ?? ''}`}>{l.event}</span>
              <span className="shrink-0 text-[10px] text-[#5f6368] dark:text-[#9aa09c]">
                {l.source === 'device' ? 'alat' : 'server'} · {fmtTime(l.created_at)}
              </span>
            </div>
            {l.message && <div className="text-[#1a1c1e] dark:text-[#d7dbd8]">{l.message}</div>}
          </div>
        ))}
      </div>
    </div>
  );
};
