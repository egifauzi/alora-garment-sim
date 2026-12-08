import { SPLASH_EXTRA_EXIT_STYLES } from './splashExitKeyframes';

export const SPLASH_CHOREOGRAPHY_STYLES = `
@keyframes aloraSplashEmblemGlide {
  from { transform: translate3d(var(--alora-splash-center-shift, clamp(5.25rem, 16vw, 10.5rem)), 0, 0) scale(1.1); }
  to { transform: translate3d(0, 0, 0) scale(1); }
}
@keyframes aloraSplashDividerStroke {
  0% { stroke-dashoffset: 100; opacity: 0; }
  18% { opacity: 1; }
  100% { stroke-dashoffset: 0; opacity: 1; }
}
@keyframes aloraSplashMaskLineReveal {
  from { opacity: 0; transform: translate3d(-22%, 4px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes aloraSplashWordmarkShimmer {
  from { background-position: 100% 0; }
  to { background-position: 0% 0; }
}
@keyframes aloraSplashLoaderEnter {
  from { opacity: 0; transform: translate3d(0, 4px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes aloraSplashThreadFlow {
  from { transform: translate(-72px, 0); }
  to { transform: translate(0, 0); }
}
@keyframes aloraSplashThreadBreath {
  from { transform: scaleY(0.88); }
  to { transform: scaleY(1.1); }
}
@keyframes aloraSplashTapHintEnter {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes aloraSplashContentFadeOut {
  from { opacity: 1; transform: translate3d(0, 0, 0); }
  to { opacity: 0; transform: translate3d(0, -6px, 0); }
}
@keyframes aloraExitTopCapFade {
  0%, 74% { opacity: 1; }
  100% { opacity: 0; }
}
@keyframes aloraExitFabricSweep {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(3%, 118%, 0); }
}
@keyframes aloraExitLiquidBloom {
  from { transform: scale(0.01); }
  to { transform: scale(2.15); }
}
@keyframes aloraExitLiquidRim {
  0% { transform: scale(0.01); opacity: 0; }
  16% { opacity: 0.95; }
  82% { opacity: 0.65; }
  100% { transform: scale(2.15); opacity: 0; }
}
@keyframes aloraExitLiquidVeilFade {
  0%, 76% { opacity: 1; }
  100% { opacity: 0; }
}
@keyframes aloraExitNavyMorph {
  from { transform: scaleY(1); }
  to { transform: scaleY(0); }
}
.alora-splash-emblem-shift {
  transform-origin: center;
  will-change: transform;
  animation: aloraSplashEmblemGlide 900ms cubic-bezier(0.76, 0, 0.24, 1) 1900ms both;
}
.alora-splash-wavy-divider-path {
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
  animation: aloraSplashDividerStroke 560ms cubic-bezier(0.16, 1, 0.3, 1) 2220ms both;
}
.alora-splash-wavy-divider-filament {
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
  animation: aloraSplashDividerStroke 620ms cubic-bezier(0.16, 1, 0.3, 1) 2280ms both;
}
.alora-splash-line-alora {
  color: #F5EFE6;
  will-change: transform, opacity;
  animation: aloraSplashMaskLineReveal 860ms cubic-bezier(0.16, 1, 0.3, 1) 2440ms both;
}
.alora-splash-line-garment {
  color: #F5EFE6;
  will-change: transform, opacity;
  animation: aloraSplashMaskLineReveal 840ms cubic-bezier(0.16, 1, 0.3, 1) 2545ms both;
}
.alora-splash-line-subtitle {
  will-change: transform, opacity;
  animation: aloraSplashMaskLineReveal 800ms cubic-bezier(0.16, 1, 0.3, 1) 2680ms both;
}
@supports ((-webkit-background-clip: text) or (background-clip: text)) {
  .alora-splash-line-alora,
  .alora-splash-line-garment {
    background-image: linear-gradient(112deg, #F5EFE6 0%, #F5EFE6 36%, #FFF2D1 48%, #D4AF7A 54%, #F5EFE6 64%, #F5EFE6 100%);
    background-size: 260% 100%;
    background-position: 100% 0;
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .alora-splash-line-alora {
    animation:
      aloraSplashMaskLineReveal 860ms cubic-bezier(0.16, 1, 0.3, 1) 2440ms both,
      aloraSplashWordmarkShimmer 950ms cubic-bezier(0.42, 0, 0.58, 1) 3180ms 1 forwards;
  }
  .alora-splash-line-garment {
    animation:
      aloraSplashMaskLineReveal 840ms cubic-bezier(0.16, 1, 0.3, 1) 2545ms both,
      aloraSplashWordmarkShimmer 950ms cubic-bezier(0.42, 0, 0.58, 1) 3220ms 1 forwards;
  }
}
.alora-splash-loader-enter {
  will-change: transform, opacity;
  animation: aloraSplashLoaderEnter 480ms ease-out 520ms both;
}
.alora-splash-thread-flow {
  will-change: transform;
  animation: aloraSplashThreadFlow 1800ms linear infinite;
}
.alora-splash-thread-breath {
  transform-origin: 108px 9px;
  will-change: transform;
  animation: aloraSplashThreadBreath 1350ms cubic-bezier(0.45, 0, 0.55, 1) infinite alternate;
}
.alora-splash-tap-hint-enter {
  will-change: opacity;
  animation: aloraSplashTapHintEnter 600ms cubic-bezier(0.16, 1, 0.3, 1) 750ms both;
}
.alora-splash-content-exit {
  will-change: transform, opacity;
  animation: aloraSplashContentFadeOut 240ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.alora-exit-topcap-active {
  will-change: opacity;
  animation: aloraExitTopCapFade 700ms ease-out forwards;
}
.alora-exit-fabric-active {
  will-change: transform;
  animation: aloraExitFabricSweep 700ms cubic-bezier(0.76, 0, 0.24, 1) forwards;
}
.alora-exit-liquid-cutout {
  transform-origin: 160px 130px;
  will-change: transform;
  animation: aloraExitLiquidBloom 700ms cubic-bezier(0.76, 0, 0.24, 1) forwards;
}
.alora-exit-liquid-rim {
  transform-origin: 160px 130px;
  will-change: transform, opacity;
  animation: aloraExitLiquidRim 700ms cubic-bezier(0.76, 0, 0.24, 1) forwards;
}
.alora-exit-liquid-veil {
  animation: aloraExitLiquidVeilFade 700ms ease-out forwards;
}
.alora-exit-navy-morph-active {
  transform-origin: top center;
  will-change: transform;
  animation: aloraExitNavyMorph 700ms cubic-bezier(0.76, 0, 0.24, 1) forwards;
}
.alora-splash-exit-reduced {
  transition-property: opacity;
  transition-duration: 220ms;
  transition-timing-function: ease-out;
}
.alora-splash-reduced .alora-splash-emblem-shift,
.alora-splash-reduced .alora-splash-line-alora,
.alora-splash-reduced .alora-splash-line-garment,
.alora-splash-reduced .alora-splash-line-subtitle,
.alora-splash-reduced .alora-splash-loader-enter,
.alora-splash-reduced .alora-splash-thread-flow,
.alora-splash-reduced .alora-splash-thread-breath {
  animation: none !important;
  opacity: 1 !important;
  transform: none !important;
}
.alora-splash-reduced .alora-splash-tap-hint-enter {
  animation: none !important;
  opacity: 1 !important;
}
.alora-splash-reduced .alora-splash-wavy-divider-path,
.alora-splash-reduced .alora-splash-wavy-divider-filament {
  animation: none !important;
  stroke-dashoffset: 0 !important;
  opacity: 1 !important;
}
.alora-splash-reduced .alora-splash-line-alora,
.alora-splash-reduced .alora-splash-line-garment {
  background-image: none !important;
  color: #F5EFE6 !important;
}
@media (prefers-reduced-motion: reduce) {
  .alora-splash-emblem-shift,
  .alora-splash-line-alora,
  .alora-splash-line-garment,
  .alora-splash-line-subtitle,
  .alora-splash-loader-enter,
  .alora-splash-thread-flow,
  .alora-splash-thread-breath {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
  .alora-splash-tap-hint-enter {
    animation: none !important;
    opacity: 1 !important;
  }
  .alora-splash-wavy-divider-path,
  .alora-splash-wavy-divider-filament {
    animation: none !important;
    stroke-dashoffset: 0 !important;
    opacity: 1 !important;
  }
  .alora-splash-line-alora,
  .alora-splash-line-garment {
    background-image: none !important;
    color: #F5EFE6 !important;
  }
}
` + SPLASH_EXTRA_EXIT_STYLES;
