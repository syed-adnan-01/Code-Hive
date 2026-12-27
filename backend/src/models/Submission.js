import mongoose from 'mongoose';

const SubmissionSchema = new mongoose.Schema({
  _id: String,
  uid: { type: String, index: true },
  language: String,
  language_id: Number,
  code: String,
  stdin: String,
  stdout: { type: String, default: null },
  stderr: { type: String, default: null },
  compile_output: { type: String, default: null },
  status: { type: mongoose.Schema.Types.Mixed, default: { id: 3, description: 'Accepted' } },
  time: String,
  roomId: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

SubmissionSchema.index({ uid: 1, createdAt: -1 });

export default mongoose.model('Submission', SubmissionSchema);
