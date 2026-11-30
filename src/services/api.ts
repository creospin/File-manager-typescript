import type {
  BreadcrumbItem,
  ConflictMode,
  FileItem,
  FolderItem,
  FolderTreeNode,
  PublicShareView,
  ShareRecord,
  SortDirection,
  SortField,
} from '../types/explorer';
import { buildApiUrl } from '../utils/capacitorBridge';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(buildApiUrl(path), {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
  });

  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(
      res.status,
      payload?.code || 'REQUEST_FAILED',
      payload?.error || `Ошибка сервера (${res.status})`,
      payload?.details
    );
  }
  return payload as T;
}

export interface FolderContentsResponse {
  folder: FolderItem | null;
  breadcrumbs: BreadcrumbItem[];
  folders: FolderItem[];
  files: FileItem[];
  totalCount: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export async function fetchFolderContents(
  folderId: string | null,
  options: {
    sortBy?: SortField;
    sortDir?: SortDirection;
    page?: number;
    limit?: number;
    type?: string;
  } = {}
): Promise<FolderContentsResponse> {
  const id = folderId || 'root';
  const params = new URLSearchParams();
  if (options.sortBy) params.set('sortBy', options.sortBy);
  if (options.sortDir) params.set('sortDir', options.sortDir);
  if (options.page) params.set('page', String(options.page));
  if (options.limit) params.set('limit', String(options.limit));
  if (options.type && options.type !== 'all') params.set('type', options.type);

  const qs = params.toString();
  return requestJson<FolderContentsResponse>(`/api/folders/${encodeURIComponent(id)}/contents${qs ? `?${qs}` : ''}`);
}

export async function fetchFolderTree(): Promise<FolderTreeNode[]> {
  return requestJson<FolderTreeNode[]>('/api/tree');
}

export async function createFolder(
  name: string,
  parentId: string | null,
  conflictMode: ConflictMode = 'ask'
): Promise<FolderItem> {
  return requestJson<FolderItem>('/api/folders', {
    method: 'POST',
    body: JSON.stringify({ name, parentId, conflictMode }),
  });
}

export async function renameFolder(id: string, name: string): Promise<FolderItem> {
  return requestJson<FolderItem>(`/api/folders/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export async function moveFolder(
  id: string,
  targetParentId: string | null,
  conflictMode: ConflictMode = 'ask'
): Promise<FolderItem> {
  return requestJson<FolderItem>(`/api/folders/${encodeURIComponent(id)}/move`, {
    method: 'POST',
    body: JSON.stringify({ targetParentId, conflictMode }),
  });
}

export async function copyFolder(
  id: string,
  targetParentId: string | null,
  conflictMode: ConflictMode = 'rename'
): Promise<FolderItem> {
  return requestJson<FolderItem>(`/api/folders/${encodeURIComponent(id)}/copy`, {
    method: 'POST',
    body: JSON.stringify({ targetParentId, conflictMode }),
  });
}

export async function deleteFolder(id: string): Promise<void> {
  await requestJson(`/api/folders/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchFileDetails(id: string): Promise<FileItem & { breadcrumbs: BreadcrumbItem[] }> {
  return requestJson(`/api/files/${encodeURIComponent(id)}`);
}

export async function renameFile(id: string, name: string): Promise<FileItem> {
  return requestJson<FileItem>(`/api/files/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export async function moveFile(
  id: string,
  targetParentId: string | null,
  conflictMode: ConflictMode = 'ask'
): Promise<FileItem> {
  return requestJson<FileItem>(`/api/files/${encodeURIComponent(id)}/move`, {
    method: 'POST',
    body: JSON.stringify({ targetParentId, conflictMode }),
  });
}

export async function copyFile(
  id: string,
  targetParentId: string | null,
  conflictMode: ConflictMode = 'rename'
): Promise<FileItem> {
  return requestJson<FileItem>(`/api/files/${encodeURIComponent(id)}/copy`, {
    method: 'POST',
    body: JSON.stringify({ targetParentId, conflictMode }),
  });
}

export async function deleteFile(id: string): Promise<void> {
  await requestJson(`/api/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function uploadFileWithProgress(params: {
  file: File;
  parentId: string | null;
  conflictMode: ConflictMode;
  onProgress: (percent: number) => void;
  shareToken?: string;
}): Promise<FileItem> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const endpoint = params.shareToken
      ? buildApiUrl(`/api/shares/${encodeURIComponent(params.shareToken)}/upload`)
      : buildApiUrl('/api/files/upload');

    xhr.open('POST', endpoint, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.round((event.loaded / event.total) * 100);
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
        if (xhr.status >= 200 && xhr.status < 300) {
          params.onProgress(100);
          resolve(data as FileItem);
        } else {
          reject(
            new ApiError(
              xhr.status,
              data?.code || 'UPLOAD_FAILED',
              data?.error || `Ошибка загрузки (${xhr.status})`,
              data?.details
            )
          );
        }
      } catch {
        reject(new ApiError(xhr.status, 'PARSE_ERROR', 'Некорректный ответ сервера'));
      }
    };

    xhr.onerror = () => {
      reject(new ApiError(0, 'NETWORK_ERROR', 'Сетевая ошибка при загрузке файла'));
    };

    const formData = new FormData();
    if (params.shareToken) {
      if (params.parentId) formData.append('folderId', params.parentId);
    } else {
      if (params.parentId) formData.append('parentId', params.parentId);
    }
    formData.append('conflictMode', params.conflictMode);
    formData.append('fileName', params.file.name);
    formData.append('file', params.file, params.file.name);

    xhr.send(formData);
  });
}

export function getFilePreviewUrl(fileId: string, shareToken?: string): string {
  if (shareToken) {
    return buildApiUrl(`/api/shares/${encodeURIComponent(shareToken)}/preview?fileId=${encodeURIComponent(fileId)}`);
  }
  return buildApiUrl(`/api/files/${encodeURIComponent(fileId)}/preview`);
}

export function getFileDownloadUrl(fileId: string, shareToken?: string): string {
  if (shareToken) {
    return buildApiUrl(`/api/shares/${encodeURIComponent(shareToken)}/download?fileId=${encodeURIComponent(fileId)}`);
  }
  return buildApiUrl(`/api/files/${encodeURIComponent(fileId)}/download`);
}

export async function downloadSelectionZip(folderIds: string[], fileIds: string[]): Promise<void> {
  const res = await fetch(buildApiUrl('/api/files/download-zip'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folderIds, fileIds }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new ApiError(res.status, err?.code || 'ZIP_ERROR', err?.error || 'Не удалось создать архив');
  }

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = 'files-archive.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
}

export async function fetchTrash(): Promise<{ folders: FolderItem[]; files: FileItem[] }> {
  return requestJson('/api/trash');
}

export async function restoreFromTrash(id: string, resourceType: 'folder' | 'file'): Promise<void> {
  await requestJson(`/api/trash/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    body: JSON.stringify({ resourceType }),
  });
}

export async function deletePermanently(id: string, resourceType: 'folder' | 'file'): Promise<void> {
  await requestJson(`/api/trash/${encodeURIComponent(id)}?type=${encodeURIComponent(resourceType)}`, {
    method: 'DELETE',
  });
}

export async function emptyTrash(): Promise<void> {
  await requestJson('/api/trash', { method: 'DELETE' });
}

export async function fetchRecent(): Promise<{ folders: FolderItem[]; files: FileItem[] }> {
  return requestJson('/api/recent');
}

export async function fetchFavorites(): Promise<{ folders: FolderItem[]; files: FileItem[] }> {
  return requestJson('/api/favorites');
}

export async function toggleFavorite(resourceType: 'folder' | 'file', resourceId: string): Promise<{ isFavorite: boolean }> {
  return requestJson('/api/favorites/toggle', {
    method: 'POST',
    body: JSON.stringify({ resourceType, resourceId }),
  });
}

export async function searchWorkspace(
  q: string,
  sortBy: SortField,
  sortDir: SortDirection
): Promise<{ folders: FolderItem[]; files: FileItem[] }> {
  const params = new URLSearchParams({ q, sortBy, sortDir });
  return requestJson(`/api/search?${params.toString()}`);
}

export async function bulkMove(
  folderIds: string[],
  fileIds: string[],
  targetParentId: string | null,
  conflictMode: ConflictMode = 'rename'
): Promise<void> {
  await requestJson('/api/bulk/move', {
    method: 'POST',
    body: JSON.stringify({ folderIds, fileIds, targetParentId, conflictMode }),
  });
}

export async function bulkCopy(
  folderIds: string[],
  fileIds: string[],
  targetParentId: string | null,
  conflictMode: ConflictMode = 'rename'
): Promise<void> {
  await requestJson('/api/bulk/copy', {
    method: 'POST',
    body: JSON.stringify({ folderIds, fileIds, targetParentId, conflictMode }),
  });
}

export async function bulkDelete(folderIds: string[], fileIds: string[]): Promise<void> {
  await requestJson('/api/bulk/delete', {
    method: 'POST',
    body: JSON.stringify({ folderIds, fileIds }),
  });
}

export async function fetchShares(resourceId?: string): Promise<ShareRecord[]> {
  const qs = resourceId ? `?resourceId=${encodeURIComponent(resourceId)}` : '';
  return requestJson<ShareRecord[]>(`/api/shares${qs}`);
}

export async function createShareLink(params: {
  resourceType: 'folder' | 'file';
  resourceId: string;
  permission: 'view' | 'edit';
  expiresInHours?: number | null;
}): Promise<ShareRecord> {
  return requestJson<ShareRecord>('/api/shares', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function revokeShareLink(shareId: string): Promise<ShareRecord> {
  return requestJson<ShareRecord>(`/api/shares/${encodeURIComponent(shareId)}`, {
    method: 'DELETE',
  });
}

export async function fetchPublicShare(token: string, folderId?: string | null): Promise<PublicShareView> {
  const qs = folderId ? `?folderId=${encodeURIComponent(folderId)}` : '';
  return requestJson<PublicShareView>(`/api/shares/${encodeURIComponent(token)}${qs}`);
}

export async function createSharedSubfolder(token: string, name: string, parentId?: string | null): Promise<FolderItem> {
  return requestJson<FolderItem>(`/api/shares/${encodeURIComponent(token)}/folders`, {
    method: 'POST',
    body: JSON.stringify({ name, parentId }),
  });
}
