import crypto from 'crypto';
import Room from '../models/Room.js';
import { getIsMongoConnected } from '../config/mongodb.js';
import { getLanguageById } from '../config/languages.js';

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
  const sizeKb = (byteLength / 1024).toFixed(1);

  // IDE Extension Plan Section 3 limit warning (700 KB threshold)
  if (byteLength > 700 * 1024) {
    console.warn(`⚠️ [SNAPSHOT LIMIT WARNING] Room ${roomId} snapshot is ${sizeKb} KB (approaching 700 KB threshold, 1 MiB max).`);
  }

  // If exceeds 1020 KB, stop updating MongoDB to match WebSocket payload limits
  if (byteLength > 1020 * 1024) {
    console.warn(`🚨 [SNAPSHOT LIMIT EXCEEDED] Room ${roomId} snapshot is ${sizeKb} KB (>1 MiB). Suppressing DB write to preserve live session.`);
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
