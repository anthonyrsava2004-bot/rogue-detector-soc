import { prisma } from '../config/prisma';
import { DeviceStatus, IngestScanPayload, ScannedDeviceInput } from '../schemas/validation';
import { recordAuditLog } from './audit.service';
import { sseHub } from './sse.service';

export interface DiffEngineResult {
  scan_id: string;
  subnet: string;
  scanned_count: number;
  processed_devices: number;
  new_devices_count: number;
  unauthorized_active_count: number;
  alerts_created_count: number;
  scanned_at: string;
}

function determineInitialStatus(riskLevel: ScannedDeviceInput['risk_level']): DeviceStatus {
  if (riskLevel === 'Alto' || riskLevel === 'Crítico') {
    return 'rogue';
  }
  return 'desconocido';
}

export async function processScanIngestion(payload: IngestScanPayload): Promise<DiffEngineResult> {
  // Deduplicar por MAC en caso de que nmap reporte interfaces repetidas en el mismo lote
  const uniqueDevicesMap = new Map<string, ScannedDeviceInput>();
  for (const item of payload.data.devices) {
    uniqueDevicesMap.set(item.mac, item);
  }
  const incomingDevices = Array.from(uniqueDevicesMap.values());

  const detectedCount = payload.data.scanned_count ?? incomingDevices.length;
  const scanTimestamp =
    incomingDevices.length > 0 ? incomingDevices[0].scanned_at : new Date();

  const result = await prisma.$transaction(async (tx) => {
    const macList = incomingDevices.map((d) => d.mac);
    const existingDevices =
      macList.length > 0
        ? await tx.device.findMany({
            where: { mac_address: { in: macList } },
            include: {
              alerts: {
                where: { is_resolved: false },
                select: { id: true },
              },
            },
          })
        : [];

    const existingByMac = new Map(existingDevices.map((d) => [d.mac_address, d]));

    let newDevicesCount = 0;
    let unauthorizedActiveCount = 0;
    let alertsCreatedCount = 0;

    for (const incoming of incomingDevices) {
      const existing = existingByMac.get(incoming.mac);

      if (!existing) {
        // 1. Dispositivo NUEVO detectado por el Diff Engine
        newDevicesCount++;
        unauthorizedActiveCount++;

        const initialStatus = determineInitialStatus(incoming.risk_level);

        const createdDevice = await tx.device.create({
          data: {
            mac_address: incoming.mac,
            ip_address: incoming.ip,
            hostname: incoming.hostname,
            vendor: incoming.vendor,
            type: incoming.type,
            status: initialStatus,
            risk_level: incoming.risk_level,
            first_seen: incoming.scanned_at,
            last_seen: incoming.scanned_at,
          },
        });

        const alertDescription =
          initialStatus === 'rogue'
            ? `[ROGUE DETECTADO] Dispositivo no autorizado de riesgo ${incoming.risk_level} detectado en ${payload.subnet}: ${incoming.hostname} (${incoming.ip} · ${incoming.mac} · ${incoming.vendor}).`
            : `[ACTIVO NO INVENTARIADO] Nuevo dispositivo pendiente de clasificación A.5.9 en ${payload.subnet}: ${incoming.hostname} (${incoming.ip} · ${incoming.mac} · ${incoming.vendor}).`;

        const createdAlert = await tx.alert.create({
          data: {
            device_id: createdDevice.id,
            severity: incoming.risk_level,
            description: alertDescription,
          },
        });
        alertsCreatedCount++;

        await recordAuditLog(
          {
            event_type: initialStatus === 'rogue' ? 'ROGUE_DETECTED' : 'DEVICE_DISCOVERED',
            actor: 'n8n-orchestrator',
            entity_type: 'DEVICE',
            entity_id: createdDevice.id,
            description: alertDescription,
            metadata: {
              subnet: payload.subnet,
              mac_address: createdDevice.mac_address,
              ip_address: createdDevice.ip_address,
              hostname: createdDevice.hostname,
              vendor: createdDevice.vendor,
              type: createdDevice.type,
              assigned_status: initialStatus,
              risk_level: createdDevice.risk_level,
              alert_id: createdAlert.id,
            },
          },
          tx
        );
      } else {
        // 2. Dispositivo EXISTENTE en inventario: comparar cambios de telemetría
        const ipChanged = existing.ip_address !== incoming.ip;

        // Si estaba como 'desconocido' y la IA eleva el riesgo a Alto/Crítico, escala a 'rogue'
        let nextStatus = existing.status as DeviceStatus;
        if (
          existing.status === 'desconocido' &&
          (incoming.risk_level === 'Alto' || incoming.risk_level === 'Crítico')
        ) {
          nextStatus = 'rogue';
        }

        if (nextStatus !== 'autorizado') {
          unauthorizedActiveCount++;
        }

        const updatedDevice = await tx.device.update({
          where: { id: existing.id },
          data: {
            ip_address: incoming.ip,
            hostname:
              incoming.hostname !== 'Dispositivo-Desconocido'
                ? incoming.hostname
                : existing.hostname,
            vendor: incoming.vendor !== 'Desconocido' ? incoming.vendor : existing.vendor,
            type: incoming.type !== 'Desconocido' ? incoming.type : existing.type,
            risk_level: incoming.risk_level,
            status: nextStatus,
            last_seen:
              incoming.scanned_at > existing.last_seen ? incoming.scanned_at : new Date(),
          },
        });

        if (ipChanged) {
          await recordAuditLog(
            {
              event_type: 'DEVICE_IP_CHANGED',
              actor: 'n8n-orchestrator',
              entity_type: 'DEVICE',
              entity_id: existing.id,
              description: `Cambio de dirección IP detectado para MAC ${existing.mac_address}: ${existing.ip_address} -> ${incoming.ip}`,
              metadata: {
                mac_address: existing.mac_address,
                previous_ip: existing.ip_address,
                new_ip: incoming.ip,
                status: nextStatus,
                subnet: payload.subnet,
              },
            },
            tx
          );
        }

        // Si el activo sigue siendo no autorizado y no tiene alerta activa, o escaló a rogue
        const escalatedToRogue = existing.status !== 'rogue' && nextStatus === 'rogue';
        if (
          (nextStatus !== 'autorizado' && existing.alerts.length === 0) ||
          escalatedToRogue
        ) {
          const alertMsg = escalatedToRogue
            ? `[ESCALACIÓN A ROGUE] El dispositivo ${updatedDevice.hostname} (${updatedDevice.ip_address} · ${updatedDevice.mac_address}) escaló a riesgo ${updatedDevice.risk_level} en ${payload.subnet}.`
            : `[PERSISTENCIA NO AUTORIZADA] Activo ${nextStatus.toUpperCase()} continúa activo en ${payload.subnet}: ${updatedDevice.hostname} (${updatedDevice.ip_address} · ${updatedDevice.mac_address}).`;

          await tx.alert.create({
            data: {
              device_id: existing.id,
              severity: updatedDevice.risk_level,
              description: alertMsg,
            },
          });
          alertsCreatedCount++;
        }
      }
    }

    // 3. Registrar ejecución histórica del escaneo
    const scanRecord = await tx.scan.create({
      data: {
        subnet: payload.subnet,
        detected_count: detectedCount,
        new_devices_count: newDevicesCount,
        scanned_at: scanTimestamp,
      },
    });

    // 4. Registrar evento maestro en bitácora inmutable A.5.9
    await recordAuditLog(
      {
        event_type: 'SCAN_INGESTED',
        actor: 'n8n-orchestrator',
        entity_type: 'SCAN',
        entity_id: scanRecord.id,
        description: `Escaneo ingerido para subred ${payload.subnet}: ${detectedCount} detectados, ${newDevicesCount} nuevos, ${unauthorizedActiveCount} no autorizados activos.`,
        metadata: {
          subnet: payload.subnet,
          detected_count: detectedCount,
          processed_devices: incomingDevices.length,
          new_devices_count: newDevicesCount,
          unauthorized_active_count: unauthorizedActiveCount,
          alerts_created_count: alertsCreatedCount,
        },
      },
      tx
    );

    return {
      scan_id: scanRecord.id,
      subnet: scanRecord.subnet,
      scanned_count: scanRecord.detected_count,
      processed_devices: incomingDevices.length,
      new_devices_count: scanRecord.new_devices_count,
      unauthorized_active_count: unauthorizedActiveCount,
      alerts_created_count: alertsCreatedCount,
      scanned_at: scanRecord.scanned_at.toISOString(),
    };
  });

  // Notificar en tiempo real a los clientes conectados al Dashboard
  sseHub.broadcast({
    type: 'SCAN_INGESTED',
    timestamp: new Date().toISOString(),
    data: result,
  });

  return result;
}
