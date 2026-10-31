import express from 'express';
import {
  getUnregisteredItems,
  createUnregisteredItem
} from '../controllers/unregisteredController.js';
import {
  authenticateToken,
  optionalAuth,
  requireRegisteredUser
} from '../middleware/authMiddleware.js';

const router = express.Router();

// GET /api/unregistered-items (Protected: Admin or Staff, globally bypasses school_id)
router.get('/', authenticateToken, requireRegisteredUser, getUnregisteredItems);

// POST /api/unregistered-items (Public / Optional Auth: Finders reporting drop-off or auto-abandonment)
router.post('/', optionalAuth, createUnregisteredItem);

export default router;
