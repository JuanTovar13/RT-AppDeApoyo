import { collection, doc, getDocs, writeBatch, type DocumentReference, type DocumentData } from 'firebase/firestore';
import { db } from '../firebase';
import type { OrderPhoto, Quote, ServiceOrder, Survey, Ticket } from '../types';

/**
 * Depuración de documentos antiguos: se descarga un respaldo completo (con fotos y encuestas) para guardarlo en el
 * servidor de la empresa y luego se borra de la nube. Con «Importar respaldo» vuelven a quedar editables.
 * Los consecutivos no se reutilizan: el contador de la nube nunca baja.
 */
export const ARCHIVE_KIND = 'rt-link-archivo';

export interface ArchiveFile {
  kind: typeof ARCHIVE_KIND;
  version: 1;
  createdAt: string;
  /** se depuró lo anterior a esta fecha (yyyy-mm-dd) */
  before: string;
  tickets: Ticket[];
  orders: ServiceOrder[];
  /** fotos de cada orden, por id de la orden */
  photos: Record<string, OrderPhoto[]>;
  quotes: Quote[];
  surveys: Survey[];
}

export interface Selection {
  tickets: Ticket[];
  orders: ServiceOrder[];
  quotes: Quote[];
  surveys: Survey[];
}

const CLOSED_TICKET = ['terminado', 'cancelado'];

/**
 * Qué se puede depurar: lo cerrado antes de la fecha, y sin dejar enlaces rotos con lo que se queda
 * (un ticket sale con su orden, la orden con su ticket y su cotización, y las encuestas con su orden).
 */
export function selectOld(before: string, d: Selection): Selection {
  const tickets = new Map(d.tickets.map((t) => [t.id, t]));
  const orders = new Map(d.orders.map((o) => [o.id, o]));
  const quotes = new Map(d.quotes.map((q) => [q.id, q]));

  const T = new Set(d.tickets.filter((t) => CLOSED_TICKET.includes(t.status) && t.updatedAt.slice(0, 10) < before).map((t) => t.id));
  // cerrada y enviada; si pidió cotización, que ya la tenga
  const O = new Set(d.orders.filter((o) => o.status === 'firmada' && o.date < before && !(o.needsQuote && !o.quoteId)).map((o) => o.id));
  const Q = new Set(d.quotes.filter((q) => q.date < before).map((q) => q.id));

  // un documento enlazado que existe en la nube y se queda arrastra al otro: se repite hasta que no cambie nada
  const stays = (set: Set<string>, all: Map<string, unknown>, id?: string) => !!id && all.has(id) && !set.has(id);
  for (let changed = true; changed; ) {
    changed = false;
    const drop = (set: Set<string>, id: string) => set.delete(id) && (changed = true);
    for (const id of T) if (stays(O, orders, tickets.get(id)!.orderId)) drop(T, id);
    for (const id of O) {
      const o = orders.get(id)!;
      if (stays(T, tickets, o.ticketId) || stays(Q, quotes, o.quoteId)) drop(O, id);
    }
    for (const id of Q) if (stays(O, orders, quotes.get(id)!.orderId)) drop(Q, id);
  }

  return {
    tickets: d.tickets.filter((t) => T.has(t.id)),
    orders: d.orders.filter((o) => O.has(o.id)),
    quotes: d.quotes.filter((q) => Q.has(q.id)),
    surveys: d.surveys.filter((s) => O.has(s.orderId)),
  };
}

async function photosOf(orderId: string): Promise<OrderPhoto[]> {
  const s = await getDocs(collection(db, 'orders', orderId, 'photos'));
  return s.docs.map((p) => ({ ...(p.data() as OrderPhoto), id: p.id })).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Arma el archivo de respaldo (descarga las fotos de cada orden). Devuelve un Blob para guardar. */
export async function buildArchive(before: string, sel: Selection, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const photos: Record<string, OrderPhoto[]> = {};
  let n = 0;
  for (const o of sel.orders) {
    photos[o.id] = await photosOf(o.id);
    onProgress?.(++n, sel.orders.length);
  }
  const file: ArchiveFile = { kind: ARCHIVE_KIND, version: 1, createdAt: new Date().toISOString(), before, ...sel, photos };
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}

export function parseArchive(json: string): ArchiveFile | null {
  try {
    const d = JSON.parse(json);
    return d?.kind === ARCHIVE_KIND ? (d as ArchiveFile) : null;
  } catch {
    return null;
  }
}

async function commitAll(ops: ((b: ReturnType<typeof writeBatch>) => void)[]) {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    ops.slice(i, i + 400).forEach((op) => op(batch));
    await batch.commit();
  }
}

