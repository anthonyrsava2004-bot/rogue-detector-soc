import { Router } from 'express';
import {
  listAuditLogController,
  recordSystemUsageAuditController,
  verifyAuditLogController,
} from '../../controllers/audit.controller';

const router = Router();

router.get('/', listAuditLogController);
router.post('/usage', recordSystemUsageAuditController);
router.get('/verify', verifyAuditLogController);

export default router;
