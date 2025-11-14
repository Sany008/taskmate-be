import SubTask from '../models/SubTask.model.js';
import Task from '../models/Task.model.js';
import AuditLog from '../models/AuditLog.model.js';

const canAccessTask = (task, user) => {
  if (user.role === 'admin') return true;
  const assignedToId = task.assignedTo ? task.assignedTo.toString() : null;
  const isAssignedToUser = assignedToId === user._id.toString();
  const isCreatedByUser = task.createdBy.toString() === user._id.toString();
  return isAssignedToUser || isCreatedByUser || !!user.permissions?.canAssignTasks;
};

export const getSubtasksForTask = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });
    if (task.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }
    if (!canAccessTask(task, req.user)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    const subtasks = await SubTask.find({ task: task._id, organization: organizationId }).sort({ createdAt: -1 });
    res.json({ subtasks });
  } catch (error) {
    next(error);
  }
};

export const createSubtaskForTask = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const { title } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Subtask title is required' });
    }
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found' });
    if (task.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }
    if (!canAccessTask(task, req.user)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    const subtask = await SubTask.create({
      title: title.trim(),
      completed: false,
      task: task._id,
      project: task.project,
      organization: organizationId,
      createdBy: req.user._id,
    });
    await AuditLog.create({
      action: 'subtask_created',
      entity: 'subtask',
      entityId: subtask._id,
      user: req.user._id,
      organization: organizationId,
      details: { taskId: task._id },
      ipAddress: req.ip,
    });
    res.status(201).json({ message: 'Subtask created', subtask });
  } catch (error) {
    next(error);
  }
};

export const updateSubtask = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const subtask = await SubTask.findById(req.params.id);
    if (!subtask) return res.status(404).json({ message: 'Subtask not found' });
    const task = await Task.findById(subtask.task);
    if (!task) return res.status(404).json({ message: 'Parent task not found' });
    if (task.organization.toString() !== organizationId.toString() || subtask.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }
    if (!canAccessTask(task, req.user)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    const { title, completed } = req.body;
    if (title !== undefined) subtask.title = String(title).trim();
    if (completed !== undefined) subtask.completed = !!completed;
    await subtask.save();
    await AuditLog.create({
      action: 'subtask_updated',
      entity: 'subtask',
      entityId: subtask._id,
      user: req.user._id,
      organization: organizationId,
      details: { updates: req.body },
      ipAddress: req.ip,
    });
    res.json({ message: 'Subtask updated', subtask });
  } catch (error) {
    next(error);
  }
};

export const deleteSubtask = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const subtask = await SubTask.findById(req.params.id);
    if (!subtask) return res.status(404).json({ message: 'Subtask not found' });
    const task = await Task.findById(subtask.task);
    if (!task) return res.status(404).json({ message: 'Parent task not found' });
    if (task.organization.toString() !== organizationId.toString() || subtask.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }
    if (!canAccessTask(task, req.user)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    await subtask.deleteOne();
    await AuditLog.create({
      action: 'subtask_deleted',
      entity: 'subtask',
      entityId: subtask._id,
      user: req.user._id,
      organization: organizationId,
      details: { taskId: task._id },
      ipAddress: req.ip,
    });
    res.json({ message: 'Subtask deleted' });
  } catch (error) {
    next(error);
  }
};

