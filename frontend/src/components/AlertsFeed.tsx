import { AlertTriangle, BellRing, Check, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../contexts/I18nContext';
import { AlertItem, DeviceStatus, RiskLevel } from '../types';

interface AlertsFeedProps {
  alerts: AlertItem[];
  showResolved: boolean;
  onToggleResolved: (include: boolean) => void;
  onResolveAlert: (id: string) => Promise<void>;
  onAuthorizeDevice: (deviceId: string, status: DeviceStatus) => Promise<void>;
}

const severityBadge: Record<RiskLevel, string> = {
  Crítico:
    'border-rose-500/60 bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
  Alto: 'border-orange-500/50 bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200',
  Medio:
    'border-amber-500/40 bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200',
  Bajo: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

export function AlertsFeed({
  alerts,
  showResolved,
  onToggleResolved,
  onResolveAlert,
  onAuthorizeDevice,
}: AlertsFeedProps) {
  const { t, locale, labelRisk } = useI18n();
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-800 sm:p-5">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-rose-100 p-2 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
            <BellRing className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t.alerts.title}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.alerts.subtitle}</p>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => onToggleResolved(e.target.checked)}
            className="rounded border-slate-300 bg-white text-cyan-600 focus:ring-0 dark:border-slate-700 dark:bg-slate-950 dark:text-cyan-500"
          />
          {t.alerts.showResolved}
        </label>
      </div>

      <div className="max-h-[520px] flex-1 space-y-3 overflow-y-auto p-4">
        {alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <ShieldCheck className="h-10 w-10 text-emerald-500/80" />
            <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
              {t.alerts.emptyTitle}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t.alerts.emptySubtitle}</p>
          </div>
        ) : (
          alerts.map((alert) => {
            const isBusy = busyAlertId === alert.id;
            return (
              <div
                key={alert.id}
                className={`rounded-lg border p-3.5 transition ${
                  alert.is_resolved
                    ? 'border-slate-200 bg-slate-50 opacity-70 dark:border-slate-800 dark:bg-slate-950/40 dark:opacity-65'
                    : alert.severity === 'Crítico' || alert.severity === 'Alto'
                    ? 'border-rose-300 bg-rose-50/70 dark:border-rose-500/35 dark:bg-rose-950/20'
                    : 'border-amber-300 bg-amber-50/40 dark:border-amber-500/25 dark:bg-slate-950/60'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className={`h-4 w-4 ${
                        alert.severity === 'Crítico' || alert.severity === 'Alto'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    />
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        severityBadge[alert.severity] || severityBadge.Medio
                      }`}
                    >
                      {labelRisk(alert.severity)}
                    </span>
                    <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                      {alert.device.ip_address}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      ({alert.device.mac_address})
                    </span>
                  </div>

                  <span className="text-[11px] text-slate-500">
                    {new Date(alert.created_at).toLocaleString(locale)}
                  </span>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  {alert.description}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800/70">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.alerts.hostLabel}{' '}
                    <strong className="text-slate-800 dark:text-slate-300">
                      {alert.device.hostname}
                    </strong>{' '}
                    · {alert.device.vendor}
                  </span>

                  {!alert.is_resolved ? (
                    <div className="flex items-center gap-2">
                      {alert.device.status !== 'autorizado' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyAlertId(alert.id);
                            try {
                              await onAuthorizeDevice(alert.device.id, 'autorizado');
                            } finally {
                              setBusyAlertId(null);
                            }
                          }}
                          className="rounded border border-emerald-500/40 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                        >
                          {t.alerts.btnAuthorize}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyAlertId(alert.id);
                          try {
                            await onResolveAlert(alert.id);
                          } finally {
                            setBusyAlertId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Check className="h-3 w-3" />
                        {t.alerts.btnAcknowledge}
                      </button>
                    </div>
                  ) : (
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                      {t.alerts.resolvedBadge}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
