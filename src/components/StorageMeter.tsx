import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store';
import { DANGER_AT, STORAGE_LIMIT, WARN_AT, estimateStorage, fmtBytes } from '../utils/storage';

export function useStorageEstimate() {
  const { tickets, orders, quotes, catalog, surveys, users } = useStore();
  return useMemo(() => estimateStorage([tickets, quotes, catalog, surveys, users], orders), [tickets, orders, quotes, catalog, surveys, users]);
}

const pctText = (p: number) =>
  p > 0 && p < 0.001 ? 'menos de 0,1 %' : `${(p * 100).toLocaleString('es-CO', { maximumFractionDigits: p < 0.1 ? 1 : 0 })} %`;
const level = (p: number) => (p >= DANGER_AT ? 'danger' : p >= WARN_AT ? 'warn' : 'ok');

/** Barra de espacio usado en la nube, para Ajustes. */
export function StorageMeter() {
  const e = useStorageEstimate();
  return (
    <section className="card">
      <h2>Espacio en la nube</h2>
      <p className="muted">
        La base de datos gratuita tiene {fmtBytes(STORAGE_LIMIT)}. Si se llena, la aplicación deja de guardar cambios. Cuando pase del{' '}
        {pctText(WARN_AT)} aparece un aviso en el panel principal; para liberar espacio use la depuración de abajo.
      </p>
      <div className={`meter meter-${level(e.pct)}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(e.pct * 100)}>
        <div style={{ width: `${Math.min(100, Math.max(e.pct * 100, 0.5))}%` }} />
      </div>
      <div className="meter-legend">
        <strong>
          ≈ {fmtBytes(e.total)} de {fmtBytes(STORAGE_LIMIT)} ({pctText(e.pct)})
        </strong>
        <span className="muted">
          Fotos de órdenes {fmtBytes(e.photos)} · Tickets, órdenes, cotizaciones y demás {fmtBytes(e.docs)}
        </span>
      </div>
      <p className="muted small">
        Es un cálculo aproximado hecho con los datos que la aplicación ya tiene; el dato exacto está en la consola de Firebase (Firestore →
        Uso).
        {e.guessedOrders > 0 &&
          ` Las fotos de ${e.guessedOrders} ${e.guessedOrders === 1 ? 'orden guardada' : 'órdenes guardadas'} antes de esta medición se calculan con un peso promedio; se miden al volver a guardarlas.`}
      </p>
    </section>
  );
}

/** Aviso en el panel principal cuando el espacio se está llenando. */
export function StorageAlert() {
  const e = useStorageEstimate();
  if (e.pct < WARN_AT) return null;
  const danger = e.pct >= DANGER_AT;
  return (
    <div className={`alert${danger ? ' danger' : ''}`}>
      <p>
        <strong>
          {danger ? 'La nube está casi llena' : 'La nube se está llenando'}: ≈ {pctText(e.pct)} usado ({fmtBytes(e.total)} de {fmtBytes(STORAGE_LIMIT)}).
        </strong>{' '}
        {danger ? 'Si se llena, la aplicación dejará de guardar cambios. ' : ''}
        Descargue el respaldo de los documentos antiguos y bórrelos de la nube en <Link to="/configuracion">Ajustes → Depurar documentos</Link>.
      </p>
      <div className={`meter meter-${level(e.pct)}`}>
        <div style={{ width: `${Math.min(100, e.pct * 100)}%` }} />
      </div>
    </div>
  );
}
