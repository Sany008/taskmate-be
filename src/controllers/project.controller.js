import Project from '../models/Project.model.js';
import Task from '../models/Task.model.js';
import AuditLog from '../models/AuditLog.model.js';

export const getProjects = async (req, res, next) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;

    const projects = await Project.find({ organization: organizationId, isActive: true })
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });

    res.json({ projects });
  } catch (error) {
    next(error);
  }
};

export const getProjectById = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const project = await Project.findById(req.params.id)
      .populate('createdBy', 'name email');

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (project.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Get tasks for this project
    const tasks = await Task.find({ project: project._id, organization: organizationId })
      .populate('assignedTo', 'name email')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });

    res.json({ project, tasks });
  } catch (error) {
    next(error);
  }
};

export const createProject = async (req, res, next) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const organizationId = req.user.organization._id || req.user.organization;

    const { name, description } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Project name is required' });
    }

    const project = await Project.create({
      name: name.trim(),
      description: description?.trim() || '',
      organization: organizationId,
      createdBy: req.user._id,
    });

    // Create audit log
    await AuditLog.create({
      action: 'project_created',
      entity: 'project',
      entityId: project._id,
      user: req.user._id,
      organization: organizationId,
      details: { name: project.name },
      ipAddress: req.ip,
    });

    const populatedProject = await Project.findById(project._id)
      .populate('createdBy', 'name email');

    res.status(201).json({
      message: 'Project created successfully',
      project: populatedProject,
    });
  } catch (error) {
    next(error);
  }
};

export const updateProject = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (project.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const { name, description, isActive } = req.body;

    if (name) project.name = name.trim();
    if (description !== undefined) project.description = description.trim();
    if (isActive !== undefined) project.isActive = isActive;

    await project.save();

    // Create audit log
    await AuditLog.create({
      action: 'project_updated',
      entity: 'project',
      entityId: project._id,
      user: req.user._id,
      organization: organizationId,
      details: { name: project.name, changes: req.body },
      ipAddress: req.ip,
    });

    const populatedProject = await Project.findById(project._id)
      .populate('createdBy', 'name email');

    res.json({
      message: 'Project updated successfully',
      project: populatedProject,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteProject = async (req, res, next) => {
  try {
    const organizationId = req.user.organization?._id || req.user.organization;
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (project.organization.toString() !== organizationId.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Soft delete by setting isActive to false
    project.isActive = false;
    await project.save();

    // Create audit log
    await AuditLog.create({
      action: 'project_deleted',
      entity: 'project',
      entityId: project._id,
      user: req.user._id,
      organization: organizationId,
      details: { name: project.name },
      ipAddress: req.ip,
    });

    res.json({ message: 'Project deleted successfully' });
  } catch (error) {
    next(error);
  }
};

