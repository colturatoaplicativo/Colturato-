import { useState } from 'react';
import {
  AlertCircle,
  Bike,
  Calculator,
  Car,
  CheckCircle2,
  Plus,
  Shield,
  Sliders,
  Trash2,
  Vault,
  Wrench,
  X,
} from 'lucide-react';
import {
  AppState,
  MaintenanceItem,
  VaultCategory,
  Vehicle,
  VehicleType,
} from '../types';
import { calculateVaultStats, getMaintenanceAlerts } from '../utils/calculations';
import {
  formatBRL,
  formatDateBR,
  formatKM,
  formatNumberBR,
  getTodayISO,
} from '../utils/formatters';

interface ManutencaoCofreTabProps {
  state: AppState;
  onUpdateVehicle: (vId: VehicleType, updates: Partial<Vehicle>) => void;
  onAddVaultRedemption: (data: {
    date: string;
    vehicleId: VehicleType | 'geral';
    category: VaultCategory;
    amount: number;
    description: string;
  }) => void;
  onAddMaintenanceItem: (data: Omit<MaintenanceItem, 'id'>) => void;
  onDeleteMaintenanceItem: (id: string) => void;
  onCompleteMaintenance: (params: {
    itemId?: string;
    vehicleId: VehicleType;
    itemName: string;
    odometerKm: number;
    amount: number;
    date: string;
    workshop?: string;
    notes?: string;
    paidFromVault: boolean;
  }) => void;
  onDeleteMaintenanceLog: (id: string) => void;
}

