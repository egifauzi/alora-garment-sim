import React, { useMemo, useState } from 'react';
import { ListLoadMoreBar, ListSearchBar } from '../../components/shared';
import type { FabricMotif, FabricRoll, SuratJalanRetur, UserProfile } from '../../types';
import { SjReturDesktopTable } from './FabricReturDesktopTables';
import { SjReturMobileList } from './FabricReturMobileCards';
import { GUDANG_LIST_PAGE_STEP, filterSuratJalanReturs } from './fabricUiHelpers';

interface FabricSjReturSectionProps {
  suratJalans: SuratJalanRetur[];
  fabricRolls: FabricRoll[];
  motifMap: Map<string, FabricMotif>;
  initialSearch?: string;
  canWrite: boolean;
  canSettle: boolean;
  canPrintA4: boolean;
  showFinancials: boolean;
  currentUser: UserProfile | null;
  onPrint: (sj: SuratJalanRetur) => void;
  onShip: (sj: SuratJalanRetur) => void;
  onSettle: (sj: SuratJalanRetur) => void;
}

export const FabricSjReturSection: React.FC<FabricSjReturSectionProps> = ({
  suratJalans, fabricRolls, motifMap, initialSearch = '', canWrite, canSettle, canPrintA4,
  showFinancials, currentUser, onPrint, onShip, onSettle,
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [limit, setLimit] = useState(GUDANG_LIST_PAGE_STEP);
  const filtered = useMemo(
    () => filterSuratJalanReturs(suratJalans, fabricRolls, motifMap, search),
    [suratJalans, fabricRolls, motifMap, search],
  );
  const visible = useMemo(() => filtered.slice(0, limit), [filtered, limit]);
  const isFiltered = search.trim().length > 0;
  const listProps = {
    suratJalans: visible, fabricRolls, motifMap, canWrite, canSettle, canPrintA4,
    showFinancials, currentUser, isFiltered, onPrint, onShip, onSettle,
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <h3 className="alora-type-subheading">Daftar Surat Jalan Retur Supplier ({suratJalans.length})</h3>
        <p className="alora-type-caption mt-0.5">
          Rak Retur → Tahap 1 Gudang (Selesai Dikirim) → Tahap 2 Finance (Selesai Penyelesaian) → Selesai Retur
        </p>
      </div>

      <ListSearchBar
        value={search}
        onChange={(next) => { setSearch(next); setLimit(GUDANG_LIST_PAGE_STEP); }}
        placeholder="Cari nomor SJ, supplier, kode QR roll, atau status..."
        ariaLabel="Cari surat jalan retur"
        shownCount={filtered.length}
        totalCount={suratJalans.length}
        unitLabel="SJ"
      />

      <div className="md:max-h-[65vh] md:overflow-auto">
        <SjReturMobileList {...listProps} />
        <SjReturDesktopTable {...listProps} />
      </div>

      <ListLoadMoreBar
        shownCount={visible.length}
        totalCount={filtered.length}
        step={GUDANG_LIST_PAGE_STEP}
        unitLabel="SJ"
        onLoadMore={() => setLimit((prev) => prev + GUDANG_LIST_PAGE_STEP)}
      />
    </div>
  );
};
