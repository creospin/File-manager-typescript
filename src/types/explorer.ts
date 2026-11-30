export type SidebarSection = 'my-files' | 'shared' | 'recent' | 'favorites' | 'trash';
export type ViewMode = 'list' | 'grid';
export type SortField = 'name' | 'updatedAt' | 'size' | 'type';
export type SortDirection = 'asc' | 'desc';
export type ConflictMode = 'ask' | 'replace' | 'rename' | 'skip';

export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  itemType: 'folder';
  isFavorite?: boolean;
  isShared?: boolean;
}

export interface FileItem {
  id: string;
  name: string;
  mimeType: string;
  extension: string;
  size: number;
  parentId: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  itemType: 'file';
  isFavorite?: boolean;
  isShared?: boolean;
}

export type ExplorerItem = FolderItem | FileItem;

export interface BreadcrumbItem {
  id: string | null;
  name: string;
}

export interface FolderTreeNode {
  id: string;
  name: string;
  parentId: string | null;
  children: FolderTreeNode[];
}

export interface ShareRecord {
  id: string;
  resourceType: 'folder' | 'file';
  resourceId: string;
  token: string;
  permission: 'view' | 'edit';
  expiresAt: number | null;
  createdAt: number;
  revokedAt: number | null;
  resourceName?: string;
  mimeType?: string;
  size?: number;
  isActive?: boolean;
  isExpired?: boolean;
  isRevoked?: boolean;
}

export interface PublicShareView {
  share: {
    token: string;
    resourceType: 'folder' | 'file';
    permission: 'view' | 'edit';
    expiresAt: number | null;
  };
  resourceType: 'folder' | 'file';
  file: FileItem | null;
  folder: FolderItem | null;
  breadcrumbs: BreadcrumbItem[];
  folders: FolderItem[];
  files: FileItem[];
}

export interface UploadTask {
  id: string;
  file: File;
  fileName: string;
  parentId: string | null;
  progress: number;
  status: 'queued' | 'uploading' | 'done' | 'error' | 'conflict' | 'skipped';
  error?: string;
}

export interface ConflictState {
  taskId?: string;
  actionType: 'upload' | 'create-folder' | 'move' | 'copy';
  itemName: string;
  itemType: 'folder' | 'file';
  onResolve: (mode: ConflictMode) => Promise<void>;
}

export interface ContextMenuState {
  x: number;
  y: number;
  item: ExplorerItem;
  isMobileSheet: boolean;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}
