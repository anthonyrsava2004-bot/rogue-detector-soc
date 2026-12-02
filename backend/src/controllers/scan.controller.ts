import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { ingestScanSchema } from '../schemas/validation';
import { processScanIngestion } from '../services/diff.service';

export async function ingestScanController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (env.N8N_INGEST_TOKEN) {
      const headerToken =
        req.header('x-ingest-token') ||
        req.header('authorization')?.replace(/^Bearer\s+/i, '');

      if (headerToken !== env.N8N_INGEST_TOKEN) {
        res.status(401).json({
          success: false,
          error: 'Token de ingesta inválido o ausente',
        });
        return;
      }
    }

    let rawBody: unknown = req.body;
    if (typeof rawBody === 'string') {
      try {
        rawBody = JSON.parse(rawBody);
      } catch {
        // Zod reportará el error de estructura si no es JSON válido
      }
    }
    if (Array.isArray(rawBody) && rawBody.length === 1) {
      rawBody = rawBody[0];
    }
    if (
      rawBody &&
      typeof rawBody === 'object' &&
      !('subnet' in rawBody) &&
      'json' in rawBody &&
      typeof (rawBody as Record<string, unknown>).json === 'object'
    ) {
      rawBody = (rawBody as Record<string, unknown>).json;
    }

    const payload = ingestScanSchema.parse(rawBody);
    const summary = await processScanIngestion(payload);

    res.status(201).json({
      success: true,
      message: 'Telemetría de escaneo procesada correctamente por el Diff Engine',
      data: summary,
    });
  } catch (error) {
    next(error);
  }
}

export async function listScansController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const scans = await prisma.scan.findMany({
      orderBy: { scanned_at: 'desc' },
      take: limit,
    });

    res.json({
      success: true,
      count: scans.length,
      data: scans,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDashboardStatsController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [
      totalDevices,
      authorizedCount,
      unknownCount,
      rogueCount,
      activeAlertsCount,
      criticalRogueAlertsCount,
      lastScan,
      totalAuditEvents,
    ] = await Promise.all([
      prisma.device.count(),
      prisma.device.count({ where: { status: 'autorizado' } }),
      prisma.device.count({ where: { status: 'desconocido' } }),
      prisma.device.count({ where: { status: 'rogue' } }),
      prisma.alert.count({ where: { is_resolved: false } }),
      prisma.alert.count({
        where: {
          is_resolved: false,
          severity: { in: ['Alto', 'Crítico'] },
        },
      }),
      prisma.scan.findFirst({ orderBy: { scanned_at: 'desc' } }),
      prisma.auditLog.count(),
    ]);

    const complianceRate =
      totalDevices > 0 ? Math.round((authorizedCount / totalDevices) * 100) : 0;

    res.json({
      success: true,
      data: {
        total_devices: totalDevices,
        authorized_devices: authorizedCount,
        unknown_devices: unknownCount,
        rogue_devices: rogueCount,
        active_alerts: activeAlertsCount,
        critical_rogue_alerts: criticalRogueAlertsCount,
        compliance_rate: complianceRate,
        total_audit_events: totalAuditEvents,
        last_scan: lastScan,
      },
    });
  } catch (error) {
    next(error);
  }
}
