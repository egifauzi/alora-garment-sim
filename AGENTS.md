# Alora Garment SIM — Project Rules

## Commands
- `npm run dev` — Start Vite dev server
- `npm run typecheck` — Run `tsc -b --noEmit` (must exit 0)
- `npm test -- --run` — Run Vitest + fast-check suite
- `npm run build` — Production build check

## File Modularity & Code Standards
- Every `.ts` and `.tsx` file MUST stay `<= 400` lines. Split types, pure domain engines, seed records, store actions, and UI sub-panels cleanly.
- Use strict TypeScript (`noImplicitAny`, `strictNullChecks`). Zero `any` in domain or store APIs.
- All monetary figures use rational precision mid-calculation and render with `font-mono tabular-nums`.
- All timestamps and date cutoffs operate in `Asia/Jakarta` (`UTC+7`). Never hardcode weekly cutoff days (Waste/Majun sales and Payroll periods accept arbitrary dates).

## Brand, Calibrated Atelier Glass & Anti-AI-Slop UI Contract
- Brand identity: **Alora Garment** (`Tasikmalaya, Jawa Barat`, editable in Company Settings). Zero legacy brand strings anywhere in code, seed data, or comments.
- Official palette:
  - Deep Navy `#0B1D3A` (`bg-alora-navy`, primary headers, executive banner, primary CTA)
  - Brushed Gold `#B5895A` / `#D4AF7A` (`text-alora-gold`, crest, active indicator, executive KPI accents)
  - Warm Stone `#EAE6DD` & Linen `#F5F3EC` (`bg-alora-stone`, `bg-alora-linen`)
  - Crisp White `#FFFFFF` data tables & forms with `1px solid #C8C1B2` card borders and `#928A7A` interactive control borders
- **Calibrated 4-Surface Atelier Glass Policy**:
  - Permitted ONLY on layered hero/overlay/sticky surfaces via `.alora-glass-dark` (3D splash plaque, login/executive hero overlays), `.alora-glass-linen` (sticky top tab bar), and `.alora-scrim-frost` (modal backdrops), backed by `@supports`, `prefers-reduced-transparency`, `prefers-reduced-motion`, and `@media print` fallbacks in `src/index.css`.
  - Keep dense ERP data tables, form inputs, and print sheets crisp solid `#FFFFFF`.
  - Forbidden: purple/violet/fuchsia/neon gradients, decorative blobs, emojis in `.tsx` UI chrome, developer jargon in visible copy, or unguarded destructive resets.

## 6-Role RBAC & Financial Privacy
1. `owner`: Full valuation, HPP/tariffs, Payroll toggle, user roles & `extra_capabilities`. Read-only on floor scans.
2. `admin_finance`: Full valuation, COGS, supplier return settlements, pending invoice prices, flexible Payroll runs.
3. `koordinator_produksi`: Multi-Motif SPKs, physical Master Models, Min-Stock Alerts & full physical WIP (`0%` Rp visibility).
4. `admin_gudang`: Raw Fabric GRN (`rollYards` + repeat-order motif rules), thermal QR labels, Scan-In/Out, Supplier Return, Dual-Mode FG (`batch` | `per_pcs`). Valuation/HPP hidden.
5. `admin_produksi`: Cutting matrix, Cutting Exception Scan -> `Karantina Retur`, `Cadangan Permak` (m), `Waste/Majun` (Kg + flexible sale), Sewing, Buttoning (`titik_kancing > 0`), Final QC, Steam (`0%` Rp visibility).
6. `admin_inventory`: Accessories & Spareparts In/Out (`spk` | `umum`), `return_from_spk`, Stock Opname (`extra_capabilities` allows granting `admin_inventory` to `admin_gudang`).
