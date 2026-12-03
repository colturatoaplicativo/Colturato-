import { useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Cloud,
  Download,
  FileSpreadsheet,
  FileText,
  LogIn,
  LogOut,
  Target,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppState } from '../types';
import {
  buildUnifiedLedger,
  calculateFinancialSummary,
  calculateVaultStats,
} from '../utils/calculations';
import {
  exportCSVReport,
  exportJSONBackup,
  exportPDFReport,
  parseJSONBackup,
} from '../utils/exporters';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  state: AppState;
  user: User | null;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onUpdateGoal: (goal: number) => void;
  onClearAllData: () => void;
  onImportState: (newState: AppState) => void;
  onShowToast: (text: string, tone: 'success' | 'info' | 'warning' | 'error') => void;
}

export function SettingsModal({
  open,
  onClose,
  state,
  user,
  onSignInGoogle,
  onSignOut,
  onUpdateGoal,
  onClearAllData,
  onImportState,
  onShowToast,
}: SettingsModalProps) {
  const [goalInput, setGoalInput] = useState(String(state.settings.dailyNetGoal));
  const [confirmClear, setConfirmClear] = useState(false);
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(goalInput);
    if (Number.isFinite(val) && val >= 0) {
      onUpdateGoal(val);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    try {
      const text = await file.text();
      const parsed = parseJSONBackup(text);
      onImportState(parsed);
      onClose();
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Falha ao ler arquivo de backup JSON.'
      );
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleExportCSV = () => {
    const ledger = buildUnifiedLedger(state);
    const summary = calculateFinancialSummary(state, 'tudo', 'todos');
    exportCSVReport(ledger, summary, 'Todo o histórico');
    onShowToast('Relatório CSV exportado.', 'success');
  };

  const handleExportPDF = () => {
    const ledger = buildUnifiedLedger(state);
    const summary = calculateFinancialSummary(state, 'tudo', 'todos');
    const vault = calculateVaultStats(state);
    exportPDFReport(ledger, summary, vault, 'Todo o histórico', 'todos', 'tudo');
    onShowToast('Relatório PDF gerado.', 'success');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4">
      <div className="w-full md:max-w-xl bg-[#121821] border-t md:border border-slate-800 rounded-t-3xl md:rounded-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="md:hidden w-10 h-1.5 bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between shrink-0">
          <h2 className="text-base font-semibold text-slate-100">
            Conta, Backup e Ajustes
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-6">
          {/* Conta Google */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Cloud className="w-4 h-4 text-sky-400" />
              <span>Conta Google & Sincronização na Nuvem</span>
            </div>

            {user ? (
              <div className="p-3.5 rounded-xl bg-[#090C10] border border-emerald-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-100 truncate">
                    {user.displayName || 'Usuário Google'}
                  </p>
                  <p className="text-xs text-slate-400 truncate">{user.email}</p>
                  <p className="text-[11px] text-emerald-400 mt-0.5">
                    Sincronizando apenas os seus dados na nuvem
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSignOut();
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sair da Conta</span>
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#090C10] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-300">
                    Entre com sua conta Google para sincronizar seus dados na nuvem.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSignInGoogle();
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05140E] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Entrar com Google</span>
                </button>
              </div>
            )}
          </div>

          <hr className="border-slate-800/80" />

          {/* Meta Diária */}
          <form onSubmit={handleSaveGoal} className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Target className="w-4 h-4 text-emerald-400" />
              <span>Meta Diária de Lucro Líquido</span>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  R$
                </span>
                <input
                  type="number"
                  step="1"
                  inputMode="decimal"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#090C10] border border-slate-800 text-sm font-mono-num text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Salvar Meta
              </button>
            </div>
          </form>

          <hr className="border-slate-800/80" />

          {/* Exportar Relatórios */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-200">
              Exportar Relatórios Completos
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExportCSV}
                className="flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#090C10] hover:bg-slate-800 border border-slate-800 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>Exportar CSV (Excel)</span>
              </button>
              <button
                type="button"
                onClick={handleExportPDF}
                className="flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#090C10] hover:bg-slate-800 border border-slate-800 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-sky-400" />
                <span>Exportar PDF</span>
              </button>
            </div>
          </div>

          <hr className="border-slate-800/80" />

          {/* Backup JSON */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-200">
              Backup Local (Arquivo JSON)
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Seus dados são salvos automaticamente na sua conta. Exporte um backup em JSON para guardar uma cópia de segurança.
            </p>
            {importError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {importError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  exportJSONBackup(state);
                  onShowToast('Backup JSON baixado.', 'success');
                }}
                className="flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#090C10] hover:bg-slate-800 border border-slate-800 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-violet-400" />
                <span>Exportar Backup JSON</span>
              </button>

              <label className="flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#090C10] hover:bg-slate-800 border border-slate-800 text-sm font-medium text-slate-200 transition-colors cursor-pointer">
                <Upload className="w-4 h-4 text-amber-400" />
                <span>Importar Backup JSON</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <hr className="border-slate-800/80" />

          {/* Reinicialização da Conta */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-200">
              Reinicialização da Conta
            </h3>
            <div>
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="w-full flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-sm font-medium text-rose-300 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Limpar Todos os Dados da Conta</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllData();
                      setConfirmClear(false);
                      onClose();
                    }}
                    className="flex-1 h-11 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Confirmar Limpeza
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="h-11 px-3 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
