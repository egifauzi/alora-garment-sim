---
version: alpha
name: Alora Garment Atelier ERP
description: Industrial luxury-utility design system for Alora Garment (Tasikmalaya, Jawa Barat) — F-G12 Warm Stone and Deep Navy palette, Disciplined Atelier Duo typography, and Atelier Ambient Canvas.
---

# Alora Garment — Design System Constitution

## Overview

Alora Garment SIM is an operational manufacturing, inventory, zero-leak valuation, and piece-rate payroll ERP built for **Alora Garment** (`Tasikmalaya, Jawa Barat`). Its visual language balances **industrial ERP precision** (dense scannable tables, exact Rupiah conservation, 203-DPI QR workflows) with **modern Indonesian atelier warmth** (Deep Navy authority, Brushed Gold craft accents, and tactile Warm Stone / Linen work surfaces).

Every screen prioritizes daylight legibility on factory laptops and mobile floor scanners while preserving a calm, tailored identity from the splash and login entry into all eight operational modules.

## Colors

The palette is anchored in three locked brand families and a derived semantic status system (**F-G12 Contract** — hex values in `src/index.css` are locked and must never be replaced with generic Tailwind slate, purple, or neon colors):

- **Deep Navy (`#0B1D3A`):** Primary architectural chrome, top bar, executive valuation banner, table headers, and primary action buttons.
- **Brushed Gold (`#B5895A` / `#D4AF7A`):** Reserved strictly for the `<AloraLogo />` crest, active module indicators, and Owner/Finance executive highlights. Text on warm light surfaces uses accessible **Gold Ink (`#7A5326`)**.
- **Warm Stone (`#EAE6DD`) & Linen (`#F5F3EC`):** Tactile atelier paper surfaces. `#EAE6DD` is the locked base canvas; `#F5F3EC` frames nested sub-cards, section headers, and recessed controls; crisp `#FFFFFF` holds dense data tables and forms with `#C8C1B2` card borders and `#928A7A` (`>= 3.0:1` WCAG 1.4.11) interactive control borders.
- **Derived Neutral & Semantic Statuses:** Neutral and planned badges use `#E5E0D5` / `#526071` / `#14171A`; semantic danger, success, warning, and info tones are harmonised to the Warm Stone and Deep Navy gamut with `>= 4.5:1` WCAG 2.2 AA contrast.

```yaml
colors:
  primary: "#0B1D3A"
  primary-light: "#152C52"
  primary-dark: "#061022"
  accent: "#B5895A"
  accent-light: "#D4AF7A"
  accent-muted: "#F5EFE6"
  accent-ink: "#7A5326"
  canvas-top: "#EFECE4"
  canvas-base: "#EAE6DD"
  canvas-bottom: "#E6E2D8"
  surface-inset: "#F5F3EC"
  surface-card: "#FFFFFF"
  border-default: "#C8C1B2"
  border-strong: "#928A7A"
  divider: "#DFDAD0"
  ink-primary: "#14171A"
  ink-muted: "#334155"
  ink-passive: "#526071"
  neutral-bg: "#E5E0D5"
  neutral-border: "#928A7A"
  neutral-ink: "#14171A"
  planned: "#526071"
  danger: "#9E3B2E"
  danger-soft: "#F9F1EE"
  danger-badge: "#F3E4DF"
  danger-border: "#CFA396"
  danger-hover: "#842F24"
  danger-ink: "#6E2319"
  danger-on-dark: "#F3B8AE"
  success: "#3D6647"
  success-soft: "#EFF4EE"
  success-badge: "#E2ECE0"
  success-border: "#9BB598"
  success-hover: "#315339"
  success-ink: "#24422C"
  success-on-dark: "#B9DEC0"
  warning: "#946623"
  warning-soft: "#FBF5E8"
  warning-badge: "#F4E8CD"
  warning-border: "#CEAE78"
  warning-hover: "#7A531B"
  warning-ink: "#5E3F12"
  warning-on-dark: "#EBD09E"
  info: "#23436E"
  info-soft: "#EEF2F7"
  info-badge: "#E0E8F2"
  info-border: "#9BAEC5"
  info-hover: "#193357"
  info-ink: "#122642"
```

## Typography

Alora Garment uses **Font Option 1 — Disciplined Atelier Duo** (`7` total Google Fonts weights with `display=swap` and `font-size-adjust: from-font` fallback protection):

