import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { isChunkLoadError, tryOneShotChunkReload } from '../../utils/chunkPreloadRecovery';

export interface AppErrorBoundaryProps {
  scope?: 'app' | 'module';
  resetKey?: string | number;
  onReset?: () => void;
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };
  private lastError: Error | null = null;

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    this.lastError = error;
    console.error('[AloraErrorBoundary] Kendala tampilan tertangkap:', error, errorInfo);
  }

  componentDidUpdate(prevProps: AppErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.lastError = null;
      this.setState({ hasError: false });
    }
  }

  private handleReset = (): void => {
    const err = this.lastError;
    if (isChunkLoadError(err) && tryOneShotChunkReload('AppErrorBoundary', err)) {
      return;
    }
    this.lastError = null;
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  private handleReloadPage = (): void => {
    if (typeof window !== 'undefined') window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    const isModule = this.props.scope === 'module';
    const heading = isModule
      ? 'Modul Mengalami Kendala Tampilan'
      : 'Tampilan Aplikasi Perlu Dimuat Ulang';
    const message = isModule
      ? 'Terjadi kendala saat menampilkan modul ini. Data operasional Anda tetap aman. Silakan muat ulang modul atau pilih menu lain.'
      : 'Terjadi kendala tampilan pada perangkat ini. Data operasional Anda tetap aman. Silakan muat ulang halaman untuk melanjutkan pekerjaan.';

    const card = (
      <section
        role="alert"
        data-testid={isModule ? 'module-error-boundary-fallback' : 'app-error-boundary-fallback'}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-alora-border bg-white shadow-sm"
      >
        <div className="flex items-center gap-3 border-b border-alora-gold/30 bg-alora-navy px-5 py-4 text-white">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-alora-gold/40 bg-alora-navy-light text-alora-gold-light">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="text-xs font-semibold text-alora-gold-light">Pemulihan Tampilan</div>
            <h2 className="font-display text-base font-bold text-white">{heading}</h2>
          </div>
        </div>
        <div className="space-y-4 p-5">
          <p className="text-sm leading-relaxed text-[#334155]">{message}</p>
          <div className={isModule ? 'grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:justify-center sm:gap-2.5' : 'flex items-center justify-center'}>
            {isModule && (
              <button type="button" onClick={this.handleReset} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-alora-linen hover:bg-alora-navy-light sm:gap-2 sm:px-4 sm:text-xs">
                <RotateCcw className="h-3.5 w-3.5 shrink-0 text-alora-gold-light sm:h-4 sm:w-4" aria-hidden="true" />
                <span>Coba Muat Ulang Modul</span>
              </button>
            )}
            <button
              type="button"
              onClick={this.handleReloadPage}
              className={
                isModule
                  ? 'inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-alora-linen px-2 py-2 text-[0.6875rem] font-semibold text-[#14171A] hover:bg-alora-stone sm:px-4 sm:text-xs'
                  : 'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-alora-linen hover:bg-alora-navy-light'
              }
            >
              {!isModule && <RotateCcw className="h-4 w-4 text-alora-gold-light" aria-hidden="true" />}
              <span>Muat Ulang Halaman</span>
            </button>
          </div>
        </div>
      </section>
    );

    if (isModule) return <div className="flex justify-center py-6">{card}</div>;
    return <div className="alora-canvas-atelier flex min-h-screen items-center justify-center bg-alora-stone px-4 py-8">{card}</div>;
  }
}
