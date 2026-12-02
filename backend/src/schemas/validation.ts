import { z } from 'zod';

export const DEVICE_TYPES = ['Móvil', 'Workstation', 'IoT', 'Servidor', 'Desconocido'] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

export const DEVICE_STATUSES = ['autorizado', 'desconocido', 'rogue'] as const;
export type DeviceStatus = (typeof DEVICE_STATUSES)[number];

export const RISK_LEVELS = ['Bajo', 'Medio', 'Alto', 'Crítico'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

/**
 * Normaliza direcciones MAC a formato canónico AA:BB:CC:DD:EE:FF
 */
export function normalizeMacAddress(rawMac: string): string {
  const cleaned = rawMac.trim().toUpperCase().replace(/[-.]/g, ':');
  // Si viene como 12 hex continuos (AABBCCDDEEFF)
  if (/^[0-9A-F]{12}$/.test(cleaned)) {
    return cleaned.match(/.{1,2}/g)!.join(':');
  }
  return cleaned;
}

/**
 * Normaliza el tipo de activo proveniente del agente IA de n8n
 */
export function normalizeDeviceType(raw?: string | null): DeviceType {
  if (!raw) return 'Desconocido';
  const v = raw.trim().toLowerCase();
  if (v === 'móvil' || v === 'movil' || v === 'mobile' || v === 'smartphone' || v === 'phone') {
    return 'Móvil';
  }
  if (v === 'workstation' || v === 'pc' || v === 'laptop' || v === 'desktop' || v === 'estación') {
    return 'Workstation';
  }
  if (v === 'iot' || v === 'smart' || v === 'camera' || v === 'cámara' || v === 'printer' || v === 'router') {
    return 'IoT';
  }
  if (v === 'servidor' || v === 'server' || v === 'nas') {
    return 'Servidor';
  }
  return 'Desconocido';
}

/**
 * Normaliza el nivel de riesgo clasificado por IA en n8n
 */
export function normalizeRiskLevel(raw?: string | null): RiskLevel {
  if (!raw) return 'Medio';
  const v = raw.trim().toLowerCase();
  if (v === 'bajo' || v === 'low') return 'Bajo';
  if (v === 'medio' || v === 'medium' || v === 'moderate') return 'Medio';
  if (v === 'alto' || v === 'high') return 'Alto';
  if (v === 'crítico' || v === 'critico' || v === 'critical') return 'Crítico';
  return 'Medio';
}

const macRegex = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$|^[0-9A-Fa-f]{12}$/;

export const scannedDeviceSchema = z.object({
  ip: z.string().trim().min(3, 'IP inválida').max(45),
  mac: z
    .string()
    .trim()
    .regex(macRegex, 'Formato de dirección MAC inválido (esperado AA:BB:CC:DD:EE:FF)')
    .transform(normalizeMacAddress),
  vendor: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : 'Desconocido')),
  hostname: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : 'Dispositivo-Desconocido')),
  type: z.string().nullable().optional().transform(normalizeDeviceType),
  risk_level: z.string().nullable().optional().transform(normalizeRiskLevel),
  scanned_at: z
    .string()
    .datetime({ offset: true })
    .optional()
    .or(z.string().optional())
    .transform((val) => {
      if (!val) return new Date();
      const parsed = new Date(val);
      return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    }),
});

export const ingestScanSchema = z.object({
  subnet: z.string().trim().min(3, 'Subnet requerida (ej. 192.168.1.0/24)').max(64),
  data: z.object({
    scanned_count: z.number().int().nonnegative().optional(),
    devices: z.array(scannedDeviceSchema).default([]),
  }),
});

export type IngestScanPayload = z.infer<typeof ingestScanSchema>;
export type ScannedDeviceInput = z.infer<typeof scannedDeviceSchema>;

export const updateDeviceStatusSchema = z.object({
  status: z.enum(DEVICE_STATUSES, {
    errorMap: () => ({ message: "El estado debe ser 'autorizado', 'desconocido' o 'rogue'" }),
  }),
  actor: z.string().trim().min(1).max(120).optional().default('soc-admin'),
  reason: z.string().trim().max(500).optional(),
});

export const deviceQuerySchema = z.object({
  status: z.enum(DEVICE_STATUSES).optional(),
  risk_level: z.enum(RISK_LEVELS).optional(),
  type: z.enum(DEVICE_TYPES).optional(),
  search: z.string().trim().optional(),
});
