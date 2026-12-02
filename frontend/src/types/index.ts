export type DeviceType = 'Móvil' | 'Workstation' | 'IoT' | 'Servidor' | 'Desconocido';
export type DeviceStatus = 'autorizado' | 'desconocido' | 'rogue';
export type RiskLevel = 'Bajo' | 'Medio' | 'Alto' | 'Crítico';

export interface Device {
  id: string;
  mac_address: string;
  ip_address: string;
  hostname: string;
  vendor: string;
  type: DeviceType;
  status: DeviceStatus;
  risk_level: RiskLevel;
  first_seen: string;
  last_seen: string;
  _count?: {
    alerts: number;
  };
}

export interface ScanRecord {
  id: string;
  subnet: string;
  detected_count: number;
  new_devices_count: number;
  scanned_at: string;
}

export interface AlertItem {
  id: string;
  device_id: string;
  severity: RiskLevel;
  description: string;
  is_resolved: boolean;
  resolved_at: string | null;
  created_at: string;
  device: {
    id: string;
    mac_address: string;
    ip_address: string;
    hostname: string;
    vendor: string;
    type: DeviceType;
    status: DeviceStatus;
    risk_level: RiskLevel;
  };
}

export interface AuditLogEntry {
  id: string;
  event_type: string;
  actor: string;
  entity_type: string;
  entity_id: string | null;
  description: string;
  metadata: Record<string, unknown>;
  previous_hash: string;
  integrity_hash: string;
  created_at: string;
}

export interface DashboardStats {
  total_devices: number;
  authorized_devices: number;
  unknown_devices: number;
  rogue_devices: number;
  active_alerts: number;
  critical_rogue_alerts: number;
  compliance_rate: number;
  total_audit_events: number;
  last_scan: ScanRecord | null;
}

export interface AuditVerificationResult {
  valid: boolean;
  checked_count: number;
  latest_hash?: string;
  verified_at?: string;
  corrupted_at_id?: string;
  reason?: string;
}

export interface DeviceFilters {
  status?: DeviceStatus | '';
  risk_level?: RiskLevel | '';
  type?: DeviceType | '';
  search?: string;
}

export type AuditCategory = 'all' | 'security' | 'usage';

export type UsageEventType =
  | 'SESSION_STARTED'
  | 'UI_THEME_CHANGED'
  | 'UI_LANGUAGE_CHANGED'
  | 'CHATBOT_QUERY'
  | 'DATA_REFRESHED'
  | 'AUDIT_VERIFIED'
  | 'AUDIT_EXPORTED'
  | 'FILTER_APPLIED'
  | 'MOCK_SCAN_TRIGGERED'
  | 'SYSTEM_NAVIGATION';

export interface AuditLogResponse {
  logs: AuditLogEntry[];
  summary: {
    security_events: number;
    usage_events: number;
    total_events: number;
  };
}

export type ChatUiAction =
  | 'SWITCH_THEME_LIGHT'
  | 'SWITCH_THEME_DARK'
  | 'SWITCH_LANG_ES'
  | 'SWITCH_LANG_EN'
  | 'REFRESH_DATA'
  | 'VERIFY_AUDIT'
  | 'SIMULATE_SCAN'
  | null;

export interface ChatResponsePayload {
  reply: string;
  action: ChatUiAction;
  suggestions: string[];
  timestamp: string;
}
