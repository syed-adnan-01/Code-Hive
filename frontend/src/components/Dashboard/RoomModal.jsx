import React, { useState, useEffect } from 'react';
import { SUPPORTED_LANGUAGES, getLanguageById } from '../../config/languages';
import {
  FolderKanban,
  Plus,
  LogIn,
  X,
  Lock,
  Globe,
  Sparkles,
  Trash2,
  Edit2,
  Check,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

const formatRelativeTime = (isoString) => {
  if (!isoString) return '';
  const ts = new Date(isoString).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
};

export const RoomModal = ({
  isOpen,
  onClose,
  onCreateRoom,
  onCreateSampleWorkspace,
  onJoinRoom,
  loading,
  workspaces = [],
  workspacesLoading = false,
  workspacesError = '',
  currentRoomId = null,
  onRefreshWorkspaces,
  onRenameWorkspace,
  onDeleteWorkspace,
}) => {
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState('list'); // 'list' | 'create' | 'join'
  const [roomName, setRoomName] = useState('');
  const [selectedLanguageId, setSelectedLanguageId] = useState(63);
  const [linkAccess, setLinkAccess] = useState('editor'); // 'editor' | 'viewer'
  const [joinRoomId, setJoinRoomId] = useState('');
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [rowBusyId, setRowBusyId] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setError('');
      setEditingId(null);
      setConfirmDeleteId(null);
      setActiveTab('list');
      if (onRefreshWorkspaces) onRefreshWorkspaces();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await onCreateRoom({
        name: roomName.trim() || 'Untitled Workspace',
        language_id: selectedLanguageId,
        linkAccess,
      });
      setRoomName('');
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    setError('');
    let id = joinRoomId.trim();
    if (!id) {
      setError('Please provide a Workspace ID or link.');
      return;
    }
    if (id.includes('room=')) {
      id = id.split('room=')[1].split('&')[0];
    } else if (id.includes('/')) {
      id = id.split('/').pop();
    }

    try {
      await onJoinRoom(id);
      setJoinRoomId('');
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleOpenWorkspace = async (roomId) => {
    setError('');
    try {
      await onJoinRoom(roomId);
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveRename = async (roomId, e) => {
    e.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed || !onRenameWorkspace) {
      setEditingId(null);
      return;
    }
    setRowBusyId(roomId);
    setError('');
    try {
      await onRenameWorkspace(roomId, trimmed);
      setEditingId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setRowBusyId(null);
    }
  };

  const handleConfirmDelete = async (roomId) => {
    if (!onDeleteWorkspace) return;
    setRowBusyId(roomId);
    setError('');
    try {
      await onDeleteWorkspace(roomId);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setRowBusyId(null);
    }
  };

  return (
    <div className="room-modal-backdrop" onClick={onClose}>
      <div className={`room-modal-card ${isDark ? 'dark' : 'light'}`} onClick={(e) => e.stopPropagation()}>
        <div className="room-modal-header">
          <div className="header-icon-box">
            <FolderKanban size={20} />
          </div>
          <div className="header-title-box">
            <h3 className="room-modal-title">Workspaces & Rooms</h3>
            <p className="room-modal-subtitle">Separate projects with independent files and real-time sync</p>
          </div>
          <button className="btn-close-modal" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="modal-tab-switcher">
          <button
            type="button"
            className={`modal-tab-btn ${activeTab === 'list' ? 'active' : ''}`}
            onClick={() => { setActiveTab('list'); setError(''); }}
          >
            <FolderKanban size={14} />
            <span>My Workspaces</span>
          </button>
          <button
            type="button"
            className={`modal-tab-btn ${activeTab === 'create' ? 'active' : ''}`}
            onClick={() => { setActiveTab('create'); setError(''); }}
          >
            <Plus size={14} />
            <span>New</span>
          </button>
          <button
            type="button"
            className={`modal-tab-btn ${activeTab === 'join' ? 'active' : ''}`}
            onClick={() => { setActiveTab('join'); setError(''); }}
          >
            <LogIn size={14} />
            <span>Join</span>
          </button>
        </div>

        {(error || workspacesError) && (
          <div className="room-modal-error">
            <span>{error || workspacesError}</span>
          </div>
        )}

        {activeTab === 'list' && (
          <div className="workspace-list-panel">
            <div className="workspace-list-toolbar">
              <span className="workspace-count-label font-code">
                {workspaces.length} saved workspace{workspaces.length === 1 ? '' : 's'}
              </span>
              <div className="workspace-toolbar-btns">
                {onCreateSampleWorkspace && (
                  <button
                    type="button"
                    className="btn-refresh-workspaces"
                    onClick={async () => {
                      setError('');
                      try {
                        await onCreateSampleWorkspace();
                        onClose();
                      } catch (err) {
                        setError(err.message);
                      }
                    }}
                    disabled={loading}
                    title="Create a new sample workspace with runnable code"
                  >
                    <Sparkles size={13} />
                    <span>Add Sample</span>
                  </button>
                )}
                {onRefreshWorkspaces && (
                  <button
                    type="button"
                    className="btn-refresh-workspaces"
                    onClick={onRefreshWorkspaces}
                    disabled={workspacesLoading}
                    title="Refresh workspaces"
                  >
                    <RefreshCw size={13} className={workspacesLoading ? 'spin-icon' : ''} />
                    <span>Refresh</span>
                  </button>
                )}
              </div>
            </div>

            {workspacesLoading && workspaces.length === 0 ? (
              <div className="workspace-empty-state">Loading workspaces...</div>
            ) : workspaces.length === 0 ? (
              <div className="workspace-empty-state">
                <p>No saved workspaces yet.</p>
                <div className="workspace-empty-actions">
                  <button
                    type="button"
                    className="btn-modal-primary"
                    onClick={() => setActiveTab('create')}
                  >
                    <Plus size={15} />
                    <span>Create Workspace</span>
                  </button>
                  {onCreateSampleWorkspace && (
                    <button
                      type="button"
                      className="btn-refresh-workspaces"
                      onClick={async () => {
                        setError('');
                        try {
                          await onCreateSampleWorkspace();
                          onClose();
                        } catch (err) {
                          setError(err.message);
                        }
                      }}
                      disabled={loading}
                    >
                      <Sparkles size={14} />
                      <span>Try Sample Workspace</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="workspace-items-scroll">
                {workspaces.map((ws) => {
                  const isCurrent = ws.id === currentRoomId;
                  const isOwner = ws.userRole === 'owner';
                  const lang = getLanguageById(ws.language_id);
                  const isEditing = editingId === ws.id;
                  const isDeleting = confirmDeleteId === ws.id;
                  const isBusy = rowBusyId === ws.id;

                  return (
                    <div
                      key={ws.id}
                      className={`workspace-item-card ${isCurrent ? 'current' : ''}`}
                    >
                      {isEditing ? (
                        <form
                          className="workspace-rename-form"
                          onSubmit={(e) => handleSaveRename(ws.id, e)}
                        >
                          <input
                            type="text"
                            className="form-input workspace-rename-input"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            maxLength={80}
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="ws-icon-btn confirm"
                            disabled={isBusy}
                            title="Save name"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            className="ws-icon-btn"
                            onClick={() => setEditingId(null)}
                            title="Cancel"
                          >
                            <X size={14} />
                          </button>
                        </form>
                      ) : (
                        <div className="workspace-item-main">
                          <div className="workspace-item-info">
                            <div className="workspace-name-row">
                              <span
                                className="ws-lang-dot"
                                style={{ backgroundColor: lang.badgeColor }}
                                title={lang.name}
                              />
                              <span className="workspace-item-name">{ws.name}</span>
                              {isCurrent && <span className="ws-active-tag font-code">ACTIVE</span>}
                            </div>
                            <div className="workspace-meta-row font-code">
                              <span>#{ws.id}</span>
                              <span>·</span>
                              <span>{ws.userRole || 'editor'}</span>
                              {ws.lastActiveAt && (
                                <>
                                  <span>·</span>
                                  <span>{formatRelativeTime(ws.lastActiveAt)}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="workspace-item-actions">
                            {isOwner && !isDeleting && (
                              <>
                                <button
                                  type="button"
                                  className="ws-icon-btn"
                                  onClick={() => {
                                    setEditingId(ws.id);
                                    setEditName(ws.name);
                                    setConfirmDeleteId(null);
                                  }}
                                  title="Rename workspace"
                                  disabled={isBusy}
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="ws-icon-btn danger"
                                  onClick={() => setConfirmDeleteId(ws.id)}
                                  title="Delete workspace"
                                  disabled={isBusy}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                            {!isCurrent && !isDeleting && (
                              <button
                                type="button"
                                className="btn-ws-open"
                                onClick={() => handleOpenWorkspace(ws.id)}
                                disabled={loading || isBusy}
                              >
                                <span>Open</span>
                                <ArrowRight size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {isDeleting && (
                        <div className="ws-delete-confirm-bar">
                          <span>Delete "{ws.name}" permanently?</span>
                          <div className="ws-delete-confirm-btns">
                            <button
                              type="button"
                              className="btn-ws-delete-yes"
                              onClick={() => handleConfirmDelete(ws.id)}
                              disabled={isBusy}
                            >
                              {isBusy ? 'Deleting...' : 'Delete'}
                            </button>
                            <button
                              type="button"
                              className="btn-ws-delete-no"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={isBusy}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'create' && (
          <form onSubmit={handleCreateSubmit} className="room-form">
            <div className="form-group">
              <label className="form-label">Workspace Name</label>
              <input
                type="text"
                className="form-input"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="e.g. Portfolio App, DSA Practice, API Server"
                maxLength={80}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Primary Programming Language</label>
              <select
                className="form-select font-code"
                value={selectedLanguageId}
                onChange={(e) => setSelectedLanguageId(Number(e.target.value))}
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Link Access Permissions</label>
              <div className="access-options">
                <label className={`access-option ${linkAccess === 'editor' ? 'selected' : ''}`}>
                  <input
                    type="radio"
                    name="linkAccess"
                    value="editor"
                    checked={linkAccess === 'editor'}
                    onChange={() => setLinkAccess('editor')}
                  />
                  <Globe size={18} className="access-icon-editor" />
                  <div>
                    <div className="option-title">Editor (Collaborative)</div>
                    <div className="option-desc">Anyone with link can write and run code</div>
                  </div>
                </label>

                <label className={`access-option ${linkAccess === 'viewer' ? 'selected' : ''}`}>
                  <input
                    type="radio"
                    name="linkAccess"
                    value="viewer"
                    checked={linkAccess === 'viewer'}
                    onChange={() => setLinkAccess('viewer')}
                  />
                  <Lock size={18} className="access-icon-viewer" />
                  <div>
                    <div className="option-title">Viewer (Read-Only)</div>
                    <div className="option-desc">Anyone with link can watch live typing without edit access</div>
                  </div>
                </label>
              </div>
            </div>

            <button type="submit" className="btn-modal-primary" disabled={loading}>
              <Sparkles size={16} />
              <span>{loading ? 'Creating Workspace...' : 'Create & Open Workspace'}</span>
            </button>
          </form>
        )}

        {activeTab === 'join' && (
          <form onSubmit={handleJoinSubmit} className="room-form">
            <div className="form-group">
              <label className="form-label">Workspace ID or Invitation URL</label>
              <input
                type="text"
                className="form-input font-code"
                value={joinRoomId}
                onChange={(e) => setJoinRoomId(e.target.value)}
                placeholder="e.g. hive-a1b2c3d4"
                required
              />
              <span className="form-hint">Enter the Hive ID or paste the link shared by your teammate.</span>
            </div>

            <button type="submit" className="btn-modal-primary" disabled={loading}>
              <LogIn size={16} />
              <span>{loading ? 'Opening Workspace...' : 'Connect to Workspace'}</span>
            </button>
          </form>
        )}
      </div>

      <style>{`
        .room-modal-backdrop {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          background: rgba(15, 23, 42, 0.45);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 20000 !important;
          animation: modalFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }
        @keyframes modalFadeIn {
          from { opacity: 0; transform: scale(0.97); }
          to   { opacity: 1; transform: scale(1); }
        }
        .room-modal-card {
          width: 92%;
          max-width: 560px;
          max-height: 90vh;
          overflow-y: auto;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 24px;
          padding: clamp(16px, 3vw, 28px);
          box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.18), 0 0 0 1px rgba(0, 0, 0, 0.04);
        }
        .room-modal-header {
          display: flex;
          align-items: center;
          gap: 14px;
          margin-bottom: 20px;
        }
        .header-icon-box {
          width: 44px;
          height: 44px;
          border-radius: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #e0e7ff;
          color: #6366f1;
          flex-shrink: 0;
        }
        .header-title-box { flex: 1; }
        .room-modal-title {
          font-family: 'Outfit', sans-serif;
          font-size: 1.35rem;
          color: #111827;
          font-weight: 800;
          letter-spacing: -0.02em;
          margin: 0;
        }
        .room-modal-subtitle {
          font-size: 0.84rem;
          color: #64748b;
          margin: 2px 0 0 0;
        }
        .btn-close-modal {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          color: #64748b;
          cursor: pointer;
          width: 32px;
          height: 32px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.15s ease;
        }
        .btn-close-modal:hover {
          color: #111827;
          background: #f1f5f9;
          transform: rotate(90deg);
        }
        .modal-tab-switcher {
          display: flex;
          gap: 6px;
          background: #f1f5f9;
          padding: 4px;
          border-radius: 50px;
          margin-bottom: 20px;
          border: 1px solid #e2e8f0;
        }
        .modal-tab-btn {
          flex: 1;
          background: transparent;
          border: none;
          color: #64748b;
          padding: 9px 12px;
          border-radius: 50px;
          font-size: 0.84rem;
          font-weight: 600;
          font-family: 'Outfit', sans-serif;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          transition: all 0.18s ease;
        }
        .modal-tab-btn.active {
          background: #ffffff;
          color: #111827;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
          font-weight: 700;
        }
        .room-modal-error {
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #dc2626;
          padding: 10px 14px;
          border-radius: 12px;
          font-size: 0.84rem;
          font-weight: 500;
          margin-bottom: 16px;
        }

        /* Workspace list panel */
        .workspace-list-panel {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .workspace-list-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .workspace-toolbar-btns {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .workspace-empty-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
          justify-content: center;
        }
        .workspace-count-label {
          font-size: 0.76rem;
          color: #64748b;
        }
        .btn-refresh-workspaces {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          background: transparent;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          padding: 4px 10px;
          font-size: 0.76rem;
          color: #475569;
          cursor: pointer;
        }
        .btn-refresh-workspaces:hover:not(:disabled) {
          background: #f1f5f9;
          color: #0f172a;
        }
        @keyframes spin360 {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin-icon {
          animation: spin360 0.8s linear infinite;
        }
        .workspace-empty-state {
          text-align: center;
          padding: 28px 16px;
          color: #64748b;
          font-size: 0.88rem;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
        }
        .workspace-items-scroll {
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-height: 330px;
          overflow-y: auto;
          padding-right: 2px;
        }
        .workspace-item-card {
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          padding: 12px 14px;
          background: #f8fafc;
          display: flex;
          flex-direction: column;
          gap: 8px;
          transition: border-color 0.15s ease, background 0.15s ease;
        }
        .workspace-item-card.current {
          border-color: #6366f1;
          background: #eef2ff;
        }
        .workspace-item-main {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .workspace-item-info {
          min-width: 0;
          flex: 1;
        }
        .workspace-name-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .ws-lang-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          flex-shrink: 0;
        }
        .workspace-item-name {
          font-family: 'Outfit', sans-serif;
          font-weight: 700;
          font-size: 0.94rem;
          color: #0f172a;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ws-active-tag {
          font-size: 0.62rem;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 999px;
          background: #6366f1;
          color: #ffffff;
          flex-shrink: 0;
        }
        .workspace-meta-row {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.72rem;
          color: #64748b;
          margin-top: 3px;
        }
        .workspace-item-actions {
          display: flex;
          align-items: center;
          gap: 5px;
          flex-shrink: 0;
        }
        .ws-icon-btn {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: 1px solid #e2e8f0;
          background: #ffffff;
          color: #475569;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .ws-icon-btn:hover:not(:disabled) {
          background: #f1f5f9;
          color: #0f172a;
        }
        .ws-icon-btn.danger:hover:not(:disabled) {
          background: #fee2e2;
          border-color: #fca5a5;
          color: #dc2626;
        }
        .ws-icon-btn.confirm {
          background: #ecfdf5;
          border-color: #a7f3d0;
          color: #059669;
        }
        .btn-ws-open {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          border: none;
          border-radius: 8px;
          padding: 6px 12px;
          background: #111827;
          color: #ffffff;
          font-size: 0.78rem;
          font-weight: 600;
          font-family: 'Outfit', sans-serif;
          cursor: pointer;
          transition: background 0.15s ease;
        }
        .btn-ws-open:hover:not(:disabled) {
          background: #6366f1;
        }
        .workspace-rename-form {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .workspace-rename-input {
          flex: 1;
          padding: 6px 10px;
          font-size: 0.85rem;
        }
        .ws-delete-confirm-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding-top: 8px;
          border-top: 1px solid #fecaca;
          font-size: 0.78rem;
          color: #b91c1c;
        }
        .ws-delete-confirm-btns {
          display: flex;
          gap: 6px;
        }
        .btn-ws-delete-yes {
          border: none;
          background: #dc2626;
          color: #ffffff;
          padding: 4px 10px;
          border-radius: 6px;
          font-size: 0.74rem;
          font-weight: 600;
          cursor: pointer;
        }
        .btn-ws-delete-no {
          border: 1px solid #cbd5e1;
          background: transparent;
          color: #475569;
          padding: 4px 10px;
          border-radius: 6px;
          font-size: 0.74rem;
          cursor: pointer;
        }

        .room-form {
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        .form-group {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .form-label {
          font-size: 0.82rem;
          font-weight: 700;
          color: #374151;
          font-family: 'Outfit', sans-serif;
          letter-spacing: 0.02em;
        }
        .form-input, .form-select {
          background: #ffffff;
          border: 1.5px solid #e2e8f0;
          color: #111827;
          padding: 10px 14px;
          border-radius: 12px;
          font-size: 0.9rem;
          outline: none;
          transition: all 0.18s ease;
          font-family: inherit;
        }
        .form-input:focus, .form-select:focus {
          border-color: #6366f1;
          box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.12);
        }
        .form-hint {
          font-size: 0.74rem;
          color: #64748b;
          margin-top: 2px;
        }
        .access-options {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .access-option {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 16px;
          border-radius: 14px;
          background: #f8fafc;
          border: 1.5px solid #e2e8f0;
          cursor: pointer;
          transition: all 0.18s ease;
        }
        .access-option:hover {
          border-color: #cbd5e1;
          background: #f1f5f9;
        }
        .access-option.selected {
          background: #eff6ff;
          border-color: #6366f1;
          box-shadow: 0 0 0 1px #6366f1;
        }
        .access-option input { display: none; }
        .access-icon-editor { color: #6366f1; }
        .access-icon-viewer { color: #f59e0b; }
        .option-title {
          font-size: 0.88rem;
          font-weight: 700;
          color: #111827;
          font-family: 'Outfit', sans-serif;
        }
        .option-desc {
          font-size: 0.76rem;
          color: #64748b;
          margin-top: 2px;
        }
        .btn-modal-primary {
          background: #111827;
          border: none;
          color: #ffffff;
          padding: 12px 18px;
          border-radius: 50px;
          font-size: 0.9rem;
          font-weight: 700;
          font-family: 'Outfit', sans-serif;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          box-shadow: 0 4px 14px rgba(17, 24, 39, 0.18);
          transition: all 0.2s ease;
          margin-top: 6px;
        }
        .btn-modal-primary:hover:not(:disabled) {
          background: #6366f1;
          transform: translateY(-1px);
          box-shadow: 0 6px 20px rgba(99, 102, 241, 0.3);
        }
        .btn-modal-primary:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        /* ── Dark Mode ── */
        .room-modal-card.dark {
          background: #252526;
          border-color: #333333;
          color: #cccccc;
          box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255, 255, 255, 0.05);
        }
        .room-modal-card.dark .room-modal-title,
        .room-modal-card.dark .workspace-item-name,
        .room-modal-card.dark .option-title { color: #f8fafc; }
        .room-modal-card.dark .room-modal-subtitle,
        .room-modal-card.dark .workspace-count-label,
        .room-modal-card.dark .workspace-meta-row,
        .room-modal-card.dark .form-hint,
        .room-modal-card.dark .option-desc { color: #94a3b8; }
        .room-modal-card.dark .btn-close-modal,
        .room-modal-card.dark .ws-icon-btn {
          background: #1e1e1e;
          border-color: #3a3a3d;
          color: #94a3b8;
        }
        .room-modal-card.dark .btn-close-modal:hover,
        .room-modal-card.dark .ws-icon-btn:hover:not(:disabled) {
          color: #ffffff;
          background: #2d2d30;
        }
        .room-modal-card.dark .ws-icon-btn.danger:hover:not(:disabled) {
          background: rgba(239, 68, 68, 0.2);
          border-color: rgba(239, 68, 68, 0.45);
          color: #fca5a5;
        }
        .room-modal-card.dark .btn-refresh-workspaces {
          border-color: #3a3a3d;
          color: #cbd5e1;
        }
        .room-modal-card.dark .btn-refresh-workspaces:hover:not(:disabled) {
          background: #2d2d30;
          color: #ffffff;
        }
        .room-modal-card.dark .workspace-item-card {
          background: #1e1e1e;
          border-color: #333333;
        }
        .room-modal-card.dark .workspace-item-card.current {
          border-color: #007acc;
          background: rgba(0, 122, 204, 0.14);
        }
        .room-modal-card.dark .ws-delete-confirm-bar {
          border-top-color: rgba(239, 68, 68, 0.35);
          color: #fca5a5;
        }
        .room-modal-card.dark .btn-ws-delete-no {
          border-color: #3a3a3d;
          color: #cbd5e1;
        }
        .room-modal-card.dark .modal-tab-switcher {
          background: #1e1e1e;
          border-color: #333333;
        }
        .room-modal-card.dark .modal-tab-btn { color: #858585; }
        .room-modal-card.dark .modal-tab-btn.active {
          background: #252526;
          color: #007acc;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
        }
        .room-modal-card.dark .form-label { color: #cccccc; }
        .room-modal-card.dark .form-input,
        .room-modal-card.dark .form-select {
          background: #1e1e1e;
          border-color: #333333;
          color: #f8fafc;
        }
        .room-modal-card.dark .form-input:focus,
        .room-modal-card.dark .form-select:focus {
          border-color: #007acc;
          box-shadow: 0 0 0 3px rgba(0, 122, 204, 0.25);
        }
        .room-modal-card.dark .access-option {
          background: #1e1e1e;
          border-color: #333333;
        }
        .room-modal-card.dark .access-option.selected {
          border-color: #007acc;
          background: rgba(0, 122, 204, 0.15);
        }
        .room-modal-card.dark .btn-modal-primary,
        .room-modal-card.dark .btn-ws-open {
          background: #6366f1;
          color: #ffffff;
        }
        .room-modal-card.dark .btn-modal-primary:hover:not(:disabled),
        .room-modal-card.dark .btn-ws-open:hover:not(:disabled) {
          background: #4f46e5;
        }
      `}</style>
    </div>
  );
};
