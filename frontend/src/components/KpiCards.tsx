import { AlertOctagon, HelpCircle, Network, ShieldCheck } from 'lucide-react';
import { useI18n } from '../contexts/I18nContext';
import { DashboardStats } from '../types';

interface KpiCardsProps {
  stats: DashboardStats | null;
}

export function KpiCards({ stats }: KpiCardsProps) {
  const { t, locale, formatText } = useI18n();

  const total = stats?.total_devices ?? 0;
  const authorized = stats?.authorized_devices ?? 0;
  const unknown = stats?.unknown_devices ?? 0;
  const rogue = stats?.rogue_devices ?? 0;
  const criticalAlerts = stats?.critical_rogue_alerts ?? 0;
  const compliance = stats?.compliance_rate ?? 0;

  return (
    <section
      aria-label={t.kpi.ariaLabel}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* KPI 1: Activos Autorizados */}
      <div className="rounded-xl border border-emerald-500/30 bg-white p-5 shadow-sm transition-colors dark:border-emerald-500/25 dark:bg-gradient-to-br dark:from-slate-900 dark:to-slate-900/60 dark:shadow-lg">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            {t.kpi.authorizedTitle}
          </span>
          <div className="rounded-lg bg-emerald-100 p-2 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2.5">
          <span className="text-3xl font-bold text-slate-900 dark:text-white">{authorized}</span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {formatText(t.kpi.ofDetected, { total })}
          </span>
        </div>
        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{t.kpi.complianceLabel}</span>
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
              {compliance}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${compliance}%` }}
            />
          </div>
        </div>
      </div>

      {/* KPI 2: Dispositivos en Revisión (desconocido) */}
      <div className="rounded-xl border border-amber-500/30 bg-white p-5 shadow-sm transition-colors dark:border-amber-500/25 dark:bg-gradient-to-br dark:from-slate-900 dark:to-slate-900/60 dark:shadow-lg">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            {t.kpi.reviewTitle}
          </span>
          <div className="rounded-lg bg-amber-100 p-2 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
            <HelpCircle className="h-5 w-5" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2.5">
          <span className="text-3xl font-bold text-slate-900 dark:text-white">{unknown}</span>
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
            {t.kpi.unknownBadge}
          </span>
        </div>
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{t.kpi.reviewDesc}</p>
      </div>

      {/* KPI 3: Alertas Rogue y Críticas */}
      <div className="rounded-xl border border-rose-500/35 bg-gradient-to-br from-white via-white to-rose-50/70 p-5 shadow-sm transition-colors dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/25 dark:shadow-lg">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400">
            {t.kpi.rogueTitle}
          </span>
          <div className="rounded-lg bg-rose-100 p-2 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
            <AlertOctagon className="h-5 w-5" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-3">
          <span className="text-3xl font-bold text-rose-700 dark:text-rose-300">{rogue}</span>
          <span className="rounded border border-rose-500/30 bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            {formatText(t.kpi.criticalAlerts, { count: criticalAlerts })}
          </span>
        </div>
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{t.kpi.rogueDesc}</p>
      </div>

      {/* KPI 4: Telemetría n8n & Último Escaneo */}
      <div className="rounded-xl border border-cyan-500/30 bg-white p-5 shadow-sm transition-colors dark:border-cyan-500/25 dark:bg-gradient-to-br dark:from-slate-900 dark:to-slate-900/60 dark:shadow-lg">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
            {t.kpi.lastScanTitle}
          </span>
          <div className="rounded-lg bg-cyan-100 p-2 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-400">
            <Network className="h-5 w-5" />
          </div>
        </div>
        {stats?.last_scan ? (
          <>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="font-mono text-xl font-bold text-slate-900 dark:text-white">
                {stats.last_scan.subnet}
              </span>
              <span className="rounded bg-cyan-100 px-2 py-0.5 text-xs font-semibold text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300">
                {formatText(t.kpi.newSuffix, { count: stats.last_scan.new_devices_count })}
              </span>
            </div>
            <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
              {t.kpi.detectedLabel}{' '}
              <strong className="text-slate-900 dark:text-slate-200">
                {stats.last_scan.detected_count}
              </strong>{' '}
              · {new Date(stats.last_scan.scanned_at).toLocaleString(locale)}
            </p>
          </>
        ) : (
          <>
            <div className="mt-3 text-lg font-semibold text-slate-700 dark:text-slate-300">
              {t.kpi.waitingIngest}
            </div>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              POST <code className="text-cyan-700 dark:text-cyan-300">/api/v1/scans/ingest</code>{' '}
              {t.kpi.readyPort}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
