import { AlertTriangle, Loader2, LogIn, ShieldCheck, Smartphone } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  onSignInGoogle: () => void;
  signingIn?: boolean;
  errorMessage?: string | null;
  onAppInstalled?: () => void;
}

export function AuthGate({
  onSignInGoogle,
  signingIn = false,
  errorMessage,
  onAppInstalled,
}: AuthGateProps) {
  return (
    <div className="min-h-dvh bg-[#090C10] text-slate-100 flex flex-col">
      <PWAInstallButton variant="banner" onInstalled={onAppInstalled} />

      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md p-6 sm:p-8 rounded-3xl bg-[#121821] border border-slate-800/90 space-y-6">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-100">
              Controle Rota Pro
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Entre com sua conta de e-mail Google para salvar suas corridas, veículos, rotas e reservas de forma individual e segura.
            </p>
          </div>

          <div className="space-y-3 py-3 border-y border-slate-800/80 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Cada e-mail possui sua própria conta isolada: você só vê e gerencia os lançamentos feitos com o seu login.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <span>
                100% gratuito, sem mensalidade ou taxas: acesse seus dados de qualquer celular ou computador entrando com seu e-mail.
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed"
              >
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span className="break-words min-w-0">{errorMessage}</span>
              </div>
            )}
            <button
              type="button"
              onClick={onSignInGoogle}
              disabled={signingIn}
              aria-busy={signingIn}
              className="w-full h-12 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-70 disabled:cursor-wait text-[#05140E] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              {signingIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>{signingIn ? 'Entrando...' : 'Entrar com e-mail Google'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
