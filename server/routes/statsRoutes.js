import express from 'express';
import { getDashboardStats } from '../controllers/statsController.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = express.Router();

// Accessible by Admin and Administrative users
router.use(authenticateToken);
router.use(authorizeRoles('admin', 'administrative'));

router.get('/dashboard', getDashboardStats);

export default router;
