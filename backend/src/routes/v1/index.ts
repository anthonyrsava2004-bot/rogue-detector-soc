import { Router } from 'express';
import { prisma } from '../../config/prisma';
import { getDashboardStatsController } from '../../controllers/scan.controller';
import { sseHub } from '../../services/sse.service';
import alertRoutes from './alert.routes';
import auditRoutes from './audit.routes';
import chatRoutes from './chat.routes';
import deviceRoutes from './device.routes';
import scanRoutes from './scan.routes';

const router = Router();

router.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      success: true,
      module: '28. Detección de dispositivos no autorizados',
      control: 'ISO/IEC 27001 A.5.9',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      database: 'disconnected',
      error: err instanceof Error ? err.message : 'Database connection error',
    });
  }
});

router.get('/dashboard/stats', getDashboardStatsController);

router.get('/events/stream', (_req, res) => {
  sseHub.addClient(res);
});

router.use('/scans', scanRoutes);
router.use('/devices', deviceRoutes);
router.use('/alerts', alertRoutes);
router.use('/audit-log', auditRoutes);
router.use('/chat', chatRoutes);

export default router;
