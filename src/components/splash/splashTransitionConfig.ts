import { useSyncExternalStore } from 'react';

export type SplashTransitionEffect =
  | 'navy_morph'
  | 'navy_morph_logo'
  | 'atelier_symphony'
  | 'bowed_silk'
  | 'bowed_silk_logo'
  | 'velvet_luma'
  | 'header_seam'
  | 'liquid'
  | 'fabric';

export type SplashDestinationContext = 'app' | 'login';

export interface SplashTransitionOption {
  readonly id: SplashTransitionEffect;
  readonly label: string;
  readonly description: string;
  readonly isDefault?: boolean;
}

export const SETTLED_FRAME = 122;
export const LOTTIE_PLAYBACK_SPEED = 1.1;
export const DEFAULT_SPLASH_DURATION_MS = 5250;
export const SPLASH_EXIT_DURATION_MS = 700;
export const BOWED_SILK_EXIT_DURATION_MS = 1150;
export const BOWED_SILK_EXIT_EASING = 'cubic-bezier(0.45, 0.02, 0.16, 1)';
export const STANDARD_EXIT_EASING = 'cubic-bezier(0.76, 0, 0.24, 1)';
export const REDUCED_MOTION_SPLASH_DURATION_MS = 1400;
export const REDUCED_MOTION_EXIT_DURATION_MS = 220;

export const SPLASH_LOCKUP_TIMING = {
  emblemGlideDelayMs: 1900, emblemGlideDurationMs: 900,
  dividerDelayMs: 2220, dividerDurationMs: 560,
  aloraDelayMs: 2440, aloraDurationMs: 860,
  garmentDelayMs: 2545, garmentDurationMs: 840,
  subtitleDelayMs: 2680, subtitleDurationMs: 800,
  shimmerDelayMs: 3180, shimmerDurationMs: 950,
} as const;

export const SPLASH_TRANSITION_STORAGE_KEY = 'alora_dev_splash_effect';
export const DEFAULT_SPLASH_TRANSITION_EFFECT: SplashTransitionEffect = 'bowed_silk_logo';

export const SPLASH_TRANSITION_OPTIONS: readonly SplashTransitionOption[] = [
  { id: 'bowed_silk_logo', label: 'Busur Sutra + Logo', description: 'Selubung sutra melengkung ke header sambil emblem menyatu mulus', isDefault: true },
  { id: 'bowed_silk', label: 'Busur Sutra ke Header', description: 'Selubung sutra navy melengkung anggun ke Top Bar bertepi emas' },
  { id: 'navy_morph', label: 'Morph ke Top Bar', description: 'Bidang navy mengerut mulus tepat ke Top Bar' },
  { id: 'navy_morph_logo', label: 'Morph + Logo Menyatu', description: 'Bidang navy mengerut sambil emblem menyatu mulus ke Top Bar' },
  { id: 'atelier_symphony', label: 'Simfoni Header Atelier', description: 'Morph navy, emblem menyatu ke Top Bar & tipografi header terbangun' },
  { id: 'velvet_luma', label: 'Kabut Beludru Luma', description: 'Disolusi luma beludru lembut dari tengah dengan aura emas hangat' },
  { id: 'header_seam', label: 'Kunci Jahitan Top Bar', description: 'Jahitan emas menyegel Top Bar lalu bidang navy meluncur turun' },
  { id: 'liquid', label: 'Sutra Cair / Liquid', description: 'Bukaan cair organik berbingkai emas dari emblem' },
  { id: 'fabric', label: 'Kain Sutra & Benang', description: 'Tirai sutra navy menyapu turun dengan tepi benang emas' },
] as const;

const VALID_EFFECTS = new Set<SplashTransitionEffect>(
  SPLASH_TRANSITION_OPTIONS.map((option) => option.id)
);

export function isSplashTransitionEffect(value: unknown): value is SplashTransitionEffect {
  return typeof value === 'string' && VALID_EFFECTS.has(value as SplashTransitionEffect);
}

export function isBowedSilkEffect(
  effect: SplashTransitionEffect
): effect is 'bowed_silk' | 'bowed_silk_logo' {
  return effect === 'bowed_silk' || effect === 'bowed_silk_logo';
}

export function getSplashExitDurationMs(
  effect: SplashTransitionEffect,
  reducedMotion: boolean
): number {
  if (reducedMotion) return REDUCED_MOTION_EXIT_DURATION_MS;
  return isBowedSilkEffect(effect) ? BOWED_SILK_EXIT_DURATION_MS : SPLASH_EXIT_DURATION_MS;
}

export function getSplashExitEasing(effect: SplashTransitionEffect): string {
  return isBowedSilkEffect(effect) ? BOWED_SILK_EXIT_EASING : STANDARD_EXIT_EASING;
}

export function shouldFlyEmblemForContext(
  effect: SplashTransitionEffect,
  destination: SplashDestinationContext
): boolean {
  if (effect === 'navy_morph_logo' || effect === 'bowed_silk_logo' || effect === 'atelier_symphony') {
    return true;
  }
  return effect === 'navy_morph' && destination === 'login';
}

export function getEmblemTargetSelector(destination: SplashDestinationContext): string {
  return destination === 'login'
    ? '[data-testid="login-brand-emblem"]'
    : '[data-testid="topbar-brand-emblem"]';
}

export function getTextStackTargetSelector(destination: SplashDestinationContext): string {
  return destination === 'login'
    ? '[data-testid="login-brand-text-stack"]'
    : '[data-testid="topbar-brand-text-stack"]';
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
  if (cachedEffect === null) cachedEffect = readStoredEffect();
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
  return () => { listeners.delete(listener); };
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

export interface AnchoredEmblemFlight {
  readonly fromDx: number;
  readonly fromDy: number;
  readonly fromScale: number;
  readonly toDx: number;
  readonly toDy: number;
  readonly toScale: number;
  readonly fromTransform: string;
  readonly toTransform: string;
}

export function computeAnchoredEmblemFlight(
  visualRect: EmblemHandoffRect | null | undefined,
  baseRect: EmblemHandoffRect | null | undefined,
  toRect: EmblemHandoffRect | null | undefined
): AnchoredEmblemFlight | null {
  if (!visualRect || !baseRect || !toRect) return null;
  const nums = [
    visualRect.left, visualRect.top, visualRect.width, visualRect.height,
    baseRect.left, baseRect.top, baseRect.width, baseRect.height,
    toRect.left, toRect.top, toRect.width, toRect.height,
  ];
  if (!nums.every(Number.isFinite) || visualRect.width <= 0 || baseRect.width <= 0 || toRect.width <= 0) {
    return null;
  }
  const fromDx = visualRect.left - baseRect.left;
  const fromDy = visualRect.top - baseRect.top;
  const fromScale = baseRect.width > 0 ? visualRect.width / baseRect.width : 1;
  const toDx = toRect.left - baseRect.left;
  const toDy = toRect.top - baseRect.top;
  const toScale = baseRect.width > 0 ? toRect.width / baseRect.width : 1;
  if (![fromDx, fromDy, fromScale, toDx, toDy, toScale].every(Number.isFinite) || fromScale <= 0 || toScale <= 0) {
    return null;
  }
  return {
    fromDx, fromDy, fromScale, toDx, toDy, toScale,
    fromTransform: `translate3d(${fromDx}px, ${fromDy}px, 0) scale(${fromScale})`,
    toTransform: `translate3d(${toDx}px, ${toDy}px, 0) scale(${toScale})`,
  };
}
