// POST /api/send-order { orderId, filename, pdf (base64), copyToClient }  con  Authorization: Bearer <token de Firebase>
// Envía el PDF de la orden de servicio a soporte y, si se pide, en otro correo al cliente (al correo que quedó en la orden)
// con la encuesta de satisfacción: cinco estrellas que abren la encuesta (#/encuesta/<id>?r=n) ya marcada.
// Solo la oficina la envía, después de revisarla; la orden se lee con su sesión.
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
    // la oficina revisa la orden y es la única que la envía (el token ya lo validó Firestore al leer la orden)
    const uid = JSON.parse(Buffer.from(token.split('.')[1] || '', 'base64url').toString() || '{}').user_id;
    const me = uid && (await getDoc(`users/${uid}`, token));
    if (!me || me.role !== 'oficina' || me.active !== true) throw new HttpError(403, 'Solo la oficina envía las órdenes de servicio.');

    const client = copyToClient && isEmail(o.email) ? o.email.trim() : undefined;
    const name = typeof filename === 'string' && /^[\w .-]{1,120}\.pdf$/.test(filename) ? filename : `${o.number || 'OS'}.pdf`;
    const link = `${appUrl(req)}/#/ordenes/${orderId}`;
    const attachment = { filename: name, content: Buffer.from(pdf, 'base64'), contentType: 'application/pdf' };

    await mailer().sendMail({
      from: from(),
      to: env.orders,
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
      attachments: [attachment],
    });
    if (client) {
      const survey = typeof o.surveyId === 'string' && /^[A-Za-z0-9]{15,40}$/.test(o.surveyId) ? `${appUrl(req)}/#/encuesta/${o.surveyId}` : '';
      await mailer().sendMail({
        from: from(),
        to: client,
        replyTo: env.tickets,
        subject: `Su orden de servicio ${o.number || ''} · RT Soluciones de Ingeniería`.replace('  ', ' '),
        html: clientHtml(o, survey),
        attachments: [attachment],
      });
    }
    // la regla deja a quien hizo la orden (o a la oficina) marcar solo estos dos campos
    await patchDoc(`orders/${orderId}`, { mailedAt: new Date().toISOString(), mailedTo: [env.orders, client].filter(Boolean) }, token);
    return res.status(200).json({ ok: true });
  } catch (e) {
    return fail(res, e);
  }
}

/** Correo al cliente: gracias, la orden adjunta y, si hay encuesta, las cinco estrellas para calificar. */
export function clientHtml(o, survey) {
  const p = (t) => `<p style="font:15px Arial,sans-serif;color:#333">${t}</p>`;
  const stars = [1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<td style="padding:0 4px;text-align:center"><a href="${esc(`${survey}?r=${n}`)}" title="${n} de 5" ` +
        `style="font:36px Arial,sans-serif;color:#f5b400;text-decoration:none">&#9733;</a>` +
        `<div style="font:12px Arial,sans-serif;color:#888">${n}</div></td>`,
    )
    .join('');
  return (
    p(`Hola${o.attendedBy ? ` ${esc(o.attendedBy)}` : ''}:`) +
    p(
      `Gracias por confiar en RT Soluciones de Ingeniería. Adjuntamos la orden de servicio ${esc(o.number || '')} de la visita ` +
        `a <b>${esc(o.client)}</b>${o.technicians ? `, atendida por ${esc(o.technicians)}` : ''}.`,
    ) +
    (survey
      ? p('<b>¿Cómo le pareció el servicio?</b> Toque una estrella para calificarnos (1 = malo, 5 = excelente). Solo toma un minuto y nos ayuda a mejorar.') +
        `<table role="presentation" style="border-collapse:collapse;margin:8px 0 16px"><tr>${stars}</tr></table>` +
        p(`Si las estrellas no funcionan, abra este enlace: <a href="${esc(survey)}">${esc(survey)}</a>`)
      : '') +
    p('Si tiene alguna pregunta, responda este correo.')
  );
}
