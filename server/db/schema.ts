import { index, integer, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core';

export const folders = sqliteTable(
  'folders',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    parentId: text('parent_id').references((): AnySQLiteColumn => folders.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (table) => [
    index('idx_folders_workspace_parent_deleted').on(table.workspaceId, table.parentId, table.deletedAt),
    index('idx_folders_deleted').on(table.workspaceId, table.deletedAt),
  ]
);

export const files = sqliteTable(
  'files',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    storageKey: text('storage_key').notNull(),
    mimeType: text('mime_type').notNull(),
    extension: text('extension').notNull(),
    size: integer('size').notNull(),
    parentId: text('parent_id').references(() => folders.id, { onDelete: 'cascade' }),
    workspaceId: text('workspace_id').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (table) => [
    uniqueIndex('idx_files_storage_key').on(table.storageKey),
    index('idx_files_workspace_parent_deleted').on(table.workspaceId, table.parentId, table.deletedAt),
    index('idx_files_deleted').on(table.workspaceId, table.deletedAt),
  ]
);

export const shares = sqliteTable(
  'shares',
  {
    id: text('id').primaryKey(),
    resourceType: text('resource_type').notNull(), // 'folder' | 'file'
    resourceId: text('resource_id').notNull(),
    token: text('token').notNull(),
    permission: text('permission').notNull(), // 'view' | 'edit'
    workspaceId: text('workspace_id').notNull(),
    expiresAt: integer('expires_at'),
    createdAt: integer('created_at').notNull(),
    revokedAt: integer('revoked_at'),
  },
  (table) => [
    uniqueIndex('idx_shares_token').on(table.token),
    index('idx_shares_resource').on(table.workspaceId, table.resourceType, table.resourceId),
  ]
);

export const favorites = sqliteTable(
  'favorites',
  {
    id: text('id').primaryKey(),
    resourceType: text('resource_type').notNull(), // 'folder' | 'file'
    resourceId: text('resource_id').notNull(),
    workspaceId: text('workspace_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('idx_favorites_unique').on(table.workspaceId, table.resourceType, table.resourceId),
  ]
);

export const activityLogs = sqliteTable(
  'activity_logs',
  {
    id: text('id').primaryKey(),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    resourceName: text('resource_name').notNull(),
    workspaceId: text('workspace_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('idx_activity_workspace_created').on(table.workspaceId, table.createdAt),
  ]
);

export type FolderRow = typeof folders.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type ShareRow = typeof shares.$inferSelect;
export type FavoriteRow = typeof favorites.$inferSelect;
export type ActivityLogRow = typeof activityLogs.$inferSelect;
