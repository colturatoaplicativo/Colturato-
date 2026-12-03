import {
  BarChart3,
  LayoutDashboard,
  MapPin,
  PlusCircle,
  ShieldCheck,
} from 'lucide-react';
import { TabId } from '../types';

interface BottomNavProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  alertCount: number;
}

const MOBILE_TABS: {
  id: TabId;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'lancamentos', label: 'Lançar', icon: PlusCircle },
  { id: 'rotas', label: 'Rotas', icon: MapPin },
  { id: 'manutencao', label: 'Cofre', icon: ShieldCheck },
  { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
];

export function BottomNav({ activeTab, onTabChange, alertCount }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0D1219]/95 backdrop-blur-md border-t border-slate-800/90 pb-safe"
    >
      <div className="grid grid-cols-5 h-[58px] items-center">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`relative flex flex-col items-center justify-center min-h-[44px] h-full px-1 transition-colors cursor-pointer ${
                isActive ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} />
                {tab.id === 'manutencao' && alertCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-[#090C10] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {alertCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-medium tracking-tight mt-1 whitespace-nowrap truncate max-w-full">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
