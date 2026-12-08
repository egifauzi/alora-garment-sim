export const SPLASH_EXTRA_EXIT_STYLES = `
@keyframes aloraExitSeamHemReveal {
  0%, 24% { opacity: 0; }
  36%, 100% { opacity: 1; }
}
@keyframes aloraExitBiasCutSweep {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(66%, 0, 0); }
}
@keyframes aloraExitAtelierPleat {
  0% { transform: scaleX(1); opacity: 1; }
  88% { opacity: 1; }
  100% { transform: scaleX(0); opacity: 0; }
}
@keyframes aloraExitLoomLeft {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(-104%, 0, 0); }
}
@keyframes aloraExitLoomRight {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(104%, 0, 0); }
}
@keyframes aloraExitCoutureArchBloom {
  from { transform: scale(0.05); }
  to { transform: scale(3.2); }
}
@keyframes aloraExitCoutureArchRim {
  0% { transform: scale(0.05); opacity: 0; }
  14% { opacity: 0.96; }
  82% { opacity: 0.68; }
  100% { transform: scale(3.2); opacity: 0; }
}
@keyframes aloraExitCoutureVeilFade {
  0%, 78% { opacity: 1; }
  100% { opacity: 0; }
}
.alora-exit-seam-hem-reveal {
  will-change: opacity;
  animation: aloraExitSeamHemReveal 650ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.alora-exit-bias-cut-active {
  will-change: transform;
  animation: aloraExitBiasCutSweep 650ms cubic-bezier(0.76, 0, 0.24, 1) forwards;
}
.alora-exit-pleat-active {
  transform-origin: right center;
  will-change: transform, opacity;
  animation: aloraExitAtelierPleat 482ms cubic-bezier(0.76, 0, 0.24, 1) both;
}
.alora-exit-loom-left-active {
  will-change: transform;
  animation: aloraExitLoomLeft 560ms cubic-bezier(0.76, 0, 0.24, 1) both;
}
.alora-exit-loom-right-active {
  will-change: transform;
  animation: aloraExitLoomRight 560ms cubic-bezier(0.76, 0, 0.24, 1) both;
}
.alora-exit-couture-arch-cutout {
  transform-origin: 200px 130px;
  will-change: transform;
  animation: aloraExitCoutureArchBloom 650ms cubic-bezier(0.76, 0, 0.24, 1) forwards;
}
.alora-exit-couture-arch-rim {
  transform-origin: 200px 130px;
  will-change: transform, opacity;
  animation: aloraExitCoutureArchRim 650ms cubic-bezier(0.76, 0, 0.24, 1) forwards;
}
.alora-exit-couture-veil {
  will-change: opacity;
  animation: aloraExitCoutureVeilFade 650ms ease-out forwards;
}
`;
