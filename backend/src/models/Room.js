import mongoose from 'mongoose';

const RoomSchema = new mongoose.Schema({
  _id: String, // roomId (e.g. "hive-a1b2c3d4")
  name: String,
  ownerUid: String,
  language: String,
  language_id: Number,
  linkAccess: { type: String, default: 'editor' },
  members: { type: mongoose.Schema.Types.Mixed, default: {} },
  state: String, // base64 Yjs snapshot
  createdAt: { type: Date, default: Date.now },
  lastActiveAt: { type: Date, default: Date.now },
}, { _id: false });

export default mongoose.model('Room', RoomSchema);
