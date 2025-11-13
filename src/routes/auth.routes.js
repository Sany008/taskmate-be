import express from 'express';
import {
  register,
  login,
  getCurrentUser,
  createInvite,
  getInvites,
  revokeInvite,
  acceptInvite,
  listOrganizationUsers,
  changePassword,
} from '../controllers/auth.controller.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', authenticate, getCurrentUser);
router.get('/organization/users', authenticate, listOrganizationUsers);
router.post('/invite', authenticate, requirePermission('canInviteMembers'), createInvite);
router.get('/invite', authenticate, requirePermission('canInviteMembers'), getInvites);
router.delete('/invite/:id', authenticate, requirePermission('canInviteMembers'), revokeInvite);
router.post('/invite/accept', acceptInvite);
router.post('/change-password', authenticate, changePassword);

export default router;
