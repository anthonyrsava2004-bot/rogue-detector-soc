import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import {
  recordAuditLog,
  verifyAuditChainIntegrity,
} from '../services/audit.service';
import { sseHub } from '../services/sse.service';

const USAGE_EVENT_TYPES = [
  'SESSION_STARTED',
  'UI_THEME_CHANGED',
  'UI_LANGUAGE_CHANGED',
  'CHATBOT_QUERY',
  'DATA_REFRESHED',
  'AUDIT_VERIFIED',
  'AUDIT_EXPORTED',
  'FILTER_APPLIED',
  'MOCK_SCAN_TRIGGERED',
  'SYSTEM_NAVIGATION',
] as const;

const createUsageAuditSchema = z.object({
  event_type: z.enum(USAGE_EVENT_TYPES),
  actor: z.string().trim().min(1).max(120).optional().default('soc-operator'),
  description: z.string().trim().min(1).max(1000),
  metadata: z.record(z.unknown()).optional().default({}),
});

export async function listAuditLogController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const eventType = req.query.event_type as string | undefined;
    const entityType = req.query.entity_type as string | undefined;
    const category = req.query.category as string | undefined; // 'all' | 'security' | 'usage'
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const limit = Math.min(Number(req.query.limit) || 150, 500);

    const where: Prisma.AuditLogWhereInput = {};
    if (eventType) {
      where.event_type = eventType;
    }
    if (entityType) {
      where.entity_type = entityType;
    } else if (category === 'usage') {
      where.entity_type = 'SYSTEM_USAGE';
    } else if (category === 'security') {
      where.entity_type = { not: 'SYSTEM_USAGE' };
    }

    if (search) {
      where.OR = [
        { description: { contains: search, mode: 'insensitive' } },
        { actor: { contains: search, mode: 'insensitive' } },
        { event_type: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [logs, totalSecurity, totalUsage] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        take: limit,
      }),
      prisma.auditLog.count({ where: { entity_type: { not: 'SYSTEM_USAGE' } } }),
      prisma.auditLog.count({ where: { entity_type: 'SYSTEM_USAGE' } }),
    ]);

    res.json({
      success: true,
      control: 'ISO/IEC 27001:2022 - A.5.9 & A.8.15 System Usage Audit Log',
      count: logs.length,
      summary: {
        security_events: totalSecurity,
        usage_events: totalUsage,
        total_events: totalSecurity + totalUsage,
      },
      data: logs,
    });
  } catch (error) {
    next(error);
  }
}

export async function recordSystemUsageAuditController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = createUsageAuditSchema.parse(req.body);
    const clientIp =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.ip ||
      'localhost';
    const userAgent = req.headers['user-agent'] || 'unknown';

    const created = await recordAuditLog({
      event_type: parsed.event_type,
      actor: parsed.actor,
      entity_type: 'SYSTEM_USAGE',
      entity_id: null,
      description: parsed.description,
      metadata: {
        ...parsed.metadata,
        client_ip: clientIp,
        user_agent: userAgent.slice(0, 180),
      },
    });

    sseHub.broadcast({
      type: 'AUDIT_LOG_CREATED',
      timestamp: new Date().toISOString(),
      data: { id: created.id, event_type: created.event_type, entity_type: created.entity_type },
    });

    res.status(201).json({
      success: true,
      data: created,
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyAuditLogController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const verification = await verifyAuditChainIntegrity();
    res.status(verification.valid ? 200 : 409).json({
      success: verification.valid,
      data: verification,
    });
  } catch (error) {
    next(error);
  }
}
