import mongoose from 'mongoose';

const LanguageSchema = new mongoose.Schema({
  _id: String,
  id: Number,
  name: String,
  key: String,
  enabled: { type: Boolean, default: true },
  updatedAt: Date,
  updatedBy: String,
}, { _id: false });

export default mongoose.model('Language', LanguageSchema);
