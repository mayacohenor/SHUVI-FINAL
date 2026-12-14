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
  deleteChild,
  getParentNotifications,
  markNotificationRead,
  getItemAnonymousChat,
  postItemAnonymousChat
} from '../controllers/itemsController.js';
import {
  authenticateToken,
  optionalAuth,
  requireRegisteredUser
} from '../middleware/authMiddleware.js';

const router = express.Router();

// Public / Anonymous scan & anonymous chat routes (Guests allowed, zero PII)
router.get('/code/:code', getItemByCode);
router.post('/scan', optionalAuth, recordScan);
router.get('/history', optionalAuth, getScanHistory);

// FR-02: Parent real-time scan notifications (Static routes BEFORE /:id)
router.get('/notifications', authenticateToken, requireRegisteredUser, getParentNotifications);
router.patch('/notifications/:id/read', authenticateToken, requireRegisteredUser, markNotificationRead);

// Children endpoints (Static routes BEFORE /:id)
router.get('/children', authenticateToken, requireRegisteredUser, getChildren);
router.post('/children', authenticateToken, requireRegisteredUser, createChild);
router.put('/children/:id', authenticateToken, requireRegisteredUser, updateChild);
router.delete('/children/:id', authenticateToken, requireRegisteredUser, deleteChild);

// FR-05: Persistent Anonymous Chat (Finder & Owner, Zero PII)
router.get('/:id/chat', optionalAuth, getItemAnonymousChat);
router.post('/:id/chat', optionalAuth, postItemAnonymousChat);

// Protected routes (Only registered users: Parent / Staff / Admin)
router.get('/', authenticateToken, requireRegisteredUser, getItems);
router.post('/', authenticateToken, requireRegisteredUser, createItem);
router.put('/:id', authenticateToken, requireRegisteredUser, updateItem);
router.delete('/:id', authenticateToken, requireRegisteredUser, deleteItem);
router.patch('/:id/status', authenticateToken, requireRegisteredUser, updateItemStatus);

export default router;
