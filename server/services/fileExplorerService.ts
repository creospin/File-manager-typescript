import crypto from 'crypto';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { db, sqlite } from '../db/index.ts';
import { favorites, files, folders, shares, type FileRow, type FolderRow, type ShareRow } from '../db/schema.ts';
import * as repo from '../repositories/fileSystemRepo.ts';
import {
  copyStoredFile,
  deleteStoredFile,
  moveTempToStorage,
  safeUnlinkTemp,
} from '../storage/diskStorage.ts';
import {
  decodeOriginalFilename,
  extractExtension,
  generateShareToken,
  generateStorageKey,
  resolveSafeMimeType,
  sanitizeItemName,
  splitNameAndExt,
} from '../utils/sanitize.ts';

export class AppError extends Error {
  statusCode: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(statusCode: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export type ConflictMode = 'ask' | 'replace' | 'rename' | 'skip';
export type SortField = 'name' | 'updatedAt' | 'size' | 'type';
export type SortDirection = 'asc' | 'desc';

export interface PublicFolderDTO {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  itemType: 'folder';
  isFavorite?: boolean;
  isShared?: boolean;
  childCount?: number;
}

export interface PublicFileDTO {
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

export function toPublicFolder(row: FolderRow, isFavorite = false, isShared = false, childCount?: number): PublicFolderDTO {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
    itemType: 'folder',
    isFavorite,
    isShared,
    childCount,
  };
}

export function toPublicFile(row: FileRow, isFavorite = false, isShared = false): PublicFileDTO {
  return {
    id: row.id,
    name: row.name,
    mimeType: row.mimeType,
    extension: row.extension,
    size: row.size,
    parentId: row.parentId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
    itemType: 'file',
    isFavorite,
    isShared,
  };
}

function sortItems<T extends { name: string; updatedAt: number }>(
  items: T[],
  sortBy: SortField,
  sortDir: SortDirection,
  getSize: (item: T) => number,
  getType: (item: T) => string
): T[] {
  const dir = sortDir === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'name') {
      cmp = a.name.localeCompare(b.name, 'ru', { numeric: true, sensitivity: 'base' });
    } else if (sortBy === 'updatedAt') {
      cmp = a.updatedAt - b.updatedAt;
    } else if (sortBy === 'size') {
      cmp = getSize(a) - getSize(b);
    } else if (sortBy === 'type') {
      cmp = getType(a).localeCompare(getType(b), 'ru');
    }
    if (cmp === 0) {
      cmp = a.name.localeCompare(b.name, 'ru', { numeric: true, sensitivity: 'base' });
    }
    return cmp * dir;
  });
}

async function generateUniqueFolderName(workspaceId: string, parentId: string | null, desiredName: string): Promise<string> {
  let candidate = desiredName;
  let counter = 1;
  while (await repo.findActiveConflictFolder(workspaceId, parentId, candidate)) {
    candidate = `${desiredName} (${counter})`;
    counter += 1;
  }
  return candidate;
}

async function generateUniqueFileName(workspaceId: string, parentId: string | null, desiredName: string): Promise<string> {
  let candidate = desiredName;
  let counter = 1;
  const { base, ext } = splitNameAndExt(desiredName);
  while (await repo.findActiveConflictFile(workspaceId, parentId, candidate)) {
    candidate = `${base} (${counter})${ext}`;
    counter += 1;
  }
  return candidate;
}

export async function buildBreadcrumbs(workspaceId: string, folderId: string | null): Promise<BreadcrumbItem[]> {
  const trail: BreadcrumbItem[] = [{ id: null, name: 'Мои файлы' }];
  if (!folderId) return trail;

  const allFolders = await repo.listAllActiveFolders(workspaceId);
  const byId = new Map(allFolders.map((f) => [f.id, f]));
  const chain: BreadcrumbItem[] = [];
  const visited = new Set<string>();

  let currentId: string | null = folderId;
  while (currentId) {
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const folder = byId.get(currentId);
    if (!folder) break;
    chain.unshift({ id: folder.id, name: folder.name });
    currentId = folder.parentId;
  }

  return [...trail, ...chain];
}

export async function getFolderDetails(workspaceId: string, folderId: string) {
  if (folderId === 'root') {
    return {
      id: null,
      name: 'Мои файлы',
      parentId: null,
      breadcrumbs: [{ id: null, name: 'Мои файлы' }],
    };
  }
  const folder = await repo.findActiveFolderById(workspaceId, folderId);
  if (!folder) {
    throw new AppError(404, 'NOT_FOUND', 'Папка не найдена');
  }
  const breadcrumbs = await buildBreadcrumbs(workspaceId, folder.id);
  return {
    ...toPublicFolder(folder),
    breadcrumbs,
  };
}

export async function getFolderContents(
  workspaceId: string,
  folderId: string | null,
  options: {
    sortBy?: SortField;
    sortDir?: SortDirection;
    page?: number;
    limit?: number;
    typeFilter?: string;
  } = {}
) {
  const resolvedId = folderId === 'root' || !folderId ? null : folderId;
  let currentFolder: PublicFolderDTO | null = null;

  if (resolvedId) {
    const found = await repo.findActiveFolderById(workspaceId, resolvedId);
    if (!found) {
      throw new AppError(404, 'NOT_FOUND', 'Папка не найдена');
    }
    currentFolder = toPublicFolder(found);
  }

  const [rawFolders, rawFiles, favRows, breadcrumbs] = await Promise.all([
    repo.listActiveFoldersInParent(workspaceId, resolvedId),
    repo.listActiveFilesInParent(workspaceId, resolvedId),
    repo.listFavoritesForWorkspace(workspaceId),
    buildBreadcrumbs(workspaceId, resolvedId),
  ]);

  const favFolderIds = new Set(favRows.filter((f) => f.resourceType === 'folder').map((f) => f.resourceId));
  const favFileIds = new Set(favRows.filter((f) => f.resourceType === 'file').map((f) => f.resourceId));
  const allIds = [...rawFolders.map((f) => f.id), ...rawFiles.map((f) => f.id)];
  const sharedSet = await repo.getActiveSharesForResources(workspaceId, allIds);

  const sortBy = options.sortBy || 'name';
  const sortDir = options.sortDir || 'asc';

  let folderDtos = rawFolders.map((f) => toPublicFolder(f, favFolderIds.has(f.id), sharedSet.has(f.id)));
  let fileDtos = rawFiles.map((f) => toPublicFile(f, favFileIds.has(f.id), sharedSet.has(f.id)));

  if (options.typeFilter && options.typeFilter !== 'all') {
    if (options.typeFilter === 'folders') {
      fileDtos = [];
    } else if (options.typeFilter === 'images') {
      folderDtos = [];
      fileDtos = fileDtos.filter((f) => f.mimeType.startsWith('image/'));
    } else if (options.typeFilter === 'videos') {
      folderDtos = [];
      fileDtos = fileDtos.filter((f) => f.mimeType.startsWith('video/'));
    } else if (options.typeFilter === 'audio') {
      folderDtos = [];
      fileDtos = fileDtos.filter((f) => f.mimeType.startsWith('audio/'));
    } else if (options.typeFilter === 'documents') {
      folderDtos = [];
      fileDtos = fileDtos.filter(
        (f) =>
          f.mimeType === 'application/pdf' ||
          f.mimeType.startsWith('text/') ||
          ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'md', 'txt', 'csv', 'json'].includes(f.extension)
      );
    }
  }

  folderDtos = sortItems(
    folderDtos,
    sortBy,
    sortDir,
    () => 0,
    () => 'Папка'
  );
  fileDtos = sortItems(
    fileDtos,
    sortBy,
    sortDir,
    (f) => f.size,
    (f) => f.extension || f.mimeType
  );

  const page = Math.max(1, options.page || 1);
  const limit = Math.min(500, Math.max(1, options.limit || 200));
  const totalCount = folderDtos.length + fileDtos.length;

  // Paginate combined list keeping folders first
  const combinedCount = folderDtos.length + fileDtos.length;
  const start = (page - 1) * limit;
  const end = start + limit;
  const pagedFolders = folderDtos.slice(start, Math.min(end, folderDtos.length));
  const fileStart = Math.max(0, start - folderDtos.length);
  const fileEnd = Math.max(0, end - folderDtos.length);
  const pagedFiles = fileDtos.slice(fileStart, fileEnd);

  return {
    folder: currentFolder,
    breadcrumbs,
    folders: pagedFolders,
    files: pagedFiles,
    totalCount,
    page,
    limit,
    hasMore: end < combinedCount,
  };
}

