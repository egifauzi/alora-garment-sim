export const SPLASH_CHOREOGRAPHY_STYLES = `
@keyframes aloraSplashEmblemGlide {
  from {
    transform: translate3d(
      var(--alora-splash-center-shift, clamp(6.25rem, 18vw, 11.5rem)),
      0,
      0
    ) scale(1.12);
  }
  to {
    transform: translate3d(0, 0, 0) scale(1);
  }
}
@keyframes aloraSplashDividerReveal {
  from {
    opacity: 0;
    transform: scaleY(0.15);
  }
  to {
    opacity: 1;
    transform: scaleY(1);
  }
}
@keyframes aloraSplashWordmarkReveal {
  from {
    opacity: 0;
    transform: translate3d(-16px, 0, 0);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes aloraSplashWordmarkShimmer {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: 0% 0;
  }
}
@keyframes aloraSplashSubtitleReveal {
  from {
    opacity: 0;
    transform: translate3d(-10px, 0, 0);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes aloraSplashSpinnerSpin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
.alora-splash-emblem-shift {
  transform-origin: center;
  will-change: transform;
  animation: aloraSplashEmblemGlide 850ms cubic-bezier(0.22, 1, 0.36, 1) 1500ms both;
}
.alora-splash-divider {
  transform-origin: center;
  will-change: transform, opacity;
  animation: aloraSplashDividerReveal 560ms cubic-bezier(0.22, 1, 0.36, 1) 1720ms both;
}
.alora-splash-wordmark {
  color: #F5EFE6;
  will-change: transform, opacity;
  animation: aloraSplashWordmarkReveal 780ms cubic-bezier(0.22, 1, 0.36, 1) 1780ms both;
}
@supports ((-webkit-background-clip: text) or (background-clip: text)) {
  .alora-splash-wordmark {
    background-image: linear-gradient(
      112deg,
      #F5EFE6 0%,
      #F5EFE6 36%,
      #FFF2D1 48%,
      #D4AF7A 54%,
      #F5EFE6 64%,
      #F5EFE6 100%
    );
    background-size: 260% 100%;
    background-position: 100% 0;
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    animation:
      aloraSplashWordmarkReveal 780ms cubic-bezier(0.22, 1, 0.36, 1) 1780ms both,
      aloraSplashWordmarkShimmer 950ms cubic-bezier(0.42, 0, 0.58, 1) 2520ms 1 forwards;
  }
}
.alora-splash-subtitle {
  will-change: transform, opacity;
  animation: aloraSplashSubtitleReveal 580ms cubic-bezier(0.22, 1, 0.36, 1) 2050ms both;
}
.alora-splash-spinner {
  will-change: transform;
  animation: aloraSplashSpinnerSpin 1100ms linear infinite;
}
.alora-splash-exit-curtain {
  transition-property: transform, opacity;
  transition-duration: 550ms;
  transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
}
.alora-splash-exit-reduced {
  transition-property: opacity;
  transition-duration: 220ms;
  transition-timing-function: ease-out;
}
.alora-splash-reduced .alora-splash-emblem-shift,
.alora-splash-reduced .alora-splash-divider,
.alora-splash-reduced .alora-splash-wordmark,
.alora-splash-reduced .alora-splash-subtitle,
.alora-splash-reduced .alora-splash-spinner {
  animation: none !important;
  opacity: 1 !important;
  transform: none !important;
}
.alora-splash-reduced .alora-splash-wordmark {
  background-image: none !important;
  color: #F5EFE6 !important;
}
@media (prefers-reduced-motion: reduce) {
  .alora-splash-emblem-shift,
  .alora-splash-divider,
  .alora-splash-wordmark,
  .alora-splash-subtitle,
  .alora-splash-spinner {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
  .alora-splash-wordmark {
    background-image: none !important;
    color: #F5EFE6 !important;
  }
}
`;
