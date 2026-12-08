import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * Notificaciones push (Web Push con claves VAPID propias, sin cuenta de servicio de Google).
 * El celular se suscribe y la suscripción queda en pushSubs/{id}; cuando la oficina asigna una visita,
 * /api/notify-assign le manda el aviso a cada suscripción de los técnicos asignados.
 * La clave pública va en Vercel como VITE_VAPID_PUBLIC_KEY (es pública); la privada solo la conoce el servidor.
 */
const KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export const pushSupported = () =>
  typeof Notification !== 'undefined' && 'serviceWorker' in navigator && typeof PushManager !== 'undefined';

/** iPhone/iPad sin instalar la app en la pantalla de inicio: ahí Safari no permite avisos. */
export const needsInstallOnIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator as Navigator & { standalone?: boolean }).standalone;

export function registerServiceWorker() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Service worker', e));
}

const keyBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** id del documento: el mismo celular (endpoint) siempre cae en el mismo documento */
async function subId(endpoint: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(h).slice(0, 20), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function currentSubscription(create: boolean) {
  if (!KEY || !pushSupported() || Notification.permission !== 'granted') return null;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // si cambiaron las claves en Vercel, la suscripción vieja ya no sirve: se renueva
  const old = sub?.options.applicationServerKey;
  if (sub && create && old && new Uint8Array(old).join() !== keyBytes(KEY).join()) {
    await sub.unsubscribe();
    sub = null;
  }
  if (sub || !create) return sub;
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
}

/** Deja registrado este celular para los avisos de quien entró (si ya dio permiso). */
export async function syncPush(uid: string) {
  try {
    const sub = await currentSubscription(true);
    if (!sub) return;
    const j = sub.toJSON();
    if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) return;
    await setDoc(doc(db, 'pushSubs', await subId(j.endpoint)), {
      uid,
      endpoint: j.endpoint,
      keys: { p256dh: j.keys.p256dh, auth: j.keys.auth },
      device: navigator.userAgent.slice(0, 200),
      updatedAt: new Date().toISOString(),
    });
  } catch (e) {
    console.warn('Avisos push', e);
  }
}

/** Pide permiso y registra el celular. Devuelve el permiso que quedó. */
export async function enablePush(uid: string) {
  const perm = await Notification.requestPermission();
  if (perm === 'granted') await syncPush(uid);
  return perm;
}

/** Al cerrar sesión: este celular deja de recibir los avisos de esa persona. */
export async function forgetPushDevice() {
  try {
    const sub = await currentSubscription(false);
    if (sub) await Promise.race([deleteDoc(doc(db, 'pushSubs', await subId(sub.endpoint))), new Promise((r) => setTimeout(r, 3000))]);
  } catch (e) {
    console.warn('Avisos push', e);
  }
}

/** Aviso dentro de la app abierta. En Android solo funciona a través del service worker. */
export async function showLocalNotification(title: string, body: string, tag: string) {
  const icon = '/icon-192.png';
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) return await reg.showNotification(title, { body, tag, icon, data: { url: location.href } });
    new Notification(title, { body, tag, icon });
  } catch (e) {
    console.warn('Aviso', e);
  }
}
