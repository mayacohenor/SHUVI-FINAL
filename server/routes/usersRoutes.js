import express from 'express';
import { getAllUsers, createUser, updateUser, deleteUser, bulkImportStudents } from '../controllers/usersController.js';
import { authenticateToken, authorizeRoles } from '../middleware/authMiddleware.js';

const router = express.Router();

// Only Admin can manage users
router.use(authenticateToken);
router.use(authorizeRoles('admin'));

router.get('/', getAllUsers);
router.post('/', createUser);
router.post('/bulk-import', bulkImportStudents);
router.put('/:id', updateUser);
router.delete('/:id', deleteUser);

export default router;
