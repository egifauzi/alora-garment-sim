import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, QrCode, RotateCcw, X } from 'lucide-react';
import { EntityThumbnail, getInventoryCategoryIconUri, ScannerModal, StatusBadge } from '../../components/shared';
import { playScanTone, primeScanAudio } from '../../hooks/useHidScanner';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useAloraStore } from '../../store/useAloraStore';
import type {
  FabricRollStatus,
  FgBatchStatus,
  FgUnitStatus,
  InventoryCategory,
  NavIntent,
  NavTabId,
} from '../../types';
import {
  formatQty,
  getEffectiveAllowedTabs,
  normalizeQrPayload,
} from '../../utils/formatters';

interface GlobalQrQuickModalProps {
  open: boolean;
  onClose: () => void;
}

interface ResolvedQrEntity {
  code: string;
  kindLabel: string;
  title: string;
  subtitle: string;
  statusLabel: string;
  thumbnailSrc?: string;
  thumbnailFallbackSrc?: string;
  thumbnailSecondarySrc?: string;
  thumbnailSecondaryAlt?: string;
  thumbnailFallbackCode?: string;
  recommendedTabs: Array<{ tab: NavTabId; label: string; intent?: NavIntent }>;
}

const ROLL_STATUS_ID: Record<FabricRollStatus, string> = {
  pending_scan_in: 'Menunggu Scan-In',
  in_stock: 'Tersedia di Rak',
  issued_to_cutting: 'Di Meja Cutting',
  consumed_in_spk: 'Selesai Cutting',
  menunggu_kembali_rak: 'Menunggu Diterima Kembali di Rak',
  ditahan_meja_gelar: 'Ditahan di Ruang Produksi',
  karantina_retur: 'Karantina Retur',
  dikirim_ke_supplier: 'Dikirim ke Supplier',
  selesai_retur: 'Selesai Retur',
};

const FG_STATUS_ID: Record<FgBatchStatus | FgUnitStatus, string> = {
  pending_scan_in: 'Menunggu Scan-In',
  in_stock: 'Siap Jual',
  depleted: 'Habis Terkirim',
  shipped: 'Terkirim',
  return_pending_qc: 'Retur Menunggu QC',
};

const INV_CATEGORY_ID: Record<InventoryCategory, string> = {
  aksesoris: 'Aksesoris',
  sparepart: 'Sparepart',
  kemasan: 'Kemasan',
};

