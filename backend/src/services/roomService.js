import crypto from 'crypto';
import Room from '../models/Room.js';
import Message from '../models/Message.js';
import { getIsMongoConnected } from '../config/mongodb.js';
import { FILE_LIMITS } from '../config/envConfig.js';
import { getLanguageById } from '../config/languages.js';
import { SAMPLE_WORKSPACE_NAME, buildSampleWorkspaceSnapshot } from '../config/sampleWorkspace.js';

// In-memory cache for fast room lookup and fallback when MongoDB is not configured
const roomMemoryStore = new Map();

// Helper to generate clean, readable room ID
export const generateRoomId = () => {
  const bytes = crypto.randomBytes(4).toString('hex');
  return `hive-${bytes}`;
};

export const createRoom = async ({ name, language_id = 63, linkAccess = 'editor', ownerUid, user = {} }) => {
  const roomId = generateRoomId();
  const langConfig = getLanguageById(language_id);
  const now = new Date().toISOString();

  const roomData = {
    id: roomId,
    name: name || 'Collaborative Workspace Room',
    ownerUid: ownerUid || 'demo-owner',
    language: langConfig.key,
    language_id: langConfig.id,
    linkAccess: linkAccess === 'viewer' ? 'viewer' : 'editor',
    members: {
      [ownerUid]: 'owner',
    },
    createdAt: now,
    lastActiveAt: now,
  };

  roomMemoryStore.set(roomId, roomData);

  // Persist to MongoDB if connected
  if (getIsMongoConnected()) {
    try {
      const { id: _ignored, ...rest } = roomData;
      await Room.findByIdAndUpdate(
        roomId,
        {
          ...rest,
          _id: roomId,
          createdAt: new Date(now),
          lastActiveAt: new Date(now),
        },
        { upsert: true, returnDocument: 'after' }
      );
      console.log(`✅ Room ${roomId} persisted to MongoDB.`);
    } catch (err) {
      console.warn(`⚠️ Could not save room ${roomId} to MongoDB:`, err.message);
    }
  }

  return roomData;
};

// Create a pre-populated sample workspace with runnable multi-language files
export const createSampleWorkspace = async (ownerUid) => {
  const roomId = generateRoomId();
  const langConfig = getLanguageById(63);
  const now = new Date().toISOString();
  const snapshot = buildSampleWorkspaceSnapshot();

  const roomData = {
    id: roomId,
    name: SAMPLE_WORKSPACE_NAME,
    ownerUid: ownerUid || 'demo-owner',
    language: langConfig.key,
    language_id: langConfig.id,
    linkAccess: 'editor',
    members: {
      [ownerUid || 'demo-owner']: 'owner',
    },
    state: snapshot,
    createdAt: now,
    lastActiveAt: now,
  };

  roomMemoryStore.set(roomId, roomData);

  if (getIsMongoConnected()) {
    try {
      const { id: _ignored, ...rest } = roomData;
      await Room.findByIdAndUpdate(
        roomId,
        {
          ...rest,
          _id: roomId,
          createdAt: new Date(now),
          lastActiveAt: new Date(now),
        },
        { upsert: true, returnDocument: 'after' }
      );
      console.log(`✅ Sample workspace ${roomId} persisted to MongoDB.`);
    } catch (err) {
      console.warn(`⚠️ Could not save sample workspace ${roomId} to MongoDB:`, err.message);
    }
  }

  return formatRoomSummary(roomData, ownerUid || 'demo-owner');
};

export const getRoom = async (roomId) => {
  if (!roomId) return null;

  // 1. Check in-memory store
  if (roomMemoryStore.has(roomId)) {
    return roomMemoryStore.get(roomId);
  }

  // 2. Check MongoDB
  if (getIsMongoConnected()) {
    try {
      const doc = await Room.findById(roomId).lean();
      if (doc) {
        const { _id, ...rest } = doc;
        const data = {
          ...rest,
          id: _id,
          createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
          lastActiveAt: doc.lastActiveAt instanceof Date ? doc.lastActiveAt.toISOString() : doc.lastActiveAt,
        };
        roomMemoryStore.set(roomId, data);
        return data;
      }
    } catch (err) {
      console.warn(`Error querying MongoDB for room ${roomId}:`, err.message);
    }
  }

  return null;
};

export const resolveUserRole = async (roomId, uid) => {
  const room = await getRoom(roomId);
  if (!room) return null;

  if (room.ownerUid === uid) {
    return 'owner';
  }

  if (room.members && room.members[uid]) {
    return room.members[uid];
  }

  // Fallback to linkAccess policy ('editor' or 'viewer')
  return room.linkAccess || 'editor';
};

export const updateRoomSnapshot = async (roomId, snapshotBase64) => {
  const room = await getRoom(roomId);
  if (!room) return;

  const byteLength = Buffer.byteLength(snapshotBase64, 'base64');
  const sizeMb = (byteLength / (1024 * 1024)).toFixed(2);

  if (byteLength > FILE_LIMITS.SNAPSHOT_WARNING_BYTES) {
    console.warn(`⚠️ [SNAPSHOT LIMIT WARNING] Room ${roomId} snapshot is ${sizeMb} MB (approaching ${(FILE_LIMITS.SNAPSHOT_MAX_BYTES / (1024 * 1024)).toFixed(0)} MB cap).`);
  }

  if (byteLength > FILE_LIMITS.SNAPSHOT_MAX_BYTES) {
    console.warn(`🚨 [SNAPSHOT LIMIT EXCEEDED] Room ${roomId} snapshot is ${sizeMb} MB. Suppressing DB write to preserve live session.`);
    return;
  }

  const now = new Date().toISOString();
  room.state = snapshotBase64;
  room.lastActiveAt = now;
  roomMemoryStore.set(roomId, room);

  if (getIsMongoConnected()) {
    try {
      await Room.findByIdAndUpdate(roomId, {
        state: snapshotBase64,
        lastActiveAt: new Date(now),
      });
    } catch (err) {
      console.warn(`Error updating MongoDB snapshot for room ${roomId}:`, err.message);
    }
  }
};

