import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  Car,
  Check,
  Clock,
  Droplets,
  Gauge,
  Pencil,
  Shield,
  TrendingUp,
  Wallet,
  Wrench,
} from 'lucide-react';
import { AppState, PeriodPreset, TabId, VehicleFilter } from '../types';
import {
  calculateFinancialSummary,
  calculateVaultStats,
  getMaintenanceAlerts,
} from '../utils/calculations';
import {
  formatBRL,
  formatHours,
  formatKM,
  formatKmPerL,
  formatNumberBR,
  getTodayISO,
  shiftDateISO,
} from '../utils/formatters';

interface DashboardTabProps {
  state: AppState;
  periodPreset: PeriodPreset;
  onPeriodChange: (p: PeriodPreset) => void;
  customStart: string;
  customEnd: string;
  onCustomRangeChange: (start: string, end: string) => void;
  vehicleFilter: VehicleFilter;
  onVehicleFilterChange: (v: VehicleFilter) => void;
  onNavigate: (tab: TabId) => void;
  onUpdateGoal: (goal: number) => void;
}

const PERIOD_OPTIONS: { id: PeriodPreset; label: string }[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'semana', label: 'Esta Semana' },
  { id: 'mes', label: 'Este Mês' },
  { id: 'personalizado', label: 'Personalizado' },
];

