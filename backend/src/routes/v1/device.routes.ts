import { Router } from 'express';
import {
  listDevicesController,
  updateDeviceStatusController,
} from '../../controllers/device.controller';

const router = Router();

router.get('/', listDevicesController);
router.patch('/:id/status', updateDeviceStatusController);

export default router;
