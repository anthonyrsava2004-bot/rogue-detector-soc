import { Router } from 'express';
import {
  listAlertsController,
  resolveAlertController,
} from '../../controllers/alert.controller';

const router = Router();

router.get('/', listAlertsController);
router.patch('/:id/resolve', resolveAlertController);

export default router;
