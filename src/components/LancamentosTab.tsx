import { useEffect, useState } from 'react';
import { Bike, Car, CheckCircle2, Fuel, Gauge, Receipt } from 'lucide-react';
import {
  AppPlatform,
  AppState,
  ExpenseCategory,
  FuelType,
  VehicleType,
} from '../types';
import { formatBRL, getTodayISO } from '../utils/formatters';

interface ShiftPrefill {
  kmDriven: number;
  tripsCount: number;
  grossAmount: number;
}

interface LancamentosTabProps {
  state: AppState;
  prefillShift?: ShiftPrefill | null;
  onClearPrefill?: () => void;
  onAddShift: (data: {
    date: string;
    vehicleId: VehicleType;
    platforms: AppPlatform[];
    tripsCount: number;
    grossAmount: number;
    tipsAmount: number;
    kmStart: number;
    kmEnd: number;
    hoursWorked: number;
    notes?: string;
  }) => void;
  onAddFuel: (data: {
    date: string;
    vehicleId: VehicleType;
    fuelType: FuelType;
    totalPaid: number;
    pricePerLiter: number;
    odometerKm: number;
    fullTank: boolean;
  }) => void;
  onAddExpense: (data: {
    date: string;
    vehicleId: VehicleType | 'geral';
    category: ExpenseCategory;
    amount: number;
    notes?: string;
  }) => void;
}

const PLATFORMS: AppPlatform[] = ['Uber', '99', 'iFood', 'Particular', 'Outros'];
const FUEL_TYPES: FuelType[] = ['Gasolina', 'Etanol', 'GNV'];
const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Alimentação',
  'Lavagem',
  'Pedágio/Estacionamento',
  'Plano de Celular',
  'Outros',
];

