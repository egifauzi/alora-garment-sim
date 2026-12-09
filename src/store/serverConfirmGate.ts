import type { CloudMutationOutcome } from '../services/demoLedgerTypes';

/**
 * Delays form clearing / modal closing until the latest in-flight cloud
 * mutation has been explicitly confirmed by the server. When running locally
 * (pendingPromise === null), executes `onConfirmed` synchronously.
 */
export function runAfterServerConfirmation(
  pendingPromise: Promise<CloudMutationOutcome> | null,
  onConfirmed: () => void,
  onRejected?: (message: string) => void
): void {
  if (pendingPromise === null) {
    onConfirmed();
    return;
  }

  void pendingPromise.then(
    (outcome) => {
      if (outcome.confirmed) {
        onConfirmed();
        return;
      }
      onRejected?.(outcome.message);
    },
    (err: unknown) => {
      const fallback =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'Gagal memastikan penyimpanan ke server. Periksa koneksi lalu coba lagi.';
      onRejected?.(fallback);
    }
  );
}
