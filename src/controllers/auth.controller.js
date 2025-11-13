import crypto from 'crypto';
import slugify from 'slugify';
import mongoose from 'mongoose';
import User from '../models/User.model.js';
import AuditLog from '../models/AuditLog.model.js';
import Organization from '../models/Organization.model.js';
import Invite from '../models/Invite.model.js';
import { generateToken } from '../config/jwt.js';
import { sendInvitationEmail, sendPasswordChangedEmail } from '../utils/emailService.js';

export const register = async (req, res, next) => {
  try {
    const { name, email, password, organizationName } = req.body;

    // Validate input
    if (!name || !email || !password || !organizationName) {
      return res.status(400).json({ message: 'Name, email, password, and organization name are required' });
    }

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    const session = await mongoose.startSession();
    let organization;
    let user;

    await session.withTransaction(async () => {
      const orgSlugBase = slugify(organizationName, { lower: true, strict: true });
      let slug = orgSlugBase;
      let suffix = 1;

      while (await Organization.findOne({ slug }).session(session)) {
        slug = `${orgSlugBase}-${suffix}`;
        suffix += 1;
      }

      organization = await Organization.create(
        [
          {
            name: organizationName,
            slug,
          },
        ],
        { session }
      );

      user = await User.create(
        [
          {
            name,
            email,
            password,
            role: 'admin',
            organization: organization[0]._id,
            permissions: {
              canInviteMembers: true,
              canAssignTasks: true,
              canManageReports: true,
            },
          },
        ],
        { session }
      );

      await Organization.findByIdAndUpdate(
        organization[0]._id,
        { createdBy: user[0]._id },
        { session }
      );
    });

    user = user[0];
    organization = organization[0];
    await session.endSession();

    // Create audit log
    await AuditLog.create({
      action: 'user_registered',
      entity: 'user',
      entityId: user._id,
      user: user._id,
      organization: organization._id,
      ipAddress: req.ip,
      details: { organization: organization._id },
    });

    // Generate token
    const token = generateToken(user._id);

    await user.populate('organization');

    res.status(201).json({
      message: 'User registered successfully',
      user,
      token,
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    // Find user
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // Check if user is active
    if (!user.isActive) {
      return res.status(401).json({ message: 'Account is inactive' });
    }

    // Check password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // Create audit log
    const organizationId = user.organization?._id || user.organization;
    if (!organizationId) {
      return res.status(400).json({ message: 'User organization not found' });
    }

    await AuditLog.create({
      action: 'user_login',
      entity: 'user',
      entityId: user._id,
      user: user._id,
      organization: organizationId,
      ipAddress: req.ip,
    });

    // Generate token
    const token = generateToken(user._id);

    // Remove password from response
    user.password = undefined;
    await user.populate('organization');

    res.json({
      message: 'Login successful',
      user,
      token,
    });
  } catch (error) {
    next(error);
  }
};

export const getCurrentUser = async (req, res, next) => {
  try {
    res.json({ user: req.user });
  } catch (error) {
    next(error);
  }
};

export const createInvite = async (req, res, next) => {
  try {
    const { email, name, role = 'team_member', permissions = {} } = req.body;

    if (!email || !name) {
      return res.status(400).json({ message: 'Email and name are required' });
    }

    if (!req.user.organization) {
      return res.status(400).json({ message: 'User is not associated with an organization' });
    }

    const normalizedEmail = email.toLowerCase();
    const organizationId = req.user.organization._id || req.user.organization;

    // Check if user already exists in this organization
    const existingUser = await User.findOne({ email: normalizedEmail, organization: organizationId });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists in your organization' });
    }

    // Generate a random password (12 characters)
    const tempPassword = crypto.randomBytes(8).toString('base64').slice(0, 12);

    // Create user immediately
    const newUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: tempPassword, // Will be hashed by pre-save hook
      role,
      organization: organizationId,
      permissions: {
        canInviteMembers: !!permissions.canInviteMembers,
        canAssignTasks: !!permissions.canAssignTasks,
        canManageReports: !!permissions.canManageReports,
      },
      isActive: true,
    });

    // Create invite record for tracking
    const invite = await Invite.create({
      email: normalizedEmail,
      token: crypto.randomBytes(32).toString('hex'),
      organization: organizationId,
      role,
      permissions: {
        canInviteMembers: !!permissions.canInviteMembers,
        canAssignTasks: !!permissions.canAssignTasks,
        canManageReports: !!permissions.canManageReports,
      },
      invitedBy: req.user._id,
      status: 'accepted', // Mark as accepted since user is created
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7), // 7 days
      acceptedAt: new Date(),
    });

    // Send email with credentials
    try {
      await sendInvitationEmail(
        normalizedEmail,
        name,
        tempPassword,
        req.user.organization.name || 'your organization',
        req.user.name
      );
    } catch (emailError) {
      console.error('Failed to send invitation email:', emailError);
      // Don't fail the request if email fails, but log it
    }

    // Create audit log
    await AuditLog.create({
      action: 'invite_created',
      entity: 'user',
      entityId: newUser._id,
      user: req.user._id,
      organization: organizationId,
      ipAddress: req.ip,
      details: {
        email: normalizedEmail,
        name,
        role,
        permissions: newUser.permissions,
        userId: newUser._id,
      },
    });

    res.status(201).json({
      message: 'Team member invited successfully. Credentials have been sent to their email.',
      user: {
        id: newUser._id,
        email: newUser.email,
        name: newUser.name,
        role: newUser.role,
        permissions: newUser.permissions,
      },
    });
  } catch (error) {
    // If it's a duplicate key error, provide a better message
    if (error.code === 11000) {
      return res.status(400).json({ message: 'User already exists in your organization' });
    }
    next(error);
  }
};

