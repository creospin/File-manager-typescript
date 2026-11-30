import { useDroppable } from '@dnd-kit/core';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Folder,
  FolderOpen,
  HardDrive,
  Link2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { FolderTreeNode, SidebarSection } from '../../types/explorer';

interface SidebarProps {
  activeSection: SidebarSection;
  currentFolderId: string | null;
  tree: FolderTreeNode[];
  trashCount: number;
  desktopCollapsed: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onSelectSection: (section: SidebarSection) => void;
  onSelectFolder: (folderId: string | null) => void;
}

interface TreeRowProps {
  node: FolderTreeNode;
  depth: number;
  currentFolderId: string | null;
  activeSection: SidebarSection;
  onSelectFolder: (id: string) => void;
}

function FolderTreeBranch({
  node,
  depth,
  currentFolderId,
  activeSection,
  onSelectFolder,
}: TreeRowProps) {
  const [expanded, setExpanded] = useState(depth < 1);
  const isSelected = activeSection === 'my-files' && currentFolderId === node.id;
  const hasChildren = node.children.length > 0;

  const { isOver, setNodeRef } = useDroppable({
    id: `tree-folder:${node.id}`,
    data: { type: 'folder', folderId: node.id },
  });

  return (
    <div>
      <div
        ref={setNodeRef}
        style={{ paddingLeft: `${10 + depth * 14}px` }}
        className={`group flex items-center gap-2 pr-2 min-h-[48px] lg:min-h-[36px] py-1.5 rounded-xl lg:rounded-lg text-base lg:text-sm transition-colors cursor-pointer select-none ${
          isOver
            ? 'bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400'
            : isSelected
            ? 'bg-gradient-to-r from-teal-500/20 to-blue-500/15 text-cyan-200 font-medium border border-cyan-400/25'
            : 'text-slate-300 hover:bg-white/[0.06] hover:text-slate-100 border border-transparent'
        }`}
        onClick={() => onSelectFolder(node.id)}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (hasChildren) setExpanded((prev) => !prev);
          }}
          className={`w-8 h-8 lg:w-5 lg:h-5 flex items-center justify-center rounded-lg hover:bg-white/10 shrink-0 ${
            hasChildren ? 'opacity-80' : 'opacity-0 pointer-events-none'
          }`}
          aria-label={expanded ? 'Свернуть папку' : 'Раскрыть папку'}
        >
          {expanded ? (
            <ChevronDown className="w-5 h-5 lg:w-3.5 lg:h-3.5" />
          ) : (
            <ChevronRight className="w-5 h-5 lg:w-3.5 lg:h-3.5" />
          )}
        </button>

        {isSelected ? (
          <FolderOpen className="w-5 h-5 lg:w-4 lg:h-4 text-amber-400 shrink-0" />
        ) : (
          <Folder className="w-5 h-5 lg:w-4 lg:h-4 text-amber-400/90 fill-amber-400/15 shrink-0" />
        )}
        <span className="truncate">{node.name}</span>
      </div>

      {expanded && hasChildren && (
        <div className="mt-0.5">
          {node.children.map((child) => (
            <FolderTreeBranch
              key={child.id}
              node={child}
              depth={depth + 1}
              currentFolderId={currentFolderId}
              activeSection={activeSection}
              onSelectFolder={onSelectFolder}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function Sidebar({
  activeSection,
  currentFolderId,
  tree,
  trashCount,
  desktopCollapsed,
  isOpenMobile,
  onCloseMobile,
  onSelectSection,
  onSelectFolder,
}: SidebarProps) {
  const { isOver: isRootOver, setNodeRef: setRootDropRef } = useDroppable({
    id: 'tree-folder:root',
    data: { type: 'folder', folderId: null },
  });

  const navItems: Array<{
    id: SidebarSection;
    label: string;
    icon: typeof HardDrive;
    count?: number;
  }> = [
    { id: 'my-files', label: 'Мои файлы', icon: HardDrive },
    { id: 'shared', label: 'Общие файлы', icon: Link2 },
    { id: 'recent', label: 'Недавние', icon: Clock },
    { id: 'favorites', label: 'Избранное', icon: Star },
    { id: 'trash', label: 'Корзина', icon: Trash2, count: trashCount },
  ];

  const content = (
    <aside className="w-[300px] lg:w-[264px] h-full bg-teal-blue-surface border-r border-cyan-400/15 flex flex-col select-none">
      <div className="h-16 lg:h-14 px-4 flex items-center justify-between border-b border-cyan-400/12 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectSection('my-files');
            onSelectFolder(null);
            onCloseMobile();
          }}
          className="flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-xl min-h-[48px] lg:min-h-[38px]"
        >
          <div className="w-9 h-9 lg:w-7 lg:h-7 rounded-xl lg:rounded-lg bg-gradient-to-br from-teal-500/25 to-blue-500/25 border border-cyan-400/30 flex items-center justify-center">
            <HardDrive className="w-5 h-5 lg:w-4 lg:h-4 text-cyan-300" />
          </div>
          <span className="text-base lg:text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap">
            Файловый проводник
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden min-w-[52px] min-h-[52px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white bg-gradient-to-br from-[#090E14] to-[#111E28] hover:from-[#101822] hover:to-[#182A38] border border-cyan-400/15 transition-all"
          aria-label="Закрыть меню"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      <nav className="p-3 lg:p-2.5 space-y-1.5 lg:space-y-1 shrink-0">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeSection === item.id && (item.id !== 'my-files' || currentFolderId === null);
          const isMyFilesRoot = item.id === 'my-files';

          return (
            <button
              key={item.id}
              ref={isMyFilesRoot ? setRootDropRef : undefined}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                if (item.id === 'my-files') {
                  onSelectFolder(null);
                }
                onCloseMobile();
              }}
              className={`w-full min-h-[54px] lg:min-h-[40px] px-4 lg:px-3 py-2.5 lg:py-2 rounded-xl lg:rounded-lg flex items-center justify-between text-base lg:text-sm transition-all whitespace-nowrap ${
                isMyFilesRoot && isRootOver
                  ? 'bg-gradient-to-r from-teal-500/25 to-blue-500/20 text-cyan-100 ring-1 ring-cyan-400'
                  : isActive
                  ? 'bg-gradient-to-br from-[#080B0F] via-[#10202C] to-[#13323F] text-cyan-200 font-medium border border-cyan-400/30'
                  : 'bg-gradient-to-r from-transparent to-transparent hover:from-[#0C151D] hover:to-[#122431] text-slate-300 hover:text-slate-100 border border-transparent hover:border-cyan-400/15'
              }`}
            >
              <span className="flex items-center gap-3 lg:gap-2.5">
                <Icon
                  className={`w-5 h-5 lg:w-4 lg:h-4 shrink-0 ${
                    isActive
                      ? 'text-cyan-300'
                      : item.id === 'favorites'
                      ? 'text-amber-400'
                      : item.id === 'trash'
                      ? 'text-rose-400'
                      : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="text-sm lg:text-xs font-mono tabular-nums text-slate-400">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-4 pt-3 pb-2 border-t border-cyan-400/10 flex items-center justify-between shrink-0">
        <span className="text-sm lg:text-xs font-medium text-slate-400">Дерево папок</span>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 lg:px-2 pb-6 space-y-1 lg:space-y-0.5">
        {tree.length === 0 ? (
          <p className="px-3 py-2 text-sm lg:text-xs text-slate-500">Нет вложенных папок</p>
        ) : (
          tree.map((node) => (
            <FolderTreeBranch
              key={node.id}
              node={node}
              depth={0}
              currentFolderId={currentFolderId}
              activeSection={activeSection}
              onSelectFolder={(id) => {
                onSelectSection('my-files');
                onSelectFolder(id);
                onCloseMobile();
              }}
            />
          ))
        )}
      </div>
    </aside>
  );

  return (
    <>
      {!desktopCollapsed && <div className="hidden lg:block h-full shrink-0">{content}</div>}

      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
