import express from 'express';
import { getSchools, createSchool, updateSchool, deleteSchool } from '../controllers/schoolsController.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = express.Router();

// Authenticate all school routes
router.use(authenticateToken);

// GET /schools is accessible to all authenticated users (to select schools in forms)
router.get('/', getSchools);

// Only Admin can manage schools (create, update, delete)
router.post('/', authorizeRoles('admin'), createSchool);
router.put('/:id', authorizeRoles('admin'), updateSchool);
router.delete('/:id', authorizeRoles('admin'), deleteSchool);

export default router;
