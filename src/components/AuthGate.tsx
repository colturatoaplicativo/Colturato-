import { LogIn, ShieldCheck, Smartphone } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  onSignInGoogle: () => void;
  onAppInstalled?: () => void;
}

export function AuthGate({
  onSignInGoogle,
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

          <div className="space-y-3">
            <button
              type="button"
              onClick={onSignInGoogle}
              className="w-full h-12 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Entrar com e-mail Google</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
