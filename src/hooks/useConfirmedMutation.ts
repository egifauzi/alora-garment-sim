import { useCallback, useEffect, useRef, useState } from 'react';
import { useOptionalAloraStore } from '../store/useAloraStore';

export type AfterServerConfirmFn = (
  onConfirmed: () => void,
  onRejected?: (message: string) => void,
) => void;

export interface ConfirmedMutationOptions<TRes extends { ok: boolean; message: string }> {
  mutate: () => TRes;
  onConfirmed: (res: TRes) => void;
  onRejected?: (message: string) => void;
}

export interface UseConfirmedMutationReturn {
  isSubmitting: boolean;
  submitError: string | null;
  clearSubmitError: () => void;
  runConfirmedMutation: <TRes extends { ok: boolean; message: string }>(
    opts: ConfirmedMutationOptions<TRes>,
  ) => boolean;
}

export function useConfirmedMutation(
  externalAfterConfirm?: AfterServerConfirmFn,
): UseConfirmedMutationReturn {
  const optionalStore = useOptionalAloraStore();
  const afterConfirmRef = useRef<AfterServerConfirmFn | undefined>(
    externalAfterConfirm ?? optionalStore?.afterServerConfirm,
  );
  afterConfirmRef.current = externalAfterConfirm ?? optionalStore?.afterServerConfirm;

  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const clearSubmitError = useCallback(() => setSubmitError(null), []);

  const runConfirmedMutation = useCallback(
    <TRes extends { ok: boolean; message: string }>(opts: ConfirmedMutationOptions<TRes>): boolean => {
      if (busyRef.current) return false;
      setSubmitError(null);
      const res = opts.mutate();

      if (!res.ok) {
        if (mountedRef.current) setSubmitError(res.message);
        opts.onRejected?.(res.message);
        return false;
      }

      busyRef.current = true;
      if (mountedRef.current) setIsSubmitting(true);

      const confirmGate = afterConfirmRef.current;
      if (confirmGate) {
        try {
          confirmGate(
            () => {
              busyRef.current = false;
              if (mountedRef.current) {
                setIsSubmitting(false);
                setSubmitError(null);
              }
              opts.onConfirmed(res);
            },
            (errMsg) => {
              busyRef.current = false;
              if (mountedRef.current) {
                setIsSubmitting(false);
                setSubmitError(errMsg);
              }
              opts.onRejected?.(errMsg);
            },
          );
        } catch (err) {
          busyRef.current = false;
          if (mountedRef.current) setIsSubmitting(false);
          throw err;
        }
      } else {
        busyRef.current = false;
        if (mountedRef.current) setIsSubmitting(false);
        opts.onConfirmed(res);
      }

      return true;
    },
    [],
  );

  return { isSubmitting, submitError, clearSubmitError, runConfirmedMutation };
}
