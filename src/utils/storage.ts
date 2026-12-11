import type { ServiceOrder } from '../types';

/** Almacenamiento gratis de Firestore (plan Spark): 1 GiB. Pasado eso, la nube deja de aceptar cambios. */
export const STORAGE_LIMIT = 1024 ** 3;
/** desde aquí se avisa en el panel principal */
export const WARN_AT = 0.7;
export const DANGER_AT = 0.9;
/** peso típico de una foto ya reducida, para las órdenes guardadas antes de que se midieran */
const PHOTO_GUESS = 250_000;
/** Firestore guarda además un índice por cada campo: en documentos de texto pesa más o menos lo mismo que el dato */
const INDEX_FACTOR = 2;

const docBytes = (d: unknown) => JSON.stringify(d).length + 64;

export interface StorageEstimate {
  total: number;
  photos: number;
  docs: number;
  pct: number;
  /** órdenes con fotos de antes de medirlas: su peso es aproximado */
  guessedOrders: number;
}

/**
 * Calcula cuánto ocupa la base de datos con lo que la oficina ya tiene cargado (sin leer las fotos).
 * Es aproximado: Firestore no informa el espacio exacto a la aplicación; el dato oficial está en la consola de Firebase.
 */
export function estimateStorage(collections: unknown[][], orders: ServiceOrder[]): StorageEstimate {
  const measured = orders.filter((o) => o.photoCount > 0 && o.photoBytes);
  // promedio de las fotos ya medidas, dentro de lo que puede pesar una foto reducida (máx. ~700 KB)
  const perPhoto = measured.length
    ? Math.min(700_000, Math.max(50_000, measured.reduce((a, o) => a + (o.photoBytes ?? 0), 0) / measured.reduce((a, o) => a + o.photoCount, 0)))
    : PHOTO_GUESS;
  let guessedOrders = 0;
  const photos = orders.reduce((a, o) => {
    if (!o.photoCount) return a;
    if (o.photoBytes) return a + o.photoBytes + o.photoCount * 1600;
    guessedOrders++;
    return a + o.photoCount * (perPhoto + 1600);
  }, 0);
  const docs = [...collections, orders].reduce((a, list) => a + list.reduce((b: number, d) => b + docBytes(d) * INDEX_FACTOR, 0), 0);
  const total = photos + docs;
  return { total, photos, docs, pct: total / STORAGE_LIMIT, guessedOrders };
}

export const fmtBytes = (n: number) =>
  n >= 1024 ** 3
    ? `${(n / 1024 ** 3).toLocaleString('es-CO', { maximumFractionDigits: 2 })} GB`
    : n >= 1024 ** 2
      ? `${(n / 1024 ** 2).toLocaleString('es-CO', { maximumFractionDigits: 1 })} MB`
      : `${Math.max(1, Math.round(n / 1024))} KB`;
