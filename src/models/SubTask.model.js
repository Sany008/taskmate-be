import mongoose from 'mongoose';

const subTaskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    completed: { type: Boolean, default: false },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

subTaskSchema.index({ task: 1, completed: 1 });
subTaskSchema.index({ project: 1 });
subTaskSchema.index({ organization: 1 });

export default mongoose.model('SubTask', subTaskSchema);

