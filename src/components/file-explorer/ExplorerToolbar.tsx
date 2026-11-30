import {
  ArrowDownAZ,
  ArrowLeft,
  ArrowRight,
  ArrowUpAZ,
  ChevronRight,
  Columns2,
  FolderPlus,
  Home,
  LayoutGrid,
  List,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  BreadcrumbItem,
  SidebarSection,
  SortDirection,
  SortField,
  ViewMode,
} from '../../types/explorer';

interface ExplorerToolbarProps {
  section: SidebarSection;
  sectionTitle: string;
  breadcrumbs: BreadcrumbItem[];
  canGoBack: boolean;
  canGoForward: boolean;
  searchQuery: string;
  viewMode: ViewMode;
  sortBy: SortField;
  sortDir: SortDirection;
  splitPaneOpen: boolean;
  desktopSidebarCollapsed: boolean;
  onToggleDesktopSidebar: () => void;
  onOpenMobileSidebar: () => void;
  onBack: () => void;
  onForward: () => void;
  onGoRoot: () => void;
  onNavigateBreadcrumb: (folderId: string | null) => void;
  onSearchChange: (q: string) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onSortChange: (field: SortField) => void;
  onToggleSortDir: () => void;
  onNewFolder: () => void;
  onUploadClick: () => void;
  onEmptyTrash?: () => void;
  hasTrashItems?: boolean;
  onToggleSplitPane: () => void;
}