export async function getFolderTree(workspaceId: string): Promise<FolderTreeNode[]> {
  const allFolders = await repo.listAllActiveFolders(workspaceId);
  const nodeMap = new Map<string, FolderTreeNode>();
  for (const f of allFolders) {
    nodeMap.set(f.id, {
      id: f.id,
      name: f.name,
      parentId: f.parentId,
      children: [],
    });
  }
  const roots: FolderTreeNode[] = [];
  for (const node of nodeMap.values()) {
    if (node.parentId && nodeMap.has(node.parentId)) {
      nodeMap.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const sortTree = (nodes: FolderTreeNode[]) => {
    nodes.sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true, sensitivity: 'base' }));
    for (const n of nodes) sortTree(n.children);
  };
  sortTree(roots);
  return roots;
}

export async function createFolder(
  workspaceId: string,
  rawName: string,
  parentId: string | null = null,
  conflictMode: ConflictMode = 'ask'
): Promise<PublicFolderDTO> {
  const cleanName = sanitizeItemName(rawName);
  const targetParentId = parentId === 'root' || !parentId ? null : parentId;

  if (targetParentId) {
    const parent = await repo.findActiveFolderById(workspaceId, targetParentId);
    if (!parent) {
      throw new AppError(404, 'NOT_FOUND', 'Родительская папка не найдена');
    }
  }

  const existing = await repo.findActiveConflictFolder(workspaceId, targetParentId, cleanName);
  let finalName = cleanName;

  if (existing) {
    if (conflictMode === 'skip') {
      return toPublicFolder(existing);
    }
    if (conflictMode === 'rename') {
      finalName = await generateUniqueFolderName(workspaceId, targetParentId, cleanName);
    } else if (conflictMode === 'replace') {
      return toPublicFolder(existing);
    } else {
      throw new AppError(409, 'CONFLICT', `Папка «${cleanName}» уже существует`, {
        conflictName: cleanName,
        existingId: existing.id,
        existingType: 'folder',
      });
    }
  }

  const now = Date.now();
  const newFolder: FolderRow = {
    id: crypto.randomUUID(),
    name: finalName,
    parentId: targetParentId,
    workspaceId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };

  await db.insert(folders).values(newFolder);
  await repo.logActivity(crypto.randomUUID(), workspaceId, 'create_folder', 'folder', newFolder.id, newFolder.name, now);

  return toPublicFolder(newFolder);
}

export async function renameFolder(workspaceId: string, folderId: string, rawName: string): Promise<PublicFolderDTO> {
  const cleanName = sanitizeItemName(rawName);
  const existing = await repo.findActiveFolderById(workspaceId, folderId);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Папка не найдена');
  }

  const conflict = await repo.findActiveConflictFolder(workspaceId, existing.parentId, cleanName, folderId);
  if (conflict) {
    throw new AppError(409, 'CONFLICT', `Папка «${cleanName}» уже существует`, {
      conflictName: cleanName,
      existingId: conflict.id,
      existingType: 'folder',
    });
  }

  const now = Date.now();
  await db
    .update(folders)
    .set({ name: cleanName, updatedAt: now })
    .where(and(eq(folders.id, folderId), eq(folders.workspaceId, workspaceId)));

  await repo.logActivity(crypto.randomUUID(), workspaceId, 'rename', 'folder', folderId, cleanName, now);
  return toPublicFolder({ ...existing, name: cleanName, updatedAt: now });
}

async function isDescendantFolder(workspaceId: string, candidateId: string, ancestorId: string): Promise<boolean> {
  if (candidateId === ancestorId) return true;
  const allFolders = await repo.listAllActiveFolders(workspaceId);
  const parentById = new Map(allFolders.map((f) => [f.id, f.parentId]));
  let current: string | null | undefined = candidateId;
  const visited = new Set<string>();
  while (current) {
    if (current === ancestorId) return true;
    if (visited.has(current)) break;
    visited.add(current);
    current = parentById.get(current);
  }
  return false;
}

export async function moveFolder(
  workspaceId: string,
  folderId: string,
  targetParentId: string | null,
  conflictMode: ConflictMode = 'ask'
): Promise<PublicFolderDTO> {
  const resolvedTarget = targetParentId === 'root' || !targetParentId ? null : targetParentId;
  const source = await repo.findActiveFolderById(workspaceId, folderId);
  if (!source) {
    throw new AppError(404, 'NOT_FOUND', 'Папка не найдена');
  }

  if (source.parentId === resolvedTarget) {
    return toPublicFolder(source);
  }

  if (resolvedTarget) {
    const targetFolder = await repo.findActiveFolderById(workspaceId, resolvedTarget);
    if (!targetFolder) {
      throw new AppError(404, 'NOT_FOUND', 'Целевая папка не найдена');
    }
    const cycle = await isDescendantFolder(workspaceId, resolvedTarget, folderId);
    if (cycle) {
      throw new AppError(400, 'CYCLE_ERROR', 'Нельзя переместить папку внутрь самой себя или её подпапок');
    }
  }

  let finalName = source.name;
  const conflict = await repo.findActiveConflictFolder(workspaceId, resolvedTarget, source.name, folderId);
  if (conflict) {
    if (conflictMode === 'skip') {
      return toPublicFolder(source);
    }
    if (conflictMode === 'rename') {
      finalName = await generateUniqueFolderName(workspaceId, resolvedTarget, source.name);
    } else {
      throw new AppError(409, 'CONFLICT', `В целевой папке уже есть папка «${source.name}»`, {
        conflictName: source.name,
        existingId: conflict.id,
        existingType: 'folder',
      });
    }
  }

  const now = Date.now();
  await db
    .update(folders)
    .set({ parentId: resolvedTarget, name: finalName, updatedAt: now })
    .where(and(eq(folders.id, folderId), eq(folders.workspaceId, workspaceId)));

  await repo.logActivity(crypto.randomUUID(), workspaceId, 'move', 'folder', folderId, finalName, now);
  return toPublicFolder({ ...source, parentId: resolvedTarget, name: finalName, updatedAt: now });
}

