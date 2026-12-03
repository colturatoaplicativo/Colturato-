import { Settings, UserCheck } from 'lucide-react';
import { User } from 'firebase/auth';
import { TabId } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  onOpenSettings: () => void;
  onAppInstalled?: () => void;
  user: User | null;
}

const NAV_ITEMS: { id: TabId; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'lancamentos', label: 'Lançamentos' },
  { id: 'rotas', label: 'Rotas' },
  { id: 'manutencao', label: 'Manutenção & Cofre' },
  { id: 'relatorios', label: 'Histórico & Relatórios' },
];

export function TopBar({
  activeTab,
  onTabChange,
  onOpenSettings,
  onAppInstalled,
  user,
}: TopBarProps) {
  const firstName = user?.displayName
    ? user.displayName.split(' ')[0]
    : user?.email?.split('@')[0];

  return (
    <header className="sticky top-0 z-30 h-14 md:h-15 bg-[#090C10]/90 backdrop-blur-md border-b border-slate-800/80">
      <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6 lg:gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onTabChange('dashboard')}
          className="text-sm sm:text-base md:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-500 rounded cursor-pointer"
        >
          Controle Rota Pro
        </button>

        {/* Zone 2: Desktop navigation links */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-6">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-emerald-400'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-[17px] h-0.5 bg-emerald-500 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Install CTA + Account action */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="header" onInstalled={onAppInstalled} />
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 sm:gap-2 min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-[#121821] hover:bg-slate-800 border border-slate-800 text-xs sm:text-sm font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {user ? (
              <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Settings className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <span className="hidden sm:inline max-w-[130px] truncate">
              {user ? firstName || 'Minha Conta' : 'Conta e Ajustes'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
