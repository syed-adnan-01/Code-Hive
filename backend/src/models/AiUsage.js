import mongoose from 'mongoose';

const AiUsageSchema = new mongoose.Schema({
  _id: String, // `${uid}_${YYYY-MM-DD}`
  uid: { type: String, index: true },
  date: String,
  count: { type: Number, default: 0 },
  lastUsedAt: { type: Date, default: Date.now },
}, { _id: false, collection: 'aiUsage' });

export default mongoose.model('AiUsage', AiUsageSchema);
