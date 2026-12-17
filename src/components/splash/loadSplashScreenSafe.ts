import type React from 'react';
import { useEffect } from 'react';

type SplashModule = typeof import('./AloraSplashScreen');

const SplashChunkFallback: React.FC<{ onComplete?: () => void }> = ({ onComplete }) => {
  useEffect(() => {
    onComplete?.();
  }, [onComplete]);
  return null;
};

export function loadSplashScreenSafe(): Promise<{ default: SplashModule['default'] }> {
  return import('./AloraSplashScreen').catch((err: unknown) => {
    console.error('[AloraSplash] Gagal memuat modul splash:', err);
    return { default: SplashChunkFallback as unknown as SplashModule['default'] };
  });
}