export async function copyFolder(
  workspaceId: string,
  folderId: string,
  targetParentId: string | null,
  conflictMode: ConflictMode = 'rename'
): Promise<PublicFolderDTO> {
  const resolvedTarget = targetParentId === 'root' || !targetParentId ? null : targetParentId;
  const source = await repo.findActiveFolderById(workspaceId, folderId);
  if (!source) {
    throw new AppError(404, 'NOT_FOUND', 'Исходная папка не найдена');
  }

  if (resolvedTarget) {
    const targetFolder = await repo.findActiveFolderById(workspaceId, resolvedTarget);
    if (!targetFolder) {
      throw new AppError(404, 'NOT_FOUND', 'Целевая папка не найдена');
    }
    const cycle = await isDescendantFolder(workspaceId, resolvedTarget, folderId);
    if (cycle) {
      throw new AppError(400, 'CYCLE_ERROR', 'Нельзя скопировать папку внутрь самой себя или её подпапок');
    }
  }

  let rootCopyName = source.name;
  const conflict = await repo.findActiveConflictFolder(workspaceId, resolvedTarget, source.name);
  if (conflict) {
    if (conflictMode === 'skip') {
      return toPublicFolder(conflict);
    }
    if (conflictMode === 'rename') {
      rootCopyName = await generateUniqueFolderName(workspaceId, resolvedTarget, source.name);
    } else if (conflictMode === 'ask') {
      throw new AppError(409, 'CONFLICT', `В целевой папке уже есть папка «${source.name}»`, {
        conflictName: source.name,
        existingId: conflict.id,
        existingType: 'folder',
      });
    }
  }

  // Gather entire active subtree
  const allFolders = await repo.listAllActiveFolders(workspaceId);
  const allFiles = await repo.listAllActiveFiles(workspaceId);
  const childrenByParent = new Map<string, FolderRow[]>();
  for (const f of allFolders) {
    if (f.parentId) {
      const list = childrenByParent.get(f.parentId) || [];
      list.push(f);
      childrenByParent.set(f.parentId, list);
    }
  }
  const filesByParent = new Map<string, FileRow[]>();
  for (const file of allFiles) {
    if (file.parentId) {
      const list = filesByParent.get(file.parentId) || [];
      list.push(file);
      filesByParent.set(file.parentId, list);
    }
  }

  const now = Date.now();
  const folderInserts: FolderRow[] = [];
  const fileInserts: FileRow[] = [];
  const diskCopies: Array<{ srcKey: string; destKey: string }> = [];

  const queue: Array<{ srcFolder: FolderRow; newParentId: string | null; overrideName?: string }> = [
    { srcFolder: source, newParentId: resolvedTarget, overrideName: rootCopyName },
  ];

  while (queue.length > 0) {
    const { srcFolder, newParentId, overrideName } = queue.shift()!;
    const newFolderId = crypto.randomUUID();
    folderInserts.push({
      id: newFolderId,
      name: overrideName || srcFolder.name,
      parentId: newParentId,
      workspaceId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    const childFiles = filesByParent.get(srcFolder.id) || [];
    for (const f of childFiles) {
      const newStorageKey = generateStorageKey();
      diskCopies.push({ srcKey: f.storageKey, destKey: newStorageKey });
      fileInserts.push({
        id: crypto.randomUUID(),
        name: f.name,
        storageKey: newStorageKey,
        mimeType: f.mimeType,
        extension: f.extension,
        size: f.size,
        parentId: newFolderId,
        workspaceId,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });
    }

    const childFolders = childrenByParent.get(srcFolder.id) || [];
    for (const sub of childFolders) {
      queue.push({ srcFolder: sub, newParentId: newFolderId });
    }
  }

  // Copy physical files first, clean up all created copies if any fail
  const copiedKeys: string[] = [];
  try {
    for (const pair of diskCopies) {
      await copyStoredFile(pair.srcKey, pair.destKey);
      copiedKeys.push(pair.destKey);
    }

    const runTx = sqlite.transaction(() => {
      for (const fld of folderInserts) {
        db.insert(folders).values(fld).run();
      }
      for (const fl of fileInserts) {
        db.insert(files).values(fl).run();
      }
    });
    runTx();
  } catch (err) {
    for (const key of copiedKeys) {
      await deleteStoredFile(key);
    }
    throw err;
  }

  const rootInserted = folderInserts[0];
  await repo.logActivity(crypto.randomUUID(), workspaceId, 'copy', 'folder', rootInserted.id, rootInserted.name, now);
  return toPublicFolder(rootInserted);
}

export async function softDeleteFolder(workspaceId: string, folderId: string): Promise<void> {
  const folder = await repo.findActiveFolderById(workspaceId, folderId);
  if (!folder) {
    throw new AppError(404, 'NOT_FOUND', 'Папка не найдена');
  }

  const allFolders = await repo.listAllActiveFolders(workspaceId);
  const allFiles = await repo.listAllActiveFiles(workspaceId);

  const folderIdsToDelete = new Set<string>([folderId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const f of allFolders) {
      if (f.parentId && folderIdsToDelete.has(f.parentId) && !folderIdsToDelete.has(f.id)) {
        folderIdsToDelete.add(f.id);
        expanded = true;
      }
    }
  }

  const fileIdsToDelete = allFiles
    .filter((file) => file.parentId && folderIdsToDelete.has(file.parentId))
    .map((file) => file.id);

  const now = Date.now();
  const folderList = Array.from(folderIdsToDelete);

  const runTx = sqlite.transaction(() => {
    db.update(folders)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(folders.workspaceId, workspaceId), inArray(folders.id, folderList)))
      .run();

    if (fileIdsToDelete.length > 0) {
      db.update(files)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(files.workspaceId, workspaceId), inArray(files.id, fileIdsToDelete)))
        .run();
    }
  });
  runTx();

  await repo.logActivity(crypto.randomUUID(), workspaceId, 'trash', 'folder', folder.id, folder.name, now);
}

