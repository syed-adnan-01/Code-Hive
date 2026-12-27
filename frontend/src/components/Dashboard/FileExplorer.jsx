import React, { useState, useRef } from 'react';
import JSZip from 'jszip';
import {
  FileCode,
  FileText,
  Folder,
  FolderOpen,
  FolderUp,
  FolderKanban,
  Plus,
  RefreshCw,
  Trash2,
  ChevronDown,
  ChevronRight,
  FileJson,
  Code2,
  Edit2,
  Upload,
  Download,
  Archive,
  Check,
  X,
  AlertCircle,
  FileCheck
} from 'lucide-react';
import { getLanguageByFilename, getLanguageById } from '../../config/languages';
import { useTheme } from '../../context/ThemeContext';

const MAX_FILES = 150;
const MAX_FILE_SIZE_BYTES = 250 * 1024; // 250 KB
const MAX_TOTAL_WORKSPACE_BYTES = 3 * 1024 * 1024; // 3 MB
const MAX_PATH_LENGTH = 200;

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.output',
  'coverage',
  '__pycache__',
  '.venv',
  'venv',
  '.pytest_cache',
  '.idea',
  '.vscode',
  'target',
  'vendor',
  '.cache',
]);

const IGNORED_FILES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  '.env.test',
  '.ds_store',
  'thumbs.db',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
]);

const ALLOWED_SPECIAL_FILES = new Set([
  '.gitignore',
  '.editorconfig',
  '.prettierrc',
  '.eslintrc',
  '.env.example',
  'dockerfile',
  'makefile',
  'license',
  'readme',
]);

const ALLOWED_TEXT_EXTENSIONS = new Set([
  'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx',
  'py', 'cpp', 'cc', 'cxx', 'c', 'h', 'hpp',
  'java', 'go', 'rs', 'json', 'css', 'scss', 'less',
  'html', 'htm', 'xml', 'svg', 'md', 'txt',
  'yml', 'yaml', 'toml', 'ini', 'sh', 'bat', 'ps1',
  'sql', 'graphql', 'gql', 'prisma', 'csv', 'cfg',
]);

const getByteLength = (str = '') => new TextEncoder().encode(str).length;

const getBaseName = (filePath = '') => filePath.split('/').pop() || filePath;

const validateRelativePath = (rawPath) => {
  const trimmed = (rawPath || '').trim();
  if (!trimmed) return { valid: false, error: 'File path cannot be empty.' };
  if (trimmed.length > MAX_PATH_LENGTH) {
    return { valid: false, error: `File path exceeds maximum length of ${MAX_PATH_LENGTH} characters.` };
  }
  if (trimmed.includes('\\') || trimmed.startsWith('/') || trimmed.endsWith('/')) {
    return { valid: false, error: 'Path cannot contain backslashes or start/end with "/".' };
  }
  const segments = trimmed.split('/');
  for (const seg of segments) {
    if (!seg) return { valid: false, error: 'Path cannot contain "//".' };
    if (seg === '.' || seg === '..' || seg.includes('..')) {
      return { valid: false, error: 'Invalid path format (cannot contain ".." or ".").' };
    }
    if (seg.endsWith('.')) {
      return { valid: false, error: 'Path segments cannot end with a dot.' };
    }
    if (!/^[a-zA-Z0-9_.-]+$/.test(seg)) {
      return { valid: false, error: 'Path may only contain letters, numbers, dots, dashes, underscores, and "/".' };
    }
  }
  return { valid: true, path: trimmed };
};

const sanitizeRelativePath = (rawPath) => {
  const normalized = (rawPath || '').replace(/\\/g, '/');
  const rawSegments = normalized.split('/').filter(Boolean);
  const cleanSegments = rawSegments
    .map((seg) => seg.replace(/[^a-zA-Z0-9_.-]/g, '_').replace(/\.+$/, ''))
    .filter((seg) => seg && seg !== '.' && seg !== '..' && !seg.includes('..'));

  if (cleanSegments.length === 0) return null;
  const joined = cleanSegments.join('/');
  if (joined.length > MAX_PATH_LENGTH) return null;
  return joined;
};

const isAllowedTextFile = (relativePath) => {
  const segments = relativePath.replace(/\\/g, '/').split('/').filter(Boolean);
  if (segments.length === 0) return false;

  // Skip ignored directories anywhere in the path
  for (let i = 0; i < segments.length - 1; i++) {
    if (IGNORED_DIRS.has(segments[i].toLowerCase())) return false;
  }

  const fileName = segments[segments.length - 1].toLowerCase();
  if (IGNORED_FILES.has(fileName) || fileName.endsWith('.secret.json')) return false;
  if (ALLOWED_SPECIAL_FILES.has(fileName)) return true;

  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx === -1) return false;
  const ext = fileName.slice(dotIdx + 1);
  return ALLOWED_TEXT_EXTENSIONS.has(ext);
};

const readFileAsText = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = typeof event.target?.result === 'string' ? event.target.result : '';
      // Reject binary content containing null bytes
      if (content.includes('\0')) {
        reject(new Error('BINARY'));
        return;
      }
      resolve(content);
    };
    reader.onerror = () => reject(new Error('READ_ERROR'));
    reader.readAsText(file);
  });

const dedupePath = (candidatePath, existingLowerSet) => {
  if (!existingLowerSet.has(candidatePath.toLowerCase())) return candidatePath;
  const slashIdx = candidatePath.lastIndexOf('/');
  const dir = slashIdx >= 0 ? candidatePath.slice(0, slashIdx + 1) : '';
  const base = slashIdx >= 0 ? candidatePath.slice(slashIdx + 1) : candidatePath;
  const dotIdx = base.lastIndexOf('.');
  const stem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
  const ext = dotIdx > 0 ? base.slice(dotIdx) : '';

  let counter = 1;
  let nextCandidate = `${dir}${stem}_${counter}${ext}`;
  while (existingLowerSet.has(nextCandidate.toLowerCase())) {
    counter++;
    nextCandidate = `${dir}${stem}_${counter}${ext}`;
  }
  return nextCandidate;
};

const buildFileTree = (fileList) => {
  const root = { path: '', name: 'workspace', folders: new Map(), files: [] };

  for (const file of fileList) {
    const parts = (file.name || '').split('/').filter(Boolean);
    if (parts.length === 0) continue;

    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const folderName = parts[i];
      const folderPath = node.path ? `${node.path}/${folderName}` : folderName;
      if (!node.folders.has(folderName)) {
        node.folders.set(folderName, {
          path: folderPath,
          name: folderName,
          folders: new Map(),
          files: [],
        });
      }
      node = node.folders.get(folderName);
    }

    node.files.push({
      ...file,
      baseName: parts[parts.length - 1],
    });
  }

  return root;
};