- **Display, Headings & KPI Numerals (`Plus Jakarta Sans`, weights `600`, `700`):** Used for module `<h1>` titles, card `<h2>`/`<h3>` subheadings, the hero executive valuation total (`clamp(1.75rem, 1.35rem + 1.4vw, 2.25rem)`), and all `<MetricCard />` KPI values (`1.25rem` mobile, `1.5rem` desktop) with `tabular-nums` (`"tnum" 1`). Never use monospace or `font-extrabold` (`800`) on KPI cards or headings.
- **Body, Forms & Dense ERP Tables (`Inter`, weights `400`, `500`, `600`):** Used for all controls, descriptions, badges, Rupiah table cells, and operational quantities with OpenType `"tnum" 1, "cv02" 1, "cv03" 1, "cv04" 1, "cv11" 1` for vertical digit alignment and crisp disambiguation.
- **Strict Machine-Code Monospace (`JetBrains Mono`, weight `500`):** Restricted strictly to semantic machine-readable identifiers (`ALR-*` QR payloads, `SPK-*`, `MTF-*`, `MDL-*`, `SKU-*`, `SJ-*`, `RAK-*`, `JHT-*`/`KNC-*`, `PAY-*`) and 203-DPI thermal sticker layouts.
- **Brand Crest & Entry Lockup (`Cormorant Garamond`, weight `600`):** Retired from `16px–24px` operational UI headings; preserved exclusively in the `<AloraLogo />` wordmark and `>= 2rem` (`32px+`) Splash / Login brand titles.
- **Pure `rem` Unified Scale:** All typography uses `rem` units with unitless `line-height` (`0.75rem` floor for metadata/badges; `0.6875rem` reserved strictly for notification counter dots and multi-swatch `+N` stack badges).

```yaml
typography:
  brand-hero:
    fontFamily: Cormorant Garamond
    fontSize: 2.25rem
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: -0.01em
  display-kpi:
    fontFamily: Plus Jakarta Sans
    fontSize: 2.25rem
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: -0.025em
    fontFeature: '"tnum" 1'
  heading:
    fontFamily: Plus Jakarta Sans
    fontSize: 1.375rem
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: -0.02em
  subheading:
    fontFamily: Plus Jakarta Sans
    fontSize: 1rem
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.015em
  kpi-value:
    fontFamily: Plus Jakarta Sans
    fontSize: 1.5rem
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.02em
    fontFeature: '"tnum" 1'
  body:
    fontFamily: Inter
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: '"tnum" 1, "cv02" 1, "cv03" 1, "cv04" 1, "cv11" 1'
  table-cell:
    fontFamily: Inter
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: '"tnum" 1, "cv02" 1, "cv03" 1, "cv04" 1, "cv11" 1'
  meta:
    fontFamily: Inter
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0.01em
    fontFeature: '"tnum" 1'
  overline:
    fontFamily: Plus Jakarta Sans
    fontSize: 0.75rem
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: 0.01em
  code-strict:
    fontFamily: JetBrains Mono
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 1.35
```

## Layout

Workspaces use a centered `max-w-7xl` (`80rem`) fluid container with `scrollbar-gutter: stable` on `html` to prevent horizontal jitter across module switches. Mobile viewports (`< 768px`) transform wide multi-column tables into structured stacked cards with `grid-cols-4 divide-x` metric strips and `min-h-11` (`2.75rem`) touch targets.

```yaml
spacing:
  xs: 0.25rem
  sm: 0.5rem
  md: 1rem
  lg: 1.5rem
  xl: 2rem
  touch-target: 2.75rem
  container-max: 80rem
```

## Elevation & Depth

Hierarchy is built through **Background Option A — Atelier Ambient Canvas (`.alora-canvas-atelier`)**, crisp `#FFFFFF` containment, and the **Calibrated 4-Surface Atelier Glass Policy**:

- **Atelier Ambient Canvas (`.alora-canvas-atelier`):** Applied to `AppShell` and `LoginPage` over the locked `--color-alora-stone` (`#EAE6DD`) base. Combines a daylight vertical gradient (`#EFECE4 -> #EAE6DD -> #E6E2D8` interpolated `in oklab` via `@supports` to prevent neutral hue shifts), subtle top-corner Deep Navy (`rgba(11, 29, 58, 0.032)`) and Brushed Gold (`rgba(181, 137, 90, 0.04)`) radial reflections, and a `24px` `1px` pattern-drafting micro-dot grid (`rgba(11, 29, 58, 0.024)`). Automatically collapses to flat `#EAE6DD` under `prefers-reduced-transparency: reduce`, `Canvas`/`CanvasText` under `forced-colors: active`, and pure `#FFFFFF` under `@media print`.
- **Card Elevation:** Primary cards sit on solid `#FFFFFF` with `1px solid #C8C1B2` and `--shadow-2xs` (`0 1px 2px rgba(11, 29, 58, 0.06), 0 1px 3px rgba(11, 29, 58, 0.04)`).
- **Selective Atelier Glass:** Restricted strictly to `.alora-glass-dark` (Splash plaque, Login identity card, `ExecutiveAssetBanner` pillars), `.alora-glass-linen` (sticky module tab bar), and `.alora-scrim-frost` (modal backdrops). Never apply blur behind dense tables or inputs.