export async function getFileDetails(workspaceId: string, fileId: string): Promise<PublicFileDTO & { breadcrumbs: BreadcrumbItem[] }> {
  const file = await repo.findActiveFileById(workspaceId, fileId);
  if (!file) {
    throw new AppError(404, 'NOT_FOUND', 'Файл не найден');
  }
  const [breadcrumbs, favRows, sharedSet] = await Promise.all([
    buildBreadcrumbs(workspaceId, file.parentId),
    repo.listFavoritesForWorkspace(workspaceId),
    repo.getActiveSharesForResources(workspaceId, [file.id]),
  ]);
  const isFav = favRows.some((f) => f.resourceType === 'file' && f.resourceId === file.id);
  return {
    ...toPublicFile(file, isFav, sharedSet.has(file.id)),
    breadcrumbs,
  };
}

export async function getInternalFileRecord(workspaceId: string, fileId: string): Promise<FileRow> {
  const file = await repo.findActiveFileById(workspaceId, fileId);
  if (!file) {
    throw new AppError(404, 'NOT_FOUND', 'Файл не найден');
  }
  return file;
}

export async function uploadFile(
  workspaceId: string,
  params: {
    tempPath: string;
    originalName: string;
    mimeType: string;
    size: number;
    parentId: string | null;
    conflictMode: ConflictMode;
  }
): Promise<PublicFileDTO> {
  const decodedName = decodeOriginalFilename(params.originalName);
  const cleanName = sanitizeItemName(decodedName);
  const resolvedParentId = params.parentId === 'root' || !params.parentId ? null : params.parentId;

  if (resolvedParentId) {
    const parent = await repo.findActiveFolderById(workspaceId, resolvedTarget(resolvedParentId));
    if (!parent) {
      await safeUnlinkTemp(params.tempPath);
      throw new AppError(404, 'NOT_FOUND', 'Целевая папка не найдена');
    }
  }

  const existing = await repo.findActiveConflictFile(workspaceId, resolvedParentId, cleanName);
  let finalName = cleanName;
  let replaceExisting: FileRow | undefined;

  if (existing) {
    if (params.conflictMode === 'skip') {
      await safeUnlinkTemp(params.tempPath);
      return toPublicFile(existing);
    }
    if (params.conflictMode === 'rename') {
      finalName = await generateUniqueFileName(workspaceId, resolvedParentId, cleanName);
    } else if (params.conflictMode === 'replace') {
      replaceExisting = existing;
    } else {
      await safeUnlinkTemp(params.tempPath);
      throw new AppError(409, 'CONFLICT', `Файл «${cleanName}» уже существует`, {
        conflictName: cleanName,
        existingId: existing.id,
        existingType: 'file',
      });
    }
  }

  const storageKey = generateStorageKey();
  const extension = extractExtension(finalName);
  const mimeType = resolveSafeMimeType(finalName, params.mimeType);
  const now = Date.now();

  try {
    await moveTempToStorage(params.tempPath, storageKey);
  } catch (err) {
    await safeUnlinkTemp(params.tempPath);
    throw new AppError(500, 'STORAGE_ERROR', 'Не удалось сохранить файл на сервере');
  }

  try {
    if (replaceExisting) {
      const oldStorageKey = replaceExisting.storageKey;
      await db
        .update(files)
        .set({
          storageKey,
          mimeType,
          extension,
          size: params.size,
          updatedAt: now,
        })
        .where(and(eq(files.id, replaceExisting.id), eq(files.workspaceId, workspaceId)));
      await deleteStoredFile(oldStorageKey);
      await repo.logActivity(crypto.randomUUID(), workspaceId, 'upload_replace', 'file', replaceExisting.id, finalName, now);
      return toPublicFile({
        ...replaceExisting,
        storageKey,
        mimeType,
        extension,
        size: params.size,
        updatedAt: now,
      });
    }

    const newFile: FileRow = {
      id: crypto.randomUUID(),
      name: finalName,
      storageKey,
      mimeType,
      extension,
      size: params.size,
      parentId: resolvedParentId,
      workspaceId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await db.insert(files).values(newFile);
    await repo.logActivity(crypto.randomUUID(), workspaceId, 'upload', 'file', newFile.id, newFile.name, now);
    return toPublicFile(newFile);
  } catch (err) {
    await deleteStoredFile(storageKey);
    throw err;
  }
}

function resolvedTarget(id: string): string {
  return id;
}

export async function renameFile(workspaceId: string, fileId: string, rawName: string): Promise<PublicFileDTO> {
  const cleanName = sanitizeItemName(rawName);
  const existing = await repo.findActiveFileById(workspaceId, fileId);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Файл не найден');
  }

  const conflict = await repo.findActiveConflictFile(workspaceId, existing.parentId, cleanName, fileId);
  if (conflict) {
    throw new AppError(409, 'CONFLICT', `Файл «${cleanName}» уже существует`, {
      conflictName: cleanName,
      existingId: conflict.id,
      existingType: 'file',
    });
  }

  const extension = extractExtension(cleanName);
  const mimeType = resolveSafeMimeType(cleanName, existing.mimeType);
  const now = Date.now();

  await db
    .update(files)
    .set({ name: cleanName, extension, mimeType, updatedAt: now })
    .where(and(eq(files.id, fileId), eq(files.workspaceId, workspaceId)));

  await repo.logActivity(crypto.randomUUID(), workspaceId, 'rename', 'file', fileId, cleanName, now);
  return toPublicFile({ ...existing, name: cleanName, extension, mimeType, updatedAt: now });
}

