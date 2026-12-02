import { createApp } from './app';
import { env } from './config/env';
import { ensureAuditImmutabilityTrigger, prisma } from './config/prisma';

async function bootstrap() {
  try {
    await prisma.$connect();
    console.log('✅ [PostgreSQL] Conectado a base de datos rogue_detector');

    try {
      await ensureAuditImmutabilityTrigger();
      console.log('🔒 [ISO 27001 A.5.9] Trigger de inmutabilidad audit_log activo');
    } catch {
      console.warn(
        '⚠️ [DB] Ejecuta "npm run db:setup" si aún no se han creado las tablas en PostgreSQL.'
      );
    }

    const app = createApp();
    const server = app.listen(env.PORT, () => {
      console.log('==================================================================');
      console.log(' 🛡️  MÓDULO 28: DETECCIÓN DE DISPOSITIVOS NO AUTORIZADOS (A.5.9)');
      console.log(` 🚀 Backend API escuchando en:   http://localhost:${env.PORT}`);
      console.log(` 📡 Endpoint Ingesta n8n (POST): http://localhost:${env.PORT}/api/v1/scans/ingest`);
      console.log('==================================================================');
    });

    const shutdown = async (signal: string) => {
      console.log(`\n[${signal}] Cerrando servidor y conexiones a PostgreSQL...`);
      server.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('❌ Error fatal al iniciar el servidor backend:', error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

bootstrap();
