import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';

interface SyncErrorBannerProps {
  message: string;
  retrying?: boolean;
  onRetry: () => void;
}

export function SyncErrorBanner({ message, retrying = false, onRetry }: SyncErrorBannerProps) {
  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 pt-4">
      <div
        role="alert"
        className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed"
      >
        <div className="flex items-start gap-2.5 flex-1 min-w-0">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span className="break-words min-w-0">{message}</span>
        </div>
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          aria-busy={retrying}
          className="h-9 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-70 disabled:cursor-wait text-amber-100 font-semibold flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
        >
          {retrying ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          <span>{retrying ? 'Tentando...' : 'Tentar novamente'}</span>
        </button>
      </div>
    </div>
  );
}
