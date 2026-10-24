import express from 'express';
import { login, anonymousLogin, getMe } from '../controllers/authController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/login', login);
router.post('/anonymous', anonymousLogin);
router.get('/me', authenticateToken, getMe);

export default router;
