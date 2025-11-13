import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      enum: [
        'task_created',
        'task_updated',
        'task_deleted',
        'status_changed',
        'comment_added',
        'user_registered',
        'user_login',
        'invite_created',
        'invite_revoked',
        'invite_accepted',
        'permissions_updated',
        'assignment_requested',
        'project_created',
        'project_updated',
        'project_deleted',
      ],
    },
    entity: {
      type: String,
      required: true,
      enum: ['task', 'comment', 'user', 'invite', 'project'],
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
    },
    ipAddress: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

// Index for faster queries
auditLogSchema.index({ user: 1, createdAt: -1 });
auditLogSchema.index({ entity: 1, entityId: 1 });
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ organization: 1, createdAt: -1 });

export default mongoose.model('AuditLog', auditLogSchema);
