import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { SheetMetadata, TransactionWithBalance } from '../types/cashbook';
import { formatDateDisplay, formatRupiah } from './format';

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
}

export function generateRecapPdf(input: PdfRecapInput): string {
  const { meta, start, end, rows, totals } = input;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;

  // Accent bar & header
  doc.setFillColor(15, 118, 110);
  doc.rect(marginX, 12, pageWidth - marginX * 2, 1.2, 'F');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(meta.pdfTitle, marginX, 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Periode: ${formatDateDisplay(start)} s.d. ${formatDateDisplay(end)}   |   ${rows.length} transaksi`,
    marginX,
    27,
  );

  const printedAt = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
  doc.text(`Dicetak: ${printedAt}`, pageWidth - marginX, 27, {
    align: 'right',
  });

  // Summary table
  autoTable(doc, {
    startY: 32,
    margin: { left: marginX, right: marginX },
    head: [
      ['Total Masuk', 'Total Keluar', 'Selisih Periode', `${meta.saldoLabel} Akhir`],
    ],
    body: [
      [
        formatRupiah(totals.masuk),
        formatRupiah(totals.keluar),
        formatRupiah(totals.selisih),
        formatRupiah(totals.saldoAkhir),
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      cellPadding: 3.4,
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
      halign: 'right',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: {
      0: { textColor: [21, 128, 61], fontStyle: 'bold' },
      1: { textColor: [185, 28, 28], fontStyle: 'bold' },
      2: { fontStyle: 'bold' },
      3: { fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 2) {
        if (totals.selisih > 0) data.cell.styles.textColor = [21, 128, 61];
        if (totals.selisih < 0) data.cell.styles.textColor = [185, 28, 28];
      }
      if (data.section === 'body' && data.column.index === 3 && totals.saldoAkhir < 0) {
        data.cell.styles.textColor = [185, 28, 28];
      }
    },
  });

  const lastTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
  const txStartY = (lastTable ? lastTable.finalY : 50) + 9;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Daftar Transaksi ${meta.label}`, marginX, txStartY);

  const bodyRows = rows.map((r) => [
    formatDateDisplay(r.tanggal),
    r.keterangan || '—',
    r.masuk ? formatRupiah(r.masuk) : '—',
    r.keluar ? formatRupiah(r.keluar) : '—',
    formatRupiah(r.saldo),
  ]);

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
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: 'bold',
      halign: 'right',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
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
          data.cell.styles.textColor = row.masuk ? [21, 128, 61] : [148, 163, 184];
        } else if (col === 3) {
          data.cell.styles.textColor = row.keluar ? [185, 28, 28] : [148, 163, 184];
        } else if (col === 4 && row.saldo < 0) {
          data.cell.styles.textColor = [185, 28, 28];
        }
      }
      if (data.section === 'foot') {
        if (col === 2) data.cell.styles.textColor = [21, 128, 61];
        if (col === 3) data.cell.styles.textColor = [185, 28, 28];
        if (col === 4 && totals.saldoAkhir < 0) {
          data.cell.styles.textColor = [185, 28, 28];
        }
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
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
