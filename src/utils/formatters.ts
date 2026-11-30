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
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б';
  const units = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val < 10 && exp > 0 ? val.toFixed(1) : Math.round(val)} ${units[exp]}`;
}

export function formatDateTime(timestamp: number | null | undefined): string {
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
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
    return new Intl.DateTimeFormat('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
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
  if (item.itemType === 'folder') return 'Папка';
  const category = getFileCategory(item);
  const ext = item.extension ? item.extension.toUpperCase() : '';
  switch (category) {
    case 'image':
      return ext ? `Изображение ${ext}` : 'Изображение';
    case 'video':
      return ext ? `Видео ${ext}` : 'Видео';
    case 'audio':
      return ext ? `Аудио ${ext}` : 'Аудио';
    case 'pdf':
      return 'Документ PDF';
    case 'archive':
      return ext ? `Архив ${ext}` : 'Архив';
    case 'spreadsheet':
      return ext ? `Таблица ${ext}` : 'Таблица';
    case 'document':
      return ext ? `Документ ${ext}` : 'Документ';
    case 'code':
      return ext ? `Код ${ext}` : 'Исходный код';
    default:
      return ext ? `Файл ${ext}` : 'Файл';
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
