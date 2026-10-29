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
import { authenticateToken, optionalAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

// Public / Anonymous scan routes
router.get('/code/:code', getItemByCode);
router.post('/scan', recordScan);
router.get('/history', getScanHistory);

// Protected routes (Community / Admin / Administrative)
router.get('/', authenticateToken, getItems);
router.post('/', authenticateToken, createItem);
router.put('/:id', authenticateToken, updateItem);
router.delete('/:id', authenticateToken, deleteItem);
router.patch('/:id/status', optionalAuth, updateItemStatus);

// Children endpoints
router.get('/children', authenticateToken, getChildren);
router.post('/children', authenticateToken, createChild);
router.put('/children/:id', authenticateToken, updateChild);
router.delete('/children/:id', authenticateToken, deleteChild);

export default router;
