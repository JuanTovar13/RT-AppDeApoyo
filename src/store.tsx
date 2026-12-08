import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
} from 'firebase/firestore';
import { db } from './firebase';
import { useAuth } from './auth';
import type { CatalogItem, OrderPhoto, PublicInfo, Quote, ServiceOrder, Settings, Survey, Ticket, TicketStatus, UserProfile } from './types';
import { DEFAULT_SETTINGS, SEED_CATALOG } from './data/seed';
import { padNumber, quoteNumber, today, uid } from './utils/format';
import { normalizeTicket, notifyTickets } from './utils/tickets';
import { syncPush } from './utils/push';
import { notifyAssigned } from './utils/mail';
import { normalizeOrder } from './utils/orders';

/**
 * Datos compartidos en Firestore. Todas las pantallas pasan por aquí.
 *
 * Colecciones: settings/main, public/main, meta/counters, catalog, quotes, tickets, orders (+ photos), users.
 * (La colección reports de los antiguos informes de campo quedó en la nube, pero la app ya no la usa.)
 * Las escrituras se aplican al instante en pantalla (caché local) y se sincronizan en segundo plano,
 * así que funcionan también sin señal. Los consecutivos usan transacciones y se asignan cuando hay conexión.
 */

/** Clave que usaba la versión sin nube: sirve para subir esos datos una vez. */
const LEGACY_KEY = 'rt-app-de-apoyo:v1';

const settingsRef = doc(db, 'settings', 'main');
const countersRef = doc(db, 'meta', 'counters');
const publicRef = doc(db, 'public', 'main');
const ref = (col: string, id: string) => doc(db, col, id);

interface Counters {
  /** de los antiguos informes de campo; se conserva para no repetir números en las cotizaciones viejas */
  report?: number;
  quote?: number;
  ticket?: number;
  order?: number;
}

interface Data {
  settings: Settings;
  catalog: CatalogItem[];
  quotes: Quote[];
  /** oficina: todos los tickets; técnico: solo los asignados a él */
  tickets: Ticket[];
  /** oficina: todas las órdenes de servicio; técnico: las que él hizo */
  orders: ServiceOrder[];
  /** solo la oficina: encuestas de satisfacción */
  surveys: Survey[];
  users: UserProfile[];
}

interface Store extends Data {
  /** ya llegaron los datos iniciales */
  ready: boolean;
  isOffice: boolean;
  profile: UserProfile;
  saveSettings: (s: Settings) => void;
  upsertCatalogItem: (c: CatalogItem) => void;
  deleteCatalogItem: (id: string) => void;
  /** carga los precios de ejemplo; con marca, solo los de esa marca */
  seedCatalog: (brand?: string) => Promise<void>;
  /** guarda varios ítems de una vez (importar lista de precios) */
  importCatalog: (items: CatalogItem[]) => Promise<void>;
  createManualQuote: () => Promise<string>;
  upsertQuote: (q: Quote) => void;
  /** cambia solo el estado (no pisa otros cambios sin guardar) */
  setQuoteStatus: (id: string, status: Quote['status']) => void;
  deleteQuote: (id: string) => void;
  /** oficina: crea o edita un ticket completo */
  upsertTicket: (t: Ticket) => Promise<boolean>;
  /** avanza el estado del ticket y deja constancia en el historial */
  setTicketStatus: (id: string, status: TicketStatus, note?: string) => Promise<boolean>;
  deleteTicket: (id: string) => void;
  /** Guarda la orden de servicio. Devuelve false si falló. El número se asigna cuando hay conexión. */
  upsertOrder: (o: ServiceOrder) => Promise<boolean>;
  deleteOrder: (id: string) => void;
  /** Crea la encuesta de satisfacción de una orden y devuelve su id (se guarda sola al volver la señal). */
  createSurvey: (o: ServiceOrder) => string;
  /** asigna (si falta) y devuelve el número de la orden; necesita conexión */
  numberOrder: (id: string) => Promise<string>;
  loadOrderPhotos: (orderId: string) => Promise<OrderPhoto[]>;
  addOrderPhoto: (orderId: string, p: OrderPhoto) => void;
  deleteOrderPhoto: (orderId: string, photoId: string) => void;
  /** cierra el ticket de la visita con el trabajo realizado de la orden */
  closeTicketWithOrder: (ticketId: string, o: ServiceOrder) => Promise<boolean>;
  /** oficina: crea (o reutiliza) la cotización de lo que la orden dejó pendiente */
  createQuoteFromOrder: (orderId: string) => Promise<string>;
  updateUser: (uid: string, patch: Partial<Pick<UserProfile, 'role' | 'active' | 'name' | 'fieldWork'>>) => void;
  /** borra el perfil y sus avisos push; los tickets cerrados conservan el nombre */
  deleteUser: (uid: string) => void;
  exportData: () => string;
  importData: (json: string) => Promise<void>;
  /** Datos de la versión anterior guardados en este navegador, si los hay */
  legacyData: () => string | null;
  markLegacyImported: () => void;
}

