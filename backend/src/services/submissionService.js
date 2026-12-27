import crypto from 'crypto';
import Submission from '../models/Submission.js';
import { getIsMongoConnected } from '../config/mongodb.js';

// In-memory cache for submissions
const submissionStore = new Map();

export const saveSubmission = async ({
  uid,
  language,
  language_id,
  code,
  stdin = '',
  stdout = null,
  stderr = null,
  compile_output = null,
  status = {},
  time = '0.000',
  roomId = null,
}) => {
  const submissionId = `sub_${crypto.randomBytes(8).toString('hex')}`;
  const now = new Date().toISOString();

  const submissionData = {
    id: submissionId,
    uid: uid || 'anonymous',
    language: language || 'Unknown',
    language_id: Number(language_id) || 63,
    code: code ? code.slice(0, 50000) : '',
    stdin: stdin ? stdin.slice(0, 10000) : '',
    stdout: stdout || null,
    stderr: stderr || null,
    compile_output: compile_output || null,
    status: status || { id: 3, description: 'Accepted' },
    time: String(time || '0.000'),
    roomId: roomId || null,
    createdAt: now,
  };

  submissionStore.set(submissionId, submissionData);

  // Persist to MongoDB if connected
  if (getIsMongoConnected()) {
    try {
      const { id: _ignored, ...rest } = submissionData;
      await Submission.create({
        _id: submissionId,
        ...rest,
        createdAt: new Date(now),
      });
      console.log(`✅ Submission ${submissionId} recorded in MongoDB.`);
    } catch (err) {
      console.warn(`⚠️ Error saving submission ${submissionId} to MongoDB:`, err.message);
    }
  }

  return submissionData;
};

export const getUserSubmissions = async (uid, limit = 20) => {
  if (!uid) return [];

  // 1. Try MongoDB if connected
  if (getIsMongoConnected()) {
    try {
      const docs = await Submission.find({ uid })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();

      if (docs.length > 0) {
        return docs.map(({ _id, ...rest }) => ({
          ...rest,
          id: _id,
          createdAt: rest.createdAt instanceof Date ? rest.createdAt.toISOString() : rest.createdAt,
        }));
      }
    } catch (err) {
      console.warn(`Querying MongoDB submissions for ${uid} failed:`, err.message);
    }
  }

  // 2. Fallback to in-memory store
  const userSubs = [];
  for (const sub of submissionStore.values()) {
    if (sub.uid === uid) {
      userSubs.push(sub);
    }
  }

  return userSubs
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, limit);
};