export async function moveFile(
  workspaceId: string,
  fileId: string,
  targetParentId: string | null,
  conflictMode: ConflictMode = 'ask'
): Promise<PublicFileDTO> {
  const resolvedParent = targetParentId === 'root' || !targetParentId ? null : targetParentId;
  const source = await repo.findActiveFileById(workspaceId, fileId);
  if (!source) {
    throw new AppError(404, 'NOT_FOUND', 'Файл не найден');
  }

  if (source.parentId === resolvedParent) {
    return toPublicFile(source);
  }

  if (resolvedParent) {
    const targetFolder = await repo.findActiveFolderById(workspaceId, resolvedParent);
    if (!targetFolder) {
      throw new AppError(404, 'NOT_FOUND', 'Целевая папка не найдена');
    }
  }

  let finalName = source.name;
  let replaceTarget: FileRow | undefined;
  const conflict = await repo.findActiveConflictFile(workspaceId, resolvedParent, source.name, fileId);

  if (conflict) {
    if (conflictMode === 'skip') {
      return toPublicFile(source);
    }
    if (conflictMode === 'rename') {
      finalName = await generateUniqueFileName(workspaceId, resolvedParent, source.name);
    } else if (conflictMode === 'replace') {
      replaceTarget = conflict;
    } else {
      throw new AppError(409, 'CONFLICT', `В целевой папке уже есть файл «${source.name}»`, {
        conflictName: source.name,
        existingId: conflict.id,
        existingType: 'file',
      });
    }
  }

  const now = Date.now();
  const tx = sqlite.transaction(() => {
    if (replaceTarget) {
      db.delete(files).where(eq(files.id, replaceTarget.id)).run();
    }
    db.update(files)
      .set({ parentId: resolvedParent, name: finalName, updatedAt: now })
      .where(and(eq(files.id, fileId), eq(files.workspaceId, workspaceId)))
      .run();
  });
  tx();

  if (replaceTarget) {
    await deleteStoredFile(replaceTarget.storageKey);
  }

  await repo.logActivity(crypto.randomUUID(), workspaceId, 'move', 'file', fileId, finalName, now);
  return toPublicFile({ ...source, parentId: resolvedParent, name: finalName, updatedAt: now });
}

export async function copyFile(
  workspaceId: string,
  fileId: string,
  targetParentId: string | null,
  conflictMode: ConflictMode = 'rename'
): Promise<PublicFileDTO> {
  const resolvedParent = targetParentId === 'root' || !targetParentId ? null : targetParentId;
  const source = await repo.findActiveFileById(workspaceId, fileId);
  if (!source) {
    throw new AppError(404, 'NOT_FOUND', 'Файл не найден');
  }

  if (resolvedParent) {
    const targetFolder = await repo.findActiveFolderById(workspaceId, resolvedParent);
    if (!targetFolder) {
      throw new AppError(404, 'NOT_FOUND', 'Целевая папка не найдена');
    }
  }

  let finalName = source.name;
  let replaceTarget: FileRow | undefined;
  const conflict = await repo.findActiveConflictFile(workspaceId, resolvedParent, source.name);

  if (conflict) {
    if (conflictMode === 'skip') {
      return toPublicFile(conflict);
    }
    if (conflictMode === 'rename') {
      finalName = await generateUniqueFileName(workspaceId, resolvedParent, source.name);
    } else if (conflictMode === 'replace') {
      replaceTarget = conflict;
    } else {
      throw new AppError(409, 'CONFLICT', `В целевой папке уже есть файл «${source.name}»`, {
        conflictName: source.name,
        existingId: conflict.id,
        existingType: 'file',
      });
    }
  }

  const newStorageKey = generateStorageKey();
  await copyStoredFile(source.storageKey, newStorageKey);

  const now = Date.now();
  const newFile: FileRow = {
    id: crypto.randomUUID(),
    name: finalName,
    storageKey: newStorageKey,
    mimeType: source.mimeType,
    extension: source.extension,
    size: source.size,
    parentId: resolvedParent,
    workspaceId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };

  try {
    const tx = sqlite.transaction(() => {
      if (replaceTarget) {
        db.delete(files).where(eq(files.id, replaceTarget.id)).run();
      }
      db.insert(files).values(newFile).run();
    });
    tx();
  } catch (err) {
    await deleteStoredFile(newStorageKey);
    throw err;
  }

  if (replaceTarget) {
    await deleteStoredFile(replaceTarget.storageKey);
  }

  await repo.logActivity(crypto.randomUUID(), workspaceId, 'copy', 'file', newFile.id, newFile.name, now);
  return toPublicFile(newFile);
}

export async function softDeleteFile(workspaceId: string, fileId: string): Promise<void> {
  const file = await repo.findActiveFileById(workspaceId, fileId);
  if (!file) {
    throw new AppError(404, 'NOT_FOUND', 'Файл не найден');
  }
  const now = Date.now();
  await db
    .update(files)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(files.id, fileId), eq(files.workspaceId, workspaceId)));

  await repo.logActivity(crypto.randomUUID(), workspaceId, 'trash', 'file', file.id, file.name, now);
}

export async function getTrashItems(workspaceId: string) {
  const [deletedFolders, deletedFiles, allFolders] = await Promise.all([
    repo.listDeletedFolders(workspaceId),
    repo.listDeletedFiles(workspaceId),
    repo.listAllFoldersForWorkspace(workspaceId),
  ]);

  const folderMap = new Map(allFolders.map((f) => [f.id, f]));

  // Only show top-level deleted entries (not nested items deleted as part of a deleted parent at the same timestamp)
  const topFolders = deletedFolders.filter((fld) => {
    if (!fld.parentId) return true;
    const parent = folderMap.get(fld.parentId);
    if (!parent || !parent.deletedAt) return true;
    return parent.deletedAt !== fld.deletedAt;
  });

  const topFiles = deletedFiles.filter((fl) => {
    if (!fl.parentId) return true;
    const parent = folderMap.get(fl.parentId);
    if (!parent || !parent.deletedAt) return true;
    return parent.deletedAt !== fl.deletedAt;
  });

  return {
    folders: topFolders.map((f) => toPublicFolder(f)),
    files: topFiles.map((f) => toPublicFile(f)),
  };
}

