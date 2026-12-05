# Alora Garment Lottie Logo Reveal Splash Screen (`src/components/splash`)

Ringan, tajam di segala resolusi, dan ramah aksesibilitas: splash screen ini menggunakan animasi vektor Bodymovin/Lottie murni (`aloraLogoRevealLottie.json`, `~16.2 KB <= 20 KB`) yang dibangun langsung dari geometri resmi emblem `aloraEmblemPaths.ts` (`viewBox="0 0 120 120"`, diskalakan `3x` ke kanvas `360x360`, tanpa elemen fiktif seperti `AtelierRing`).

## Arsitektur Animasi (`aloraLogoRevealLottie.json` v3.1 — Eye-Threading Choreography)
- **Format**: Bodymovin `5.9.6`, `60 fps`, `0..138` frame (`2.30s <= 2.4s`), kanvas `360x360`, 100% vector shape layers (`assets: []`) tanpa raster dan tanpa efek berat.
- **Lubang Mata Jarum Transparan Sejati (`even-odd`) + Overpass Benang**:
  - `SewingNeedle` (`ind: 2`) tidak menggunakan tambalan cat gelap untuk mata jarum; `NeedleBody` dan `NeedleShimmer` keduanya merupakan compound path sejati (`BodyPath` `d: 1` + `EyePath` counter-wound `d: 3` dengan fill-rule `r: 2` even-odd) sehingga mata jarum di pusat `(293, 82)` (`[113.0, -98.0]` relatif ke `[180, 180]`) merupakan lubang transparan nyata.
  - `GoldThreadLoop` (`ind: 6`, di bawah jarum) mengalir dengan tangen kolinear tegak lurus sumbu jarum tepat melewati pusat mata jarum `(293, 82)`, sehingga masuk di belakang dinding kiri-atas jarum dan tampak 100% di dalam lubang mata jarum.
  - `ThreadThroughEye` (`ind: 1`, paling atas di atas `SewingNeedle`) menggambar segmen keluar dari titik pusat mata jarum `(293, 82)` melampaui dinding kanan-bawah mata jarum hingga ujung ekor kanan (`[89.4, 15]`) dengan `ThreadGradStroke` identik (`w: 6.75`, `lc: 2`, `lj: 2`) dan Trim Path tersinkronisasi.
- **Kurva Easing Kontinu**: Seluruh keyframe menggunakan tangent Bodymovin yang valid (`0 <= x <= 1`) — kurva S halus (`o:[0.65,0]`, `i:[0.35,1]`) untuk *stroke draw-on* Trim Paths, kurva *ease-out* tersinkron (`o:[0.1,0.45]`, `i:[0.4,1]`) untuk `ThreadThroughEye`, pendaratan lembut (`o:[0.22,1]`, `i:[0.36,1]`) untuk bloom & glide jarum, serta sapuan halus (`o:[0.42,0]`, `i:[0.58,1]`) untuk kilau emas tunggal.
- **Palet Resmi**: Deep Navy `#0B1D3A`, Metallic Gold (`#FFF2D1 -> #D4AF7A -> #B5895A -> #8A6136`), Twin Cream Silk (`#FFFDF7 -> #F4E8D1` & `#DFC496`).
- **Koreografi 4-Beat Atelier (Jarum Menetap Dulu, Baru Benang Menembus Mata Jarum)**:
  1. **Beat 1 (`f0 -> f52`) — Monogram `A` Stroke Draw-On & Bevel Bloom**: Kontur monogram `A` tergambar naik dari kaki serif lewat Trim Paths (`ty: "tm"`, `f0..f40` & `f16..f44`), diikuti bloom gradien bevel emas 3D dua sisi (`f16..f50`) dan crossfade kontur pandu (`f36..f52`).
  2. **Beat 2 (`f22 -> f74`) — Twin Silk Ribbon Flowing Draw & Weave**: Garis pandu pita sutra atas & bawah tergambar berjenjang lewat `ty: "tm"` (`f22..f58` & `f28..f64`), lalu gradien pita sutra krem menyatu mulus (`f38..f74`).
  3. **Beat 3 (`f34 -> f96`) — Needle Settle First (`f34..f66`), Thread Pierces Eye After (`f48..f96`)**:
     - `SewingNeedle` (`ind: 2`) meluncur `[191.2, 161.1] -> [180, 180]` pada `f34..f66` (opasitas `0 -> 100` pada `f34..f54`), sementara `NeedleKnockout` (`ind: 3`) membuka koridor pada `f44..f66`. Pada **`f66`**, jarum 100% diam & solid.
     - `GoldThreadLoop` (`ind: 6`) tampil (`f47..f50`) dan mengalir `e: 0 -> 100` pada `f48..f96`, tiba tepat di pusat mata jarum `(293, 82)` pada **`f76`** (10 frame setelah jarum menetap).
     - `ThreadThroughEye` (`ind: 1`) muncul pada `f75..f76` dan mengalir `e: 0 -> 100` pada **`f76..f96`**, menembus keluar di atas dinding kanan-bawah mata jarum dan selesai pada `f96` (30 frame setelah jarum menetap).
  4. **Beat 4 (`f96 -> f120`) — Single-Pass Gold Shimmer (`1x`) & Settled Hold (`f122..f138`)**: Sapuan kilau emas diagonal `gf` lewat satu kali (`f96..f120`, tidak pernah berulang) di atas siluet bevel `A` & jarum (compound even-odd), lalu menetap 1:1 identik dengan `<AloraLogo variant="navy" />` (`SETTLED_FRAME = 122`).
- **Koreografi Wordmark**: `ALORA GARMENT` (`font-editorial`) muncul dengan *fade + rise* (`translate3d(0, 8px, 0) -> none`), *letter-spacing settle* (`0.32em -> 0.24em`), serta aksen *gold shimmer* satu kali (`animation-iteration-count: 1`) yang sinkron dengan Beat 4 (`1580ms`), diikuti *soft fade* subjudul.

## Aksesibilitas & Fallback
- `prefers-reduced-motion: reduce` dipantau via `window.matchMedia` + listener `change` dan aturan CSS media query: animasi langsung berhenti di frame akhir utuh (`goToAndStop(122, true)`), wordmark tampil statis tanpa gerak atau shimmer, bilah progres langsung penuh (`scaleX(1)`), dan transisi keluar beralih ke fade opacity singkat `200ms`.
- Operator dapat melewati splash kapan saja lewat tombol **Lewati** (`min-h-11`) atau tombol keyboard **`Esc`**; seluruh timer auto-dismiss dan `requestAnimationFrame` dibatalkan segera sehingga `onComplete` hanya terpanggil maksimal satu kali.
- Bilah progres menggunakan `transform: scaleX(...)` (`origin-left will-change-transform`) yang terkomposisi di GPU tanpa animasi `width`.
- Dilengkapi pemeriksaan struktur JSON (`isValidLottie`), `SplashLottieBoundary`, dan listener `error` yang fallback otomatis ke `<AloraLogo variant="navy" size="xl" showWordmark={false} className="h-48 w-48 sm:h-56 sm:w-56" />`.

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
       durationMs={2350}
     />
   </Suspense>
   ```
