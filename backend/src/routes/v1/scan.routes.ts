import { Router } from 'express';
import { ingestScanController, listScansController } from '../../controllers/scan.controller';

const router = Router();

router.post('/ingest', ingestScanController);
router.get('/', listScansController);

export default router;