export async function restoreTrashItem(workspaceId: string, id: string, resourceType?: 'folder' | 'file') {
  const targetFolder = resourceType !== 'file' ? await repo.findAnyFolderById(workspaceId, id) : undefined;
  if (targetFolder && targetFolder.deletedAt !== null) {
    const deletedTs = targetFolder.deletedAt;
    const allFolders = await repo.listAllFoldersForWorkspace(workspaceId);
    const allFiles = await repo.listAllFilesForWorkspace(workspaceId);

    // Check if parent folder is still active; if deleted or missing, restore to root
    let restoreParentId = targetFolder.parentId;
    if (restoreParentId) {
      const parent = allFolders.find((f) => f.id === restoreParentId);
      if (!parent || parent.deletedAt !== null) {
        restoreParentId = null;
      }
    }

    // Check name conflict at destination
    const finalName = await generateUniqueFolderName(workspaceId, restoreParentId, targetFolder.name);

    // Collect subtree deleted together with this folder
    const subtreeFolderIds = new Set<string>([targetFolder.id]);
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const f of allFolders) {
        if (f.parentId && subtreeFolderIds.has(f.parentId) && f.deletedAt === deletedTs && !subtreeFolderIds.has(f.id)) {
          subtreeFolderIds.add(f.id);
          expanded = true;
        }
      }
    }

    const subtreeFileIds = allFiles
      .filter((fl) => fl.parentId && subtreeFolderIds.has(fl.parentId) && fl.deletedAt === deletedTs)
      .map((fl) => fl.id);

    const now = Date.now();
    const tx = sqlite.transaction(() => {
      db.update(folders)
        .set({ deletedAt: null, updatedAt: now })
        .where(and(eq(folders.workspaceId, workspaceId), inArray(folders.id, Array.from(subtreeFolderIds))))
        .run();
      db.update(folders)
        .set({ parentId: restoreParentId, name: finalName, updatedAt: now })
        .where(eq(folders.id, targetFolder.id))
        .run();
      if (subtreeFileIds.length > 0) {
        db.update(files)
          .set({ deletedAt: null, updatedAt: now })
          .where(and(eq(files.workspaceId, workspaceId), inArray(files.id, subtreeFileIds)))
          .run();
      }
    });
    tx();
    await repo.logActivity(crypto.randomUUID(), workspaceId, 'restore', 'folder', targetFolder.id, finalName, now);
    return { restoredType: 'folder', id: targetFolder.id };
  }

  const targetFile = resourceType !== 'folder' ? await repo.findAnyFileById(workspaceId, id) : undefined;
  if (targetFile && targetFile.deletedAt !== null) {
    let restoreParentId = targetFile.parentId;
    if (restoreParentId) {
      const parent = await repo.findActiveFolderById(workspaceId, restoreParentId);
      if (!parent) {
        restoreParentId = null;
      }
    }
    const finalName = await generateUniqueFileName(workspaceId, restoreParentId, targetFile.name);
    const now = Date.now();
    await db
      .update(files)
      .set({ deletedAt: null, parentId: restoreParentId, name: finalName, updatedAt: now })
      .where(and(eq(files.id, targetFile.id), eq(files.workspaceId, workspaceId)));
    await repo.logActivity(crypto.randomUUID(), workspaceId, 'restore', 'file', targetFile.id, finalName, now);
    return { restoredType: 'file', id: targetFile.id };
  }

  throw new AppError(404, 'NOT_FOUND', 'Объект в корзине не найден');
}

export async function permanentlyDeleteTrashItem(workspaceId: string, id: string, resourceType?: 'folder' | 'file') {
  const targetFolder = resourceType !== 'file' ? await repo.findAnyFolderById(workspaceId, id) : undefined;
  if (targetFolder && targetFolder.deletedAt !== null) {
    const allFolders = await repo.listAllFoldersForWorkspace(workspaceId);
    const allFiles = await repo.listAllFilesForWorkspace(workspaceId);

    const subtreeIds = new Set<string>([targetFolder.id]);
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const f of allFolders) {
        if (f.parentId && subtreeIds.has(f.parentId) && !subtreeIds.has(f.id)) {
          subtreeIds.add(f.id);
          expanded = true;
        }
      }
    }

    const filesToRemove = allFiles.filter((fl) => fl.parentId && subtreeIds.has(fl.parentId));
    const folderIds = Array.from(subtreeIds);

    const tx = sqlite.transaction(() => {
      db.delete(shares)
        .where(and(eq(shares.workspaceId, workspaceId), inArray(shares.resourceId, [...folderIds, ...filesToRemove.map((f) => f.id)])))
        .run();
      db.delete(favorites)
        .where(and(eq(favorites.workspaceId, workspaceId), inArray(favorites.resourceId, [...folderIds, ...filesToRemove.map((f) => f.id)])))
        .run();
      db.delete(folders)
        .where(and(eq(folders.workspaceId, workspaceId), eq(folders.id, targetFolder.id)))
        .run();
    });
    tx();

    for (const fl of filesToRemove) {
      await deleteStoredFile(fl.storageKey);
    }
    return;
  }

  const targetFile = resourceType !== 'folder' ? await repo.findAnyFileById(workspaceId, id) : undefined;
  if (targetFile && targetFile.deletedAt !== null) {
    const tx = sqlite.transaction(() => {
      db.delete(shares)
        .where(and(eq(shares.workspaceId, workspaceId), eq(shares.resourceId, targetFile.id)))
        .run();
      db.delete(favorites)
        .where(and(eq(favorites.workspaceId, workspaceId), eq(favorites.resourceId, targetFile.id)))
        .run();
      db.delete(files)
        .where(and(eq(files.workspaceId, workspaceId), eq(files.id, targetFile.id)))
        .run();
    });
    tx();
    await deleteStoredFile(targetFile.storageKey);
    return;
  }

  throw new AppError(404, 'NOT_FOUND', 'Объект в корзине не найден');
}

export async function emptyTrash(workspaceId: string): Promise<void> {
  const [deletedFolders, deletedFiles] = await Promise.all([
    repo.listDeletedFolders(workspaceId),
    repo.listDeletedFiles(workspaceId),
  ]);

  const folderIds = deletedFolders.map((f) => f.id);
  const fileIds = deletedFiles.map((f) => f.id);
  const allIds = [...folderIds, ...fileIds];

  const tx = sqlite.transaction(() => {
    if (allIds.length > 0) {
      db.delete(shares)
        .where(and(eq(shares.workspaceId, workspaceId), inArray(shares.resourceId, allIds)))
        .run();
      db.delete(favorites)
        .where(and(eq(favorites.workspaceId, workspaceId), inArray(favorites.resourceId, allIds)))
        .run();
    }
    if (fileIds.length > 0) {
      db.delete(files)
        .where(and(eq(files.workspaceId, workspaceId), inArray(files.id, fileIds)))
        .run();
    }
    if (folderIds.length > 0) {
      db.delete(folders)
        .where(and(eq(folders.workspaceId, workspaceId), inArray(folders.id, folderIds)))
        .run();
    }
  });
  tx();

  for (const fl of deletedFiles) {
    await deleteStoredFile(fl.storageKey);
  }
}

export async function getFavoritesView(workspaceId: string) {
  const [favs, allFolders, allFiles] = await Promise.all([
    repo.listFavoritesForWorkspace(workspaceId),
    repo.listAllActiveFolders(workspaceId),
    repo.listAllActiveFiles(workspaceId),
  ]);

  const folderMap = new Map(allFolders.map((f) => [f.id, f]));
  const fileMap = new Map(allFiles.map((f) => [f.id, f]));
  const sharedSet = await repo.getActiveSharesForResources(
    workspaceId,
    favs.map((f) => f.resourceId)
  );

  const favFolders: PublicFolderDTO[] = [];
  const favFiles: PublicFileDTO[] = [];

  for (const fav of favs) {
    if (fav.resourceType === 'folder') {
      const f = folderMap.get(fav.resourceId);
      if (f) favFolders.push(toPublicFolder(f, true, sharedSet.has(f.id)));
    } else {
      const fl = fileMap.get(fav.resourceId);
      if (fl) favFiles.push(toPublicFile(fl, true, sharedSet.has(fl.id)));
    }
  }

  return { folders: favFolders, files: favFiles };
}

