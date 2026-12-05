import { flushSync } from 'react-dom';
import type { NavTabId } from '../../types';
import { getLoadedModule, loadTabModule } from './moduleRegistry';

export type TransitionMode = 'none' | 'vt' | 'css';

export interface RunModuleTransitionOptions {
  nextTab: NavTabId;
  getCurrentTab: () => NavTabId;
  commitTab: (tab: NavTabId, mode: TransitionMode) => void;
  getLoaded?: (tab: NavTabId) => unknown;
  loadModule?: (tab: NavTabId) => Promise<unknown>;
  flush?: (fn: () => void) => void;
  doc?: Document | null;
  win?: Window | null;
}

let activeNavSeq = 0;
let activeVtSeq = 0;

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
  activeVtSeq += 1;
  const targetDoc =
    doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;
  if (targetDoc?.documentElement) {
    delete targetDoc.documentElement.dataset.aloraVt;
  }
}

function executeTransition(
  nextTab: NavTabId,
  commitTab: (tab: NavTabId, mode: TransitionMode) => void,
  flush: (fn: () => void) => void,
  doc: Document | null,
  win: Window | null
): void {
  if (doc && typeof doc.startViewTransition === 'function') {
    const vtSeq = ++activeVtSeq;
    const rootEl = doc.documentElement;
    try {
      rootEl.dataset.aloraVt = '1';
      const vt = doc.startViewTransition(() => {
        flush(() => {
          commitTab(nextTab, 'vt');
        });
        scrollToTopInstant(win);
      });

      void vt.ready?.catch(() => undefined);
      if (vt.finished) {
        void vt.finished
          .catch(() => undefined)
          .finally(() => {
            if (activeVtSeq !== vtSeq) return;
            delete rootEl.dataset.aloraVt;
          });
      } else if (activeVtSeq === vtSeq) {
        delete rootEl.dataset.aloraVt;
      }
      return;
    } catch {
      if (activeVtSeq === vtSeq) {
        delete rootEl.dataset.aloraVt;
      }
    }
  }

  commitTab(nextTab, 'css');
  scrollToTopInstant(win);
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
    flush = flushSync,
    doc = typeof document !== 'undefined' ? document : null,
    win = typeof window !== 'undefined' ? window : null,
  } = options;

  const seq = ++activeNavSeq;
  if (nextTab === getCurrentTab()) {
    return;
  }

  if (!getLoaded(nextTab)) {
    try {
      await loadModule(nextTab);
    } catch {
      return;
    }
    if (seq !== activeNavSeq) return;
    if (nextTab === getCurrentTab()) return;
  }

  executeTransition(nextTab, commitTab, flush, doc, win);
}
