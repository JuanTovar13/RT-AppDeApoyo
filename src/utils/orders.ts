import type { OrderResult, ServiceOrder, Ticket, UserProfile } from '../types';
import { today, uid } from './format';

export const ORDER_TYPES = [
  'Soporte técnico',
  'Mantenimiento preventivo',
  'Mantenimiento correctivo',
  'Instalación',
  'Visita técnica / diagnóstico',
];

export const RESULT: Record<OrderResult, string> = {
  resuelto: 'Resuelto 100%',
  parcial: 'Resuelto parcialmente',
  pendiente: 'Pendiente (repuesto / otra visita)',
  no_resuelto: 'No resuelto',
};

/** Máximo de fotos por orden: cada una va en su propio documento de Firestore (≤ 1 MB). */
export const MAX_PHOTOS = 8;

const now = () => new Date();
const hhmm = (d = now()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function emptyOrder(me: UserProfile): ServiceOrder {
  const at = now().toISOString();
  return {
    id: uid(),
    number: '',
    date: today(),
    time: hhmm(),
    client: '',
    clientNit: '',
    address: '',
    city: '',
    attendedBy: '',
    phone: '',
    email: '',
    serviceType: ORDER_TYPES[0],
    system: '',
    reason: '',
    diagnosis: '',
    work: '',
    materials: '',
    result: 'resuelto',
    needsQuote: false,
    quoteNotes: '',
    technicians: me.name,
    rating: 0,
    signature: '',
    signerName: '',
    status: 'borrador',
    photoCount: 0,
    createdBy: me.uid,
    createdAt: at,
    updatedAt: at,
  };
}

/** La orden de una visita sale ya llena con lo que se sabe del ticket. */
export function orderFromTicket(t: Ticket, me: UserProfile): ServiceOrder {
  const o = emptyOrder(me);
  return {
    ...o,
    ticketId: t.id,
    ticketNumber: t.number,
    client: t.client,
    clientNit: t.clientNit,
    address: t.address,
    city: t.city,
    attendedBy: t.contact,
    phone: t.phone,
    email: t.email,
    system: t.serviceType,
    serviceType: /mantenimiento/i.test(t.serviceType) ? 'Mantenimiento preventivo' : o.serviceType,
    reason: t.problem,
    // el que llena la orden va primero
    technicians: [me.name, ...t.assignedNames.filter((n) => n !== me.name)].join(', '),
  };
}

/** Rellena campos que no existían en órdenes guardadas por versiones anteriores. */
export const normalizeOrder = (id: string, d: Partial<ServiceOrder>): ServiceOrder => ({
  ...emptyOrder({ uid: d.createdBy ?? '', name: '', email: '', role: 'tecnico', active: true, createdAt: '' }),
  technicians: '',
  ...d,
  id,
});

/** Reduce una foto del celular a JPEG de máx. 1280 px (≈150 KB) para guardarla sin servicio de archivos. */
export async function shrinkPhoto(file: File, max = 1280, quality = 0.72): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    let q = quality;
    let data = canvas.toDataURL('image/jpeg', q);
    // seguro contra el límite de 1 MB por documento
    while (data.length > 700_000 && q > 0.3) data = canvas.toDataURL('image/jpeg', (q -= 0.15));
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Lo que le falta a la orden para poder cerrarla. */
export function missingForClose(o: ServiceOrder): string[] {
  const m: string[] = [];
  if (!o.client.trim()) m.push('el cliente');
  if (!o.address.trim()) m.push('la dirección');
  if (!o.work.trim()) m.push('el trabajo realizado');
  if (o.needsQuote && !o.quoteNotes.trim()) m.push('qué hay que cotizar');
  if (!o.signature) m.push('la firma del cliente');
  return m;
}
