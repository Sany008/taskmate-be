import Task from '../models/Task.model.js';
import Comment from '../models/Comment.model.js';
import AuditLog from '../models/AuditLog.model.js';
import User from '../models/User.model.js';
import Project from '../models/Project.model.js';

export const getTasks = async (req, res, next) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;

    const { status, priority } = req.query;
    const filter = {
      organization: organizationId,
    };

    // Team members see their own assignments. If they can assign tasks, include tasks they created.
    if (req.user.role === 'team_member') {
      if (req.user.permissions?.canAssignTasks) {
        filter.$or = [{ assignedTo: req.user._id }, { createdBy: req.user._id }];
      } else {
        filter.assignedTo = req.user._id;
      }
    }

    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    const tasks = await Task.find(filter)
      .populate('assignedTo', 'name email')
      .populate('createdBy', 'name email')
      .populate('project', 'name')
      .sort({ dueDate: 1 });

    res.json({ tasks });
  } catch (error) {
    next(error);
  }
};

export const getTaskById = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const task = await Task.findById(req.params.id)
      .populate('assignedTo', 'name email')
      .populate('createdBy', 'name email')
      .populate('project', 'name description');

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (task.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Check permissions
    if (req.user.role === 'team_member') {
      const assignedToId =
        (task.assignedTo && task.assignedTo._id ? task.assignedTo._id.toString() : task.assignedTo?.toString()) || null;
      const isAssignedToUser = assignedToId === req.user._id.toString();
      const isCreatedByUser = task.createdBy._id.toString() === req.user._id.toString();
      if (!isAssignedToUser && !isCreatedByUser && !req.user.permissions?.canAssignTasks) {
        return res.status(403).json({ message: 'Access denied' });
      }
    }

    res.json({ task });
  } catch (error) {
    next(error);
  }
};

export const createTask = async (req, res, next) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;

    const { title, description, priority, dueDate, assignedTo, project, estimatedHours, actualHours } = req.body;

    if (!title || !dueDate) {
      return res.status(400).json({ message: 'Title and due date are required' });
    }

    if (!project) {
      return res.status(400).json({ message: 'Project is required' });
    }

    let assigneeId = assignedTo;
    let assignee = null;

    if (req.user.role === 'team_member') {
      if (!req.user.permissions?.canAssignTasks) {
        assigneeId = req.user._id.toString();
      } else if (!assigneeId) {
        assigneeId = req.user._id.toString();
      }
    }

    if (assigneeId) {
      assignee = await User.findOne({ _id: assigneeId, organization: organizationId });
      if (!assignee || !assignee.isActive) {
        return res.status(400).json({ message: 'Assigned user not found or inactive' });
      }
    } else if (req.user.role !== 'admin') {
      return res.status(400).json({ message: 'Assigned user is required' });
    }

    // Validate project (required)
    const projectDoc = await Project.findOne({ _id: project, organization: organizationId });
    if (!projectDoc) {
      return res.status(400).json({ message: 'Project not found in your organization' });
    }
    const projectId = projectDoc._id;

    // Generate task number based on project
    const projectTaskCount = await Task.countDocuments({ project: projectId, organization: organizationId });
    const taskNumber = `${projectDoc.name.substring(0, 3).toUpperCase()}-${String(projectTaskCount + 1).padStart(4, '0')}`;

    const task = await Task.create({
      title,
      description,
      priority,
      dueDate,
      assignedTo: assignee ? assignee._id : null,
      createdBy: req.user._id,
      organization: organizationId,
      project: projectId,
      estimatedHours: estimatedHours || 0,
      actualHours: actualHours || 0,
      taskNumber,
    });

    // Create audit log
    await AuditLog.create({
      action: 'task_created',
      entity: 'task',
      entityId: task._id,
      user: req.user._id,
      organization: organizationId,
      details: { title, assignedTo: assignee ? assignee._id : null },
      ipAddress: req.ip,
    });

    const populatedTask = await Task.findById(task._id)
      .populate('assignedTo', 'name email')
      .populate('createdBy', 'name email')
      .populate('project', 'name');

    res.status(201).json({
      message: 'Task created successfully',
      task: populatedTask,
    });
  } catch (error) {
    next(error);
  }
};

