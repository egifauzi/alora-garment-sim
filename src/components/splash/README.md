# Alora Garment Reusable 3D Splash Screen (`src/components/splash`)

Standalone WebGL Three.js intro featuring a procedural 3D silk cloth wave on Alora Deep Navy (`#0B1D3A`) and an extruded brushed-gold Alora Garment monogram with animated specular light sweep and graceful SVG fallback.

## Copy-Paste Reuse (AI Automation Webapp / Company Profile)
1. Install dependencies in the target React + Vite project:
   ```bash
   npm install three
   npm install -D @types/three
   ```
2. Copy the `src/components/splash/` folder and `src/components/brand/AloraLogo.tsx`.
3. Ensure `Cormorant Garamond` and `JetBrains Mono` fonts + `#0B1D3A` / `#D4AF7A` tokens are loaded.
4. Lazy-mount in your root `App.tsx`:
   ```tsx
   const AloraSplashScreen = React.lazy(() => import('./components/splash/AloraSplashScreen'));

   <Suspense fallback={null}>
     <AloraSplashScreen
       subtitle="AI PRODUCT MODELLING STUDIO"
       oncePerSession
       durationMs={2400}
     />
   </Suspense>
   ```
