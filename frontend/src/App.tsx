import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertsFeed } from './components/AlertsFeed';
import { AuditLogViewer } from './components/AuditLogViewer';
import { ChatbotWidget } from './components/ChatbotWidget';
import { DeviceTable } from './components/DeviceTable';
import { Header } from './components/Header';
import { KpiCards } from './components/KpiCards';
import { ScanHistoryBar } from './components/ScanHistoryBar';
import { useI18n } from './contexts/I18nContext';
import { useTheme } from './contexts/ThemeContext';
import { SSE_STREAM_URL, api } from './services/api';
import {
  AlertItem,
  AuditCategory,
  AuditLogEntry,
  AuditVerificationResult,
  ChatUiAction,
  DashboardStats,
  Device,
  DeviceFilters,
  DeviceStatus,
  ScanRecord,
  UsageEventType,
} from './types';

export function App() {
  const { theme, setTheme, toggleTheme } = useTheme();
  const { lang, setLang, toggleLang, t, formatText, labelStatus } = useI18n();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditSummary, setAuditSummary] = useState({
    security_events: 0,
    usage_events: 0,
    total_events: 0,
  });
  const [scans, setScans] = useState<ScanRecord[]>([]);

  const [filters, setFilters] = useState<DeviceFilters>({
    status: '',
    risk_level: '',
    type: '',
    search: '',
  });
  const [showResolvedAlerts, setShowResolvedAlerts] = useState(false);
  const [auditCategory, setAuditCategory] = useState<AuditCategory>('all');
  const [auditEventFilter, setAuditEventFilter] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [verification, setVerification] = useState<AuditVerificationResult | null>(null);

  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const sessionLoggedRef = useRef(false);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  const logSystemUsage = useCallback(
    async (event_type: UsageEventType, description: string, metadata?: Record<string, unknown>) => {
      try {
        await api.recordUsageAudit({
          event_type,
          description,
          actor: 'soc-operator',
          metadata,
        });
      } catch {
        // Silencioso para no interrumpir la experiencia de usuario
      }
    },
    []
  );

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      const [statsRes, devicesRes, alertsRes, auditRes, scansRes] = await Promise.all([
        api.getStats(),
        api.getDevices(filters),
        api.getAlerts(showResolvedAlerts),
        api.getAuditLogs({
          eventType: auditEventFilter || undefined,
          category: auditCategory,
          search: auditSearch || undefined,
        }),
        api.getScans(),
      ]);

      setStats(statsRes);
      setDevices(devicesRes);
      setAlerts(alertsRes);
      setAuditLogs(auditRes.logs);
      setAuditSummary(auditRes.summary);
      setScans(scansRes);
    } catch (error) {
      notify(
        'error',
        error instanceof Error ? error.message : t.notifications.backendError
      );
    } finally {
      setLoading(false);
    }
  }, [
    filters,
    showResolvedAlerts,
    auditEventFilter,
    auditCategory,
    auditSearch,
    notify,
    t.notifications.backendError,
  ]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Registrar apertura de sesión del sistema una sola vez en la bitácora de uso
  useEffect(() => {
    if (sessionLoggedRef.current) return;
    sessionLoggedRef.current = true;
    logSystemUsage(
      'SESSION_STARTED',
      `Sesión iniciada en Consola SOC (Tema: ${theme}, Idioma: ${lang.toUpperCase()}).`,
      { theme, language: lang }
    );
  }, [logSystemUsage, theme, lang]);

  // Suscripción en tiempo real mediante Server-Sent Events (SSE)
  useEffect(() => {
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      eventSource = new EventSource(SSE_STREAM_URL);

      eventSource.onopen = () => {
        setSseConnected(true);
      };

      eventSource.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          if (
            parsed.type === 'SCAN_INGESTED' ||
            parsed.type === 'DEVICE_STATUS_UPDATED' ||
            parsed.type === 'ALERT_RESOLVED' ||
            parsed.type === 'AUDIT_LOG_CREATED'
          ) {
            fetchAll();
            if (parsed.type === 'SCAN_INGESTED') {
              notify(
                'success',
                formatText(t.notifications.scanReceived, {
                  subnet: parsed.data?.subnet || 'red',
                  count: parsed.data?.new_devices_count ?? 0,
                })
              );
            }
          }
        } catch {
          // Ignorar heartbeats o tramas vacías
        }
      };

      eventSource.onerror = () => {
        setSseConnected(false);
        eventSource?.close();
        reconnectTimer = setTimeout(connect, 5000);
      };
    };

    connect();

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      eventSource?.close();
    };
  }, [fetchAll, notify, formatText, t.notifications.scanReceived]);

  const handleToggleTheme = useCallback(() => {
    const next = toggleTheme();
    logSystemUsage(
      'UI_THEME_CHANGED',
      `Cambio de tema de interfaz: ${theme} -> ${next}.`,
      { previous_theme: theme, new_theme: next }
    );
  }, [toggleTheme, theme, logSystemUsage]);

  const handleToggleLanguage = useCallback(() => {
    const next = toggleLang();
    logSystemUsage(
      'UI_LANGUAGE_CHANGED',
      `Cambio de idioma de interfaz: ${lang.toUpperCase()} -> ${next.toUpperCase()}.`,
      { previous_language: lang, new_language: next }
    );
  }, [toggleLang, lang, logSystemUsage]);

  const handleManualRefresh = useCallback(async () => {
    await logSystemUsage(
      'DATA_REFRESHED',
      'Sincronización manual de inventario, alertas y bitácora ejecutada por el operador.'
    );
    await fetchAll();
  }, [logSystemUsage, fetchAll]);

  const handleChangeDeviceStatus = async (
    id: string,
    status: DeviceStatus,
    reason?: string
  ) => {
    try {
      await api.updateDeviceStatus(id, status, 'soc-admin', reason);
      notify(
        'success',
        formatText(t.notifications.statusUpdated, { status: labelStatus(status) })
      );
      await fetchAll();
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : t.notifications.statusUpdateError
      );
    }
  };

  const handleResolveAlert = async (alertId: string) => {
    try {
      await api.resolveAlert(alertId, 'soc-admin');
      notify('success', t.notifications.alertResolved);
      await fetchAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : t.notifications.alertResolveError);
    }
  };

  const handleSimulateScan = useCallback(async () => {
    try {
      setSimulating(true);
      await logSystemUsage(
        'MOCK_SCAN_TRIGGERED',
        'Operador ejecutó simulación de escaneo n8n (192.168.100.0/24).'
      );
      const res = await api.simulateN8nScan();
      notify(
        'success',
        formatText(t.notifications.mockProcessed, {
          newCount: res.new_devices_count,
          alertsCount: res.alerts_created_count,
        })
      );
      await fetchAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : t.notifications.mockError);
    } finally {
      setSimulating(false);
    }
  }, [logSystemUsage, notify, formatText, t.notifications.mockProcessed, t.notifications.mockError, fetchAll]);

  const handleVerifyAudit = useCallback(async () => {
    try {
      const res = await api.verifyAuditIntegrity();
      setVerification(res);
      await logSystemUsage(
        'AUDIT_VERIFIED',
        `Verificación criptográfica SHA-256 ejecutada: ${res.valid ? 'VÁLIDA' : 'ALTERADA'} (${res.checked_count} bloques).`,
        { valid: res.valid, checked_count: res.checked_count }
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : t.notifications.verifyError);
    }
  }, [logSystemUsage, notify, t.notifications.verifyError]);

  const handleExportAudit = useCallback(
    (format: 'csv' | 'json') => {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      let content = '';
      let mime = 'application/json';

      if (format === 'json') {
        content = JSON.stringify(auditLogs, null, 2);
      } else {
        mime = 'text/csv;charset=utf-8;';
        const header = 'id,created_at,entity_type,event_type,actor,description,integrity_hash';
        const rows = auditLogs.map((l) =>
          [
            l.id,
            l.created_at,
            l.entity_type,
            l.event_type,
            l.actor,
            `"${(l.description || '').replace(/"/g, '""')}"`,
            l.integrity_hash,
          ].join(',')
        );
        content = [header, ...rows].join('\n');
      }

      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `rogue-detector-audit-${auditCategory}-${stamp}.${format}`;
      link.click();
      URL.revokeObjectURL(url);

      logSystemUsage(
        'AUDIT_EXPORTED',
        `Exportación de bitácora (${format.toUpperCase()}, categoría: ${auditCategory}, registros: ${auditLogs.length}).`,
        { format, category: auditCategory, count: auditLogs.length }
      );
      notify(
        'success',
        formatText(t.notifications.auditExported, { format: format.toUpperCase() })
      );
    },
    [auditLogs, auditCategory, logSystemUsage, notify, formatText, t.notifications.auditExported]
  );

  const handleChatbotAction = useCallback(
    (action: ChatUiAction) => {
      switch (action) {
        case 'SWITCH_THEME_LIGHT':
          setTheme('light');
          logSystemUsage('UI_THEME_CHANGED', 'Tema cambiado a claro mediante Asistente SOC.', {
            new_theme: 'light',
            via: 'chatbot',
          });
          break;
        case 'SWITCH_THEME_DARK':
          setTheme('dark');
          logSystemUsage('UI_THEME_CHANGED', 'Tema cambiado a oscuro mediante Asistente SOC.', {
            new_theme: 'dark',
            via: 'chatbot',
          });
          break;
        case 'SWITCH_LANG_EN':
          setLang('en');
          logSystemUsage('UI_LANGUAGE_CHANGED', 'Idioma cambiado a EN mediante Asistente SOC.', {
            new_language: 'en',
            via: 'chatbot',
          });
          break;
        case 'SWITCH_LANG_ES':
          setLang('es');
          logSystemUsage('UI_LANGUAGE_CHANGED', 'Idioma cambiado a ES mediante Asistente SOC.', {
            new_language: 'es',
            via: 'chatbot',
          });
          break;
        case 'REFRESH_DATA':
          handleManualRefresh();
          break;
        case 'VERIFY_AUDIT':
          handleVerifyAudit();
          break;
        case 'SIMULATE_SCAN':
          handleSimulateScan();
          break;
        default:
          break;
      }
    },
    [setTheme, setLang, logSystemUsage, handleManualRefresh, handleVerifyAudit, handleSimulateScan]
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-200 dark:bg-slate-950 dark:text-slate-100">
      <Header
        sseConnected={sseConnected}
        loading={loading}
        simulating={simulating}
        onRefresh={handleManualRefresh}
        onSimulateScan={handleSimulateScan}
        onToggleTheme={handleToggleTheme}
        onToggleLanguage={handleToggleLanguage}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {banner && (
          <div
            className={`rounded-lg border px-4 py-3 text-xs font-medium shadow-sm ${
              banner.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200'
                : 'border-rose-500/40 bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200'
            }`}
          >
            {banner.text}
          </div>
        )}

        <KpiCards stats={stats} />

        <ScanHistoryBar scans={scans} />

        <DeviceTable
          devices={devices}
          filters={filters}
          onFiltersChange={setFilters}
          onChangeStatus={handleChangeDeviceStatus}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <AlertsFeed
            alerts={alerts}
            showResolved={showResolvedAlerts}
            onToggleResolved={setShowResolvedAlerts}
            onResolveAlert={handleResolveAlert}
            onAuthorizeDevice={handleChangeDeviceStatus}
          />

          <AuditLogViewer
            logs={auditLogs}
            summary={auditSummary}
            category={auditCategory}
            onCategoryChange={setAuditCategory}
            eventFilter={auditEventFilter}
            onEventFilterChange={setAuditEventFilter}
            searchQuery={auditSearch}
            onSearchChange={setAuditSearch}
            verification={verification}
            onVerifyChain={handleVerifyAudit}
            onExport={handleExportAudit}
          />
        </div>
      </main>

      <ChatbotWidget onUiAction={handleChatbotAction} />
    </div>
  );
}

export default App;
