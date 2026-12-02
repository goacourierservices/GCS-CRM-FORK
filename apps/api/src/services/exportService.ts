import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface ExportTable {
  title: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export function buildCsv(table: ExportTable): Uint8Array {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replaceAll('"', '""')}"`;
    }
    return s;
  };
  const lines = [table.headers.map(escape).join(','), ...table.rows.map((r) => r.map(escape).join(','))];
  return new TextEncoder().encode(lines.join('\r\n'));
}

export async function buildExcel(table: ExportTable): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'GCS Helpdesk';
  const ws = wb.addWorksheet(table.title.slice(0, 31));

  ws.addRow([table.title]);
  ws.getRow(1).font = { bold: true, size: 13 };
  ws.addRow([`Generated (IST): ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`]);
  ws.addRow([]);

  const headerRow = ws.addRow(table.headers);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2942' } };
  });

  for (const r of table.rows) {
    ws.addRow(r);
  }

  ws.columns.forEach((col) => {
    col.width = 20;
  });

  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

export function buildPdf(table: ExportTable): Uint8Array {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(14);
  doc.text('Goa Courier Services™ — GCS Helpdesk', 40, 36);
  doc.setFontSize(11);
  doc.text(table.title, 40, 54);
  doc.setFontSize(9);
  doc.text(`Generated (Asia/Kolkata): ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`, 40, 68);

  autoTable(doc, {
    startY: 82,
    head: [table.headers],
    body: table.rows.map((r) => r.map((v) => String(v ?? ''))),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [15, 41, 66] },
  });

  const out = doc.output('arraybuffer');
  return new Uint8Array(out);
}
