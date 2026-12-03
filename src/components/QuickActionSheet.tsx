import { useEffect, useState } from 'react';
import { Car, Fuel, Gauge, Plus, X, Bike } from 'lucide-react';
import { AppPlatform, AppState, FuelType, VehicleType } from '../types';
import { formatBRL, getTodayISO } from '../utils/formatters';

interface QuickActionSheetProps {
  state: AppState;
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
}

const PLATFORMS: AppPlatform[] = ['Uber', '99', 'iFood', 'Particular', 'Outros'];
const FUEL_TYPES: FuelType[] = ['Gasolina', 'Etanol', 'GNV'];

export function QuickActionSheet({
  state,
  onAddShift,
  onAddFuel,
}: QuickActionSheetProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'shift' | 'fuel'>('shift');

  const defaultVehicle: VehicleType = state.vehicles.moto.active ? 'moto' : 'carro';

  // Shift fields
  const [sVehicle, setSVehicle] = useState<VehicleType>(defaultVehicle);
  const [sDate, setSDate] = useState(getTodayISO());
  const [sPlatforms, setSPlatforms] = useState<AppPlatform[]>(['Uber']);
  const [sTrips, setSTrips] = useState('15');
  const [sGross, setSGross] = useState('');
  const [sTips, setSTips] = useState('0');
  const [sKmStart, setSKmStart] = useState('');
  const [sKmEnd, setSKmEnd] = useState('');
  const [sHours, setSHours] = useState('6');

  // Fuel fields
  const [fVehicle, setFVehicle] = useState<VehicleType>(defaultVehicle);
  const [fDate, setFDate] = useState(getTodayISO());
  const [fType, setFType] = useState<FuelType>('Gasolina');
  const [fPaid, setFPaid] = useState('');
  const [fPrice, setFPrice] = useState('5.99');
  const [fOdo, setFOdo] = useState('');
  const [fFull, setFFull] = useState(true);

  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      const activeV: VehicleType = state.vehicles.moto.active ? 'moto' : 'carro';
      setSVehicle(activeV);
      setFVehicle(activeV);
      setSDate(getTodayISO());
      setFDate(getTodayISO());
      const odo = state.vehicles[activeV].odometer;
      setSKmStart(odo > 0 ? String(odo) : '');
      setSKmEnd('');
      setFOdo(odo > 0 ? String(odo) : '');
      setError('');
    }
  }, [open, state.vehicles]);

  const handleVehicleSwitchShift = (v: VehicleType) => {
    setSVehicle(v);
    const odo = state.vehicles[v].odometer;
    setSKmStart(odo > 0 ? String(odo) : '');
  };

  const handleVehicleSwitchFuel = (v: VehicleType) => {
    setFVehicle(v);
    const odo = state.vehicles[v].odometer;
    setFOdo(odo > 0 ? String(odo) : '');
  };

  const togglePlatform = (p: AppPlatform) => {
    setSPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  };

  const kmStartNum = Number(sKmStart) || 0;
  const kmEndNum = Number(sKmEnd) || 0;
  const kmDrivenPreview = Math.max(0, kmEndNum - kmStartNum);
  const reservePreview = kmDrivenPreview * state.vehicles[sVehicle].reserveRatePerKm;

  const paidNum = Number(fPaid) || 0;
  const priceNum = Number(fPrice) || 0;
  const litersPreview = priceNum > 0 ? paidNum / priceNum : 0;

  const handleSubmitShift = (e: React.FormEvent) => {
    e.preventDefault();
    const gross = Number(sGross);
    if (!Number.isFinite(gross) || gross <= 0) {
      setError('Informe o valor ganho no turno.');
      return;
    }
    if (kmEndNum < kmStartNum) {
      setError('O KM final deve ser maior ou igual ao KM inicial.');
      return;
    }
    onAddShift({
      date: sDate,
      vehicleId: sVehicle,
      platforms: sPlatforms,
      tripsCount: Math.max(0, Number(sTrips) || 0),
      grossAmount: gross,
      tipsAmount: Math.max(0, Number(sTips) || 0),
      kmStart: kmStartNum,
      kmEnd: kmEndNum,
      hoursWorked: Math.max(0, Number(sHours) || 0),
    });
    setSGross('');
    setSTips('0');
    setSKmEnd('');
    setOpen(false);
  };

  const handleSubmitFuel = (e: React.FormEvent) => {
    e.preventDefault();
    if (paidNum <= 0 || priceNum <= 0) {
      setError('Informe o valor pago e o preço por litro.');
      return;
    }
    onAddFuel({
      date: fDate,
      vehicleId: fVehicle,
      fuelType: fType,
      totalPaid: paidNum,
      pricePerLiter: priceNum,
      odometerKm: Math.max(0, Number(fOdo) || 0),
      fullTank: fFull,
    });
    setFPaid('');
    setOpen(false);
  };

  return (
    <>
      {/* Floating Action Button */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Registro rápido de turno ou abastecimento"
        className="fixed right-4 bottom-[74px] md:bottom-6 md:right-6 z-40 h-13 px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.97] text-[#05140E] font-semibold text-sm shadow-lg shadow-emerald-950/60 flex items-center gap-2 transition-all cursor-pointer"
      >
        <Plus className="w-5 h-5" strokeWidth={2.5} />
        <span className="hidden sm:inline">Registro Rápido</span>
      </button>

      {/* Bottom Sheet / Modal */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm p-0 md:p-4">
          <div className="w-full md:max-w-lg bg-[#121821] border-t md:border border-slate-800 rounded-t-3xl md:rounded-2xl max-h-[90dvh] flex flex-col overflow-hidden">
            {/* Grab bar mobile */}
            <div className="md:hidden w-10 h-1.5 bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

            <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-4 shrink-0">
              <h2 className="text-base font-semibold text-slate-100">
                Lançamento Rápido
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="px-5 pt-4 shrink-0">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#090C10] border border-slate-800/80">
                <button
                  type="button"
                  onClick={() => {
                    setMode('shift');
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-2 min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    mode === 'shift'
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Gauge className="w-4 h-4" />
                  <span>Fim de Turno</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('fuel');
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-2 min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    mode === 'fuel'
                      ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Fuel className="w-4 h-4" />
                  <span>Abastecimento</span>
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
                  {error}
                </div>
              )}

              {mode === 'shift' ? (
                <form onSubmit={handleSubmitShift} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Data</label>
                      <input
                        type="date"
                        value={sDate}
                        onChange={(e) => setSDate(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Veículo</label>
                      <div className="grid grid-cols-2 gap-1.5 h-11">
                        {(['moto', 'carro'] as VehicleType[]).map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => handleVehicleSwitchShift(v)}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                              sVehicle === v
                                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                                : 'bg-[#090C10] border-slate-800 text-slate-400'
                            }`}
                          >
                            {v === 'moto' ? <Bike className="w-3.5 h-3.5" /> : <Car className="w-3.5 h-3.5" />}
                            <span>{v === 'moto' ? 'Moto' : 'Carro'}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Aplicativos</label>
                    <div className="flex flex-wrap gap-1.5">
                      {PLATFORMS.map((p) => {
                        const active = sPlatforms.includes(p);
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => togglePlatform(p)}
                            className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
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

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">
                        Valor Ganho (R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="220.00"
                        value={sGross}
                        onChange={(e) => setSGross(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">
                        Gorjetas / Extras (R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={sTips}
                        onChange={(e) => setSTips(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">KM Inicial</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder="41800"
                        value={sKmStart}
                        onChange={(e) => setSKmStart(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">KM Final</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        placeholder="41920"
                        value={sKmEnd}
                        onChange={(e) => setSKmEnd(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Corridas / Entregas</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={sTrips}
                        onChange={(e) => setSTrips(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Horas Trabalhadas</label>
                      <input
                        type="number"
                        step="0.5"
                        inputMode="decimal"
                        value={sHours}
                        onChange={(e) => setSHours(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Live calculation strip */}
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#090C10] border border-slate-800/80 text-xs">
                    <span className="text-slate-400">
                      Distância: <strong className="text-sky-400 font-mono-num">{kmDrivenPreview} km</strong>
                    </span>
                    <span className="text-slate-400">
                      Cofre: <strong className="text-violet-400 font-mono-num">{formatBRL(reservePreview)}</strong>
                    </span>
                  </div>

                  <button
                    type="submit"
                    className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-sm transition-colors cursor-pointer"
                  >
                    Salvar Turno
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSubmitFuel} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Data</label>
                      <input
                        type="date"
                        value={fDate}
                        onChange={(e) => setFDate(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Veículo</label>
                      <div className="grid grid-cols-2 gap-1.5 h-11">
                        {(['moto', 'carro'] as VehicleType[]).map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => handleVehicleSwitchFuel(v)}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                              fVehicle === v
                                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                                : 'bg-[#090C10] border-slate-800 text-slate-400'
                            }`}
                          >
                            {v === 'moto' ? <Bike className="w-3.5 h-3.5" /> : <Car className="w-3.5 h-3.5" />}
                            <span>{v === 'moto' ? 'Moto' : 'Carro'}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Combustível</label>
                    <div className="grid grid-cols-3 gap-2">
                      {FUEL_TYPES.map((ft) => (
                        <button
                          key={ft}
                          type="button"
                          onClick={() => setFType(ft)}
                          className={`h-10 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                            fType === ft
                              ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                              : 'bg-[#090C10] border-slate-800 text-slate-400'
                          }`}
                        >
                          {ft}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Valor Pago (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="50.00"
                        value={fPaid}
                        onChange={(e) => setFPaid(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Preço / Litro (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="5.99"
                        value={fPrice}
                        onChange={(e) => setFPrice(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 items-end">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Odômetro Atual (KM)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={fOdo}
                        onChange={(e) => setFOdo(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <label className="flex items-center gap-2.5 h-11 px-3 rounded-xl bg-[#090C10] border border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fFull}
                        onChange={(e) => setFFull(e.target.checked)}
                        className="w-4 h-4 accent-emerald-500 rounded"
                      />
                      <span className="text-xs font-medium text-slate-200">Tanque Cheio</span>
                    </label>
                  </div>

                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#090C10] border border-slate-800/80 text-xs">
                    <span className="text-slate-400">Volume abastecido</span>
                    <span className="text-slate-100 font-semibold font-mono-num">
                      {litersPreview.toFixed(2).replace('.', ',')} L
                    </span>
                  </div>

                  <button
                    type="submit"
                    className="w-full h-12 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm transition-colors cursor-pointer"
                  >
                    Salvar Abastecimento
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
