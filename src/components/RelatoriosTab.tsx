import { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppPlatform,
  AppState,
  ExpenseCategory,
  ExpenseEntry,
  FuelEntry,
  FuelType,
  LedgerEntryType,
  PeriodPreset,
  ShiftEntry,
  UnifiedLedgerItem,
  VehicleFilter,
  VehicleType,
} from '../types';
import {
  buildUnifiedLedger,
  calculateFinancialSummary,
  calculateVaultStats,
  matchesVehicle,
} from '../utils/calculations';
import {
  exportCSVReport,
  exportJSONBackup,
  exportPDFReport,
} from '../utils/exporters';
import {
  formatBRL,
  formatDateBR,
  formatNumberBR,
  formatShortDateBR,
  getPeriodRange,
  getTodayISO,
  isDateInRange,
  shiftDateISO,
} from '../utils/formatters';

interface RelatoriosTabProps {
  state: AppState;
  onUpdateShift: (
    id: string,
    updates: Omit<ShiftEntry, 'id' | 'kmDriven' | 'reservaRetida' | 'reservaSplit' | 'createdAt'>
  ) => void;
  onDeleteShift: (id: string) => void;
  onUpdateFuel: (
    id: string,
    updates: Omit<FuelEntry, 'id' | 'liters' | 'createdAt'>
  ) => void;
  onDeleteFuel: (id: string) => void;
  onUpdateExpense: (
    id: string,
    updates: Omit<ExpenseEntry, 'id' | 'createdAt'>
  ) => void;
  onDeleteExpense: (id: string) => void;
  onDeleteMaintenanceLog: (id: string) => void;
  onDeleteVaultRedemption: (id: string) => void;
  onShowToast: (text: string, tone: 'success' | 'info' | 'warning' | 'error') => void;
}

const PERIOD_PRESETS: { id: PeriodPreset; label: string }[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'semana', label: 'Esta Semana' },
  { id: 'mes', label: 'Este Mês' },
  { id: 'tudo', label: 'Tudo' },
  { id: 'personalizado', label: 'Personalizado' },
];

const TYPE_OPTIONS: { id: 'todos' | LedgerEntryType; label: string }[] = [
  { id: 'todos', label: 'Todos os Tipos' },
  { id: 'shift', label: 'Corridas / Turnos' },
  { id: 'fuel', label: 'Abastecimentos' },
  { id: 'expense', label: 'Outros Gastos' },
  { id: 'maintenance', label: 'Manutenções' },
  { id: 'vault_redemption', label: 'Resgates do Cofre' },
];

