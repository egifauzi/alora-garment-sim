# Alora Garment Lottie Logo Reveal Splash Screen (`src/components/splash`)

Ringan, tajam di segala resolusi, dan ramah aksesibilitas: splash screen ini menggantikan adegan WebGL Three.js dengan animasi vektor Bodymovin/Lottie murni (`aloraLogoRevealLottie.json`, `< 20 KB`) yang mengikuti geometri resmi emblem `AloraLogo.tsx` (`viewBox="0 0 64 64"`).

## Arsitektur Animasi (`aloraLogoRevealLottie.json`)
- **Format**: Bodymovin `5.9.6`, `60 fps`, `0..126` frame (`2.1s`), kanvas `320×320`, 100% vector shape layers tanpa raster, ekspresi, atau efek berat.
- **Palet Resmi**: Deep Navy `#0B1D3A`, Brushed Gold `#B5895A` / `#DFC198`, Warm Silk `#F6EFE2`.
- **Urutan Reveal**:
  1. Cincin hairline atelier emas (`#B5895A`) trim-path `0% → 100%` (frame `0..44`).
  2. Benang emas di belakang monogram trim-path (frame `10..52`).
  3. Pilar monogram Serif `A` (`#B5895A` + highlight `#DFC198`) dengan build-on scale uniform `88% → 103% → 100%` (frame `16..56`, tanpa skew/distorsi).
  4. Pita kain sutra `#F6EFE2` + aksen jahitan `#B5895A` (frame `32..70`).
  5. Jarum jahit diagonal `#DFC198` + mata jarum `#0B1D3A` (frame `42..80`).
  6. Settled hold stabil sampai frame `126` (`~0.76s` hold utuh).

## Aksesibilitas & Fallback
- `prefers-reduced-motion: reduce` dipantau via `window.matchMedia` + listener `change`: animasi langsung berhenti di frame akhir utuh (`goToAndStop(110, true)`), bilah progres langsung penuh (`scaleX(1)`) tanpa loop `requestAnimationFrame`, dan transisi keluar beralih dari slide ke fade opacity `200ms`.
- Operator dapat melewati splash kapan saja lewat tombol **Lewati** atau tombol keyboard **`Esc`**; seluruh timer auto-dismiss dan `requestAnimationFrame` dibatalkan segera sehingga `onComplete` hanya terpanggil maksimal satu kali.
- Bilah progres menggunakan `transform: scaleX(...)` (`origin-left will-change-transform`) yang terkomposisi di GPU tanpa animasi `width`.
- Dilengkapi pemeriksaan struktur JSON (`isValidLottie`), `SplashLottieBoundary`, dan listener `error` yang fallback otomatis ke `<AloraLogo variant="navy" size="lg" showWordmark={false} />`.

## Penggunaan Ulang
1. Instal dependensi di proyek React + Vite target:
   ```bash
   npm install lottie-react
   ```
2. Salin folder `src/components/splash/` dan `src/components/brand/AloraLogo.tsx`.
3. Lazy-mount di root `App.tsx`:
   ```tsx
   const AloraSplashScreen = React.lazy(() => import('./components/splash/AloraSplashScreen'));

   <Suspense fallback={null}>
     <AloraSplashScreen
       subtitle="ATELIER & MANUFACTURING SYSTEM"
       oncePerSession
       durationMs={2400}
     />
   </Suspense>
   ```
