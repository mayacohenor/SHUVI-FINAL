import express from 'express';
import {
  getItems,
  getItemByCode,
  createItem,
  updateItemStatus,
  recordScan,
  getScanHistory,
  getChildren
} from '../controllers/itemsController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();

// Public / Anonymous scan routes
router.get('/code/:code', getItemByCode);
router.post('/scan', recordScan);
router.get('/history', getScanHistory);

// Protected routes (Community / Admin / Administrative)
router.get('/', authenticateToken, getItems);
router.post('/', authenticateToken, createItem);
router.patch('/:id/status', authenticateToken, updateItemStatus);
router.get('/children', authenticateToken, getChildren);

export default router;
