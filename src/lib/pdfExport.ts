import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AssetRecord,
  DebtRecord,
  ReceivableRecord,
  SETTLEMENT_STATUS_LABELS,
  SheetMetadata,
  TargetRecord,
  TransactionWithBalance,
} from '../types/cashbook';
import {
  formatDateDisplay,
  formatReturnPct,
  formatRupiah,
  formatSignedRupiah,
  getAssetPeriodLabel,
  getNilaiInvestasi,
  getRowWallet,
  getSignedImbalHasil,
  getTodayLocalISO,
  getWalletShortLabel,
  normalizeAssetReturnType,
} from './format';

export interface PdfRecapInput {
  meta: SheetMetadata;
  start: string;
  end: string;
  rows: TransactionWithBalance[];
  totals: {
    masuk: number;
    keluar: number;
    selisih: number;
    saldoAkhir: number;
  };
  walletSummary?: {
    bankSaldo: number;
    cashSaldo: number;
  };
}

export function generateRecapPdf(input: PdfRecapInput): string {
  const { meta, start, end, rows, totals, walletSummary } = input;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;

  // Maroon accent bar with thin champagne gold rule
  doc.setFillColor(88, 17, 30);
  doc.rect(marginX, 11.5, pageWidth - marginX * 2, 1.5, 'F');
  doc.setFillColor(201, 168, 106);
  doc.rect(marginX, 13, pageWidth - marginX * 2, 0.6, 'F');

  doc.setTextColor(31, 23, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(meta.pdfTitle, marginX, 21.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(92, 79, 80);
  doc.text(
    `Periode: ${formatDateDisplay(start)} s.d. ${formatDateDisplay(end)}   |   ${rows.length} transaksi`,
    marginX,
    27.5,
  );

  const printedAt = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
  doc.text(`Dicetak: ${printedAt}`, pageWidth - marginX, 27.5, {
    align: 'right',
  });

  // Summary table
  const summaryHead = walletSummary
    ? [
        'Total Masuk',
        'Total Keluar',
        'Selisih Periode',
        meta.saldoBankLabel || 'Saldo Bank Keluarga',
        meta.saldoCashLabel || 'Saldo Cash Keluarga',
      ]
    : ['Total Masuk', 'Total Keluar', 'Selisih Periode', `${meta.saldoLabel} Akhir`];

  const summaryBody = walletSummary
    ? [
        formatRupiah(totals.masuk),
        formatRupiah(totals.keluar),
        formatRupiah(totals.selisih),
        formatRupiah(walletSummary.bankSaldo),
        formatRupiah(walletSummary.cashSaldo),
      ]
    : [
        formatRupiah(totals.masuk),
        formatRupiah(totals.keluar),
        formatRupiah(totals.selisih),
        formatRupiah(totals.saldoAkhir),
      ];

  autoTable(doc, {
    startY: 32,
    margin: { left: marginX, right: marginX },
    head: [summaryHead],
    body: [summaryBody],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: walletSummary ? 8.5 : 9.5,
      cellPadding: walletSummary ? 2.8 : 3.4,
      lineColor: [231, 223, 216],
      lineWidth: 0.25,
      textColor: [31, 23, 24],
      halign: 'right',
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: walletSummary
      ? {
          0: { textColor: [21, 128, 61], fontStyle: 'bold' },
          1: { textColor: [200, 30, 30], fontStyle: 'bold' },
          2: { fontStyle: 'bold' },
          3: { fontStyle: 'bold' },
          4: { fontStyle: 'bold' },
        }
      : {
          0: { textColor: [21, 128, 61], fontStyle: 'bold' },
          1: { textColor: [200, 30, 30], fontStyle: 'bold' },
          2: { fontStyle: 'bold' },
          3: { fontStyle: 'bold' },
        },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 2) {
        if (totals.selisih > 0) data.cell.styles.textColor = [21, 128, 61];
        if (totals.selisih < 0) data.cell.styles.textColor = [200, 30, 30];
      }
      if (data.section === 'body' && walletSummary) {
        if (data.column.index === 3 && walletSummary.bankSaldo < 0) {
          data.cell.styles.textColor = [200, 30, 30];
        }
        if (data.column.index === 4 && walletSummary.cashSaldo < 0) {
          data.cell.styles.textColor = [200, 30, 30];
        }
      } else if (data.section === 'body' && data.column.index === 3 && totals.saldoAkhir < 0) {
        data.cell.styles.textColor = [200, 30, 30];
      }
    },
  });

  const lastTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
  const txStartY = (lastTable ? lastTable.finalY : 50) + 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(31, 23, 24);
  doc.text(`Daftar Transaksi ${meta.label}`, marginX, txStartY);

  const bodyRows = rows.map((r) => {
    const wallet = getRowWallet(r);
    const desc =
      wallet && r.keterangan
        ? `${r.keterangan} · ${getWalletShortLabel(wallet)}`
        : r.keterangan || '—';
    return [
      formatDateDisplay(r.tanggal),
      desc,
      r.masuk ? formatRupiah(r.masuk) : '—',
      r.keluar ? formatRupiah(r.keluar) : '—',
      formatRupiah(r.saldo),
    ];
  });

  autoTable(doc, {
    startY: txStartY + 3,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Tanggal', 'Keterangan', meta.masukLabel, meta.keluarLabel, meta.saldoLabel]],
    body: bodyRows,
    foot: [
      [
        '',
        'Total Periode',
        formatRupiah(totals.masuk),
        formatRupiah(totals.keluar),
        formatRupiah(totals.saldoAkhir),
      ],
    ],
    showHead: 'everyPage',
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.8,
      lineColor: [231, 223, 216],
      lineWidth: 0.2,
      textColor: [31, 23, 24],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
      halign: 'right',
    },
    footStyles: {
      fillColor: [244, 238, 233],
      textColor: [31, 23, 24],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 25 },
      1: { halign: 'left', cellWidth: 64 },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(data) {
      const col = data.column.index;
      if ((data.section === 'head' || data.section === 'foot') && col <= 1) {
        data.cell.styles.halign = 'left';
      }
      if (data.section === 'body') {
        const row = rows[data.row.index];
        if (col === 2) {
          data.cell.styles.textColor = row.masuk ? [21, 128, 61] : [156, 142, 143];
        } else if (col === 3) {
          data.cell.styles.textColor = row.keluar ? [200, 30, 30] : [156, 142, 143];
        } else if (col === 4 && row.saldo < 0) {
          data.cell.styles.textColor = [200, 30, 30];
        }
      }
      if (data.section === 'foot') {
        if (col === 2) data.cell.styles.textColor = [21, 128, 61];
        if (col === 3) data.cell.styles.textColor = [200, 30, 30];
        if (col === 4 && totals.saldoAkhir < 0) {
          data.cell.styles.textColor = [200, 30, 30];
        }
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(122, 108, 109);
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.text(`Buku Kas Usaha & Keluarga · ${meta.label}`, marginX, pageHeight - 8);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const fileName = `rekap-${meta.pdfSlug}-${start}_sd_${end}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function generateAssetsPdf(assets: AssetRecord[]): string {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const totalNilaiPokok = assets.reduce((sum, item) => sum + item.nilaiPokok, 0);
  const totalImbalBersih = assets.reduce((sum, item) => sum + getSignedImbalHasil(item), 0);
  const totalNilaiInvestasi = totalNilaiPokok + totalImbalBersih;
  const withDueCount = assets.filter((item) => Boolean(item.tanggalJatuhTempo)).length;

  // Maroon accent bar with thin champagne gold rule
  doc.setFillColor(88, 17, 30);
  doc.rect(marginX, 11.5, pageWidth - marginX * 2, 1.5, 'F');
  doc.setFillColor(201, 168, 106);
  doc.rect(marginX, 13, pageWidth - marginX * 2, 0.6, 'F');

  doc.setTextColor(31, 23, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Rekap Neraca Aset', marginX, 21.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(92, 79, 80);
  doc.text(`${assets.length} aset tercatat   |   ${withDueCount} berjangka jatuh tempo`, marginX, 27.5);

  const printedAt = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
  doc.text(`Dicetak: ${printedAt}`, pageWidth - marginX, 27.5, {
    align: 'right',
  });

  autoTable(doc, {
    startY: 32,
    margin: { left: marginX, right: marginX },
    head: [['Total Nilai Investasi', 'Total Modal Pokok', 'Imbal Hasil Bersih', 'Jumlah Aset', 'Berjangka']],
    body: [[
      formatRupiah(totalNilaiInvestasi),
      formatRupiah(totalNilaiPokok),
      formatSignedRupiah(totalImbalBersih),
      String(assets.length),
      String(withDueCount),
    ]],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9.2,
      cellPadding: 3.2,
      lineColor: [231, 223, 216],
      lineWidth: 0.25,
      textColor: [31, 23, 24],
      halign: 'right',
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: {
      0: {
        fontStyle: 'bold',
        textColor: totalNilaiInvestasi < 0 ? [200, 30, 30] : [88, 17, 30],
        halign: 'right',
      },
      1: { halign: 'right' },
      2: {
        fontStyle: 'bold',
        textColor:
          totalImbalBersih > 0
            ? [21, 128, 61]
            : totalImbalBersih < 0
              ? [200, 30, 30]
              : [31, 23, 24],
        halign: 'right',
      },
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
  });

  const lastTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
  const startY = (lastTable ? lastTable.finalY : 50) + 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(31, 23, 24);
  doc.text('Daftar Neraca Aset', marginX, startY);

  const bodyRows = assets.map((item) => {
    const signedImbal = getSignedImbalHasil(item);
    const imbalAbs = Math.max(0, Number(item.imbalHasil) || 0);
    const pct = Number(item.imbalHasilPct) || 0;
    const isLoss = normalizeAssetReturnType(item.imbalHasilTipe) === 'rugi';
    const periodLabel = getAssetPeriodLabel(item.imbalHasilPeriode);
    let imbalLabel = '—';
    if (imbalAbs > 0 || pct > 0) {
      const amountLine = imbalAbs > 0 ? formatSignedRupiah(signedImbal) : formatRupiah(0);
      const pctPart = pct > 0 ? `${isLoss ? '-' : '+'}${formatReturnPct(pct)} · ` : '';
      imbalLabel = `${amountLine}\n${pctPart}${periodLabel}`;
    }
    const nilaiInvestasi = getNilaiInvestasi(item);
    return [
      item.jenisAset,
      item.lokasiProduk,
      formatDateDisplay(item.tanggalBeli),
      item.tanggalJatuhTempo ? formatDateDisplay(item.tanggalJatuhTempo) : '—',
      formatRupiah(item.nilaiPokok),
      imbalLabel,
      formatRupiah(nilaiInvestasi),
    ];
  });

  autoTable(doc, {
    startY: startY + 3,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [[
      'Jenis Aset',
      'Lokasi / Produk',
      'Tanggal Beli',
      'Jatuh Tempo',
      'Nilai Pokok',
      'Imbal Hasil',
      'Nilai Investasi',
    ]],
    body: bodyRows,
    foot: [
      [
        'Total',
        `${assets.length} aset`,
        '',
        '',
        formatRupiah(totalNilaiPokok),
        formatSignedRupiah(totalImbalBersih),
        formatRupiah(totalNilaiInvestasi),
      ],
    ],
    showHead: 'everyPage',
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.4,
      cellPadding: 2.6,
      lineColor: [231, 223, 216],
      lineWidth: 0.2,
      textColor: [31, 23, 24],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
      halign: 'left',
    },
    footStyles: {
      fillColor: [250, 245, 239],
      textColor: [31, 23, 24],
      fontStyle: 'bold',
      halign: 'left',
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 40 },
      1: { halign: 'left', cellWidth: 61 },
      2: { halign: 'left', cellWidth: 26 },
      3: { halign: 'left', cellWidth: 26 },
      4: { halign: 'right', fontStyle: 'bold', cellWidth: 38 },
      5: { halign: 'right', fontStyle: 'bold', cellWidth: 40 },
      6: { halign: 'right', fontStyle: 'bold', cellWidth: 38 },
    },
    didParseCell(data) {
      if ((data.section === 'head' || data.section === 'foot') && data.column.index >= 4) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'foot') {
        if (data.column.index === 5) {
          if (totalImbalBersih > 0) data.cell.styles.textColor = [21, 128, 61];
          else if (totalImbalBersih < 0) data.cell.styles.textColor = [200, 30, 30];
        } else if (data.column.index === 6) {
          data.cell.styles.textColor =
            totalNilaiInvestasi < 0 ? [200, 30, 30] : [88, 17, 30];
        }
      }
      if (data.section === 'body') {
        const asset = assets[data.row.index];
        if (data.column.index === 3 && !asset.tanggalJatuhTempo) {
          data.cell.styles.textColor = [156, 142, 143];
        } else if (data.column.index === 5) {
          const imbalAbs = Math.max(0, Number(asset.imbalHasil) || 0);
          const pct = Number(asset.imbalHasilPct) || 0;
          const isLoss = normalizeAssetReturnType(asset.imbalHasilTipe) === 'rugi';
          if (imbalAbs > 0 || pct > 0) {
            data.cell.styles.textColor = isLoss ? [200, 30, 30] : [21, 128, 61];
          } else {
            data.cell.styles.textColor = [156, 142, 143];
            data.cell.styles.fontStyle = 'normal';
          }
        } else if (data.column.index === 6) {
          const signedImbal = getSignedImbalHasil(asset);
          const nilaiInvestasi = getNilaiInvestasi(asset);
          if (nilaiInvestasi < 0 || signedImbal < 0) {
            data.cell.styles.textColor = [200, 30, 30];
          } else if (signedImbal > 0) {
            data.cell.styles.textColor = [88, 17, 30];
          }
        }
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(122, 108, 109);
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.text('Buku Kas Usaha & Keluarga · Neraca Aset', marginX, pageHeight - 8);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const fileName = `rekap-neraca-aset-${getTodayLocalISO()}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function generateTargetsPdf(targets: TargetRecord[]): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const totalKebutuhan = targets.reduce((sum, item) => sum + item.kebutuhanDana, 0);
  const totalPencapaian = targets.reduce((sum, item) => sum + item.pencapaianSaatIni, 0);
  const totalKekurangan = targets.reduce(
    (sum, item) => sum + Math.max(0, item.kebutuhanDana - item.pencapaianSaatIni),
    0,
  );
  const achievedCount = targets.filter(
    (item) => item.kebutuhanDana > 0 && item.pencapaianSaatIni >= item.kebutuhanDana,
  ).length;

  // Maroon accent bar with thin champagne gold rule
  doc.setFillColor(88, 17, 30);
  doc.rect(marginX, 11.5, pageWidth - marginX * 2, 1.5, 'F');
  doc.setFillColor(201, 168, 106);
  doc.rect(marginX, 13, pageWidth - marginX * 2, 0.6, 'F');

  doc.setTextColor(31, 23, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Rekap Target Dana', marginX, 21.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(92, 79, 80);
  doc.text(`${targets.length} target tercatat   |   ${achievedCount} tercapai`, marginX, 27.5);

  const printedAt = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
  doc.text(`Dicetak: ${printedAt}`, pageWidth - marginX, 27.5, {
    align: 'right',
  });

  autoTable(doc, {
    startY: 32,
    margin: { left: marginX, right: marginX },
    head: [['Total Kebutuhan', 'Pencapaian Saat Ini', 'Total Kekurangan']],
    body: [
      [
        formatRupiah(totalKebutuhan),
        formatRupiah(totalPencapaian),
        formatRupiah(totalKekurangan),
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      cellPadding: 3.4,
      lineColor: [231, 223, 216],
      lineWidth: 0.25,
      textColor: [31, 23, 24],
      halign: 'right',
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: {
      0: { fontStyle: 'bold', halign: 'right' },
      1: { fontStyle: 'bold', textColor: [21, 128, 61], halign: 'right' },
      2: {
        fontStyle: 'bold',
        textColor: totalKekurangan > 0 ? [200, 30, 30] : [21, 128, 61],
        halign: 'right',
      },
    },
  });

  const lastTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
  const startY = (lastTable ? lastTable.finalY : 50) + 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(31, 23, 24);
  doc.text('Daftar Target', marginX, startY);

  const bodyRows = targets.map((item) => {
    const kekurangan = Math.max(0, item.kebutuhanDana - item.pencapaianSaatIni);
    return [
      item.namaTarget,
      formatRupiah(item.kebutuhanDana),
      formatRupiah(item.pencapaianSaatIni),
      kekurangan > 0 ? formatRupiah(kekurangan) : 'Tercapai',
      item.targetWaktu ? formatDateDisplay(item.targetWaktu) : '—',
    ];
  });

  autoTable(doc, {
    startY: startY + 3,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Nama Target', 'Kebutuhan Dana', 'Pencapaian', 'Kekurangan', 'Target Waktu']],
    body: bodyRows,
    foot: [
      [
        `Total (${targets.length} target)`,
        formatRupiah(totalKebutuhan),
        formatRupiah(totalPencapaian),
        formatRupiah(totalKekurangan),
        '',
      ],
    ],
    showHead: 'everyPage',
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.8,
      lineColor: [231, 223, 216],
      lineWidth: 0.2,
      textColor: [31, 23, 24],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
      halign: 'right',
    },
    footStyles: {
      fillColor: [244, 238, 233],
      textColor: [31, 23, 24],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 48 },
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
      4: { halign: 'left', cellWidth: 28 },
    },
    didParseCell(data) {
      const col = data.column.index;
      if ((data.section === 'head' || data.section === 'foot') && (col === 0 || col === 4)) {
        data.cell.styles.halign = 'left';
      }
      if (data.section === 'body') {
        const item = targets[data.row.index];
        const kekurangan = Math.max(0, item.kebutuhanDana - item.pencapaianSaatIni);
        if (col === 2) {
          data.cell.styles.textColor = [21, 128, 61];
        } else if (col === 3) {
          data.cell.styles.textColor = kekurangan > 0 ? [200, 30, 30] : [21, 128, 61];
        } else if (col === 4 && !item.targetWaktu) {
          data.cell.styles.textColor = [156, 142, 143];
        }
      }
      if (data.section === 'foot') {
        if (col === 2) data.cell.styles.textColor = [21, 128, 61];
        if (col === 3) {
          data.cell.styles.textColor = totalKekurangan > 0 ? [200, 30, 30] : [21, 128, 61];
        }
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(122, 108, 109);
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.text('Buku Kas Usaha & Keluarga · Target', marginX, pageHeight - 8);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const fileName = `rekap-target-${getTodayLocalISO()}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function generateDebtsPdf(debts: DebtRecord[]): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const activeDebts = debts.filter((item) => item.status === 'belum_lunas');
  const paidCount = debts.length - activeDebts.length;
  const totalActiveInstallment = activeDebts.reduce((sum, item) => sum + item.angsuranPerBulan, 0);
  const totalAllInstallment = debts.reduce((sum, item) => sum + item.angsuranPerBulan, 0);

  // Maroon accent bar with thin champagne gold rule
  doc.setFillColor(88, 17, 30);
  doc.rect(marginX, 11.5, pageWidth - marginX * 2, 1.5, 'F');
  doc.setFillColor(201, 168, 106);
  doc.rect(marginX, 13, pageWidth - marginX * 2, 0.6, 'F');

  doc.setTextColor(31, 23, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Rekap Daftar Utang', marginX, 21.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(92, 79, 80);
  doc.text(
    `${debts.length} utang tercatat   |   ${activeDebts.length} belum lunas, ${paidCount} lunas`,
    marginX,
    27.5,
  );

  const printedAt = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
  doc.text(`Dicetak: ${printedAt}`, pageWidth - marginX, 27.5, {
    align: 'right',
  });

  autoTable(doc, {
    startY: 32,
    margin: { left: marginX, right: marginX },
    head: [['Angsuran / Bulan (Belum Lunas)', 'Belum Lunas', 'Lunas']],
    body: [
      [
        formatRupiah(totalActiveInstallment),
        `${activeDebts.length} utang`,
        `${paidCount} utang`,
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      cellPadding: 3.4,
      lineColor: [231, 223, 216],
      lineWidth: 0.25,
      textColor: [31, 23, 24],
      halign: 'right',
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: {
      0: {
        fontStyle: 'bold',
        textColor: totalActiveInstallment > 0 ? [200, 30, 30] : [21, 128, 61],
      },
      1: { fontStyle: 'bold', textColor: [200, 30, 30] },
      2: { fontStyle: 'bold', textColor: [21, 128, 61] },
    },
  });

  const lastTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
  const startY = (lastTable ? lastTable.finalY : 50) + 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(31, 23, 24);
  doc.text('Daftar Utang', marginX, startY);

  const bodyRows = debts.map((item) => [
    item.namaUtang,
    formatRupiah(item.angsuranPerBulan),
    formatDateDisplay(item.tanggalJatuhTempo),
    SETTLEMENT_STATUS_LABELS[item.status],
  ]);

  autoTable(doc, {
    startY: startY + 3,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Nama Utang / Pemberi', 'Angsuran / Bulan', 'Tanggal Jatuh Tempo', 'Status']],
    body: bodyRows,
    foot: [
      [
        `Total (${debts.length} utang)`,
        formatRupiah(totalAllInstallment),
        `Aktif: ${formatRupiah(totalActiveInstallment)}`,
        `${activeDebts.length} belum lunas`,
      ],
    ],
    showHead: 'everyPage',
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.8,
      cellPadding: 2.9,
      lineColor: [231, 223, 216],
      lineWidth: 0.2,
      textColor: [31, 23, 24],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
      halign: 'left',
    },
    footStyles: {
      fillColor: [244, 238, 233],
      textColor: [31, 23, 24],
      fontStyle: 'bold',
      halign: 'left',
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 74 },
      1: { halign: 'right', fontStyle: 'bold', cellWidth: 40 },
      2: { halign: 'left', cellWidth: 38 },
      3: { halign: 'left' },
    },
    didParseCell(data) {
      if ((data.section === 'head' || data.section === 'foot') && data.column.index === 1) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'body' && data.column.index === 3) {
        const item = debts[data.row.index];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor =
          item.status === 'lunas' ? [21, 128, 61] : [200, 30, 30];
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(122, 108, 109);
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.text('Buku Kas Usaha & Keluarga · Utang', marginX, pageHeight - 8);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const fileName = `rekap-utang-${getTodayLocalISO()}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function generateReceivablesPdf(receivables: ReceivableRecord[]): string {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const activeItems = receivables.filter((item) => item.status === 'belum_lunas');
  const paidItems = receivables.filter((item) => item.status === 'lunas');
  const totalUnpaid = activeItems.reduce((sum, item) => sum + item.jumlah, 0);
  const totalPaid = paidItems.reduce((sum, item) => sum + item.jumlah, 0);
  const totalAll = totalUnpaid + totalPaid;

  // Maroon accent bar with thin champagne gold rule
  doc.setFillColor(88, 17, 30);
  doc.rect(marginX, 11.5, pageWidth - marginX * 2, 1.5, 'F');
  doc.setFillColor(201, 168, 106);
  doc.rect(marginX, 13, pageWidth - marginX * 2, 0.6, 'F');

  doc.setTextColor(31, 23, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Rekap Daftar Piutang', marginX, 21.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(92, 79, 80);
  doc.text(
    `${receivables.length} piutang tercatat   |   ${activeItems.length} belum lunas, ${paidItems.length} lunas`,
    marginX,
    27.5,
  );

  const printedAt = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
  doc.text(`Dicetak: ${printedAt}`, pageWidth - marginX, 27.5, {
    align: 'right',
  });

  autoTable(doc, {
    startY: 32,
    margin: { left: marginX, right: marginX },
    head: [['Total Belum Lunas', 'Total Sudah Lunas', 'Total Keseluruhan']],
    body: [[formatRupiah(totalUnpaid), formatRupiah(totalPaid), formatRupiah(totalAll)]],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      cellPadding: 3.4,
      lineColor: [231, 223, 216],
      lineWidth: 0.25,
      textColor: [31, 23, 24],
      halign: 'right',
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: totalUnpaid > 0 ? [200, 30, 30] : [21, 128, 61] },
      1: { fontStyle: 'bold', textColor: [21, 128, 61] },
      2: { fontStyle: 'bold' },
    },
  });

  const lastTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
  const startY = (lastTable ? lastTable.finalY : 50) + 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(31, 23, 24);
  doc.text('Daftar Piutang', marginX, startY);

  const bodyRows = receivables.map((item) => [
    formatDateDisplay(item.tanggalPinjam),
    item.namaPeminjam,
    item.keperluan,
    formatRupiah(item.jumlah),
    item.rencanaBayar || '—',
    SETTLEMENT_STATUS_LABELS[item.status],
  ]);

  autoTable(doc, {
    startY: startY + 3,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head: [['Tanggal Pinjam', 'Nama Peminjam', 'Keperluan', 'Jumlah', 'Rencana Bayar', 'Status']],
    body: bodyRows,
    foot: [
      [
        '',
        `Total (${receivables.length} piutang)`,
        `Belum lunas: ${formatRupiah(totalUnpaid)}`,
        formatRupiah(totalAll),
        '',
        `${activeItems.length} belum lunas`,
      ],
    ],
    showHead: 'everyPage',
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.6,
      cellPadding: 2.8,
      lineColor: [231, 223, 216],
      lineWidth: 0.2,
      textColor: [31, 23, 24],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
      halign: 'left',
    },
    footStyles: {
      fillColor: [244, 238, 233],
      textColor: [31, 23, 24],
      fontStyle: 'bold',
      halign: 'left',
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 30 },
      1: { halign: 'left', cellWidth: 48 },
      2: { halign: 'left', cellWidth: 68 },
      3: { halign: 'right', fontStyle: 'bold', cellWidth: 38 },
      4: { halign: 'left', cellWidth: 50 },
      5: { halign: 'left' },
    },
    didParseCell(data) {
      if ((data.section === 'head' || data.section === 'foot') && data.column.index === 3) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'body') {
        const item = receivables[data.row.index];
        if (data.column.index === 4 && !item.rencanaBayar) {
          data.cell.styles.textColor = [156, 142, 143];
        } else if (data.column.index === 5) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor =
            item.status === 'lunas' ? [21, 128, 61] : [200, 30, 30];
        }
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(122, 108, 109);
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.text('Buku Kas Usaha & Keluarga · Piutang', marginX, pageHeight - 8);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const fileName = `rekap-piutang-${getTodayLocalISO()}.pdf`;
  doc.save(fileName);
  return fileName;
}

export interface OverallRecapPdfInput {
  bankSaldo: number;
  bankCount: number;
  cashSaldo: number;
  cashCount: number;
  usahaSaldo: number;
  usahaCount: number;
  usahaBankSaldo?: number;
  usahaBankCount?: number;
  usahaCashSaldo?: number;
  usahaCashCount?: number;
  assets: AssetRecord[];
  targets: TargetRecord[];
  debts: DebtRecord[];
  receivables: ReceivableRecord[];
}

export function generateOverallRecapPdf(input: OverallRecapPdfInput): string {
  const {
    bankSaldo,
    bankCount,
    cashSaldo,
    cashCount,
    usahaSaldo,
    usahaCount,
    usahaBankSaldo,
    usahaBankCount,
    usahaCashSaldo,
    usahaCashCount,
    assets,
    targets,
    debts,
    receivables,
  } = input;

  const asetPokok = assets.reduce((sum, a) => sum + a.nilaiPokok, 0);
  const asetImbalBersih = assets.reduce((sum, a) => sum + getSignedImbalHasil(a), 0);
  const asetImbalCount = assets.filter((a) => getSignedImbalHasil(a) !== 0).length;
  const asetTotal = asetPokok + asetImbalBersih;
  const totalKekayaan = bankSaldo + cashSaldo + usahaSaldo + asetTotal;

  const targetKebutuhan = targets.reduce((sum, t) => sum + t.kebutuhanDana, 0);
  const targetPencapaian = targets.reduce((sum, t) => sum + t.pencapaianSaatIni, 0);
  const targetKekurangan = targets.reduce(
    (sum, t) => sum + Math.max(0, t.kebutuhanDana - t.pencapaianSaatIni),
    0,
  );

  const unpaidDebts = debts.filter((d) => d.status === 'belum_lunas');
  const debtMonthlyTotal = unpaidDebts.reduce((sum, d) => sum + d.angsuranPerBulan, 0);

  const unpaidReceivables = receivables.filter((r) => r.status === 'belum_lunas');
  const receivableUnpaidTotal = unpaidReceivables.reduce((sum, r) => sum + r.jumlah, 0);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;

  // Maroon accent bar with champagne gold hairline
  doc.setFillColor(88, 17, 30);
  doc.rect(marginX, 11.5, pageWidth - marginX * 2, 1.5, 'F');
  doc.setFillColor(201, 168, 106);
  doc.rect(marginX, 13, pageWidth - marginX * 2, 0.6, 'F');

  doc.setTextColor(31, 23, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Rekap Keseluruhan Kekayaan & Keuangan', marginX, 21.5);

  const printedAt = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(92, 79, 80);
  doc.text('Buku Kas Usaha & Keluarga · Ringkasan Semua Tab', marginX, 27.5);
  doc.text(`Dicetak: ${printedAt}`, pageWidth - marginX, 27.5, { align: 'right' });

  // Hero Total Kekayaan strip
  doc.setFillColor(88, 17, 30);
  doc.roundedRect(marginX, 32, pageWidth - marginX * 2, 20, 2, 2, 'F');
  doc.setTextColor(234, 216, 182);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('TOTAL KESELURUHAN KEKAYAAN', marginX + 5, 39);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(formatRupiah(totalKekayaan), marginX + 5, 47);

  // Main recap breakdown table
  autoTable(doc, {
    startY: 57,
    margin: { left: marginX, right: marginX },
    head: [['Pos Keuangan', 'Keterangan', 'Nominal']],
    body: [
      ['Saldo Bank Keluarga', `${bankCount} transaksi`, formatRupiah(bankSaldo)],
      ['Saldo Cash Keluarga', `${cashCount} transaksi`, formatRupiah(cashSaldo)],
      ...(usahaBankSaldo !== undefined && usahaCashSaldo !== undefined
        ? [
            ['Saldo Bank Usaha', `${usahaBankCount ?? 0} transaksi`, formatRupiah(usahaBankSaldo)],
            ['Saldo Cash Usaha', `${usahaCashCount ?? 0} transaksi`, formatRupiah(usahaCashSaldo)],
          ]
        : [['Saldo Kas Usaha', `${usahaCount} transaksi`, formatRupiah(usahaSaldo)]]),
      ['Neraca Aset (Nilai Pokok)', `${assets.length} aset tercatat`, formatRupiah(asetPokok)],
      [
        'Imbal Hasil Bersih Aset',
        `${asetImbalCount} aset berimbal hasil`,
        formatSignedRupiah(asetImbalBersih),
      ],
    ],
    foot: [['Total Keseluruhan Kekayaan', 'Bank + Cash + Usaha + Modal & Imbal Hasil Bersih', formatRupiah(totalKekayaan)]],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9.2,
      cellPadding: 3.2,
      lineColor: [231, 223, 216],
      lineWidth: 0.25,
      textColor: [31, 23, 24],
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
    },
    footStyles: {
      fillColor: [244, 238, 233],
      textColor: [88, 17, 30],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 68 },
      1: { cellWidth: 66, textColor: [122, 108, 109] },
      2: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.column.index === 2) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'body' && data.column.index === 2 && data.row.index === data.table.body.length - 1) {
        if (asetImbalBersih > 0) data.cell.styles.textColor = [21, 128, 61];
        else if (asetImbalBersih < 0) data.cell.styles.textColor = [200, 30, 30];
      }
    },
  });

  const afterMainY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 110) + 8;

  // Separate monitoring table (Target, Utang, Piutang)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(31, 23, 24);
  doc.text('Catatan Pendukung (Di Luar Perhitungan Total Kekayaan)', marginX, afterMainY);

  autoTable(doc, {
    startY: afterMainY + 3,
    margin: { left: marginX, right: marginX },
    head: [['Pos', 'Ringkasan', 'Nominal']],
    body: [
      [
        'Target Dana',
        `${targets.length} target · Tercapai ${formatRupiah(targetPencapaian)} dari ${formatRupiah(targetKebutuhan)}`,
        `Kurang ${formatRupiah(targetKekurangan)}`,
      ],
      [
        'Utang (Angsuran/Bulan)',
        `${unpaidDebts.length} belum lunas dari ${debts.length} utang`,
        formatRupiah(debtMonthlyTotal),
      ],
      [
        'Piutang Belum Lunas',
        `${unpaidReceivables.length} belum lunas dari ${receivables.length} piutang`,
        formatRupiah(receivableUnpaidTotal),
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 3,
      lineColor: [231, 223, 216],
      lineWidth: 0.25,
      textColor: [31, 23, 24],
    },
    headStyles: {
      fillColor: [244, 238, 233],
      textColor: [92, 79, 80],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 50, fontStyle: 'bold' },
      1: { cellWidth: 84, textColor: [122, 108, 109] },
      2: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.column.index === 2) {
        data.cell.styles.halign = 'right';
      }
    },
  });

  const noteY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 160) + 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(122, 108, 109);
  doc.text(
    'Catatan: Utang tidak dikurangkan dari total kekayaan karena yang dicatat hanya angsuran per bulan. Piutang belum lunas ditampilkan terpisah.',
    marginX,
    noteY,
    { maxWidth: pageWidth - marginX * 2 },
  );

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(122, 108, 109);
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.text('Buku Kas Usaha & Keluarga · Rekap Keseluruhan', marginX, pageHeight - 8);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
      align: 'right',
    });
  }

  const fileName = `rekap-keseluruhan-${getTodayLocalISO()}.pdf`;
  doc.save(fileName);
  return fileName;
}

