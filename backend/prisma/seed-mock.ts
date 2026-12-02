import dotenv from 'dotenv';
import path from 'path';
import { prisma } from '../src/config/prisma';
import { ingestScanSchema } from '../src/schemas/validation';
import { recordAuditLog } from '../src/services/audit.service';
import { processScanIngestion } from '../src/services/diff.service';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const API_URL = `http://localhost:${process.env.PORT || 3000}/api/v1`;

export function buildFixedMockPayload() {
  const now = new Date().toISOString();
  return {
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
}

const AUTHORIZED_CORP_MACS = ['00:1A:2B:3C:4D:01', '3C:52:82:99:10:AA'];

async function seedViaHttpOrDirect() {
  const payload = buildFixedMockPayload();
  console.log('[DB-Seed] Cargando telemetría sintética fija para subred 192.168.100.0/24...');

  // Intentar primero vía API activa (:3000) para disparar validación Zod + eventos SSE en tiempo real
  try {
    const ingestRes = await fetch(`${API_URL}/scans/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (ingestRes.ok) {
      const ingestJson = await ingestRes.json();
      console.log('[DB-Seed] Ingesta HTTP 201 exitosa en /api/v1/scans/ingest:', ingestJson.data);

      const corpDevices = await prisma.device.findMany({
        where: { mac_address: { in: AUTHORIZED_CORP_MACS } },
      });

      for (const dev of corpDevices) {
        if (dev.status !== 'autorizado') {
          await fetch(`${API_URL}/devices/${dev.id}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: 'autorizado',
              actor: 'cmdb-seed',
              reason: 'Activo corporativo registrado en línea base CMDB (192.168.100.0/24)',
            }),
          });
        }
      }

      console.log('[DB-Seed] Activos corporativos base marcados como autorizados. Listo.');
      return;
    }
  } catch {
    console.log('[DB-Seed] Servidor HTTP no detectado en :3000; insertando directamente en PostgreSQL...');
  }

  // Fallback directo sobre PostgreSQL usando el mismo esquema Zod y Diff Engine
  const validated = ingestScanSchema.parse(payload);
  const summary = await processScanIngestion(validated);
  console.log('[DB-Seed] Diff Engine ejecutado directamente:', summary);

  const corpDevices = await prisma.device.findMany({
    where: { mac_address: { in: AUTHORIZED_CORP_MACS } },
  });

  for (const dev of corpDevices) {
    if (dev.status !== 'autorizado') {
      await prisma.$transaction(async (tx) => {
        await tx.device.update({
          where: { id: dev.id },
          data: { status: 'autorizado' },
        });
        await tx.alert.updateMany({
          where: { device_id: dev.id, is_resolved: false },
          data: { is_resolved: true, resolved_at: new Date() },
        });
        await recordAuditLog(
          {
            event_type: 'DEVICE_STATUS_CHANGED',
            actor: 'cmdb-seed',
            entity_type: 'DEVICE',
            entity_id: dev.id,
            description: `Activo corporativo ${dev.mac_address} (${dev.hostname}) autorizado según línea base CMDB.`,
            metadata: {
              mac_address: dev.mac_address,
              ip_address: dev.ip_address,
              previous_status: dev.status,
              new_status: 'autorizado',
            },
          },
          tx
        );
      });
    }
  }

  console.log('[DB-Seed] Seeding sintético completado exitosamente.');
}

seedViaHttpOrDirect()
  .catch((err) => {
    console.error('[DB-Seed] Error ejecutando seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
