import type { ExplorerItem, FileItem, FolderTreeNode } from '../types/explorer';

export type FileCategory =
  | 'folder'
  | 'image'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'document'
  | 'spreadsheet'
  | 'archive'
  | 'code'
  | 'other';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val < 10 && exp > 0 ? val.toFixed(1) : Math.round(val)} ${units[exp]}`;
}

export function formatDateTime(timestamp: number | null | undefined): string {
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(timestamp: number | null | undefined): string {
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  }).format(date);
}

export function getFileCategory(item: ExplorerItem): FileCategory {
  if (item.itemType === 'folder') return 'folder';
  const mime = item.mimeType.toLowerCase();
  const ext = item.extension.toLowerCase();

  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext)) return 'archive';
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext)) return 'spreadsheet';
  if (['doc', 'docx', 'rtf', 'odt', 'txt', 'md', 'markdown', 'ppt', 'pptx'].includes(ext)) return 'document';
  if (['js', 'ts', 'tsx', 'jsx', 'json', 'yml', 'yaml', 'xml', 'html', 'css', 'py', 'java', 'kt'].includes(ext)) {
    return 'code';
  }
  return 'other';
}

export function getHumanTypeLabel(item: ExplorerItem): string {
  if (item.itemType === 'folder') return 'Folder';
  const category = getFileCategory(item);
  const ext = item.extension ? item.extension.toUpperCase() : '';
  switch (category) {
    case 'image':
      return ext ? `${ext} Image` : 'Image';
    case 'video':
      return ext ? `${ext} Video` : 'Video';
    case 'audio':
      return ext ? `${ext} Audio` : 'Audio';
    case 'pdf':
      return 'PDF Document';
    case 'archive':
      return ext ? `${ext} Archive` : 'Archive';
    case 'spreadsheet':
      return ext ? `${ext} Spreadsheet` : 'Spreadsheet';
    case 'document':
      return ext ? `${ext} Document` : 'Document';
    case 'code':
      return ext ? `${ext} Source` : 'Source Code';
    default:
      return ext ? `${ext} File` : 'File';
  }
}

export function isImagePreviewable(file: FileItem): boolean {
  return ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'].includes(
    file.mimeType.toLowerCase()
  );
}

export function isVideoPreviewable(file: FileItem): boolean {
  return ['video/mp4', 'video/webm'].includes(file.mimeType.toLowerCase());
}

export function isAudioPreviewable(file: FileItem): boolean {
  return ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg'].includes(
    file.mimeType.toLowerCase()
  );
}

export function isTextPreviewable(file: FileItem): boolean {
  const ext = file.extension.toLowerCase();
  return (
    file.mimeType.startsWith('text/') ||
    file.mimeType === 'application/json' ||
    ['txt', 'md', 'markdown', 'json', 'csv', 'log', 'yml', 'yaml', 'xml', 'ts', 'tsx', 'js', 'jsx', 'css'].includes(ext)
  );
}

export function isPdfPreviewable(file: FileItem): boolean {
  return file.mimeType === 'application/pdf' || file.extension.toLowerCase() === 'pdf';
}

export function isFolderDescendantInTree(
  tree: FolderTreeNode[],
  sourceFolderId: string,
  targetFolderId: string | null
): boolean {
  if (!targetFolderId) return false;
  if (sourceFolderId === targetFolderId) return true;

  const findNode = (nodes: FolderTreeNode[], id: string): FolderTreeNode | null => {
    for (const n of nodes) {
      if (n.id === id) return n;
      const hit = findNode(n.children, id);
      if (hit) return hit;
    }
    return null;
  };

  const sourceNode = findNode(tree, sourceFolderId);
  if (!sourceNode) return false;

  const contains = (node: FolderTreeNode, targetId: string): boolean => {
    if (node.id === targetId) return true;
    return node.children.some((c) => contains(c, targetId));
  };

  return contains(sourceNode, targetFolderId);
}