export async function toggleFavorite(workspaceId: string, resourceType: 'folder' | 'file', resourceId: string) {
  if (resourceType === 'folder') {
    const f = await repo.findActiveFolderById(workspaceId, resourceId);
    if (!f) throw new AppError(404, 'NOT_FOUND', 'Папка не найдена');
  } else {
    const fl = await repo.findActiveFileById(workspaceId, resourceId);
    if (!fl) throw new AppError(404, 'NOT_FOUND', 'Файл не найден');
  }

  const existing = await db
    .select()
    .from(favorites)
    .where(
      and(
        eq(favorites.workspaceId, workspaceId),
        eq(favorites.resourceType, resourceType),
        eq(favorites.resourceId, resourceId)
      )
    )
    .limit(1);

  if (existing[0]) {
    await db.delete(favorites).where(eq(favorites.id, existing[0].id));
    return { isFavorite: false };
  }

  await db.insert(favorites).values({
    id: crypto.randomUUID(),
    resourceType,
    resourceId,
    workspaceId,
    createdAt: Date.now(),
  });
  return { isFavorite: true };
}

export async function getRecentView(workspaceId: string) {
  const [allFiles, allFolders, favRows] = await Promise.all([
    repo.listAllActiveFiles(workspaceId),
    repo.listAllActiveFolders(workspaceId),
    repo.listFavoritesForWorkspace(workspaceId),
  ]);

  const favFolderIds = new Set(favRows.filter((f) => f.resourceType === 'folder').map((f) => f.resourceId));
  const favFileIds = new Set(favRows.filter((f) => f.resourceType === 'file').map((f) => f.resourceId));

  const recentFiles = [...allFiles]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 50);

  const recentFolders = [...allFolders]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 15);

  const sharedSet = await repo.getActiveSharesForResources(workspaceId, [
    ...recentFolders.map((f) => f.id),
    ...recentFiles.map((f) => f.id),
  ]);

  return {
    folders: recentFolders.map((f) => toPublicFolder(f, favFolderIds.has(f.id), sharedSet.has(f.id))),
    files: recentFiles.map((f) => toPublicFile(f, favFileIds.has(f.id), sharedSet.has(f.id))),
  };
}

export async function searchWorkspace(
  workspaceId: string,
  query: string,
  sortBy: SortField = 'name',
  sortDir: SortDirection = 'asc'
) {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return { folders: [], files: [] };
  }

  const [allFolders, allFiles, favRows] = await Promise.all([
    repo.listAllActiveFolders(workspaceId),
    repo.listAllActiveFiles(workspaceId),
    repo.listFavoritesForWorkspace(workspaceId),
  ]);

  const matchedFolders = allFolders.filter((f) => f.name.toLowerCase().includes(needle));
  const matchedFiles = allFiles.filter(
    (f) => f.name.toLowerCase().includes(needle) || f.extension.toLowerCase().includes(needle)
  );

  const favFolderIds = new Set(favRows.filter((f) => f.resourceType === 'folder').map((f) => f.resourceId));
  const favFileIds = new Set(favRows.filter((f) => f.resourceType === 'file').map((f) => f.resourceId));
  const sharedSet = await repo.getActiveSharesForResources(workspaceId, [
    ...matchedFolders.map((f) => f.id),
    ...matchedFiles.map((f) => f.id),
  ]);

  const folderDtos = sortItems(
    matchedFolders.map((f) => toPublicFolder(f, favFolderIds.has(f.id), sharedSet.has(f.id))),
    sortBy,
    sortDir,
    () => 0,
    () => 'Папка'
  );
  const fileDtos = sortItems(
    matchedFiles.map((f) => toPublicFile(f, favFileIds.has(f.id), sharedSet.has(f.id))),
    sortBy,
    sortDir,
    (f) => f.size,
    (f) => f.extension || f.mimeType
  );

  return { folders: folderDtos, files: fileDtos };
}

export async function createShareLink(
  workspaceId: string,
  params: {
    resourceType: 'folder' | 'file';
    resourceId: string;
    permission: 'view' | 'edit';
    expiresInHours?: number | null;
  }
) {
  if (params.resourceType === 'folder') {
    const f = await repo.findActiveFolderById(workspaceId, params.resourceId);
    if (!f) throw new AppError(404, 'NOT_FOUND', 'Папка не найдена');
  } else {
    const fl = await repo.findActiveFileById(workspaceId, params.resourceId);
    if (!fl) throw new AppError(404, 'NOT_FOUND', 'Файл не найден');
  }

  const now = Date.now();
  const expiresAt =
    params.expiresInHours && params.expiresInHours > 0
      ? now + params.expiresInHours * 60 * 60 * 1000
      : null;

  const share: ShareRow = {
    id: crypto.randomUUID(),
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    token: generateShareToken(),
    permission: params.permission === 'edit' ? 'edit' : 'view',
    workspaceId,
    expiresAt,
    createdAt: now,
    revokedAt: null,
  };

  await db.insert(shares).values(share);
  return share;
}