export const GlobalQrQuickModal: React.FC<GlobalQrQuickModalProps> = ({ open, onClose }) => {
  const {
    currentUser,
    companySettings,
    fabricRolls,
    fabricMotifs,
    fgBatches,
    fgUnits,
    spks,
    spkMotifs,
    models,
    inventoryItems,
    navigateToTab,
  } = useAloraStore();

  const [scannedResult, setScannedResult] = useState<ResolvedQrEntity | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const resultDialogRef = useRef<HTMLDivElement | null>(null);

  const allowedTabs = useMemo(
    () => getEffectiveAllowedTabs(currentUser, companySettings.enablePayrollModule),
    [currentUser, companySettings.enablePayrollModule]
  );

  const handleClose = useCallback(() => {
    setScannedResult(null);
    setNotFoundCode(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      setScannedResult(null);
      setNotFoundCode(null);
    }
  }, [open]);

  const isResultScreen = open && Boolean(scannedResult || notFoundCode);
  useModalDialogA11y({
    open: isResultScreen,
    containerRef: resultDialogRef,
    onClose: handleClose,
  });

  if (!open) return null;

  const stripPrefix = (norm: string): string => {
    if (norm.startsWith('ROLL')) return norm.slice(4).replace(/^-+/, '');
    if (norm.startsWith('FG')) return norm.slice(2).replace(/^-+/, '');
    return norm;
  };

  const resolveScannedCode = (rawCode: string) => {
    const clean = normalizeQrPayload(rawCode);
    const stripped = stripPrefix(clean);
    setNotFoundCode(null);

    const matchedRoll = fabricRolls.find(
      (r) =>
        normalizeQrPayload(r.qrCode) === clean ||
        normalizeQrPayload(r.qrCode) === stripped
    );

    if (matchedRoll) {
      const motif = fabricMotifs.find((m) => m.id === matchedRoll.motifId);
      const spk = matchedRoll.spkId
        ? spks.find((s) => s.id === matchedRoll.spkId)
        : undefined;
      const originSpk =
        !spk && matchedRoll.previousSpkIdBeforeReturn
          ? spks.find((s) => s.id === matchedRoll.previousSpkIdBeforeReturn)
          : undefined;
      const fabricIntent: NavIntent =
        matchedRoll.status === 'karantina_retur' ||
        matchedRoll.status === 'dikirim_ke_supplier' ||
        matchedRoll.status === 'selesai_retur'
          ? { subTab: 'retur_supplier' }
          : matchedRoll.status === 'pending_scan_in' || matchedRoll.status === 'menunggu_kembali_rak'
            ? { subTab: 'scan_spk' }
            : { subTab: 'stok_masuk' };
      setScannedResult({
        code: matchedRoll.qrCode,
        kindLabel: 'Roll Kain Mentah',
        title: motif
          ? `${motif.motifCode} — ${motif.motifName} (${motif.colorVariant})`
          : matchedRoll.qrCode,
        subtitle: `Roll #${matchedRoll.rollNumber} • ${formatQty(matchedRoll.yardInitial, 'yd')} • Rak ${matchedRoll.rackLocation}${
          spk ? ` • ${spk.spkCode}` : originSpk ? ` • Asal ${originSpk.spkCode}` : ''
        }${matchedRoll.lastReceivingLocation ? ` • Terima ${matchedRoll.lastReceivingLocation}` : ''}${
          matchedRoll.returnToRackReason ? ` • ${matchedRoll.returnToRackReason}` : ''
        }`,
        statusLabel: ROLL_STATUS_ID[matchedRoll.status],
        thumbnailSrc: motif?.photoUrl,
        thumbnailFallbackCode: motif?.motifCode ?? matchedRoll.qrCode,
        recommendedTabs: [
          { tab: 'gudang_kain', label: 'Buka Gudang Kain', intent: fabricIntent },
          { tab: 'produksi_cutting_jahit', label: 'Buka Produksi & QC' },
        ],
      });
      playScanTone('scan_inspect');
      return;
    }

    const matchedBatch = fgBatches.find(
      (b) =>
        normalizeQrPayload(b.batchQr) === clean ||
        normalizeQrPayload(b.batchQr) === stripped
    );
    const matchedUnit = !matchedBatch
      ? fgUnits.find(
          (u) =>
            normalizeQrPayload(u.unitQr) === clean ||
            normalizeQrPayload(u.unitQr) === stripped
        )
      : undefined;
    const parentBatch = matchedUnit
      ? fgBatches.find((b) => b.id === matchedUnit.batchId)
      : matchedBatch;

    if (parentBatch) {
      const spk = spks.find((s) => s.id === parentBatch.spkId);
      const model = spk ? models.find((m) => m.id === spk.modelId) : undefined;
      const spkMotif = spkMotifs.find((sm) => sm.id === parentBatch.spkMotifId);
      const motif = spkMotif ? fabricMotifs.find((m) => m.id === spkMotif.motifId) : undefined;
      const rawFgStatus = matchedUnit ? matchedUnit.status : parentBatch.status;
      const fgIntent: NavIntent =
        rawFgStatus === 'pending_scan_in'
          ? { subTab: 'scan_masuk_uap' }
          : rawFgStatus === 'return_pending_qc'
            ? { subTab: 'retur_pelanggan' }
            : { subTab: 'stok_ready' };
      const prodIntent: NavIntent | undefined =
        rawFgStatus === 'return_pending_qc' ? { subTab: 'final_qc' } : undefined;
      setScannedResult({
        code: matchedUnit ? matchedUnit.unitQr : parentBatch.batchQr,
        kindLabel: matchedUnit ? 'Unit Barang Jadi (Polybag)' : 'Batch Barang Jadi',
        title: `${model?.modelName ?? 'Barang Jadi'} — Grade ${parentBatch.grade}`,
        subtitle: `${spk?.spkCode ?? '-'} • Ukuran ${matchedUnit ? matchedUnit.sizeLabel : parentBatch.sizeLabel} • Rak ${parentBatch.rackLocation} • Stok ${parentBatch.inStockPcs} pcs`,
        statusLabel: FG_STATUS_ID[rawFgStatus],
        thumbnailSrc: model?.samplePhotoUrl,
        thumbnailSecondarySrc: motif?.photoUrl,
        thumbnailSecondaryAlt: motif?.motifName,
        thumbnailFallbackCode: model?.modelCode ?? parentBatch.batchQr,
        recommendedTabs: [
          { tab: 'gudang_jadi', label: 'Buka Gudang Jadi', intent: fgIntent },
          { tab: 'produksi_cutting_jahit', label: 'Buka Produksi & QC', intent: prodIntent },
        ],
      });
      playScanTone('scan_inspect');
      return;
    }

    const matchedInv = inventoryItems.find(
      (item) => normalizeQrPayload(item.skuCode) === clean
    );
    if (matchedInv) {
      setScannedResult({
        code: matchedInv.skuCode,
        kindLabel: 'Aksesoris & Sparepart',
        title: matchedInv.name,
        subtitle: `Stok tersedia: ${formatQty(matchedInv.currentStock, matchedInv.unit)}`,
        statusLabel: INV_CATEGORY_ID[matchedInv.category],
        thumbnailSrc: matchedInv.photoUrl,
        thumbnailFallbackSrc: getInventoryCategoryIconUri(matchedInv.category),
        thumbnailFallbackCode: matchedInv.skuCode,
        recommendedTabs: [
          { tab: 'aksesoris_sparepart', label: 'Buka Aksesoris', intent: { subTab: 'daftar_barang' } },
        ],
      });
      playScanTone('scan_inspect');
      return;
    }

    playScanTone('invalid_qr');
    setScannedResult(null);
    setNotFoundCode(clean);
  };

  if (!scannedResult && !notFoundCode) {
    return (
      <ScannerModal
        open={open}
        mode="single"
        deferSingleSuccessTone
        title="Scan QR Cepat Lintas Gudang"
        subtitle="Pindai stiker QR Roll Kain, Barang Jadi, atau kode SKU Aksesoris"
        onCommitBatch={(codes) => {
          if (codes[0]) resolveScannedCode(codes[0]);
        }}
        onClose={handleClose}
      />
    );
  }

  return (
    <div
      className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Hasil Inspeksi Label QR"
    >
      <div
        ref={resultDialogRef}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            handleClose();
          }
        }}
        className="alora-modal-enter flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-alora-gold/25 bg-alora-navy px-4 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-alora-gold-light" />
            <h3 className="font-display text-sm font-semibold">Hasil Inspeksi Label QR</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Tutup hasil inspeksi label QR"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {scannedResult ? (
            <div className="space-y-3 rounded-xl border border-alora-border bg-alora-linen p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="alora-type-overline">
                  {scannedResult.kindLabel}
                </span>
                <StatusBadge label={scannedResult.statusLabel} tone="navy" />
              </div>
              <div className="flex items-start gap-3">
                <EntityThumbnail
                  src={scannedResult.thumbnailSrc}
                  fallbackSrc={scannedResult.thumbnailFallbackSrc}
                  secondarySrc={scannedResult.thumbnailSecondarySrc}
                  secondaryAlt={scannedResult.thumbnailSecondaryAlt}
                  alt={scannedResult.title}
                  fallbackCode={scannedResult.thumbnailFallbackCode}
                  size="lg"
                />
                <div className="min-w-0 space-y-1">
                  <div className="font-mono text-sm font-bold text-alora-navy">
                    {scannedResult.code}
                  </div>
                  <div className="text-sm font-bold text-[#14171A]">{scannedResult.title}</div>
                  <div className="text-xs tabular-nums text-[#334155]">{scannedResult.subtitle}</div>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                {scannedResult.recommendedTabs
                  .filter((t) => allowedTabs.includes(t.tab))
                  .map((target) => (
                    <button
                      key={target.tab}
                      type="button"
                      onClick={() => {
                        navigateToTab(target.tab, target.intent);
                        handleClose();
                      }}
                      className="inline-flex min-h-11 w-full items-center justify-between rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
                    >
                      <span>{target.label}</span>
                      <ArrowRight className="h-4 w-4 text-alora-gold-light" />
                    </button>
                  ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-alora-danger-border bg-alora-danger-soft p-4 text-xs text-alora-danger-ink">
              Kode QR <strong className="font-mono">{notFoundCode}</strong> belum terdaftar pada stok kain, barang jadi, maupun aksesoris.
            </div>
          )}
        </div>

        <div className="flex shrink-0 gap-2 border-t border-alora-border bg-alora-linen px-5 py-3">
          <button
            type="button"
            onClick={() => {
              primeScanAudio();
              setScannedResult(null);
              setNotFoundCode(null);
            }}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-linen"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Scan QR Lain
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-alora-stone"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