export const getInvites = async (req, res, next) => {
  try {
    const invites = await Invite.find({
      organization: req.user.organization._id,
      status: { $in: ['pending', 'accepted'] },
    })
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 });

    const now = new Date();
    const sanitizedInvites = await Promise.all(
      invites.map(async (invite) => {
        if (invite.status === 'pending' && invite.expiresAt < now) {
          invite.status = 'expired';
          await invite.save();
        }
        return invite;
      })
    );

    res.json({ invites: sanitizedInvites });
  } catch (error) {
    next(error);
  }
};

export const revokeInvite = async (req, res, next) => {
  try {
    const invite = await Invite.findOne({
      _id: req.params.id,
      organization: req.user.organization._id,
    });

    if (!invite) {
      return res.status(404).json({ message: 'Invite not found' });
    }

    if (invite.status !== 'pending') {
      return res.status(400).json({ message: 'Invite cannot be revoked' });
    }

    invite.status = 'revoked';
    await invite.save();

    const organizationId = req.user.organization?._id || req.user.organization;
    if (!organizationId) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    await AuditLog.create({
      action: 'invite_revoked',
      entity: 'invite',
      entityId: invite._id,
      user: req.user._id,
      organization: organizationId,
      ipAddress: req.ip,
      details: { inviteId: invite._id, email: invite.email, status: 'revoked' },
    });

    res.json({ message: 'Invite revoked successfully' });
  } catch (error) {
    next(error);
  }
};

export const acceptInvite = async (req, res, next) => {
  try {
    const { token, name, password } = req.body;

    if (!token || !name || !password) {
      return res.status(400).json({ message: 'Token, name, and password are required' });
    }

    const invite = await Invite.findOne({ token }).populate('organization');

    if (!invite || invite.status !== 'pending') {
      return res.status(400).json({ message: 'Invalid or expired invite token' });
    }

    if (!invite.organization) {
      return res.status(400).json({ message: 'Invite organization not found' });
    }

    const organizationId = invite.organization._id || invite.organization;

    if (invite.expiresAt < new Date()) {
      invite.status = 'expired';
      await invite.save();
      return res.status(400).json({ message: 'Invite has expired' });
    }

    const existingUser = await User.findOne({
      email: invite.email,
      organization: organizationId,
    });

    if (existingUser) {
      return res.status(400).json({ message: 'User already exists in this organization' });
    }

    const user = await User.create({
      name,
      email: invite.email,
      password,
      role: invite.role,
      organization: organizationId,
      permissions: invite.permissions,
    });

    invite.status = 'accepted';
    invite.acceptedAt = new Date();
    await invite.save();

    await AuditLog.create({
      action: 'invite_accepted',
      entity: 'invite',
      entityId: invite._id,
      user: user._id,
      organization: organizationId,
      ipAddress: req.ip,
      details: { inviteId: invite._id },
    });

    await AuditLog.create({
      action: 'user_registered',
      entity: 'user',
      entityId: user._id,
      user: user._id,
      organization: organizationId,
      ipAddress: req.ip,
      details: { inviteId: invite._id },
    });

    const tokenResponse = generateToken(user._id);

    await user.populate('organization');

    res.status(201).json({
      message: 'Account created successfully',
      user,
      token: tokenResponse,
    });
  } catch (error) {
    next(error);
  }
};

export const listOrganizationUsers = async (req, res, next) => {
  try {
    if (!req.user.organization) {
      return res.status(400).json({ message: 'Organization context missing' });
    }

    const users = await User.find({ organization: req.user.organization._id }).select('-password');

    res.json({ users });
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current password and new password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    // Get user with password
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify current password
    const isPasswordValid = await user.comparePassword(currentPassword);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    // Send notification email
    try {
      await sendPasswordChangedEmail(user.email, user.name);
    } catch (emailError) {
      console.error('Failed to send password change notification:', emailError);
      // Don't fail the request if email fails
    }

    // Create audit log
    const organizationId = req.user.organization?._id || req.user.organization;
    if (organizationId) {
      await AuditLog.create({
        action: 'permissions_updated', // We can add a new action type if needed
        entity: 'user',
        entityId: user._id,
        user: user._id,
        organization: organizationId,
        ipAddress: req.ip,
        details: { action: 'password_changed' },
      });
    }

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    next(error);
  }
};
