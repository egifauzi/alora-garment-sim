export const SPLASH_EXTRA_EXIT_STYLES = `
@keyframes aloraExitVelvetBloom {
  from { transform: scale(0.001); }
  to { transform: scale(2.55); }
}
@keyframes aloraExitVelvetBokeh {
  0% { transform: scale(0.02); opacity: 0; }
  20% { opacity: 0.9; }
  76% { opacity: 0.52; }
  100% { transform: scale(2.45); opacity: 0; }
}
@keyframes aloraExitVelvetVeilFade {
  0%, 78% { opacity: 1; }
  100% { opacity: 0; }
}
@keyframes aloraExitHeaderSeamDraw {
  0% { stroke-dashoffset: 100; opacity: 0.9; }
  31.4% { stroke-dashoffset: 0; opacity: 1; }
  80% { stroke-dashoffset: 0; opacity: 0.78; }
  100% { stroke-dashoffset: 0; opacity: 0; }
}
@keyframes aloraExitHeaderSeamBody {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(0, 104%, 0); }
}
@keyframes aloraExitHeaderSeamVeil {
  0% { opacity: 0; }
  100% { opacity: 1; }
}
.alora-exit-velvet-cutout {
  transform-origin: 200px 130px;
  will-change: transform;
  animation: aloraExitVelvetBloom 700ms cubic-bezier(0.76, 0, 0.24, 1) forwards;
}
.alora-exit-velvet-bokeh {
  transform-origin: 200px 130px;
  will-change: transform, opacity;
  animation: aloraExitVelvetBokeh 700ms cubic-bezier(0.76, 0, 0.24, 1) forwards;
}
.alora-exit-velvet-veil {
  will-change: opacity;
  animation: aloraExitVelvetVeilFade 700ms ease-out forwards;
}
.alora-exit-header-seam-line {
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
  will-change: stroke-dashoffset, opacity;
  animation: aloraExitHeaderSeamDraw 700ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.alora-exit-header-seam-body-active {
  will-change: transform;
  animation: aloraExitHeaderSeamBody 480ms cubic-bezier(0.76, 0, 0.24, 1) 220ms both;
}
.alora-exit-header-seam-veil {
  will-change: opacity;
  animation: aloraExitHeaderSeamVeil 160ms ease-out 180ms both;
}
`;
