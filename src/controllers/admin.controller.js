import User from '../models/User.model.js';
import Task from '../models/Task.model.js';
import AuditLog from '../models/AuditLog.model.js';

export const getDashboard = async (req, res, next) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;

    // Get all users
    const users = await User.find({ role: 'team_member', organization: organizationId }).select('-password');

    // Get task statistics for each user
    const userStats = await Promise.all(
      users.map(async (user) => {
        const tasks = await Task.find({ assignedTo: user._id, organization: organizationId });
        const tasksByStatus = {
          todo: tasks.filter((t) => t.status === 'todo').length,
          in_progress: tasks.filter((t) => t.status === 'in_progress').length,
          done: tasks.filter((t) => t.status === 'done').length,
        };

        return {
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
          },
          taskCount: tasks.length,
          tasksByStatus,
        };
      })
    );

    // Get overall statistics
    const totalTasks = await Task.countDocuments({ organization: organizationId });
    const tasksByStatus = {
      todo: await Task.countDocuments({ organization: organizationId, status: 'todo' }),
      in_progress: await Task.countDocuments({ organization: organizationId, status: 'in_progress' }),
      done: await Task.countDocuments({ organization: organizationId, status: 'done' }),
    };

    const tasksByPriority = {
      low: await Task.countDocuments({ organization: organizationId, priority: 'low' }),
      medium: await Task.countDocuments({ organization: organizationId, priority: 'medium' }),
      high: await Task.countDocuments({ organization: organizationId, priority: 'high' }),
    };

    res.json({
      userStats,
      overallStats: {
        totalTasks,
        totalUsers: users.length,
        tasksByStatus,
        tasksByPriority,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getAuditLogs = async (req, res, next) => {
  try {
    const { limit = 50, page = 1 } = req.query;
    const skip = (page - 1) * limit;
    
    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;

    const logs = await AuditLog.find({ organization: organizationId })
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(skip);

    const total = await AuditLog.countDocuments({ organization: organizationId });

    res.json({
      logs,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getAllUsers = async (req, res, next) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;
    const users = await User.find({ organization: organizationId }).select('-password');
    res.json({ users });
  } catch (error) {
    next(error);
  }
};

export const updateUserPermissions = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { permissions = {} } = req.body;

    if (id === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot update your own permissions' });
    }

    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;
    const user = await User.findOne({
      _id: id,
      organization: organizationId,
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found in your organization' });
    }

    user.permissions = {
      canInviteMembers: !!permissions.canInviteMembers,
      canAssignTasks: !!permissions.canAssignTasks,
      canManageReports: !!permissions.canManageReports,
    };

    await user.save();

    await AuditLog.create({
      action: 'permissions_updated',
      entity: 'user',
      entityId: user._id,
      user: req.user._id,
      organization: organizationId,
      ipAddress: req.ip,
      details: { permissions: user.permissions },
    });

    res.json({ message: 'Permissions updated successfully', user });
  } catch (error) {
    next(error);
  }
};

export const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role, permissions = {} } = req.body;

    if (id === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot update your own role or permissions' });
    }

    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;
    const user = await User.findOne({
      _id: id,
      organization: organizationId,
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found in your organization' });
    }

    if (role && ['admin', 'team_member'].includes(role)) {
      user.role = role;
    }

    if (permissions && Object.keys(permissions).length > 0) {
      user.permissions = {
        canInviteMembers: !!permissions.canInviteMembers,
        canAssignTasks: !!permissions.canAssignTasks,
        canManageReports: !!permissions.canManageReports,
      };
    }

    await user.save();

    await AuditLog.create({
      action: 'user_updated',
      entity: 'user',
      entityId: user._id,
      user: req.user._id,
      organization: organizationId,
      ipAddress: req.ip,
      details: { role: user.role, permissions: user.permissions },
    });

    res.json({ message: 'User updated successfully', user });
  } catch (error) {
    next(error);
  }
};
