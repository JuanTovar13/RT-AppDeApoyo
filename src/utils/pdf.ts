import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { LogoKey, Quote, QuoteLine, Settings } from '../types';
import { computeTotals, lineTotal } from './calc';
import { addDays, fmtDate, money, num } from './format';
import logoRt from '../assets/logo.png';
import logoRodrigo from '../assets/logo-rodrigo-tovar.png';

export const RED: [number, number, number] = [196, 30, 36];
export const GRAY: [number, number, number] = [110, 110, 110];
export const LIGHT: [number, number, number] = [244, 244, 244];

/**
 * Logo y datos de la empresa en el encabezado (cotización y orden de servicio).
 * RT: logo casi cuadrado y al lado el nombre en rojo y los datos.
 * Rodrigo Tovar: el logo es ancho y ya trae el nombre, así que al lado van solo los datos.
 * El texto no pasa de rightLimit (donde empieza el cuadro del número).
 */
export async function drawBrand(
  doc: jsPDF,
  s: Settings,
  logo: LogoKey | undefined,
  o: { x: number; y: number; w: number; h: number; nameSize: number; nameY: number; linesY: number; lines: string[]; rightLimit: number },
) {
  if (logo === 'rodrigo') {
    const h = 18;
    const w = (h * 440) / 153;
    const img = await toDataUrl(logoRodrigo);
    if (img) doc.addImage(img, 'PNG', o.x, o.y + 2, w, h);
    const tx = o.x + w + 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(60);
    doc.text(o.lines.flatMap((l) => doc.splitTextToSize(l, o.rightLimit - tx) as string[]), tx, o.nameY);
    return;
  }
  const img = await toDataUrl(logoRt);
  if (img) doc.addImage(img, 'PNG', o.x, o.y, o.w, o.h);
  const tx = o.x + o.w + 5;
  doc.setTextColor(...RED);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(o.nameSize);
  doc.text(s.companyName.toUpperCase(), tx, o.nameY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(60);
  doc.text(o.lines, tx, o.linesY);
}

export async function toDataUrl(url: string): Promise<string | null> {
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

const sedeText = (city?: string, address?: string, phone?: string) =>
  [[city, address].filter(Boolean).join(': '), phone && `Tel. ${phone}`].filter(Boolean).join(' · ');

/** Escribe text en x sin pasar de maxW: reduce la letra hasta que quepa. */
function fitText(doc: jsPDF, text: string, x: number, y: number, maxW: number, size: number, align: 'left' | 'right' = 'left') {
  let fs = size;
  doc.setFontSize(fs);
  while (fs > 5 && doc.getTextWidth(text) > maxW) doc.setFontSize((fs -= 0.25));
  doc.text(text, x, y, { align });
}

/** Pie de página: empresa, correo y web; debajo, las sedes guardadas en Ajustes. Va en la hoja actual. */
export function drawFooter(doc: jsPDF, s: Settings, right: string) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 15;
  const sedes = [sedeText(s.city, s.address, s.phone), sedeText(s.city2, s.address2, s.phone2)].filter(Boolean);
  const h = sedes.length ? 13 : 10;
  doc.setFillColor(...GRAY);
  doc.rect(0, H - h, W, h, 'F');
  doc.setFillColor(...RED);
  doc.rect(0, H - h, 4, h, 'F');
  doc.setTextColor(255);
  doc.setFont('helvetica', 'normal');
  const top = sedes.length ? H - 8 : H - 4;
  doc.setFontSize(8);
  const rightW = doc.getTextWidth(right);
  doc.text(right, W - M, top, { align: 'right' });
  fitText(doc, `${s.companyName} · ${[s.email, s.website].filter(Boolean).join(' · ')}`, M, top, W - 2 * M - rightW - 6, 8);
  if (sedes.length === 1) fitText(doc, sedes[0], M, H - 3.5, W - 2 * M, 7);
  if (sedes.length === 2) {
    const half = (W - 2 * M - 8) / 2;
    fitText(doc, sedes[0], M, H - 3.5, half, 7);
    fitText(doc, sedes[1], W - M, H - 3.5, half, 7, 'right');
  }
}

export type DocWithTable = jsPDF & { lastAutoTable?: { finalY: number } };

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

  // Cuadro de número
  const bx = W - M - 55;

  const companyLines = [
    s.nit && `NIT: ${s.nit}`,
    [s.address, s.city].filter(Boolean).join(' - '),
    [s.phone, s.email].filter(Boolean).join(' · '),
    s.website,
  ].filter(Boolean) as string[];
  await drawBrand(doc, s, q.logo, { x: M, y: 16, w: 30, h: 34, nameSize: 15, nameY: 25, linesY: 31, lines: companyLines, rightLimit: bx - 4 });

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
  doc.text(`COT. No ${q.number}`, bx + 27.5, 32, { align: 'center' });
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
      ['Señor(es)', q.client, 'NIT / CC', q.clientNit],
      ['Atte.', q.contact, 'Teléfono', q.phone],
      ['Dirección', q.address, 'Ciudad', q.city],
      ['Ref.', { content: q.subject, colSpan: 3 }],
      ...(q.reportNumber ? [[q.orderId ? 'Orden de servicio' : 'Informe ref.', { content: q.reportNumber, colSpan: 3 }]] : []),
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
  // Cada sección con ítems se numera como en las cotizaciones de RT: ITEM 1, líneas 1.1, 1.2…
  let itemNo = 0;
  const qty = (l: QuoteLine) => num(l.quantity) + (l.unit && !/^(und|un|servicio)$/i.test(l.unit) ? ` ${l.unit}` : '');
  const section = (title: string, lines: QuoteLine[] | undefined, subtotal: number) => {
    lines = (lines ?? []).filter((l) => l.description.trim() || l.unitPrice);
    if (!lines.length) return;
    const n = ++itemNo;
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      theme: 'striped',
      styles: { fontSize: 8.5, cellPadding: 1.8 },
      headStyles: { fillColor: RED, textColor: 255 },
      footStyles: { fillColor: LIGHT, textColor: 30, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center' },
        2: { cellWidth: 30, halign: 'right' },
        3: { cellWidth: 20, halign: 'right' },
        4: { cellWidth: 32, halign: 'right' },
      },
      head: [
        [{ content: `ITEM ${n}   ${title}`, colSpan: 5, styles: { halign: 'left', fontSize: 9.5 } }],
        ['Ítem', 'Descripción', 'Vlr. unit.', 'Cant.', 'Valor total'],
      ],
      didParseCell: (d) => {
        if (d.section === 'head' && d.row.index === 1) d.cell.styles.halign = d.column.index >= 2 ? 'right' : d.column.index === 1 ? 'left' : 'center';
      },
      body: lines.map((l, i) => [`${n}.${i + 1}`, l.description, money(l.unitPrice), qty(l), money(lineTotal(l))]),
      foot: [[{ content: `TOTAL ${title}`, colSpan: 4, styles: { halign: 'right' } }, { content: money(subtotal), styles: { halign: 'right' } }]],
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 4;
  };

  section('EQUIPOS', q.equipment, t.equipment);
  section('MATERIALES ELÉCTRICOS', q.materials, t.materials);
  section('MANO DE OBRA', q.labor, t.labor);
  section('GASTOS DE VIAJE', q.travel, t.travel);

  // ---------- Resumen (mismo orden que las cotizaciones de RT) ----------
  const summary: [string, string][] = [['SUBTOTAL', money(t.direct)]];
  // la fuente del PDF no trae el signo «−»: se usa el guion normal
  if (t.discount > 0) summary.push([`DESCUENTO ${q.discountPct}%`, '- ' + money(t.discount)]);
  if (q.taxMode === 'aiu') {
    summary.push(
      [`Administración (${q.adminPct}%)`, money(t.admin)],
      [`Imprevistos (${q.contingencyPct}%)`, money(t.contingency)],
      [`Utilidad (${q.profitPct}%)`, money(t.profit)],
      ['SUBTOTAL', money(t.subtotal)],
      [`IVA ${q.ivaPct}% sobre utilidad`, money(t.iva)],
    );
  } else {
    if (t.profit > 0) summary.push([`Utilidad (${q.profitPct}%)`, money(t.profit)]);
    if (t.discount > 0 || t.profit > 0) summary.push(['SUBTOTAL', money(t.subtotal)]);
    summary.push([`IVA ${q.ivaPct}%`, money(t.iva)]);
  }
  if (t.travel > 0) summary.push(['GASTOS DE VIAJE (EXENTOS)', money(t.travel)]);

  // Notas importantes a la izquierda de los totales, como en las cotizaciones de RT
  const SUM_W = 90;
  const notesW = W - 2 * M - SUM_W - 6;
  const notes = q.conditions
    .split('\n')
    .map((l) => l.trim().replace(/^\*+\s*/, ''))
    .filter(Boolean)
    .map((l) => `** ${l}`)
    .join('\n');
  doc.setFontSize(8);
  const noteLines: string[] = notes ? doc.splitTextToSize(notes, notesW) : [];
  const notesH = noteLines.length ? 5 + noteLines.length * 3.5 : 0;
  const summaryH = (summary.length + 1) * 6.8;
  if (y + Math.max(notesH, summaryH) > H - 18) {
    doc.addPage();
    y = 20;
  }
  const blockTop = y;
  if (noteLines.length) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...RED);
    doc.text('NOTAS IMPORTANTES', M, y + 3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(40);
    doc.text(noteLines, M, y + 8);
  }
  autoTable(doc, {
    startY: y,
    margin: { left: W - M - SUM_W, right: M },
    tableWidth: 90,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 1.8, lineColor: [210, 210, 210] },
    columnStyles: { 0: { fontStyle: 'bold', fillColor: LIGHT }, 1: { halign: 'right' } },
    body: summary,
    foot: [['TOTAL', money(t.total)]],
    footStyles: { fillColor: RED, textColor: 255, fontStyle: 'bold', fontSize: 10.5 },
    didParseCell: (d) => {
      if (d.section === 'foot' && d.column.index === 1) d.cell.styles.halign = 'right';
    },
  });
  y = Math.max(doc.lastAutoTable?.finalY ?? y, blockTop + notesH) + 4;

  // ---------- Firma ----------
  if (y > H - 32) {
    doc.addPage();
    y = 15;
  }
  y += 10;
  doc.setDrawColor(120);
  doc.setLineWidth(0.3);
  doc.line(M, y, M + 70, y);
  doc.setFontSize(8.5);
  doc.setTextColor(40);
  doc.setFont('helvetica', 'bold');
  doc.text(q.preparedBy ? `ASESOR: ${q.preparedBy}` : 'ASESOR', M, y + 4.5);
  doc.setFont('helvetica', 'normal');
  doc.text(s.companyName, M, y + 8.5);

  // ---------- Pie de página en todas las hojas ----------
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    drawFooter(doc, s, `Página ${i} de ${pages}`);
  }

  const safeClient = q.client.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_');
  doc.save(`${q.number}${safeClient ? '_' + safeClient : ''}.pdf`);
}
