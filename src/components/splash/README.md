# Alora Garment Lottie Logo Reveal Splash Screen (`src/components/splash`)

Ringan, tajam di segala resolusi, dan ramah aksesibilitas: splash screen ini menggunakan animasi vektor Bodymovin/Lottie murni (`aloraLogoRevealLottie.json`, `< 18 KB`) yang dibangun langsung dari geometri resmi emblem `aloraEmblemPaths.ts` (`viewBox="0 0 120 120"`, diskalakan `3×` ke kanvas `360×360`).

## Arsitektur Animasi (`aloraLogoRevealLottie.json` v2)
- **Format**: Bodymovin `5.9.6`, `60 fps`, `0..126` frame (`2.1s`), kanvas `360×360`, 100% vector shape layers (`assets: []`) tanpa raster, tanpa ornamen tambahan di luar clearspace logo resmi, dan tanpa efek berat.
- **Palet Resmi**: Deep Navy `#0B1D3A`, Metallic Gold (`#FFF2D1 → #D4AF7A → #B5895A → #8A6136`), Twin Cream Silk (`#FFFDF7 → #F4E8D1` & `#DFC496`).
- **Teknik Tunggal Kohesif — Staggered Build-On**:
  1. `MonogramA` — Serif `A` pahatan 3D bevel dua sisi & kaki *bracketed serif* (`f0..34`, fade `0→100%` + settle `96%→100%`).
  2. `TwinSilkRibbon` — Pita sutra krem ganda paralel membentuk ekor kanan ganda `A` (`f20..54`, fade `0→100%` + settle `97%→100%`).
  3. `GoldThreadLoop` & `SewingNeedle` — Benang emas melingkar di belakang puncak `A` melalui mata jarum + jarum jahit diagonal & celah knockout (`f40..78`, fade `0→100%` + settle `97%→100%`).
  4. Settled hold emblem utuh stabil sampai frame `126` (`~0.8s` hold utuh).

## Aksesibilitas & Fallback
- `prefers-reduced-motion: reduce` dipantau via `window.matchMedia` + listener `change`: animasi langsung berhenti di frame akhir utuh (`goToAndStop(110, true)`), bilah progres langsung penuh (`scaleX(1)`) tanpa loop `requestAnimationFrame`, dan transisi keluar beralih dari slide ke fade opacity `200ms`.
- Operator dapat melewati splash kapan saja lewat tombol **Lewati** atau tombol keyboard **`Esc`**; seluruh timer auto-dismiss dan `requestAnimationFrame` dibatalkan segera sehingga `onComplete` hanya terpanggil maksimal satu kali.
- Bilah progres menggunakan `transform: scaleX(...)` (`origin-left will-change-transform`) yang terkomposisi di GPU tanpa animasi `width`.
- Dilengkapi pemeriksaan struktur JSON (`isValidLottie`), `SplashLottieBoundary`, dan listener `error` yang fallback otomatis ke `<AloraLogo variant="navy" size="xl" showWordmark={false} className="h-48 w-48 sm:h-56 sm:w-56" />` — identik ukuran dan bentuk dengan kanvas Lottie.

## Penggunaan Ulang
1. Instal dependensi di proyek React + Vite target:
   ```bash
   npm install lottie-react
   ```
2. Salin folder `src/components/splash/` serta `src/components/brand/aloraEmblemPaths.ts` dan `src/components/brand/AloraLogo.tsx`.
3. Lazy-mount di root `App.tsx`:
   ```tsx
   const AloraSplashScreen = React.lazy(() => import('./components/splash/AloraSplashScreen'));

   <Suspense fallback={null}>
     <AloraSplashScreen
       subtitle="ATELIER & MANUFACTURING SYSTEM"
       oncePerSession
       durationMs={2100}
     />
   </Suspense>
   ```
