import mongoose from 'mongoose';

const MessageSchema = new mongoose.Schema({
  _id: String,
  roomId: { type: String, index: true },
  senderUid: String,
  senderName: String,
  senderPhotoURL: { type: String, default: null },
  text: String,
  timestamp: String,
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

MessageSchema.index({ roomId: 1, createdAt: -1 });

export default mongoose.model('Message', MessageSchema);
