import mongoose from 'mongoose';

const AdminLogSchema = new mongoose.Schema({
  _id: String,
  action: String,
  target: String,
  targetId: String,
  adminUid: String,
  details: String,
  timestamp: String,
  createdAt: { type: Date, default: Date.now },
}, { _id: false, collection: 'adminLogs' });

AdminLogSchema.index({ createdAt: -1 });

export default mongoose.model('AdminLog', AdminLogSchema);