## Shapes

Containers use disciplined architectural rounding: `rounded-2xl` (`1rem`) for major section cards and modals, `rounded-xl` (`0.75rem`) for `<MetricCard />`, buttons, and form controls, and `rounded-md` / `rounded-lg` for compact badges and thumbnails.

```yaml
rounded:
  sm: 0.375rem
  md: 0.5rem
  lg: 0.75rem
  xl: 1rem
  full: 9999px
```

## Motion & Micro-interaction

Motion is brisk, functional, and GPU-composited (`transform` and `opacity` only; zero ambient background animation). Interactive buttons scale subtly on press (`0.98`), modals and surfaces decelerate along `--ease-out-atelier`, and `prefers-reduced-motion: reduce` neutralizes all spatial transforms into a calm `120ms` fade.

```yaml
motion:
  micro-feedback:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
  page-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.4, 0, 1, 1)
  page-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
  modal-enter:
    duration: 260ms
    delay: 0ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Clear, respectful, and grounded in real Indonesian garment-factory operations. Never expose developer jargon in visible UI copy.
- **Capitalization:** Sentence case or natural Indonesian Title Case across `<MetricCard />` labels, table `<th>` headers, badges, and section kickers. Reserve `ALL CAPS` strictly for uppercase QR/code `<input>` fields, `<AloraLogo />`, and monochrome A4/thermal print headers.
- **Canonical Terminology:** Use `Meja Gelar` (cutting table), `Karantina Retur` (defective roll quarantine), `Cadangan Permak` (repair fabric reserve in meters), `Waste / Majun` (fabric offcuts in Kg), `Proses Kancing` (buttoning), and `Tempat Uap` (steam station).
- **Numbers, Currency & Timezone:** Render all Rupiah figures (`Rp 19.834.200`) and quantities (`150 pcs`, `2 Roll`, `55,5 yd`) in `id-ID` format with `tabular-nums`, gate financial figures behind `canViewFinancials(currentUser)`, and anchor all timestamps in `Asia/Jakarta` (`WIB`).

## Components

Shared primitives live in `src/components/shared/` and enforce the **3-Tier Summary Stat Card Rule**:

- **Tier 1 (`MetricCard`):** White card (`#FFFFFF`) on the ambient Warm Stone canvas with `3px` left semantic accent bar, sentence-case `0.75rem` label, top-right `h-4 w-4` Lucide icon, and `.alora-type-kpi` (`Plus Jakarta Sans 700` `tabular-nums`) value.
- **Tier 2 (Nested Linen Breakdown):** `bg-alora-linen` (`#F5F3EC`) + `border-alora-border` sub-cards inside `#FFFFFF` parent sections (`ProductionFlowInfographic` and `ZeroDriftAssetTab`).
- **Tier 3 (Executive Dark Pillars):** `.alora-glass-dark` sub-cards inside `ExecutiveAssetBanner` (`#0B1D3A`).
- **Controls (`NumericInput`, `AloraSelect`, `StatusBadge`):** `min-h-11` mobile touch height, `#928A7A` control borders, `#0B1D3A` focus-visible rings, and `Inter` `tabular-nums` numerals (`mono` enabled on `StatusBadge` only for machine codes).

```yaml
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#FFFFFF"
    rounded: "{rounded.lg}"
    height: "{spacing.touch-target}"
    padding: 0.625rem
  button-primary-hover:
    backgroundColor: "{colors.primary-light}"
  metric-card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.kpi-value}"
    rounded: "{rounded.lg}"
    padding: 1.25rem
  input-field:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    height: "{spacing.touch-target}"
    padding: 0.5rem
  status-badge:
    backgroundColor: "{colors.neutral-bg}"
    textColor: "{colors.neutral-ink}"
    typography: "{typography.meta}"
    rounded: "{rounded.sm}"
    padding: 0.25rem
```

## Do's and Don'ts

- **Do** preserve all locked F-G12 color tokens (`#0B1D3A`, `#B5895A`, `#EAE6DD`, `#F5F3EC`, `#C8C1B2`, `#928A7A`, `#DFDAD0`) and verify `>= 4.5:1` WCAG AA text contrast across every canvas stop.
- **Don't** apply `font-mono` to KPI numbers, Rupiah values, dates, or human unit labels — reserve `font-mono` strictly for QR, SPK, MTF, MDL, SKU, rack, worker, and thermal sticker codes.
- **Do** size every text element in `rem` using the unified 4-step + hero scale and keep `font-size-adjust: from-font` active.
- **Don't** use raw pixel font classes (`text-[10px]`, `text-[11px]`, `text-[22px]`), `font-extrabold`, purple/neon gradients, raw Tailwind slate/emerald/red status classes, or emojis in `.tsx` UI chrome.
