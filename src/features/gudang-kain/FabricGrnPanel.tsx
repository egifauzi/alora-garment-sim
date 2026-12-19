import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, Printer, QrCode } from 'lucide-react';
import { ConfirmDialog, HorizontalScrollSlider } from '../../components/shared';
import { getWarehouseNameById } from '../../data/seedWarehouses';
import { resolveRepeatOrderMotif } from '../../domain/quotaGuards';
import { filterWarehousesForActor, resolveActorScopedDefaultWarehouseId } from '../../domain/warehouseAccessGuards';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled, type FabricMotif, type FabricRoll } from '../../types';
import { canViewFinancials, formatQty } from '../../utils/formatters';
import { compressImageFile } from '../../utils/imageCompressor';
import { FabricGrnFieldsGrid } from './FabricGrnFieldsGrid';
import { FabricGrnRollEditor, NewFabricTypeForm } from './FabricGrnRollEditor';
import { ManageFabricTypesModal } from './ManageFabricTypesModal';
import { padRollNum } from './fabricUiHelpers';

interface FabricGrnPanelProps {
  defaultWarehouseId?: string;
  onNotify: (ok: boolean, text: string) => void;
  onPrintRolls: (rolls: FabricRoll[], motifOverride?: FabricMotif) => void;
  onJumpToScanIn?: () => void;
}

