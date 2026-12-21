import {
  FIELD_CASES,
  FLOW_STAGES,
  FLOW_SVG_EDGES,
  FLOW_SVG_NODES,
  NON_USER_PARTIES,
  SYSTEM_ROLES,
  UC_CASES,
  UC_LINKS,
  UC_NON_USER_ACTORS,
  UC_USER_ACTORS,
  type CaseRow,
  type FlowSvgEdge,
  type FlowSvgNode,
  type NonUserRow,
  type RoleRow,
  type StageRow,
  type UcActor,
  type UcCase,
  type UcLink,
} from './wholeSystemFlowData';

export interface FlowGuideFeatureFlags {
  enablePayrollModule?: boolean;
  enableMultiWarehouse?: boolean;
}

export interface ResolvedFlowGuideDataset {
  stages: readonly StageRow[];
  roles: readonly RoleRow[];
  nonUserParties: readonly NonUserRow[];
  fieldCases: readonly CaseRow[];
  flowNodes: readonly FlowSvgNode[];
  flowEdges: readonly FlowSvgEdge[];
  ucUserActors: readonly UcActor[];
  ucNonUserActors: readonly UcActor[];
  ucCases: readonly UcCase[];
  ucLinks: readonly UcLink[];
  stage3PdfSubtitle: string;
}