export function RelatoriosTab({
  state,
  onUpdateShift,
  onDeleteShift,
  onUpdateFuel,
  onDeleteFuel,
  onUpdateExpense,
  onDeleteExpense,
  onDeleteMaintenanceLog,
  onDeleteVaultRedemption,
  onShowToast,
}: RelatoriosTabProps) {
  const [period, setPeriod] = useState<PeriodPreset>('mes');
  const [customStart, setCustomStart] = useState(shiftDateISO(-30));
  const [customEnd, setCustomEnd] = useState(getTodayISO());
  const [typeFilter, setTypeFilter] = useState<'todos' | LedgerEntryType>('todos');
  const [vehicleFilter, setVehicleFilter] = useState<VehicleFilter>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  // Edit modals state
  const [editingShift, setEditingShift] = useState<ShiftEntry | null>(null);
  const [editingFuel, setEditingFuel] = useState<FuelEntry | null>(null);
  const [editingExpense, setEditingExpense] = useState<ExpenseEntry | null>(null);

  const { start, end } = getPeriodRange(period, customStart, customEnd);
  const periodLabel =
    period === 'hoje'
      ? 'Hoje'
      : period === 'semana'
      ? 'Esta Semana'
      : period === 'mes'
      ? 'Este Mês'
      : period === 'tudo'
      ? 'Todo o Histórico'
      : `${formatDateBR(start)} a ${formatDateBR(end)}`;

  const summary = calculateFinancialSummary(
    state,
    period,
    vehicleFilter,
    customStart,
    customEnd
  );
  const vault = calculateVaultStats(state);

  const allLedger = useMemo(() => buildUnifiedLedger(state), [state]);

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allLedger.filter((item) => {
      if (!isDateInRange(item.date, start, end)) return false;
      if (typeFilter !== 'todos' && item.type !== typeFilter) return false;
      if (vehicleFilter !== 'todos') {
        if (item.vehicleId === 'geral') return false;
        if (!matchesVehicle(item.vehicleId, vehicleFilter)) return false;
      }
      if (q) {
        const hay = `${item.title} ${item.subtitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allLedger, start, end, typeFilter, vehicleFilter, searchQuery]);

  // Stacked Bar Chart Data: group by date (last 14 active days or months if > 45 days)
  const barSeries = useMemo(() => {
    const map = new Map<
      string,
      { label: string; gross: number; reserve: number; costs: number; net: number }
    >();

    const useMonthly =
      period === 'tudo' ||
      (period === 'personalizado' &&
        (new Date(end).getTime() - new Date(start).getTime()) / 86400000 > 45);

    const getBucketKey = (iso: string) => (useMonthly ? iso.slice(0, 7) : iso);
    const getBucketLabel = (key: string) =>
      useMonthly ? `${key.slice(5, 7)}/${key.slice(2, 4)}` : formatShortDateBR(key);

    for (const s of state.shifts) {
      if (!isDateInRange(s.date, start, end)) continue;
      if (!matchesVehicle(s.vehicleId, vehicleFilter)) continue;
      const key = getBucketKey(s.date);
      const cur = map.get(key) || {
        label: getBucketLabel(key),
        gross: 0,
        reserve: 0,
        costs: 0,
        net: 0,
      };
      cur.gross += s.grossAmount + s.tipsAmount;
      cur.reserve += s.reservaRetida;
      map.set(key, cur);
    }

    for (const f of state.fuelLogs) {
      if (!isDateInRange(f.date, start, end)) continue;
      if (!matchesVehicle(f.vehicleId, vehicleFilter)) continue;
      const key = getBucketKey(f.date);
      const cur = map.get(key) || {
        label: getBucketLabel(key),
        gross: 0,
        reserve: 0,
        costs: 0,
        net: 0,
      };
      cur.costs += f.totalPaid;
      map.set(key, cur);
    }

    for (const e of state.expenses) {
      if (!isDateInRange(e.date, start, end)) continue;
      if (vehicleFilter !== 'todos' && e.vehicleId !== vehicleFilter) continue;
      const key = getBucketKey(e.date);
      const cur = map.get(key) || {
        label: getBucketLabel(key),
        gross: 0,
        reserve: 0,
        costs: 0,
        net: 0,
      };
      cur.costs += e.amount;
      map.set(key, cur);
    }

    for (const m of state.maintenanceLogs) {
      if (m.paidFromVault) continue;
      if (!isDateInRange(m.date, start, end)) continue;
      if (!matchesVehicle(m.vehicleId, vehicleFilter)) continue;
      const key = getBucketKey(m.date);
      const cur = map.get(key) || {
        label: getBucketLabel(key),
        gross: 0,
        reserve: 0,
        costs: 0,
        net: 0,
      };
      cur.costs += m.amount;
      map.set(key, cur);
    }

    const sortedKeys = Array.from(map.keys()).sort();
    const sliced = sortedKeys.slice(-14);
    return sliced.map((k) => {
      const item = map.get(k)!;
      const net = Math.max(0, item.gross - item.costs - item.reserve);
      return { ...item, net };
    });
  }, [state, start, end, vehicleFilter, period]);

  const maxBarStack = Math.max(
    1,
    ...barSeries.map((b) => b.net + b.reserve + b.costs)
  );

  // Donut Chart Data: Cost breakdown
  const costSlices = useMemo(() => {
    const maintenanceTotal = state.maintenanceLogs
      .filter(
        (m) =>
          isDateInRange(m.date, start, end) &&
          matchesVehicle(m.vehicleId, vehicleFilter)
      )
      .reduce((acc, m) => acc + m.amount, 0);

    const slices = [
      { label: 'Combustível', value: summary.fuelCost, color: '#F43F5E' },
      {
        label: 'Reserva IPVA/Seg/Deprec',
        value: summary.reserveRetained,
        color: '#8B5CF6',
      },
      { label: 'Manutenção', value: maintenanceTotal, color: '#F59E0B' },
      { label: 'Outros Gastos', value: summary.otherExpensesCost, color: '#38BDF8' },
    ];
    const total = slices.reduce((acc, s) => acc + s.value, 0);
    return { slices, total };
  }, [state.maintenanceLogs, start, end, vehicleFilter, summary]);

  const handleDeleteLedgerItem = (item: UnifiedLedgerItem) => {
    if (item.type === 'shift') onDeleteShift(item.id);
    else if (item.type === 'fuel') onDeleteFuel(item.id);
    else if (item.type === 'expense') onDeleteExpense(item.id);
    else if (item.type === 'maintenance') onDeleteMaintenanceLog(item.id);
    else if (item.type === 'vault_redemption') onDeleteVaultRedemption(item.id);
    setConfirmDeleteId(null);
  };

  return (
    <div className="space-y-6">
      {/* Export Actions + Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Histórico e Relatórios
          </h2>
          <p className="text-xs text-slate-400">
            Análise visual de faturamento, divisão de custos e auditoria completa
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportCSVReport(filteredLedger, summary, periodLabel);
              onShowToast('CSV exportado com os filtros atuais.', 'success');
            }}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#121821] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-emerald-300 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportPDFReport(
                filteredLedger,
                summary,
                vault,
                periodLabel,
                vehicleFilter,
                period
              );
              onShowToast('PDF gerado com sucesso.', 'success');
            }}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#121821] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-sky-300 transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Exportar PDF</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportJSONBackup(state);
              onShowToast('Backup JSON baixado.', 'success');
            }}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#121821] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-violet-300 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Backup JSON</span>
          </button>
        </div>
      </div>

      {/* Advanced Filters */}
      <div className="p-4 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIOD_PRESETS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                period === opt.id
                  ? 'bg-emerald-500 text-[#05140E] font-semibold'
                  : 'bg-[#090C10] text-slate-400 hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {period === 'personalizado' && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-xs text-slate-100"
            />
            <span className="text-xs text-slate-500">até</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-xs text-slate-100"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'todos' | LedgerEntryType)}
            className="h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-xs sm:text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            {TYPE_OPTIONS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value as VehicleFilter)}
            className="h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-xs sm:text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="todos">Todos os Veículos</option>
            <option value="moto">Somente Moto</option>
            <option value="carro">Somente Carro</option>
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar app, peça, oficina..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#090C10] border border-slate-800 text-xs sm:text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Stacked Bar Chart */}
        <section className="lg:col-span-7 p-5 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Composição do Faturamento Bruto
              </h3>
              <p className="text-xs text-slate-400">
                Lucro Livre vs. Reserva Retida vs. Gastos Operacionais
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                Lucro Livre
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-violet-500" />
                Reserva
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                Gastos
              </span>
            </div>
          </div>

          {barSeries.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-500">
              Sem movimentação suficiente no período selecionado.
            </div>
          ) : (
            <div className="relative">
              {hoveredBarIdx !== null && barSeries[hoveredBarIdx] && (
                <div className="mb-2 px-3 py-2 rounded-xl bg-[#090C10] border border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <strong className="text-slate-100">
                    {barSeries[hoveredBarIdx].label}
                  </strong>
                  <span className="text-emerald-400 font-mono-num">
                    Livre: {formatBRL(barSeries[hoveredBarIdx].net)}
                  </span>
                  <span className="text-violet-400 font-mono-num">
                    Reserva: {formatBRL(barSeries[hoveredBarIdx].reserve)}
                  </span>
                  <span className="text-rose-400 font-mono-num">
                    Gastos: {formatBRL(barSeries[hoveredBarIdx].costs)}
                  </span>
                </div>
              )}

              <div className="h-52 flex items-end gap-1.5 sm:gap-2.5 pt-4">
                {barSeries.map((bar, idx) => {
                  const total = bar.net + bar.reserve + bar.costs;
                  const netH = (bar.net / maxBarStack) * 100;
                  const resH = (bar.reserve / maxBarStack) * 100;
                  const costH = (bar.costs / maxBarStack) * 100;
                  return (
                    <button
                      key={bar.label + idx}
                      type="button"
                      onMouseEnter={() => setHoveredBarIdx(idx)}
                      onMouseLeave={() => setHoveredBarIdx(null)}
                      onClick={() =>
                        setHoveredBarIdx(hoveredBarIdx === idx ? null : idx)
                      }
                      className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group cursor-pointer focus:outline-none"
                    >
                      <div className="w-full max-w-[34px] flex-1 flex flex-col justify-end rounded-t-md overflow-hidden">
                        {total > 0 ? (
                          <>
                            <div
                              style={{ height: `${costH}%` }}
                              className="w-full bg-rose-500/90 group-hover:bg-rose-400 transition-colors"
                            />
                            <div
                              style={{ height: `${resH}%` }}
                              className="w-full bg-violet-500/90 group-hover:bg-violet-400 transition-colors"
                            />
                            <div
                              style={{ height: `${netH}%` }}
                              className="w-full bg-emerald-500/90 group-hover:bg-emerald-400 transition-colors"
                            />
                          </>
                        ) : (
                          <div className="w-full h-1 bg-slate-800 rounded" />
                        )}
                      </div>
                      <span className="text-[10px] font-mono-num text-slate-500 group-hover:text-slate-200 whitespace-nowrap">
                        {bar.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Donut Chart: Cost Breakdown */}
        <section className="lg:col-span-5 p-5 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Divisão Detalhada dos Custos
            </h3>
            <p className="text-xs text-slate-400">
              Combustível vs. Reserva vs. Manutenção vs. Outros
            </p>
          </div>

          {costSlices.total <= 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-500">
              Nenhum custo ou reserva registrado neste filtro.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5 pt-2">
              <div className="relative w-40 h-40 shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                  {(() => {
                    const radius = 44;
                    const circumference = 2 * Math.PI * radius;
                    let offset = 0;
                    return costSlices.slices.map((slice) => {
                      if (slice.value <= 0) return null;
                      const pct = slice.value / costSlices.total;
                      const dash = pct * circumference;
                      const el = (
                        <circle
                          key={slice.label}
                          cx="60"
                          cy="60"
                          r={radius}
                          fill="transparent"
                          stroke={slice.color}
                          strokeWidth="18"
                          strokeDasharray={`${dash} ${circumference - dash}`}
                          strokeDashoffset={-offset}
                        />
                      );
                      offset += dash;
                      return el;
                    });
                  })()}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                  <span className="text-[10px] text-slate-400">Total Custos</span>
                  <strong className="text-xs font-bold font-mono-num text-slate-100">
                    {formatBRL(costSlices.total)}
                  </strong>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2.5">
                {costSlices.slices.map((slice) => {
                  const pct =
                    costSlices.total > 0 ? (slice.value / costSlices.total) * 100 : 0;
                  return (
                    <div
                      key={slice.label}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="text-slate-300 truncate">{slice.label}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono-num">
                        <span className="text-slate-100 font-semibold">
                          {formatBRL(slice.value)}
                        </span>
                        <span className="text-slate-500 w-10 text-right">
                          {formatNumberBR(pct, 0)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Chronological Ledger */}
      <section className="p-5 sm:p-6 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-100">
            Lançamentos Cronológicos
          </h3>
          <span className="text-xs font-mono-num text-slate-400">
            {filteredLedger.length} registro(s)
          </span>
        </div>

        {filteredLedger.length === 0 ? (
          <p className="text-sm text-slate-400 py-6 text-center">
            Nenhum lançamento encontrado para os filtros aplicados.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {filteredLedger.map((item) => {
              const canEdit =
                item.type === 'shift' ||
                item.type === 'fuel' ||
                item.type === 'expense';

              return (
                <div
                  key={`${item.type}-${item.id}`}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono-num text-slate-300">
                        {formatDateBR(item.date)}
                      </span>
                      {item.meta && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{item.meta}</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-100 truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-400 truncate">{item.subtitle}</p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span
                      className={`text-sm font-bold font-mono-num ${
                        item.isIncome ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {item.isIncome ? '+' : '-'} {formatBRL(item.amount)}
                    </span>

                    <div className="flex items-center gap-1">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            if (item.type === 'shift')
                              setEditingShift(item.raw as ShiftEntry);
                            else if (item.type === 'fuel')
                              setEditingFuel(item.raw as FuelEntry);
                            else if (item.type === 'expense')
                              setEditingExpense(item.raw as ExpenseEntry);
                          }}
                          aria-label="Editar lançamento"
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-sky-400 hover:bg-[#090C10] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}

                      {confirmDeleteId === item.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteLedgerItem(item)}
                          className="h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                        >
                          Excluir
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label="Remover lançamento"
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-400 hover:bg-[#090C10] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Edit Shift Modal */}
      {editingShift && (
        <EditShiftModal
          shift={editingShift}
          onClose={() => setEditingShift(null)}
          onSave={(updates) => {
            onUpdateShift(editingShift.id, updates);
            setEditingShift(null);
          }}
        />
      )}

      {/* Edit Fuel Modal */}
      {editingFuel && (
        <EditFuelModal
          fuel={editingFuel}
          onClose={() => setEditingFuel(null)}
          onSave={(updates) => {
            onUpdateFuel(editingFuel.id, updates);
            setEditingFuel(null);
          }}
        />
      )}

      {/* Edit Expense Modal */}
      {editingExpense && (
        <EditExpenseModal
          expense={editingExpense}
          onClose={() => setEditingExpense(null)}
          onSave={(updates) => {
            onUpdateExpense(editingExpense.id, updates);
            setEditingExpense(null);
          }}
        />
      )}
    </div>
  );
}

function EditShiftModal({
  shift,
  onClose,
  onSave,
}: {
  shift: ShiftEntry;
  onClose: () => void;
  onSave: (
    updates: Omit<
      ShiftEntry,
      'id' | 'kmDriven' | 'reservaRetida' | 'reservaSplit' | 'createdAt'
    >
  ) => void;
}) {
  const [date, setDate] = useState(shift.date);
  const [vehicleId, setVehicleId] = useState<VehicleType>(shift.vehicleId);
  const [platforms, setPlatforms] = useState<AppPlatform[]>(shift.platforms);
  const [tripsCount, setTripsCount] = useState(String(shift.tripsCount));
  const [grossAmount, setGrossAmount] = useState(String(shift.grossAmount));
  const [tipsAmount, setTipsAmount] = useState(String(shift.tipsAmount));
  const [kmStart, setKmStart] = useState(String(shift.kmStart));
  const [kmEnd, setKmEnd] = useState(String(shift.kmEnd));
  const [hoursWorked, setHoursWorked] = useState(String(shift.hoursWorked));

  const ALL_PLATFORMS: AppPlatform[] = ['Uber', '99', 'iFood', 'Particular', 'Outros'];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      date,
      vehicleId,
      platforms,
      tripsCount: Math.max(0, Number(tripsCount) || 0),
      grossAmount: Math.max(0, Number(grossAmount) || 0),
      tipsAmount: Math.max(0, Number(tipsAmount) || 0),
      kmStart: Math.max(0, Number(kmStart) || 0),
      kmEnd: Math.max(Number(kmStart) || 0, Number(kmEnd) || 0),
      hoursWorked: Math.max(0, Number(hoursWorked) || 0),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4">
      <div className="w-full md:max-w-md bg-[#121821] border-t md:border border-slate-800 rounded-t-3xl md:rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-100">Editar Turno</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80dvh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Data</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Veículo</label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value as VehicleType)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100"
              >
                <option value="moto">Moto</option>
                <option value="carro">Carro</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ALL_PLATFORMS.map((p) => {
              const active = platforms.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() =>
                    setPlatforms((prev) =>
                      prev.includes(p)
                        ? prev.length > 1
                          ? prev.filter((x) => x !== p)
                          : prev
                        : [...prev, p]
                    )
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#090C10] border-slate-800 text-slate-400'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Ganho (R$)</label>
              <input
                type="number"
                step="0.01"
                value={grossAmount}
                onChange={(e) => setGrossAmount(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Gorjetas (R$)</label>
              <input
                type="number"
                step="0.01"
                value={tipsAmount}
                onChange={(e) => setTipsAmount(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">KM Inicial</label>
              <input
                type="number"
                value={kmStart}
                onChange={(e) => setKmStart(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">KM Final</label>
              <input
                type="number"
                value={kmEnd}
                onChange={(e) => setKmEnd(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Corridas</label>
              <input
                type="number"
                value={tripsCount}
                onChange={(e) => setTripsCount(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Horas</label>
              <input
                type="number"
                step="0.5"
                value={hoursWorked}
                onChange={(e) => setHoursWorked(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-sm cursor-pointer"
          >
            Salvar Alterações
          </button>
        </form>
      </div>
    </div>
  );
}

function EditFuelModal({
  fuel,
  onClose,
  onSave,
}: {
  fuel: FuelEntry;
  onClose: () => void;
  onSave: (updates: Omit<FuelEntry, 'id' | 'liters' | 'createdAt'>) => void;
}) {
  const [date, setDate] = useState(fuel.date);
  const [vehicleId, setVehicleId] = useState<VehicleType>(fuel.vehicleId);
  const [fuelType, setFuelType] = useState<FuelType>(fuel.fuelType);
  const [totalPaid, setTotalPaid] = useState(String(fuel.totalPaid));
  const [pricePerLiter, setPricePerLiter] = useState(String(fuel.pricePerLiter));
  const [odometerKm, setOdometerKm] = useState(String(fuel.odometerKm));
  const [fullTank, setFullTank] = useState(fuel.fullTank);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      date,
      vehicleId,
      fuelType,
      totalPaid: Math.max(0, Number(totalPaid) || 0),
      pricePerLiter: Math.max(0.01, Number(pricePerLiter) || 1),
      odometerKm: Math.max(0, Number(odometerKm) || 0),
      fullTank,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4">
      <div className="w-full md:max-w-md bg-[#121821] border-t md:border border-slate-800 rounded-t-3xl md:rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-100">
            Editar Abastecimento
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Data</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Veículo</label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value as VehicleType)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100"
              >
                <option value="moto">Moto</option>
                <option value="carro">Carro</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Combustível</label>
            <select
              value={fuelType}
              onChange={(e) => setFuelType(e.target.value as FuelType)}
              className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100"
            >
              <option value="Gasolina">Gasolina</option>
              <option value="Etanol">Etanol</option>
              <option value="GNV">GNV</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Valor Pago (R$)</label>
              <input
                type="number"
                step="0.01"
                value={totalPaid}
                onChange={(e) => setTotalPaid(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Preço/L (R$)</label>
              <input
                type="number"
                step="0.01"
                value={pricePerLiter}
                onChange={(e) => setPricePerLiter(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Odômetro (KM)</label>
              <input
                type="number"
                value={odometerKm}
                onChange={(e) => setOdometerKm(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100"
              />
            </div>
            <label className="flex items-center gap-2 h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={fullTank}
                onChange={(e) => setFullTank(e.target.checked)}
                className="w-4 h-4 accent-emerald-500"
              />
              <span className="text-xs text-slate-200">Tanque Cheio</span>
            </label>
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm cursor-pointer"
          >
            Salvar Alterações
          </button>
        </form>
      </div>
    </div>
  );
}

function EditExpenseModal({
  expense,
  onClose,
  onSave,
}: {
  expense: ExpenseEntry;
  onClose: () => void;
  onSave: (updates: Omit<ExpenseEntry, 'id' | 'createdAt'>) => void;
}) {
  const [date, setDate] = useState(expense.date);
  const [vehicleId, setVehicleId] = useState<VehicleType | 'geral'>(expense.vehicleId);
  const [category, setCategory] = useState<ExpenseCategory>(expense.category);
  const [amount, setAmount] = useState(String(expense.amount));
  const [notes, setNotes] = useState(expense.notes || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      date,
      vehicleId,
      category,
      amount: Math.max(0, Number(amount) || 0),
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4">
      <div className="w-full md:max-w-md bg-[#121821] border-t md:border border-slate-800 rounded-t-3xl md:rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-100">Editar Gasto</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Data</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Veículo</label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value as VehicleType | 'geral')}
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100"
              >
                <option value="moto">Moto</option>
                <option value="carro">Carro</option>
                <option value="geral">Geral</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Categoria</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100"
            >
              <option value="Alimentação">Alimentação</option>
              <option value="Lavagem">Lavagem</option>
              <option value="Pedágio/Estacionamento">Pedágio/Estacionamento</option>
              <option value="Plano de Celular">Plano de Celular</option>
              <option value="Outros">Outros</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Valor (R$)</label>
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Observação</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100"
            />
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#090C10] font-semibold text-sm cursor-pointer"
          >
            Salvar Alterações
          </button>
        </form>
      </div>
    </div>
  );
}
