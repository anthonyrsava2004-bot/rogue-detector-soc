import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { RISK_LEVELS } from '../schemas/validation';
import { recordAuditLog } from '../services/audit.service';
import { sseHub } from '../services/sse.service';

export async function listAlertsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const includeResolved = req.query.include_resolved === 'true';
    const severity = req.query.severity as string | undefined;
    const limit = Math.min(Number(req.query.limit) || 100, 300);

    const where: Prisma.AlertWhereInput = {};
    if (!includeResolved) {
      where.is_resolved = false;
    }
    if (severity && (RISK_LEVELS as readonly string[]).includes(severity)) {
      where.severity = severity;
    }

    const alerts = await prisma.alert.findMany({
      where,
      include: {
        device: {
          select: {
            id: true,
            mac_address: true,
            ip_address: true,
            hostname: true,
            vendor: true,
            type: true,
            status: true,
            risk_level: true,
          },
        },
      },
      orderBy: { created_at: 'desc' },
      take: limit,
    });

    res.json({
      success: true,
      count: alerts.length,
      data: alerts,
    });
  } catch (error) {
    next(error);
  }
}

const resolveAlertParams = z.object({
  id: z.string().uuid('ID de alerta inválido'),
});

export async function resolveAlertController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = resolveAlertParams.parse(req.params);
    const actor = typeof req.body?.actor === 'string' ? req.body.actor : 'soc-admin';

    const existing = await prisma.alert.findUnique({
      where: { id },
      include: { device: true },
    });

    if (!existing) {
      res.status(404).json({
        success: false,
        error: 'Alerta no encontrada',
      });
      return;
    }

    const resolved = await prisma.$transaction(async (tx) => {
      const updated = await tx.alert.update({
        where: { id },
        data: {
          is_resolved: true,
          resolved_at: new Date(),
        },
      });

      await recordAuditLog(
        {
          event_type: 'ALERT_RESOLVED',
          actor,
          entity_type: 'ALERT',
          entity_id: id,
          description: `Alerta reconocida/resuelta por ${actor} para dispositivo ${existing.device.mac_address} (${existing.device.ip_address})`,
          metadata: {
            device_id: existing.device_id,
            mac_address: existing.device.mac_address,
            severity: existing.severity,
          },
        },
        tx
      );

      return updated;
    });

    sseHub.broadcast({
      type: 'ALERT_RESOLVED',
      timestamp: new Date().toISOString(),
      data: resolved,
    });

    res.json({
      success: true,
      message: 'Alerta marcada como resuelta',
      data: resolved,
    });
  } catch (error) {
    next(error);
  }
}
