---
name: alora-ui-craft
description: Enforce Alora Garment industrial luxury-utility design tokens (Deep Navy, Brushed Gold, Warm Stone/Linen), calibrated 4-surface Atelier Glass, dense tabular-nums ERP tables, and zero AI-slop.
---

# Alora Garment Industrial UI Craft Skill

Activate this skill when creating or editing layouts, tables, forms, modals, dashboards, or A4 print sheets.

## Design System Contract
- **Canvas & Surfaces**: Warm Stone `#EAE6DD` (`bg-alora-stone`) and Linen `#F5F3EC` (`bg-alora-linen`).
- **Primary Brand & Chrome**: Alora Deep Navy `#0B1D3A` (`bg-alora-navy`, `text-white`).
- **Executive & Crest Accent**: Brushed Gold `#B5895A` / `#D4AF7A` (`text-alora-gold`, `text-alora-gold-light`) — reserved for `<AloraLogo />`, active navigation border, and Owner/Finance executive accents.
- **Data Tables & Forms**: Crisp solid `#FFFFFF` background, `1px solid #C8C1B2` (`border-alora-border`), interactive fields `#928A7A` (`border-alora-border-strong`), `rounded-xl`, calibrated navy-tinted `shadow-2xs`. Never put blur behind dense data tables or form inputs.
- **Typography**: `Cormorant Garamond` (`.font-editorial`) for brand/executive headings, `Plus Jakarta Sans` (`.font-display`) for section titles, `Inter` for controls, and `JetBrains Mono` (`font-mono tabular-nums`) mandatory on all codes, quantities, and Rupiah columns.

## Calibrated 4-Surface Atelier Glass & Motion Choreography
Use ONLY the semantic optical classes defined in `src/index.css` (which include specular rim masking, subtle noise, `@supports`, `prefers-reduced-transparency`, `prefers-reduced-motion`, and `@media print` fallbacks):
1. `.alora-glass-dark` (+ `.alora-glass-dark-interactive` where clickable): Frosted dark-navy glass strictly over rich dark layered backgrounds (3D WebGL Splash plaque/skip button, Login left brand panel cards, Dashboard dark-navy Executive Asset Banner sub-cards). Ensure `>= 4.5:1` contrast (`#F5EFE6` / `#FFFFFF`).
2. `.alora-glass-linen`: Frosted warm-linen sticky navigation bar.
3. `.alora-scrim-frost` + `.alora-modal-enter`: Subtle frosted modal backdrop + calibrated `cubic-bezier(0.16, 1, 0.3, 1)` modal card entrance.
4. `.alora-tab-enter`: Smooth `240ms` tab panel entrance choreography.

Forbidden: purple/violet/fuchsia/neon gradients, arbitrary raw glass on white cards, emojis in `.tsx`, or developer jargon in visible UI labels.

## Operational UX Rules
1. **Concise Indonesian Copywriting**: Use natural Indonesian factory terminology (`Meja Gelar`, `Karantina Retur`, `Cadangan Permak`, `Proses Kancing`, `Tempat Uap`).
2. **Financial Masking**: Always gate Rupiah prices, HPP, valuation, financial insights, and payroll behind `canViewFinancials(currentUser)`.
3. **Destructive & State-Transition Guard**: Single-click state mutations require `ConfirmDialog`. All mobile touch targets must maintain comfortable tap height (`min-h-10` / `min-h-11`).
