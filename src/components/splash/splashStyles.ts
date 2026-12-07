export const SPLASH_CHOREOGRAPHY_STYLES = `
@keyframes aloraSplashWordmarkReveal {
  from {
    opacity: 0;
    transform: translate3d(0, 8px, 0);
    letter-spacing: 0.28em;
  }
  to {
    opacity: 1;
    transform: none;
    letter-spacing: 0.22em;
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
@keyframes aloraSplashDividerReveal {
  from {
    opacity: 0;
    transform: scaleX(0.45);
  }
  to {
    opacity: 1;
    transform: scaleX(1);
  }
}
@keyframes aloraSplashSubtitleReveal {
  from {
    opacity: 0;
    transform: translate3d(0, 4px, 0);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.alora-splash-wordmark {
  letter-spacing: 0.22em;
  color: #F5EFE6;
  animation: aloraSplashWordmarkReveal 740ms cubic-bezier(0.22, 1, 0.36, 1) 820ms both;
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
      aloraSplashWordmarkReveal 740ms cubic-bezier(0.22, 1, 0.36, 1) 820ms both,
      aloraSplashWordmarkShimmer 900ms cubic-bezier(0.42, 0, 0.58, 1) 1720ms 1 forwards;
  }
}
.alora-splash-divider {
  transform-origin: center;
  animation: aloraSplashDividerReveal 580ms cubic-bezier(0.22, 1, 0.36, 1) 1180ms both;
}
.alora-splash-subtitle {
  animation: aloraSplashSubtitleReveal 580ms cubic-bezier(0.22, 1, 0.36, 1) 1180ms both;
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
@media (prefers-reduced-motion: reduce) {
  .alora-splash-wordmark,
  .alora-splash-divider,
  .alora-splash-subtitle {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
  .alora-splash-wordmark {
    letter-spacing: 0.22em !important;
    background-image: none !important;
    color: #F5EFE6 !important;
  }
}
`;
