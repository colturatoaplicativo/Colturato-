import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { BottomNav } from './components/BottomNav';
import { DashboardTab } from './components/DashboardTab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LancamentosTab } from './components/LancamentosTab';
import { ManutencaoCofreTab } from './components/ManutencaoCofreTab';
import { QuickActionSheet } from './components/QuickActionSheet';
import { RelatoriosTab } from './components/RelatoriosTab';
import { RotasTab } from './components/RotasTab';
import { SettingsModal } from './components/SettingsModal';
import { SyncErrorBanner } from './components/SyncErrorBanner';
import { TopBar } from './components/TopBar';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useRotaStore } from './hooks/useRotaStore';
import { PeriodPreset, TabId, VehicleFilter } from './types';
import { getMaintenanceAlerts } from './utils/calculations';
import { getTodayISO, shiftDateISO } from './utils/formatters';

function MainApp() {
  const store = useRotaStore();
  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Dashboard filters
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('mes');
  const [customStart, setCustomStart] = useState(shiftDateISO(-30));
  const [customEnd, setCustomEnd] = useState(getTodayISO());
  const [vehicleFilter, setVehicleFilter] = useState<VehicleFilter>('todos');

  // Route -> Shift prefill state
  const [prefillShift, setPrefillShift] = useState<{
    kmDriven: number;
    tripsCount: number;
    grossAmount: number;
  } | null>(null);

  if (store.authLoading) {
    return (
      <div className="min-h-dvh bg-[#090C10] text-slate-300 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 text-emerald-400 animate-spin" />
        <span className="text-sm">Carregando sua conta...</span>
      </div>
    );
  }

  if (!store.user) {
    return (
      <>
        {!isOnline && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-1.5 text-center text-xs font-medium text-amber-300">
            Modo offline ativo — conecte-se à internet para entrar na sua conta.
          </div>
        )}
        <AuthGate
          onSignInGoogle={store.signInWithGoogle}
          signingIn={store.signingIn}
          errorMessage={store.authError}
          onAppInstalled={() =>
            store.showToast('Aplicativo instalado na tela inicial!', 'success')
          }
        />
      </>
    );
  }

  const alertCount = getMaintenanceAlerts(store.state, 'todos').filter(
    (a) => a.status === 'atencao' || a.status === 'vencido'
  ).length;

  return (
    <div className="min-h-dvh bg-[#090C10] text-slate-100 flex flex-col">
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        onAppInstalled={() =>
          store.showToast('Aplicativo instalado na tela inicial!', 'success')
        }
        user={store.user}
      />

      {!isOnline && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-1.5 text-center text-xs font-medium text-amber-300">
          Modo offline ativo — exibindo dados salvos em cache.
        </div>
      )}

      {store.syncError && (
        <SyncErrorBanner
          message={store.syncError}
          retrying={store.retryingSync}
          onRetry={store.retrySync}
        />
      )}

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12">
        {activeTab === 'dashboard' && (
          <DashboardTab
            state={store.state}
            periodPreset={periodPreset}
            onPeriodChange={setPeriodPreset}
            customStart={customStart}
            customEnd={customEnd}
            onCustomRangeChange={(s, e) => {
              setCustomStart(s);
              setCustomEnd(e);
            }}
            vehicleFilter={vehicleFilter}
            onVehicleFilterChange={setVehicleFilter}
            onNavigate={setActiveTab}
            onUpdateGoal={store.updateDailyGoal}
          />
        )}

        {activeTab === 'lancamentos' && (
          <LancamentosTab
            state={store.state}
            prefillShift={prefillShift}
            onClearPrefill={() => setPrefillShift(null)}
            onAddShift={store.addShift}
            onAddFuel={store.addFuel}
            onAddExpense={store.addExpense}
          />
        )}

        {activeTab === 'rotas' && (
          <RotasTab
            routePlan={store.state.routePlan}
            onSaveRoutePlan={store.saveRoutePlan}
            onSendRouteToShift={(payload) => {
              setPrefillShift(payload);
              setActiveTab('lancamentos');
              store.showToast(
                'KM da rota preenchido no formulário de Turno.',
                'info'
              );
            }}
            onShowToast={store.showToast}
          />
        )}

        {activeTab === 'manutencao' && (
          <ManutencaoCofreTab
            state={store.state}
            onUpdateVehicle={store.updateVehicle}
            onAddVaultRedemption={store.addVaultRedemption}
            onAddMaintenanceItem={store.addMaintenanceItem}
            onDeleteMaintenanceItem={store.deleteMaintenanceItem}
            onCompleteMaintenance={store.completeMaintenance}
            onDeleteMaintenanceLog={store.deleteMaintenanceLog}
          />
        )}

        {activeTab === 'relatorios' && (
          <RelatoriosTab
            state={store.state}
            onUpdateShift={store.updateShift}
            onDeleteShift={store.deleteShift}
            onUpdateFuel={store.updateFuel}
            onDeleteFuel={store.deleteFuel}
            onUpdateExpense={store.updateExpense}
            onDeleteExpense={store.deleteExpense}
            onDeleteMaintenanceLog={store.deleteMaintenanceLog}
            onDeleteVaultRedemption={store.deleteVaultRedemption}
            onShowToast={store.showToast}
          />
        )}
      </main>

      <QuickActionSheet
        state={store.state}
        onAddShift={store.addShift}
        onAddFuel={store.addFuel}
      />

      <BottomNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        alertCount={alertCount}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        state={store.state}
        user={store.user}
        onSignInGoogle={store.signInWithGoogle}
        onSignOut={store.signOutUser}
        onUpdateGoal={store.updateDailyGoal}
        onClearAllData={store.clearAllData}
        onImportState={store.importState}
        onShowToast={store.showToast}
      />

      {/* Non-blocking Toast Feedback */}
      {store.toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 right-4 left-4 sm:left-auto sm:max-w-sm z-50 px-4 py-3 rounded-xl bg-[#161E29] border border-slate-700/80 shadow-xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {store.toast.tone === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            {store.toast.tone === 'info' && (
              <Info className="w-4 h-4 text-sky-400 shrink-0" />
            )}
            {(store.toast.tone === 'warning' || store.toast.tone === 'error') && (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span className="text-xs sm:text-sm font-medium text-slate-100 truncate">
              {store.toast.text}
            </span>
          </div>
          <button
            type="button"
            onClick={store.dismissToast}
            aria-label="Fechar aviso"
            className="text-slate-400 hover:text-slate-100 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
