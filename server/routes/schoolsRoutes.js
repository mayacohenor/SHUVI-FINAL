import express from 'express';
import { getSchools, createSchool, updateSchool, deleteSchool } from '../controllers/schoolsController.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = express.Router();

// Only Admin can manage schools
router.use(authenticateToken);
router.use(authorizeRoles('admin'));

router.get('/', getSchools);
router.post('/', createSchool);
router.put('/:id', updateSchool);
router.delete('/:id', deleteSchool);

export default router;
