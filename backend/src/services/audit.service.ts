import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

export type AuditEventType =
  | 'SCAN_INGESTED'
  | 'DEVICE_DISCOVERED'
  | 'DEVICE_STATUS_CHANGED'
  | 'DEVICE_IP_CHANGED'
  | 'ROGUE_DETECTED'
  | 'ALERT_RESOLVED'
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

export type AuditEntityType = 'SCAN' | 'DEVICE' | 'ALERT' | 'SYSTEM_USAGE';

export interface CreateAuditEntryInput {
  event_type: AuditEventType;
  actor: string;
  entity_type: AuditEntityType;
  entity_id?: string | null;
  description: string;
  metadata?: Record<string, unknown>;
}

/**
 * Serialización determinista de JSON para garantizar consistencia con JSONB de PostgreSQL
 */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const pairs = sortedKeys
    .filter((k) => record[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`);
  return `{${pairs.join(',')}}`;
}

export function computeAuditHash(params: {
  previous_hash: string;
  event_type: string;
  actor: string;
  entity_type: string;
  entity_id: string | null;
  description: string;
  metadata: unknown;
  created_at_iso: string;
}): string {
  const raw = [
    params.previous_hash,
    params.event_type,
    params.actor,
    params.entity_type,
    params.entity_id ?? '',
    params.description,
    canonicalJson(params.metadata ?? {}),
    params.created_at_iso,
  ].join('|');

  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

/**
 * Registra un evento en la bitácora inmutable encadenando el hash SHA-256 anterior.
 * Usa pg_advisory_xact_lock dentro de una transacción para evitar condiciones de carrera
 * y preservar siempre la integridad de la cadena SHA-256.
 */
async function insertAuditLogInTx(input: CreateAuditEntryInput, tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(28059)`;

  const lastEntry = await tx.auditLog.findFirst({
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    select: { integrity_hash: true, created_at: true },
  });

  const previous_hash = lastEntry?.integrity_hash ?? GENESIS_HASH;

  // Garantizamos orden estrictamente monótono de timestamps dentro de lotes rápidos
  const nowMs = Date.now();
  const lastMs = lastEntry ? lastEntry.created_at.getTime() : 0;
  const createdAt = new Date(nowMs <= lastMs ? lastMs + 1 : nowMs);

  const metadataObj = input.metadata ?? {};
  const integrity_hash = computeAuditHash({
    previous_hash,
    event_type: input.event_type,
    actor: input.actor,
    entity_type: input.entity_type,
    entity_id: input.entity_id ?? null,
    description: input.description,
    metadata: metadataObj,
    created_at_iso: createdAt.toISOString(),
  });

  return tx.auditLog.create({
    data: {
      event_type: input.event_type,
      actor: input.actor,
      entity_type: input.entity_type,
      entity_id: input.entity_id ?? null,
      description: input.description,
      metadata: metadataObj as Prisma.InputJsonValue,
      previous_hash,
      integrity_hash,
      created_at: createdAt,
    },
  });
}

export async function recordAuditLog(
  input: CreateAuditEntryInput,
  tx?: Prisma.TransactionClient
) {
  if (tx) {
    return insertAuditLogInTx(input, tx);
  }
  return prisma.$transaction(async (innerTx) => insertAuditLogInTx(input, innerTx));
}

/**
 * Verifica criptográficamente toda la cadena de auditoría ISO 27001 A.5.9
 */
export async function verifyAuditChainIntegrity() {
  const entries = await prisma.auditLog.findMany({
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
  });

  let expectedPrevHash = GENESIS_HASH;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.previous_hash !== expectedPrevHash) {
      return {
        valid: false,
        checked_count: entries.length,
        corrupted_at_id: entry.id,
        reason: 'Ruptura en el encadenamiento previous_hash',
      };
    }

    const recalculated = computeAuditHash({
      previous_hash: entry.previous_hash,
      event_type: entry.event_type,
      actor: entry.actor,
      entity_type: entry.entity_type,
      entity_id: entry.entity_id,
      description: entry.description,
      metadata: entry.metadata,
      created_at_iso: entry.created_at.toISOString(),
    });

    if (recalculated !== entry.integrity_hash) {
      return {
        valid: false,
        checked_count: entries.length,
        corrupted_at_id: entry.id,
        reason: 'El hash SHA-256 calculado no coincide con integrity_hash',
      };
    }

    expectedPrevHash = entry.integrity_hash;
  }

  return {
    valid: true,
    checked_count: entries.length,
    latest_hash: expectedPrevHash,
    verified_at: new Date().toISOString(),
  };
}
