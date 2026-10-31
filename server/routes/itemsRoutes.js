import express from 'express';
import {
  getItems,
  getItemByCode,
  createItem,
  updateItem,
  deleteItem,
  updateItemStatus,
  recordScan,
  getScanHistory,
  getChildren,
  createChild,
  updateChild,
  deleteChild
} from '../controllers/itemsController.js';
import {
  authenticateToken,
  optionalAuth,
  requireRegisteredUser
} from '../middleware/authMiddleware.js';

const router = express.Router();

// Public / Anonymous scan routes (Guests allowed)
router.get('/code/:code', getItemByCode);
router.post('/scan', optionalAuth, recordScan);
router.get('/history', optionalAuth, getScanHistory);

// Protected routes (Only registered users: Parent / Staff / Admin)
router.get('/', authenticateToken, requireRegisteredUser, getItems);
router.post('/', authenticateToken, requireRegisteredUser, createItem);
router.put('/:id', authenticateToken, requireRegisteredUser, updateItem);
router.delete('/:id', authenticateToken, requireRegisteredUser, deleteItem);
router.patch('/:id/status', authenticateToken, requireRegisteredUser, updateItemStatus);

// Children endpoints (Protected)
router.get('/children', authenticateToken, requireRegisteredUser, getChildren);
router.post('/children', authenticateToken, requireRegisteredUser, createChild);
router.put('/children/:id', authenticateToken, requireRegisteredUser, updateChild);
router.delete('/children/:id', authenticateToken, requireRegisteredUser, deleteChild);

export default router;
