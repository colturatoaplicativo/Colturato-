export type TabId = 'dashboard' | 'lancamentos' | 'rotas' | 'manutencao' | 'relatorios';

export type VehicleType = 'moto' | 'carro';
export type VehicleFilter = 'todos' | VehicleType;

export type PeriodPreset = 'hoje' | 'semana' | 'mes' | 'personalizado' | 'tudo';

export type AppPlatform = 'Uber' | '99' | 'iFood' | 'Particular' | 'Outros';

export type FuelType = 'Gasolina' | 'Etanol' | 'GNV';

export type ExpenseCategory =
  | 'Alimentação'
  | 'Lavagem'
  | 'Pedágio/Estacionamento'
  | 'Plano de Celular'
  | 'Outros';

export type VaultCategory = 'ipva_seguro' | 'manutencao' | 'depreciacao';

export interface RouteStartPoint {
  label: string;
  lat: number;
  lng: number;
  source: 'gps' | 'manual';
}

export interface RouteStop {
  id: string;
  address: string;
  shortLabel: string;
  lat: number;
  lng: number;
  notes?: string;
  customer?: string;
  deliveryValue?: number;
  completed: boolean;
  distanceFromPrevKm?: number;
}

export interface RoutePlan {
  startPoint: RouteStartPoint | null;
  stops: RouteStop[];
  autoOptimize: boolean;
  totalKm: number;
}

export interface ReserveWizardConfig {
  mode: 'manual' | 'wizard';
  annualIpva: number;
  annualInsurance: number;
  annualDepreciation: number;
  annualMaintenance: number;
  annualKm: number;
}

export interface ReserveSplit {
  ipvaSeguro: number; // 0..1
  manutencao: number; // 0..1
  depreciacao: number; // 0..1
}

export interface Vehicle {
  id: VehicleType;
  label: string;
  active: boolean;
  model: string;
  year: string;
  plate: string;
  odometer: number;
  reserveRatePerKm: number;
  reserveSplit: ReserveSplit;
  reserveConfig: ReserveWizardConfig;
}

export interface ShiftEntry {
  id: string;
  date: string; // YYYY-MM-DD
  vehicleId: VehicleType;
  platforms: AppPlatform[];
  tripsCount: number;
  grossAmount: number;
  tipsAmount: number;
  kmStart: number;
  kmEnd: number;
  kmDriven: number;
  hoursWorked: number;
  reservaRetida: number;
  reservaSplit: ReserveSplit;
  notes?: string;
  createdAt: string;
}

export interface FuelEntry {
  id: string;
  date: string; // YYYY-MM-DD
  vehicleId: VehicleType;
  fuelType: FuelType;
  totalPaid: number;
  pricePerLiter: number;
  liters: number;
  odometerKm: number;
  fullTank: boolean;
  createdAt: string;
}

export interface ExpenseEntry {
  id: string;
  date: string; // YYYY-MM-DD
  vehicleId: VehicleType | 'geral';
  category: ExpenseCategory;
  amount: number;
  notes?: string;
  createdAt: string;
}

export interface MaintenanceItem {
  id: string;
  vehicleId: VehicleType;
  name: string;
  intervalKm: number;
  lastChangeKm: number;
  nextChangeKm: number;
  lastChangeDate?: string;
}

export interface MaintenanceLog {
  id: string;
  date: string; // YYYY-MM-DD
  vehicleId: VehicleType;
  itemId?: string;
  itemName: string;
  odometerKm: number;
  amount: number;
  workshop?: string;
  notes?: string;
  paidFromVault: boolean;
  vaultRedemptionId?: string;
  createdAt: string;
}

export interface VaultRedemption {
  id: string;
  date: string; // YYYY-MM-DD
  vehicleId: VehicleType | 'geral';
  category: VaultCategory;
  amount: number;
  description: string;
  createdAt: string;
}

export interface AppSettings {
  dailyNetGoal: number;
}

export interface AppState {
  version: number;
  vehicles: Record<VehicleType, Vehicle>;
  shifts: ShiftEntry[];
  fuelLogs: FuelEntry[];
  expenses: ExpenseEntry[];
  maintenanceItems: MaintenanceItem[];
  maintenanceLogs: MaintenanceLog[];
  vaultRedemptions: VaultRedemption[];
  settings: AppSettings;
  routePlan: RoutePlan;
}

export type LedgerEntryType =
  | 'shift'
  | 'fuel'
  | 'expense'
  | 'maintenance'
  | 'vault_redemption';

export interface UnifiedLedgerItem {
  id: string;
  type: LedgerEntryType;
  date: string;
  createdAt: string;
  vehicleId: VehicleType | 'geral';
  title: string;
  subtitle: string;
  amount: number;
  isIncome: boolean;
  meta?: string;
  raw:
    | ShiftEntry
    | FuelEntry
    | ExpenseEntry
    | MaintenanceLog
    | VaultRedemption;
}
