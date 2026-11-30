import { and, asc, desc, eq, inArray, isNull, isNotNull, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  favorites,
  files,
  folders,
  shares,
  type ActivityLogRow,
  type FavoriteRow,
  type FileRow,
  type FolderRow,
  type ShareRow,
} from '../db/schema.ts';

export async function findActiveFolderById(workspaceId: string, folderId: string): Promise<FolderRow | undefined> {
  const rows = await db
    .select()
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.workspaceId, workspaceId), isNull(folders.deletedAt)))
    .limit(1);
  return rows[0];
}

export async function findAnyFolderById(workspaceId: string, folderId: string): Promise<FolderRow | undefined> {
  const rows = await db
    .select()
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.workspaceId, workspaceId)))
    .limit(1);
  return rows[0];
}

export async function findActiveFileById(workspaceId: string, fileId: string): Promise<FileRow | undefined> {
  const rows = await db
    .select()
    .from(files)
    .where(and(eq(files.id, fileId), eq(files.workspaceId, workspaceId), isNull(files.deletedAt)))
    .limit(1);
  return rows[0];
}

export async function findAnyFileById(workspaceId: string, fileId: string): Promise<FileRow | undefined> {
  const rows = await db
    .select()
    .from(files)
    .where(and(eq(files.id, fileId), eq(files.workspaceId, workspaceId)))
    .limit(1);
  return rows[0];
}

export async function listActiveFoldersInParent(workspaceId: string, parentId: string | null): Promise<FolderRow[]> {
  const condition =
    parentId === null
      ? and(eq(folders.workspaceId, workspaceId), isNull(folders.parentId), isNull(folders.deletedAt))
      : and(eq(folders.workspaceId, workspaceId), eq(folders.parentId, parentId), isNull(folders.deletedAt));

  return db.select().from(folders).where(condition).orderBy(asc(folders.name));
}

export async function listActiveFilesInParent(workspaceId: string, parentId: string | null): Promise<FileRow[]> {
  const condition =
    parentId === null
      ? and(eq(files.workspaceId, workspaceId), isNull(files.parentId), isNull(files.deletedAt))
      : and(eq(files.workspaceId, workspaceId), eq(files.parentId, parentId), isNull(files.deletedAt));

  return db.select().from(files).where(condition).orderBy(asc(files.name));
}

export async function listAllActiveFolders(workspaceId: string): Promise<FolderRow[]> {
  return db
    .select()
    .from(folders)
    .where(and(eq(folders.workspaceId, workspaceId), isNull(folders.deletedAt)))
    .orderBy(asc(folders.name));
}

export async function listAllActiveFiles(workspaceId: string): Promise<FileRow[]> {
  return db
    .select()
    .from(files)
    .where(and(eq(files.workspaceId, workspaceId), isNull(files.deletedAt)))
    .orderBy(desc(files.updatedAt));
}

export async function findActiveConflictFolder(
  workspaceId: string,
  parentId: string | null,
  name: string,
  excludeId?: string
): Promise<FolderRow | undefined> {
  const parentCondition = parentId === null ? isNull(folders.parentId) : eq(folders.parentId, parentId);
  const rows = await db
    .select()
    .from(folders)
    .where(
      and(
        eq(folders.workspaceId, workspaceId),
        parentCondition,
        isNull(folders.deletedAt),
        sql`LOWER(${folders.name}) = LOWER(${name})`
      )
    );
  return rows.find((r) => r.id !== excludeId);
}

export async function findActiveConflictFile(
  workspaceId: string,
  parentId: string | null,
  name: string,
  excludeId?: string
): Promise<FileRow | undefined> {
  const parentCondition = parentId === null ? isNull(files.parentId) : eq(files.parentId, parentId);
  const rows = await db
    .select()
    .from(files)
    .where(
      and(
        eq(files.workspaceId, workspaceId),
        parentCondition,
        isNull(files.deletedAt),
        sql`LOWER(${files.name}) = LOWER(${name})`
      )
    );
  return rows.find((r) => r.id !== excludeId);
}

export async function listAllFoldersForWorkspace(workspaceId: string): Promise<FolderRow[]> {
  return db.select().from(folders).where(eq(folders.workspaceId, workspaceId));
}

export async function listAllFilesForWorkspace(workspaceId: string): Promise<FileRow[]> {
  return db.select().from(files).where(eq(files.workspaceId, workspaceId));
}

export async function listDeletedFolders(workspaceId: string): Promise<FolderRow[]> {
  return db
    .select()
    .from(folders)
    .where(and(eq(folders.workspaceId, workspaceId), isNotNull(folders.deletedAt)))
    .orderBy(desc(folders.deletedAt));
}

export async function listDeletedFiles(workspaceId: string): Promise<FileRow[]> {
  return db
    .select()
    .from(files)
    .where(and(eq(files.workspaceId, workspaceId), isNotNull(files.deletedAt)))
    .orderBy(desc(files.deletedAt));
}

export async function listFavoritesForWorkspace(workspaceId: string): Promise<FavoriteRow[]> {
  return db
    .select()
    .from(favorites)
    .where(eq(favorites.workspaceId, workspaceId))
    .orderBy(desc(favorites.createdAt));
}

export async function listSharesForWorkspace(workspaceId: string): Promise<ShareRow[]> {
  return db
    .select()
    .from(shares)
    .where(eq(shares.workspaceId, workspaceId))
    .orderBy(desc(shares.createdAt));
}

export async function findShareByToken(token: string): Promise<ShareRow | undefined> {
  const rows = await db.select().from(shares).where(eq(shares.token, token)).limit(1);
  return rows[0];
}

export async function findShareById(workspaceId: string, shareId: string): Promise<ShareRow | undefined> {
  const rows = await db
    .select()
    .from(shares)
    .where(and(eq(shares.id, shareId), eq(shares.workspaceId, workspaceId)))
    .limit(1);
  return rows[0];
}

export async function listRecentActivity(workspaceId: string, limit = 50): Promise<ActivityLogRow[]> {
  return db
    .select()
    .from(activityLogs)
    .where(eq(activityLogs.workspaceId, workspaceId))
    .orderBy(desc(activityLogs.createdAt))
    .limit(limit);
}

export async function logActivity(
  id: string,
  workspaceId: string,
  action: string,
  resourceType: 'folder' | 'file',
  resourceId: string,
  resourceName: string,
  createdAt: number
): Promise<void> {
  await db.insert(activityLogs).values({
    id,
    workspaceId,
    action,
    resourceType,
    resourceId,
    resourceName,
    createdAt,
  });
}

export async function getActiveSharesForResources(workspaceId: string, resourceIds: string[]): Promise<Set<string>> {
  if (resourceIds.length === 0) return new Set();
  const now = Date.now();
  const rows = await db
    .select()
    .from(shares)
    .where(
      and(
        eq(shares.workspaceId, workspaceId),
        inArray(shares.resourceId, resourceIds),
        isNull(shares.revokedAt)
      )
    );
  const active = new Set<string>();
  for (const row of rows) {
    if (!row.expiresAt || row.expiresAt > now) {
      active.add(row.resourceId);
    }
  }
  return active;
}