export function LancamentosTab({
  state,
  prefillShift,
  onClearPrefill,
  onAddShift,
  onAddFuel,
  onAddExpense,
}: LancamentosTabProps) {
  const [subTab, setSubTab] = useState<'turno' | 'abastecimento' | 'gasto'>('turno');
  const [formError, setFormError] = useState('');

  const defaultV: VehicleType = state.vehicles.moto.active ? 'moto' : 'carro';

  // Turno
  const [tDate, setTDate] = useState(getTodayISO());
  const [tVehicle, setTVehicle] = useState<VehicleType>(defaultV);
  const [tPlatforms, setTPlatforms] = useState<AppPlatform[]>(['Uber']);
  const [tTrips, setTTrips] = useState('16');
  const [tGross, setTGross] = useState('');
  const [tTips, setTTips] = useState('0');
  const [tKmStart, setTKmStart] = useState('');
  const [tKmEnd, setTKmEnd] = useState('');
  const [tHours, setTHours] = useState('7');
  const [tNotes, setTNotes] = useState('');

  // Abastecimento
  const [fDate, setFDate] = useState(getTodayISO());
  const [fVehicle, setFVehicle] = useState<VehicleType>(defaultV);
  const [fType, setFType] = useState<FuelType>('Gasolina');
  const [fPaid, setFPaid] = useState('');
  const [fPrice, setFPrice] = useState('5.99');
  const [fOdo, setFOdo] = useState('');
  const [fFull, setFFull] = useState(true);

  // Outros Gastos
  const [eDate, setEDate] = useState(getTodayISO());
  const [eVehicle, setEVehicle] = useState<VehicleType | 'geral'>(defaultV);
  const [eCat, setECat] = useState<ExpenseCategory>('Alimentação');
  const [eAmount, setEAmount] = useState('');
  const [eNotes, setENotes] = useState('');

  useEffect(() => {
    if (prefillShift) {
      setSubTab('turno');
      const odo = state.vehicles[tVehicle].odometer;
      setTKmStart(String(odo));
      setTKmEnd(String(odo + prefillShift.kmDriven));
      if (prefillShift.tripsCount > 0) setTTrips(String(prefillShift.tripsCount));
      if (prefillShift.grossAmount > 0) setTGross(String(prefillShift.grossAmount));
      setTNotes('Rota concluída importada');
      onClearPrefill?.();
    }
  }, [prefillShift, state.vehicles, tVehicle, onClearPrefill]);

  useEffect(() => {
    const odo = state.vehicles[tVehicle].odometer;
    if (odo > 0 && !tKmStart) {
      setTKmStart(String(odo));
    }
  }, [state.vehicles, tVehicle, tKmStart]);

  useEffect(() => {
    const odo = state.vehicles[fVehicle].odometer;
    if (odo > 0 && !fOdo) {
      setFOdo(String(odo));
    }
  }, [state.vehicles, fVehicle, fOdo]);

  const handleSelectTVehicle = (v: VehicleType) => {
    setTVehicle(v);
    const odo = state.vehicles[v].odometer;
    setTKmStart(odo > 0 ? String(odo) : '');
  };

  const handleSelectFVehicle = (v: VehicleType) => {
    setFVehicle(v);
    const odo = state.vehicles[v].odometer;
    setFOdo(odo > 0 ? String(odo) : '');
  };

  const togglePlatform = (p: AppPlatform) => {
    setTPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  };

  const kmStartNum = Number(tKmStart) || 0;
  const kmEndNum = Number(tKmEnd) || 0;
  const kmDriven = Math.max(0, kmEndNum - kmStartNum);
  const vehicleRate = state.vehicles[tVehicle].reserveRatePerKm;
  const reservePreview = kmDriven * vehicleRate;
  const totalShiftPreview = (Number(tGross) || 0) + (Number(tTips) || 0);

  const fPaidNum = Number(fPaid) || 0;
  const fPriceNum = Number(fPrice) || 0;
  const litersPreview = fPriceNum > 0 ? fPaidNum / fPriceNum : 0;

  const submitShift = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const gross = Number(tGross);
    if (!Number.isFinite(gross) || gross <= 0) {
      setFormError('Informe o valor ganho nas corridas/entregas.');
      return;
    }
    if (kmEndNum < kmStartNum) {
      setFormError('O KM final precisa ser maior ou igual ao KM inicial.');
      return;
    }
    onAddShift({
      date: tDate,
      vehicleId: tVehicle,
      platforms: tPlatforms,
      tripsCount: Math.max(0, Number(tTrips) || 0),
      grossAmount: gross,
      tipsAmount: Math.max(0, Number(tTips) || 0),
      kmStart: kmStartNum,
      kmEnd: kmEndNum,
      hoursWorked: Math.max(0, Number(tHours) || 0),
      notes: tNotes.trim() || undefined,
    });
    setTGross('');
    setTTips('0');
    setTKmStart(String(kmEndNum));
    setTKmEnd('');
    setTNotes('');
  };

  const submitFuel = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (fPaidNum <= 0 || fPriceNum <= 0) {
      setFormError('Informe o valor pago e o preço por litro.');
      return;
    }
    const odoKm = Math.max(0, Number(fOdo) || 0);
    onAddFuel({
      date: fDate,
      vehicleId: fVehicle,
      fuelType: fType,
      totalPaid: fPaidNum,
      pricePerLiter: fPriceNum,
      odometerKm: odoKm,
      fullTank: fFull,
    });
    setFPaid('');
  };

  const submitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const amount = Number(eAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Informe um valor válido para o gasto.');
      return;
    }
    onAddExpense({
      date: eDate,
      vehicleId: eVehicle,
      category: eCat,
      amount,
      notes: eNotes.trim() || undefined,
    });
    setEAmount('');
    setENotes('');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-[#121821] border border-slate-800/80">
        <button
          type="button"
          onClick={() => {
            setSubTab('turno');
            setFormError('');
          }}
          className={`flex items-center justify-center gap-2 min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
            subTab === 'turno'
              ? 'bg-emerald-500 text-[#05140E] font-semibold'
              : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Gauge className="w-4 h-4 shrink-0" />
          <span className="truncate">Turno / Corridas</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab('abastecimento');
            setFormError('');
          }}
          className={`flex items-center justify-center gap-2 min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
            subTab === 'abastecimento'
              ? 'bg-rose-500 text-white font-semibold'
              : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Fuel className="w-4 h-4 shrink-0" />
          <span className="truncate">Abastecimento</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab('gasto');
            setFormError('');
          }}
          className={`flex items-center justify-center gap-2 min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
            subTab === 'gasto'
              ? 'bg-amber-500 text-[#090C10] font-semibold'
              : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Receipt className="w-4 h-4 shrink-0" />
          <span className="truncate">Outros Gastos</span>
        </button>
      </div>

      {formError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-300">
          {formError}
        </div>
      )}

      {/* A) Registrar Turno / Corridas */}
      {subTab === 'turno' && (
        <form
          onSubmit={submitShift}
          className="p-5 sm:p-6 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-5"
        >
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Registrar Turno / Corridas
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              O odômetro e o saldo do Cofre de Reserva são atualizados automaticamente ao salvar.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Data do Turno
              </label>
              <input
                type="date"
                value={tDate}
                onChange={(e) => setTDate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Veículo Utilizado
              </label>
              <div className="grid grid-cols-2 gap-2 h-11">
                {(['moto', 'carro'] as VehicleType[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => handleSelectTVehicle(v)}
                    className={`flex items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                      tVehicle === v
                        ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                        : 'bg-[#090C10] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {v === 'moto' ? <Bike className="w-4 h-4" /> : <Car className="w-4 h-4" />}
                    <span>{v === 'moto' ? 'Moto' : 'Carro'}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Aplicativos Utilizados
            </label>
            <div className="flex flex-wrap gap-2">
              {PLATFORMS.map((p) => {
                const active = tPlatforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`min-h-[40px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#090C10] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Valor Ganho (R$)
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="250.00"
                value={tGross}
                onChange={(e) => setTGross(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Gorjetas / Extras (R$)
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="15.00"
                value={tTips}
                onChange={(e) => setTTips(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Qtd. Corridas / Entregas
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={tTrips}
                onChange={(e) => setTTrips(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                KM Inicial
              </label>
              <input
                type="number"
                inputMode="numeric"
                placeholder="41800"
                value={tKmStart}
                onChange={(e) => setTKmStart(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                KM Final
              </label>
              <input
                type="number"
                inputMode="numeric"
                placeholder="41935"
                value={tKmEnd}
                onChange={(e) => setTKmEnd(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Horas Trabalhadas
              </label>
              <input
                type="number"
                step="0.5"
                inputMode="decimal"
                placeholder="6.5"
                value={tHours}
                onChange={(e) => setTHours(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Observação (opcional)
            </label>
            <input
              type="text"
              placeholder="Ex: Turno noite, chuva, dinâmica alta"
              value={tNotes}
              onChange={(e) => setTNotes(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Automatic Preview Bar */}
          <div className="p-4 rounded-xl bg-[#090C10] border border-slate-800/80 grid grid-cols-3 gap-3 text-xs">
            <div>
              <span className="block text-slate-500">Total Bruto</span>
              <strong className="font-mono-num text-emerald-400 text-sm">
                {formatBRL(totalShiftPreview)}
              </strong>
            </div>
            <div>
              <span className="block text-slate-500">KM no Turno</span>
              <strong className="font-mono-num text-sky-400 text-sm">
                {kmDriven} km
              </strong>
            </div>
            <div>
              <span className="block text-slate-500">
                Vai p/ o Cofre ({formatBRL(vehicleRate)}/km)
              </span>
              <strong className="font-mono-num text-violet-400 text-sm">
                {formatBRL(reservePreview)}
              </strong>
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Registrar Turno</span>
          </button>
        </form>
      )}

      {/* B) Registrar Abastecimento */}
      {subTab === 'abastecimento' && (
        <form
          onSubmit={submitFuel}
          className="p-5 sm:p-6 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-5"
        >
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Registrar Abastecimento
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Marque "Tanque Cheio" sempre que completar para calcular o consumo exato em KM/L.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Data
              </label>
              <input
                type="date"
                value={fDate}
                onChange={(e) => setFDate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Veículo
              </label>
              <div className="grid grid-cols-2 gap-2 h-11">
                {(['moto', 'carro'] as VehicleType[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => handleSelectFVehicle(v)}
                    className={`flex items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                      fVehicle === v
                        ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                        : 'bg-[#090C10] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {v === 'moto' ? <Bike className="w-4 h-4" /> : <Car className="w-4 h-4" />}
                    <span>{v === 'moto' ? 'Moto' : 'Carro'}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Tipo de Combustível
            </label>
            <div className="grid grid-cols-3 gap-2">
              {FUEL_TYPES.map((ft) => (
                <button
                  key={ft}
                  type="button"
                  onClick={() => setFType(ft)}
                  className={`h-11 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                    fType === ft
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      : 'bg-[#090C10] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ft}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Valor Pago (R$)
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="55.00"
                value={fPaid}
                onChange={(e) => setFPaid(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Preço por Litro (R$/L)
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="5.99"
                value={fPrice}
                onChange={(e) => setFPrice(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                KM Atual (Odômetro)
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={fOdo}
                onChange={(e) => setFOdo(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#090C10] border border-slate-800/80">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={fFull}
                onChange={(e) => setFFull(e.target.checked)}
                className="w-4 h-4 accent-emerald-500 rounded"
              />
              <div>
                <span className="block text-sm font-medium text-slate-200">
                  Tanque Cheio
                </span>
                <span className="block text-xs text-slate-500">
                  Usado para calcular a autonomia exata entre abastecimentos
                </span>
              </div>
            </label>

            <div className="text-left sm:text-right">
              <span className="block text-xs text-slate-500">Litros calculados</span>
              <strong className="font-mono-num text-base text-slate-100">
                {litersPreview.toFixed(2).replace('.', ',')} L
              </strong>
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Fuel className="w-4 h-4" />
            <span>Salvar Abastecimento</span>
          </button>
        </form>
      )}

      {/* C) Outros Gastos */}
      {subTab === 'gasto' && (
        <form
          onSubmit={submitExpense}
          className="p-5 sm:p-6 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-5"
        >
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Outros Gastos Operacionais
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Alimentação na rua, lavagem, pedágio, estacionamento ou plano de celular.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Data
              </label>
              <input
                type="date"
                value={eDate}
                onChange={(e) => setEDate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Veículo / Vínculo
              </label>
              <div className="grid grid-cols-3 gap-1.5 h-11">
                {(
                  [
                    { id: 'moto', label: 'Moto' },
                    { id: 'carro', label: 'Carro' },
                    { id: 'geral', label: 'Geral' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEVehicle(opt.id)}
                    className={`rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      eVehicle === opt.id
                        ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                        : 'bg-[#090C10] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Categoria
            </label>
            <div className="flex flex-wrap gap-2">
              {EXPENSE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setECat(cat)}
                  className={`min-h-[40px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    eCat === cat
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      : 'bg-[#090C10] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Valor (R$)
              </label>
              <input
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="25.00"
                value={eAmount}
                onChange={(e) => setEAmount(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Observação (opcional)
              </label>
              <input
                type="text"
                placeholder="Ex: Almoço, lavagem completa"
                value={eNotes}
                onChange={(e) => setENotes(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#090C10] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Receipt className="w-4 h-4" />
            <span>Salvar Gasto</span>
          </button>
        </form>
      )}
    </div>
  );
}