export function resolveFlowGuideDataset(flags?: FlowGuideFeatureFlags): ResolvedFlowGuideDataset {
  const enablePayroll = flags?.enablePayrollModule === true;
  if (enablePayroll) {
    return {
      stages: FLOW_STAGES,
      roles: SYSTEM_ROLES,
      nonUserParties: NON_USER_PARTIES,
      fieldCases: FIELD_CASES,
      flowNodes: FLOW_SVG_NODES,
      flowEdges: FLOW_SVG_EDGES,
      ucUserActors: UC_USER_ACTORS,
      ucNonUserActors: UC_NON_USER_ACTORS,
      ucCases: UC_CASES,
      ucLinks: UC_LINKS,
      stage3PdfSubtitle:
        'Detail Pelaku, Input, Output & Cabang Operasional (Tahap 01 s/d 12) dari Hulu Kain hingga Payroll Selisih Rp 0',
    };
  }

  const stages: StageRow[] = FLOW_STAGES.map((row) =>
    row[0] === '12'
      ? [
          '12',
          'hilir',
          'Hilir & Keuangan',
          'Pengiriman Marketplace/Grosir & Valuasi Selisih Rp 0',
          'Admin Gudang -> Marketplace/Grosir/Pasar (Tanpa Akun Login); Admin Finance & Owner',
          'Pengiriman stok keluar, pelunasan nota tertunda, retur supplier, dan Valuasi Aset.',
          'Stok keluar tercatat akurat dan Valuasi Aset menjaga hitung cocok Selisih Rp 0.',
          'Retur pelanggan masuk kembali lewat QC pemeriksaan ulang agar hanya unit layak yang kembali ke stok ready.',
          'Sistem mengubah stok yang keluar menjadi COGS, lalu mencocokkan nilai bahan masuk dengan jumlah rak + produksi + barang jadi + terkirim + retur sehingga Selisih Rp 0.',
          'Marketplace / Grosir / Pasar menerima barang; Owner menerima laporan Valuasi.',
        ]
      : row,
  );

  const roles: RoleRow[] = SYSTEM_ROLES.map((row) => {
    if (row[0] === 'Owner') {
      return [
        row[0],
        row[1],
        row[2],
        'Semua Modul Aktif & Pengaturan',
        'Valuasi aset, HPP/tarif, kelola akun & akses tambahan. Hanya memantau pada aktivitas scan lantai (tanpa input).',
      ];
    }
    if (row[0] === 'Admin Finance') {
      return [
        row[0],
        row[1],
        row[2],
        'Dashboard, Gudang Kain (Nota) & Valuasi',
        'Lengkapi harga Menunggu Nota, tutup retur supplier, hitung COGS/HPP, dan pantau hitung cocok valuasi aset.',
      ];
    }
    return row;
  });

  const nonUserParties: NonUserRow[] = NON_USER_PARTIES.map((row) =>
    row[0] === 'Penjahit / CMT / Tukang Kancing'
      ? [
          row[0],
          'Admin Produksi',
          'Menerima kuota potongan, menyetor hasil jahit langsung ke meja QC, dan memperbaiki Rework sesuai sortir fisik.',
          'Catatan Garapan SPK & Rekap Final QC.',
        ]
      : row,
  );

  const fieldCases: CaseRow[] = FIELD_CASES.map((row) =>
    row[0] === '04'
      ? [
          row[0],
          row[1],
          row[2],
          row[3],
          [
            row[4][0],
            row[4][1],
            'Catatan tanggung jawab 1 pcs Reject atas nama Penjahit B tersimpan rapi pada riwayat QC untuk evaluasi kualitas.',
          ],
          'Unit reject tidak mungkin tercampur ke rak siap jual, posisi fisiknya jelas, dan riwayat pertanggungjawaban tercatat objektif.',
        ]
      : row,
  );

  const flowNodes: FlowSvgNode[] = FLOW_SVG_NODES.filter((n) => n.id !== 'fn-fin-pay').map((n) => {
    if (n.id === 'fn-fin-nota') return { ...n, x: 34, w: 515 };
    if (n.id === 'fn-fin-val') return { ...n, x: 610, w: 515 };
    return n;
  });

  const flowEdges: FlowSvgEdge[] = [
    ...FLOW_SVG_EDGES.filter(
      (e) => e.id !== 'fe-09-pay' && e.id !== 'fe-fn-fp' && e.id !== 'fe-fp-fv',
    ),
    {
      id: 'fe-fn-fv',
      from: 'fn-fin-nota',
      to: 'fn-fin-val',
      path: 'M 549 731 L 606 731',
      tone: 'gold',
      label: 'Harga sah',
      labelX: 577,
      labelY: 723,
    },
  ];

  const ucUserActors: UcActor[] = UC_USER_ACTORS.map((a) => {
    if (a.id === 'uc-act-owner') {
      return {
        ...a,
        subtitle: 'Valuasi, HPP, Tarif & Akun',
        scope:
          'Kontrol penuh valuasi, HPP/tarif, akun & akses tambahan. Hanya memantau pada aktivitas scan lantai (tanpa input).',
        output: 'Keputusan tarif, kebijakan stok & izin akses tambahan.',
      };
    }
    if (a.id === 'uc-act-fin') {
      return {
        ...a,
        subtitle: 'Menunggu Nota, Retur & COGS',
        scope:
          'Lengkapi harga Menunggu Nota, tutup retur supplier, hitung COGS/HPP & jaga hitung cocok valuasi aset.',
        input: 'Nota pembelian kain, SJ Retur A4 & rekap mutasi produksi.',
        output: 'Harga roll lunas, penyelesaian retur & valuasi Selisih Rp 0.',
        evidence: 'Panel Menunggu Nota, Rekap HPP & Laporan Valuasi A4.',
      };
    }
    return a;
  });

  const ucNonUserActors: UcActor[] = UC_NON_USER_ACTORS.map((a) =>
    a.id === 'uc-ext-jht'
      ? {
          ...a,
          scope:
            'Pekerja borongan tanpa login; menerima potongan, setor hasil ke meja QC & perbaiki Rework sesuai sortir fisik.',
          evidence: 'Catatan Garapan SPK & Rekap QC.',
        }
      : a,
  );

  const ucCases: UcCase[] = UC_CASES.map((c) => {
    if (c.id === 'uc-09') {
      return {
        ...c,
        title: 'Pelunasan Menunggu Nota, Retur & COGS',
        scope: 'Input harga nota tertunda, tutup retur supplier, dan pencatatan COGS/HPP seri produksi.',
        input: 'Nota supplier, SJ Retur A4 & rekap hasil produksi.',
        output: 'HPP terkalkulasi ulang & klaim retur supplier terselesaikan.',
        evidence: 'Panel Menunggu Nota & Laporan COGS/Retur.',
      };
    }
    if (c.id === 'uc-10') {
      return {
        ...c,
        scope:
          'Hitung cocok seluruh pos aset pabrik Selisih Rp 0, pengaturan tarif HPP, kelola akun & akses tambahan.',
      };
    }
    return c;
  });

  const ucLinks: UcLink[] = UC_LINKS.filter((l) => l.id !== 'pl-jht-09').map((l) =>
    l.id === 'ul-ow-09' ? { ...l, note: 'Atur Tarif & HPP' } : l.id === 'ul-fn-09' ? { ...l, note: 'Pelunasan Nota & HPP' } : l,
  );

  return {
    stages,
    roles,
    nonUserParties,
    fieldCases,
    flowNodes,
    flowEdges,
    ucUserActors,
    ucNonUserActors,
    ucCases,
    ucLinks,
    stage3PdfSubtitle:
      'Detail Pelaku, Input, Output & Cabang Operasional (Tahap 01 s/d 12) dari Hulu Kain hingga Valuasi Selisih Rp 0',
  };
}
