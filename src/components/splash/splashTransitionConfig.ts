import { useSyncExternalStore } from 'react';

export type SplashTransitionEffect =
  | 'navy_morph'
  | 'navy_morph_logo'
  | 'fabric'
  | 'thread_seam'
  | 'liquid'
  | 'gentle_zoom'
  | 'bias_cut'
  | 'atelier_pleats'
  | 'golden_loom'
  | 'couture_arch';

export interface SplashTransitionOption {
  readonly id: SplashTransitionEffect;
  readonly label: string;
  readonly description: string;
  readonly isDefault?: boolean;
}

export const SPLASH_TRANSITION_STORAGE_KEY = 'alora_dev_splash_effect';
export const DEFAULT_SPLASH_TRANSITION_EFFECT: SplashTransitionEffect = 'navy_morph';

export const SPLASH_TRANSITION_OPTIONS: readonly SplashTransitionOption[] = [
  {
    id: 'navy_morph',
    label: 'Morph ke Top Bar',
    description: 'Bidang navy mengerut mulus tepat ke Top Bar',
    isDefault: true,
  },
  {
    id: 'navy_morph_logo',
    label: 'Morph + Logo Menyatu',
    description: 'Bidang navy mengerut sambil emblem menyatu mulus ke Top Bar',
  },
  {
    id: 'fabric',
    label: 'Kain Sutra & Benang',
    description: 'Tirai sutra navy menyapu turun dengan tepi benang emas',
  },
  {
    id: 'thread_seam',
    label: 'Belahan Jahitan Emas',
    description: 'Jahitan emas membelah kain ke Top Bar & ke bawah',
  },
  {
    id: 'liquid',
    label: 'Sutra Cair / Liquid',
    description: 'Bukaan cair organik berbingkai emas dari emblem',
  },
  {
    id: 'gentle_zoom',
    label: 'Zoom Halus',
    description: 'Perbesaran halus 1.04x dengan disolusi elegan',
  },
  {
    id: 'bias_cut',
    label: 'Sapuan Bias-Cut Jarum',
    description: 'Sapuan diagonal satin 60 derajat bertepi benang sampanye emas',
  },
  {
    id: 'atelier_pleats',
    label: 'Lipatan Plisket Atelier',
    description: 'Tujuh lipatan plisket navy terlipat berurutan beraksen emas',
  },
  {
    id: 'golden_loom',
    label: 'Tenunan Benang Emas',
    description: 'Tiga jalur kain tenun sutra terbelah selang-seling ke samping',
  },
  {
    id: 'couture_arch',
    label: 'Gerbang Busur Butik',
    description: 'Bukaan gerbang busur butik geometris berbingkai emas ganda',
  },
] as const;

const VALID_EFFECTS = new Set<SplashTransitionEffect>(
  SPLASH_TRANSITION_OPTIONS.map((option) => option.id)
);

export function isSplashTransitionEffect(value: unknown): value is SplashTransitionEffect {
  return typeof value === 'string' && VALID_EFFECTS.has(value as SplashTransitionEffect);
}

let cachedEffect: SplashTransitionEffect | null = null;
const listeners = new Set<() => void>();

function readStoredEffect(): SplashTransitionEffect {
  if (typeof window === 'undefined') return DEFAULT_SPLASH_TRANSITION_EFFECT;
  try {
    const raw = window.sessionStorage.getItem(SPLASH_TRANSITION_STORAGE_KEY);
    if (isSplashTransitionEffect(raw)) return raw;
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return DEFAULT_SPLASH_TRANSITION_EFFECT;
}

export function getSplashTransitionEffect(): SplashTransitionEffect {
  if (cachedEffect === null) {
    cachedEffect = readStoredEffect();
  }
  return cachedEffect;
}

export function setSplashTransitionEffect(effect: SplashTransitionEffect): void {
  const next: SplashTransitionEffect = isSplashTransitionEffect(effect)
    ? effect
    : DEFAULT_SPLASH_TRANSITION_EFFECT;
  cachedEffect = next;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(SPLASH_TRANSITION_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors in restricted environments.
    }
  }
  listeners.forEach((listener) => listener());
}

export function subscribeSplashTransitionEffect(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSplashTransitionEffect(): SplashTransitionEffect {
  return useSyncExternalStore(
    subscribeSplashTransitionEffect,
    getSplashTransitionEffect,
    () => DEFAULT_SPLASH_TRANSITION_EFFECT
  );
}

export function measureTopBarNavyHeight(): number {
  if (typeof document === 'undefined') return 0;
  const target =
    document.querySelector('[data-alora-topbar-navy]') ??
    document.querySelector('header.alora-vt-header > div');
  if (!target) return 0;
  const height = target.getBoundingClientRect().height;
  return Number.isFinite(height) && height > 0 ? Math.round(height) : 0;
}

export interface EmblemHandoffRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface EmblemHandoffTransform {
  readonly dx: number;
  readonly dy: number;
  readonly scale: number;
}

export function computeEmblemHandoffTransform(
  fromRect: EmblemHandoffRect | null | undefined,
  toRect: EmblemHandoffRect | null | undefined
): EmblemHandoffTransform | null {
  if (!fromRect || !toRect) return null;
  const nums = [
    fromRect.left, fromRect.top, fromRect.width, fromRect.height,
    toRect.left, toRect.top, toRect.width, toRect.height,
  ];
  if (!nums.every(Number.isFinite) || fromRect.width <= 0 || toRect.width <= 0) return null;
  const scale = toRect.width / fromRect.width;
  if (!Number.isFinite(scale) || scale <= 0) return null;
  return { dx: toRect.left - fromRect.left, dy: toRect.top - fromRect.top, scale };
}