/**
 * Borra de la nube lo seleccionado, pero solo lo que está completo en el archivo que la persona guardó:
 * si algo cambió desde la descarga (p. ej. una foto nueva), ese documento se deja y se informa.
 */
export async function purge(sel: Selection, file: ArchiveFile): Promise<{ deleted: number; skipped: string[] }> {
  const inFile = {
    tickets: new Set(file.tickets.map((t) => t.id)),
    orders: new Set(file.orders.map((o) => o.id)),
    quotes: new Set(file.quotes.map((q) => q.id)),
    surveys: new Set(file.surveys.map((s) => s.id)),
  };
  const skipped: string[] = [];
  const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
  const del = (r: DocumentReference) => ops.push((b) => b.delete(r));

  const orders: ServiceOrder[] = [];
  for (const o of sel.orders) {
    if (!inFile.orders.has(o.id)) {
      skipped.push(o.number || o.id);
      continue;
    }
    const now = await photosOf(o.id);
    const saved = new Set((file.photos[o.id] ?? []).map((p) => p.id));
    if (!now.every((p) => saved.has(p.id))) {
      skipped.push(o.number || o.id);
      continue;
    }
    orders.push(o);
    // primero las fotos y luego la orden
    now.forEach((p) => del(doc(db, 'orders', o.id, 'photos', p.id)));
  }
  const keptOrders = new Set(orders.map((o) => o.id));
  sel.surveys.filter((s) => keptOrders.has(s.orderId) && inFile.surveys.has(s.id)).forEach((s) => del(doc(db, 'surveys', s.id)));
  orders.forEach((o) => del(doc(db, 'orders', o.id)));
  // tickets y cotizaciones enlazados a una orden que no se borró se quedan también
  const skippedOrders = new Set(sel.orders.filter((o) => !keptOrders.has(o.id)).map((o) => o.id));
  for (const t of sel.tickets) {
    if (!inFile.tickets.has(t.id) || (t.orderId && skippedOrders.has(t.orderId))) skipped.push(t.number || t.id);
    else del(doc(db, 'tickets', t.id));
  }
  for (const q of sel.quotes) {
    if (!inFile.quotes.has(q.id) || (q.orderId && skippedOrders.has(q.orderId))) skipped.push(`cotización ${q.number || q.id}`);
    else del(doc(db, 'quotes', q.id));
  }
  await commitAll(ops);
  return { deleted: ops.length, skipped };
}

/**
 * Vuelve a subir a la nube lo de un archivo de depuración (quedan editables otra vez).
 * Las encuestas ya respondidas no vuelven a surveys (las reglas no dejan que nadie escriba una respuesta del cliente):
 * su resultado queda como copia en la orden (surveyResult). Las sin responder sí, para que el enlace siga sirviendo.
 */
export async function restoreArchive(file: ArchiveFile): Promise<{ docs: number; answeredSurveys: number }> {
  const open = file.surveys.filter((s) => !s.answeredAt);
  const answered = new Map(file.surveys.filter((s) => s.answeredAt).map((s) => [s.orderId, s]));
  const withResult = (o: ServiceOrder): ServiceOrder => {
    const s = answered.get(o.id);
    return s ? { ...o, surveyResult: { rating: s.rating, comment: s.comment, answeredAt: s.answeredAt } } : o;
  };
  const ops: [DocumentReference, DocumentData][] = [
    ...file.tickets.map((t): [DocumentReference, DocumentData] => [doc(db, 'tickets', t.id), t]),
    ...file.quotes.map((q): [DocumentReference, DocumentData] => [doc(db, 'quotes', q.id), q]),
    ...file.orders.map((o): [DocumentReference, DocumentData] => [doc(db, 'orders', o.id), withResult(o)]),
    ...open.map((s): [DocumentReference, DocumentData] => [doc(db, 'surveys', s.id), s]),
  ];
  // las fotos después de su orden (la regla de las fotos consulta la orden)
  const photos = Object.entries(file.photos).flatMap(([orderId, list]) =>
    list.map((p): [DocumentReference, DocumentData] => [doc(db, 'orders', orderId, 'photos', p.id), { data: p.data, createdAt: p.createdAt }]),
  );
  // las fotos pesan hasta ~700 KB: de a pocas por lote (un lote admite máx. 10 MB)
  await commitAll(ops.map(([r, d]) => (b) => b.set(r, d)));
  for (let i = 0; i < photos.length; i += 8) {
    const batch = writeBatch(db);
    photos.slice(i, i + 8).forEach(([r, d]) => batch.set(r, d));
    await batch.commit();
  }
  return { docs: ops.length + photos.length, answeredSurveys: file.surveys.length - open.length };
}
