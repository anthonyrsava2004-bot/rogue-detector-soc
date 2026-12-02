import { prisma } from '../config/prisma';
import { ingestScanSchema } from '../schemas/validation';
import { recordAuditLog } from './audit.service';
import { processScanIngestion } from './diff.service';

const AUTHORIZED_BASELINE_MACS = [
  '00:1A:2B:3C:4D:01', // SRV-AD-CORP01
  '00:1A:2B:3C:4D:02', // SRV-DB-PROD01
  '3C:52:82:99:10:AA', // GISELE GH
  '84:2B:2B:41:90:12', // WKST-FINANZAS-04
];

/**
 * Si la tabla de dispositivos está vacía (por ejemplo, primer despliegue en Render),
 * carga un conjunto realista de datos sintéticos (10 activos en 2 subredes,
 * autorizados, en revisión y rogue/críticos) respetando el Diff Engine y la cadena SHA-256.
 */
export async function seedSyntheticDataIfEmpty(): Promise<boolean> {
  const existingCount = await prisma.device.count();
  if (existingCount > 0) {
    return false;
  }

  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const nowIso = now.toISOString();

  const scanCorp = ingestScanSchema.parse({
    subnet: '192.168.100.0/24',
    data: {
      scanned_count: 6,
      devices: [
        {
          ip: '192.168.100.10',
          mac: '00:1A:2B:3C:4D:01',
          vendor: 'Dell Inc.',
          hostname: 'SRV-AD-CORP01',
          type: 'Servidor',
          risk_level: 'Bajo',
          scanned_at: oneHourAgo,
        },
        {
          ip: '192.168.100.15',
          mac: '00:1A:2B:3C:4D:02',
          vendor: 'HPE Enterprise',
          hostname: 'SRV-DB-PROD01',
          type: 'Servidor',
          risk_level: 'Bajo',
          scanned_at: oneHourAgo,
        },
        {
          ip: '192.168.100.24',
          mac: '3C:52:82:99:10:AA',
          vendor: 'HP Inc.',
          hostname: 'GISELE GH',
          type: 'Workstation',
          risk_level: 'Bajo',
          scanned_at: oneHourAgo,
        },
        {
          ip: '192.168.100.50',
          mac: 'AA:BB:CC:DD:EE:FF',
          vendor: 'Samsung Electronics',
          hostname: 'Galaxy-S26-Guest',
          type: 'Móvil',
          risk_level: 'Alto',
          scanned_at: oneHourAgo,
        },
        {
          ip: '192.168.100.112',
          mac: 'F4:0F:24:81:6B:33',
          vendor: 'Motorola Mobility',
          hostname: 'Motorola-G9',
          type: 'Móvil',
          risk_level: 'Medio',
          scanned_at: oneHourAgo,
        },
        {
          ip: '192.168.100.205',
          mac: 'DE:AD:BE:EF:12:99',
          vendor: 'Raspberry Pi Trading',
          hostname: 'RPI-DROPBOX-ROGUE',
          type: 'IoT',
          risk_level: 'Crítico',
          scanned_at: oneHourAgo,
        },
      ],
    },
  });

  const scanBranch = ingestScanSchema.parse({
    subnet: '10.10.20.0/24',
    data: {
      scanned_count: 4,
      devices: [
        {
          ip: '10.10.20.14',
          mac: '84:2B:2B:41:90:12',
          vendor: 'Lenovo',
          hostname: 'WKST-FINANZAS-04',
          type: 'Workstation',
          risk_level: 'Bajo',
          scanned_at: nowIso,
        },
        {
          ip: '10.10.20.42',
          mac: 'B8:27:EB:55:19:08',
          vendor: 'Hikvision Digital',
          hostname: 'CAM-PASILLO-N2',
          type: 'IoT',
          risk_level: 'Medio',
          scanned_at: nowIso,
        },
        {
          ip: '10.10.20.88',
          mac: '7C:D1:C3:40:21:FE',
          vendor: 'Apple Inc.',
          hostname: 'iPad-Visitante-09',
          type: 'Móvil',
          risk_level: 'Bajo',
          scanned_at: nowIso,
        },
        {
          ip: '10.10.20.231',
          mac: '1C:BF:CE:99:77:66',
          vendor: 'TP-Link Technologies',
          hostname: 'ROGUE-AP-NO-AUTORIZADO',
          type: 'IoT',
          risk_level: 'Crítico',
          scanned_at: nowIso,
        },
      ],
    },
  });

  await processScanIngestion(scanCorp);
  await processScanIngestion(scanBranch);

  const corpDevices = await prisma.device.findMany({
    where: { mac_address: { in: AUTHORIZED_BASELINE_MACS } },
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
            description: `Activo corporativo ${dev.mac_address} (${dev.hostname}) autorizado según línea base sintética CMDB.`,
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

  return true;
}
