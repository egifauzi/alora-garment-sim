/**
 * Wraps every synchronous operational store action so that when the shared
 * Supabase demo ledger is offline, booting, saving, or conflicted, the action
 * immediately refuses with `{ ok: false, message }` BEFORE mutating state or
 * letting calling forms clear user inputs.
 */
export function wrapActionsWithCloudGuard<T extends object>(
  actions: T,
  getBlockReason: () => string | null
): T {
  const wrapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(actions)) {
    if (typeof value === 'function') {
      const original = value as (...args: unknown[]) => unknown;
      wrapped[key] = (...args: unknown[]) => {
        const reason = getBlockReason();
        if (reason) return { ok: false, message: reason };
        return original(...args);
      };
    } else {
      wrapped[key] = value;
    }
  }
  return wrapped as T;
}
