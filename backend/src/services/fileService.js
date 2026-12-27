// File Management Service
// Enforces rules and constraints for multi-file & nested folder workspaces:
// - Max 150 files per room
// - Max 250 KB per file
// - Max 3 MB total workspace code size
// - Safe relative paths: alphanumeric, dot, dash, underscore, forward slash (max 200 chars, no '..' or leading/trailing '/')

import { FILE_LIMITS } from '../config/envConfig.js';

export const validateFileName = (name, existingFileNames = []) => {
  if (!name || typeof name !== 'string') {
    return { valid: false, error: 'File path cannot be empty.' };
  }

  const trimmed = name.trim();

  if (trimmed.length > FILE_LIMITS.MAX_FILENAME_LENGTH) {
    return {
      valid: false,
      error: `File path exceeds maximum length of ${FILE_LIMITS.MAX_FILENAME_LENGTH} characters.`,
    };
  }

  if (trimmed.includes('\\') || trimmed.startsWith('/') || trimmed.endsWith('/')) {
    return {
      valid: false,
      error: 'File path cannot contain backslashes or start/end with "/".',
    };
  }

  const segments = trimmed.split('/');
  for (const segment of segments) {
    if (!segment) {
      return {
        valid: false,
        error: 'File path cannot contain empty segments ("//").',
      };
    }

    if (segment === '.' || segment === '..' || segment.includes('..')) {
      return {
        valid: false,
        error: 'File path contains invalid directory traversal characters.',
      };
    }

    if (segment.endsWith('.')) {
      return {
        valid: false,
        error: 'Path segments cannot end with a dot.',
      };
    }

    if (!/^[a-zA-Z0-9_.-]+$/.test(segment)) {
      return {
        valid: false,
        error: 'File path may only contain letters, numbers, dots, dashes, underscores, and "/".',
      };
    }
  }

  // Check uniqueness (case-insensitive for safety)
  const isDuplicate = existingFileNames.some(
    (existing) => existing.toLowerCase() === trimmed.toLowerCase()
  );

  if (isDuplicate) {
    return {
      valid: false,
      error: `A file named "${trimmed}" already exists in this workspace.`,
    };
  }

  return { valid: true, name: trimmed };
};

export const validateRoomFileLimits = (filesMap, newFileBytes = 0) => {
  let fileList = [];
  if (filesMap) {
    if (typeof filesMap.values === 'function') {
      fileList = Array.from(filesMap.values());
    } else if (typeof filesMap === 'object') {
      fileList = Object.values(filesMap);
    }
  }

  const currentCount = fileList.length;

  if (currentCount >= FILE_LIMITS.MAX_FILES_PER_ROOM) {
    return {
      valid: false,
      error: `Cannot add file: Room has reached the maximum limit of ${FILE_LIMITS.MAX_FILES_PER_ROOM} files.`,
    };
  }

  if (newFileBytes > FILE_LIMITS.MAX_FILE_BYTES) {
    return {
      valid: false,
      error: `File exceeds maximum allowed size of ${FILE_LIMITS.MAX_FILE_BYTES / 1024} KB.`,
    };
  }

  // Calculate current total workspace size
  let currentTotalBytes = 0;
  for (const fileEntry of fileList) {
    if (!fileEntry) continue;
    let text = '';
    if (typeof fileEntry.get === 'function') {
      const textVal = fileEntry.get('text');
      text = textVal ? textVal.toString() : '';
    } else if (fileEntry.text) {
      text = typeof fileEntry.text.toString === 'function' ? fileEntry.text.toString() : String(fileEntry.text);
    }
    if (text) {
      const byteLen = Buffer.byteLength(text, 'utf8');
      if (byteLen > FILE_LIMITS.MAX_FILE_BYTES) {
        return {
          valid: false,
          error: `File exceeds maximum allowed size of ${FILE_LIMITS.MAX_FILE_BYTES / 1024} KB.`,
        };
      }
      currentTotalBytes += byteLen;
    }
  }

  if (currentTotalBytes + newFileBytes > FILE_LIMITS.MAX_TOTAL_WORKSPACE_BYTES) {
    return {
      valid: false,
      error: `Total workspace code exceeds the ${FILE_LIMITS.MAX_TOTAL_WORKSPACE_BYTES / 1024} KB limit.`,
    };
  }

  return { valid: true };
};
