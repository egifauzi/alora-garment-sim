---
name: alora-ui-craft
description: Enforce Alora Garment industrial luxury-utility design tokens (Deep Navy, Brushed Gold, Warm Stone/Linen), Atelier Ambient Canvas, Disciplined Atelier Duo typography, calibrated Atelier Glass, dense tabular-nums ERP tables, and zero AI-slop.
---

# Alora Garment Industrial UI Craft Skill

Activate this skill when creating or editing layouts, tables, forms, modals, dashboards, or A4 print sheets (`DESIGN.md` at repo root is the normative token constitution).

## Design System Contract
- **Canvas & Surfaces**: Warm Stone `#EAE6DD` (`bg-alora-stone`) layered with `.alora-canvas-atelier` (`in oklab` `#EFECE4 -> #EAE6DD -> #E6E2D8` daylight gradient + subtle Deep Navy/Brushed Gold corner reflections + `24px` pattern-drafting micro-dots on `AppShell` & `LoginPage`, with flat `prefers-reduced-transparency`, `forced-colors`, and `#FFFFFF` `@media print` fallbacks) and Linen `#F5F3EC` (`bg-alora-linen`).
- **Primary Brand & Chrome**: Alora Deep Navy `#0B1D3A` (`bg-alora-navy`, `text-white`).
- **Executive & Crest Accent**: Brushed Gold `#B5895A` / `#D4AF7A` (`text-alora-gold`, `text-alora-gold-light`) — reserved for `<AloraLogo />`, active navigation border, and Owner/Finance executive accents (`#7A5326` `text-alora-gold-ink` on light surfaces).
- **Neutral & Planned Status Tokens**: Derived strictly from the Warm Stone & Muted Navy scale (`--color-alora-neutral-bg: #E5E0D5`, `--color-alora-neutral-border: #928A7A`, `--color-alora-neutral-ink: #14171A`, `--color-alora-planned: #526071`). Use `StatusBadge` `tone="neutral"`, `MetricCard` `accent="neutral"`, and `border-l-alora-planned`; never revert to raw Tailwind slate (`#64748B`, `#94A3B8`, `#E2E8F0`).
- **Data Tables & Forms**: Crisp solid `#FFFFFF` background, `1px solid #C8C1B2` (`border-alora-border`), interactive fields `#928A7A` (`border-alora-border-strong`), `rounded-xl`, calibrated navy-tinted `shadow-2xs`. Never put blur behind dense data tables or form inputs.
- **Typography (Font Option 1 — Disciplined Atelier Duo, Pure `rem` Scale)**: `Plus Jakarta Sans` (`.font-display`, weights `600`/`700`, `tabular-nums`, `font-size-adjust: from-font`) for module headings, section subheadings, `ExecutiveAssetBanner` hero total (`.alora-type-display-kpi`), and all `<MetricCard />` KPI values (`.alora-type-kpi`); `Inter` (`.font-sans`, weights `400`/`500`/`600`, `"tnum" 1, "cv02" 1, "cv03" 1, "cv04" 1, "cv11" 1`) for controls, `.alora-type-table` (`0.8125rem`) dense tables, quantities, and Rupiah cells; `JetBrains Mono` (`font-mono`, weight `500`) restricted strictly to machine-readable codes (`ALR-*`, `SPK-*`, `MTF-*`, `MDL-*`, `SKU-*`, `SJ-*`, `RAK-*`, `JHT-*`/`KNC-*`, `PAY-*`) and 203-DPI thermal stickers; `Cormorant Garamond` (`.font-editorial`, weight `600`) reserved exclusively for `<AloraLogo />` and `>= 2rem` Splash/Login brand titles. Use Sentence Case on UI labels and `<th>` headers, and zero `text-[...px]` classes.

## 3-Tier Summary Stat Card Rule (No 4th Ad-Hoc Pattern)
Summary statistics must use ONLY one of these three calibrated patterns based on parent surface:
1. **Tier 1 — Module Summary KPI Strip (on `.alora-canvas-atelier` / `bg-alora-stone` `#EAE6DD`)**: Always render `<MetricCard />` (`#FFFFFF`, `1px solid #C8C1B2` `border-alora-border`, `border-l-[3px]` semantic accent, sentence-case `text-xs` label, top-right `h-4 w-4` Lucide `icon`, `.alora-type-kpi` `Plus Jakarta Sans` `tabular-nums` value, concise `sublabel`) on desktop across all modules, paired with compact 4-across strips (`grid-cols-4 divide-x divide-alora-border`) inside `md:hidden` mobile entity cards where applicable.
2. **Tier 2 — Nested Stage / Balance Breakdown (inside a `#FFFFFF` Section Card)**: Always use `bg-alora-linen` (`#F5F3EC`) + `border-alora-border` sub-cards (`#14171A` `tabular-nums` numbers + `text-alora-muted` labels) to prevent `1.00:1` white-on-white flattening — strictly reserved for sequential multi-stage pipeline diagrams (`ProductionFlowInfographic` `01 -> 05`) and nested reconciliation balances (`ZeroDriftAssetTab`).
3. **Tier 3 — Executive Dark-Navy Hero Pillars**: `.alora-glass-dark` strictly inside `#0B1D3A` `ExecutiveAssetBanner`.
4. Never invent a 4th ad-hoc summary stat card pattern or omit `<MetricCard />` icons on module KPI strips.

## Calibrated Atelier Glass & Motion Choreography
Use ONLY the semantic optical classes defined in `src/index.css` (which include specular rim masking, subtle noise, `@supports`, `prefers-reduced-transparency`, `prefers-reduced-motion`, `forced-colors`, and `@media print` fallbacks):
1. `.alora-glass-dark` (+ `.alora-glass-dark-interactive` where clickable): Frosted dark-navy glass strictly over rich dark layered backgrounds (Splash plaque/skip button, Login left brand panel card, Dashboard dark-navy `ExecutiveAssetBanner` sub-cards). Ensure `>= 4.5:1` contrast (`#F5EFE6` / `#FFFFFF`).
2. `.alora-glass-linen`: Frosted warm-linen sticky navigation bar.
3. `.alora-scrim-frost` + `.alora-modal-enter`: Subtle frosted modal backdrop + calibrated `cubic-bezier(0.16, 1, 0.3, 1)` modal card entrance.
4. `PageTransitionStage` + `.alora-surface-enter` / `.alora-stagger`: GPU-composited surface choreography.

Forbidden: purple/violet/fuchsia/neon gradients, arbitrary raw glass on white cards, emojis in `.tsx`, or developer jargon in visible UI labels.

## Operational UX Rules
1. **Concise Indonesian Copywriting**: Use natural Indonesian factory terminology (`Meja Gelar`, `Karantina Retur`, `Cadangan Permak`, `Proses Kancing`, `Tempat Uap`).
2. **Financial Masking**: Always gate Rupiah prices, HPP, valuation, financial insights, and payroll behind `canViewFinancials(currentUser)`.
3. **Destructive & State-Transition Guard**: Single-click state mutations require `ConfirmDialog`. All mobile touch targets must maintain comfortable tap height (`min-h-10` / `min-h-11`).
