import { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';

const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000').trim().replace(/\/+$/, '');
const WS_URL = (import.meta.env.VITE_WS_URL || BACKEND_URL.replace(/^http/, 'ws')).trim().replace(/\/+$/, '');

// Session & Role resolution helpers for multi-tab collaboration
export const getTabSessionId = () => {
  let tabId = sessionStorage.getItem('codehive_tab_session_id');
  if (!tabId) {
    tabId = Math.random().toString(36).substring(2, 8);
    sessionStorage.setItem('codehive_tab_session_id', tabId);
  }
  return tabId;
};

export const isTabRoomCreator = (roomId) => {
  if (!roomId) return false;
  return sessionStorage.getItem(`codehive_created_${roomId}`) === 'true';
};

export const markTabRoomAsCreated = (roomId) => {
  if (!roomId) return;
  sessionStorage.setItem(`codehive_created_${roomId}`, 'true');
};

export const getAuthTokenForRoom = async (roomId, currentUser) => {
  // If real live Firebase user with getIdToken
  if (currentUser && !currentUser.isDemo && typeof currentUser.getIdToken === 'function') {
    return await currentUser.getIdToken();
  }

  // Demo mode session resolution:
  const tabId = getTabSessionId();
  if (!roomId) {
    // When creating a new room
    return `demo-owner_${tabId}-token`;
  }

  if (isTabRoomCreator(roomId)) {
    // This tab created the room: send owner token
    return `demo-owner_${tabId}-token`;
  }

  // This tab joined a shared room: send unique collaborator token
  return `demo-collab_${tabId}-token`;
};

export const getUidForRoom = (roomId, currentUser) => {
  if (currentUser && !currentUser.isDemo && currentUser.uid) {
    return currentUser.uid;
  }
  const tabId = getTabSessionId();
  if (!roomId || isTabRoomCreator(roomId)) {
    return `demo-owner_${tabId}-uid`;
  }
  return `demo-collab_${tabId}-uid`;
};

const parseJsonResponse = async (res, fallbackError) => {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (res.status === 404) {
      throw new Error('Backend API route not found (404). Restart your backend server to load the latest changes.');
    }
    throw new Error(`${fallbackError} (HTTP ${res.status})`);
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || fallbackError);
  }
  return data;
};

// 1. Create a new collaboration room / workspace
export const createRoomAPI = async ({ name, language_id, linkAccess, idToken }) => {
  const headers = { 'Content-Type': 'application/json' };
  if (idToken) headers['Authorization'] = `Bearer ${idToken}`;

  const res = await fetch(`${BACKEND_URL}/api/rooms`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: name || 'CodeHive Workspace',
      language_id: Number(language_id) || 63,
      linkAccess: linkAccess || 'editor',
    }),
  });

  const data = await parseJsonResponse(res, 'Failed to create room.');
  return data.room;
};

// 1a. Create a pre-populated sample workspace with runnable multi-language files
export const createSampleWorkspaceAPI = async (idToken) => {
  const headers = { 'Content-Type': 'application/json' };
  if (idToken) headers['Authorization'] = `Bearer ${idToken}`;

  const res = await fetch(`${BACKEND_URL}/api/rooms/sample`, {
    method: 'POST',
    headers,
  });

  const data = await parseJsonResponse(res, 'Failed to create sample workspace.');
  return data.room;
};

// 1b. List all workspaces belonging to or shared with the current user
export const listRoomsAPI = async (idToken) => {
  const headers = { 'Content-Type': 'application/json' };
  if (idToken) headers['Authorization'] = `Bearer ${idToken}`;

  const res = await fetch(`${BACKEND_URL}/api/rooms`, { headers });
  const data = await parseJsonResponse(res, 'Failed to load workspaces.');
  return data.rooms || [];
};

