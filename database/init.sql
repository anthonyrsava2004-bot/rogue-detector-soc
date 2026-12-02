-- =============================================================================
-- Módulo 28: Detección de Dispositivos No Autorizados
-- Severidad: Medio | Control ISO/IEC 27001:2022 - Asset Management: A.5.9
-- Base de Datos: PostgreSQL (rogue_detector)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabla: devices (Inventario vivo de activos en red)
CREATE TABLE IF NOT EXISTS devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mac_address VARCHAR(17) NOT NULL UNIQUE,
    ip_address VARCHAR(45) NOT NULL,
    hostname VARCHAR(255) NOT NULL DEFAULT 'Desconocido',
    vendor VARCHAR(255) NOT NULL DEFAULT 'Desconocido',
    type VARCHAR(30) NOT NULL DEFAULT 'Desconocido'
        CHECK (type IN ('Móvil', 'Workstation', 'IoT', 'Servidor', 'Desconocido')),
    status VARCHAR(20) NOT NULL DEFAULT 'desconocido'
        CHECK (status IN ('autorizado', 'desconocido', 'rogue')),
    risk_level VARCHAR(20) NOT NULL DEFAULT 'Medio'
        CHECK (risk_level IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(status);
CREATE INDEX IF NOT EXISTS idx_devices_risk_level ON devices(risk_level);
CREATE INDEX IF NOT EXISTS idx_devices_type ON devices(type);
CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen DESC);

-- 2. Tabla: scans (Histórico de ejecuciones desde n8n / nmap)
CREATE TABLE IF NOT EXISTS scans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subnet VARCHAR(64) NOT NULL,
    detected_count INTEGER NOT NULL DEFAULT 0,
    new_devices_count INTEGER NOT NULL DEFAULT 0,
    scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scans_scanned_at ON scans(scanned_at DESC);

-- 3. Tabla: alerts (Incidentes y detección de activos no autorizados)
CREATE TABLE IF NOT EXISTS alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    severity VARCHAR(20) NOT NULL
        CHECK (severity IN ('Bajo', 'Medio', 'Alto', 'Crítico')),
    description TEXT NOT NULL,
    is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_active ON alerts(is_resolved, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_device_id ON alerts(device_id);

-- 4. Tabla: audit_log (Bitácora inmutable para cumplimiento ISO 27001 A.5.9)
CREATE TABLE IF NOT EXISTS audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type VARCHAR(64) NOT NULL,
    actor VARCHAR(120) NOT NULL DEFAULT 'system',
    entity_type VARCHAR(40) NOT NULL,
    entity_id VARCHAR(64),
    description TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    previous_hash VARCHAR(64) NOT NULL,
    integrity_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_event_type ON audit_log(event_type);

-- Trigger de Inmutabilidad Estricta en PostgreSQL (Bloquea UPDATE y DELETE en audit_log)
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'VIOLACIÓN DE SEGURIDAD ISO 27001 A.5.9: La tabla audit_log es estrictamente inmutable. Operaciones % prohibidas.', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_log_immutable ON audit_log;
CREATE TRIGGER trg_audit_log_immutable
BEFORE UPDATE OR DELETE ON audit_log
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
