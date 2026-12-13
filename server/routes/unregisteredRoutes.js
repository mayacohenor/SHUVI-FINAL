import express from 'express';
import {
  getUnregisteredItems,
  createUnregisteredItem,
  analyzeUnregisteredItem,
  approveAiMatch
} from '../controllers/unregisteredController.js';
import {
  authenticateToken,
  optionalAuth,
  requireRegisteredUser
} from '../middleware/authMiddleware.js';

const router = express.Router();

// GET /api/unregistered-items (Protected: Admin or Staff, globally bypasses school_id)
router.get('/', authenticateToken, requireRegisteredUser, getUnregisteredItems);

// POST /api/unregistered-items (Public / Optional Auth: Finders reporting drop-off; triggers async AI)
router.post('/', optionalAuth, createUnregisteredItem);

// POST /api/unregistered-items/:id/ai-analyze (Protected: Admin or Staff triggers Shuvi Vision Agent)
router.post('/:id/ai-analyze', authenticateToken, requireRegisteredUser, analyzeUnregisteredItem);

// POST /api/unregistered-items/:id/ai-approve (Protected: Human-in-the-Loop approval or rejection)
router.post('/:id/ai-approve', authenticateToken, requireRegisteredUser, approveAiMatch);

export default router;
