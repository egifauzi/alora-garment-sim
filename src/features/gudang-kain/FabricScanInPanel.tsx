import React, { useMemo, useState } from 'react';
import { ArrowDownToLine, QrCode } from 'lucide-react';
import {
  AloraSelect, AtelierChoiceCard, EntityThumbnail, ListLoadMoreBar,
  ListSearchBar, LogTimestampGrid, StatusBadge,
} from '../../components/shared';
import type { FabricMotif, FabricRoll, ProductionSpk, WarehouseSite } from '../../types';
import { formatQty } from '../../utils/formatters';
import { resolveWarehouseCode } from './fabricScanSpkHelpers';
import { GUDANG_LIST_PAGE_STEP, filterPendingOrKarantinaRolls, padRollNum } from './fabricUiHelpers';

export type ScanInEntryType = 'supplier_receipt' | 'return_from_gelar';

export interface FabricScanInPanelProps {
  canWrite: boolean;
  rackTarget: string;
  rackInputRef: React.RefObject<HTMLInputElement | null>;
  pendingScanInRolls: FabricRoll[];
  returnFromGelarRolls?: FabricRoll[];
  entryType?: ScanInEntryType;
  receivingLocation?: string;
  warehouses?: readonly WarehouseSite[];
  targetWarehouseId?: string;
  onChangeTargetWarehouseId?: (warehouseId: string) => void;
  motifMap: Map<string, FabricMotif>;
  spkMap?: ReadonlyMap<string, ProductionSpk>;
  onChangeEntryType?: (next: ScanInEntryType) => void;
  onChangeReceivingLocation?: (value: string) => void;
  onChangeRackTarget: (value: string) => void;
  onOpenScanIn: () => void;
}

