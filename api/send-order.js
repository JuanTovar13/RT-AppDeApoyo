// POST /api/send-order { orderId, filename, pdf (base64), copyToClient }  con  Authorization: Bearer <token de Firebase>
// Envía el PDF de la orden de servicio a soporte (y, si se pide, al correo del cliente que quedó en la orden).
// La orden se lee con la sesión de quien envía: si las reglas no le dejan verla (no es suya ni es de oficina), no se envía.
import { HttpError, appUrl, env, esc, fail, from, getDoc, isEmail, mailer, patchDoc, table } from './_lib.js';

const RESULT = {
  resuelto: 'Resuelto 100%',
  parcial: 'Resuelto parcialmente',
  pendiente: 'Pendiente (repuesto / otra visita)',
  no_resuelto: 'No resuelto',
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  const { orderId, filename, pdf, copyToClient } = req.body || {};
  if (!token) return res.status(401).json({ error: 'Debe iniciar sesión.' });
  if (typeof orderId !== 'string' || !/^[\w-]{6,60}$/.test(orderId) || typeof pdf !== 'string' || !pdf.startsWith('JVBER'))
    return res.status(400).json({ error: 'Solicitud inválida' });

  try {
    const o = await getDoc(`orders/${orderId}`, token);
    if (!o) throw new HttpError(404, 'No se encontró la orden o no tiene permiso para enviarla. Si la acaba de cerrar sin señal, intente en unos segundos.');
    if (o.status !== 'firmada') throw new HttpError(400, 'La orden no se ha cerrado.');

    const cc = copyToClient && isEmail(o.email) ? o.email.trim() : undefined;
    const name = typeof filename === 'string' && /^[\w .-]{1,120}\.pdf$/.test(filename) ? filename : `${o.number || 'OS'}.pdf`;
    const link = `${appUrl(req)}/#/ordenes/${orderId}`;

    await mailer().sendMail({
      from: from(),
      to: env.orders,
      cc,
      subject: `Orden de servicio ${o.number || ''} · ${o.client}${o.needsQuote ? ' · REQUIERE COTIZACIÓN' : ''}`,
      html:
        `<p style="font:15px Arial,sans-serif">Se cerró una orden de servicio. Va adjunta en PDF con las fotos y la firma del cliente.</p>` +
        table([
          ['Cliente', o.client],
          ['Dirección', [o.address, o.city].filter(Boolean).join(', ')],
          ['Tipo de servicio', [o.serviceType, o.system].filter(Boolean).join(' · ')],
          ['Trabajo realizado', o.work],
          ['Estado final', RESULT[o.result] || o.result],
          ['Requiere cotización', o.needsQuote ? o.quoteNotes || 'Sí' : ''],
          ['Técnico(s)', o.technicians],
        ]) +
        `<p style="font:15px Arial,sans-serif"><a href="${esc(link)}">Abrir la orden en RT Link</a></p>`,
      attachments: [{ filename: name, content: Buffer.from(pdf, 'base64'), contentType: 'application/pdf' }],
    });
    // la regla deja a quien hizo la orden (o a la oficina) marcar solo estos dos campos
    await patchDoc(`orders/${orderId}`, { mailedAt: new Date().toISOString(), mailedTo: [env.orders, cc].filter(Boolean) }, token);
    return res.status(200).json({ ok: true });
  } catch (e) {
    return fail(res, e);
  }
}
