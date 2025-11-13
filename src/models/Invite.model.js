import mongoose from 'mongoose';

const inviteSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Invite email is required'],
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    token: {
      type: String,
      required: true,
      unique: true,
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    role: {
      type: String,
      enum: ['team_member', 'admin'],
      default: 'team_member',
    },
    permissions: {
      canInviteMembers: {
        type: Boolean,
        default: false,
      },
      canAssignTasks: {
        type: Boolean,
        default: false,
      },
      canManageReports: {
        type: Boolean,
        default: false,
      },
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'revoked', 'expired'],
      default: 'pending',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    acceptedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// token already has unique: true which creates an index automatically
// Only need explicit index for compound index
inviteSchema.index({ email: 1, organization: 1 });
export default mongoose.model('Invite', inviteSchema);