export const FabricScanInPanel: React.FC<FabricScanInPanelProps> = ({
  canWrite, rackTarget, rackInputRef, pendingScanInRolls, returnFromGelarRolls = [],
  entryType = 'supplier_receipt',
  receivingLocation = entryType === 'return_from_gelar' ? 'Ruang Produksi' : 'Gudang Kain',
  warehouses, targetWarehouseId, onChangeTargetWarehouseId, motifMap, spkMap,
  onChangeEntryType, onChangeReceivingLocation, onChangeRackTarget, onOpenScanIn,
}) => {
  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(GUDANG_LIST_PAGE_STEP);

  const activeRolls = entryType === 'return_from_gelar' ? returnFromGelarRolls : pendingScanInRolls;
  const handleSearchChange = (next: string) => { setSearch(next); setVisibleLimit(GUDANG_LIST_PAGE_STEP); };
  const filteredRolls = useMemo(() => filterPendingOrKarantinaRolls(activeRolls, motifMap, search), [activeRolls, motifMap, search]);
  const visibleRolls = useMemo(() => filteredRolls.slice(0, visibleLimit), [filteredRolls, visibleLimit]);

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <div className="flex items-center gap-2">
          <ArrowDownToLine className="h-4 w-4 text-alora-navy" />
          <h3 className="alora-type-subheading">
            {canWrite ? 'Scan Masuk Roll ke Rak' : 'Antrean Roll Menunggu Scan Masuk'}
          </h3>
        </div>
        <StatusBadge label={`${activeRolls.length} Menunggu`} tone={activeRolls.length > 0 ? 'warning' : 'neutral'} />
      </div>

      <div className="flex-1 space-y-4 p-5">
        {onChangeEntryType && canWrite ? (
          <div role="radiogroup" aria-label="Jenis penerimaan scan masuk roll kain" className="alora-choice-group grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
            <AtelierChoiceCard
              mode="radio" selected={entryType === 'supplier_receipt'}
              onSelect={() => { onChangeEntryType('supplier_receipt'); setVisibleLimit(GUDANG_LIST_PAGE_STEP); }}
              label="Terima barang dari supplier" subtitle={`${pendingScanInRolls.length} Roll baru`} className="w-full"
            />
            <AtelierChoiceCard
              mode="radio" selected={entryType === 'return_from_gelar'}
              onSelect={() => { onChangeEntryType('return_from_gelar'); setVisibleLimit(GUDANG_LIST_PAGE_STEP); }}
              label="Pengembalian dari meja gelar (motif lain satu SPK cacat)"
              subtitle={`${returnFromGelarRolls.length} Roll menunggu kembali`} className="w-full"
            />
          </div>
        ) : onChangeEntryType ? (
          <div role="tablist" aria-label="Filter antrean roll menunggu scan masuk" className="grid grid-cols-2 gap-1.5 rounded-xl border border-alora-border bg-alora-linen p-1 text-xs">
            {([['supplier_receipt', `Kedatangan Supplier (${pendingScanInRolls.length})`], ['return_from_gelar', `Pengembalian Gelar (${returnFromGelarRolls.length})`]] as const).map(([typeKey, label]) => (
              <button
                key={typeKey} type="button" role="tab" aria-selected={entryType === typeKey}
                onClick={() => { onChangeEntryType(typeKey); setVisibleLimit(GUDANG_LIST_PAGE_STEP); }}
                className={`min-h-10 rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${entryType === typeKey ? 'bg-alora-navy text-white' : 'text-[#334155] hover:bg-white'}`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {canWrite ? (
          <div className="space-y-2.5">
            {warehouses && warehouses.length > 0 && onChangeTargetWarehouseId ? (
              <div>
                <label htmlFor="fabric-scan-in-warehouse" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Gudang Tujuan Scan-In
                </label>
                <AloraSelect
                  id="fabric-scan-in-warehouse" aria-label="Gudang Tujuan Scan-In"
                  value={targetWarehouseId ?? ''} onChange={(e) => onChangeTargetWarehouseId(e.target.value)}
                  className="min-w-0 w-full font-medium"
                >
                  {warehouses.map((wh) => (
                    <option key={wh.id} value={wh.id}>{wh.name} ({wh.code})</option>
                  ))}
                </AloraSelect>
              </div>
            ) : null}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {onChangeReceivingLocation ? (
                <div>
                  <label htmlFor="fabric-scan-in-receiving-loc" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                    Lokasi Terima
                  </label>
                  <input
                    id="fabric-scan-in-receiving-loc" name="receivingLocation" type="text" autoComplete="off"
                    value={receivingLocation} onChange={(e) => onChangeReceivingLocation(e.target.value)}
                    placeholder={entryType === 'return_from_gelar' ? 'Ruang Produksi' : 'Gudang Kain'}
                    className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
                  />
                </div>
              ) : null}
              <div className={onChangeReceivingLocation ? '' : 'sm:col-span-2'}>
                <label htmlFor="fabric-scan-in-rack-target" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Lokasi Rak Tujuan
                </label>
                <input
                  id="fabric-scan-in-rack-target" name="rackTarget" ref={rackInputRef} type="text" autoComplete="off"
                  value={rackTarget} onChange={(e) => onChangeRackTarget(e.target.value.toUpperCase())} placeholder="Contoh: BP-A1"
                  className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs uppercase text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>
            <button
              type="button" onClick={onOpenScanIn}
              className="inline-flex min-h-11 sm:min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              <QrCode className="h-4 w-4 text-alora-gold" />
              <span>{entryType === 'return_from_gelar' ? 'Scan Terima Kembali ke Rak' : 'Scan Masuk ke Rak'}</span>
            </button>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-xl border border-alora-border bg-white">
          <ListSearchBar
            compact value={search} onChange={handleSearchChange}
            placeholder="Cari kode QR roll, motif, atau warna..." ariaLabel="Cari roll menunggu scan masuk"
            shownCount={filteredRolls.length} totalCount={activeRolls.length} unitLabel="Roll"
          />

          <div className="max-h-64 divide-y divide-alora-border overflow-y-auto md:max-h-80">
            {activeRolls.length === 0 ? (
              <div className="bg-alora-linen/60 px-4 py-7 text-center text-xs text-[#334155]">
                {entryType === 'return_from_gelar'
                  ? 'Tidak ada roll pengembalian dari meja gelar yang menunggu diterima di rak.'
                  : 'Seluruh roll kain sudah tersimpan di rak gudang.'}
              </div>
            ) : visibleRolls.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-alora-muted">
                Tidak ada roll menunggu scan masuk yang cocok dengan pencarian.
              </div>
            ) : (
              visibleRolls.map((roll) => {
                const motif = motifMap.get(roll.motifId);
                const originSpk = roll.previousSpkIdBeforeReturn ? spkMap?.get(roll.previousSpkIdBeforeReturn) : undefined;
                return (
                  <div key={roll.id} className="space-y-2 p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <EntityThumbnail src={motif?.photoUrl} alt={motif?.motifName ?? roll.motifId} fallbackCode={motif?.motifCode} size="sm" />
                        <div className="min-w-0">
                          <div className="font-bold text-[#14171A]">
                            <span className="font-mono">{roll.qrCode}</span>{' '}
                            <span className="tabular-nums text-alora-navy">({padRollNum(roll.rollNumber)})</span>
                          </div>
                          <div className="mt-0.5 break-words font-medium text-[#14171A]">
                            {motif?.motifName ?? roll.motifId} • {motif?.colorVariant}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-sm font-bold tabular-nums text-alora-navy">{formatQty(roll.yardInitial, 'Yd')}</div>
                        {warehouses && warehouses.length > 0 ? (
                          <span className="alora-code-mono mt-0.5 inline-block rounded border border-alora-border bg-alora-linen px-1.5 py-0.5 text-xs font-semibold text-alora-navy">
                            {resolveWarehouseCode(roll.warehouseId, warehouses)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    {entryType === 'return_from_gelar' ? (
                      <div className="break-words text-xs text-[#334155]">
                        {originSpk ? `Asal ${originSpk.spkCode} • ` : ''}
                        {roll.returnToRackReason || 'Pengembalian dari meja gelar'}
                      </div>
                    ) : (
                      <LogTimestampGrid iso={roll.receivedAt} dateLabel="Tanggal Terima" timeLabel="Waktu" />
                    )}
                  </div>
                );
              })
            )}
          </div>

          <ListLoadMoreBar
            compact shownCount={visibleRolls.length} totalCount={filteredRolls.length}
            step={GUDANG_LIST_PAGE_STEP} unitLabel="Roll"
            onLoadMore={() => setVisibleLimit((prev) => prev + GUDANG_LIST_PAGE_STEP)}
          />
        </div>
      </div>
    </div>
  );
};
