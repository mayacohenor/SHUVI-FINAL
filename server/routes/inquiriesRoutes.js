import express from 'express';
import {
  getInquiries,
  createInquiry,
  updateInquiryStatus
} from '../controllers/inquiriesController.js';
import {
  authenticateToken,
  optionalAuth,
  requireRegisteredUser
} from '../middleware/authMiddleware.js';

const router = express.Router();

// GET /api/inquiries - Requires authentication (Admin / Staff / Parent)
router.get('/', authenticateToken, requireRegisteredUser, getInquiries);

// POST /api/inquiries - Public or authenticated inquiry creation
router.post('/', optionalAuth, createInquiry);

// PATCH /api/inquiries/:id/status - Requires authentication (Admin or Staff for their school_id)
router.patch('/:id/status', authenticateToken, requireRegisteredUser, updateInquiryStatus);

export default router;
