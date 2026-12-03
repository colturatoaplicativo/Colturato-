import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  ExternalLink,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner';
  onInstalled?: () => void;
}

export function PWAInstallButton({
  variant = 'header',
  onInstalled,
}: PWAInstallButtonProps) {
  const { isInstallable, isInBrowser, isIOS, isInAppBrowser, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Only show when user is in a browser (hide when already running in standalone app)
  if (!isInBrowser || (variant === 'banner' && bannerDismissed)) {
    return null;
  }

  const handleClick = async () => {
    const result = await install();
    if (result === 'accepted') {
      onInstalled?.();
      return;
    }
    if (result === 'unavailable') {
      setShowGuide(true);
    }
  };

  const guideModal =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
            onClick={() => setShowGuide(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-guide-title"
              className="w-full max-w-sm max-h-[85dvh] overflow-y-auto rounded-2xl bg-[#121821] border border-slate-700/80 p-5 space-y-4 shadow-2xl my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="pwa-guide-title"
                      className="text-base font-semibold text-slate-100"
                    >
                      Baixar Controle Rota Pro
                    </h3>
                    <p className="text-xs text-slate-400">
                      {isIOS
                        ? 'Instalação rápida no iPhone / iPad'
                        : isInAppBrowser
                          ? 'Abra no navegador padrão para instalar'
                          : 'Adicione direto à tela inicial'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Fechar"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isInAppBrowser ? (
                <div className="space-y-2.5 text-xs sm:text-sm text-slate-300 bg-[#090C10] border border-slate-800 rounded-xl p-3.5 leading-relaxed">
                  <p className="flex items-start gap-2.5">
                    <ExternalLink className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      Você abriu dentro de um aplicativo (ex: WhatsApp). Toque nos{' '}
                      <strong className="text-slate-100">3 pontinhos (⋮)</strong> no
                      canto da tela e escolha{' '}
                      <strong className="text-slate-100">
                        Abrir no navegador
                      </strong>{' '}
                      (Chrome ou Safari) para baixar com 1 clique.
                    </span>
                  </p>
                </div>
              ) : isIOS ? (
                <ol className="space-y-3 text-xs sm:text-sm text-slate-300 bg-[#090C10] border border-slate-800 rounded-xl p-3.5 leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <Share className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                    <span>
                      1. Toque no botão{' '}
                      <strong className="text-slate-100">Compartilhar</strong> na
                      barra do Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <PlusSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      2. Role para baixo e toque em{' '}
                      <strong className="text-slate-100">
                        Adicionar à Tela de Início
                      </strong>
                      .
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-3 text-xs sm:text-sm text-slate-300 bg-[#090C10] border border-slate-800 rounded-xl p-3.5 leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <MoreVertical className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                    <span>
                      1. Toque no menu do navegador{' '}
                      <strong className="text-slate-100">(⋮)</strong> no canto
                      superior direito.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Download className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      2. Toque em{' '}
                      <strong className="text-slate-100">
                        Instalar aplicativo
                      </strong>{' '}
                      ou{' '}
                      <strong className="text-slate-100">
                        Adicionar à tela inicial
                      </strong>
                      .
                    </span>
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-sm transition-colors cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {variant === 'banner' ? (
        <div className="sticky top-0 z-30 w-full bg-[#121821]/95 backdrop-blur-md border-b border-emerald-500/25 px-3 sm:px-4 py-2.5">
          <div className="max-w-md mx-auto flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-100 truncate">
                  Controle Rota Pro
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  Instale direto na tela inicial do celular
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleClick}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-xs whitespace-nowrap shrink-0 transition-colors shadow-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Baixar App</span>
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dispensar aviso de instalação"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Baixar aplicativo no celular"
          title={
            isInstallable
              ? 'Instalar aplicativo com 1 clique'
              : 'Baixar aplicativo no celular'
          }
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#05140E] font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 shadow-sm cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span>Baixar App</span>
        </button>
      )}

      {guideModal}
    </>
  );
}
