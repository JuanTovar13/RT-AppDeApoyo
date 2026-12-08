import type { DocumentData } from 'firebase/firestore';
import type { Ticket, TicketStatus, TicketUrgency } from '../types';
import { addDays, today, uid } from './format';
import { showLocalNotification } from './push';

export const URGENCY: Record<TicketUrgency, { label: string; hint: string; rank: number }> = {
  urgente: { label: 'Urgente', hint: 'Hoy mismo: algo dejó de funcionar o hay riesgo', rank: 0 },
  pronto: { label: 'Pronto', hint: 'En uno o dos días', rank: 1 },
  programar: { label: 'Programar', hint: 'Cuando haya agenda: mantenimiento, mejora, revisión', rank: 2 },
};

export const STATUS: Record<TicketStatus, string> = {
  nuevo: 'Nuevo',
  asignado: 'Asignado',
  en_camino: 'En camino',
  en_sitio: 'En sitio',
  terminado: 'Terminado',
  cancelado: 'Cancelado',
};

export const SERVICE_TYPES = [
  'Cámaras / CCTV',
  'Alarma',
  'Control de acceso',
  'Citofonía',
  'Cerca eléctrica',
  'Red / cableado',
  'Eléctrico',
  'Mantenimiento general',
  'Otro',
];

/** Los tickets del formulario público llegan sin los campos que solo llena la oficina. */
export function normalizeTicket(id: string, d: DocumentData): Ticket {
  return {
    number: '',
    source: 'web',
    client: '',
    clientNit: '',
    contact: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    serviceType: '',
    problem: '',
    urgency: 'pronto',
    status: 'nuevo',
    assignedTo: [],
    assignedNames: [],
    scheduledDate: '',
    scheduledTime: '',
    instructions: '',
    closingNotes: '',
    history: [],
    consent: false,
    createdAt: '',
    updatedAt: '',
    ...(d as Partial<Ticket>),
    id,
  };
}

export function emptyTicket(): Ticket {
  const now = new Date().toISOString();
  return { ...normalizeTicket(uid(), {}), source: 'oficina', consent: true, createdAt: now, updatedAt: now };
}

/** Orden de trabajo: primero lo que tiene fecha (por fecha y hora), luego por urgencia y antigüedad. */
export function byAgenda(a: Ticket, b: Ticket) {
  const da = a.scheduledDate || '9999';
  const dbb = b.scheduledDate || '9999';
  return (
    da.localeCompare(dbb) ||
    (a.scheduledTime || '99').localeCompare(b.scheduledTime || '99') ||
    URGENCY[a.urgency].rank - URGENCY[b.urgency].rank ||
    a.createdAt.localeCompare(b.createdAt)
  );
}

/** Bandeja de entrada: urgencia primero y, dentro de la misma, la más antigua primero. */
export const byUrgency = (a: Ticket, b: Ticket) => URGENCY[a.urgency].rank - URGENCY[b.urgency].rank || a.createdAt.localeCompare(b.createdAt);

export const isOpen = (t: Ticket) => t.status !== 'terminado' && t.status !== 'cancelado';

export type AgendaGroup = 'atrasados' | 'hoy' | 'manana' | 'proximos' | 'sinFecha';

export function agendaGroup(t: Ticket): AgendaGroup {
  if (!t.scheduledDate) return 'sinFecha';
  const d = today();
  if (t.scheduledDate < d) return 'atrasados';
  if (t.scheduledDate === d) return 'hoy';
  if (t.scheduledDate === addDays(d, 1)) return 'manana';
  return 'proximos';
}

export const mapsUrl = (t: Pick<Ticket, 'address' | 'city'>) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([t.address, t.city, 'Colombia'].filter(Boolean).join(', '))}`;

/** Número colombiano para wa.me: sin espacios y con el 57 delante si es un celular de 10 dígitos. */
export function whatsappUrl(phone: string) {
  let n = phone.replace(/\D/g, '');
  if (n.length === 10 && n.startsWith('3')) n = '57' + n;
  return `https://wa.me/${n}`;
}

export const telUrl = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** Hace un minuto, hace 3 h, ayer… para que la oficina vea cuánto lleva esperando el cliente. */
export function ago(iso: string) {
  if (!iso) return '';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

export const publicFormUrl = () => `${location.origin}${location.pathname}#/solicitud`;

/** Aviso con la app abierta (si la persona ya dio permiso). Con la app cerrada avisa el push del servidor. */
export function notifyTickets(list: Ticket[], isOffice: boolean) {
  if (!list.length || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const urgent = list.some((t) => t.urgency === 'urgente');
  const title = isOffice
    ? `${urgent ? '⚠ ' : ''}${list.length === 1 ? 'Nueva solicitud de servicio' : `${list.length} solicitudes nuevas`}`
    : list.length === 1
      ? 'Le asignaron una visita'
      : `Le asignaron ${list.length} visitas`;
  const t = list[0];
  // mismo tag que el aviso push del servidor: si llegan los dos, el celular muestra uno solo
  void showLocalNotification(title, `${t.client} · ${t.address}\n${t.problem.slice(0, 120)}`, `rt-ticket-${t.id}`);
}
