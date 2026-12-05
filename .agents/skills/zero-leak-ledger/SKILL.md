---
name: zero-leak-ledger
description: Maintain Rp 0 conservation drift across Multi-Motif SPK valuation, partial cutting proration, defective roll returns, Grade A/B labor pools, and customer returns.
---

# Zero-Leak Cost Accounting & Valuation Skill

Activate this skill whenever modifying `src/domain/valuationEngine.ts`, `src/domain/payrollEngine.ts`, `supabase/schema.sql`, or financial valuation views.

## Core Conservation Identity
For every SPK and across the entire factory ledger:
`Gross Fabric Issued Rp + Net Allocated SPK Accessories Rp + Verified Piece-Rate Labor Rp`
MUST equal:
`Quarantine & Settled Supplier Return Rp + Pre-QC WIP Rp + Post-QC Transit & Return QC Rp + FG Ready (Grade A + B) Rp + Net Shipped COGS Rp`

## 5 Mandatory Accounting Rules
1. **2-Stage Multi-Motif Accessory Proration**:
   - Net SPK Accessories = `SUM(out to SPK) - SUM(return_from_spk)`.
   - If *any* active motif in the SPK still has `cut_pcs === 0` (multi-day staged cutting), prorate SPK accessories across motifs by **Net Fabric Yardage Share** (`net_yards_m / total_net_yards`). If `total_net_yards === 0`, hold accessories in SPK-level Pre-Cut WIP (`0/0` guard).
   - Once *all* motifs in the SPK have `cut_pcs > 0`, prorate by **Cut Unit Share** (`cut_pcs_m / total_cut_pcs`).
2. **Partial & Full Defective Roll Return (`Karantina Retur`)**:
   - At the cutting table, `net_used_yards = yard_used_in_spk` and `quarantine_yards = yard_returned`.
   - `quarantine_yards * price_per_yard` moves immediately out of SPK Material Pool into `Quarantine / Supplier Claim` bucket.
3. **Exact Rational Pool Math (Zero Mid-Flight Rounding)**:
   - Never store a rounded integer `unit_hpp` as ledger truth (e.g., `Rp 3.100.000 / 59 pcs`).
   - Compute bucket values rationally (`poolCost * bucketPcs / poolTotalPcs`) and reconcile display integer rounding via residual adjustment so integer cards sum with `Rp 0` discrepancy.
4. **Weighted-Average Post-QC Grade Pools `(spkMotifId, grade)`**:
   - Pool verified labor (`L_{m,g}`) across total verified units (`Q_{m,g}`) for Grade A and Grade B separately.
   - Grade B *Cacat Kain* credits tailor + buttoner piece-rate; Grade B *Cacat Jahit* credits `Rp 0` sewing labor (buttoner credited only if buttoned).
5. **Customer Return COGS Reversal & Downgrade Transfer**:
   - Returning shipped units decrements `net_shipped` into `return_pending_qc` (reversing COGS).
   - If Return QC downgrades Grade A -> Grade B, transfer both `qty` and its exact carried cost `qty * u_{m,A}` from Grade A pool to Grade B pool.
