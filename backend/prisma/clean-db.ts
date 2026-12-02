import dotenv from 'dotenv';
import path from 'path';
import { PrismaClient } from '@prisma/client';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

async function cleanDatabase() {
  console.log('[DB-Clean] Limpiando tablas devices, scans, alerts, audit_log en rogue_detector...');

  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE devices, scans, alerts, audit_log CASCADE;'
  );

  const [devices, scans, alerts, auditLogs] = await Promise.all([
    prisma.device.count(),
    prisma.scan.count(),
    prisma.alert.count(),
    prisma.auditLog.count(),
  ]);

  console.log('[DB-Clean] Limpieza completada exitosamente. Conteo actual:', {
    devices,
    scans,
    alerts,
    audit_log: auditLogs,
  });
}

cleanDatabase()
  .catch((error) => {
    console.error('[DB-Clean] Error al truncar las tablas:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