export const FabricGrnPanel: React.FC<FabricGrnPanelProps> = ({ defaultWarehouseId, onNotify, onPrintRolls, onJumpToScanIn }) => {
  const {
    currentUser, companySettings, warehouses, fabricTypes, fabricMotifs, fabricRolls,
    addFabricType, deleteFabricType, setFabricTypeActive, receiveFabricRolls, afterServerConfirm,
  } = useAloraStore();
  const showMultiWh = isMultiWarehouseEnabled(companySettings);

  const activeFabricTypes = useMemo(() => fabricTypes.filter((t) => t.isActive !== false), [fabricTypes]);
  const activeRawWarehouses = useMemo(
    () => filterWarehousesForActor(currentUser, warehouses).filter((w) => w.isActive && w.supportsRawFabric),
    [currentUser, warehouses],
  );
  const showFinancials = canViewFinancials(currentUser);

  const [expanded, setExpanded] = useState(true);
  const [showNewType, setShowNewType] = useState(false);
  const [expandRevealSeq, setExpandRevealSeq] = useState(0);
  const [newTypeRevealSeq, setNewTypeRevealSeq] = useState(0);
  const grnBodyRef = useRef<HTMLDivElement | null>(null);
  const newTypeWrapRef = useRef<HTMLDivElement | null>(null);
  const [manageTypesOpen, setManageTypesOpen] = useState(false);
  const [fabricTypeId, setFabricTypeId] = useState(activeFabricTypes[0]?.id ?? '');
  const [motifName, setMotifName] = useState('');
  const [colorVariant, setColorVariant] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [warehouseId, setWarehouseId] = useState(() =>
    defaultWarehouseId && activeRawWarehouses.some((w) => w.id === defaultWarehouseId)
      ? defaultWarehouseId
      : resolveActorScopedDefaultWarehouseId(currentUser, activeRawWarehouses, { allowAllWhenUnset: false, assetKind: 'fabric_roll' }),
  );
  const [rackLocation, setRackLocation] = useState('AREA-TERIMA');
  const [minStockYards, setMinStockYards] = useState(120);
  const [pendingFinance, setPendingFinance] = useState(() => !showFinancials);
  const effectivePendingFinance = !showFinancials || pendingFinance;
  const [pricePerYardRp, setPricePerYardRp] = useState(0);
  const [forceNewLot, setForceNewLot] = useState(false);
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoMeta, setPhotoMeta] = useState('');
  const [rollYards, setRollYards] = useState<Array<number | null>>([null]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastSaved, setLastSaved] = useState<{ motif: FabricMotif; rolls: FabricRoll[] } | null>(null);
  const grnMut = useConfirmedMutation(afterServerConfirm);
  const addTypeMut = useConfirmedMutation(afterServerConfirm);

  useFormRevealAndFocus({
    targetRef: grnBodyRef,
    revealSeq: expandRevealSeq,
    firstFieldSelector: 'input[aria-label="Nama Motif Kain"], input:not([disabled])',
  });
  useFormRevealAndFocus({
    targetRef: newTypeWrapRef,
    revealSeq: newTypeRevealSeq,
    firstFieldSelector: 'input[data-alora-new-type-code="true"], input:not([disabled])',
  });

  useEffect(() => {
    setPendingFinance(!showFinancials);
  }, [showFinancials]);

  useEffect(() => {
    if (defaultWarehouseId && activeRawWarehouses.some((w) => w.id === defaultWarehouseId)) {
      setWarehouseId(defaultWarehouseId);
    } else if (activeRawWarehouses.length > 0 && !activeRawWarehouses.some((w) => w.id === warehouseId)) {
      setWarehouseId(resolveActorScopedDefaultWarehouseId(currentUser, activeRawWarehouses, { allowAllWhenUnset: false, assetKind: 'fabric_roll' }));
    }
  }, [defaultWarehouseId, activeRawWarehouses, currentUser, warehouseId]);

  useEffect(() => {
    if (!defaultWarehouseId) {
      setWarehouseId(resolveActorScopedDefaultWarehouseId(currentUser, activeRawWarehouses, { allowAllWhenUnset: false, assetKind: 'fabric_roll' }));
    }
  }, [currentUser?.id, currentUser?.defaultWarehouseId, defaultWarehouseId, activeRawWarehouses]);

  useEffect(() => {
    if (activeFabricTypes.length === 0) {
      if (fabricTypeId !== '') setFabricTypeId('');
    } else if (!activeFabricTypes.some((t) => t.id === fabricTypeId)) {
      setFabricTypeId(activeFabricTypes[0].id);
    }
  }, [activeFabricTypes, fabricTypeId]);

  useEffect(() => {
    if (lastSaved && !fabricMotifs.some((m) => m.id === lastSaved.motif.id)) setLastSaved(null);
  }, [fabricMotifs, lastSaved]);

  const selectedType = useMemo(
    () => activeFabricTypes.find((t) => t.id === fabricTypeId),
    [activeFabricTypes, fabricTypeId]
  );

  const resolution = useMemo(
    () =>
      resolveRepeatOrderMotif({
        fabricTypeId,
        motifName: motifName.trim() || 'Motif Baru',
        colorVariant,
        fabricTypeCode: selectedType?.code ?? 'KAIN',
        incomingRollCount: Math.max(1, rollYards.length),
        existingMotifs: fabricMotifs,
        existingRolls: fabricRolls,
        forceNewLot,
      }),
    [fabricTypeId, motifName, colorVariant, selectedType, rollYards.length, fabricMotifs, fabricRolls, forceNewLot]
  );

  useEffect(() => {
    if (!resolution.hasActiveMatch && forceNewLot) setForceNewLot(false);
  }, [resolution.hasActiveMatch, forceNewLot]);

  const totalYards = useMemo(
    () => rollYards.reduce<number>((sum, y) => sum + (y !== null && Number.isFinite(y) && y > 0 ? y : 0), 0),
    [rollYards]
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoUrl(compressed.dataUrl);
      setPhotoMeta(`${compressed.width}x${compressed.height}px • ${(compressed.sizeBytes / 1024).toFixed(0)} KB`);
    } catch (err) {
      onNotify(false, err instanceof Error ? err.message : 'Gagal kompresi foto.');
    }
  };

  const handleValidateBeforeConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fabricTypeId) return onNotify(false, 'Pilih jenis bahan terlebih dahulu.');
    if (!motifName.trim()) return onNotify(false, 'Nama motif wajib diisi.');
    if (rollYards.length === 0) return onNotify(false, 'Tambahkan minimal 1 roll kain.');
    const badIdx = rollYards.findIndex((y) => y === null || !Number.isFinite(y) || y <= 0);
    if (badIdx !== -1) {
      const code = padRollNum(resolution.startRollNumber + badIdx);
      const val = rollYards[badIdx];
      return onNotify(false, val === null ? `Panjang yard untuk ${code} belum diisi.` : `Panjang yard untuk ${code} tidak valid (wajib lebih dari 0 Yard).`);
    }
    if (!effectivePendingFinance && pricePerYardRp <= 0) {
      return onNotify(false, 'Isi harga beli per yard atau centang Menunggu Nota.');
    }
    grnMut.clearSubmitError();
    setConfirmOpen(true);
  };

  const handleExecuteGrn = () => {
    const validYards = rollYards.filter((y): y is number => y !== null && Number.isFinite(y) && y > 0);
    if (validYards.length !== rollYards.length || validYards.length === 0) return;

    grnMut.runConfirmedMutation({
      mutate: () =>
        receiveFabricRolls({
          fabricTypeId,
          motifName: motifName.trim(),
          colorVariant: colorVariant.trim() || 'Standar',
          photoUrl: photoUrl || undefined,
          minStockYards,
          supplierName: supplierName.trim() || 'Supplier Umum',
          warehouseId: warehouseId || undefined,
          rackLocation: rackLocation.trim() || 'AREA-TERIMA',
          rollYards: validYards,
          rollCount: validYards.length,
          yardPerRoll: validYards[0],
          pricePerYardRp: effectivePendingFinance ? 0 : pricePerYardRp,
          priceStatus: effectivePendingFinance ? 'pending_finance' : 'confirmed',
          forceNewLot,
        }),
      onConfirmed: (res) => {
        setConfirmOpen(false);
        onNotify(true, res.message);
        if (res.data) {
          const saved = res.data;
          setLastSaved(saved);
          setMotifName('');
          setColorVariant('');
          setPhotoUrl('');
          setPhotoMeta('');
          setPricePerYardRp(0);
          setPendingFinance(!showFinancials);
          setForceNewLot(false);
          setRollYards([null]);
          onPrintRolls(saved.rolls, saved.motif);
        }
      },
      onRejected: (msg) => onNotify(false, msg),
    });
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div>
          <h3 className="alora-type-subheading">Registrasi Kain Masuk &amp; Label QR Roll</h3>
          <p className="alora-type-caption mt-0.5">
            Catat yard tiap roll kain baru atau repeat order beserta stiker QR.
          </p>
        </div>
        {lastSaved ? (
          <HorizontalScrollSlider ariaLabel="Aksi registrasi kain masuk" fadeBg="linen" className="w-full max-w-full sm:w-auto" trackClassName="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto sm:gap-2">
            <button type="button" onClick={() => onPrintRolls(lastSaved.rolls, lastSaved.motif)} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2.5 py-2 text-[0.6875rem] font-semibold text-alora-navy hover:border-alora-navy sm:min-h-10 sm:px-3 sm:text-xs">
              <Printer className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" />
              <span>{lastSaved.rolls.length > 1 ? `Cetak QR (${lastSaved.rolls.length})` : 'Cetak QR'}</span>
            </button>
            {onJumpToScanIn ? (
              <button type="button" onClick={onJumpToScanIn} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-gold/60 bg-alora-navy px-2.5 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light sm:min-h-10 sm:px-3 sm:text-xs">
                <QrCode className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" aria-hidden="true" />
                <span>Lanjut Scan Masuk Rak</span>
              </button>
            ) : null}
            <button type="button" aria-expanded={expanded} aria-controls="alora-fabric-grn-form-panel" onClick={() => { const next = !expanded; setExpanded(next); if (next) setExpandRevealSeq((seq) => seq + 1); }} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2.5 py-2 text-[0.6875rem] font-semibold text-[#14171A] hover:bg-alora-stone sm:min-h-10 sm:px-3 sm:text-xs">
              <ChevronDown className="alora-chevron h-4 w-4 shrink-0" data-open={expanded} />
              <span>{expanded ? 'Tutup Form' : 'Input Kain Masuk'}</span>
            </button>
          </HorizontalScrollSlider>
        ) : (
          <button type="button" aria-expanded={expanded} aria-controls="alora-fabric-grn-form-panel" onClick={() => { const next = !expanded; setExpanded(next); if (next) setExpandRevealSeq((seq) => seq + 1); }} className="inline-flex min-h-11 w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-stone sm:min-h-10 sm:w-auto">
            <ChevronDown className="alora-chevron h-4 w-4 shrink-0" data-open={expanded} />
            <span>{expanded ? 'Tutup Form' : 'Input Kain Masuk'}</span>
          </button>
        )}
      </div>

      {expanded ? (
        <div id="alora-fabric-grn-form-panel" ref={grnBodyRef} className="scroll-mt-28 p-4 sm:p-5">
          {showNewType ? (
            <div id="alora-new-fabric-type-form" ref={newTypeWrapRef} className="scroll-mt-28">
              <NewFabricTypeForm
                isSubmitting={addTypeMut.isSubmitting}
                errorMessage={addTypeMut.submitError}
                onClearError={addTypeMut.clearSubmitError}
                onAdd={(code, name, desc, onConfirmedReset) => {
                  addTypeMut.runConfirmedMutation({
                    mutate: () => addFabricType(code, name, desc),
                    onConfirmed: (res) => {
                      onConfirmedReset?.();
                      onNotify(true, res.message);
                      if (res.data) setFabricTypeId(res.data.id);
                      setShowNewType(false);
                    },
                    onRejected: (msg) => onNotify(false, msg),
                  });
                }}
                onClose={() => {
                  if (addTypeMut.isSubmitting) return;
                  addTypeMut.clearSubmitError();
                  setShowNewType(false);
                }}
              />
            </div>
          ) : null}

          <form onSubmit={handleValidateBeforeConfirm} className="space-y-4">
            <FabricGrnFieldsGrid
              fabricTypes={activeFabricTypes}
              fabricMotifs={fabricMotifs}
              fabricRolls={fabricRolls}
              fabricTypeId={fabricTypeId}
              onChangeFabricTypeId={setFabricTypeId}
              showNewType={showNewType}
              newTypeFormId="alora-new-fabric-type-form"
              onToggleNewType={() => {
                const next = !showNewType;
                setShowNewType(next);
                if (next) setNewTypeRevealSeq((seq) => seq + 1);
              }}
              onOpenManageTypes={() => setManageTypesOpen(true)}
              motifName={motifName}
              onChangeMotifName={setMotifName}
              colorVariant={colorVariant}
              onChangeColorVariant={setColorVariant}
              resolution={resolution}
              forceNewLot={forceNewLot}
              onChangeForceNewLot={setForceNewLot}
              supplierName={supplierName}
              onChangeSupplierName={setSupplierName}
              warehouses={showMultiWh ? activeRawWarehouses : []}
              warehouseId={warehouseId}
              onChangeWarehouseId={setWarehouseId}
              rackLocation={rackLocation}
              onChangeRackLocation={setRackLocation}
              minStockYards={minStockYards}
              onChangeMinStockYards={setMinStockYards}
              showFinancials={showFinancials}
              pendingFinance={effectivePendingFinance}
              onChangePendingFinance={setPendingFinance}
              pricePerYardRp={pricePerYardRp}
              onChangePricePerYardRp={setPricePerYardRp}
              photoUrl={photoUrl}
              photoMeta={photoMeta}
              onPhotoUpload={handlePhotoUpload}
            />

            <FabricGrnRollEditor
              resolution={resolution}
              rollYards={rollYards}
              onChangeRollYards={setRollYards}
              totalYards={totalYards}
            />

            <div className="flex flex-col gap-3 border-t border-alora-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs text-[#334155] tabular-nums">
                Total akan dibuat:{' '}
                <strong className="font-bold text-[#14171A]">
                  {rollYards.length} Roll ({formatQty(totalYards, 'Yard')})
                </strong>
              </span>
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-5 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
              >
                <Plus className="h-4 w-4 text-alora-gold" />
                <span>Simpan Kain Masuk &amp; Cetak QR</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <ManageFabricTypesModal
        open={manageTypesOpen}
        fabricTypes={fabricTypes}
        fabricMotifs={fabricMotifs}
        onDeleteFabricType={deleteFabricType}
        onSetFabricTypeActive={setFabricTypeActive}
        onAddFabricType={addFabricType}
        onNotify={onNotify}
        onClose={() => setManageTypesOpen(false)}
      />

      <ConfirmDialog
        open={confirmOpen}
        title="Simpan Registrasi Kain Masuk"
        description="Roll kain baru akan masuk daftar tunggu scan rak dan langsung membuka jendela cetak stiker QR."
        confirmLabel="Simpan & Cetak QR"
        details={[
          { label: 'Motif & Warna', value: `${motifName.trim()} (${colorVariant.trim() || 'Standar'})` },
          ...(showMultiWh ? [{ label: 'Lokasi Gudang', value: getWarehouseNameById(warehouseId, warehouses) }] : []),
          { label: 'Kode Motif & Roll', value: `${resolution.motifCode} (${padRollNum(resolution.startRollNumber)}–${padRollNum(resolution.endRollNumber)})` },
          { label: 'Total Roll / Yard', value: `${rollYards.length} Roll • ${formatQty(totalYards, 'Yard')}` },
          { label: 'Status Harga Beli', value: effectivePendingFinance ? 'Menunggu Nota Finance' : 'Terkonfirmasi' },
        ]}
        isSubmitting={grnMut.isSubmitting}
        errorMessage={grnMut.submitError}
        onConfirm={handleExecuteGrn}
        onCancel={() => {
          if (grnMut.isSubmitting) return;
          grnMut.clearSubmitError();
          setConfirmOpen(false);
        }}
      />
    </div>
  );
};
