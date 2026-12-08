// POST /api/notify-assign { ticketId, uids, kind: 'asignado' | 'reprogramado' }  con  Authorization: Bearer <token de Firebase>
// Manda un aviso push (Web Push) a los celulares de los técnicos de una visita, aunque tengan la app cerrada.
// Solo la oficina lo pide; el ticket y las suscripciones (pushSubs) se leen con su sesión.
// POST /api/notify-assign { kind: 'prueba' }: cualquier usuario activo se manda un aviso de prueba a sus propios celulares.
//
// Variables de entorno (Vercel): VITE_VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY (par de claves de `npx web-push generate-vapid-keys`),
// VAPID_SUBJECT opcional (por defecto mailto:ingenieria@rtsoldeing.com). Sin claves, no se manda nada y la app sigue igual.
import * as webpush from 'web-push';
import { HttpError, deleteDoc, fail, getDoc, queryIn, requireOffice, requireUser } from './_lib.js';

const when = (t) => {
  if (!t.scheduledDate) return 'sin fecha';
  const [y, m, d] = t.scheduledDate.split('-');
  return `${d}/${m}/${y}${t.scheduledTime ? ' ' + t.scheduledTime : ''}`;
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  const { ticketId, uids, kind } = req.body || {};
  if (!token) return res.status(401).json({ error: 'Debe iniciar sesión.' });
  const test = kind === 'prueba';
  if (
    !test &&
    (typeof ticketId !== 'string' ||
      !/^[\w-]{6,60}$/.test(ticketId) ||
      !Array.isArray(uids) ||
      !uids.length ||
      uids.length > 20 ||
      !uids.every((u) => typeof u === 'string' && /^[\w-]{6,128}$/.test(u)) ||
      !['asignado', 'reprogramado'].includes(kind))
  )
    return res.status(400).json({ error: 'Solicitud inválida' });

  const pub = process.env.VITE_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;

  try {
    const me = test ? await requireUser(token) : await requireOffice(token);
    if (!pub || !priv) return res.status(200).json({ sent: 0, configured: false });

    let to;
    let payload;
    let urgent = false;
    if (test) {
      to = [me.uid];
      payload = JSON.stringify({
        title: 'Aviso de prueba · RT Link',
        body: 'Si ve esto, los avisos de visitas asignadas le llegarán a este celular.',
        tag: 'rt-prueba',
        url: '/#/',
      });
    } else {
      const t = await getDoc(`tickets/${ticketId}`, token);
      if (!t) throw new HttpError(404, 'No se encontró el ticket.');
      // solo a quienes de verdad van a esa visita
      to = uids.filter((u) => (t.assignedTo || []).includes(u));
      if (!to.length) return res.status(200).json({ sent: 0 });
      urgent = t.urgency === 'urgente';
      payload = JSON.stringify({
        title: `${urgent ? '⚠ ' : ''}${kind === 'asignado' ? 'Le asignaron una visita' : 'Cambió la fecha de su visita'} · ${when(t)}`,
        body: `${t.client} · ${t.address}${t.city ? ', ' + t.city : ''}\n${t.serviceType ? t.serviceType + ': ' : ''}${String(t.problem || '').slice(0, 120)}`,
        tag: `rt-ticket-${ticketId}`,
        url: '/#/',
      });
    }

    const subs = await queryIn('pushSubs', 'uid', to, token);
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:ingenieria@rtsoldeing.com', pub, priv);
    let sent = 0;
    let removed = 0;
    const errors = [];
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 24 * 3600, urgency: urgent || test ? 'high' : 'normal' });
          sent++;
        } catch (e) {
          // el celular canceló la suscripción (desinstaló, borró datos, quitó el permiso): se olvida
          if (e.statusCode === 404 || e.statusCode === 410) {
            if (await deleteDoc(`pushSubs/${s.id}`, token)) removed++;
          } else {
            console.error('Push', e.statusCode, e.body || e.message);
            errors.push(`${e.statusCode || ''} ${String(e.body || e.message || '').slice(0, 200)}`.trim());
          }
        }
      }),
    );
    return res.status(200).json({ sent, removed, devices: subs.length, ...(errors.length ? { errors } : {}) });
  } catch (e) {
    return fail(res, e);
  }
}
