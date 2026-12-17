export const CHUNK_RELOAD_STORAGE_KEY = 'alora_chunk_reload_at';
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk [\w-]+ failed|ChunkLoadError|Unable to preload CSS/i;

export function isChunkLoadError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'string') return CHUNK_ERROR_PATTERN.test(err);
  if (err instanceof Error) {
    return CHUNK_ERROR_PATTERN.test(err.name) || CHUNK_ERROR_PATTERN.test(err.message);
  }
  if (typeof err === 'object' && 'message' in err) {
    return CHUNK_ERROR_PATTERN.test(String((err as { message?: unknown }).message ?? ''));
  }
  return false;
}

export function tryOneShotChunkReload(
  reason: string,
  err?: unknown,
  deps?: { now?: () => number; reload?: () => void; storage?: Pick<Storage, 'getItem' | 'setItem'> | null },
): boolean {
  const now = deps?.now ? deps.now() : Date.now();
  const storage =
    deps?.storage !== undefined
      ? deps.storage
      : typeof window !== 'undefined'
        ? (() => {
            try {
              return window.sessionStorage;
            } catch {
              return null;
            }
          })()
        : null;

  if (storage) {
    try {
      const prevRaw = storage.getItem(CHUNK_RELOAD_STORAGE_KEY);
      const prevTs = prevRaw ? Number(prevRaw) : Number.NaN;
      if (Number.isFinite(prevTs) && now - prevTs >= 0 && now - prevTs < CHUNK_RELOAD_COOLDOWN_MS) {
        console.error('[AloraChunkRecovery] Lewati muat ulang (cooldown aktif):', reason, err);
        return false;
      }
      storage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
    } catch {
      return false;
    }
  } else {
    return false;
  }

  console.error('[AloraChunkRecovery] Memuat ulang halaman karena aset usang:', reason, err);
  if (deps?.reload) {
    deps.reload();
  } else if (typeof window !== 'undefined') {
    window.location.reload();
  }
  return true;
}

let preloadListenerInstalled = false;

export function installVitePreloadErrorRecovery(): () => void {
  if (typeof window === 'undefined' || preloadListenerInstalled) return () => undefined;
  const handler = (event: Event) => {
    const payload = 'payload' in event ? (event as Event & { payload?: unknown }).payload : event;
    if (tryOneShotChunkReload('vite:preloadError', payload)) {
      event.preventDefault();
    } else {
      console.error('[AloraChunkRecovery] vite:preloadError tidak di-reload ulang:', payload);
    }
  };
  window.addEventListener('vite:preloadError', handler);
  preloadListenerInstalled = true;
  return () => {
    window.removeEventListener('vite:preloadError', handler);
    preloadListenerInstalled = false;
  };
}
