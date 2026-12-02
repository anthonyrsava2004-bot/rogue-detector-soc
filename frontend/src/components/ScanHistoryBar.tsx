import { Radar } from 'lucide-react';
import { useI18n } from '../contexts/I18nContext';
import { ScanRecord } from '../types';

interface ScanHistoryBarProps {
  scans: ScanRecord[];
}

export function ScanHistoryBar({ scans }: ScanHistoryBarProps) {
  const { t, locale, formatText } = useI18n();

  if (scans.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900/50">
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
        <Radar className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
        {t.scans.title}
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {scans.map((scan) => (
          <div
            key={scan.id}
            className="min-w-[215px] shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/70"
          >
            <div className="flex items-center justify-between font-mono">
              <span className="font-semibold text-cyan-700 dark:text-cyan-300">{scan.subnet}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  scan.new_devices_count > 0
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {formatText(t.scans.newSuffix, { count: scan.new_devices_count })}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{formatText(t.scans.hosts, { count: scan.detected_count })}</span>
              <span>{new Date(scan.scanned_at).toLocaleTimeString(locale)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
