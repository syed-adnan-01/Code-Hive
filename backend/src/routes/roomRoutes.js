import express from 'express';
import {
  handleListRooms,
  handleCreateRoom,
  handleCreateSampleRoom,
  handleGetRoom,
  handleUpdateRoom,
  handleDeleteRoom,
  handleGetRoomTicket,
} from '../controllers/roomController.js';
import { postChatMessage, getChatHistory } from '../controllers/chatController.js';
import { verifyFirebaseToken } from '../middleware/authMiddleware.js';
import { roomLimiter, ticketLimiter, chatLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// List workspaces belonging to or shared with the authenticated user
router.get('/', verifyFirebaseToken, handleListRooms);

// Create sample workspace with runnable multi-language files
router.post('/sample', verifyFirebaseToken, roomLimiter, handleCreateSampleRoom);

// Create collaboration room / workspace with token check and rate limit
router.post('/', verifyFirebaseToken, roomLimiter, handleCreateRoom);

// Get room / workspace details
router.get('/:id', verifyFirebaseToken, handleGetRoom);

// Rename or update workspace metadata (owner only)
router.patch('/:id', verifyFirebaseToken, handleUpdateRoom);

// Delete workspace (owner only)
router.delete('/:id', verifyFirebaseToken, handleDeleteRoom);

// Generate 60-second single-use room ticket with token check and rate limit
router.post('/:id/ticket', verifyFirebaseToken, ticketLimiter, handleGetRoomTicket);

// Room Chat: post message with chatLimiter (30/min per user) and get history
router.post('/:id/messages', verifyFirebaseToken, chatLimiter, postChatMessage);
router.get('/:id/messages', verifyFirebaseToken, getChatHistory);

export default router;


