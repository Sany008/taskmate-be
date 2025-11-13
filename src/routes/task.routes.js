import express from 'express';
import {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  addComment,
  getComments,
  getOpenTasks,
  requestTaskAssignment,
} from '../controllers/task.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

router.get('/', getTasks);
router.get('/open', getOpenTasks);
router.post('/', createTask);
router.post('/:id/request-assignment', requestTaskAssignment);
router.get('/:id', getTaskById);
router.put('/:id', updateTask);
router.patch('/:id/status', updateTaskStatus);
router.delete('/:id', authorize('admin'), deleteTask);

// Comment routes
router.post('/:id/comments', addComment);
router.get('/:id/comments', getComments);

export default router;
