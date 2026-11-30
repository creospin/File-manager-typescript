import { HardDrive, Link2, Star, Trash2 } from 'lucide-react';
import type { SidebarSection } from '../../types/explorer';

interface MobileBottomNavProps {
  activeSection: SidebarSection;
  onSelectSection: (section: SidebarSection) => void;
}

export function MobileBottomNav({ activeSection, onSelectSection }: MobileBottomNavProps) {
  const items: Array<{ id: SidebarSection; label: string; icon: typeof HardDrive }> = [
    { id: 'my-files', label: 'Файлы', icon: HardDrive },
    { id: 'favorites', label: 'Избранное', icon: Star },
    { id: 'shared', label: 'Ссылки', icon: Link2 },
    { id: 'trash', label: 'Корзина', icon: Trash2 },
  ];

  return (
    <nav
      aria-label="Навигация для телефона и планшета"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0E1922]/95 backdrop-blur-md border-t border-cyan-400/15 pb-safe"
    >
      <div className="grid grid-cols-4 h-[72px] items-center px-1 gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`min-h-[60px] rounded-xl flex flex-col items-center justify-center gap-1 transition-all ${
                active
                  ? 'bg-gradient-to-br from-[#080B0F] via-[#10222E] to-[#133540] text-cyan-200 border border-cyan-400/35'
                  : 'bg-gradient-to-br from-[#0A1118]/75 to-[#0F1B24]/75 hover:from-[#0E1721] hover:to-[#132531] text-slate-400 hover:text-slate-100 border border-cyan-400/10'
              }`}
            >
              <Icon className="w-6 h-6" />
              <span className="text-xs font-medium leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
