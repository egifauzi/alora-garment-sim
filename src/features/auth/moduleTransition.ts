import type { NavTabId } from '../../types';
import { getLoadedModule, loadTabModule } from './moduleRegistry';

export type TransitionMode = 'none' | 'vt' | 'css';

export interface RunModuleTransitionOptions {
  nextTab: NavTabId;
  getCurrentTab: () => NavTabId;
  commitTab: (tab: NavTabId, mode: TransitionMode) => void;
  getLoaded?: (tab: NavTabId) => unknown;
  loadModule?: (tab: NavTabId) => Promise<unknown>;
  onLoadError?: (tab: NavTabId, error: unknown) => void;
  flush?: (fn: () => void) => void;
  doc?: Document | null;
  win?: Window | null;
}

let activeNavSeq = 0;

function scrollToTopInstant(win: Window | null): void {
  if (!win || typeof win.scrollTo !== 'function') return;
  try {
    win.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  } catch {
    win.scrollTo(0, 0);
  }
}

export function cleanupModuleTransition(doc?: Document | null): void {
  activeNavSeq += 1;
  const targetDoc =
    doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;
  if (targetDoc?.documentElement) {
    delete targetDoc.documentElement.dataset.aloraVt;
  }
}

export async function runModuleTransition(
  options: RunModuleTransitionOptions
): Promise<void> {
  const {
    nextTab,
    getCurrentTab,
    commitTab,
    getLoaded = getLoadedModule,
    loadModule = loadTabModule,
    onLoadError,
    win = typeof window !== 'undefined' ? window : null,
  } = options;

  const seq = ++activeNavSeq;
  if (nextTab === getCurrentTab()) {
    return;
  }

  if (!getLoaded(nextTab)) {
    try {
      await loadModule(nextTab);
    } catch (err) {
      if (seq === activeNavSeq) onLoadError?.(nextTab, err);
      return;
    }
    if (seq !== activeNavSeq) return;
    if (nextTab === getCurrentTab()) return;
  }

  commitTab(nextTab, 'css');
  scrollToTopInstant(win);
}
