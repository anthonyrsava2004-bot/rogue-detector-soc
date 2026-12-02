import { Router } from 'express';
import { handleChatMessageController } from '../../controllers/chat.controller';

const router = Router();

router.post('/message', handleChatMessageController);

export default router;
