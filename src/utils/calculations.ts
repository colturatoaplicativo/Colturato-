import {
  AppState,
  FuelEntry,
  MaintenanceItem,
  PeriodPreset,
  ShiftEntry,
  UnifiedLedgerItem,
  VaultCategory,
  VehicleFilter,
  VehicleType,
} from '../types';
import { getPeriodRange, isDateInRange } from './formatters';

export interface FinancialSummary {
  grossRevenue: number;
  tipsTotal: number;
  fuelCost: number;
  otherExpensesCost: number;
  maintenanceOutOfPocketCost: number;
  operationalCosts: number;
  reserveRetained: number;
  netProfit: number;
  profitMarginPct: number;
  kmDriven: number;
  hoursWorked: number;
  tripsCount: number;
  earningsPerKm: number | null;
  earningsPerHour: number | null;
  avgKmPerLiter: number | null;
  avgKmPerLiterMethod: 'tanque_cheio' | 'media_geral' | 'sem_dados';
  costPerKm: number | null;
  fuelCostPerKm: number | null;
  reservePerKm: number | null;
}

export interface MaintenanceAlertItem {
  item: MaintenanceItem;
  vehicleLabel: string;
  currentOdometer: number;
  remainingKm: number;
  progressPct: number;
  status: 'ok' | 'atencao' | 'vencido';
}

export interface VaultStats {
  totalDeposited: number;
  totalRedeemed: number;
  currentBalance: number;
  byCategory: Record<
    VaultCategory,
    { deposited: number; redeemed: number; balance: number }
  >;
}

export function matchesVehicle(
  entryVehicle: VehicleType | 'geral',
  filter: VehicleFilter
): boolean {
  if (filter === 'todos') return true;
  if (entryVehicle === 'geral') return false;
  return entryVehicle === filter;
}

export function calculateFuelEfficiency(
  fuelLogs: FuelEntry[],
  shifts: ShiftEntry[],
  vehicleFilter: VehicleFilter
): { avg: number | null; method: 'tanque_cheio' | 'media_geral' | 'sem_dados' } {
  const filteredFuel = fuelLogs
    .filter((f) => matchesVehicle(f.vehicleId, vehicleFilter))
    .slice()
    .sort((a, b) => a.odometerKm - b.odometerKm || a.date.localeCompare(b.date));

  if (filteredFuel.length === 0) {
    return { avg: null, method: 'sem_dados' };
  }

  // Try tank-to-tank per vehicle
  const vehiclesToCheck: VehicleType[] =
    vehicleFilter === 'todos' ? ['moto', 'carro'] : [vehicleFilter];

  let fullTankDist = 0;
  let fullTankLiters = 0;

  for (const vId of vehiclesToCheck) {
    const vLogs = filteredFuel.filter((f) => f.vehicleId === vId);
    let lastFullKm: number | null = null;
    let litersSinceLastFull = 0;

    for (const log of vLogs) {
      if (lastFullKm === null) {
        if (log.fullTank) {
          lastFullKm = log.odometerKm;
          litersSinceLastFull = 0;
        }
      } else {
        litersSinceLastFull += log.liters;
        if (log.fullTank && log.odometerKm > lastFullKm && litersSinceLastFull > 0) {
          fullTankDist += log.odometerKm - lastFullKm;
          fullTankLiters += litersSinceLastFull;
          lastFullKm = log.odometerKm;
          litersSinceLastFull = 0;
        }
      }
    }
  }

  if (fullTankDist > 0 && fullTankLiters > 0) {
    return { avg: fullTankDist / fullTankLiters, method: 'tanque_cheio' };
  }

  // Fallback: total KM driven in shifts / total liters logged
  const totalShiftKm = shifts
    .filter((s) => matchesVehicle(s.vehicleId, vehicleFilter))
    .reduce((acc, s) => acc + s.kmDriven, 0);
  const totalLiters = filteredFuel.reduce((acc, f) => acc + f.liters, 0);

  if (totalShiftKm > 0 && totalLiters > 0) {
    return { avg: totalShiftKm / totalLiters, method: 'media_geral' };
  }

  return { avg: null, method: 'sem_dados' };
}

