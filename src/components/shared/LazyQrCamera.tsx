import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Scanner, setZXingModuleOverrides } from '@yudiel/react-qr-scanner';
import zxingReaderWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import {
  classifyCameraError, type CameraErrorContext, type CameraErrorInfo,
} from '../../utils/cameraErrorHelper';

setZXingModuleOverrides({
  locateFile: (path: string) => (path.endsWith('.wasm') ? zxingReaderWasmUrl : path),
});

// Explicit undefined overrides react-qr-scanner's defaultConstraints (which enforce min: 640).
const CONSTRAINT_LADDER: readonly MediaTrackConstraints[] = [
  { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
  { facingMode: { ideal: 'environment' }, width: undefined, height: undefined },
  { facingMode: undefined, width: undefined, height: undefined },
];

export interface LazyQrCameraProps {
  onDetected?: (rawValue: string) => void;
  onScan?: (rawValue: string) => void;
  onCameraError?: (msg: string, info?: CameraErrorInfo) => void;
  onError?: (err: unknown, info: CameraErrorInfo) => void;
  paused?: boolean;
  allowMultiple?: boolean;
  scanDelay?: number;
}

function getBrowserCameraContext(): CameraErrorContext {
  const hasNav = typeof navigator !== 'undefined';
  const hasWin = typeof window !== 'undefined';
  const navStandalone = hasNav ? (navigator as Navigator & { standalone?: boolean }).standalone : false;
  const isStandalone = Boolean(
    navStandalone || (hasWin && typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches),
  );
  return {
    isSecureContext: hasWin ? window.isSecureContext : true,
    hasMediaDevices: hasNav && typeof navigator.mediaDevices?.getUserMedia === 'function',
    userAgent: hasNav ? navigator.userAgent : '',
    isStandalone,
  };
}

function getPreflightError(): CameraErrorInfo | null {
  const ctx = getBrowserCameraContext();
  return ctx.isSecureContext === false || ctx.hasMediaDevices === false
    ? classifyCameraError(null, ctx)
    : null;
}

const LazyQrCamera: React.FC<LazyQrCameraProps> = ({
  onDetected, onScan, onCameraError, onError, paused = false, allowMultiple = true, scanDelay = 650,
}) => {
  const [constraintStep, setConstraintStep] = useState(0);
  const [retryNonce, setRetryNonce] = useState(0);
  const [errorInfo, setErrorInfo] = useState<CameraErrorInfo | null>(() => getPreflightError());
  const notifiedRef = useRef(false);

  const notifyError = useCallback(
    (err: unknown, info: CameraErrorInfo) => {
      onCameraError?.(info.message, info);
      onError?.(err, info);
    },
    [onCameraError, onError],
  );

  useEffect(() => {
    if (errorInfo && !notifiedRef.current) {
      notifiedRef.current = true;
      notifyError(errorInfo, errorInfo);
    }
  }, [errorInfo, notifyError]);

  const handleScannerError = useCallback(
    (err: unknown) => {
      const info = classifyCameraError(err, getBrowserCameraContext());
      if (info.kind === 'overconstrained' && constraintStep < CONSTRAINT_LADDER.length - 1) {
        setConstraintStep((prev) => prev + 1);
        setRetryNonce((prev) => prev + 1);
        return;
      }
      notifiedRef.current = true;
      setErrorInfo(info);
      notifyError(err, info);
    },
    [constraintStep, notifyError],
  );

  const handleRetry = () => {
    const preflight = getPreflightError();
    if (preflight) {
      setErrorInfo(preflight);
      notifyError(preflight, preflight);
      return;
    }
    notifiedRef.current = false;
    setErrorInfo(null);
    setConstraintStep(0);
    setRetryNonce((prev) => prev + 1);
  };

  if (errorInfo) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3.5 text-xs text-alora-danger-ink"
      >
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="font-semibold text-[#14171A]">{errorInfo.title}</p>
            <p className="leading-relaxed text-alora-danger-ink">{errorInfo.message}</p>
            {errorInfo.steps.length > 0 ? (
              <ul className="list-disc space-y-1 pl-4 text-[#334155]">
                {errorInfo.steps.map((step) => <li key={step}>{step}</li>)}
              </ul>
            ) : null}
            {errorInfo.canRetry ? (
              <button
                type="button"
                onClick={handleRetry}
                className="mt-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-alora-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Coba Lagi Kamera
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-alora-border-strong bg-black">
      <Scanner
        key={`${constraintStep}-${retryNonce}`}
        formats={['qr_code']}
        constraints={CONSTRAINT_LADDER[constraintStep]}
        startTimeoutMs={10000}
        paused={paused}
        allowMultiple={allowMultiple}
        scanDelay={scanDelay}
        sound={false}
        onScan={(codes) => {
          const first = codes[0]?.rawValue;
          if (first) { onDetected?.(first); onScan?.(first); }
        }}
        onError={handleScannerError}
        styles={{ container: { width: '100%', maxHeight: '260px' } }}
      />
    </div>
  );
};

export default LazyQrCamera;
