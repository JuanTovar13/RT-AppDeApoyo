// POST /api/notify-ticket { id }
// Lo llama el formulario público justo después de guardar la solicitud: envía el aviso a ingeniería.
// No requiere sesión: las reglas dejan leer una solicitud web nueva solo mientras no se haya marcado como avisada
// (y solo conociendo su id, que es aleatorio). Se avisa una vez por ticket y siempre a la misma dirección.
import { appUrl, env, esc, fail, from, getDoc, mailer, patchDoc, table } from './_lib.js';

const URGENCY = { urgente: 'URGENTE (hoy mismo)', pronto: 'Pronto (1–2 días)', programar: 'Programar' };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const id = req.body?.id;
  if (typeof id !== 'string' || !/^[A-Za-z0-9]{10,40}$/.test(id)) return res.status(400).json({ error: 'Solicitud inválida' });

  try {
    const t = await getDoc(`tickets/${id}`);
    // ya avisado, asignado, viejo o inexistente: no se envía nada
    const fresh = t && Date.now() - Date.parse(t.createdAt) < 2 * 3600_000;
    if (!t || t.source !== 'web' || t.mailedAt || !fresh) return res.status(200).json({ ok: true, skipped: true });

    const link = `${appUrl(req)}/#/tickets/${id}`;
    await mailer().sendMail({
      from: from(),
      to: env.tickets,
      replyTo: t.email || undefined,
      subject: `${t.urgency === 'urgente' ? '🔴 URGENTE · ' : ''}Solicitud de servicio: ${t.client}`,
      html:
        `<p style="font:15px Arial,sans-serif">Llegó una solicitud por el formulario web.</p>` +
        table([
          ['Urgencia', URGENCY[t.urgency] || t.urgency],
          ['Cliente', t.client],
          ['NIT / CC', t.clientNit],
          ['Contacto', t.contact],
          ['Teléfono', t.phone],
          ['Correo', t.email],
          ['Dirección', [t.address, t.city].filter(Boolean).join(', ')],
          ['Tipo de servicio', t.serviceType],
          ['Qué necesita', t.problem],
        ]) +
        `<p style="font:15px Arial,sans-serif"><a href="${esc(link)}">Abrir el ticket en RT Link para asignarlo</a></p>`,
    });
    // desde aquí la solicitud deja de ser legible sin sesión y no se vuelve a avisar
    await patchDoc(`tickets/${id}`, { mailedAt: new Date().toISOString() });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return fail(res, e);
  }
}