export function calculateFinancialSummary(
  state: AppState,
  preset: PeriodPreset,
  vehicleFilter: VehicleFilter,
  customStart?: string,
  customEnd?: string
): FinancialSummary {
  const { start, end } = getPeriodRange(preset, customStart, customEnd);

  const shifts = state.shifts.filter(
    (s) => isDateInRange(s.date, start, end) && matchesVehicle(s.vehicleId, vehicleFilter)
  );
  const fuelLogs = state.fuelLogs.filter(
    (f) => isDateInRange(f.date, start, end) && matchesVehicle(f.vehicleId, vehicleFilter)
  );
  const expenses = state.expenses.filter(
    (e) =>
      isDateInRange(e.date, start, end) &&
      (vehicleFilter === 'todos' ? true : e.vehicleId === vehicleFilter)
  );
  const maintenanceLogs = state.maintenanceLogs.filter(
    (m) =>
      isDateInRange(m.date, start, end) &&
      !m.paidFromVault &&
      matchesVehicle(m.vehicleId, vehicleFilter)
  );

  const tipsTotal = shifts.reduce((acc, s) => acc + s.tipsAmount, 0);
  const grossRevenue = shifts.reduce((acc, s) => acc + s.grossAmount + s.tipsAmount, 0);
  const reserveRetained = shifts.reduce((acc, s) => acc + s.reservaRetida, 0);
  const kmDriven = shifts.reduce((acc, s) => acc + s.kmDriven, 0);
  const hoursWorked = shifts.reduce((acc, s) => acc + s.hoursWorked, 0);
  const tripsCount = shifts.reduce((acc, s) => acc + s.tripsCount, 0);

  const fuelCost = fuelLogs.reduce((acc, f) => acc + f.totalPaid, 0);
  const otherExpensesCost = expenses.reduce((acc, e) => acc + e.amount, 0);
  const maintenanceOutOfPocketCost = maintenanceLogs.reduce((acc, m) => acc + m.amount, 0);

  const operationalCosts = fuelCost + otherExpensesCost + maintenanceOutOfPocketCost;
  const netProfit = grossRevenue - operationalCosts - reserveRetained;
  const profitMarginPct = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0;

  const earningsPerKm = kmDriven > 0 ? grossRevenue / kmDriven : null;
  const earningsPerHour = hoursWorked > 0 ? grossRevenue / hoursWorked : null;

  // Fuel efficiency uses period logs first, falling back to global vehicle logs if period has <2 full tanks
  let fuelEff = calculateFuelEfficiency(fuelLogs, shifts, vehicleFilter);
  if (fuelEff.method !== 'tanque_cheio') {
    const globalEff = calculateFuelEfficiency(state.fuelLogs, state.shifts, vehicleFilter);
    if (globalEff.avg !== null) {
      fuelEff = globalEff;
    }
  }

  const fuelCostPerKm = kmDriven > 0 ? fuelCost / kmDriven : null;
  const reservePerKm = kmDriven > 0 ? reserveRetained / kmDriven : null;
  const costPerKm = kmDriven > 0 ? (fuelCost + reserveRetained) / kmDriven : null;

  return {
    grossRevenue,
    tipsTotal,
    fuelCost,
    otherExpensesCost,
    maintenanceOutOfPocketCost,
    operationalCosts,
    reserveRetained,
    netProfit,
    profitMarginPct,
    kmDriven,
    hoursWorked,
    tripsCount,
    earningsPerKm,
    earningsPerHour,
    avgKmPerLiter: fuelEff.avg,
    avgKmPerLiterMethod: fuelEff.method,
    costPerKm,
    fuelCostPerKm,
    reservePerKm,
  };
}

export function calculateVaultStats(state: AppState): VaultStats {
  const byCategory: VaultStats['byCategory'] = {
    ipva_seguro: { deposited: 0, redeemed: 0, balance: 0 },
    manutencao: { deposited: 0, redeemed: 0, balance: 0 },
    depreciacao: { deposited: 0, redeemed: 0, balance: 0 },
  };

  for (const shift of state.shifts) {
    const split = shift.reservaSplit || {
      ipvaSeguro: 0.35,
      manutencao: 0.35,
      depreciacao: 0.3,
    };
    byCategory.ipva_seguro.deposited += shift.reservaRetida * split.ipvaSeguro;
    byCategory.manutencao.deposited += shift.reservaRetida * split.manutencao;
    byCategory.depreciacao.deposited += shift.reservaRetida * split.depreciacao;
  }

  for (const red of state.vaultRedemptions) {
    byCategory[red.category].redeemed += red.amount;
  }

  (Object.keys(byCategory) as VaultCategory[]).forEach((cat) => {
    byCategory[cat].balance = byCategory[cat].deposited - byCategory[cat].redeemed;
  });

  const totalDeposited =
    byCategory.ipva_seguro.deposited +
    byCategory.manutencao.deposited +
    byCategory.depreciacao.deposited;
  const totalRedeemed =
    byCategory.ipva_seguro.redeemed +
    byCategory.manutencao.redeemed +
    byCategory.depreciacao.redeemed;

  return {
    totalDeposited,
    totalRedeemed,
    currentBalance: totalDeposited - totalRedeemed,
    byCategory,
  };
}

