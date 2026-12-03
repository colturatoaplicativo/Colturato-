import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Compass,
  ExternalLink,
  GripVertical,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Route,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { RoutePlan, RouteStartPoint, RouteStop } from '../types';
import { formatBRL, formatNumberBR } from '../utils/formatters';
import {
  GeocodeSuggestion,
  buildGoogleMapsFullRouteUrl,
  buildGoogleMapsSingleStopUrl,
  computeRouteLegsAndTotal,
  optimizeStopsNearestNeighbor,
  reverseGeocode,
  searchAddressSuggestions,
} from '../utils/routing';

interface RotasTabProps {
  routePlan: RoutePlan;
  onSaveRoutePlan: (plan: RoutePlan) => void;
  onSendRouteToShift: (payload: {
    kmDriven: number;
    tripsCount: number;
    grossAmount: number;
  }) => void;
  onShowToast: (text: string, tone: 'success' | 'info' | 'warning' | 'error') => void;
}

export function RotasTab({
  routePlan,
  onSaveRoutePlan,
  onSendRouteToShift,
  onShowToast,
}: RotasTabProps) {
  const [startQuery, setStartQuery] = useState(routePlan.startPoint?.label || '');
  const [startSuggestions, setStartSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [searchingStart, setSearchingStart] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const [stopQuery, setStopQuery] = useState('');
  const [stopSuggestions, setStopSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [selectedStopSuggestion, setSelectedStopSuggestion] =
    useState<GeocodeSuggestion | null>(null);
  const [searchingStop, setSearchingStop] = useState(false);
  const [stopCustomer, setStopCustomer] = useState('');
  const [stopValue, setStopValue] = useState('');
  const [stopNotes, setStopNotes] = useState('');

  const [optimizing, setOptimizing] = useState(false);
  const [routeMethod, setRouteMethod] = useState<'osrm' | 'haversine'>('haversine');
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const startTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (routePlan.startPoint?.label && !startQuery) {
      setStartQuery(routePlan.startPoint.label);
    }
  }, [routePlan.startPoint, startQuery]);

  // Debounced Start Point search
  const handleStartInputChange = (val: string) => {
    setStartQuery(val);
    setGpsError('');
    if (startTimer.current) clearTimeout(startTimer.current);
    if (val.trim().length < 3) {
      setStartSuggestions([]);
      return;
    }
    startTimer.current = setTimeout(async () => {
      setSearchingStart(true);
      const res = await searchAddressSuggestions(val, routePlan.startPoint);
      setStartSuggestions(res);
      setSearchingStart(false);
    }, 350);
  };

  // Debounced Stop Address search
  const handleStopInputChange = (val: string) => {
    setStopQuery(val);
    setSelectedStopSuggestion(null);
    if (stopTimer.current) clearTimeout(stopTimer.current);
    if (val.trim().length < 3) {
      setStopSuggestions([]);
      return;
    }
    stopTimer.current = setTimeout(async () => {
      setSearchingStop(true);
      const res = await searchAddressSuggestions(val, routePlan.startPoint);
      setStopSuggestions(res);
      setSearchingStop(false);
    }, 350);
  };

  const recalculateAndSave = async (
    nextStart: RouteStartPoint | null,
    nextStops: RouteStop[],
    autoOpt = routePlan.autoOptimize
  ) => {
    setOptimizing(true);
    const { stopsWithDistances, totalKm, method } =
      await computeRouteLegsAndTotal(nextStart, nextStops);
    setRouteMethod(method);
    onSaveRoutePlan({
      startPoint: nextStart,
      stops: stopsWithDistances,
      autoOptimize: autoOpt,
      totalKm,
    });
    setOptimizing(false);
  };

  const handleUseGps = () => {
    setGpsError('');
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocalização não suportada neste navegador.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const addr = await reverseGeocode(latitude, longitude);
        const nextStart: RouteStartPoint = {
          label: addr.full,
          lat: latitude,
          lng: longitude,
          source: 'gps',
        };
        setStartQuery(addr.full);
        setStartSuggestions([]);
        setGpsLoading(false);
        const ordered = routePlan.autoOptimize
          ? optimizeStopsNearestNeighbor(nextStart, routePlan.stops)
          : routePlan.stops;
        await recalculateAndSave(nextStart, ordered);
        onShowToast('Localização GPS definida como ponto de partida.', 'success');
      },
      () => {
        setGpsLoading(false);
        setGpsError(
          'Permissão de localização negada ou indisponível. Digite o endereço inicial.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSelectStartSuggestion = async (s: GeocodeSuggestion) => {
    const nextStart: RouteStartPoint = {
      label: s.displayName,
      lat: s.lat,
      lng: s.lng,
      source: 'manual',
    };
    setStartQuery(s.displayName);
    setStartSuggestions([]);
    const ordered = routePlan.autoOptimize
      ? optimizeStopsNearestNeighbor(nextStart, routePlan.stops)
      : routePlan.stops;
    await recalculateAndSave(nextStart, ordered);
    onShowToast('Ponto de partida atualizado.', 'info');
  };

  const handleSelectStopSuggestion = (s: GeocodeSuggestion) => {
    setSelectedStopSuggestion(s);
    setStopQuery(s.displayName);
    setStopSuggestions([]);
  };

  const handleAddStop = async (e: React.FormEvent) => {
    e.preventDefault();
    let target = selectedStopSuggestion;
    if (!target && stopQuery.trim().length >= 3) {
      setSearchingStop(true);
      const matches = await searchAddressSuggestions(stopQuery, routePlan.startPoint);
      setSearchingStop(false);
      if (matches.length > 0) {
        target = matches[0];
      }
    }

    if (!target) {
      onShowToast(
        'Selecione um endereço válido na lista de sugestões para calcular a distância.',
        'warning'
      );
      return;
    }

    const newStop: RouteStop = {
      id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      address: target.displayName,
      shortLabel: target.shortLabel,
      lat: target.lat,
      lng: target.lng,
      customer: stopCustomer.trim() || undefined,
      notes: stopNotes.trim() || undefined,
      deliveryValue:
        stopValue && Number(stopValue) > 0 ? Number(stopValue) : undefined,
      completed: false,
    };

    const rawList = [...routePlan.stops, newStop];
    const nextList = routePlan.autoOptimize
      ? optimizeStopsNearestNeighbor(routePlan.startPoint, rawList)
      : rawList;

    setStopQuery('');
    setSelectedStopSuggestion(null);
    setStopCustomer('');
    setStopValue('');
    setStopNotes('');
    await recalculateAndSave(routePlan.startPoint, nextList);
    onShowToast(
      routePlan.autoOptimize
        ? 'Parada adicionada e rota reordenada!'
        : 'Parada adicionada à lista.',
      'success'
    );
  };

  const handleOptimizeNow = async () => {
    if (routePlan.stops.length < 2) return;
    const optimized = optimizeStopsNearestNeighbor(
      routePlan.startPoint,
      routePlan.stops
    );
    await recalculateAndSave(routePlan.startPoint, optimized);
    onShowToast('Rota otimizada por menor deslocamento!', 'success');
  };

  const handleToggleAutoOptimize = async () => {
    const nextAuto = !routePlan.autoOptimize;
    if (nextAuto && routePlan.stops.length >= 2) {
      const optimized = optimizeStopsNearestNeighbor(
        routePlan.startPoint,
        routePlan.stops
      );
      await recalculateAndSave(routePlan.startPoint, optimized, true);
    } else {
      onSaveRoutePlan({ ...routePlan, autoOptimize: nextAuto });
    }
  };

  const handleMoveStop = async (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= routePlan.stops.length) return;
    const next = routePlan.stops.slice();
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    await recalculateAndSave(routePlan.startPoint, next);
  };

  const handleDropStop = async (dropIdx: number) => {
    if (dragIdx === null || dragIdx === dropIdx) {
      setDragIdx(null);
      return;
    }
    const next = routePlan.stops.slice();
    const [moved] = next.splice(dragIdx, 1);
    next.splice(dropIdx, 0, moved);
    setDragIdx(null);
    await recalculateAndSave(routePlan.startPoint, next);
  };

  const handleToggleComplete = async (id: string) => {
    const next = routePlan.stops.map((s) =>
      s.id === id ? { ...s, completed: !s.completed } : s
    );
    onSaveRoutePlan({ ...routePlan, stops: next });
  };

  const handleRemoveStop = async (id: string) => {
    const next = routePlan.stops.filter((s) => s.id !== id);
    await recalculateAndSave(routePlan.startPoint, next);
  };

  const handleClearStops = async () => {
    onSaveRoutePlan({
      ...routePlan,
      stops: [],
      totalKm: 0,
    });
    onShowToast('Lista de paradas limpa.', 'info');
  };

  const nextPendingStop = routePlan.stops.find((s) => !s.completed) || null;
  const nextStopUrl = nextPendingStop
    ? buildGoogleMapsSingleStopUrl(routePlan.startPoint, nextPendingStop)
    : null;
  const fullRouteUrl = buildGoogleMapsFullRouteUrl(
    routePlan.startPoint,
    routePlan.stops
  );

  const pendingCount = routePlan.stops.filter((s) => !s.completed).length;
  const completedCount = routePlan.stops.filter((s) => s.completed).length;
  const totalDeliveryValue = routePlan.stops.reduce(
    (acc, s) => acc + (s.deliveryValue || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Header & Summary Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Rotas & Paradas Inteligentes
          </h2>
          <p className="text-xs text-slate-400">
            Adicione endereços em qualquer ordem e reorganize pelo menor deslocamento ponto a ponto
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOptimizeNow}
            disabled={routePlan.stops.length < 2 || optimizing}
            className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-[#05140E] font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            {optimizing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>Otimizar Rota Agora</span>
          </button>

          {routePlan.stops.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onSendRouteToShift({
                  kmDriven: Math.round(routePlan.totalKm),
                  tripsCount: routePlan.stops.length,
                  grossAmount: Number(totalDeliveryValue.toFixed(2)),
                })
              }
              className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Enviar KM p/ Turno</span>
            </button>
          )}
        </div>
      </div>

      {/* Main 2-column Grid on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Start Point & Add Stop Form */}
        <div className="lg:col-span-5 space-y-5">
          {/* Ponto de Partida */}
          <section className="p-5 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  Ponto de Partida
                </h3>
              </div>
              <button
                type="button"
                onClick={handleUseGps}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-xs font-medium text-sky-300 transition-colors cursor-pointer"
              >
                {gpsLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Navigation className="w-3.5 h-3.5" />
                )}
                <span>Usar Meu GPS</span>
              </button>
            </div>

            {gpsError && (
              <p className="text-xs text-rose-400">{gpsError}</p>
            )}

            <div className="relative">
              <input
                type="text"
                value={startQuery}
                onChange={(e) => handleStartInputChange(e.target.value)}
                placeholder="Ex: Rua Augusta, 500 - São Paulo"
                className="w-full h-11 px-3.5 pr-9 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              {searchingStart && (
                <Loader2 className="w-4 h-4 text-slate-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
              )}

              {startSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-12 z-30 rounded-xl bg-[#0D1219] border border-slate-700 shadow-2xl overflow-hidden max-h-60 overflow-y-auto divide-y divide-slate-800/80">
                  {startSuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectStartSuggestion(s)}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-800/80 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-medium text-slate-100 truncate">
                        {s.shortLabel}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {s.displayName}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {routePlan.startPoint && (
              <p className="text-xs text-slate-400">
                Saída definida:{' '}
                <strong className="text-slate-200">{routePlan.startPoint.label}</strong>
              </p>
            )}
          </section>

          {/* Adicionar Parada */}
          <form
            onSubmit={handleAddStop}
            className="p-5 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  Adicionar Parada / Entrega
                </h3>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={routePlan.autoOptimize}
                  onChange={handleToggleAutoOptimize}
                  className="w-4 h-4 accent-emerald-500 rounded"
                />
                <span>Auto-ordenar</span>
              </label>
            </div>

            <div className="relative">
              <label className="block text-xs text-slate-400 mb-1.5">
                Endereço completo (rua, número, bairro, cidade)
              </label>
              <input
                type="text"
                value={stopQuery}
                onChange={(e) => handleStopInputChange(e.target.value)}
                placeholder="Digite o endereço para buscar..."
                className="w-full h-11 px-3.5 pr-9 rounded-xl bg-[#090C10] border border-slate-800 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
              {searchingStop && (
                <Loader2 className="w-4 h-4 text-slate-400 animate-spin absolute right-3 bottom-3.5" />
              )}

              {stopSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-[70px] z-30 rounded-xl bg-[#0D1219] border border-slate-700 shadow-2xl overflow-hidden max-h-64 overflow-y-auto divide-y divide-slate-800/80">
                  {stopSuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectStopSuggestion(s)}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-800/80 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-medium text-slate-100 truncate">
                        {s.shortLabel}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {s.displayName}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Cliente (opcional)
                </label>
                <input
                  type="text"
                  value={stopCustomer}
                  onChange={(e) => setStopCustomer(e.target.value)}
                  placeholder="Ex: João / Loja X"
                  className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-xs sm:text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Valor Entrega R$ (opc.)
                </label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={stopValue}
                  onChange={(e) => setStopValue(e.target.value)}
                  placeholder="18.00"
                  className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-xs sm:text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Observação (opcional)
              </label>
              <input
                type="text"
                value={stopNotes}
                onChange={(e) => setStopNotes(e.target.value)}
                placeholder="Ex: Portão azul, interfone 12"
                className="w-full h-10 px-3 rounded-xl bg-[#090C10] border border-slate-800 text-xs sm:text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar Parada</span>
            </button>
          </form>
        </div>

        {/* Right Column: Ordered Stops List & Google Maps Launchers */}
        <div className="lg:col-span-7 space-y-4">
          {/* Route Stats & Maps Action Bar */}
          <div className="p-5 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-4">
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <span className="block text-slate-400">KM Total Estimado</span>
                <strong className="text-xl font-bold font-mono-num text-sky-400">
                  {formatNumberBR(routePlan.totalKm, 1)} km
                </strong>
                <span className="block text-[11px] text-slate-500">
                  {routeMethod === 'osrm' ? 'Via malha viária' : 'Estimativa viária'}
                </span>
              </div>
              <div>
                <span className="block text-slate-400">Paradas</span>
                <strong className="text-xl font-bold font-mono-num text-slate-100">
                  {pendingCount} pendente(s)
                </strong>
                <span className="block text-[11px] text-slate-500">
                  {completedCount} concluída(s)
                </span>
              </div>
              <div>
                <span className="block text-slate-400">Valor em Entregas</span>
                <strong className="text-xl font-bold font-mono-num text-emerald-400">
                  {formatBRL(totalDeliveryValue)}
                </strong>
                <span className="block text-[11px] text-slate-500">
                  Soma opcional
                </span>
              </div>
            </div>

            {routePlan.stops.length > 0 && (
              <div className="pt-3 border-t border-slate-800/80 flex flex-wrap gap-2.5">
                {nextStopUrl && (
                  <a
                    href={nextStopUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs sm:text-sm font-semibold transition-colors"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>Abrir Próxima Parada no Maps</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-75" />
                  </a>
                )}

                {fullRouteUrl && (
                  <a
                    href={fullRouteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs sm:text-sm font-semibold transition-colors"
                  >
                    <Route className="w-4 h-4" />
                    <span>Abrir Rota Completa no Maps</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-75" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleClearStops}
                  className="ml-auto h-10 px-3 rounded-xl bg-[#090C10] hover:bg-slate-800 border border-slate-800 text-xs text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                >
                  Limpar Paradas
                </button>
              </div>
            )}
          </div>

          {/* Stops Queue */}
          <div className="p-5 rounded-2xl bg-[#121821] border border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                Sequência de Paradas ({routePlan.stops.length})
              </h3>
              <span className="text-[11px] text-slate-500">
                Arraste ou use as setas para ajustar
              </span>
            </div>

            {routePlan.stops.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <MapPin className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm text-slate-400">
                  Nenhuma parada adicionada ainda.
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Busque seus endereços ao lado em qualquer ordem. O aplicativo organiza a sequência para evitar idas e voltas desnecessárias.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {routePlan.stops.map((stop, idx) => (
                  <div
                    key={stop.id}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropStop(idx)}
                    className={`py-3.5 first:pt-0 last:pb-0 flex items-start gap-3 transition-opacity ${
                      stop.completed ? 'opacity-50' : ''
                    } ${dragIdx === idx ? 'bg-slate-800/30 rounded-xl px-2' : ''}`}
                  >
                    <div className="flex items-center gap-2 pt-0.5 shrink-0">
                      <GripVertical className="w-4 h-4 text-slate-600 cursor-grab hidden sm:block" />
                      <span
                        className={`w-7 h-7 rounded-lg text-xs font-bold font-mono-num flex items-center justify-center ${
                          stop.completed
                            ? 'bg-slate-800 text-slate-400'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {idx + 1}º
                      </span>
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <p
                          className={`text-sm font-semibold truncate ${
                            stop.completed
                              ? 'line-through text-slate-400'
                              : 'text-slate-100'
                          }`}
                        >
                          {stop.shortLabel}
                        </p>
                        {stop.distanceFromPrevKm !== undefined &&
                          stop.distanceFromPrevKm > 0 && (
                            <span className="text-xs font-mono-num text-sky-400">
                              +{formatNumberBR(stop.distanceFromPrevKm, 1)} km
                            </span>
                          )}
                      </div>

                      <p className="text-xs text-slate-400 truncate">
                        {stop.address}
                      </p>

                      {(stop.customer || stop.deliveryValue || stop.notes) && (
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-400 pt-0.5">
                          {stop.customer && (
                            <span className="text-slate-300">{stop.customer}</span>
                          )}
                          {stop.deliveryValue && (
                            <span className="font-mono-num text-emerald-400 font-semibold">
                              {formatBRL(stop.deliveryValue)}
                            </span>
                          )}
                          {stop.notes && (
                            <span className="text-slate-500">{stop.notes}</span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleComplete(stop.id)}
                        title={stop.completed ? 'Reabrir parada' : 'Marcar como concluída'}
                        className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                          stop.completed
                            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                            : 'bg-[#090C10] border-slate-800 text-slate-300 hover:border-emerald-500/40'
                        }`}
                      >
                        {stop.completed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {stop.completed ? 'Concluída' : 'Concluir'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMoveStop(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Mover para cima"
                        className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveStop(idx, 1)}
                        disabled={idx === routePlan.stops.length - 1}
                        aria-label="Mover para baixo"
                        className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveStop(stop.id)}
                        aria-label="Remover parada"
                        className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
