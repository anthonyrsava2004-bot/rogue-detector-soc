import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { recordAuditLog, verifyAuditChainIntegrity } from '../services/audit.service';
import { sseHub } from '../services/sse.service';

const chatRequestSchema = z.object({
  message: z.string().trim().min(1, 'El mensaje no puede estar vacío').max(1000),
  language: z.enum(['es', 'en']).optional().default('es'),
  input_mode: z.enum(['text', 'voice']).optional().default('text'),
  actor: z.string().trim().min(1).max(120).optional().default('soc-operator'),
});

export type ChatUiAction =
  | 'SWITCH_THEME_LIGHT'
  | 'SWITCH_THEME_DARK'
  | 'SWITCH_LANG_ES'
  | 'SWITCH_LANG_EN'
  | 'REFRESH_DATA'
  | 'VERIFY_AUDIT'
  | 'SIMULATE_SCAN'
  | null;

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export async function handleChatMessageController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { message, language, input_mode, actor } = chatRequestSchema.parse(req.body);
    const norm = normalizeText(message);
    const isEn = language === 'en';

    let reply = '';
    let action: ChatUiAction = null;
    let suggestions: string[] = [];

    // 1. Comandos de interfaz por voz o escritura (tema, idioma, recargar, escanear)
    if (
      /(modo claro|tema claro|fondo claro|light mode|light theme|cambiar a claro|switch to light)/.test(
        norm
      )
    ) {
      action = 'SWITCH_THEME_LIGHT';
      reply = isEn
        ? 'Done! Switching the console to light theme now.'
        : '¡Listo! Cambiando la consola a fondo claro ahora mismo.';
    } else if (
      /(modo oscuro|tema oscuro|fondo oscuro|dark mode|dark theme|cambiar a oscuro|switch to dark)/.test(
        norm
      )
    ) {
      action = 'SWITCH_THEME_DARK';
      reply = isEn
        ? 'Done! Switching the console to dark theme now.'
        : '¡Listo! Cambiando la consola a fondo oscuro ahora mismo.';
    } else if (
      /(cambiar a ingles|pon en ingles|idioma ingles|switch to english|change to english|speak english)/.test(
        norm
      )
    ) {
      action = 'SWITCH_LANG_EN';
      reply = 'Done! Switching the interface language to English.';
    } else if (
      /(cambiar a espanol|pon en espanol|idioma espanol|switch to spanish|change to spanish|habla espanol)/.test(
        norm
      )
    ) {
      action = 'SWITCH_LANG_ES';
      reply = '¡Listo! Cambiando el idioma de la interfaz a español.';
    } else if (
      /(simular escaneo|inyectar mock|ejecutar mock|simulate scan|run mock|inject mock)/.test(norm)
    ) {
      action = 'SIMULATE_SCAN';
      reply = isEn
        ? 'Triggering the simulated n8n scan for subnet 192.168.100.0/24 now.'
        : 'Ejecutando la simulación de escaneo n8n para la subred 192.168.100.0/24.';
    } else if (/(sincronizar|actualizar datos|refrescar|refresh data|sync data)/.test(norm)) {
      action = 'REFRESH_DATA';
      reply = isEn
        ? 'Refreshing inventory, alerts, and audit log from PostgreSQL now.'
        : 'Sincronizando inventario, alertas y bitácora desde PostgreSQL ahora mismo.';
    }

    // 2. Consultas en tiempo real sobre el estado del SOC / PostgreSQL
    if (!reply) {
      const [
        totalDevices,
        authorizedCount,
        unknownCount,
        rogueDevices,
        activeAlerts,
        lastScan,
        totalAudit,
        usageAuditCount,
      ] = await Promise.all([
        prisma.device.count(),
        prisma.device.count({ where: { status: 'autorizado' } }),
        prisma.device.count({ where: { status: 'desconocido' } }),
        prisma.device.findMany({
          where: { status: 'rogue' },
          orderBy: { last_seen: 'desc' },
          take: 10,
        }),
        prisma.alert.findMany({
          where: { is_resolved: false },
          include: { device: true },
          orderBy: { created_at: 'desc' },
          take: 8,
        }),
        prisma.scan.findFirst({ orderBy: { scanned_at: 'desc' } }),
        prisma.auditLog.count(),
        prisma.auditLog.count({ where: { entity_type: 'SYSTEM_USAGE' } }),
      ]);

      const complianceRate =
        totalDevices > 0 ? Math.round((authorizedCount / totalDevices) * 100) : 100;

      // Buscar IP o MAC específica mencionada en el mensaje
      const ipMatch = message.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/);
      const macMatch = message.match(/\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/);

      if (ipMatch || macMatch) {
        const queryTerm = ipMatch ? ipMatch[0] : macMatch![0].toUpperCase().replace(/-/g, ':');
        const found = await prisma.device.findFirst({
          where: ipMatch
            ? { ip_address: queryTerm }
            : { mac_address: { equals: queryTerm, mode: 'insensitive' } },
          include: { _count: { select: { alerts: { where: { is_resolved: false } } } } },
        });

        if (found) {
          reply = isEn
            ? `Device found: ${found.hostname} (${found.ip_address} | MAC ${found.mac_address}). Type: ${found.type}, Vendor: ${found.vendor}, Risk: ${found.risk_level}, Status: ${found.status.toUpperCase()}, Active alerts: ${found._count.alerts}.`
            : `Dispositivo encontrado: ${found.hostname} (${found.ip_address} | MAC ${found.mac_address}). Tipo: ${found.type}, Fabricante: ${found.vendor}, Riesgo: ${found.risk_level}, Estado: ${found.status.toUpperCase()}, Alertas activas: ${found._count.alerts}.`;
        } else {
          reply = isEn
            ? `No device matching ${queryTerm} was found in the live inventory.`
            : `No se encontró ningún dispositivo con ${queryTerm} en el inventario vivo.`;
        }
      } else if (/(verific|integridad|sha|hash|integrity|verify|cadena|chain)/.test(norm)) {
        const verification = await verifyAuditChainIntegrity();
        action = 'VERIFY_AUDIT';
        if (verification.valid) {
          reply = isEn
            ? `Cryptographic SHA-256 chain is VALID across ${verification.checked_count} audit blocks (HEAD: ${verification.latest_hash?.slice(0, 12)}…). No tampering detected.`
            : `La cadena criptográfica SHA-256 es VÁLIDA en los ${verification.checked_count} bloques auditados (HEAD: ${verification.latest_hash?.slice(0, 12)}…). No se detectaron alteraciones.`;
        } else {
          reply = isEn
            ? `INTEGRITY ALERT: Tampering detected in audit log (${verification.reason}).`
            : `ALERTA DE INTEGRIDAD: Se detectó una alteración en la bitácora (${verification.reason}).`;
        }
      } else if (/(rogue|hostil|no autorizado|unauthorized|peligro|amenaza|threat|bloque)/.test(norm)) {
        if (rogueDevices.length === 0) {
          reply = isEn
            ? 'Good news: there are currently 0 rogue devices detected in the network.'
            : 'Buenas noticias: actualmente hay 0 dispositivos rogue detectados en la red.';
        } else {
          const list = rogueDevices
            .slice(0, 5)
            .map((d) => `${d.hostname} (${d.ip_address} · ${d.risk_level})`)
            .join(', ');
          reply = isEn
            ? `There are ${rogueDevices.length} rogue device(s): ${list}. I recommend reviewing active alerts or blocking them immediately.`
            : `Hay ${rogueDevices.length} dispositivo(s) rogue detectados: ${list}. Te recomiendo revisar sus alertas activas o mantenerlos bloqueados.`;
        }
      } else if (/(alerta|alert|incidente|incident|critico|critical)/.test(norm)) {
        if (activeAlerts.length === 0) {
          reply = isEn
            ? 'There are currently 0 unresolved alerts. All detected assets are under control.'
            : 'Actualmente no hay alertas activas pendientes. Todos los activos están bajo control.';
        } else {
          const topAlerts = activeAlerts
            .slice(0, 3)
            .map((a) => `[${a.severity}] ${a.device.hostname} (${a.device.ip_address})`)
            .join('; ');
          reply = isEn
            ? `There are ${activeAlerts.length} active alert(s). Most recent: ${topAlerts}.`
            : `Hay ${activeAlerts.length} alerta(s) activa(s). Las más recientes: ${topAlerts}.`;
        }
      } else if (/(desconocido|revision|pendiente|unknown|review|pending)/.test(norm)) {
        const unknowns = await prisma.device.findMany({
          where: { status: 'desconocido' },
          orderBy: { last_seen: 'desc' },
          take: 5,
        });
        if (unknowns.length === 0) {
          reply = isEn
            ? 'There are 0 devices pending review (unknown status).'
            : 'No hay dispositivos en revisión (estado desconocido).';
        } else {
          const list = unknowns.map((d) => `${d.hostname} (${d.ip_address})`).join(', ');
          reply = isEn
            ? `There are ${unknownCount} device(s) pending review: ${list}.`
            : `Hay ${unknownCount} dispositivo(s) en revisión: ${list}.`;
        }
      } else if (/(autorizado|authorized|seguro|safe|cumplimiento|compliance)/.test(norm)) {
        reply = isEn
          ? `Authorized inventory: ${authorizedCount} of ${totalDevices} devices (${complianceRate}% ISO 27001 A.5.9 compliance).`
          : `Inventario autorizado: ${authorizedCount} de ${totalDevices} dispositivos (${complianceRate}% de cumplimiento ISO 27001 A.5.9).`;
      } else if (/(escaneo|scan|nmap|n8n|subred|subnet)/.test(norm)) {
        if (lastScan) {
          const dateStr = lastScan.scanned_at.toLocaleString(isEn ? 'en-US' : 'es-ES');
          reply = isEn
            ? `Last n8n scan covered subnet ${lastScan.subnet} on ${dateStr}: ${lastScan.detected_count} hosts detected (+${lastScan.new_devices_count} new).`
            : `El último escaneo n8n cubrió la subred ${lastScan.subnet} el ${dateStr}: ${lastScan.detected_count} hosts detectados (+${lastScan.new_devices_count} nuevos).`;
        } else {
          reply = isEn
            ? 'No n8n scans have been ingested yet. You can run a simulated scan from the top bar or say "simulate scan".'
            : 'Aún no se han ingerido escaneos n8n. Puedes ejecutar uno simulado desde el botón superior o decirme "simular escaneo".';
        }
      } else if (/(bitacora|auditoria|audit|uso|usage|historial|history|log)/.test(norm)) {
        const recentUsage = await prisma.auditLog.findMany({
          where: { entity_type: 'SYSTEM_USAGE' },
          orderBy: { created_at: 'desc' },
          take: 3,
        });
        const recentList = recentUsage.map((u) => u.event_type).join(', ');
        reply = isEn
          ? `The immutable audit log has ${totalAudit} total events (${totalAudit - usageAuditCount} A.5.9 security events and ${usageAuditCount} system usage events). Recent usage actions: ${recentList || 'none yet'}.`
          : `La bitácora inmutable registra ${totalAudit} eventos totales (${totalAudit - usageAuditCount} de seguridad A.5.9 y ${usageAuditCount} de uso del sistema). Últimas acciones de uso: ${recentList || 'ninguna todavía'}.`;
      } else if (/(iso|27001|a\.5\.9|control|norma)/.test(norm)) {
        reply = isEn
          ? 'ISO/IEC 27001:2022 Control A.5.9 requires maintaining an accurate inventory of information and associated assets. This console tracks live MAC/IP telemetry, flags unauthorized/rogue devices, and seals every security and system usage action in a SHA-256 chained PostgreSQL audit log.'
          : 'El Control A.5.9 de ISO/IEC 27001:2022 exige mantener un inventario actualizado de activos de información y asociados. Esta consola monitoriza MAC/IP en tiempo real, detecta dispositivos no autorizados/rogue y sella cada acción de seguridad y uso del sistema en una bitácora PostgreSQL encadenada con SHA-256.';
      } else if (
        /(resumen|estado|status|summary|kpi|cuantos|how many|dispositivos|devices|hola|hello|hi|buenos|buenas|ayuda|help|que puedes|what can you)/.test(
          norm
        )
      ) {
        reply = isEn
          ? `SOC Summary — Total devices: ${totalDevices} (${authorizedCount} authorized, ${unknownCount} pending review, ${rogueDevices.length} rogue). Active alerts: ${activeAlerts.length}. A.5.9 Compliance: ${complianceRate}%. Audit events: ${totalAudit}. You can ask about rogue devices, active alerts, specific IPs/MACs, audit verification, or voice commands like "switch to light mode" or "switch to Spanish".`
          : `Resumen SOC — Dispositivos totales: ${totalDevices} (${authorizedCount} autorizados, ${unknownCount} en revisión, ${rogueDevices.length} rogue). Alertas activas: ${activeAlerts.length}. Cumplimiento A.5.9: ${complianceRate}%. Eventos en bitácora: ${totalAudit}. Puedes preguntarme por dispositivos rogue, alertas activas, una IP/MAC específica, verificar la cadena SHA-256 o usar comandos como "modo claro" o "cambiar a inglés".`;
      } else {
        // Fallback: intentar buscar coincidencia en hostname/vendor/type
        const matchedDevices = await prisma.device.findMany({
          where: {
            OR: [
              { hostname: { contains: message, mode: 'insensitive' } },
              { vendor: { contains: message, mode: 'insensitive' } },
              { type: { contains: message, mode: 'insensitive' } },
            ],
          },
          take: 5,
        });

        if (matchedDevices.length > 0) {
          const list = matchedDevices
            .map((d) => `${d.hostname} (${d.ip_address} · ${d.status} · ${d.risk_level})`)
            .join(', ');
          reply = isEn
            ? `I found ${matchedDevices.length} matching device(s): ${list}.`
            : `Encontré ${matchedDevices.length} dispositivo(s) relacionados: ${list}.`;
        } else {
          reply = isEn
            ? `I'm your SOC Assistant. Currently tracking ${totalDevices} devices (${rogueDevices.length} rogue, ${activeAlerts.length} active alerts). Try asking: "System summary", "List rogue devices", "Active alerts", "Verify SHA-256 chain", or "Switch to light mode".`
            : `Soy tu Asistente SOC. Actualmente monitorizo ${totalDevices} dispositivos (${rogueDevices.length} rogue, ${activeAlerts.length} alertas activas). Prueba preguntando: "Resumen del sistema", "Dispositivos rogue", "Alertas activas", "Verificar cadena SHA-256" o "Cambiar a modo claro".`;
        }
      }
    }

    suggestions = isEn
      ? ['System summary', 'Rogue devices', 'Active alerts', 'Verify SHA-256 chain']
      : ['Resumen del sistema', 'Dispositivos rogue', 'Alertas activas', 'Verificar cadena SHA-256'];

    // Registrar la interacción del chatbot en la bitácora de uso del sistema
    const clientIp =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.ip ||
      'localhost';

    const auditEntry = await recordAuditLog({
      event_type: 'CHATBOT_QUERY',
      actor,
      entity_type: 'SYSTEM_USAGE',
      entity_id: null,
      description:
        input_mode === 'voice'
          ? `Consulta por voz al Asistente SOC (${language.toUpperCase()}): "${message.slice(0, 140)}"`
          : `Consulta escrita al Asistente SOC (${language.toUpperCase()}): "${message.slice(0, 140)}"`,
      metadata: {
        input_mode,
        language,
        action: action ?? 'NONE',
        client_ip: clientIp,
      },
    });

    sseHub.broadcast({
      type: 'AUDIT_LOG_CREATED',
      timestamp: new Date().toISOString(),
      data: {
        id: auditEntry.id,
        event_type: auditEntry.event_type,
        entity_type: auditEntry.entity_type,
      },
    });

    res.json({
      success: true,
      data: {
        reply,
        action,
        suggestions,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
}