export function ExplorerToolbar({
  section,
  sectionTitle,
  breadcrumbs,
  canGoBack,
  canGoForward,
  searchQuery,
  viewMode,
  sortBy,
  sortDir,
  splitPaneOpen,
  desktopSidebarCollapsed,
  onToggleDesktopSidebar,
  onOpenMobileSidebar,
  onBack,
  onForward,
  onGoRoot,
  onNavigateBreadcrumb,
  onSearchChange,
  onViewModeChange,
  onSortChange,
  onToggleSortDir,
  onNewFolder,
  onUploadClick,
  onEmptyTrash,
  hasTrashItems,
  onToggleSplitPane,
}: ExplorerToolbarProps) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const isMyFiles = section === 'my-files' && !searchQuery.trim();
  const currentTitle = searchQuery.trim()
    ? `Поиск: «${searchQuery.trim()}»`
    : isMyFiles
    ? breadcrumbs[breadcrumbs.length - 1]?.name || 'Мои файлы'
    : sectionTitle;

  return (
    <header className="bg-teal-blue-surface border-b border-cyan-400/15 shrink-0">
      {/* Row 1: Sidebar Toggle, Navigation, Title, and Primary Actions */}
      <div className="px-2.5 sm:px-4 min-h-[64px] lg:min-h-[56px] py-2 lg:py-0 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-1.5 min-w-0">
          {/* Mobile & Tablet Drawer Trigger (150% touch size) */}
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="lg:hidden min-w-[52px] min-h-[52px] flex items-center justify-center rounded-xl text-slate-200 bg-gradient-to-br from-[#080B0F] via-[#101B24] to-[#142834] hover:from-[#0E141B] hover:to-[#193342] border border-cyan-400/20 shrink-0 transition-all"
            aria-label="Открыть боковое меню"
          >
            <Menu className="w-6 h-6" />
          </button>

          {/* Desktop Sidebar Hide/Show Icon */}
          <button
            type="button"
            onClick={onToggleDesktopSidebar}
            className="hidden lg:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-slate-300 hover:text-cyan-200 bg-gradient-to-br from-[#090E14]/80 to-[#11202B]/80 hover:from-[#0E1620] hover:to-[#162B38] border border-cyan-400/15 hover:border-cyan-400/30 transition-all shrink-0"
            title={desktopSidebarCollapsed ? 'Показать боковую панель' : 'Скрыть боковую панель'}
            aria-label={desktopSidebarCollapsed ? 'Показать боковую панель' : 'Скрыть боковую панель'}
          >
            {desktopSidebarCollapsed ? (
              <PanelLeftOpen className="w-4.5 h-4.5" />
            ) : (
              <PanelLeftClose className="w-4.5 h-4.5" />
            )}
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={!canGoBack}
              onClick={onBack}
              className="min-w-[48px] min-h-[48px] lg:min-w-[34px] lg:min-h-[34px] rounded-xl lg:rounded-lg flex items-center justify-center text-slate-200 bg-gradient-to-br from-[#090E14]/75 to-[#101D27]/75 hover:from-[#0F1721] hover:to-[#162937] border border-cyan-400/10 hover:border-cyan-400/25 disabled:opacity-30 disabled:pointer-events-none transition-all"
              title="Назад"
              aria-label="Назад"
            >
              <ArrowLeft className="w-5 h-5 lg:w-4 lg:h-4" />
            </button>
            <button
              type="button"
              disabled={!canGoForward}
              onClick={onForward}
              className="hidden sm:flex min-w-[48px] min-h-[48px] lg:min-w-[34px] lg:min-h-[34px] rounded-xl lg:rounded-lg items-center justify-center text-slate-200 bg-gradient-to-br from-[#090E14]/75 to-[#101D27]/75 hover:from-[#0F1721] hover:to-[#162937] border border-cyan-400/10 hover:border-cyan-400/25 disabled:opacity-30 disabled:pointer-events-none transition-all"
              title="Вперёд"
              aria-label="Вперёд"
            >
              <ArrowRight className="w-5 h-5 lg:w-4 lg:h-4" />
            </button>
            <button
              type="button"
              onClick={onGoRoot}
              className="hidden md:flex min-w-[48px] min-h-[48px] lg:min-w-[34px] lg:min-h-[34px] rounded-xl lg:rounded-lg items-center justify-center text-slate-200 bg-gradient-to-br from-[#090E14]/75 to-[#101D27]/75 hover:from-[#0F1721] hover:to-[#162937] border border-cyan-400/10 hover:border-cyan-400/25 transition-all"
              title="В корневую папку"
              aria-label="В корневую папку"
            >
              <Home className="w-5 h-5 lg:w-4 lg:h-4" />
            </button>
          </div>

          <h1 className="text-base lg:text-base font-semibold text-slate-100 truncate pl-1">
            {currentTitle}
          </h1>
        </div>

        {/* Primary Actions (150% larger on phone & tablet) */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Expandable Search Toggle on Phones */}
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            className={`md:hidden min-w-[52px] min-h-[52px] rounded-xl border flex items-center justify-center transition-all shrink-0 ${
              mobileSearchOpen || searchQuery
                ? 'bg-gradient-to-br from-[#080B0F] via-[#10222E] to-[#133844] border-cyan-400/40 text-cyan-200'
                : 'bg-gradient-to-br from-[#090D12] to-[#111E28] hover:from-[#0F161E] hover:to-[#162835] border-cyan-400/20 text-slate-200'
            }`}
            aria-label="Поиск"
          >
            <Search className="w-6 h-6" />
          </button>

          {section === 'trash' && onEmptyTrash && (
            <button
              type="button"
              disabled={!hasTrashItems}
              onClick={onEmptyTrash}
              className="min-h-[52px] lg:min-h-[38px] px-4 lg:px-3 py-2 lg:py-1.5 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#14161A] via-[#261B1E] to-[#5C1D24]/90 hover:from-[#1B1E23] hover:via-[#332126] hover:to-[#74242D] border border-rose-400/30 disabled:opacity-40 text-rose-100 text-sm lg:text-xs font-medium flex items-center gap-2 transition-all whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-5 h-5 lg:w-4 lg:h-4 text-rose-300" />
              <span className="hidden sm:inline">Очистить корзину</span>
            </button>
          )}

          {section !== 'trash' && section !== 'shared' && (
            <>
              <button
                type="button"
                onClick={onNewFolder}
                className="min-h-[52px] min-w-[52px] lg:min-h-[38px] lg:min-w-0 px-3.5 lg:px-3 py-2 lg:py-1.5 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#090B0E] via-[#1E2126] to-[#4A3B14]/90 hover:from-[#101318] hover:via-[#272B32] hover:to-[#5E4B19] border border-amber-400/30 text-amber-100 text-sm lg:text-xs font-medium flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0"
                title="Новая папка"
              >
                <FolderPlus className="w-6 h-6 lg:w-4 lg:h-4 text-amber-400" />
                <span className="hidden md:inline">Новая папка</span>
              </button>

              <button
                type="button"
                onClick={onUploadClick}
                className="min-h-[52px] min-w-[52px] lg:min-h-[38px] lg:min-w-0 px-4 lg:px-3.5 py-2 lg:py-1.5 rounded-xl lg:rounded-lg bg-gradient-to-br from-[#080B0F] via-[#0F1B24] to-[#13313B] hover:from-[#0E1319] hover:via-[#142430] hover:to-[#183F4B] border border-cyan-400/30 text-cyan-100 text-sm lg:text-xs font-medium flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0"
                title="Загрузить файлы"
              >
                <Upload className="w-6 h-6 lg:w-4 lg:h-4 text-cyan-300" />
                <span className="hidden sm:inline">Загрузить</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Expandable Search Input on Phones */}
      {mobileSearchOpen && (
        <div className="md:hidden px-3 pb-2.5">
          <div className="relative">
            <Search className="w-5 h-5 text-cyan-300/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Поиск файлов и папок..."
              className="w-full h-12 pl-11 pr-11 rounded-xl bg-[#091118] border border-cyan-400/25 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10"
                aria-label="Очистить поиск"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Row 2: Breadcrumbs, Tablet/Desktop Search, Sort & View Controls */}
      <div className="px-3 sm:px-4 py-2 border-t border-cyan-400/10 flex flex-wrap items-center justify-between gap-2.5 bg-[#091118]/50">
        {/* Breadcrumbs */}
        <nav
          aria-label="Путь к папке"
          className="flex items-center gap-1 min-w-0 overflow-x-auto text-sm lg:text-xs text-slate-400 py-0.5"
        >
          {isMyFiles ? (
            breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <div key={crumb.id ?? 'root'} className="flex items-center gap-1 shrink-0">
                  {idx > 0 && <ChevronRight className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-slate-600 shrink-0" />}
                  <button
                    type="button"
                    onClick={() => onNavigateBreadcrumb(crumb.id)}
                    className={`min-h-[40px] lg:min-h-[28px] px-3 lg:px-2 py-1 rounded-lg lg:rounded-md transition-all whitespace-nowrap max-w-[180px] truncate ${
                      isLast
                        ? 'text-cyan-100 font-medium bg-gradient-to-br from-[#090F16] via-[#10202C] to-[#13323F] border border-cyan-400/25'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-gradient-to-br hover:from-[#0B1219] hover:to-[#12222E]'
                    }`}
                  >
                    {crumb.name}
                  </button>
                </div>
              );
            })
          ) : (
            <span className="px-2 py-1 text-slate-200 font-medium">{currentTitle}</span>
          )}
        </nav>

        {/* Search (tablet & desktop) + Sort + View Mode */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <div className="hidden md:block relative w-52 lg:w-64">
            <Search className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-cyan-300/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Поиск файлов и папок..."
              className="w-full h-11 lg:h-9 pl-9 lg:pl-8 pr-9 lg:pr-8 rounded-xl lg:rounded-lg bg-[#091118] border border-cyan-400/15 text-sm lg:text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 lg:w-5 lg:h-5 rounded flex items-center justify-center text-slate-400 hover:text-slate-100"
                aria-label="Очистить поиск"
              >
                <X className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
              </button>
            )}
          </div>

          {/* Sort dropdown + dir (150% larger on phone & tablet) */}
          <div className="flex items-center bg-[#091118] border border-cyan-400/15 rounded-xl lg:rounded-lg overflow-hidden shrink-0">
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortField)}
              aria-label="Сортировка"
              className="h-12 lg:h-9 pl-3.5 lg:pl-2.5 pr-2 lg:pr-1 bg-transparent text-sm lg:text-xs text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="name" className="bg-[#0F1A22]">Имя</option>
              <option value="updatedAt" className="bg-[#0F1A22]">Дата</option>
              <option value="size" className="bg-[#0F1A22]">Размер</option>
              <option value="type" className="bg-[#0F1A22]">Тип</option>
            </select>
            <button
              type="button"
              onClick={onToggleSortDir}
              className="h-12 w-12 lg:h-9 lg:w-8 flex items-center justify-center border-l border-cyan-400/15 text-slate-200 bg-gradient-to-br from-[#090F15] to-[#101D27] hover:from-[#0F1821] hover:to-[#162936] transition-all"
              title={sortDir === 'asc' ? 'По возрастанию' : 'По убыванию'}
              aria-label="Изменить направление сортировки"
            >
              {sortDir === 'asc' ? (
                <ArrowDownAZ className="w-5 h-5 lg:w-3.5 lg:h-3.5" />
              ) : (
                <ArrowUpAZ className="w-5 h-5 lg:w-3.5 lg:h-3.5" />
              )}
            </button>
          </div>

          {/* View Mode Segmented Toggle */}
          <div className="flex items-center p-1 lg:p-0.5 bg-[#091118] border border-cyan-400/15 rounded-xl lg:rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              className={`h-10 w-12 lg:h-8 lg:w-8 rounded-lg lg:rounded-md flex items-center justify-center transition-all ${
                viewMode === 'list'
                  ? 'bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#13313B] border border-cyan-400/30 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent hover:bg-gradient-to-br hover:from-[#0A1118] hover:to-[#11232E]'
              }`}
              title="Список"
              aria-label="Вид: список"
            >
              <List className="w-5 h-5 lg:w-4 lg:h-4" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              className={`h-10 w-12 lg:h-8 lg:w-8 rounded-lg lg:rounded-md flex items-center justify-center transition-all ${
                viewMode === 'grid'
                  ? 'bg-gradient-to-br from-[#080B0F] via-[#101C25] to-[#13313B] border border-cyan-400/30 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent hover:bg-gradient-to-br hover:from-[#0A1118] hover:to-[#11232E]'
              }`}
              title="Сетка"
              aria-label="Вид: сетка"
            >
              <LayoutGrid className="w-5 h-5 lg:w-4 lg:h-4" />
            </button>
          </div>

          {/* Split-pane toggle (desktop) */}
          <button
            type="button"
            onClick={onToggleSplitPane}
            className={`hidden xl:flex h-9 w-9 rounded-lg border items-center justify-center transition-all shrink-0 ${
              splitPaneOpen
                ? 'bg-gradient-to-br from-[#080B0F] via-[#101F2A] to-[#133540] border-cyan-400/40 text-cyan-200'
                : 'bg-gradient-to-br from-[#090E14] to-[#101E28] hover:from-[#0E1721] hover:to-[#162A38] border-cyan-400/15 text-slate-400 hover:text-slate-200'
            }`}
            title="Двухпанельный режим"
            aria-label="Двухпанельный режим"
          >
            <Columns2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
