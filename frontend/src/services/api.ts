import {
  AlertItem,
  AuditCategory,
  AuditLogEntry,
  AuditLogResponse,
  AuditVerificationResult,
  ChatResponsePayload,
  DashboardStats,
  Device,
  DeviceFilters,
  DeviceStatus,
  ScanRecord,
  UsageEventType,
} from '../types';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export const SSE_STREAM_URL =
  import.meta.env.VITE_SSE_URL ||
  (window.location.port === '5173'
    ? 'http://localhost:3000/api/v1/events/stream'
    : `${API_BASE}/events/stream`);

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(payload?.error || `Error HTTP ${response.status}`);
  }

  return payload?.data as T;
}

export const api = {
  getStats: () => request<DashboardStats>('/dashboard/stats'),

  getDevices: async (filters: DeviceFilters = {}): Promise<Device[]> => {
    const params = new URLSearchParams();
    if (filters.status) params.set('status', filters.status);
    if (filters.risk_level) params.set('risk_level', filters.risk_level);
    if (filters.type) params.set('type', filters.type);
    if (filters.search?.trim()) params.set('search', filters.search.trim());
    const qs = params.toString();
    const data = await request<Device[]>(`/devices${qs ? `?${qs}` : ''}`);
    return Array.isArray(data) ? data : [];
  },

  updateDeviceStatus: (
    id: string,
    status: DeviceStatus,
    actor = 'soc-admin',
    reason?: string
  ) =>
    request<Device>(`/devices/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, actor, reason }),
    }),

  getAlerts: async (includeResolved = false): Promise<AlertItem[]> => {
    const data = await request<AlertItem[]>(`/alerts?include_resolved=${includeResolved}`);
    return Array.isArray(data) ? data : [];
  },

  resolveAlert: (id: string, actor = 'soc-admin') =>
    request<AlertItem>(`/alerts/${id}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify({ actor }),
    }),

  getAuditLogs: async (params?: {
    eventType?: string;
    category?: AuditCategory;
    search?: string;
  }): Promise<AuditLogResponse> => {
    const qsParams = new URLSearchParams();
    if (params?.eventType) qsParams.set('event_type', params.eventType);
    if (params?.category && params.category !== 'all') qsParams.set('category', params.category);
    if (params?.search?.trim()) qsParams.set('search', params.search.trim());
    const qs = qsParams.toString();

    const response = await fetch(`${API_BASE}/audit-log${qs ? `?${qs}` : ''}`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(payload?.error || `Error HTTP ${response.status}`);
    }
    return {
      logs: Array.isArray(payload?.data) ? (payload.data as AuditLogEntry[]) : [],
      summary: payload?.summary ?? {
        security_events: 0,
        usage_events: 0,
        total_events: 0,
      },
    };
  },

  recordUsageAudit: (payload: {
    event_type: UsageEventType;
    description: string;
    actor?: string;
    metadata?: Record<string, unknown>;
  }) =>
    request<AuditLogEntry>('/audit-log/usage', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyAuditIntegrity: () => request<AuditVerificationResult>('/audit-log/verify'),

  sendChatMessage: (payload: {
    message: string;
    language: 'es' | 'en';
    input_mode: 'text' | 'voice';
    actor?: string;
  }) =>
    request<ChatResponsePayload>('/chat/message', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getScans: async (): Promise<ScanRecord[]> => {
    const data = await request<ScanRecord[]>('/scans?limit=10');
    return Array.isArray(data) ? data : [];
  },

  /**
   * Envía el payload sintético fijo de la subred 192.168.100.0/24 a POST /api/v1/scans/ingest
   */
  simulateN8nScan: () => {
    const now = new Date().toISOString();
    const mockPayload = {
      subnet: '192.168.100.0/24',
      data: {
        scanned_count: 5,
        devices: [
          {
            ip: '192.168.100.10',
            mac: '00:1A:2B:3C:4D:01',
            vendor: 'Dell Inc.',
            hostname: 'SRV-AD-CORP01',
            type: 'Servidor',
            risk_level: 'Bajo',
            scanned_at: now,
          },
          {
            ip: '192.168.100.24',
            mac: '3C:52:82:99:10:AA',
            vendor: 'HP Inc.',
            hostname: 'GISELE GH',
            type: 'Workstation',
            risk_level: 'Bajo',
            scanned_at: now,
          },
          {
            ip: '192.168.100.50',
            mac: 'AA:BB:CC:DD:EE:FF',
            vendor: 'Android',
            hostname: 'Galaxy s26',
            type: 'Móvil',
            risk_level: 'Alto',
            scanned_at: now,
          },
          {
            ip: '192.168.100.112',
            mac: 'F4:0F:24:81:6B:33',
            vendor: 'Android',
            hostname: 'Motorola G9',
            type: 'Móvil',
            risk_level: 'Medio',
            scanned_at: now,
          },
          {
            ip: '192.168.100.205',
            mac: 'DE:AD:BE:EF:12:99',
            vendor: 'Raspberry Pi Trading',
            hostname: 'RPI-DROPBOX-ROGUE',
            type: 'IoT',
            risk_level: 'Crítico',
            scanned_at: now,
          },
        ],
      },
    };

    return request<{
      scan_id: string;
      new_devices_count: number;
      alerts_created_count: number;
    }>('/scans/ingest', {
      method: 'POST',
      body: JSON.stringify(mockPayload),
    });
  },
};