export const updateTask = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (task.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Check permissions
    if (req.user.role === 'team_member') {
      const assignedToId = task.assignedTo ? task.assignedTo.toString() : null;
      const isAssignedToUser = assignedToId === req.user._id.toString();
      const isCreatedByUser = task.createdBy.toString() === req.user._id.toString();
      if (!isAssignedToUser && !isCreatedByUser && !req.user.permissions?.canAssignTasks) {
        return res.status(403).json({ message: 'Access denied' });
      }
    }

    const { title, description, priority, dueDate, assignedTo, project, subtasks, estimatedHours, actualHours } = req.body;

    if (title) task.title = title;
    if (description !== undefined) task.description = description;
    if (priority) task.priority = priority;
    if (dueDate) task.dueDate = dueDate;
    if (estimatedHours !== undefined) task.estimatedHours = estimatedHours;
    if (actualHours !== undefined) task.actualHours = actualHours;
    if (subtasks !== undefined && Array.isArray(subtasks)) {
      task.subtasks = subtasks;
    }
    
    if (project !== undefined) {
      if (project) {
        const projectDoc = await Project.findOne({ _id: project, organization: organizationId });
        if (!projectDoc) {
          return res.status(400).json({ message: 'Project not found in your organization' });
        }
        task.project = projectDoc._id;
      } else {
        task.project = null;
      }
    }

    if (assignedTo !== undefined) {
      if (assignedTo && (req.user.role === 'admin' || req.user.permissions?.canAssignTasks)) {
        const assignee = await User.findOne({ _id: assignedTo, organization: organizationId });
        if (!assignee || !assignee.isActive) {
          return res.status(400).json({ message: 'Assigned user not found or inactive' });
        }
        task.assignedTo = assignee._id;
      } else if ((assignedTo === null || assignedTo === '') && req.user.role === 'admin') {
        task.assignedTo = null;
      } else if (assignedTo && req.user.role !== 'admin' && !req.user.permissions?.canAssignTasks) {
        return res.status(403).json({ message: 'Insufficient permissions to reassign task' });
      }
    }

    await task.save();

    // Create audit log
    await AuditLog.create({
      action: 'task_updated',
      entity: 'task',
      entityId: task._id,
      user: req.user._id,
      organization: organizationId,
      details: { updates: req.body },
      ipAddress: req.ip,
    });

    const updatedTask = await Task.findById(task._id)
      .populate('assignedTo', 'name email')
      .populate('createdBy', 'name email')
      .populate('project', 'name description');

    res.json({
      message: 'Task updated successfully',
      task: updatedTask,
    });
  } catch (error) {
    next(error);
  }
};