const formatRoomSummary = (room, uid) => {
  const userRole =
    room.ownerUid === uid
      ? 'owner'
      : room.members?.[uid] || room.linkAccess || 'editor';

  return {
    id: room.id || room._id,
    name: room.name || 'Untitled Workspace',
    ownerUid: room.ownerUid,
    language: room.language,
    language_id: room.language_id,
    linkAccess: room.linkAccess || 'editor',
    userRole,
    createdAt: room.createdAt instanceof Date ? room.createdAt.toISOString() : room.createdAt,
    lastActiveAt: room.lastActiveAt instanceof Date ? room.lastActiveAt.toISOString() : room.lastActiveAt,
  };
};

// List all workspaces owned by or shared with a user
export const listUserRooms = async (uid) => {
  if (!uid) return [];
  const merged = new Map();

  // 1. Check MongoDB first (authoritative when connected)
  if (getIsMongoConnected()) {
    try {
      const docs = await Room.find(
        {
          $or: [
            { ownerUid: uid },
            { [`members.${uid}`]: { $exists: true } },
          ],
        },
        { state: 0 } // omit large Yjs snapshot from list view
      )
        .sort({ lastActiveAt: -1 })
        .limit(100)
        .lean();

      docs.forEach((doc) => {
        merged.set(doc._id, formatRoomSummary(doc, uid));
      });
    } catch (err) {
      console.warn(`Error listing MongoDB rooms for ${uid}:`, err.message);
    }
  }

  // 2. Include any in-memory rooms not yet in merged map
  for (const room of roomMemoryStore.values()) {
    if (merged.has(room.id)) continue;
    if (room.ownerUid === uid || (room.members && room.members[uid])) {
      merged.set(room.id, formatRoomSummary(room, uid));
    }
  }

  return Array.from(merged.values()).sort(
    (a, b) => new Date(b.lastActiveAt || b.createdAt || 0) - new Date(a.lastActiveAt || a.createdAt || 0)
  );
};

// Record a collaborator in room.members so joined rooms show up in their workspace list
export const recordRoomMember = async (roomId, uid, role) => {
  if (!roomId || !uid) return;
  const room = await getRoom(roomId);
  if (!room || room.ownerUid === uid) return;
  if (room.members && room.members[uid]) return;

  room.members = { ...(room.members || {}), [uid]: role || room.linkAccess || 'editor' };
  roomMemoryStore.set(roomId, room);

  if (getIsMongoConnected()) {
    try {
      await Room.findByIdAndUpdate(roomId, {
        $set: { [`members.${uid}`]: room.members[uid] },
      });
    } catch (err) {
      console.warn(`Could not record member ${uid} on room ${roomId}:`, err.message);
    }
  }
};

// Update workspace metadata (owner only)
export const updateRoom = async (roomId, uid, updates = {}) => {
  const room = await getRoom(roomId);
  if (!room) {
    const err = new Error('Workspace not found.');
    err.statusCode = 404;
    throw err;
  }
  if (room.ownerUid !== uid) {
    const err = new Error('Only the workspace owner can update this workspace.');
    err.statusCode = 403;
    throw err;
  }

  const patch = {};
  if (typeof updates.name === 'string' && updates.name.trim()) {
    patch.name = updates.name.trim().slice(0, 80);
  }
  if (updates.language_id !== undefined) {
    const langConfig = getLanguageById(updates.language_id);
    patch.language_id = langConfig.id;
    patch.language = langConfig.key;
  }
  if (updates.linkAccess === 'editor' || updates.linkAccess === 'viewer') {
    patch.linkAccess = updates.linkAccess;
  }

  if (Object.keys(patch).length === 0) {
    return formatRoomSummary(room, uid);
  }

  const now = new Date();
  patch.lastActiveAt = now.toISOString();
  const updatedRoom = { ...room, ...patch };
  roomMemoryStore.set(roomId, updatedRoom);

  if (getIsMongoConnected()) {
    try {
      await Room.findByIdAndUpdate(roomId, {
        ...patch,
        lastActiveAt: now,
      });
    } catch (err) {
      console.warn(`Error updating room ${roomId} in MongoDB:`, err.message);
    }
  }

  return formatRoomSummary(updatedRoom, uid);
};

// Delete a workspace and its messages (owner only)
export const deleteRoom = async (roomId, uid) => {
  const room = await getRoom(roomId);
  if (!room) {
    const err = new Error('Workspace not found.');
    err.statusCode = 404;
    throw err;
  }
  if (room.ownerUid !== uid) {
    const err = new Error('Only the workspace owner can delete this workspace.');
    err.statusCode = 403;
    throw err;
  }

  roomMemoryStore.delete(roomId);

  if (getIsMongoConnected()) {
    try {
      await Room.findByIdAndDelete(roomId);
      await Message.deleteMany({ roomId });
    } catch (err) {
      console.warn(`Error deleting room ${roomId} from MongoDB:`, err.message);
    }
  }

  return { id: roomId, deleted: true };
};
