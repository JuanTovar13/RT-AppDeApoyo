// Utilidades compartidas por las funciones de correo (Vercel). Los archivos que empiezan por "_" no son rutas.
//
// No se usa una clave de cuenta de servicio (la organización no permite crearlas): el servidor lee y escribe en
// Firestore por la API REST con la sesión de quien hace la petición (las reglas de firestore.rules deciden qué puede
// ver), o sin sesión para las solicitudes web recién llegadas que las reglas dejan leer mientras no se haya avisado.
import nodemailer from 'nodemailer';

/**
 * Variables de entorno (Vercel → Settings → Environment Variables):
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS   cuenta de correo que envía (p. ej. smtp.gmail.com, 465)
 *   MAIL_FROM      remitente visible (por defecto SMTP_USER)
 *   MAIL_TICKETS   a dónde llegan las solicitudes nuevas (por defecto ingenieria@rtsoldeing.com)
 *   MAIL_ORDERS    a dónde llegan las órdenes de servicio (por defecto soporte@rtsoldeing.com)
 */
export const env = {
  tickets: process.env.MAIL_TICKETS || 'ingenieria@rtsoldeing.com',
  orders: process.env.MAIL_ORDERS || 'soporte@rtsoldeing.com',
};

// Identificadores públicos del proyecto (los mismos de src/firebase.ts; no dan acceso por sí solos).
const PROJECT = process.env.FIREBASE_PROJECT_ID || 'rt-link-890dc';
const API_KEY = process.env.FIREBASE_API_KEY || 'AIzaSyB5DEkXA7hPlkjY7CRur37K6_S4Oo_fPeA';
const emu = process.env.FIRESTORE_EMULATOR_HOST;
const BASE = `${emu ? `http://${emu}` : 'https://firestore.googleapis.com'}/v1/projects/${PROJECT}/databases/(default)/documents`;

