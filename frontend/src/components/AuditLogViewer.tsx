import {
  Activity,
  Download,
  FileCheck2,
  Lock,
  Mic,
  Search,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../contexts/I18nContext';
import { AuditCategory, AuditLogEntry, AuditVerificationResult } from '../types';

interface AuditLogViewerProps {
  logs: AuditLogEntry[];
  summary: {
    security_events: number;
    usage_events: number;
    total_events: number;
  };
  category: AuditCategory;
  onCategoryChange: (next: AuditCategory) => void;
  eventFilter: string;
  onEventFilterChange: (next: string) => void;
  searchQuery: string;
  onSearchChange: (next: string) => void;
  verification: AuditVerificationResult | null;
  onVerifyChain: () => Promise<void>;
  onExport: (format: 'csv' | 'json') => void;
}

const eventColors: Record<string, string> = {
  SCAN_INGESTED:
    'border-cyan-500/40 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
  DEVICE_DISCOVERED:
    'border-amber-500/40 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  ROGUE_DETECTED:
    'border-rose-500/50 bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
  DEVICE_STATUS_CHANGED:
    'border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  DEVICE_IP_CHANGED:
    'border-purple-500/40 bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
  ALERT_RESOLVED:
    'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300',
  SESSION_STARTED:
    'border-sky-500/40 bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  UI_THEME_CHANGED:
    'border-indigo-500/40 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
  UI_LANGUAGE_CHANGED:
    'border-violet-500/40 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  CHATBOT_QUERY:
    'border-fuchsia-500/40 bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-500/15 dark:text-fuchsia-300',
  DATA_REFRESHED:
    'border-teal-500/40 bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
  AUDIT_VERIFIED:
    'border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  AUDIT_EXPORTED:
    'border-blue-500/40 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  MOCK_SCAN_TRIGGERED:
    'border-cyan-500/40 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
  FILTER_APPLIED:
    'border-slate-400/40 bg-slate-100 text-slate-700 dark:bg-slate-700/40 dark:text-slate-300',
  SYSTEM_NAVIGATION:
    'border-slate-400/40 bg-slate-100 text-slate-700 dark:bg-slate-700/40 dark:text-slate-300',
};

const SECURITY_EVENTS = [
  'SCAN_INGESTED',
  'ROGUE_DETECTED',
  'DEVICE_DISCOVERED',
  'DEVICE_STATUS_CHANGED',
  'DEVICE_IP_CHANGED',
  'ALERT_RESOLVED',
];

const USAGE_EVENTS = [
  'SESSION_STARTED',
  'UI_THEME_CHANGED',
  'UI_LANGUAGE_CHANGED',
  'CHATBOT_QUERY',
  'DATA_REFRESHED',
  'AUDIT_VERIFIED',
  'AUDIT_EXPORTED',
  'MOCK_SCAN_TRIGGERED',
];

export function AuditLogViewer({
  logs,
  summary,
  category,
  onCategoryChange,
  eventFilter,
  onEventFilterChange,
  searchQuery,
  onSearchChange,
  verification,
  onVerifyChain,
  onExport,
}: AuditLogViewerProps) {
  const { t, locale, formatText, labelEvent } = useI18n();
  const [verifying, setVerifying] = useState(false);

  const handleVerify = async () => {
    setVerifying(true);
    try {
      await onVerifyChain();
    } finally {
      setVerifying(false);
    }
  };

  const eventOptions =
    category === 'security'
      ? SECURITY_EVENTS
      : category === 'usage'
      ? USAGE_EVENTS
      : [...USAGE_EVENTS, ...SECURITY_EVENTS];

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-xl">
      <div className="border-b border-slate-200 p-4 dark:border-slate-800 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-cyan-100 p-2 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-400">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t.audit.title}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.audit.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onExport('csv')}
              title={t.audit.exportTitle}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Download className="h-3 w-3" />
              {t.audit.exportCsv}
            </button>
            <button
              type="button"
              onClick={() => onExport('json')}
              title={t.audit.exportTitle}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Download className="h-3 w-3" />
              {t.audit.exportJson}
            </button>
            <button
              type="button"
              disabled={verifying}
              onClick={handleVerify}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-50 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:opacity-50 dark:bg-cyan-500/15 dark:text-cyan-200 dark:hover:bg-cyan-500/25"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              {verifying ? t.audit.verifying : t.audit.verifyBtn}
            </button>
          </div>
        </div>

        {/* Pestañas de Categoría: Todos / Seguridad A.5.9 / Uso del Sistema */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: t.audit.tabAll, count: summary.total_events },
              { id: 'usage', label: t.audit.tabUsage, count: summary.usage_events },
              { id: 'security', label: t.audit.tabSecurity, count: summary.security_events },
            ] as const
          ).map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onCategoryChange(tab.id);
                  onEventFilterChange('');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  active
                    ? 'border-cyan-500/50 bg-cyan-50 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-200'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {tab.id === 'usage' && <Activity className="h-3 w-3" />}
                <span>{tab.label}</span>
                <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filtros de búsqueda y tipo de evento */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.audit.searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:placeholder-slate-500"
            />
          </div>

          <select
            value={eventFilter}
            onChange={(e) => onEventFilterChange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="">{t.audit.allEvents}</option>
            {eventOptions.map((ev) => (
              <option key={ev} value={ev}>
                {labelEvent(ev)} ({ev})
              </option>
            ))}
          </select>
        </div>
      </div>

      {verification && (
        <div
          className={`mx-4 mt-3 flex items-center justify-between rounded-lg border px-3.5 py-2 text-xs ${
            verification.valid
              ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200'
              : 'border-rose-500/50 bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {verification.valid ? (
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            )}
            <span>
              {verification.valid
                ? formatText(t.audit.validMsg, { count: verification.checked_count })
                : formatText(t.audit.invalidMsg, { reason: verification.reason || '' })}
            </span>
          </div>
          {verification.latest_hash && (
            <span className="hidden font-mono text-[11px] text-emerald-700 dark:text-emerald-300/80 sm:inline">
              HEAD: {verification.latest_hash.slice(0, 14)}…
            </span>
          )}
        </div>
      )}

      <div className="max-h-[450px] flex-1 space-y-2.5 overflow-y-auto p-4">
        {logs.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
            {t.audit.empty}
          </div>
        ) : (
          logs.map((entry) => {
            const isUsage = entry.entity_type === 'SYSTEM_USAGE';
            const meta = (entry.metadata || {}) as Record<string, unknown>;
            const inputMode = typeof meta.input_mode === 'string' ? meta.input_mode : null;
            const clientIp = typeof meta.client_ip === 'string' ? meta.client_ip : null;

            return (
              <div
                key={entry.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs transition hover:border-slate-300 dark:border-slate-800/90 dark:bg-slate-950/60 dark:hover:border-slate-700"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                        isUsage
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                          : 'bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300'
                      }`}
                    >
                      {isUsage ? t.audit.entityUsage : t.audit.entitySecurity}
                    </span>

                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        eventColors[entry.event_type] ||
                        'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {labelEvent(entry.event_type)}
                    </span>

                    {inputMode && (
                      <span className="inline-flex items-center gap-1 rounded bg-fuchsia-100 px-1.5 py-0.5 text-[10px] font-medium text-fuchsia-700 dark:bg-fuchsia-500/15 dark:text-fuchsia-300">
                        {inputMode === 'voice' ? (
                          <Mic className="h-2.5 w-2.5" />
                        ) : (
                          <Terminal className="h-2.5 w-2.5" />
                        )}
                        {inputMode === 'voice' ? t.audit.inputVoice : t.audit.inputText}
                      </span>
                    )}

                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t.audit.actorLabel}{' '}
                      <strong className="text-slate-800 dark:text-slate-200">{entry.actor}</strong>
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {new Date(entry.created_at).toLocaleString(locale)}
                  </span>
                </div>

                <p className="mt-1.5 leading-relaxed text-slate-700 dark:text-slate-200">
                  {entry.description}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-1.5 font-mono text-[10px] text-slate-500 dark:border-slate-800/60">
                  <span>
                    SHA-256:{' '}
                    <span className="text-cyan-700 dark:text-cyan-400/80">
                      {entry.integrity_hash.slice(0, 20)}…
                    </span>
                  </span>
                  <div className="flex items-center gap-3">
                    {clientIp && <span>IP: {clientIp}</span>}
                    <span>Prev: {entry.previous_hash.slice(0, 12)}…</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
