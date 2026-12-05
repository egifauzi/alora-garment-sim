import React from 'react';
import { CheckCircle2, Printer } from 'lucide-react';
import { EmptyState, EntityThumbnail, StatusBadge } from '../../components/shared';
import type {
  FabricMotif,
  FabricRoll,
  SuratJalanRetur,
  UserProfile,
} from '../../types';
import { formatDateWib, formatQty, formatRp } from '../../utils/formatters';
import {
  SETTLEMENT_LABELS,
  SJ_RETUR_STATUS_META,
  padRollNum,
} from './fabricUiHelpers';

interface KarantinaDesktopTableProps {
  rolls: FabricRoll[];
  motifMap: Map<string, FabricMotif>;
  canWrite: boolean;
  showFinancials: boolean;
  currentUser: UserProfile | null;
  selectedRollIds: string[];
  lockedSupplier: string | null;
  onToggleRoll: (rollId: string, supplierName: string) => void;
}

export const KarantinaDesktopTable: React.FC<KarantinaDesktopTableProps> = ({
  rolls,
  motifMap,
  canWrite,
  showFinancials,
  currentUser,
  selectedRollIds,
  lockedSupplier,
  onToggleRoll,
}) => (
  <div className="hidden overflow-x-auto md:block">
    <table className="w-full border-collapse text-left text-xs tabular-nums">
      <thead>
        <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
          {canWrite ? <th className="w-12 py-3 px-4">Pilih</th> : null}
          <th className="py-3 px-4">Kode Roll</th>
          <th className="py-3 px-4">Motif &amp; Supplier</th>
          <th className="py-3 px-4 text-right">Awal / Terpakai</th>
          <th className="py-3 px-4 text-right">Yard Diretur</th>
          {showFinancials ? <th className="py-3 px-4 text-right">Nilai Klaim</th> : null}
          <th className="py-3 px-4">Alasan Cacat</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-alora-border">
        {rolls.length === 0 ? (
          <tr>
            <td colSpan={(canWrite ? 1 : 0) + (showFinancials ? 6 : 5)} className="p-4">
              <EmptyState
                title="Tidak ada roll dalam Karantina Retur saat ini."
                description="Roll cacat yang ditandai di Meja Gelar Cutting akan masuk daftar karantina ini."
              />
            </td>
          </tr>
        ) : (
          rolls.map((roll) => {
            const motif = motifMap.get(roll.motifId);
            const checked = selectedRollIds.includes(roll.id);
            const disabledBySupplier =
              Boolean(lockedSupplier) &&
              lockedSupplier !== roll.supplierName &&
              !checked;

            return (
              <tr key={roll.id} className="hover:bg-alora-linen/70">
                {canWrite ? (
                  <td className="py-3 px-4">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabledBySupplier}
                      onChange={() => onToggleRoll(roll.id, roll.supplierName)}
                      className="h-4 w-4 rounded border-alora-border-strong"
                    />
                  </td>
                ) : null}
                <td className="py-3 px-4">
                  <div className="font-mono font-bold text-[#14171A]">{roll.qrCode}</div>
                  <div className="text-[11px] text-[#334155]">
                    {padRollNum(roll.rollNumber)} •{' '}
                    {formatDateWib(roll.returnedAt ?? roll.receivedAt)}
                  </div>
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2.5">
                    <EntityThumbnail
                      src={motif?.photoUrl}
                      alt={motif?.motifName ?? roll.motifId}
                      fallbackCode={motif?.motifCode}
                      size="sm"
                    />
                    <div>
                      <div className="font-semibold text-[#14171A]">
                        {motif?.motifName ?? roll.motifId} ({motif?.colorVariant})
                      </div>
                      <div className="text-[11px] text-[#334155]">{roll.supplierName}</div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-4 text-right font-mono text-[#334155]">
                  {formatQty(roll.yardInitial)} / {formatQty(roll.yardUsedInSpk)} Yd
                </td>
                <td className="py-3 px-4 text-right font-mono text-sm font-extrabold text-alora-danger">
                  {formatQty(roll.yardReturned, 'Yd')}
                </td>
                {showFinancials ? (
                  <td className="py-3 px-4 text-right font-mono font-semibold text-[#14171A]">
                    {formatRp(roll.yardReturned * roll.pricePerYardRp, currentUser)}
                  </td>
                ) : null}
                <td className="py-3 px-4 text-[#334155]">
                  {roll.defectReason || 'Cacat kain di meja gelar'}
                </td>
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  </div>
);

interface SjReturDesktopTableProps {
  suratJalans: SuratJalanRetur[];
  fabricRolls: FabricRoll[];
  motifMap: Map<string, FabricMotif>;
  canWrite: boolean;
  showFinancials: boolean;
  currentUser: UserProfile | null;
  onPrint: (sj: SuratJalanRetur) => void;
  onSettle: (sj: SuratJalanRetur) => void;
}

export const SjReturDesktopTable: React.FC<SjReturDesktopTableProps> = ({
  suratJalans,
  fabricRolls,
  motifMap,
  canWrite,
  showFinancials,
  currentUser,
  onPrint,
  onSettle,
}) => (
  <div className="hidden overflow-x-auto md:block">
    <table className="w-full border-collapse text-left text-xs tabular-nums">
      <thead>
        <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
          <th className="py-3 px-4">No. Surat Jalan</th>
          <th className="py-3 px-4">Supplier</th>
          <th className="py-3 px-4 text-right">Total Diretur</th>
          {showFinancials ? <th className="py-3 px-4 text-right">Nilai Klaim</th> : null}
          <th className="py-3 px-4">Penyelesaian</th>
          <th className="py-3 px-4">Status</th>
          <th className="py-3 px-4 text-right">Aksi</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-alora-border">
        {suratJalans.length === 0 ? (
          <tr>
            <td colSpan={showFinancials ? 7 : 6} className="p-4">
              <EmptyState
                title="Belum ada Surat Jalan Retur yang diterbitkan."
                description="Pilih roll pada Karantina Retur untuk menerbitkan dokumen Surat Jalan Retur Supplier."
              />
            </td>
          </tr>
        ) : (
          suratJalans.map((sj) => {
            const idSet = new Set(sj.rollIds);
            const rolls = fabricRolls.filter((r) => idSet.has(r.id));
            const yards = rolls.reduce((s, r) => s + r.yardReturned, 0);
            const stMeta = SJ_RETUR_STATUS_META[sj.status];
            const uniqueMotifs: FabricMotif[] = [];
            const seenMotifIds = new Set<string>();
            for (const r of rolls) {
              if (seenMotifIds.has(r.motifId)) continue;
              seenMotifIds.add(r.motifId);
              const m = motifMap.get(r.motifId);
              if (m) uniqueMotifs.push(m);
            }
            const firstMotif = uniqueMotifs[0];

            return (
              <tr key={sj.id} className="hover:bg-alora-linen/70">
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2.5">
                    {firstMotif ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <EntityThumbnail
                          src={firstMotif.photoUrl}
                          alt={firstMotif.motifName}
                          fallbackCode={firstMotif.motifCode}
                          size="xs"
                        />
                        {uniqueMotifs.length > 1 ? (
                          <span className="rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 font-mono text-[10px] font-bold text-alora-navy">
                            +{uniqueMotifs.length - 1}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-[#14171A]">{sj.sjNumber}</div>
                      <div className="text-[11px] text-[#334155]">
                        {formatDateWib(sj.shippedAt ?? sj.createdAt, true)}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-4">
                  <div className="font-semibold text-[#14171A]">{sj.supplierName}</div>
                  {sj.notes ? <div className="text-[11px] text-[#334155]">{sj.notes}</div> : null}
                </td>
                <td className="py-3 px-4 text-right font-mono font-bold text-[#14171A]">
                  {sj.rollIds.length} Roll • {formatQty(yards, 'Yd')}
                </td>
                {showFinancials ? (
                  <td className="py-3 px-4 text-right font-mono font-semibold text-[#14171A]">
                    {formatRp(sj.settlementAmountRp, currentUser)}
                  </td>
                ) : null}
                <td className="py-3 px-4 text-[#334155]">{SETTLEMENT_LABELS[sj.settlementType]}</td>
                <td className="py-3 px-4">
                  <StatusBadge label={stMeta.label} tone={stMeta.tone} />
                </td>
                <td className="py-3 px-4 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPrint(sj)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-alora-border-strong bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14171A] hover:border-alora-navy"
                    >
                      <Printer className="h-3.5 w-3.5 text-alora-navy" />
                      <span>Cetak A4</span>
                    </button>
                    {canWrite && sj.status === 'dikirim_ke_supplier' ? (
                      <button
                        type="button"
                        onClick={() => onSettle(sj)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-alora-success px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-alora-success-hover"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Selesai Retur</span>
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  </div>
);
