import {
  Ban,
  CheckCircle2,
  Clock,
  Cpu,
  HelpCircle,
  Laptop,
  Search,
  Server,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../contexts/I18nContext';
import { Device, DeviceFilters, DeviceStatus, DeviceType, RiskLevel } from '../types';

interface DeviceTableProps {
  devices: Device[];
  filters: DeviceFilters;
  onFiltersChange: (next: DeviceFilters) => void;
  onChangeStatus: (id: string, status: DeviceStatus, reason?: string) => Promise<void>;
}

const statusStyles: Record<DeviceStatus, string> = {
  autorizado:
    'border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  desconocido:
    'border-amber-500/40 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  rogue:
    'border-rose-500/50 bg-rose-50 text-rose-700 font-bold dark:bg-rose-500/20 dark:text-rose-300',
};

const riskStyles: Record<RiskLevel, string> = {
  Bajo: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300',
  Medio: 'border-amber-500/40 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300',
  Alto: 'border-orange-500/40 bg-orange-50 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300',
  Crítico:
    'border-rose-500/50 bg-rose-100 text-rose-800 animate-pulse dark:bg-rose-500/20 dark:text-rose-200',
};

function DeviceTypeIcon({ type }: { type: DeviceType }) {
  switch (type) {
    case 'Servidor':
      return <Server className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />;
    case 'Workstation':
      return <Laptop className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />;
    case 'Móvil':
      return <Smartphone className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    case 'IoT':
      return <Cpu className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
    default:
      return <Wifi className="h-4 w-4 text-slate-500 dark:text-slate-400" />;
  }
}

export function DeviceTable({
  devices,
  filters,
  onFiltersChange,
  onChangeStatus,
}: DeviceTableProps) {
  const { t, locale, labelStatus, labelRisk, labelType } = useI18n();
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [auditNote, setAuditNote] = useState<string>('');

  const handleAction = async (device: Device, targetStatus: DeviceStatus) => {
    if (device.status === targetStatus) return;
    setUpdatingId(device.id);
    try {
      await onChangeStatus(device.id, targetStatus, auditNote.trim() || undefined);
      setAuditNote('');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-xl">
      {/* Cabecera y Filtros */}
      <div className="border-b border-slate-200 p-4 dark:border-slate-800 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.devices.title}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">{t.devices.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={auditNote}
              onChange={(e) => setAuditNote(e.target.value)}
              placeholder={t.devices.auditNotePlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-200 dark:placeholder-slate-500 lg:w-72"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={filters.search ?? ''}
              onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              placeholder={t.devices.searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:placeholder-slate-500"
            />
          </div>

          <select
            value={filters.status ?? ''}
            onChange={(e) =>
              onFiltersChange({ ...filters, status: e.target.value as DeviceStatus | '' })
            }
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="">{t.devices.allStatuses}</option>
            <option value="autorizado">{t.devices.statusAuthorized}</option>
            <option value="desconocido">{t.devices.statusUnknown}</option>
            <option value="rogue">{t.devices.statusRogue}</option>
          </select>

          <select
            value={filters.risk_level ?? ''}
            onChange={(e) =>
              onFiltersChange({ ...filters, risk_level: e.target.value as RiskLevel | '' })
            }
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="">{t.devices.allRisks}</option>
            <option value="Crítico">{t.devices.riskCritical}</option>
            <option value="Alto">{t.devices.riskHigh}</option>
            <option value="Medio">{t.devices.riskMedium}</option>
            <option value="Bajo">{t.devices.riskLow}</option>
          </select>

          <select
            value={filters.type ?? ''}
            onChange={(e) =>
              onFiltersChange({ ...filters, type: e.target.value as DeviceType | '' })
            }
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="">{t.devices.allTypes}</option>
            <option value="Servidor">{t.devices.typeServer}</option>
            <option value="Workstation">{t.devices.typeWorkstation}</option>
            <option value="IoT">{t.devices.typeIot}</option>
            <option value="Móvil">{t.devices.typeMobile}</option>
            <option value="Desconocido">{t.devices.typeUnknown}</option>
          </select>
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-semibold">{t.devices.colDevice}</th>
              <th className="px-4 py-3 font-semibold">{t.devices.colNetwork}</th>
              <th className="px-4 py-3 font-semibold">{t.devices.colTypeVendor}</th>
              <th className="px-4 py-3 font-semibold">{t.devices.colRisk}</th>
              <th className="px-4 py-3 font-semibold">{t.devices.colStatus}</th>
              <th className="px-4 py-3 font-semibold">{t.devices.colLastSeen}</th>
              <th className="px-4 py-3 text-right font-semibold">{t.devices.colActions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
            {!devices || devices.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.devices.emptyPrefix}{' '}
                  <strong className="text-cyan-700 dark:text-cyan-300">n8n</strong>{' '}
                  {t.devices.emptyMiddle}{' '}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-cyan-700 dark:bg-slate-800 dark:text-cyan-300">
                    POST /api/v1/scans/ingest
                  </code>
                  .
                </td>
              </tr>
            ) : (
              devices.map((device) => {
                const isBusy = updatingId === device.id;
                return (
                  <tr
                    key={device.id}
                    className={`transition hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      device.status === 'rogue' ? 'bg-rose-50/60 dark:bg-rose-950/15' : ''
                    }`}
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {device.hostname}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                        ID: {device.id.slice(0, 8)}…
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-mono">
                      <div className="font-semibold text-cyan-700 dark:text-cyan-300">
                        {device.ip_address}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {device.mac_address}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                        <DeviceTypeIcon type={device.type} />
                        <span>{labelType(device.type)}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {device.vendor}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          riskStyles[device.risk_level] || riskStyles.Medio
                        }`}
                      >
                        {labelRisk(device.risk_level)}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] uppercase tracking-wide ${
                          statusStyles[device.status]
                        }`}
                      >
                        {labelStatus(device.status)}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-1 text-xs">
                        <Clock className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                        {new Date(device.last_seen).toLocaleString(locale)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {t.devices.firstSeen}{' '}
                        {new Date(device.first_seen).toLocaleDateString(locale)}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {device.status !== 'autorizado' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(device, 'autorizado')}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/30"
                            title={t.devices.btnAuthorizeTitle}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t.devices.btnAuthorize}
                          </button>
                        )}

                        {device.status !== 'rogue' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(device, 'rogue')}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/30"
                            title={t.devices.btnBlockTitle}
                          >
                            <Ban className="h-3.5 w-3.5" />
                            {t.devices.btnBlock}
                          </button>
                        )}

                        {device.status !== 'desconocido' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(device, 'desconocido')}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 transition hover:bg-amber-100 disabled:opacity-50 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/25"
                            title={t.devices.btnReviewTitle}
                          >
                            <HelpCircle className="h-3.5 w-3.5" />
                            {t.devices.btnReview}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