export function ManutencaoCofreTab({
  state,
  onUpdateVehicle,
  onAddVaultRedemption,
  onAddMaintenanceItem,
  onDeleteMaintenanceItem,
  onCompleteMaintenance,
  onDeleteMaintenanceLog,
}: ManutencaoCofreTabProps) {
  const [sectionView, setSectionView] = useState<'ambos' | 'cofre' | 'oficina'>('ambos');
  const [configVehicle, setConfigVehicle] = useState<VehicleType>('moto');

  // Vault rate configurator state
  const currentVehicle = state.vehicles[configVehicle];
  const [rateMode, setRateMode] = useState<'manual' | 'wizard'>(
    currentVehicle.reserveConfig.mode
  );
  const [manualRate, setManualRate] = useState(
    String(currentVehicle.reserveRatePerKm)
  );
  const [wizIpva, setWizIpva] = useState(
    String(currentVehicle.reserveConfig.annualIpva)
  );
  const [wizIns, setWizIns] = useState(
    String(currentVehicle.reserveConfig.annualInsurance)
  );
  const [wizDep, setWizDep] = useState(
    String(currentVehicle.reserveConfig.annualDepreciation)
  );
  const [wizMaint, setWizMaint] = useState(
    String(currentVehicle.reserveConfig.annualMaintenance)
  );
  const [wizKm, setWizKm] = useState(
    String(currentVehicle.reserveConfig.annualKm)
  );

  // Redeem modal
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [rDate, setRDate] = useState(getTodayISO());
  const [rVehicle, setRVehicle] = useState<VehicleType | 'geral'>('moto');
  const [rCat, setRCat] = useState<VaultCategory>('ipva_seguro');
  const [rAmount, setRAmount] = useState('');
  const [rDesc, setRDesc] = useState('');
  const [rError, setRError] = useState('');

  // Vehicle editing state
  const [editingVehicle, setEditingVehicle] = useState<VehicleType | null>(null);
  const [vModel, setVModel] = useState('');
  const [vYear, setVYear] = useState('');
  const [vPlate, setVPlate] = useState('');
  const [vOdo, setVOdo] = useState('');
  const [vActive, setVActive] = useState(true);

  // Add preventive maintenance item modal
  const [newItemOpen, setNewItemOpen] = useState(false);
  const [niVehicle, setNiVehicle] = useState<VehicleType>('moto');
  const [niName, setNiName] = useState('');
  const [niInterval, setNiInterval] = useState('3000');
  const [niLastKm, setNiLastKm] = useState('');
  const [niError, setNiError] = useState('');

  // Complete maintenance modal
  const [completeTarget, setCompleteTarget] = useState<MaintenanceItem | null>(null);
  const [cmDate, setCmDate] = useState(getTodayISO());
  const [cmOdo, setCmOdo] = useState('');
  const [cmAmount, setCmAmount] = useState('');
  const [cmWorkshop, setCmWorkshop] = useState('');
  const [cmNotes, setCmNotes] = useState('');
  const [cmFromVault, setCmFromVault] = useState(true);
  const [cmError, setCmError] = useState('');

  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);

  const vault = calculateVaultStats(state);
  const alerts = getMaintenanceAlerts(state, 'todos');

  const switchConfigVehicle = (vId: VehicleType) => {
    setConfigVehicle(vId);
    const v = state.vehicles[vId];
    setRateMode(v.reserveConfig.mode);
    setManualRate(String(v.reserveRatePerKm));
    setWizIpva(String(v.reserveConfig.annualIpva));
    setWizIns(String(v.reserveConfig.annualInsurance));
    setWizDep(String(v.reserveConfig.annualDepreciation));
    setWizMaint(String(v.reserveConfig.annualMaintenance));
    setWizKm(String(v.reserveConfig.annualKm));
  };

  // Wizard live calculation
  const ipvaN = Math.max(0, Number(wizIpva) || 0);
  const insN = Math.max(0, Number(wizIns) || 0);
  const depN = Math.max(0, Number(wizDep) || 0);
  const maintN = Math.max(0, Number(wizMaint) || 0);
  const annualKmN = Math.max(1, Number(wizKm) || 1);
  const annualTotal = ipvaN + insN + depN + maintN;
  const wizardRate = annualTotal / annualKmN;

  const handleSaveManualRate = (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Math.max(0, Number(manualRate) || 0);
    onUpdateVehicle(configVehicle, {
      reserveRatePerKm: Number(rate.toFixed(4)),
      reserveConfig: {
        ...currentVehicle.reserveConfig,
        mode: 'manual',
      },
    });
  };

  const handleApplyWizardRate = (e: React.FormEvent) => {
    e.preventDefault();
    const ipvaSeguroSum = ipvaN + insN;
    const total = Math.max(1, annualTotal);
    const split =
      annualTotal > 0
        ? {
            ipvaSeguro: ipvaSeguroSum / total,
            manutencao: maintN / total,
            depreciacao: depN / total,
          }
        : currentVehicle.reserveSplit;

    const roundedRate = Number(wizardRate.toFixed(2));
    setManualRate(String(roundedRate));
    onUpdateVehicle(configVehicle, {
      reserveRatePerKm: roundedRate,
      reserveSplit: split,
      reserveConfig: {
        mode: 'wizard',
        annualIpva: ipvaN,
        annualInsurance: insN,
        annualDepreciation: depN,
        annualMaintenance: maintN,
        annualKm: annualKmN,
      },
    });
  };

  const handleRedeemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRError('');
    const amt = Number(rAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setRError('Informe um valor de resgate válido.');
      return;
    }
    if (!rDesc.trim()) {
      setRError('Informe uma descrição (ex: Pagamento IPVA 2026).');
      return;
    }
    onAddVaultRedemption({
      date: rDate,
      vehicleId: rVehicle,
      category: rCat,
      amount: amt,
      description: rDesc.trim(),
    });
    setRAmount('');
    setRDesc('');
    setRedeemOpen(false);
  };

  const openVehicleEdit = (vId: VehicleType) => {
    const v = state.vehicles[vId];
    setEditingVehicle(vId);
    setVModel(v.model);
    setVYear(v.year);
    setVPlate(v.plate);
    setVOdo(String(v.odometer));
    setVActive(v.active);
  };

  const saveVehicleEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;
    onUpdateVehicle(editingVehicle, {
      model: vModel.trim() || (editingVehicle === 'moto' ? 'Moto' : 'Carro'),
      year: vYear.trim(),
      plate: vPlate.trim().toUpperCase(),
      odometer: Math.max(0, Number(vOdo) || 0),
      active: vActive,
    });
    setEditingVehicle(null);
  };

  const openNewMaintenanceItem = () => {
    const defaultV: VehicleType = state.vehicles.moto.active ? 'moto' : 'carro';
    setNiVehicle(defaultV);
    setNiName('');
    setNiInterval('3000');
    setNiLastKm(String(state.vehicles[defaultV].odometer));
    setNiError('');
    setNewItemOpen(true);
  };

  const submitNewMaintenanceItem = (e: React.FormEvent) => {
    e.preventDefault();
    setNiError('');
    if (!niName.trim()) {
      setNiError('Informe o nome da peça ou serviço.');
      return;
    }
    const interval = Math.max(100, Number(niInterval) || 0);
    const lastKm = Math.max(0, Number(niLastKm) || 0);
    onAddMaintenanceItem({
      vehicleId: niVehicle,
      name: niName.trim(),
      intervalKm: interval,
      lastChangeKm: lastKm,
      nextChangeKm: lastKm + interval,
      lastChangeDate: getTodayISO(),
    });
    setNewItemOpen(false);
  };

  const openCompleteModal = (item: MaintenanceItem) => {
    const odo = state.vehicles[item.vehicleId].odometer;
    setCompleteTarget(item);
    setCmDate(getTodayISO());
    setCmOdo(String(odo));
    setCmAmount('');
    setCmWorkshop('');
    setCmNotes('');
    setCmFromVault(vault.currentBalance > 0);
    setCmError('');
  };

  const submitCompleteMaintenance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    setCmError('');
    const amt = Math.max(0, Number(cmAmount) || 0);
    const odo = Math.max(0, Number(cmOdo) || 0);
    if (odo <= 0) {
      setCmError('Informe o odômetro no momento da troca.');
      return;
    }
    onCompleteMaintenance({
      itemId: completeTarget.id,
      vehicleId: completeTarget.vehicleId,
      itemName: completeTarget.name,
      odometerKm: odo,
      amount: amt,
      date: cmDate,
      workshop: cmWorkshop.trim() || undefined,
      notes: cmNotes.trim() || undefined,
      paidFromVault: cmFromVault,
    });
    setCompleteTarget(null);
  };

  const vaultCategories: {
    key: VaultCategory;
    label: string;
    color: string;
  }[] = [
    { key: 'ipva_seguro', label: 'IPVA / Seguro', color: 'bg-sky-500' },
    { key: 'manutencao', label: 'Manutenção Pesada', color: 'bg-amber-500' },
    { key: 'depreciacao', label: 'Depreciação / Troca', color: 'bg-violet-500' },
  ];

  return (
    <div className="space-y-8">
      {/* Quick Section Filter (mobile convenience) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#121821] border border-slate-800/80">
          {(
            [
              { id: 'ambos', label: 'Visão Completa' },
              { id: 'cofre', label: 'Cofre de Reserva' },
              { id: 'oficina', label: 'Oficina & Veículos' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionView(tab.id)}
              className={`px-3 py-2 min-h-[38px] rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                sectionView === tab.id
                  ? 'bg-violet-500 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* SEÇÃO 1: COFRE DE RESERVA AUTOMÁTICA */}
      {(sectionView === 'ambos' || sectionView === 'cofre') && (
        <section className="space-y-5">
          <div className="flex items-center gap-2.5">
            <Vault className="w-5 h-5 text-violet-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              Cofre de Reserva Automática (Provisão por KM)
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Vault Balance & Breakdown */}
            <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-[#121821] border border-violet-500/25 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="text-xs font-medium text-violet-300">
                      Saldo Acumulado no Cofre
                    </span>
                    <p
                      className={`text-3xl font-bold font-mono-num mt-1 ${
                        vault.currentBalance >= 0 ? 'text-slate-100' : 'text-rose-400'
                      }`}
                    >
                      {formatBRL(vault.currentBalance)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRDate(getTodayISO());
                      setRError('');
                      setRedeemOpen(true);
                    }}
                    className="h-10 px-3.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Utilizar Saldo / Resgatar
                  </button>
                </div>

                <div className="flex items-center gap-4 text-xs text-slate-400">
                  <span>
                    Guardado:{' '}
                    <strong className="font-mono-num text-slate-200">
                      {formatBRL(vault.totalDeposited)}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Utilizado:{' '}
                    <strong className="font-mono-num text-rose-300">
                      {formatBRL(vault.totalRedeemed)}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Category Breakdown */}
              <div className="space-y-3.5 pt-4 border-t border-slate-800/80">
                <p className="text-xs font-medium text-slate-400">
                  Divisão Estimada por Categoria
                </p>
                {vaultCategories.map((cat) => {
                  const stats = vault.byCategory[cat.key];
                  const share =
                    vault.currentBalance > 0
                      ? Math.max(0, Math.min(100, (stats.balance / vault.currentBalance) * 100))
                      : 0;
                  return (
                    <div key={cat.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">{cat.label}</span>
                        <span className="font-mono-num font-semibold text-slate-100">
                          {formatBRL(stats.balance)}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#090C10] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${cat.color}`}
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Configurador de Taxa por KM */}
            <div className="lg:col-span-7 p-5 sm:p-6 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">
                    Configurador de Taxa por KM
                  </h3>
                  <p className="text-xs text-slate-400">
                    Define quanto é separado automaticamente a cada KM rodado
                  </p>
                </div>

                {/* Vehicle switch */}
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#090C10] border border-slate-800">
                  {(['moto', 'carro'] as VehicleType[]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => switchConfigVehicle(v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        configVehicle === v
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {v === 'moto' ? <Bike className="w-3.5 h-3.5" /> : <Car className="w-3.5 h-3.5" />}
                      <span>{v === 'moto' ? 'Moto' : 'Carro'}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Mode toggle */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090C10] border border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setRateMode('manual')}
                  className={`flex items-center justify-center gap-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    rateMode === 'manual'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Valor Manual (R$/km)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRateMode('wizard')}
                  className={`flex items-center justify-center gap-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    rateMode === 'wizard'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Assistente de Cálculo</span>
                </button>
              </div>

              {rateMode === 'manual' ? (
                <form onSubmit={handleSaveManualRate} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">
                      Taxa atual reservada para {currentVehicle.label} (R$/km)
                    </label>
                    <div className="flex gap-2.5">
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        value={manualRate}
                        onChange={(e) => setManualRate(e.target.value)}
                        className="flex-1 h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-base font-mono-num text-slate-100 focus:border-violet-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="h-11 px-5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Salvar Taxa
                      </button>
                    </div>
                    <p className="text-xs text-slate-500 mt-2">
                      Exemplo: rodando 150 km no dia com taxa de{' '}
                      <span className="font-mono-num text-slate-300">
                        {formatBRL(Number(manualRate) || 0)}/km
                      </span>
                      , serão guardados{' '}
                      <strong className="font-mono-num text-violet-400">
                        {formatBRL(150 * (Number(manualRate) || 0))}
                      </strong>{' '}
                      no Cofre.
                    </p>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleApplyWizardRate} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        IPVA + Licenciamento Anual (R$)
                      </label>
                      <input
                        type="number"
                        step="1"
                        value={wizIpva}
                        onChange={(e) => setWizIpva(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-violet-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Seguro / Rastreador Anual (R$)
                      </label>
                      <input
                        type="number"
                        step="1"
                        value={wizIns}
                        onChange={(e) => setWizIns(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-violet-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Manutenção Pesada Anual (R$)
                      </label>
                      <input
                        type="number"
                        step="1"
                        value={wizMaint}
                        onChange={(e) => setWizMaint(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-violet-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        Depreciação / Troca de Veículo (R$/ano)
                      </label>
                      <input
                        type="number"
                        step="1"
                        value={wizDep}
                        onChange={(e) => setWizDep(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-violet-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Média de KMs Rodados por Ano
                    </label>
                    <input
                      type="number"
                      step="100"
                      value={wizKm}
                      onChange={(e) => setWizKm(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#090C10] border border-slate-800/80">
                    <div>
                      <span className="block text-xs text-slate-400">
                        Custo Anual ({formatBRL(annualTotal)}) ÷ {formatKM(annualKmN)}
                      </span>
                      <strong className="text-lg font-bold font-mono-num text-violet-400">
                        {formatBRL(wizardRate)} / km
                      </strong>
                    </div>
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Aplicar Taxa à {currentVehicle.label}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SEÇÃO 2: SAÚDE DO VEÍCULO E MANUTENÇÃO PREVENTIVA */}
      {(sectionView === 'ambos' || sectionView === 'oficina') && (
        <section className="space-y-6">
          <div className="flex items-center gap-2.5">
            <Wrench className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              Saúde do Veículo e Manutenção Preventiva
            </h2>
          </div>

          {/* Cadastro de Veículos */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['moto', 'carro'] as VehicleType[]).map((vId) => {
              const v = state.vehicles[vId];
              return (
                <div
                  key={vId}
                  className={`p-5 rounded-2xl bg-[#121821] border ${
                    v.active ? 'border-slate-800/90' : 'border-slate-800/40 opacity-75'
                  } flex flex-col justify-between gap-4`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#090C10] border border-slate-800 flex items-center justify-center text-sky-400">
                        {vId === 'moto' ? <Bike className="w-5 h-5" /> : <Car className="w-5 h-5" />}
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-slate-100">
                          {v.model || v.label}
                        </h3>
                        <p className="text-xs text-slate-400">
                          {v.label} · {v.year || 'Ano n/d'}
                          {v.plate ? ` · ${v.plate}` : ''} · {v.active ? 'Ativo' : 'Inativo'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openVehicleEdit(vId)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#090C10] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
                    >
                      Editar
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-800/80 text-xs">
                    <div>
                      <span className="text-slate-500">Odômetro Atual: </span>
                      <strong className="font-mono-num text-sky-400 text-sm">
                        {formatKM(v.odometer)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Cofre: </span>
                      <strong className="font-mono-num text-violet-400 text-sm">
                        {formatBRL(v.reserveRatePerKm)}/km
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Painel de Controle Preventivo */}
          <div className="p-5 sm:p-6 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-100">
                  Painel de Controle Preventivo
                </h3>
                <p className="text-xs text-slate-400">
                  Acompanhe desgaste de óleo, pneus, freios e relação por quilometragem
                </p>
              </div>
              <button
                type="button"
                onClick={openNewMaintenanceItem}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#090C10] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Item Preventivo</span>
              </button>
            </div>

            {alerts.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-sm text-slate-400">
                  Nenhum item de manutenção preventiva cadastrado para veículos ativos.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {alerts.map((alert) => {
                  const { item, vehicleLabel, remainingKm, progressPct, status } = alert;
                  const statusLabel =
                    status === 'vencido'
                      ? 'Vencido'
                      : status === 'atencao'
                      ? 'Atenção'
                      : 'Ok';
                  const statusTextClass =
                    status === 'vencido'
                      ? 'text-rose-400'
                      : status === 'atencao'
                      ? 'text-amber-400'
                      : 'text-emerald-400';
                  const barClass =
                    status === 'vencido'
                      ? 'bg-rose-500'
                      : status === 'atencao'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';

                  return (
                    <div
                      key={item.id}
                      className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="text-sm font-semibold text-slate-100">
                            {item.name}
                          </span>
                          <span className="text-xs text-slate-500" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs text-slate-400">{vehicleLabel}</span>
                          <span className="text-xs text-slate-500" aria-hidden="true">
                            ·
                          </span>
                          <span className={`inline-flex items-center gap-1 text-xs font-semibold ${statusTextClass}`}>
                            {status === 'ok' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <AlertCircle className="w-3.5 h-3.5" />
                            )}
                            <span>{statusLabel}</span>
                          </span>
                        </div>

                        <div className="w-full h-2.5 rounded-full bg-[#090C10] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${barClass}`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                          <span>
                            Última: <strong className="font-mono-num text-slate-300">{formatKM(item.lastChangeKm)}</strong>
                          </span>
                          <span>
                            Próxima: <strong className="font-mono-num text-slate-300">{formatKM(item.nextChangeKm)}</strong>
                          </span>
                          <span>
                            {remainingKm <= 0 ? (
                              <strong className="font-mono-num text-rose-400">
                                Ultrapassou {formatKM(Math.abs(remainingKm))}
                              </strong>
                            ) : (
                              <strong className={`font-mono-num ${statusTextClass}`}>
                                Restam {formatKM(remainingKm)}
                              </strong>
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openCompleteModal(item)}
                          className="h-10 px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Registrar Troca Realizada
                        </button>

                        {confirmDeleteItemId === item.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteMaintenanceItem(item.id);
                              setConfirmDeleteItemId(null);
                            }}
                            className="h-10 px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteItemId(item.id)}
                            aria-label="Excluir item preventivo"
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-400 hover:bg-[#090C10] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Histórico de Manutenções */}
          <div className="p-5 sm:p-6 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-4">
            <h3 className="text-base font-semibold text-slate-100">
              Histórico de Manutenções
            </h3>

            {state.maintenanceLogs.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">
                Nenhuma manutenção ou troca de peça registrada até o momento.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {state.maintenanceLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">
                        {log.itemName}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {formatDateBR(log.date)} · {state.vehicles[log.vehicleId].label} ·{' '}
                        <span className="font-mono-num">{formatKM(log.odometerKm)}</span> ·{' '}
                        {log.paidFromVault ? 'Descontado do Cofre' : 'Gasto Avulso'}
                        {log.workshop ? ` · ${log.workshop}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-semibold font-mono-num text-rose-400">
                        {formatBRL(log.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteMaintenanceLog(log.id)}
                        aria-label="Excluir registro de manutenção"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-400 hover:bg-[#090C10] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Modal: Resgatar Saldo do Cofre */}
      {redeemOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4">
          <div className="w-full md:max-w-md bg-[#121821] border-t md:border border-slate-800 rounded-t-3xl md:rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">
                Utilizar Saldo do Cofre
              </h3>
              <button
                type="button"
                onClick={() => setRedeemOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRedeemSubmit} className="p-5 space-y-4">
              {rError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {rError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Data</label>
                  <input
                    type="date"
                    value={rDate}
                    onChange={(e) => setRDate(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Veículo</label>
                  <select
                    value={rVehicle}
                    onChange={(e) => setRVehicle(e.target.value as VehicleType | 'geral')}
                    className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                  >
                    <option value="moto">Moto</option>
                    <option value="carro">Carro</option>
                    <option value="geral">Geral</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Categoria do Cofre
                </label>
                <select
                  value={rCat}
                  onChange={(e) => setRCat(e.target.value as VaultCategory)}
                  className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                >
                  <option value="ipva_seguro">IPVA / Seguro</option>
                  <option value="manutencao">Manutenção Pesada</option>
                  <option value="depreciacao">Depreciação / Troca</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Valor (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="350.00"
                  value={rAmount}
                  onChange={(e) => setRAmount(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Descrição</label>
                <input
                  type="text"
                  placeholder="Ex: Parcela IPVA / Seguro Anual"
                  value={rDesc}
                  onChange={(e) => setRDesc(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                Confirmar Resgate
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar Veículo */}
      {editingVehicle && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4">
          <div className="w-full md:max-w-md bg-[#121821] border-t md:border border-slate-800 rounded-t-3xl md:rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">
                Configurar {editingVehicle === 'moto' ? 'Moto' : 'Carro'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingVehicle(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveVehicleEdit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Modelo</label>
                <input
                  type="text"
                  value={vModel}
                  onChange={(e) => setVModel(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Ano</label>
                  <input
                    type="text"
                    value={vYear}
                    onChange={(e) => setVYear(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Placa</label>
                  <input
                    type="text"
                    value={vPlate}
                    onChange={(e) => setVPlate(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm uppercase text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Odômetro Atual (KM)
                </label>
                <input
                  type="number"
                  value={vOdo}
                  onChange={(e) => setVOdo(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-3 p-3 rounded-xl bg-[#090C10] border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={vActive}
                  onChange={(e) => setVActive(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                <span className="text-sm text-slate-200">
                  Veículo ativo para alertas e rodagem
                </span>
              </label>
              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#05141E] font-semibold text-sm transition-colors cursor-pointer"
              >
                Salvar Veículo
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Novo Item Preventivo */}
      {newItemOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4">
          <div className="w-full md:max-w-md bg-[#121821] border-t md:border border-slate-800 rounded-t-3xl md:rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">
                Novo Item de Manutenção Preventiva
              </h3>
              <button
                type="button"
                onClick={() => setNewItemOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitNewMaintenanceItem} className="p-5 space-y-4">
              {niError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {niError}
                </div>
              )}
              <div>
                <label className="block text-xs text-slate-400 mb-1">Veículo</label>
                <select
                  value={niVehicle}
                  onChange={(e) => {
                    const v = e.target.value as VehicleType;
                    setNiVehicle(v);
                    setNiLastKm(String(state.vehicles[v].odometer));
                  }}
                  className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
                >
                  <option value="moto">Moto</option>
                  <option value="carro">Carro</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Peça ou Serviço
                </label>
                <input
                  type="text"
                  placeholder="Ex: Pneu Traseiro, Filtro de Ar, Vela"
                  value={niName}
                  onChange={(e) => setNiName(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Intervalo (KM)
                  </label>
                  <input
                    type="number"
                    step="100"
                    value={niInterval}
                    onChange={(e) => setNiInterval(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    KM da Última Troca
                  </label>
                  <input
                    type="number"
                    value={niLastKm}
                    onChange={(e) => setNiLastKm(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#090C10] font-semibold text-sm transition-colors cursor-pointer"
              >
                Adicionar Item Preventivo
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar Troca Realizada */}
      {completeTarget && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4">
          <div className="w-full md:max-w-md bg-[#121821] border-t md:border border-slate-800 rounded-t-3xl md:rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-100 truncate">
                  Registrar Troca Realizada
                </h3>
                <p className="text-xs text-slate-400 truncate">
                  {completeTarget.name} · Próxima troca será +{formatNumberBR(completeTarget.intervalKm, 0)} km
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompleteTarget(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitCompleteMaintenance} className="p-5 space-y-4">
              {cmError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {cmError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Data</label>
                  <input
                    type="date"
                    value={cmDate}
                    onChange={(e) => setCmDate(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    KM Atual na Troca
                  </label>
                  <input
                    type="number"
                    value={cmOdo}
                    onChange={(e) => setCmOdo(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Valor Gasto (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="85.00"
                  value={cmAmount}
                  onChange={(e) => setCmAmount(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Oficina / Observação (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Oficina do João"
                  value={cmWorkshop}
                  onChange={(e) => setCmWorkshop(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCmFromVault(true)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    cmFromVault
                      ? 'bg-violet-500/15 border-violet-500/40 text-violet-200'
                      : 'bg-[#090C10] border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Shield className="w-3.5 h-3.5" />
                    <span>Descontar do Cofre</span>
                  </div>
                  <span className="block text-[11px] opacity-80 mt-0.5">
                    Saldo: {formatBRL(vault.currentBalance)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCmFromVault(false)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    !cmFromVault
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                      : 'bg-[#090C10] border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-xs font-semibold">Gasto Avulso</div>
                  <span className="block text-[11px] opacity-80 mt-0.5">
                    Abate do lucro do período
                  </span>
                </button>
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-sm transition-colors cursor-pointer"
              >
                Confirmar Troca & Reprogramar KM
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
