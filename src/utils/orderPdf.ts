import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { OrderPhoto, ServiceOrder, Settings } from '../types';
import { fmtDate } from './format';
import { RESULT } from './orders';
import { GRAY, LIGHT, RED, toDataUrl, type DocWithTable } from './pdf';
import logoUrl from '../assets/logo.png';

/** Estrella de cinco puntas rellena o solo con borde. */
function star(doc: jsPDF, cx: number, cy: number, r: number, filled: boolean) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  const segs = pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]);
  doc.setFillColor(245, 180, 0);
  doc.setDrawColor(200, 150, 0);
  doc.setLineWidth(0.2);
  doc.lines(segs, pts[0][0], pts[0][1], [1, 1], filled ? 'FD' : 'S', true);
}

export const orderFileName = (o: ServiceOrder) => {
  const safe = o.client.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_');
  return `${o.number || 'OS'}${safe ? '_' + safe : ''}.pdf`;
};

/** PDF de la orden de servicio: datos, trabajo, fotos, calificación y firma del cliente. */
export async function buildOrderPdf(o: ServiceOrder, photos: OrderPhoto[], s: Settings): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'letter', compress: true }) as DocWithTable;
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 15;
  const CW = W - 2 * M;

  // ---------- Encabezado (mismo estilo de las cotizaciones) ----------
  doc.setFillColor(...RED);
  doc.triangle(0, 0, W, 0, 0, 14, 'F');
  doc.setFillColor(...GRAY);
  doc.triangle(W, 0, W, 6, W * 0.45, 0, 'F');
  const logo = await toDataUrl(logoUrl);
  if (logo) doc.addImage(logo, 'PNG', M, 16, 26, 29);

  doc.setTextColor(...RED);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(s.companyName.toUpperCase(), M + 31, 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(60);
  doc.text(
    [s.nit && `NIT: ${s.nit}`, [s.address, s.city].filter(Boolean).join(' - '), [s.phone, s.email].filter(Boolean).join(' · ')].filter(
      Boolean,
    ) as string[],
    M + 31,
    30,
  );

  const bx = W - M - 55;
  doc.setDrawColor(...RED);
  doc.setLineWidth(0.5);
  doc.roundedRect(bx, 17, 55, 28, 2, 2);
  doc.setFillColor(...RED);
  doc.rect(bx, 17, 55, 8, 'F');
  doc.setTextColor(255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('ORDEN DE SERVICIO', bx + 27.5, 22.5, { align: 'center' });
  doc.setTextColor(30);
  doc.setFontSize(10.5);
  doc.text(o.number || 'Sin número', bx + 27.5, 31, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Fecha: ${fmtDate(o.date)}   Hora: ${o.time}`, bx + 27.5, 36.5, { align: 'center' });
  if (o.ticketNumber) doc.text(`Ticket: ${o.ticketNumber}`, bx + 27.5, 41.5, { align: 'center' });

  // ---------- Datos ----------
  let y = 52;
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 1.8, lineColor: [210, 210, 210] },
    headStyles: { fillColor: GRAY, textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 34, fillColor: LIGHT }, 2: { fontStyle: 'bold', cellWidth: 30, fillColor: LIGHT } },
    head: [[{ content: 'DATOS DEL SERVICIO', colSpan: 4 }]],
    body: [
      o.clientNit ? ['Cliente', o.client, 'NIT / CC', o.clientNit] : ['Cliente', { content: o.client, colSpan: 3 }],
      ['Dirección', o.address, 'Ciudad', o.city],
      ['Persona que atendió', o.attendedBy, 'Teléfono', o.phone],
      ['Tipo de servicio', o.serviceType, 'Sistema', o.system],
      ['Técnico(s)', { content: o.technicians, colSpan: 3 }],
    ],
  });
  y = (doc.lastAutoTable?.finalY ?? y) + 5;

  const ensure = (h: number) => {
    if (y + h > H - 16) {
      doc.addPage();
      y = 18;
    }
  };
  const block = (title: string, text: string) => {
    if (!text.trim()) return;
    doc.setFontSize(9);
    const lines: string[] = doc.splitTextToSize(text.trim(), CW);
    ensure(8 + Math.min(lines.length, 6) * 4);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...RED);
    doc.text(title, M, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(40);
    for (const l of lines) {
      ensure(4);
      doc.text(l, M, y);
      y += 4;
    }
    y += 3;
  };

  block('MOTIVO DEL SERVICIO', o.reason);
  block('DIAGNÓSTICO', o.diagnosis);
  block('TRABAJO REALIZADO', o.work);
  block('EQUIPOS / MATERIALES UTILIZADOS', o.materials || 'N/A');

  // estado final destacado
  ensure(12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...RED);
  doc.text('ESTADO FINAL DEL SERVICIO', M, y);
  doc.setFillColor(...LIGHT);
  doc.roundedRect(M + 58, y - 4, 70, 6, 1, 1, 'F');
  doc.setTextColor(30);
  doc.text(RESULT[o.result], M + 60, y);
  y += 8;
  if (o.needsQuote) block('REQUIERE COTIZACIÓN', o.quoteNotes);

  // ---------- Fotos: dos por fila ----------
  if (photos.length) {
    ensure(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...RED);
    doc.text('REGISTRO FOTOGRÁFICO', M, y);
    y += 3;
    const gap = 5;
    const cellW = (CW - gap) / 2;
    const maxH = 85;
    for (let i = 0; i < photos.length; i += 2) {
      const row = photos.slice(i, i + 2).map((p) => {
        const { width, height } = doc.getImageProperties(p.data);
        const k = Math.min(cellW / width, maxH / height);
        return { p, w: width * k, h: height * k };
      });
      const rowH = Math.max(...row.map((r) => r.h));
      ensure(rowH + 4);
      row.forEach((r, j) => doc.addImage(r.p.data, 'JPEG', M + j * (cellW + gap) + (cellW - r.w) / 2, y, r.w, r.h, undefined, 'FAST'));
      y += rowH + gap;
    }
  }

  // ---------- Calificación y firma ----------
  ensure(48);
  y += 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...RED);
  doc.text('VALORACIÓN DEL CLIENTE', M, y);
  if (o.rating > 0) for (let i = 0; i < 5; i++) star(doc, M + 64 + i * 7, y - 1.3, 2.8, i < o.rating);
  else {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120);
    doc.text('No calificó', M + 60, y);
  }
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...RED);
  doc.text('FIRMA DE ACEPTACIÓN DEL CLIENTE', M, y);
  y += 2;
  if (o.signature) {
    const { width, height } = doc.getImageProperties(o.signature);
    const k = Math.min(70 / width, 28 / height);
    doc.addImage(o.signature, 'PNG', M, y, width * k, height * k);
    y += height * k;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120);
    doc.text('Sin firma', M, y + 8);
    y += 14;
  }
  doc.setDrawColor(120);
  doc.setLineWidth(0.3);
  doc.line(M, y + 1, M + 75, y + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(40);
  doc.text(`${o.signerName || o.attendedBy || ''}${o.signature ? ` · ${fmtDate(o.date)} ${o.time}` : ''}`, M, y + 5);

  // ---------- Pie de página ----------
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
    doc.text(`${o.number} · Página ${i} de ${pages}`, W - M, H - 4, { align: 'right' });
  }
  return doc;
}
