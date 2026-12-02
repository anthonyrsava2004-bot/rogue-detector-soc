import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { deviceQuerySchema, updateDeviceStatusSchema } from '../schemas/validation';
import { recordAuditLog } from '../services/audit.service';
import { sseHub } from '../services/sse.service';

const uuidParamSchema = z.object({
  id: z.string().uuid('El identificador del dispositivo debe ser un UUID válido'),
});

export async function listDevicesController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filters = deviceQuerySchema.parse(req.query);

    const where: Prisma.DeviceWhereInput = {};

    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.risk_level) {
      where.risk_level = filters.risk_level;
    }
    if (filters.type) {
      where.type = filters.type;
    }
    if (filters.search) {
      where.OR = [
        { mac_address: { contains: filters.search, mode: 'insensitive' } },
        { ip_address: { contains: filters.search, mode: 'insensitive' } },
        { hostname: { contains: filters.search, mode: 'insensitive' } },
        { vendor: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const devices = await prisma.device.findMany({
      where,
      include: {
        _count: {
          select: {
            alerts: {
              where: { is_resolved: false },
            },
          },
        },
      },
      orderBy: [{ last_seen: 'desc' }],
    });

    res.json({
      success: true,
      count: devices.length,
      data: devices,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateDeviceStatusController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = uuidParamSchema.parse(req.params);
    const { status, actor, reason } = updateDeviceStatusSchema.parse(req.body);

    const existing = await prisma.device.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({
        success: false,
        error: `No se encontró ningún dispositivo con id ${id}`,
      });
      return;
    }

    const updatedDevice = await prisma.$transaction(async (tx) => {
      const updated = await tx.device.update({
        where: { id },
        data: { status },
      });

      // Si el administrador autoriza el activo, resolvemos sus alertas activas pendientes
      if (status === 'autorizado') {
        await tx.alert.updateMany({
          where: { device_id: id, is_resolved: false },
          data: {
            is_resolved: true,
            resolved_at: new Date(),
          },
        });
      }

      // Si el administrador bloquea/clasifica como rogue, aseguramos una alerta crítica/alta activa
      if (status === 'rogue' && existing.status !== 'rogue') {
        const severity =
          existing.risk_level === 'Crítico' || existing.risk_level === 'Alto'
            ? existing.risk_level
            : 'Alto';

        await tx.alert.create({
          data: {
            device_id: id,
            severity,
            description: `[BLOQUEO MANUAL SOC] Activo marcado como ROGUE por ${actor}: ${existing.hostname} (${existing.ip_address} · ${existing.mac_address}).${reason ? ` Motivo: ${reason}` : ''}`,
          },
        });
      }

      await recordAuditLog(
        {
          event_type: 'DEVICE_STATUS_CHANGED',
          actor,
          entity_type: 'DEVICE',
          entity_id: id,
          description: `Cambio de estado en activo ${existing.mac_address} (${existing.hostname}): '${existing.status}' -> '${status}' por ${actor}.${reason ? ` Justificación: ${reason}` : ''}`,
          metadata: {
            mac_address: existing.mac_address,
            ip_address: existing.ip_address,
            hostname: existing.hostname,
            previous_status: existing.status,
            new_status: status,
            reason: reason ?? null,
          },
        },
        tx
      );

      return updated;
    });

    sseHub.broadcast({
      type: 'DEVICE_STATUS_UPDATED',
      timestamp: new Date().toISOString(),
      data: updatedDevice,
    });

    res.json({
      success: true,
      message: `Estado del dispositivo actualizado a '${status}'`,
      data: updatedDevice,
    });
  } catch (error) {
    next(error);
  }
}