export async function listShares(workspaceId: string, resourceId?: string) {
  const [allShares, allFolders, allFiles] = await Promise.all([
    repo.listSharesForWorkspace(workspaceId),
    repo.listAllActiveFolders(workspaceId),
    repo.listAllActiveFiles(workspaceId),
  ]);

  const folderMap = new Map(allFolders.map((f) => [f.id, f]));
  const fileMap = new Map(allFiles.map((f) => [f.id, f]));

  const filtered = resourceId ? allShares.filter((s) => s.resourceId === resourceId) : allShares;
  const now = Date.now();

  return filtered
    .map((s) => {
      const resource =
        s.resourceType === 'folder' ? folderMap.get(s.resourceId) : fileMap.get(s.resourceId);
      if (!resource) return null;
      const isExpired = Boolean(s.expiresAt && s.expiresAt <= now);
      const isRevoked = Boolean(s.revokedAt);
      return {
        ...s,
        resourceName: resource.name,
        mimeType: s.resourceType === 'file' ? (resource as FileRow).mimeType : undefined,
        size: s.resourceType === 'file' ? (resource as FileRow).size : undefined,
        isActive: !isExpired && !isRevoked,
        isExpired,
        isRevoked,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

export async function revokeShareLink(workspaceId: string, shareId: string) {
  const existing = await repo.findShareById(workspaceId, shareId);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Ссылка доступа не найдена');
  }
  const now = Date.now();
  await db
    .update(shares)
    .set({ revokedAt: now })
    .where(and(eq(shares.id, shareId), eq(shares.workspaceId, workspaceId)));
  return { ...existing, revokedAt: now };
}

export async function validatePublicShare(token: string) {
  const share = await repo.findShareByToken(token);
  if (!share) {
    throw new AppError(404, 'SHARE_NOT_FOUND', 'Публичная ссылка не найдена');
  }
  if (share.revokedAt) {
    throw new AppError(403, 'SHARE_REVOKED', 'Доступ по этой ссылке был отозван владельцем');
  }
  if (share.expiresAt && share.expiresAt <= Date.now()) {
    throw new AppError(410, 'SHARE_EXPIRED', 'Срок действия этой ссылки истёк');
  }

  if (share.resourceType === 'file') {
    const file = await repo.findActiveFileById(share.workspaceId, share.resourceId);
    if (!file) {
      throw new AppError(404, 'SHARE_RESOURCE_MISSING', 'Файл больше не существует или удалён');
    }
    return { share, file, folder: null };
  }

  const folder = await repo.findActiveFolderById(share.workspaceId, share.resourceId);
  if (!folder) {
    throw new AppError(404, 'SHARE_RESOURCE_MISSING', 'Папка больше не существует или удалена');
  }
  return { share, file: null, folder };
}

async function assertFolderInSharedSubtree(workspaceId: string, targetFolderId: string, rootFolderId: string): Promise<FolderRow> {
  const allFolders = await repo.listAllActiveFolders(workspaceId);
  const byId = new Map(allFolders.map((f) => [f.id, f]));
  const target = byId.get(targetFolderId);
  if (!target) {
    throw new AppError(404, 'NOT_FOUND', 'Папка не найдена');
  }
  let curr: FolderRow | undefined = target;
  const visited = new Set<string>();
  while (curr) {
    if (curr.id === rootFolderId) return target;
    if (visited.has(curr.id)) break;
    visited.add(curr.id);
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  throw new AppError(403, 'FORBIDDEN', 'Нет доступа к этому каталогу по данной ссылке');
}

export async function getSharedResourceView(token: string, subFolderId?: string) {
  const { share, file, folder } = await validatePublicShare(token);
  if (file) {
    return {
      share: {
        token: share.token,
        resourceType: share.resourceType,
        permission: share.permission,
        expiresAt: share.expiresAt,
      },
      resourceType: 'file' as const,
      file: toPublicFile(file),
      folder: null,
      breadcrumbs: [],
      folders: [],
      files: [],
    };
  }

  const rootFolder = folder!;
  const currentFolder = subFolderId && subFolderId !== rootFolder.id
    ? await assertFolderInSharedSubtree(share.workspaceId, subFolderId, rootFolder.id)
    : rootFolder;

  // Build relative breadcrumbs from shared root down to currentFolder
  const allFolders = await repo.listAllActiveFolders(share.workspaceId);
  const byId = new Map(allFolders.map((f) => [f.id, f]));
  const breadcrumbs: BreadcrumbItem[] = [];
  let cursor: FolderRow | undefined = currentFolder;
  const visited = new Set<string>();
  while (cursor) {
    breadcrumbs.unshift({ id: cursor.id, name: cursor.name });
    if (cursor.id === rootFolder.id || visited.has(cursor.id)) break;
    visited.add(cursor.id);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }

  const [subFolders, subFiles] = await Promise.all([
    repo.listActiveFoldersInParent(share.workspaceId, currentFolder.id),
    repo.listActiveFilesInParent(share.workspaceId, currentFolder.id),
  ]);

  return {
    share: {
      token: share.token,
      resourceType: share.resourceType,
      permission: share.permission,
      expiresAt: share.expiresAt,
    },
    resourceType: 'folder' as const,
    file: null,
    folder: toPublicFolder(currentFolder),
    breadcrumbs,
    folders: subFolders.map((f) => toPublicFolder(f)),
    files: subFiles.map((f) => toPublicFile(f)),
  };
}

export async function resolveSharedFileAccess(token: string, fileId?: string): Promise<{ share: ShareRow; file: FileRow }> {
  const { share, file, folder } = await validatePublicShare(token);
  if (file) {
    if (fileId && fileId !== file.id) {
      throw new AppError(403, 'FORBIDDEN', 'Доступ запрещён');
    }
    return { share, file };
  }

  if (!fileId) {
    throw new AppError(400, 'BAD_REQUEST', 'Не указан идентификатор файла');
  }
  const targetFile = await repo.findActiveFileById(share.workspaceId, fileId);
  if (!targetFile || !targetFile.parentId) {
    throw new AppError(403, 'FORBIDDEN', 'Нет доступа к файлу по этой ссылке');
  }
  await assertFolderInSharedSubtree(share.workspaceId, targetFile.parentId, folder!.id);
  return { share, file: targetFile };
}

export async function assertShareEditFolderAccess(token: string, targetFolderId?: string): Promise<{ share: ShareRow; folderId: string }> {
  const { share, folder } = await validatePublicShare(token);
  if (share.resourceType !== 'folder' || !folder) {
    throw new AppError(403, 'FORBIDDEN', 'Редактирование доступно только для общих папок');
  }
  if (share.permission !== 'edit') {
    throw new AppError(403, 'FORBIDDEN', 'Эта ссылка разрешает только просмотр и скачивание');
  }
  const resolvedId = targetFolderId && targetFolderId !== folder.id
    ? (await assertFolderInSharedSubtree(share.workspaceId, targetFolderId, folder.id)).id
    : folder.id;
  return { share, folderId: resolvedId };
}

export async function collectFilesForArchive(
  workspaceId: string,
  folderIds: string[],
  fileIds: string[]
): Promise<Array<{ storageKey: string; archivePath: string }>> {
  const result: Array<{ storageKey: string; archivePath: string }> = [];
  const allFolders = await repo.listAllActiveFolders(workspaceId);
  const allFiles = await repo.listAllActiveFiles(workspaceId);

  const folderMap = new Map(allFolders.map((f) => [f.id, f]));
  const childrenMap = new Map<string, FolderRow[]>();
  for (const f of allFolders) {
    if (f.parentId) {
      const list = childrenMap.get(f.parentId) || [];
      list.push(f);
      childrenMap.set(f.parentId, list);
    }
  }
  const filesByParent = new Map<string, FileRow[]>();
  for (const fl of allFiles) {
    if (fl.parentId) {
      const list = filesByParent.get(fl.parentId) || [];
      list.push(fl);
      filesByParent.set(fl.parentId, list);
    }
  }

  for (const fileId of fileIds) {
    const fl = allFiles.find((f) => f.id === fileId);
    if (fl) {
      result.push({ storageKey: fl.storageKey, archivePath: fl.name });
    }
  }

  const walk = (fld: FolderRow, prefix: string) => {
    const currentPath = prefix ? `${prefix}/${fld.name}` : fld.name;
    for (const fl of filesByParent.get(fld.id) || []) {
      result.push({ storageKey: fl.storageKey, archivePath: `${currentPath}/${fl.name}` });
    }
    for (const sub of childrenMap.get(fld.id) || []) {
      walk(sub, currentPath);
    }
  };

  for (const folderId of folderIds) {
    const fld = folderMap.get(folderId);
    if (fld) {
      walk(fld, '');
    }
  }

  return result;
}
