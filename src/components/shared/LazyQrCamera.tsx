import React from 'react';
import { Scanner } from '@yudiel/react-qr-scanner';

export interface LazyQrCameraProps {
  onDetected: (rawValue: string) => void;
  onCameraError?: (msg: string) => void;
}

const LazyQrCamera: React.FC<LazyQrCameraProps> = ({ onDetected, onCameraError }) => {
  return (
    <div className="overflow-hidden rounded-md border border-slate-300 bg-black">
      <Scanner
        formats={['qr_code']}
        allowMultiple={true}
        scanDelay={650}
        sound={false}
        onScan={(codes) => {
          const first = codes[0]?.rawValue;
          if (first) onDetected(first);
        }}
        onError={(err) => {
          onCameraError?.(err instanceof Error ? err.message : 'Kamera tidak dapat diakses.');
        }}
        styles={{
          container: { width: '100%', maxHeight: '260px' },
        }}
      />
    </div>
  );
};

export default LazyQrCamera;