/** Error con código HTTP para responder al cliente. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------- Firestore por REST ----------
const decode = (v) => {
  if (!v || 'nullValue' in v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields);
  return null;
};
const decodeFields = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, decode(v)]));
const encode = (v) =>
  v === null || v === undefined
    ? { nullValue: null }
    : typeof v === 'string'
      ? { stringValue: v }
      : typeof v === 'boolean'
        ? { booleanValue: v }
        : typeof v === 'number'
          ? { integerValue: String(Math.round(v)) }
          : Array.isArray(v)
            ? { arrayValue: { values: v.map(encode) } }
            : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)])) } };

const headers = (token) => ({ 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) });

/** Lee un documento. null = no existe o no hay permiso (las reglas no dejan distinguir). */
export async function getDoc(path, token) {
  const res = await fetch(`${BASE}/${path}?key=${API_KEY}`, { headers: headers(token) });
  // token vencido (401) o mal formado (400)
  if (res.status === 401 || (token && res.status === 400)) throw new HttpError(401, 'La sesión expiró. Vuelva a entrar.');
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore ${res.status}: ${await res.text()}`);
  return decodeFields((await res.json()).fields);
}

/** Actualiza solo los campos dados. Devuelve false si las reglas no lo permiten. */
export async function patchDoc(path, data, token) {
  const mask = Object.keys(data).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const res = await fetch(`${BASE}/${path}?key=${API_KEY}&${mask}&currentDocument.exists=true`, {
    method: 'PATCH',
    headers: headers(token),
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, encode(v)])) }),
  });
  if (res.ok) return true;
  if ([400, 403, 404, 409].includes(res.status)) return false;
  throw new Error(`Firestore ${res.status}: ${await res.text()}`);
}

/** Borra un documento. Devuelve false si las reglas no lo permiten. */
export async function deleteDoc(path, token) {
  const res = await fetch(`${BASE}/${path}?key=${API_KEY}`, { method: 'DELETE', headers: headers(token) });
  return res.ok;
}

/** Documentos de una colección cuyo campo está en la lista (máx. 30 valores). Devuelve [{ id, ...campos }]. */
export async function queryIn(collection, field, values, token) {
  const res = await fetch(`${BASE}:runQuery?key=${API_KEY}`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collection }],
        where: { fieldFilter: { field: { fieldPath: field }, op: 'IN', value: encode(values) } },
      },
    }),
  });
  if (res.status === 401) throw new HttpError(401, 'La sesión expiró. Vuelva a entrar.');
  if (!res.ok) throw new Error(`Firestore ${res.status}: ${await res.text()}`);
  return (await res.json())
    .filter((r) => r.document)
    .map((r) => ({ id: r.document.name.split('/').pop(), ...decodeFields(r.document.fields) }));
}

/** Exige un usuario activo. El token ya lo valida Firestore al leer el perfil. */
export async function requireUser(token) {
  let uid;
  try {
    uid = JSON.parse(Buffer.from(token.split('.')[1] || '', 'base64url').toString()).user_id;
  } catch {
    throw new HttpError(401, 'Sesión inválida. Vuelva a entrar.');
  }
  const me = uid && (await getDoc(`users/${uid}`, token));
  if (!me || me.active !== true) throw new HttpError(403, 'Su usuario no está activo.');
  return { ...me, uid };
}

/** Exige que quien llama sea de la oficina (activo). */
export async function requireOffice(token) {
  const me = await requireUser(token);
  if (me.role !== 'oficina') throw new HttpError(403, 'Solo la oficina puede hacer esto.');
  return me;
}

// ---------- Correo ----------
let transport;
export function mailer() {
  if (transport) return transport;
  // pruebas locales: no envía nada, solo muestra en consola qué se habría enviado
  if (process.env.MAIL_TRANSPORT === 'json')
    return (transport = {
      sendMail: async (m) => {
        const files = (m.attachments || []).map((a) => `${a.filename} (${Math.round(a.content.length / 1024)} KB)`);
        console.log('[correo simulado]', JSON.stringify({ to: m.to, cc: m.cc, subject: m.subject, files }));
        // MAIL_SAVE_DIR: guarda los adjuntos para revisarlos
        if (process.env.MAIL_SAVE_DIR) {
          const { writeFileSync } = await import('node:fs');
          for (const a of m.attachments || []) writeFileSync(`${process.env.MAIL_SAVE_DIR}/${a.filename}`, a.content);
        }
        return { messageId: 'simulado' };
      },
    });
  const { SMTP_HOST, SMTP_PORT = '465', SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) throw new HttpError(503, 'Falta configurar la cuenta de correo (SMTP) en Vercel.');
  transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: +SMTP_PORT,
    secure: +SMTP_PORT === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  return transport;
}

export const from = () => process.env.MAIL_FROM || process.env.SMTP_USER || 'RT Link <no-reply@rtsoldeing.com>';

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Tabla de datos para el cuerpo del correo; omite las filas vacías. */
export const table = (rows) =>
  `<table cellpadding="6" style="border-collapse:collapse;font:14px Arial,sans-serif">${rows
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<tr><td style="background:#f4f4f4;font-weight:bold;vertical-align:top;border:1px solid #ddd">${esc(k)}</td>` +
        `<td style="border:1px solid #ddd;white-space:pre-wrap">${esc(v)}</td></tr>`,
    )
    .join('')}</table>`;

/** Dirección de la app para los enlaces del correo. */
export const appUrl = (req) => process.env.APP_URL || `https://${req.headers['x-forwarded-host'] || req.headers.host}`;

export const isEmail = (v) => typeof v === 'string' && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v.trim());

// Errores de nodemailer que conviene explicar en pantalla (no contienen la contraseña).
const SMTP_ERRORS = {
  EAUTH: 'El servidor de correo rechazó el usuario o la contraseña (SMTP_USER / SMTP_PASS en Vercel).',
  EDNS: 'No se encontró el servidor de correo (revise SMTP_HOST en Vercel).',
  ECONNECTION: 'No se pudo conectar con el servidor de correo (revise SMTP_HOST y SMTP_PORT en Vercel).',
  ETIMEDOUT: 'El servidor de correo no respondió a tiempo (revise SMTP_HOST y SMTP_PORT en Vercel).',
  ESOCKET: 'Falló la conexión segura con el servidor de correo (revise SMTP_PORT: 465 con SSL).',
  EENVELOPE: 'El servidor de correo rechazó el remitente o el destinatario (revise MAIL_FROM).',
  EMESSAGE: 'El servidor de correo rechazó el mensaje.',
};

export function fail(res, e) {
  if (e instanceof HttpError) return res.status(e.status).json({ error: e.message });
  console.error(e);
  const smtp = SMTP_ERRORS[e?.code];
  const detail = smtp ? `${smtp} Detalle: ${String(e.response || e.message).slice(0, 200)}` : 'No se pudo enviar el correo.';
  return res.status(500).json({ error: detail, code: e?.code });
}