export const FileExplorer = ({
  files = {},
  activeFileId,
  workspaceName = 'workspace',
  workspaces = [],
  workspacesLoading = false,
  workspacesError = '',
  currentRoomId = null,
  onSwitchWorkspace,
  onCreateWorkspace,
  onRenameWorkspace,
  onDeleteWorkspace,
  onRefreshWorkspaces,
  onOpenWorkspaceModal,
  onSelectFile,
  onAddFile,
  onRenameFile,
  onDeleteFile,
  onUploadFile,
  onUploadFiles,
  onCreateWorkspaceWithFiles,
  isReadOnly = false,
}) => {
  const { isDark } = useTheme();
  const [isCreating, setIsCreating] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [isFolderExpanded, setIsFolderExpanded] = useState(true);
  const [isWorkspacesExpanded, setIsWorkspacesExpanded] = useState(true);
  const [isCreatingWs, setIsCreatingWs] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [renamingWsId, setRenamingWsId] = useState(null);
  const [renameWsValue, setRenameWsValue] = useState('');
  const [deleteWsConfirmId, setDeleteWsConfirmId] = useState(null);
  const [wsBusy, setWsBusy] = useState(false);
  const [collapsedFolders, setCollapsedFolders] = useState(() => new Set());
  const [explorerError, setExplorerError] = useState(null);
  const [explorerNotice, setExplorerNotice] = useState(null);
  const [pendingFolderImport, setPendingFolderImport] = useState(null);
  const [isZipping, setIsZipping] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  const fileList = Object.values(files);
  const fileCount = fileList.length;

  const showError = (msg) => {
    setExplorerNotice(null);
    setExplorerError(msg);
    setTimeout(() => setExplorerError(null), 5000);
  };

  const showNotice = (msg) => {
    setExplorerError(null);
    setExplorerNotice(msg);
    setTimeout(() => setExplorerNotice(null), 5000);
  };

  const toggleFolder = (folderPath) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  };

  const getFileIcon = (filename) => {
    if (!filename) return <FileText size={15} className="file-icon text-cyan" />;
    const lower = filename.toLowerCase();
    if (lower.endsWith('.jsx') || lower.endsWith('.tsx') || lower.endsWith('.js') || lower.endsWith('.ts')) {
      return <FileCode size={15} className="file-icon text-indigo" />;
    }
    if (lower.endsWith('.py')) {
      return <FileCode size={15} className="file-icon text-amber" />;
    }
    if (lower.endsWith('.cpp') || lower.endsWith('.cc') || lower.endsWith('.c') || lower.endsWith('.h')) {
      return <Code2 size={15} className="file-icon text-blue" />;
    }
    if (lower.endsWith('.java')) {
      return <FileCode size={15} className="file-icon text-red" />;
    }
    if (lower.endsWith('.go') || lower.endsWith('.rs')) {
      return <Code2 size={15} className="file-icon text-emerald" />;
    }
    if (lower.endsWith('.css') || lower.endsWith('.scss')) {
      return <Code2 size={15} className="file-icon text-pink" />;
    }
    if (lower.endsWith('.json')) {
      return <FileJson size={15} className="file-icon text-amber" />;
    }
    return <FileText size={15} className="file-icon text-cyan" />;
  };

  // 1. Create File Handler
  const handleCreateSubmit = (e) => {
    e.preventDefault();
    const trimmed = newFileName.trim();
    if (!trimmed) {
      setIsCreating(false);
      return;
    }

    if (fileCount >= MAX_FILES) {
      showError(`Room reached max limit of ${MAX_FILES} files.`);
      setIsCreating(false);
      return;
    }

    const check = validateRelativePath(trimmed);
    if (!check.valid) {
      showError(check.error);
      return;
    }

    let finalName = check.path;
    const baseName = getBaseName(finalName);
    if (!baseName.includes('.')) {
      finalName += '.js';
    }

    // Check duplicate
    const exists = fileList.some((f) => f.name.toLowerCase() === finalName.toLowerCase());
    if (exists) {
      showError(`A file named "${finalName}" already exists.`);
      return;
    }

    onAddFile(finalName);
    setNewFileName('');
    setIsCreating(false);
  };

  // 2. Rename File Handler
  const startRenaming = (file, e) => {
    e.stopPropagation();
    if (isReadOnly) return;
    setRenamingId(file.id);
    setRenameValue(file.name);
  };

  const submitRename = (fileId, e) => {
    if (e) e.preventDefault();
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }

    const check = validateRelativePath(trimmed);
    if (!check.valid) {
      showError(check.error);
      return;
    }

    let finalName = check.path;
    if (!getBaseName(finalName).includes('.')) {
      finalName += '.js';
    }

    const currentFile = files[fileId];
    if (currentFile && currentFile.name !== finalName) {
      const exists = fileList.some((f) => f.id !== fileId && f.name.toLowerCase() === finalName.toLowerCase());
      if (exists) {
        showError(`A file named "${finalName}" already exists.`);
        return;
      }
      onRenameFile(fileId, finalName);
    }

    setRenamingId(null);
  };

  // 3. Delete File Handler
  const handleDeleteClick = (fileId, e) => {
    e.stopPropagation();
    if (isReadOnly) return;
    if (fileCount <= 1) {
      showError('Workspace must have at least one file.');
      return;
    }
    setDeleteConfirmId(fileId);
  };

  const confirmDelete = (fileId, e) => {
    e.stopPropagation();
    onDeleteFile(fileId);
    setDeleteConfirmId(null);
  };

  // 4. Upload File(s) & Folder Handlers
  const handleUploadClick = () => {
    if (isReadOnly || isUploading) return;
    if (fileCount >= MAX_FILES) {
      showError(`Cannot upload: Room limit of ${MAX_FILES} files reached.`);
      return;
    }
    fileInputRef.current?.click();
  };

  const handleUploadFolderClick = () => {
    if (isUploading) return;
    folderInputRef.current?.click();
  };

  const detectPrimaryLanguageId = (entries) => {
    const counts = new Map();
    entries.forEach((entry) => {
      const lang = getLanguageByFilename(entry.name);
      if (lang) counts.set(lang.id, (counts.get(lang.id) || 0) + 1);
    });
    let bestId = 63;
    let bestCount = 0;
    for (const [id, count] of counts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestId = id;
      }
    }
    return bestId;
  };

  const parseFolderEntries = async (rawFiles) => {
    const firstRel = (rawFiles[0].webkitRelativePath || '').replace(/\\/g, '/');
    const folderName = firstRel.split('/')[0] || 'Imported Project';
    const allShareRoot =
      Boolean(folderName) &&
      rawFiles.every((f) =>
        (f.webkitRelativePath || '').replace(/\\/g, '/').startsWith(`${folderName}/`)
      );
    const commonPrefix = allShareRoot ? `${folderName}/` : '';

    const seenLower = new Set();
    let count = 0;
    let totalBytes = 0;
    const accepted = [];
    let skippedIgnored = 0;
    let skippedSize = 0;
    let skippedLimit = 0;
    let skippedInvalid = 0;

    for (const file of rawFiles) {
      let relPath = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
      if (commonPrefix && relPath.startsWith(commonPrefix)) {
        relPath = relPath.slice(commonPrefix.length);
      }

      if (!isAllowedTextFile(relPath)) {
        skippedIgnored++;
        continue;
      }
      if (count >= MAX_FILES) {
        skippedLimit++;
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        skippedSize++;
        continue;
      }
      const sanitized = sanitizeRelativePath(relPath);
      if (!sanitized) {
        skippedInvalid++;
        continue;
      }

      let content = '';
      try {
        content = await readFileAsText(file);
      } catch {
        skippedIgnored++;
        continue;
      }

      const contentBytes = getByteLength(content);
      if (contentBytes > MAX_FILE_SIZE_BYTES) {
        skippedSize++;
        continue;
      }
      if (totalBytes + contentBytes > MAX_TOTAL_WORKSPACE_BYTES) {
        skippedLimit++;
        continue;
      }

      const finalPath = dedupePath(sanitized, seenLower);
      seenLower.add(finalPath.toLowerCase());
      count++;
      totalBytes += contentBytes;
      accepted.push({ name: finalPath, content });
    }

    return {
      folderName,
      accepted,
      skipped: { skippedIgnored, skippedSize, skippedLimit, skippedInvalid },
    };
  };

  const applyPendingToCurrentWorkspace = () => {
    if (!pendingFolderImport) return;
    const { accepted, skipped } = pendingFolderImport;
    setPendingFolderImport(null);

    const existingLower = new Set(fileList.map((f) => (f.name || '').toLowerCase()));
    let currentCount = fileCount;
    let currentTotalBytes = fileList.reduce((sum, f) => sum + getByteLength(f.text || ''), 0);

    const merged = [];
    let extraLimitSkipped = 0;

    for (const entry of accepted) {
      const contentBytes = getByteLength(entry.content);
      if (currentCount >= MAX_FILES || currentTotalBytes + contentBytes > MAX_TOTAL_WORKSPACE_BYTES) {
        extraLimitSkipped++;
        continue;
      }
      const finalPath = dedupePath(entry.name, existingLower);
      existingLower.add(finalPath.toLowerCase());
      currentCount++;
      currentTotalBytes += contentBytes;
      merged.push({ name: finalPath, content: entry.content });
    }

    if (merged.length > 0) {
      if (onUploadFiles) onUploadFiles(merged);
      else if (onUploadFile) merged.forEach((e) => onUploadFile(e.name, e.content));
    }

    const totalSkipped =
      skipped.skippedIgnored +
      skipped.skippedSize +
      skipped.skippedLimit +
      skipped.skippedInvalid +
      extraLimitSkipped;
    if (merged.length === 0) {
      showError('Could not add files: current workspace limit reached.');
    } else if (totalSkipped > 0) {
      showNotice(`Added ${merged.length} files to current workspace (${totalSkipped} skipped).`);
    } else {
      showNotice(`Added ${merged.length} files to current workspace.`);
    }
  };

  const applyPendingAsNewWorkspace = async () => {
    if (!pendingFolderImport || !onCreateWorkspaceWithFiles) return;
    const { folderName, accepted, skipped } = pendingFolderImport;
    setPendingFolderImport(null);
    setIsUploading(true);
    try {
      const language_id = detectPrimaryLanguageId(accepted);
      await onCreateWorkspaceWithFiles({
        name: folderName,
        files: accepted,
        language_id,
      });
      const totalSkipped =
        skipped.skippedIgnored + skipped.skippedSize + skipped.skippedLimit + skipped.skippedInvalid;
      if (totalSkipped > 0) {
        showNotice(`Created "${folderName}" with ${accepted.length} files (${totalSkipped} skipped).`);
      } else {
        showNotice(`Created "${folderName}" with ${accepted.length} files.`);
      }
    } catch (err) {
      showError(`Failed to create workspace: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const processUploadedFiles = async (rawFiles, isFolderUpload = false) => {
    if (!rawFiles || rawFiles.length === 0) return;
    setIsUploading(true);

    try {
      const existingLower = new Set(fileList.map((f) => (f.name || '').toLowerCase()));
      let currentCount = fileCount;
      let currentTotalBytes = fileList.reduce((sum, f) => sum + getByteLength(f.text || ''), 0);

      // Strip single outer folder prefix when uploading a folder (so src/index.js sits under workspace/)
      let commonPrefix = '';
      if (isFolderUpload) {
        const firstRel = (rawFiles[0].webkitRelativePath || '').replace(/\\/g, '/');
        const firstRoot = firstRel.split('/')[0];
        if (firstRoot) {
          const allShareRoot = rawFiles.every((f) =>
            (f.webkitRelativePath || '').replace(/\\/g, '/').startsWith(`${firstRoot}/`)
          );
          if (allShareRoot) {
            commonPrefix = `${firstRoot}/`;
          }
        }
      }

      const accepted = [];
      let skippedIgnored = 0;
      let skippedSize = 0;
      let skippedLimit = 0;
      let skippedInvalid = 0;

      for (const file of rawFiles) {
        let relPath = isFolderUpload && file.webkitRelativePath
          ? file.webkitRelativePath.replace(/\\/g, '/')
          : file.name;

        if (commonPrefix && relPath.startsWith(commonPrefix)) {
          relPath = relPath.slice(commonPrefix.length);
        }

        if (!isAllowedTextFile(relPath)) {
          skippedIgnored++;
          continue;
        }

        if (currentCount >= MAX_FILES) {
          skippedLimit++;
          continue;
        }

        if (file.size > MAX_FILE_SIZE_BYTES) {
          skippedSize++;
          continue;
        }

        const sanitized = sanitizeRelativePath(relPath);
        if (!sanitized) {
          skippedInvalid++;
          continue;
        }

        let content = '';
        try {
          content = await readFileAsText(file);
        } catch {
          skippedIgnored++;
          continue;
        }

        const contentBytes = getByteLength(content);
        if (contentBytes > MAX_FILE_SIZE_BYTES) {
          skippedSize++;
          continue;
        }

        if (currentTotalBytes + contentBytes > MAX_TOTAL_WORKSPACE_BYTES) {
          skippedLimit++;
          continue;
        }

        const finalPath = dedupePath(sanitized, existingLower);
        existingLower.add(finalPath.toLowerCase());
        currentCount++;
        currentTotalBytes += contentBytes;
        accepted.push({ name: finalPath, content });
      }

      if (accepted.length > 0) {
        if (onUploadFiles) {
          onUploadFiles(accepted);
        } else if (onUploadFile) {
          accepted.forEach((entry) => onUploadFile(entry.name, entry.content));
        }
      }

      const skippedTotal = skippedIgnored + skippedSize + skippedLimit + skippedInvalid;
      if (accepted.length === 0) {
        const reasons = [];
        if (skippedSize > 0) reasons.push(`${skippedSize} over ${MAX_FILE_SIZE_BYTES / 1024} KB`);
        if (skippedLimit > 0) reasons.push(`${skippedLimit} over room limit`);
        if (skippedIgnored > 0) reasons.push(`${skippedIgnored} ignored/binary`);
        showError(`No files uploaded${reasons.length ? ` (${reasons.join(', ')})` : ''}.`);
      } else if (skippedTotal > 0) {
        const parts = [];
        if (skippedIgnored > 0) parts.push(`${skippedIgnored} ignored/binary`);
        if (skippedSize > 0) parts.push(`${skippedSize} too large`);
        if (skippedLimit > 0) parts.push(`${skippedLimit} hit limit`);
        if (skippedInvalid > 0) parts.push(`${skippedInvalid} invalid path`);
        showNotice(`Uploaded ${accepted.length} file${accepted.length === 1 ? '' : 's'} (skipped ${parts.join(', ')}).`);
      } else if (accepted.length > 1) {
        showNotice(`Uploaded ${accepted.length} files.`);
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelected = async (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    await processUploadedFiles(selected, false);
  };

  const handleFolderSelected = async (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0) return;

    setIsUploading(true);
    try {
      const parsed = await parseFolderEntries(selected);
      if (parsed.accepted.length === 0) {
        const s = parsed.skipped;
        const reasons = [];
        if (s.skippedSize > 0) reasons.push(`${s.skippedSize} over ${MAX_FILE_SIZE_BYTES / 1024} KB`);
        if (s.skippedLimit > 0) reasons.push(`${s.skippedLimit} over limit`);
        if (s.skippedIgnored > 0) reasons.push(`${s.skippedIgnored} ignored/binary`);
        showError(`No valid source files found${reasons.length ? ` (${reasons.join(', ')})` : ''}.`);
        return;
      }

      if (onCreateWorkspaceWithFiles) {
        setPendingFolderImport(parsed);
      } else {
        await processUploadedFiles(selected, true);
      }
    } finally {
      setIsUploading(false);
    }
  };

  // 5. Download Single File
  const handleDownloadSingle = (file, e) => {
    e.stopPropagation();
    const content = file.text || '';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = getBaseName(file.name);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // 6. Download All Files as ZIP (JSZip)
  const handleDownloadZip = async () => {
    if (fileCount === 0) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      fileList.forEach((file) => {
        zip.file(file.name, file.text || '');
      });

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'codehive-workspace.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error creating ZIP:', err);
      showError('Failed to generate workspace ZIP.');
    } finally {
      setIsZipping(false);
    }
  };

  const fileTree = buildFileTree(fileList);

  const renderFileRow = (file, depth = 0) => {
    const isActive = activeFileId === file.id;
    const isRenaming = renamingId === file.id;
    const isDeleting = deleteConfirmId === file.id;

    return (
      <div
        key={file.id}
        className={`file-item ${isActive ? 'active' : ''}`}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        onClick={() => onSelectFile(file.id)}
        title={`${file.name} - Click to switch active file`}
      >
        {isRenaming ? (
          <form
            onSubmit={(e) => submitRename(file.id, e)}
            className="rename-inline-form"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="text"
              className="rename-input font-code"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              autoFocus
              onBlur={(e) => submitRename(file.id, e)}
            />
            <button type="submit" className="btn-icon-micro" title="Save">
              <Check size={12} className="text-emerald" />
            </button>
            <button
              type="button"
              className="btn-icon-micro"
              onClick={() => setRenamingId(null)}
              title="Cancel"
            >
              <X size={12} className="text-muted" />
            </button>
          </form>
        ) : (
          <>
            <div className="file-item-left">
              {getFileIcon(file.name)}
              <span className="file-name font-code">{file.baseName || getBaseName(file.name)}</span>
            </div>

            <div className="file-item-actions">
              <button
                className="file-action-btn"
                onClick={(e) => handleDownloadSingle(file, e)}
                title="Download File"
              >
                <Download size={12} />
              </button>

              {!isReadOnly && (
                <>
                  <button
                    className="file-action-btn"
                    onClick={(e) => startRenaming(file, e)}
                    title="Rename / Move File"
                  >
                    <Edit2 size={12} />
                  </button>

                  {fileCount > 1 && (
                    <button
                      className="file-action-btn hover-danger"
                      onClick={(e) => handleDeleteClick(file.id, e)}
                      title="Delete File"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </>
              )}
            </div>
          </>
        )}

        {/* Inline Delete Confirmation Popover */}
        {isDeleting && (
          <div
            className="delete-confirm-popover"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="delete-confirm-text">Delete {file.baseName || getBaseName(file.name)}?</span>
            <div className="delete-confirm-actions">
              <button
                className="btn-delete-confirm font-brand"
                onClick={(e) => confirmDelete(file.id, e)}
              >
                Delete
              </button>
              <button
                className="btn-delete-cancel"
                onClick={() => setDeleteConfirmId(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderTreeNode = (node, depth = 0) => {
    const sortedFolders = Array.from(node.folders.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    const sortedFiles = [...node.files].sort((a, b) =>
      a.baseName.localeCompare(b.baseName)
    );

    return (
      <>
        {sortedFolders.map((folder) => {
          const isExpanded = !collapsedFolders.has(folder.path);
          return (
            <div key={folder.path} className="nested-folder-group">
              <div
                className="nested-folder-header"
                style={{ paddingLeft: `${depth * 12 + 4}px` }}
                onClick={() => toggleFolder(folder.path)}
                title={folder.path}
              >
                {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                {isExpanded ? (
                  <FolderOpen size={14} className="folder-icon shrink-0" />
                ) : (
                  <Folder size={14} className="folder-icon shrink-0" />
                )}
                <span className="folder-name font-code">{folder.name}</span>
              </div>
              {isExpanded && (
                <div className="nested-folder-children">
                  {renderTreeNode(folder, depth + 1)}
                </div>
              )}
            </div>
          );
        })}
        {sortedFiles.map((file) => renderFileRow(file, depth))}
      </>
    );
  };

  const handleCreateWsSubmit = async (e) => {
    e.preventDefault();
    const trimmed = newWsName.trim();
    if (!trimmed || !onCreateWorkspace) {
      setIsCreatingWs(false);
      return;
    }
    setWsBusy(true);
    try {
      await onCreateWorkspace({ name: trimmed, language_id: 63, linkAccess: 'editor' });
      setNewWsName('');
      setIsCreatingWs(false);
      showNotice(`Created workspace "${trimmed}".`);
    } catch (err) {
      showError(err.message || 'Failed to create workspace.');
    } finally {
      setWsBusy(false);
    }
  };

  const handleRenameWsSubmit = async (wsId, e) => {
    e.preventDefault();
    const trimmed = renameWsValue.trim();
    if (!trimmed || !onRenameWorkspace) {
      setRenamingWsId(null);
      return;
    }
    setWsBusy(true);
    try {
      await onRenameWorkspace(wsId, trimmed);
      setRenamingWsId(null);
    } catch (err) {
      showError(err.message || 'Failed to rename workspace.');
    } finally {
      setWsBusy(false);
    }
  };

  const handleDeleteWsConfirm = async (wsId) => {
    if (!onDeleteWorkspace) return;
    setWsBusy(true);
    try {
      await onDeleteWorkspace(wsId);
      setDeleteWsConfirmId(null);
    } catch (err) {
      showError(err.message || 'Failed to delete workspace.');
    } finally {
      setWsBusy(false);
    }
  };

  return (
    <div className={`file-explorer-sidebar ${isDark ? 'dark' : 'light'}`}>
      {/* Hidden file & folder inputs for uploads */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelected}
        style={{ display: 'none' }}
        multiple
        accept=".js,.jsx,.mjs,.cjs,.ts,.tsx,.py,.cpp,.cc,.c,.h,.hpp,.java,.go,.rs,.json,.css,.scss,.less,.html,.xml,.svg,.md,.txt,.yml,.yaml,.toml,.ini,.sh,.sql,.graphql,.prisma,.csv"
      />
      <input
        type="file"
        ref={folderInputRef}
        onChange={handleFolderSelected}
        style={{ display: 'none' }}
        webkitdirectory=""
        directory=""
        multiple
      />

      {/* Always-visible Workspaces Switcher Section */}
      {onSwitchWorkspace && (
        <div className="sidebar-workspaces-section">
          <div className="explorer-header ws-section-header">
            <div
              className="explorer-title-box ws-toggle-title"
              onClick={() => setIsWorkspacesExpanded(!isWorkspacesExpanded)}
              title="Toggle Workspaces"
            >
              {isWorkspacesExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <span className="explorer-title font-brand">WORKSPACES</span>
              <span className="file-badge-count font-code">{workspaces.length}</span>
            </div>

            <div className="explorer-header-actions">
              <button
                type="button"
                className="btn-icon-sm"
                onClick={() => {
                  setIsWorkspacesExpanded(true);
                  setIsCreatingWs(true);
                }}
                title="Create New Workspace"
                disabled={wsBusy}
              >
                <Plus size={15} />
              </button>
              {onRefreshWorkspaces && (
                <button
                  type="button"
                  className="btn-icon-sm"
                  onClick={onRefreshWorkspaces}
                  title="Refresh Workspaces"
                  disabled={workspacesLoading}
                >
                  <RefreshCw size={13} className={workspacesLoading ? 'ws-spin' : ''} />
                </button>
              )}
              {onOpenWorkspaceModal && (
                <button
                  type="button"
                  className="btn-icon-sm"
                  onClick={onOpenWorkspaceModal}
                  title="Manage / Join Workspaces"
                >
                  <FolderKanban size={13} />
                </button>
              )}
            </div>
          </div>

          {isWorkspacesExpanded && (
            <div className="sidebar-ws-list">
              {isCreatingWs && (
                <form onSubmit={handleCreateWsSubmit} className="new-file-form ws-inline-create">
                  <FolderKanban size={13} className="text-indigo shrink-0" />
                  <input
                    type="text"
                    className="new-file-input font-sans"
                    placeholder="New workspace name..."
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    maxLength={80}
                    autoFocus
                  />
                  <button type="submit" className="btn-icon-micro" disabled={wsBusy} title="Create">
                    <Check size={12} className="text-emerald" />
                  </button>
                  <button
                    type="button"
                    className="btn-icon-micro"
                    onClick={() => {
                      setIsCreatingWs(false);
                      setNewWsName('');
                    }}
                    title="Cancel"
                  >
                    <X size={12} className="text-muted" />
                  </button>
                </form>
              )}

              {workspacesError && (
                <div className="explorer-error-banner font-sans">
                  <AlertCircle size={13} className="shrink-0" />
                  <span>{workspacesError}</span>
                </div>
              )}

              {workspacesLoading && workspaces.length === 0 ? (
                <div className="ws-empty-hint font-sans">Loading workspaces...</div>
              ) : workspaces.length === 0 && !workspacesError ? (
                <div className="ws-empty-hint font-sans">
                  No saved workspaces yet. Click <strong>+</strong> to create one.
                </div>
              ) : (
                workspaces.map((ws) => {
                  const isActive = ws.id === currentRoomId;
                  const isOwner = ws.userRole === 'owner';
                  const isRenamingWs = renamingWsId === ws.id;
                  const isConfirmingDel = deleteWsConfirmId === ws.id;
                  const lang = getLanguageById(ws.language_id);

                  return (
                    <div
                      key={ws.id}
                      className={`sidebar-ws-item ${isActive ? 'active' : ''}`}
                      onClick={() => {
                        if (!isActive && !isRenamingWs && !isConfirmingDel) {
                          onSwitchWorkspace(ws.id);
                        }
                      }}
                      title={`${ws.name} (#${ws.id})`}
                    >
                      {isRenamingWs ? (
                        <form
                          className="rename-inline-form"
                          onSubmit={(e) => handleRenameWsSubmit(ws.id, e)}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            className="rename-input font-sans"
                            value={renameWsValue}
                            onChange={(e) => setRenameWsValue(e.target.value)}
                            maxLength={80}
                            autoFocus
                          />
                          <button type="submit" className="btn-icon-micro" disabled={wsBusy} title="Save">
                            <Check size={12} className="text-emerald" />
                          </button>
                          <button
                            type="button"
                            className="btn-icon-micro"
                            onClick={() => setRenamingWsId(null)}
                            title="Cancel"
                          >
                            <X size={12} className="text-muted" />
                          </button>
                        </form>
                      ) : isConfirmingDel ? (
                        <div className="ws-inline-del" onClick={(e) => e.stopPropagation()}>
                          <span className="ws-inline-del-label">Delete "{ws.name}"?</span>
                          <div className="ws-inline-del-btns">
                            <button
                              type="button"
                              className="btn-delete-confirm font-brand"
                              onClick={() => handleDeleteWsConfirm(ws.id)}
                              disabled={wsBusy}
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              className="btn-delete-cancel"
                              onClick={() => setDeleteWsConfirmId(null)}
                              disabled={wsBusy}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="sidebar-ws-left">
                            <span
                              className="ws-sidebar-dot"
                              style={{ backgroundColor: lang.badgeColor }}
                            />
                            <span className="sidebar-ws-name font-sans">{ws.name}</span>
                          </div>
                          {isOwner && (
                            <div
                              className={`sidebar-ws-actions ${isActive ? 'always-show' : ''}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                className="file-action-btn"
                                onClick={() => {
                                  setRenamingWsId(ws.id);
                                  setRenameWsValue(ws.name);
                                  setDeleteWsConfirmId(null);
                                }}
                                title="Rename workspace"
                              >
                                <Edit2 size={12} />
                              </button>
                              <button
                                type="button"
                                className="file-action-btn hover-danger"
                                onClick={() => setDeleteWsConfirmId(ws.id)}
                                title="Delete workspace"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* Explorer Header */}
      <div className="explorer-header">
        <div className="explorer-title-box">
          <span className="explorer-title font-brand">FILES</span>
          <span className="file-badge-count font-code">{fileCount}/{MAX_FILES}</span>
        </div>

        <div className="explorer-header-actions">
          {!isReadOnly && (
            <>
              <button
                className="btn-icon-sm"
                onClick={() => setIsCreating(true)}
                title="New File (e.g. src/app.js)"
                disabled={fileCount >= MAX_FILES}
              >
                <Plus size={15} />
              </button>
              <button
                className="btn-icon-sm"
                onClick={handleUploadClick}
                title="Upload File(s) (<250 KB each)"
                disabled={fileCount >= MAX_FILES || isUploading}
              >
                <Upload size={14} className={isUploading ? 'animate-pulse text-indigo' : ''} />
              </button>
            </>
          )}

          <button
            className="btn-icon-sm"
            onClick={handleUploadFolderClick}
            title="Import Project Folder (New Workspace or Add Here)"
            disabled={isUploading}
          >
            <FolderUp size={14} className={isUploading ? 'animate-pulse text-indigo' : ''} />
          </button>

          <button
            className="btn-icon-sm"
            onClick={handleDownloadZip}
            title="Download Workspace as ZIP"
            disabled={isZipping || fileCount === 0}
          >
            <Archive size={14} className={isZipping ? 'animate-pulse text-indigo' : ''} />
          </button>
        </div>
      </div>

      {/* Error / upload summary alert toast */}
      {explorerError && (
        <div className="explorer-error-banner font-sans">
          <AlertCircle size={14} className="shrink-0" />
          <span>{explorerError}</span>
        </div>
      )}
      {explorerNotice && (
        <div className="explorer-notice-banner font-sans">
          <FileCheck size={14} className="shrink-0" />
          <span>{explorerNotice}</span>
        </div>
      )}

      {/* Inline Folder Import Choice */}
      {pendingFolderImport && (
        <div className="folder-import-choice font-sans">
          <div className="folder-import-title">
            <FolderUp size={14} className="shrink-0 text-indigo" />
            <span>
              <strong>{pendingFolderImport.folderName}</strong> ({pendingFolderImport.accepted.length} file{pendingFolderImport.accepted.length === 1 ? '' : 's'})
            </span>
          </div>
          <div className="folder-import-actions">
            <button
              type="button"
              className="btn-import-new font-brand"
              onClick={applyPendingAsNewWorkspace}
            >
              New Workspace
            </button>
            {!isReadOnly && (
              <button
                type="button"
                className="btn-import-here"
                onClick={applyPendingToCurrentWorkspace}
              >
                Add Here
              </button>
            )}
            <button
              type="button"
              className="btn-import-cancel"
              onClick={() => setPendingFolderImport(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Workspace Folder Tree */}
      <div className="folder-item">
        <div
          className="folder-header"
          onClick={() => setIsFolderExpanded(!isFolderExpanded)}
        >
          {isFolderExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          {isFolderExpanded ? <FolderOpen size={15} className="folder-icon" /> : <Folder size={15} className="folder-icon" />}
          <span className="folder-name font-code" title={workspaceName}>{workspaceName}</span>
        </div>

        {isFolderExpanded && (
          <div className="file-list">
            {renderTreeNode(fileTree, 0)}

            {/* Inline New File Form */}
            {isCreating && (
              <form onSubmit={handleCreateSubmit} className="new-file-form">
                <FileCode size={14} className="text-cyan shrink-0" />
                <input
                  type="text"
                  className="new-file-input font-code"
                  placeholder="src/app.js or main.py"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  autoFocus
                  onBlur={() => {
                    if (!newFileName.trim()) setIsCreating(false);
                  }}
                />
                <button type="submit" className="btn-icon-micro" title="Add">
                  <Check size={12} className="text-emerald" />
                </button>
                <button
                  type="button"
                  className="btn-icon-micro"
                  onClick={() => setIsCreating(false)}
                  title="Cancel"
                >
                  <X size={12} />
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {isReadOnly && (
        <div className="viewer-readonly-badge font-sans">
          <span>Read-only viewer</span>
        </div>
      )}

      <style>{`
        .file-explorer-sidebar {
          display: flex;
          flex-direction: column;
          user-select: none;
          padding: 10px 8px;
          width: 100%;
          min-width: 100%;
          height: 100%;
          overflow-y: auto;
          box-sizing: border-box;
          transition: background-color 0.2s ease, color 0.2s ease;
        }

        /* Light Mode (Crisp, High Contrast, Perfectly Visible) */
        .file-explorer-sidebar.light,
        .workspace-container.light .file-explorer-sidebar {
          background: #ffffff;
          color: #0f172a;
        }

        /* Dark Mode */
        .file-explorer-sidebar.dark,
        .workspace-container.dark .file-explorer-sidebar {
          background: #252526;
          color: #cccccc;
        }

        .sidebar-workspaces-section {
          margin-bottom: 10px;
          padding-bottom: 8px;
          border-bottom: 1px solid #e2e8f0;
        }
        .file-explorer-sidebar.dark .sidebar-workspaces-section,
        .workspace-container.dark .sidebar-workspaces-section {
          border-bottom-color: #2b2b2b;
        }
        .ws-section-header {
          margin-bottom: 4px;
          padding-bottom: 6px;
          border-bottom: none !important;
        }
        .ws-toggle-title {
          cursor: pointer;
        }
        .sidebar-ws-list {
          display: flex;
          flex-direction: column;
          gap: 2px;
          max-height: 170px;
          overflow-y: auto;
        }
        .sidebar-ws-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          padding: 5px 8px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 0.79rem;
          color: #334155;
          transition: background 0.15s ease, color 0.15s ease;
        }
        .file-explorer-sidebar.dark .sidebar-ws-item,
        .workspace-container.dark .sidebar-ws-item {
          color: #cccccc;
        }
        .file-explorer-sidebar.light .sidebar-ws-item:hover:not(.active),
        .workspace-container.light .sidebar-ws-item:hover:not(.active) {
          background: #f1f5f9;
          color: #0f172a;
        }
        .file-explorer-sidebar.dark .sidebar-ws-item:hover:not(.active),
        .workspace-container.dark .sidebar-ws-item:hover:not(.active) {
          background: #2a2d2e;
          color: #ffffff;
        }
        .file-explorer-sidebar.light .sidebar-ws-item.active,
        .workspace-container.light .sidebar-ws-item.active {
          background: #eef2ff;
          color: #3730a3;
          font-weight: 600;
        }
        .file-explorer-sidebar.dark .sidebar-ws-item.active,
        .workspace-container.dark .sidebar-ws-item.active {
          background: rgba(0, 122, 204, 0.22);
          color: #ffffff;
          font-weight: 600;
        }
        .sidebar-ws-left {
          display: flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
          flex: 1;
        }
        .ws-sidebar-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          flex-shrink: 0;
        }
        .sidebar-ws-name {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sidebar-ws-actions {
          display: flex;
          align-items: center;
          gap: 2px;
          opacity: 0;
          transition: opacity 0.15s ease;
          flex-shrink: 0;
        }
        .sidebar-ws-item:hover .sidebar-ws-actions,
        .sidebar-ws-actions.always-show {
          opacity: 1;
        }
        .ws-inline-create {
          margin: 0 2px 4px 2px;
        }
        .ws-inline-del {
          display: flex;
          flex-direction: column;
          gap: 5px;
          width: 100%;
          font-size: 0.72rem;
          color: #b91c1c;
        }
        .file-explorer-sidebar.dark .ws-inline-del,
        .workspace-container.dark .ws-inline-del {
          color: #fca5a5;
        }
        .ws-inline-del-label {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          font-weight: 600;
        }
        .ws-inline-del-btns {
          display: flex;
          gap: 5px;
        }
        .ws-empty-hint {
          font-size: 0.72rem;
          color: #64748b;
          padding: 4px 8px;
        }
        .file-explorer-sidebar.dark .ws-empty-hint,
        .workspace-container.dark .ws-empty-hint {
          color: #94a3b8;
        }
        @keyframes wsSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .ws-spin {
          animation: wsSpin 0.8s linear infinite;
        }

        .explorer-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 8px 10px 8px;
          margin-bottom: 8px;
          border-bottom: 1px solid #e2e8f0;
          transition: border-color 0.2s ease;
        }
        .file-explorer-sidebar.dark .explorer-header,
        .workspace-container.dark .explorer-header {
          border-bottom-color: #2b2b2b;
        }

        .explorer-title-box {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .explorer-title {
          font-size: 0.74rem;
          font-weight: 800;
          letter-spacing: 0.08em;
          color: #334155;
        }
        .file-explorer-sidebar.dark .explorer-title,
        .workspace-container.dark .explorer-title {
          color: #858585;
        }

        .file-badge-count {
          font-size: 0.68rem;
          font-weight: 600;
          padding: 1px 7px;
          border-radius: 9999px;
          background: #f1f5f9;
          color: #475569;
          border: 1px solid #e2e8f0;
        }
        .file-explorer-sidebar.dark .file-badge-count,
        .workspace-container.dark .file-badge-count {
          background: #1e1e1e;
          color: #cccccc;
          border-color: #333333;
        }

        .explorer-header-actions {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .btn-icon-sm {
          background: transparent;
          border: none;
          color: #475569;
          cursor: pointer;
          padding: 5px;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background 0.15s, color 0.15s;
        }
        .file-explorer-sidebar.dark .btn-icon-sm,
        .workspace-container.dark .btn-icon-sm {
          color: #858585;
        }
        .file-explorer-sidebar.light .btn-icon-sm:hover:not(:disabled),
        .workspace-container.light .btn-icon-sm:hover:not(:disabled) {
          background: #f1f5f9;
          color: #4f46e5;
        }
        .file-explorer-sidebar.dark .btn-icon-sm:hover:not(:disabled),
        .workspace-container.dark .btn-icon-sm:hover:not(:disabled) {
          background: #2a2d2e;
          color: #ffffff;
        }
        .btn-icon-sm:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }

        .explorer-error-banner {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 8px;
          background: #fef2f2;
          border: 1px solid #fecaca;
          border-radius: 6px;
          color: #b91c1c;
          font-size: 0.73rem;
          margin-bottom: 8px;
          line-height: 1.25;
        }
        .file-explorer-sidebar.dark .explorer-error-banner,
        .workspace-container.dark .explorer-error-banner {
          background: rgba(239, 68, 68, 0.15);
          border-color: rgba(239, 68, 68, 0.35);
          color: #fca5a5;
        }

        .folder-header {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 8px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 0.83rem;
          font-weight: 600;
          color: #1e293b;
          transition: background 0.15s, color 0.15s;
        }
        .file-explorer-sidebar.dark .folder-header,
        .workspace-container.dark .folder-header {
          color: #cccccc;
        }
        .file-explorer-sidebar.light .folder-header:hover,
        .workspace-container.light .folder-header:hover {
          background: #f1f5f9;
          color: #0f172a;
        }
        .file-explorer-sidebar.dark .folder-header:hover,
        .workspace-container.dark .folder-header:hover {
          background: #2a2d2e;
          color: #ffffff;
        }
        .folder-icon {
          color: #d97706;
        }
        .file-explorer-sidebar.dark .folder-icon,
        .workspace-container.dark .folder-icon {
          color: #f59e0b;
        }

        .explorer-notice-banner {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 8px;
          background: #eef2ff;
          border: 1px solid #c7d2fe;
          border-radius: 6px;
          color: #3730a3;
          font-size: 0.73rem;
          margin-bottom: 8px;
          line-height: 1.25;
        }
        .folder-import-choice {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 9px 10px;
          background: #f8fafc;
          border: 1px solid #c7d2fe;
          border-radius: 8px;
          margin-bottom: 10px;
          font-size: 0.74rem;
          color: #1e293b;
        }
        .file-explorer-sidebar.dark .folder-import-choice,
        .workspace-container.dark .folder-import-choice {
          background: #1e1e1e;
          border-color: rgba(129, 140, 248, 0.45);
          color: #e2e8f0;
        }
        .folder-import-title {
          display: flex;
          align-items: center;
          gap: 6px;
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
        }
        .folder-import-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
        }
        .btn-import-new {
          border: none;
          border-radius: 6px;
          background: #6366f1;
          color: #ffffff;
          font-size: 0.71rem;
          font-weight: 700;
          padding: 4px 9px;
          cursor: pointer;
        }
        .btn-import-new:hover {
          background: #4f46e5;
        }
        .btn-import-here,
        .btn-import-cancel {
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          background: transparent;
          color: #475569;
          font-size: 0.71rem;
          font-weight: 600;
          padding: 4px 8px;
          cursor: pointer;
        }
        .file-explorer-sidebar.dark .btn-import-here,
        .file-explorer-sidebar.dark .btn-import-cancel,
        .workspace-container.dark .btn-import-here,
        .workspace-container.dark .btn-import-cancel {
          border-color: #3a3a3d;
          color: #cbd5e1;
        }
        .file-explorer-sidebar.dark .explorer-notice-banner,
        .workspace-container.dark .explorer-notice-banner {
          background: rgba(99, 102, 241, 0.16);
          border-color: rgba(129, 140, 248, 0.35);
          color: #c7d2fe;
        }

        .nested-folder-group {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .nested-folder-header {
          display: flex;
          align-items: center;
          gap: 5px;
          padding: 4px 6px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 0.8rem;
          font-weight: 500;
          color: #334155;
          transition: background 0.15s, color 0.15s;
        }
        .file-explorer-sidebar.dark .nested-folder-header,
        .workspace-container.dark .nested-folder-header {
          color: #cccccc;
        }
        .file-explorer-sidebar.light .nested-folder-header:hover,
        .workspace-container.light .nested-folder-header:hover {
          background: #f1f5f9;
          color: #0f172a;
        }
        .file-explorer-sidebar.dark .nested-folder-header:hover,
        .workspace-container.dark .nested-folder-header:hover {
          background: #2a2d2e;
          color: #ffffff;
        }
        .nested-folder-children {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .folder-name {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .file-list {
          display: flex;
          flex-direction: column;
          gap: 2px;
          padding-left: 6px;
          margin-top: 3px;
        }

        .file-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 8px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 0.82rem;
          font-weight: 500;
          color: #334155;
          position: relative;
          transition: background 0.15s, color 0.15s;
        }
        .file-explorer-sidebar.dark .file-item,
        .workspace-container.dark .file-item {
          color: #cccccc;
        }
        .file-item-left {
          display: flex;
          align-items: center;
          gap: 8px;
          overflow: hidden;
          min-width: 0;
        }
        .file-explorer-sidebar.light .file-item:hover:not(.active),
        .workspace-container.light .file-item:hover:not(.active) {
          background: #f1f5f9;
          color: #0f172a;
        }
        .file-explorer-sidebar.dark .file-item:hover:not(.active),
        .workspace-container.dark .file-item:hover:not(.active) {
          background: #2a2d2e;
          color: #ffffff;
        }

        /* Active File Item - Light Mode (High Contrast & Clean Indigo Theme) */
        .file-explorer-sidebar.light .file-item.active,
        .workspace-container.light .file-item.active {
          background: #ede9fe;
          color: #3730a3 !important;
          font-weight: 700;
          border-left: 3px solid #6366f1;
          box-shadow: 0 1px 2px rgba(99, 102, 241, 0.12);
        }
        .file-explorer-sidebar.light .file-item.active .file-name,
        .workspace-container.light .file-item.active .file-name {
          color: #3730a3 !important;
          font-weight: 700;
        }
        .file-explorer-sidebar.light .file-item.active .file-icon,
        .workspace-container.light .file-item.active .file-icon {
          color: #4f46e5 !important;
        }

        /* Active File Item - Dark Mode */
        .file-explorer-sidebar.dark .file-item.active,
        .workspace-container.dark .file-item.active {
          background: #37373d;
          color: #ffffff !important;
          font-weight: 600;
          border-left: 3px solid #007acc;
        }
        .file-explorer-sidebar.dark .file-item.active .file-name,
        .workspace-container.dark .file-item.active .file-name {
          color: #ffffff !important;
        }

        .file-name {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .file-item-actions {
          display: flex;
          align-items: center;
          gap: 2px;
          opacity: 0;
          transition: opacity 0.15s;
        }
        .file-item:hover .file-item-actions,
        .file-item.active .file-item-actions {
          opacity: 1;
        }

        .file-action-btn {
          background: transparent;
          border: none;
          color: #64748b;
          cursor: pointer;
          padding: 3px;
          border-radius: 4px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: color 0.15s, background 0.15s;
        }
        .file-explorer-sidebar.dark .file-action-btn,
        .workspace-container.dark .file-action-btn {
          color: #94a3b8;
        }
        .file-explorer-sidebar.light .file-item.active .file-action-btn,
        .workspace-container.light .file-item.active .file-action-btn {
          color: #4338ca;
        }
        .file-explorer-sidebar.light .file-action-btn:hover,
        .workspace-container.light .file-action-btn:hover {
          color: #0f172a;
          background: #e2e8f0;
        }
        .file-explorer-sidebar.dark .file-action-btn:hover,
        .workspace-container.dark .file-action-btn:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.12);
        }
        .file-action-btn.hover-danger:hover {
          color: #dc2626 !important;
          background: #fee2e2 !important;
        }
        .file-explorer-sidebar.dark .file-action-btn.hover-danger:hover,
        .workspace-container.dark .file-action-btn.hover-danger:hover {
          color: #ef4444 !important;
          background: rgba(239, 68, 68, 0.2) !important;
        }

        .rename-inline-form {
          display: flex;
          align-items: center;
          gap: 4px;
          width: 100%;
        }
        .rename-input {
          background: #ffffff;
          border: 1.5px solid #6366f1;
          border-radius: 4px;
          color: #0f172a;
          font-size: 0.78rem;
          padding: 2px 6px;
          width: 100%;
          outline: none;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        }
        .file-explorer-sidebar.dark .rename-input,
        .workspace-container.dark .rename-input {
          background: #1e1e1e;
          border-color: #007acc;
          color: #ffffff;
          box-shadow: none;
        }

        .btn-icon-micro {
          background: transparent;
          border: none;
          cursor: pointer;
          padding: 2px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #64748b;
        }
        .file-explorer-sidebar.dark .btn-icon-micro,
        .workspace-container.dark .btn-icon-micro {
          color: #858585;
        }

        .new-file-form {
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 4px 6px;
          background: #ffffff;
          border: 1.5px solid #6366f1;
          border-radius: 6px;
          margin-top: 3px;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.06);
        }
        .file-explorer-sidebar.dark .new-file-form,
        .workspace-container.dark .new-file-form {
          background: #1e1e1e;
          border-color: #007acc;
          box-shadow: none;
        }

        .new-file-input {
          background: transparent;
          border: none;
          color: #0f172a;
          font-size: 0.78rem;
          width: 100%;
          outline: none;
        }
        .file-explorer-sidebar.dark .new-file-input,
        .workspace-container.dark .new-file-input {
          color: #f8fafc;
        }

        .delete-confirm-popover {
          position: absolute;
          top: 100%;
          right: 0;
          z-index: 50;
          background: #ffffff;
          border: 1px solid #fca5a5;
          padding: 8px 10px;
          border-radius: 6px;
          box-shadow: 0 10px 25px rgba(0,0,0,0.15);
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 150px;
        }
        .file-explorer-sidebar.dark .delete-confirm-popover,
        .workspace-container.dark .delete-confirm-popover {
          background: #252526;
          border-color: rgba(239, 68, 68, 0.4);
          box-shadow: 0 10px 25px rgba(0,0,0,0.5);
        }

        .delete-confirm-text {
          font-size: 0.73rem;
          font-weight: 600;
          color: #b91c1c;
        }
        .file-explorer-sidebar.dark .delete-confirm-text,
        .workspace-container.dark .delete-confirm-text {
          color: #fca5a5;
          font-weight: normal;
        }

        .delete-confirm-actions {
          display: flex;
          align-items: center;
          gap: 6px;
          justify-content: flex-end;
        }
        .btn-delete-confirm {
          background: #dc2626;
          border: none;
          color: #ffffff;
          font-size: 0.7rem;
          font-weight: 600;
          padding: 3px 8px;
          border-radius: 4px;
          cursor: pointer;
        }
        .btn-delete-cancel {
          background: transparent;
          border: 1px solid #cbd5e1;
          color: #475569;
          font-size: 0.7rem;
          padding: 2px 6px;
          border-radius: 4px;
          cursor: pointer;
        }
        .file-explorer-sidebar.dark .btn-delete-cancel,
        .workspace-container.dark .btn-delete-cancel {
          border-color: rgba(255, 255, 255, 0.1);
          color: #94a3b8;
        }

        .viewer-readonly-badge {
          margin-top: auto;
          padding: 6px 10px;
          background: #f1f5f9;
          border: 1px solid #e2e8f0;
          border-radius: 6px;
          text-align: center;
          font-size: 0.72rem;
          color: #64748b;
          font-weight: 500;
        }
        .file-explorer-sidebar.dark .viewer-readonly-badge,
        .workspace-container.dark .viewer-readonly-badge {
          background: rgba(255, 255, 255, 0.03);
          border-color: rgba(255, 255, 255, 0.06);
          color: #94a3b8;
        }

        /* Language Syntax File Icons - High Contrast Colors */
        .text-indigo { color: #4f46e5; }
        .file-explorer-sidebar.dark .text-indigo,
        .workspace-container.dark .text-indigo { color: #818cf8; }

        .text-pink { color: #db2777; }
        .file-explorer-sidebar.dark .text-pink,
        .workspace-container.dark .text-pink { color: #f472b6; }

        .text-amber { color: #d97706; }
        .file-explorer-sidebar.dark .text-amber,
        .workspace-container.dark .text-amber { color: #f59e0b; }

        .text-cyan { color: #0284c7; }
        .file-explorer-sidebar.dark .text-cyan,
        .workspace-container.dark .text-cyan { color: #38bdf8; }

        .text-blue { color: #2563eb; }
        .file-explorer-sidebar.dark .text-blue,
        .workspace-container.dark .text-blue { color: #60a5fa; }

        .text-red { color: #dc2626; }
        .file-explorer-sidebar.dark .text-red,
        .workspace-container.dark .text-red { color: #f87171; }

        .text-emerald { color: #059669; }
        .file-explorer-sidebar.dark .text-emerald,
        .workspace-container.dark .text-emerald { color: #34d399; }

        .text-muted { color: #64748b; }
        .file-explorer-sidebar.dark .text-muted,
        .workspace-container.dark .text-muted { color: #94a3b8; }
      `}</style>
    </div>
  );
};