export function DashboardTab({
  state,
  periodPreset,
  onPeriodChange,
  customStart,
  customEnd,
  onCustomRangeChange,
  vehicleFilter,
  onVehicleFilterChange,
  onNavigate,
  onUpdateGoal,
}: DashboardTabProps) {
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(state.settings.dailyNetGoal));

  const summary = calculateFinancialSummary(
    state,
    periodPreset,
    vehicleFilter,
    customStart,
    customEnd
  );

  // Today's net profit is always tracked for the Daily Goal bar
  const todaySummary = calculateFinancialSummary(state, 'hoje', vehicleFilter);
  const vault = calculateVaultStats(state);
  const maintenanceAlerts = getMaintenanceAlerts(state, vehicleFilter).filter(
    (a) => a.status === 'atencao' || a.status === 'vencido'
  );

  const isEmpty =
    state.shifts.length === 0 &&
    state.fuelLogs.length === 0 &&
    state.expenses.length === 0;

  const dailyGoal = Math.max(1, state.settings.dailyNetGoal || 150);
  const goalPct = Math.max(0, Math.min(100, (todaySummary.netProfit / dailyGoal) * 100));

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(goalDraft);
    if (Number.isFinite(num) && num >= 0) {
      onUpdateGoal(num);
    }
    setEditingGoal(false);
  };

  const moto = state.vehicles.moto;
  const carro = state.vehicles.carro;

  return (
    <div className="space-y-6">
      {/* Alerta Rápido de Manutenção */}
      {maintenanceAlerts.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('manutencao')}
          className={`w-full text-left px-4 py-3 rounded-2xl border flex items-center justify-between gap-4 transition-colors cursor-pointer ${
            maintenanceAlerts.some((a) => a.status === 'vencido')
              ? 'bg-rose-500/10 border-rose-500/30 hover:bg-rose-500/15'
              : 'bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/15'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 ${
                maintenanceAlerts.some((a) => a.status === 'vencido')
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-100 truncate">
                {maintenanceAlerts.length === 1
                  ? `Atenção: ${maintenanceAlerts[0].item.name} (${maintenanceAlerts[0].vehicleLabel})`
                  : `${maintenanceAlerts.length} itens de manutenção próximos ou vencidos`}
              </p>
              <p className="text-xs text-slate-300 truncate">
                {maintenanceAlerts[0].remainingKm <= 0
                  ? `Vencido há ${formatKM(Math.abs(maintenanceAlerts[0].remainingKm))}`
                  : `Faltam ${formatKM(maintenanceAlerts[0].remainingKm)}`}
                {maintenanceAlerts.length > 1
                  ? ` · +${maintenanceAlerts.length - 1} alerta(s)`
                  : ''}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0">
            Ver Oficina
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {/* Top Controls: Period Selector & Vehicle Selector + Odometers */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        {/* Period Filter */}
        <div className="space-y-2">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#121821] border border-slate-800/80">
            {PERIOD_OPTIONS.map((opt) => {
              const active = periodPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onPeriodChange(opt.id)}
                  className={`px-3 py-2 min-h-[38px] rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-[#05140E] font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {periodPreset === 'personalizado' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="date"
                value={customStart || shiftDateISO(-30)}
                onChange={(e) =>
                  onCustomRangeChange(e.target.value, customEnd || getTodayISO())
                }
                className="h-10 px-3 rounded-xl bg-[#121821] border border-slate-800 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
              <span className="text-xs text-slate-500">até</span>
              <input
                type="date"
                value={customEnd || getTodayISO()}
                onChange={(e) =>
                  onCustomRangeChange(customStart || shiftDateISO(-30), e.target.value)
                }
                className="h-10 px-3 rounded-xl bg-[#121821] border border-slate-800 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Vehicle Active Selector + Visible Odometer */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#121821] border border-slate-800/80">
            {(
              [
                { id: 'todos', label: 'Todos', icon: null },
                { id: 'moto', label: 'Moto', icon: Bike },
                { id: 'carro', label: 'Carro', icon: Car },
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              const active = vehicleFilter === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onVehicleFilterChange(v.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5" />}
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>

          {/* Unboxed Odometer Readout */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            {(vehicleFilter === 'todos' || vehicleFilter === 'moto') && moto.active && (
              <span className="inline-flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-sky-400" />
                <span>Moto:</span>
                <strong className="font-mono-num text-slate-100">
                  {formatKM(moto.odometer)}
                </strong>
              </span>
            )}
            {vehicleFilter === 'todos' && moto.active && carro.active && (
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
            )}
            {(vehicleFilter === 'todos' || vehicleFilter === 'carro') && carro.active && (
              <span className="inline-flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-sky-400" />
                <span>Carro:</span>
                <strong className="font-mono-num text-slate-100">
                  {formatKM(carro.odometer)}
                </strong>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Empty State Banner when cleared */}
      {isEmpty && (
        <div className="p-6 rounded-2xl bg-[#121821] border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">
              Nenhum lançamento registrado ainda
            </h2>
            <p className="text-sm text-slate-400">
              Registre seu primeiro turno ou abastecimento para acompanhar lucro real, consumo e reservas.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('lancamentos')}
              className="h-11 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
            >
              Registrar Primeiro Turno
            </button>
          </div>
        </div>
      )}

      {/* Primary Focal Financial Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Focal Anchor: Lucro Líquido Real */}
        <section className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-[#121821] border border-emerald-500/25 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-emerald-400">
                Lucro Líquido Real (Livre para o Bolso)
              </span>
              <span className="text-xs font-mono-num text-slate-300">
                Margem {formatNumberBR(summary.profitMarginPct, 1)}%
              </span>
            </div>
            <p
              className={`text-3xl sm:text-4xl font-bold font-mono-num tracking-tight ${
                summary.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatBRL(summary.netProfit)}
            </p>
            <p className="text-xs text-slate-400">
              Bruto descontando combustível, outros gastos e provisão do Cofre
            </p>
          </div>

          <div className="pt-4 border-t border-slate-800/80 grid grid-cols-3 gap-3 text-xs">
            <div>
              <span className="block text-slate-500">KM Rodados</span>
              <strong className="font-mono-num text-sky-400 text-sm">
                {formatKM(summary.kmDriven)}
              </strong>
            </div>
            <div>
              <span className="block text-slate-500">Corridas</span>
              <strong className="font-mono-num text-slate-100 text-sm">
                {summary.tripsCount}
              </strong>
            </div>
            <div>
              <span className="block text-slate-500">Tempo</span>
              <strong className="font-mono-num text-slate-100 text-sm">
                {formatHours(summary.hoursWorked)}
              </strong>
            </div>
          </div>
        </section>

        {/* 3 Secondary Financial Cards */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Faturamento Bruto */}
          <div className="p-5 rounded-2xl bg-[#121821] border border-slate-800/80 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Faturamento Bruto
              </span>
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="space-y-1">
              <p className="text-2xl font-bold font-mono-num text-slate-100">
                {formatBRL(summary.grossRevenue)}
              </p>
              <p className="text-xs text-slate-400">
                Inclui <span className="font-mono-num text-slate-300">{formatBRL(summary.tipsTotal)}</span> em gorjetas
              </p>
            </div>
          </div>

          {/* Gastos Operacionais */}
          <div className="p-5 rounded-2xl bg-[#121821] border border-slate-800/80 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Gastos Operacionais
              </span>
              <Wallet className="w-4 h-4 text-rose-400" />
            </div>
            <div className="space-y-1">
              <p className="text-2xl font-bold font-mono-num text-rose-400">
                {formatBRL(summary.operationalCosts)}
              </p>
              <p className="text-xs text-slate-400">
                Comb. <span className="font-mono-num text-slate-300">{formatBRL(summary.fuelCost)}</span> · Outros{' '}
                <span className="font-mono-num text-slate-300">
                  {formatBRL(summary.otherExpensesCost + summary.maintenanceOutOfPocketCost)}
                </span>
              </p>
            </div>
          </div>

          {/* Reserva Retida */}
          <div className="p-5 rounded-2xl bg-[#121821] border border-slate-800/80 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Reserva Retida
              </span>
              <Shield className="w-4 h-4 text-violet-400" />
            </div>
            <div className="space-y-1">
              <p className="text-2xl font-bold font-mono-num text-violet-400">
                {formatBRL(summary.reserveRetained)}
              </p>
              <p className="text-xs text-slate-400">
                Saldo total no Cofre:{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('manutencao')}
                  className="font-mono-num text-violet-300 hover:underline cursor-pointer"
                >
                  {formatBRL(vault.currentBalance)}
                </button>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Meta Diária de Lucro Líquido */}
      <section className="p-5 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-slate-100">
              Meta Diária de Lucro Líquido (Hoje)
            </h3>
            <p className="text-xs text-slate-400">
              Lucro livre de hoje:{' '}
              <strong className="font-mono-num text-emerald-400">
                {formatBRL(todaySummary.netProfit)}
              </strong>{' '}
              de{' '}
              <strong className="font-mono-num text-slate-200">
                {formatBRL(dailyGoal)}
              </strong>{' '}
              ({formatNumberBR(goalPct, 0)}%)
            </p>
          </div>

          {!editingGoal ? (
            <button
              type="button"
              onClick={() => {
                setGoalDraft(String(state.settings.dailyNetGoal));
                setEditingGoal(true);
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#090C10] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-slate-400" />
              <span>Ajustar Meta</span>
            </button>
          ) : (
            <form onSubmit={handleSaveGoal} className="flex items-center gap-2">
              <input
                type="number"
                step="1"
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                className="w-28 h-9 px-2.5 rounded-lg bg-[#090C10] border border-emerald-500/50 text-xs font-mono-num text-slate-100 focus:outline-none"
                autoFocus
              />
              <button
                type="submit"
                aria-label="Salvar meta"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-emerald-500 text-[#05140E] cursor-pointer"
              >
                <Check className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        <div className="w-full h-3 rounded-full bg-[#090C10] border border-slate-800/80 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              goalPct >= 100 ? 'bg-emerald-400' : 'bg-emerald-500'
            }`}
            style={{ width: `${goalPct}%` }}
          />
        </div>
      </section>

      {/* Indicadores de Eficiência (KPIs) */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-200">
          Indicadores de Eficiência
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Ganho por KM</span>
              <Gauge className="w-4 h-4 text-sky-400" />
            </div>
            <p className="text-xl font-bold font-mono-num text-slate-100">
              {summary.earningsPerKm !== null ? `${formatBRL(summary.earningsPerKm)}/km` : '—'}
            </p>
            <p className="text-xs text-slate-500">Faturamento bruto / KM rodado</p>
          </div>

          <div className="p-4 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Ganho por Hora</span>
              <Clock className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-xl font-bold font-mono-num text-slate-100">
              {summary.earningsPerHour !== null ? `${formatBRL(summary.earningsPerHour)}/h` : '—'}
            </p>
            <p className="text-xs text-slate-500">Média horária no período</p>
          </div>

          <div className="p-4 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Consumo Médio</span>
              <Droplets className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-xl font-bold font-mono-num text-slate-100">
              {formatKmPerL(summary.avgKmPerLiter)}
            </p>
            <p className="text-xs text-slate-500">
              {summary.avgKmPerLiterMethod === 'tanque_cheio'
                ? 'Baseado em tanques cheios'
                : summary.avgKmPerLiterMethod === 'media_geral'
                ? 'Média geral de litros/km'
                : 'Registre abastecimentos'}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Custo Total por KM</span>
              <Wrench className="w-4 h-4 text-violet-400" />
            </div>
            <p className="text-xl font-bold font-mono-num text-slate-100">
              {summary.costPerKm !== null ? `${formatBRL(summary.costPerKm)}/km` : '—'}
            </p>
            <p className="text-xs text-slate-500">
              Combustível + Taxa de Reserva/KM
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
