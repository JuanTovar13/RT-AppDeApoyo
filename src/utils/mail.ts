import { auth } from '../firebase';
import type { OrderPhoto, ServiceOrder, Settings } from '../types';

/**
 * Correos que envía el servidor (carpeta /api, funciones de Vercel). Las direcciones de destino y la
 * cuenta que envía se configuran en Vercel, no en la app: así nadie puede usar la app para mandar correos a terceros.
 */

/** Avisa a ingeniería que llegó una solicitud por el formulario público. Si falla, el ticket igual quedó guardado. */
export function notifyNewTicket(ticketId: string) {
  return fetch('/api/notify-ticket', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: ticketId }),
    keepalive: true,
  }).catch(() => undefined);
}

/** Aviso push a los técnicos de una visita (lo manda el servidor). Si falla, el técnico igual la ve en su agenda. */
export async function notifyAssigned(ticketId: string, uids: string[], kind: 'asignado' | 'reprogramado') {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const res = await fetch('/api/notify-assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify({ ticketId, uids, kind }),
    });
    if (!res.ok) console.warn('Aviso push', res.status, await res.text());
  } catch (e) {
    console.warn('Aviso push', e);
  }
}

/** Genera el PDF de la orden y lo envía a soporte (y al cliente, si se pide). */
export async function sendOrderMail(o: ServiceOrder, photos: OrderPhoto[], s: Settings, copyToClient: boolean): Promise<string | null> {
  if (!navigator.onLine) return 'No hay conexión. Podrá enviarla desde «Órdenes de servicio» cuando vuelva la señal.';
  const user = auth.currentUser;
  if (!user) return 'La sesión se cerró. Vuelva a entrar.';
  // el generador de PDF se carga solo cuando se necesita
  const { buildOrderPdf, orderFileName } = await import('./orderPdf');
  const doc = await buildOrderPdf(o, photos, s);
  const pdf = doc.output('datauristring').split(',')[1];
  try {
    const res = await fetch('/api/send-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify({ orderId: o.id, filename: orderFileName(o), pdf, copyToClient }),
    });
    if (res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return body.error ?? `El servidor respondió ${res.status}.`;
  } catch {
    return 'No se pudo contactar el servidor de correo.';
  }
}