const Ctx = createContext<Store | null>(null);

const errorText = (e: unknown) => {
  const code = (e as { code?: string })?.code;
  if (code === 'permission-denied') return 'No tiene permiso para esta acción.';
  return (e as Error)?.message ?? String(e);
};
const fail = (e: unknown) => {
  console.error(e);
  alert('No se pudo guardar en la nube: ' + errorText(e));
};
/** Escritura en segundo plano: no bloquea la pantalla (sin señal queda en cola). */
const bg = (p: Promise<unknown>) => void p.catch(fail);
/** Espera la confirmación del servidor como máximo unos segundos; sin señal sigue igual (queda en cola). */
const settle = (p: Promise<unknown>, ms = 8000) =>
  Promise.race([
    p.then(
      () => true,
      (e) => (fail(e), false),
    ),
    new Promise<boolean>((r) => setTimeout(() => r(true), ms)),
  ]);

const sortByCreated = <T extends { createdAt: string }>(xs: T[]) => xs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** Escribe muchos documentos en lotes (Firestore admite hasta 500 operaciones por lote). */
async function writeMany(ops: [DocumentReference, DocumentData][]) {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    ops.slice(i, i + 400).forEach(([r, d]) => batch.set(r, d));
    await batch.commit();
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  if (!profile) throw new Error('StoreProvider requiere un usuario activo');
  const isOffice = profile.role === 'oficina';

  const [settingsDoc, setSettingsDoc] = useState<Partial<Settings>>({});
  const [counters, setCounters] = useState<Counters>({});
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [loaded, setLoaded] = useState<Set<string>>(new Set());

  useEffect(() => {
    const done = (k: string) => setLoaded((s) => (s.has(k) ? s : new Set(s).add(k)));
    const onErr = (k: string) => (e: unknown) => {
      console.error(`Error leyendo ${k}`, e);
      done(k);
    };
    const subs = [
      onSnapshot(settingsRef, (s) => (setSettingsDoc((s.data() as Partial<Settings>) ?? {}), done('settings')), onErr('settings')),
      onSnapshot(countersRef, (s) => (setCounters((s.data() as Counters) ?? {}), done('counters')), onErr('counters')),
      onSnapshot(
        collection(db, 'catalog'),
        (s) => (setCatalog(s.docs.map((d) => ({ ...(d.data() as CatalogItem), id: d.id }))), done('catalog')),
        onErr('catalog'),
      ),
      onSnapshot(
        // la regla solo deja leer al técnico los tickets donde está asignado: la consulta debe pedir solo esos
        isOffice ? collection(db, 'tickets') : query(collection(db, 'tickets'), where('assignedTo', 'array-contains', profile.uid)),
        (s) => (setTickets(sortByCreated(s.docs.map((d) => normalizeTicket(d.id, d.data())))), done('tickets')),
        onErr('tickets'),
      ),
      onSnapshot(
        isOffice ? collection(db, 'orders') : query(collection(db, 'orders'), where('createdBy', '==', profile.uid)),
        (s) => (setOrders(sortByCreated(s.docs.map((d) => normalizeOrder(d.id, d.data() as Partial<ServiceOrder>)))), done('orders')),
        onErr('orders'),
      ),
    ];
    if (isOffice) {
      subs.push(
        onSnapshot(
          collection(db, 'surveys'),
          (s) => (setSurveys(s.docs.map((d) => ({ ...(d.data() as Survey), id: d.id }))), done('surveys')),
          onErr('surveys'),
        ),
        onSnapshot(
          collection(db, 'quotes'),
          (s) => (setQuotes(sortByCreated(s.docs.map((d) => ({ ...(d.data() as Quote), id: d.id })))), done('quotes')),
          onErr('quotes'),
        ),
        onSnapshot(
          collection(db, 'users'),
          (s) =>
            (setUsers(s.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id })).sort((a, b) => a.name.localeCompare(b.name))),
            done('users')),
          onErr('users'),
        ),
      );
    }
    return () => subs.forEach((u) => u());
  }, [isOffice, profile.uid]);

  const needed = ['settings', 'counters', 'catalog', 'tickets', 'orders', ...(isOffice ? ['quotes', 'users', 'surveys'] : [])];
  const ready = needed.every((k) => loaded.has(k));

  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...settingsDoc,
    nextQuoteNumber: (counters.quote ?? 0) + 1,
  };

  /** Toma el siguiente consecutivo para la orden (si aún no tiene) y lo devuelve. */
  const assignOrderNumber = (id: string) =>
    runTransaction(db, async (tx) => {
      const c = await tx.get(countersRef);
      const r = await tx.get(ref('orders', id));
      if (!r.exists()) throw new Error('La orden aún no está en la nube.');
      if (r.data().number) return r.data().number as string;
      const next = ((c.data() as Counters | undefined)?.order ?? 0) + 1;
      const number = padNumber('OS', next);
      tx.set(countersRef, { order: next }, { merge: true });
      tx.update(r.ref, { number });
      return number;
    });

  // Las órdenes hechas sin señal también se numeran al volver la conexión (OS-2026-0001).
  const orderNumbering = useRef(new Set<string>());
  // si la orden aún no había llegado al servidor, se reintenta en unos segundos
  const [orderRetry, setOrderRetry] = useState(0);
  useEffect(() => {
    const run = () => {
      if (!navigator.onLine) return;
      const pending = orders
        .filter((o) => !o.number && (isOffice || o.createdBy === profile.uid) && !orderNumbering.current.has(o.id))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      pending.forEach((o) => orderNumbering.current.add(o.id));
      pending.reduce(
        (chain, o) =>
          chain.then(() =>
            assignOrderNumber(o.id)
              .then(() => undefined)
              .catch((e) => {
                console.warn('Numeración de orden pendiente', e);
                setTimeout(() => setOrderRetry((n) => n + 1), 5000);
              })
              .finally(() => orderNumbering.current.delete(o.id)),
          ),
        Promise.resolve(),
      );
    };
    run();
    window.addEventListener('online', run);
    return () => window.removeEventListener('online', run);
  }, [orders, isOffice, profile.uid, orderRetry]);

  // La oficina numera los tickets que llegan del formulario público (el cliente no puede tocar el consecutivo).
  const ticketNumbering = useRef(new Set<string>());
  useEffect(() => {
    if (!isOffice || !navigator.onLine) return;
    // uno tras otro y por orden de llegada, para que el consecutivo siga el orden en que pidieron
    const pending = tickets
      .filter((t) => !t.number && !ticketNumbering.current.has(t.id))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    pending.forEach((t) => ticketNumbering.current.add(t.id));
    pending.reduce(
      (chain, t) =>
        chain.then(() =>
          runTransaction(db, async (tx) => {
          const c = await tx.get(countersRef);
          const r = await tx.get(ref('tickets', t.id));
          if (!r.exists() || r.data().number) return;
          const next = ((c.data() as Counters | undefined)?.ticket ?? 0) + 1;
          tx.set(countersRef, { ticket: next }, { merge: true });
            tx.update(r.ref, { number: padNumber('TK', next) });
          })
            .catch((e) => console.warn('Numeración de ticket pendiente', e))
            .finally(() => ticketNumbering.current.delete(t.id)),
        ),
      Promise.resolve(),
    );
  }, [tickets, isOffice]);

  // Si este celular ya tiene permiso de avisos, queda registrado para los push de quien entró.
  useEffect(() => {
    void syncPush(profile.uid);
  }, [profile.uid]);

  // Aviso del navegador cuando llega una solicitud nueva (oficina) o le asignan una visita (técnico).
  const seenTickets = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!loaded.has('tickets')) return;
    const relevant = tickets.filter((t) => (isOffice ? t.status === 'nuevo' : t.status === 'asignado'));
    if (seenTickets.current) notifyTickets(relevant.filter((t) => !seenTickets.current!.has(t.id)), isOffice);
    seenTickets.current = new Set(relevant.map((t) => t.id));
  }, [tickets, loaded, isOffice]);

  const store: Store = {
    settings,
    catalog,
    quotes,
    tickets,
    orders,
    surveys,
    users,
    ready,
    isOffice,
    profile,

    saveSettings: (s) => {
      const { nextQuoteNumber, ...rest } = s;
      bg(setDoc(settingsRef, rest));
      const pub: PublicInfo = { companyName: s.companyName, phone: s.phone, email: s.email, city: s.city };
      bg(setDoc(publicRef, pub));
      if (nextQuoteNumber !== settings.nextQuoteNumber) bg(setDoc(countersRef, { quote: nextQuoteNumber - 1 }, { merge: true }));
    },

    upsertCatalogItem: (c) => bg(setDoc(ref('catalog', c.id), c)),
    deleteCatalogItem: (id) => bg(deleteDoc(ref('catalog', id))),
    seedCatalog: (brand) => writeMany(SEED_CATALOG.filter((c) => !brand || c.brand === brand).map((c) => [ref('catalog', c.id), c])),
    importCatalog: (items) => writeMany(items.map((c) => [ref('catalog', c.id), c])),

    createManualQuote: () =>
      runTransaction(db, async (tx) => {
        const c = ((await tx.get(countersRef)).data() as Counters | undefined) ?? {};
        const quoteNo = (c.quote ?? 0) + 1;
        const q: Quote = {
          id: uid(),
          number: quoteNumber(quoteNo),
          date: today(),
          validityDays: settings.validityDays,
          client: '',
          clientNit: '',
          contact: '',
          phone: '',
          address: '',
          city: '',
          subject: '',
          scope: '',
          materials: [],
          equipment: [],
          labor: [],
          travel: [],
          discountPct: settings.discountPct ?? 0,
          marginPct: settings.marginPct ?? 40,
          taxMode: settings.taxMode,
          adminPct: settings.adminPct,
          contingencyPct: settings.contingencyPct,
          profitPct: settings.profitPct,
          ivaPct: settings.ivaPct,
          conditions: settings.defaultConditions,
          status: 'borrador',
          preparedBy: profile.name,
          createdAt: new Date().toISOString(),
        };
        tx.set(ref('quotes', q.id), q);
        tx.set(countersRef, { quote: quoteNo }, { merge: true });
        return q.id;
      }),

    upsertQuote: (q) => bg(setDoc(ref('quotes', q.id), q)),
    setQuoteStatus: (id, status) => bg(updateDoc(ref('quotes', id), { status })),
    deleteQuote: (id) => {
      const q = quotes.find((x) => x.id === id);
      bg(deleteDoc(ref('quotes', id)));
      // la orden vuelve a quedar disponible para cotizar
      if (q?.orderId && orders.some((o) => o.id === q.orderId && o.quoteId === id)) bg(updateDoc(ref('orders', q.orderId), { quoteId: deleteField() }));
    },

    upsertTicket: (t) => {
      const current = tickets.find((x) => x.id === t.id);
      const write = setDoc(ref('tickets', t.id), { ...t, number: t.number || current?.number || '', updatedAt: new Date().toISOString() });
      // aviso push a los técnicos: a los recién asignados y, si cambió la fecha u hora, a los que ya iban
      const open = ['asignado', 'en_camino', 'en_sitio'].includes(t.status);
      const others = t.assignedTo.filter((u) => u !== profile.uid);
      const added = open ? others.filter((u) => !current?.assignedTo.includes(u)) : [];
      const moved =
        open && current && (current.scheduledDate !== t.scheduledDate || current.scheduledTime !== t.scheduledTime)
          ? others.filter((u) => current.assignedTo.includes(u))
          : [];
      if (isOffice && (added.length || moved.length))
        write.then(() => {
          if (added.length) notifyAssigned(t.id, added, 'asignado');
          if (moved.length) notifyAssigned(t.id, moved, 'reprogramado');
        }, () => undefined);
      return settle(write);
    },
    setTicketStatus: (id, status, note) => {
      const now = new Date().toISOString();
      const event = { at: now, by: profile.name, status, ...(note ? { note } : {}) };
      return settle(
        updateDoc(ref('tickets', id), {
          status,
          updatedAt: now,
          history: arrayUnion(event),
          ...(status === 'terminado' && note ? { closingNotes: note } : {}),
        }),
      );
    },
    deleteTicket: (id) => bg(deleteDoc(ref('tickets', id))),

    upsertOrder: (o) => {
      const current = orders.find((x) => x.id === o.id);
      // mailedAt y quoteId los escribe otro (el servidor / la cotización): no se pisan
      const { mailedAt: _m, quoteId: _q, ...rest } = o;
      if (!rest.surveyId) delete rest.surveyId;
      return settle(
        setDoc(
          ref('orders', o.id),
          {
            ...rest,
            ...(isOffice && current?.quoteId ? { quoteId: current.quoteId } : {}),
            ...(isOffice && current?.mailedAt ? { mailedAt: current.mailedAt } : {}),
            ...(current?.surveyId && !o.surveyId ? { surveyId: current.surveyId } : {}),
            number: o.number || current?.number || '',
            updatedAt: new Date().toISOString(),
          },
        ),
      );
    },
    deleteOrder: (id) => {
      const sid = orders.find((o) => o.id === id)?.surveyId;
      if (sid) bg(deleteDoc(ref('surveys', sid)));
      // primero las fotos (la regla de las fotos consulta la orden)
      bg(
        getDocs(collection(db, 'orders', id, 'photos'))
          .then((s) => Promise.all(s.docs.map((d) => deleteDoc(d.ref))))
          .then(() => deleteDoc(ref('orders', id))),
      );
    },
    createSurvey: (o) => {
      // id aleatorio de Firestore (20 caracteres): es la llave del enlace del correo
      const r = doc(collection(db, 'surveys'));
      const sv: Omit<Survey, 'id'> = {
        orderId: o.id,
        orderNumber: o.number,
        client: o.client,
        date: o.date,
        serviceType: [o.serviceType, o.system].filter(Boolean).join(' · '),
        technicians: o.technicians,
        createdBy: profile.uid,
        createdAt: new Date().toISOString(),
        rating: 0,
        comment: '',
        answeredAt: '',
      };
      bg(setDoc(r, sv));
      return r.id;
    },
    numberOrder: (id) => assignOrderNumber(id),
    loadOrderPhotos: async (orderId) => {
      const s = await getDocs(collection(db, 'orders', orderId, 'photos'));
      return s.docs.map((d) => ({ ...(d.data() as OrderPhoto), id: d.id })).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    addOrderPhoto: (orderId, p) => bg(setDoc(doc(db, 'orders', orderId, 'photos', p.id), { data: p.data, createdAt: p.createdAt })),
    deleteOrderPhoto: (orderId, photoId) => bg(deleteDoc(doc(db, 'orders', orderId, 'photos', photoId))),

    closeTicketWithOrder: (ticketId, o) => {
      const now = new Date().toISOString();
      const note = `${o.number ? o.number + ': ' : 'Orden de servicio: '}${o.work.trim()}`;
      return settle(
        updateDoc(ref('tickets', ticketId), {
          status: 'terminado',
          updatedAt: now,
          closingNotes: o.work.trim(),
          orderId: o.id,
          history: arrayUnion({ at: now, by: profile.name, status: 'terminado', note }),
        }),
      );
    },

    createQuoteFromOrder: (orderId) =>
      runTransaction(db, async (tx) => {
        const c = ((await tx.get(countersRef)).data() as Counters | undefined) ?? {};
        const os = await tx.get(ref('orders', orderId));
        if (!os.exists()) throw new Error('La orden aún no se ha sincronizado con la nube. Intente de nuevo en unos segundos.');
        const o = normalizeOrder(os.id, os.data() as Partial<ServiceOrder>);
        if (o.quoteId) return o.quoteId;
        const quoteNo = (c.quote ?? 0) + 1;
        const q: Quote = {
          id: uid(),
          number: quoteNumber(quoteNo),
          reportNumber: o.number,
          orderId: o.id,
          ...(o.logo ? { logo: o.logo } : {}),
          date: today(),
          validityDays: settings.validityDays,
          client: o.client,
          clientNit: o.clientNit,
          contact: o.attendedBy,
          phone: o.phone,
          address: o.address,
          city: o.city,
          subject: [o.system, o.quoteNotes.split('\n')[0]].filter(Boolean).join(' - ').slice(0, 140),
          scope: o.quoteNotes,
          materials: [],
          equipment: [],
          labor: [],
          travel: [],
          discountPct: settings.discountPct ?? 0,
          marginPct: settings.marginPct ?? 40,
          taxMode: settings.taxMode,
          adminPct: settings.adminPct,
          contingencyPct: settings.contingencyPct,
          profitPct: settings.profitPct,
          ivaPct: settings.ivaPct,
          conditions: settings.defaultConditions,
          status: 'borrador',
          preparedBy: profile.name,
          createdAt: new Date().toISOString(),
        };
        tx.set(ref('quotes', q.id), q);
        tx.update(os.ref, { quoteId: q.id });
        tx.set(countersRef, { quote: quoteNo }, { merge: true });
        return q.id;
      }),

    updateUser: (userId, patch) => bg(updateDoc(ref('users', userId), patch)),
    deleteUser: (userId) =>
      bg(
        getDocs(query(collection(db, 'pushSubs'), where('uid', '==', userId)))
          .then((s) => Promise.all(s.docs.map((d) => deleteDoc(d.ref))))
          .then(() => deleteDoc(ref('users', userId))),
      ),

    exportData: () => JSON.stringify({ settings, catalog, quotes, tickets, orders }, null, 2),

    importData: async (json) => {
      const d = JSON.parse(json) as Partial<Data>;
      if (!d.settings || !Array.isArray(d.catalog)) throw new Error('Archivo inválido');
      // nextReportNumber: respaldos de cuando existían los informes de campo; ya no se usa
      const { nextQuoteNumber = 1, ...rest } = { ...DEFAULT_SETTINGS, ...d.settings } as Settings & { nextReportNumber?: number };
      delete rest.nextReportNumber;
      await writeMany([
        [settingsRef, rest],
        // nunca se retrocede un consecutivo: se toma el mayor entre la nube y el respaldo
        [countersRef, { report: counters.report ?? 0, quote: Math.max(counters.quote ?? 0, nextQuoteNumber - 1), ticket: counters.ticket ?? 0, order: counters.order ?? 0 }],
        ...d.catalog.map((c): [DocumentReference, DocumentData] => [ref('catalog', c.id), c]),
        ...(d.quotes ?? []).map((q): [DocumentReference, DocumentData] => [ref('quotes', q.id), q]),
        ...(d.tickets ?? []).map((t): [DocumentReference, DocumentData] => [ref('tickets', t.id), t]),
        ...(d.orders ?? []).map((o): [DocumentReference, DocumentData] => [ref('orders', o.id), o]),
      ]);
    },

    legacyData: () => {
      const raw = localStorage.getItem(LEGACY_KEY);
      if (!raw) return null;
      try {
        const d = JSON.parse(raw) as Partial<Data>;
        return d.catalog?.length || d.quotes?.length ? raw : null;
      } catch {
        return null;
      }
    },
    markLegacyImported: () => {
      const raw = localStorage.getItem(LEGACY_KEY);
      if (raw) localStorage.setItem(`${LEGACY_KEY}:subido`, raw);
      localStorage.removeItem(LEGACY_KEY);
    },
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore debe usarse dentro de StoreProvider');
  return s;
}