// 1c. Rename or update workspace metadata (owner only)
export const updateRoomAPI = async (roomId, updates, idToken) => {
  const headers = { 'Content-Type': 'application/json' };
  if (idToken) headers['Authorization'] = `Bearer ${idToken}`;

  const res = await fetch(`${BACKEND_URL}/api/rooms/${roomId}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(updates),
  });

  const data = await parseJsonResponse(res, 'Failed to update workspace.');
  return data.room;
};

// 1d. Delete workspace (owner only)
export const deleteRoomAPI = async (roomId, idToken) => {
  const headers = { 'Content-Type': 'application/json' };
  if (idToken) headers['Authorization'] = `Bearer ${idToken}`;

  const res = await fetch(`${BACKEND_URL}/api/rooms/${roomId}`, {
    method: 'DELETE',
    headers,
  });

  return await parseJsonResponse(res, 'Failed to delete workspace.');
};

// 2. Fetch room details
export const getRoomAPI = async (roomId, idToken) => {
  const headers = { 'Content-Type': 'application/json' };
  if (idToken) headers['Authorization'] = `Bearer ${idToken}`;

  const res = await fetch(`${BACKEND_URL}/api/rooms/${roomId}`, {
    headers,
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Room not found.');
  }
  return data.room;
};

// 3. Request 60-second single-use ticket for WebSocket authentication
export const getRoomTicketAPI = async (roomId, idToken) => {
  const headers = { 'Content-Type': 'application/json' };
  if (idToken) headers['Authorization'] = `Bearer ${idToken}`;

  const res = await fetch(`${BACKEND_URL}/api/rooms/${roomId}/ticket`, {
    method: 'POST',
    headers,
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to obtain room ticket.');
  }
  return data;
};

// Curated peer colors for collaborator cursors and badges
const PEER_COLORS = ['#6366f1', '#06b6d4', '#ec4899', '#10b981', '#f59e0b', '#0284c7'];

export const getUserColor = (identifier) => {
  if (!identifier) return PEER_COLORS[0];
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = (hash << 5) - hash + identifier.charCodeAt(i);
    hash |= 0;
  }
  return PEER_COLORS[Math.abs(hash) % PEER_COLORS.length];
};

export const getRandomColor = () => {
  return PEER_COLORS[Math.floor(Math.random() * PEER_COLORS.length)];
};

// 4. Initialize Hocuspocus Real-time Collaboration Provider
export const setupHocuspocusCollab = ({
  roomId,
  ticket,
  getToken,
  user,
  role,
  onStatusChange,
  onSynced,
  onPeersChange,
}) => {
  const ydoc = new Y.Doc();
  let initialTicket = ticket || null;

  const resolveToken = async () => {
    if (initialTicket) {
      const t = initialTicket;
      initialTicket = null;
      return t;
    }
    if (typeof getToken === 'function') {
      return await getToken();
    }
    return ticket || '';
  };

  const provider = new HocuspocusProvider({
    url: WS_URL,
    name: roomId,
    token: resolveToken,
    document: ydoc,

    onStatus: ({ status }) => {
      // status: 'connecting' | 'connected' | 'disconnected'
      if (onStatusChange) {
        onStatusChange(status);
      }
    },

    onSynced: ({ state }) => {
      if (onSynced) {
        onSynced(state);
      }
    },

    onAwarenessUpdate: () => {
      if (onPeersChange) {
        const localClientId = provider.awareness.clientID;
        const states = Array.from(provider.awareness.getStates().entries());

        const rawPeers = states
          .map(([clientId, state]) => {
            if (!state || !state.user) return null;
            return {
              id: clientId,
              isSelf: clientId === localClientId,
              ...state.user,
              photoURL: state.user.photoURL || null,
              uid: state.user.uid || null,
              activeFile: state.activeFile || state.user.activeFile || 'main',
              connectedAt: state.user.connectedAt || 0,
            };
          })
          .filter(Boolean);

        // Deduplicate peers by unique user identity (uid, email, photoURL, or base name)
        // This prevents duplicate icons when a user reconnects, refreshes, or has multiple tabs
        const userMap = new Map();
        for (const peer of rawPeers) {
          const userKey =
            peer.uid ||
            peer.email ||
            peer.photoURL ||
            (peer.name ? peer.name.replace(/\s*\([^)]*\)$/, '').trim() : String(peer.id));

          if (!userMap.has(userKey)) {
            userMap.set(userKey, peer);
          } else {
            const existing = userMap.get(userKey);
            // Always prefer the active local tab if it represents the current user
            if (peer.isSelf) {
              userMap.set(userKey, peer);
            } else if (
              !existing.isSelf &&
              ((peer.connectedAt || 0) >= (existing.connectedAt || 0) || peer.id > existing.id)
            ) {
              userMap.set(userKey, peer);
            }
          }
        }

        const peers = Array.from(userMap.values());
        onPeersChange(peers);
      }
    },
  });

  // Set user awareness presence (name, color, role)
  const tabId = getTabSessionId();
  const userIdentifier = user?.uid || user?.email || user?.displayName || user?.photoURL || tabId;
  const peerColor = getUserColor(userIdentifier);
  const isOwner = role === 'owner';
  const roleLabel = isOwner ? 'Owner' : (role === 'viewer' ? 'Viewer' : 'Collaborator');
  const baseName = user?.displayName || user?.name || (user?.email ? user.email.split('@')[0] : null);
  const defaultDisplayName = baseName
    ? `${baseName} (${roleLabel})`
    : (isOwner ? 'Room Owner' : `Collaborator ${tabId.slice(0, 4).toUpperCase()}`);

  const now = Date.now();
  provider.setAwarenessField('user', {
    name: defaultDisplayName,
    email: user?.email || '',
    photoURL: user?.photoURL || null,
    uid: user?.uid || null,
    color: peerColor,
    role: role || 'editor',
    connectedAt: now,
  });

  // Clean awareness immediately when user navigates away or reloads
  const handleBeforeUnload = () => {
    try {
      provider.setAwarenessField('user', null);
      if (provider.awareness) {
        provider.awareness.setLocalState(null);
      }
    } catch (_) {}
  };
  window.addEventListener('beforeunload', handleBeforeUnload);

  const ytext = ydoc.getText('code');
  const ymeta = ydoc.getMap('meta');
  const filesMap = ydoc.getMap('files');

  return {
    ydoc,
    provider,
    ytext,
    ymeta,
    filesMap,
    destroy: () => {
      try {
        window.removeEventListener('beforeunload', handleBeforeUnload);
        provider.setAwarenessField('user', null);
        if (provider.awareness) {
          provider.awareness.setLocalState(null);
        }
      } catch (_) {}
      provider.destroy();
      ydoc.destroy();
    },
  };
};
