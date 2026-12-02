import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('[DB-Security] Aplicando trigger de inmutabilidad en audit_log (ISO 27001 A.5.9)...');

  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
        RAISE EXCEPTION 'VIOLACIÓN DE SEGURIDAD ISO 27001 A.5.9: La tabla audit_log es estrictamente inmutable. Operación % bloqueada.', TG_OP;
    END;
    $$ LANGUAGE plpgsql;
  `);

  await prisma.$executeRawUnsafe(`
    DROP TRIGGER IF EXISTS trg_audit_log_immutable ON audit_log;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER trg_audit_log_immutable
    BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
  `);

  console.log('[DB-Security] Trigger trg_audit_log_immutable instalado correctamente.');
}

main()
  .catch((error) => {
    console.error('[DB-Security] Error configurando triggers:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
