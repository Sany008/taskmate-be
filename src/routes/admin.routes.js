import express from 'express';
import { getDashboard, getAuditLogs, getAllUsers, updateUserPermissions, updateUser } from '../controllers/admin.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

// All routes require admin authentication
router.use(authenticate, authorize('admin'));

router.get('/dashboard', getDashboard);
router.get('/audit-logs', getAuditLogs);
router.get('/users', getAllUsers);
router.patch('/users/:id/permissions', authorize('admin'), updateUserPermissions);
router.put('/users/:id', updateUser);

export default router;