export function getMaintenanceAlerts(
  state: AppState,
  vehicleFilter: VehicleFilter = 'todos'
): MaintenanceAlertItem[] {
  return state.maintenanceItems
    .filter((item) => {
      const vehicle = state.vehicles[item.vehicleId];
      if (!vehicle || !vehicle.active) return false;
      return matchesVehicle(item.vehicleId, vehicleFilter);
    })
    .map((item) => {
      const vehicle = state.vehicles[item.vehicleId];
      const currentOdometer = vehicle.odometer;
      const remainingKm = item.nextChangeKm - currentOdometer;
      const usedKm = Math.max(0, currentOdometer - item.lastChangeKm);
      const progressPct =
        item.intervalKm > 0
          ? Math.min(100, Math.max(0, (usedKm / item.intervalKm) * 100))
          : 100;

      let status: MaintenanceAlertItem['status'] = 'ok';
      if (remainingKm <= 0) {
        status = 'vencido';
      } else if (remainingKm <= 500) {
        status = 'atencao';
      }

      return {
        item,
        vehicleLabel: vehicle.label,
        currentOdometer,
        remainingKm,
        progressPct,
        status,
      };
    })
    .sort((a, b) => a.remainingKm - b.remainingKm);
}

export function buildUnifiedLedger(state: AppState): UnifiedLedgerItem[] {
  const items: UnifiedLedgerItem[] = [];

  for (const s of state.shifts) {
    const vLabel = state.vehicles[s.vehicleId]?.label || s.vehicleId;
    const total = s.grossAmount + s.tipsAmount;
    items.push({
      id: s.id,
      type: 'shift',
      date: s.date,
      createdAt: s.createdAt,
      vehicleId: s.vehicleId,
      title: `Turno · ${s.platforms.join(', ') || 'App'}`,
      subtitle: `${vLabel} · ${s.tripsCount} corridas · ${s.kmDriven} km · Reserva ${s.reservaRetida.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`,
      amount: total,
      isIncome: true,
      meta: `${s.hoursWorked}h`,
      raw: s,
    });
  }

  for (const f of state.fuelLogs) {
    const vLabel = state.vehicles[f.vehicleId]?.label || f.vehicleId;
    items.push({
      id: f.id,
      type: 'fuel',
      date: f.date,
      createdAt: f.createdAt,
      vehicleId: f.vehicleId,
      title: `Abastecimento · ${f.fuelType}`,
      subtitle: `${vLabel} · ${f.liters.toFixed(2).replace('.', ',')} L · ${f.odometerKm.toLocaleString('pt-BR')} km${f.fullTank ? ' · Tanque Cheio' : ''}`,
      amount: f.totalPaid,
      isIncome: false,
      raw: f,
    });
  }

  for (const e of state.expenses) {
    const vLabel =
      e.vehicleId === 'geral'
        ? 'Geral'
        : state.vehicles[e.vehicleId]?.label || e.vehicleId;
    items.push({
      id: e.id,
      type: 'expense',
      date: e.date,
      createdAt: e.createdAt,
      vehicleId: e.vehicleId,
      title: `Gasto · ${e.category}`,
      subtitle: `${vLabel}${e.notes ? ` · ${e.notes}` : ''}`,
      amount: e.amount,
      isIncome: false,
      raw: e,
    });
  }

  for (const m of state.maintenanceLogs) {
    const vLabel = state.vehicles[m.vehicleId]?.label || m.vehicleId;
    items.push({
      id: m.id,
      type: 'maintenance',
      date: m.date,
      createdAt: m.createdAt,
      vehicleId: m.vehicleId,
      title: `Manutenção · ${m.itemName}`,
      subtitle: `${vLabel} · ${m.odometerKm.toLocaleString('pt-BR')} km · ${m.paidFromVault ? 'Pago via Cofre' : 'Gasto Avulso'}${m.workshop ? ` · ${m.workshop}` : ''}`,
      amount: m.amount,
      isIncome: false,
      raw: m,
    });
  }

  for (const r of state.vaultRedemptions) {
    const catLabels: Record<VaultCategory, string> = {
      ipva_seguro: 'IPVA / Seguro',
      manutencao: 'Manutenção Pesada',
      depreciacao: 'Depreciação / Troca',
    };
    const vLabel =
      r.vehicleId === 'geral'
        ? 'Geral'
        : state.vehicles[r.vehicleId]?.label || r.vehicleId;
    items.push({
      id: r.id,
      type: 'vault_redemption',
      date: r.date,
      createdAt: r.createdAt,
      vehicleId: r.vehicleId,
      title: `Resgate do Cofre · ${catLabels[r.category]}`,
      subtitle: `${vLabel} · ${r.description}`,
      amount: r.amount,
      isIncome: false,
      raw: r,
    });
  }

  return items.sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
  );
}

export function getHighestOdometerForVehicle(
  state: AppState,
  vehicleId: VehicleType
): number {
  let maxKm = 0;
  for (const s of state.shifts) {
    if (s.vehicleId === vehicleId && s.kmEnd > maxKm) maxKm = s.kmEnd;
  }
  for (const f of state.fuelLogs) {
    if (f.vehicleId === vehicleId && f.odometerKm > maxKm) maxKm = f.odometerKm;
  }
  for (const m of state.maintenanceLogs) {
    if (m.vehicleId === vehicleId && m.odometerKm > maxKm) maxKm = m.odometerKm;
  }
  return maxKm;
}
