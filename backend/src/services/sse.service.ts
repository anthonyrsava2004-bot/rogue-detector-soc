import { Response } from 'express';

export interface SseEventPayload {
  type:
    | 'SCAN_INGESTED'
    | 'DEVICE_STATUS_UPDATED'
    | 'ALERT_RESOLVED'
    | 'AUDIT_LOG_CREATED'
    | 'CONNECTED';
  timestamp: string;
  data?: unknown;
}

class SseHub {
  private clients: Set<Response> = new Set();

  addClient(res: Response): void {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    this.clients.add(res);

    const welcome: SseEventPayload = {
      type: 'CONNECTED',
      timestamp: new Date().toISOString(),
      data: { message: 'Conectado al bus de eventos SOC ISO 27001 A.5.9' },
    };
    res.write(`data: ${JSON.stringify(welcome)}\n\n`);

    const heartbeat = setInterval(() => {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    }, 25000);

    res.on('close', () => {
      clearInterval(heartbeat);
      this.clients.delete(res);
    });
  }

  broadcast(event: SseEventPayload): void {
    const formatted = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of this.clients) {
      try {
        client.write(formatted);
      } catch {
        this.clients.delete(client);
      }
    }
  }
}

export const sseHub = new SseHub();
