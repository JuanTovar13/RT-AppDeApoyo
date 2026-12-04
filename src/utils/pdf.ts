import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Quote, QuoteLine, Settings } from '../types';
import { computeTotals, lineTotal } from './calc';
import { addDays, fmtDate, money, num } from './format';
import logoUrl from '../assets/logo.png';

const RED: [number, number, number] = [196, 30, 36];
const GRAY: [number, number, number] = [110, 110, 110];
const LIGHT: [number, number, number] = [244, 244, 244];

async function toDataUrl(url: string): Promise<string | null> {
  try {
    const blob = await (await fetch(url)).blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

type DocWithTable = jsPDF & { lastAutoTable?: { finalY: number } };

export async function downloadQuotePdf(q: Quote, s: Settings) {
  const doc = new jsPDF({ unit: 'mm', format: 'letter', compress: true }) as DocWithTable;
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 15;
  const t = computeTotals(q);

  // ---------- Encabezado ----------
  doc.setFillColor(...RED);
  doc.triangle(0, 0, W, 0, 0, 14, 'F');
  doc.setFillColor(...GRAY);
  doc.triangle(W, 0, W, 6, W * 0.45, 0, 'F');

  const logo = await toDataUrl(logoUrl);
  if (logo) doc.addImage(logo, 'PNG', M, 16, 30, 34);

  doc.setTextColor(...RED);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(s.companyName.toUpperCase(), M + 35, 25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(60);
  const companyLines = [
    s.nit && `NIT: ${s.nit}`,
    [s.address, s.city].filter(Boolean).join(' - '),
    [s.phone, s.email].filter(Boolean).join(' · '),
    s.website,
  ].filter(Boolean) as string[];
  doc.text(companyLines, M + 35, 31);

  // Cuadro de número
  const bx = W - M - 55;
  doc.setDrawColor(...RED);
  doc.setLineWidth(0.5);
  doc.roundedRect(bx, 18, 55, 28, 2, 2);
  doc.setFillColor(...RED);
  doc.rect(bx, 18, 55, 8, 'F');
  doc.setTextColor(255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('COTIZACIÓN', bx + 27.5, 23.5, { align: 'center' });
  doc.setTextColor(30);
  doc.setFontSize(10);
  doc.text(q.number, bx + 27.5, 32, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Fecha: ${fmtDate(q.date)}`, bx + 27.5, 37.5, { align: 'center' });
  doc.text(`Válida hasta: ${fmtDate(addDays(q.date, q.validityDays))}`, bx + 27.5, 42.5, { align: 'center' });

  // ---------- Datos del cliente ----------
  let y = 56;
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 1.8, lineColor: [210, 210, 210] },
    headStyles: { fillColor: GRAY, textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 28, fillColor: LIGHT }, 2: { fontStyle: 'bold', cellWidth: 28, fillColor: LIGHT } },
    head: [[{ content: 'DATOS DEL CLIENTE', colSpan: 4 }]],
    body: [
      ['Cliente', q.client, 'NIT / CC', q.clientNit],
      ['Contacto', q.contact, 'Teléfono', q.phone],
      ['Dirección', q.address, 'Ciudad', q.city],
      ['Asunto', { content: q.subject, colSpan: 3 }],
      ...(q.reportNumber ? [['Informe ref.', { content: q.reportNumber, colSpan: 3 }]] : []),
    ],
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5;

  if (q.scope.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...RED);
    doc.text('ALCANCE DEL TRABAJO', M, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(40);
    const lines = doc.splitTextToSize(q.scope, W - 2 * M);
    doc.text(lines, M, y + 5);
    y += 5 + lines.length * 3.8 + 3;
  }

  // ---------- Secciones de costos ----------
  const section = (title: string, lines: QuoteLine[], subtotal: number) => {
    if (!lines.length) return;
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      theme: 'striped',
      styles: { fontSize: 8.5, cellPadding: 1.8 },
      headStyles: { fillColor: RED, textColor: 255 },
      footStyles: { fillColor: LIGHT, textColor: 30, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        2: { cellWidth: 16, halign: 'center' },
        3: { cellWidth: 18, halign: 'right' },
        4: { cellWidth: 30, halign: 'right' },
        5: { cellWidth: 32, halign: 'right' },
      },
      head: [
        [{ content: title, colSpan: 6, styles: { halign: 'left', fontSize: 9.5 } }],
        ['#', 'Descripción', 'Unidad', 'Cant.', 'Vr. unitario', 'Vr. total'],
      ],
      didParseCell: (d) => {
        if (d.section === 'head' && d.row.index === 1) d.cell.styles.halign = d.column.index >= 3 ? 'right' : d.column.index === 1 ? 'left' : 'center';
      },
      body: lines.map((l, i) => [String(i + 1), l.description, l.unit, num(l.quantity), money(l.unitPrice), money(lineTotal(l))]),
      foot: [[{ content: `Subtotal ${title.toLowerCase()}`, colSpan: 5, styles: { halign: 'right' } }, { content: money(subtotal), styles: { halign: 'right' } }]],
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 4;
  };

  section('MATERIALES', q.materials, t.materials);
  section('EQUIPOS Y HERRAMIENTAS', q.equipment, t.equipment);
  section('MANO DE OBRA', q.labor, t.labor);

  // ---------- Resumen ----------
  const summary: [string, string][] = [
    ['Materiales', money(t.materials)],
    ['Equipos y herramientas', money(t.equipment)],
    ['Mano de obra', money(t.labor)],
    ['Costo directo', money(t.direct)],
  ];
  if (q.taxMode === 'aiu') {
    summary.push(
      [`Administración (${q.adminPct}%)`, money(t.admin)],
      [`Imprevistos (${q.contingencyPct}%)`, money(t.contingency)],
      [`Utilidad (${q.profitPct}%)`, money(t.profit)],
      ['Subtotal', money(t.subtotal)],
      [`IVA ${q.ivaPct}% sobre utilidad`, money(t.iva)],
    );
  } else {
    if (q.profitPct) summary.push([`Utilidad (${q.profitPct}%)`, money(t.profit)]);
    summary.push(['Subtotal', money(t.subtotal)], [`IVA (${q.ivaPct}%)`, money(t.iva)]);
  }

  if (y > H - 75) {
    doc.addPage();
    y = 20;
  }
  autoTable(doc, {
    startY: y,
    margin: { left: W - M - 90, right: M },
    tableWidth: 90,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 1.8, lineColor: [210, 210, 210] },
    columnStyles: { 0: { fontStyle: 'bold', fillColor: LIGHT }, 1: { halign: 'right' } },
    head: [[{ content: 'RESUMEN', colSpan: 2, styles: { fillColor: GRAY, textColor: 255 } }]],
    body: summary,
    foot: [['TOTAL', money(t.total)]],
    footStyles: { fillColor: RED, textColor: 255, fontStyle: 'bold', fontSize: 10.5 },
    didParseCell: (d) => {
      if (d.section === 'foot' && d.column.index === 1) d.cell.styles.halign = 'right';
    },
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 8;

  // ---------- Condiciones ----------
  if (q.conditions.trim()) {
    const lines = doc.splitTextToSize(q.conditions, W - 2 * M);
    if (y + lines.length * 3.8 + 30 > H - 15) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...RED);
    doc.text('CONDICIONES COMERCIALES', M, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(40);
    doc.text(lines, M, y + 5);
    y += 5 + lines.length * 3.8 + 6;
  }

  // ---------- Firma ----------
  if (y > H - 35) {
    doc.addPage();
    y = 25;
  }
  y += 12;
  doc.setDrawColor(120);
  doc.setLineWidth(0.3);
  doc.line(M, y, M + 70, y);
  doc.setFontSize(8.5);
  doc.setTextColor(40);
  doc.setFont('helvetica', 'bold');
  doc.text(q.preparedBy || 'Elaborado por', M, y + 4.5);
  doc.setFont('helvetica', 'normal');
  doc.text(s.companyName, M, y + 8.5);

  // ---------- Pie de página en todas las hojas ----------
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFillColor(...GRAY);
    doc.rect(0, H - 10, W, 10, 'F');
    doc.setFillColor(...RED);
    doc.rect(0, H - 10, 4, 10, 'F');
    doc.setFontSize(8);
    doc.setTextColor(255);
    doc.text(`${s.companyName} · ${[s.email, s.website].filter(Boolean).join(' · ')}`, M, H - 4);
    doc.text(`Página ${i} de ${pages}`, W - M, H - 4, { align: 'right' });
  }

  const safeClient = q.client.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_');
  doc.save(`${q.number}${safeClient ? '_' + safeClient : ''}.pdf`);
}