export const updateTaskStatus = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const { status } = req.body;

    if (!['todo', 'in_progress', 'done'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (task.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Check permissions
    if (req.user.role === 'team_member') {
      const assignedToId = task.assignedTo ? task.assignedTo.toString() : null;
      const isAssignedToUser = assignedToId === req.user._id.toString();
      const isCreatedByUser = task.createdBy.toString() === req.user._id.toString();
      if (!isAssignedToUser && !isCreatedByUser && !req.user.permissions?.canAssignTasks) {
        return res.status(403).json({ message: 'Access denied' });
      }
    }

    const oldStatus = task.status;
    task.status = status;
    await task.save();

    const updatedTask = await Task.findById(task._id)
      .populate('assignedTo', 'name email')
      .populate('createdBy', 'name email');

    // Create audit log
    await AuditLog.create({
      action: 'status_changed',
      entity: 'task',
      entityId: task._id,
      user: req.user._id,
      organization: organizationId,
      details: { oldStatus, newStatus: status },
      ipAddress: req.ip,
    });

    res.json({
      message: 'Task status updated successfully',
      task: updatedTask,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteTask = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (task.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    if (req.user.role === 'team_member') {
      const assignedToId = task.assignedTo ? task.assignedTo.toString() : null;
      const isAssignedToUser = assignedToId === req.user._id.toString();
      const isCreatedByUser = task.createdBy.toString() === req.user._id.toString();
      if (!isAssignedToUser && !isCreatedByUser && !req.user.permissions?.canAssignTasks) {
        return res.status(403).json({ message: 'Access denied' });
      }
    }

    await task.deleteOne();

    // Create audit log
    await AuditLog.create({
      action: 'task_deleted',
      entity: 'task',
      entityId: task._id,
      user: req.user._id,
      organization: organizationId,
      details: { title: task.title },
      ipAddress: req.ip,
    });

    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    next(error);
  }
};

export const addComment = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const { content } = req.body;

    if (!content) {
      return res.status(400).json({ message: 'Comment content is required' });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (task.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Check permissions
    if (req.user.role === 'team_member') {
      const assignedToId = task.assignedTo ? task.assignedTo.toString() : null;
      const isAssignedToUser = assignedToId === req.user._id.toString();
      const isCreatedByUser = task.createdBy.toString() === req.user._id.toString();
      if (!isAssignedToUser && !isCreatedByUser && !req.user.permissions?.canAssignTasks) {
        return res.status(403).json({ message: 'Access denied' });
      }
    }

    const comment = await Comment.create({
      content,
      task: task._id,
      author: req.user._id,
    });

    // Create audit log
    await AuditLog.create({
      action: 'comment_added',
      entity: 'comment',
      entityId: comment._id,
      user: req.user._id,
      organization: organizationId,
      details: { taskId: task._id },
      ipAddress: req.ip,
    });

    const populatedComment = await Comment.findById(comment._id).populate('author', 'name email');

    res.status(201).json({
      message: 'Comment added successfully',
      comment: populatedComment,
    });
  } catch (error) {
    next(error);
  }
};

export const getComments = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (task.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Check permissions
    if (req.user.role === 'team_member') {
      const assignedToId = task.assignedTo ? task.assignedTo.toString() : null;
      const isAssignedToUser = assignedToId === req.user._id.toString();
      const isCreatedByUser = task.createdBy.toString() === req.user._id.toString();
      if (!isAssignedToUser && !isCreatedByUser && !req.user.permissions?.canAssignTasks) {
        return res.status(403).json({ message: 'Access denied' });
      }
    }

    const comments = await Comment.find({ task: req.params.id })
      .populate('author', 'name email')
      .sort({ createdAt: -1 });

    res.json({ comments });
  } catch (error) {
    next(error);
  }
};

export const getOpenTasks = async (req, res, next) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;

    const { status = 'todo', priority } = req.query;
    const filter = {
      organization: organizationId,
      assignedTo: null,
    };

    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    const tasks = await Task.find(filter)
      .populate('createdBy', 'name email')
      .sort({ dueDate: 1 });

    res.json({ tasks });
  } catch (error) {
    next(error);
  }
};

export const requestTaskAssignment = async (req, res, next) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (task.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    if (task.assignedTo) {
      return res.status(400).json({ message: 'Task already assigned' });
    }

    if (task.status !== 'todo') {
      return res.status(400).json({ message: 'Only To Do tasks can be requested' });
    }

    await AuditLog.create({
      action: 'assignment_requested',
      entity: 'task',
      entityId: task._id,
      user: req.user._id,
      organization: organizationId,
      ipAddress: req.ip,
      details: {
        taskId: task._id,
        requestedBy: req.user._id,
      },
    });

    res.json({ message: 'Assignment request submitted' });
  } catch (error) {
    next(error);
  }
};
