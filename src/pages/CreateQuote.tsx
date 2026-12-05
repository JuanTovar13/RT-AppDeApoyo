import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store';

/** Ruta puente /informes/:id/cotizar → crea la cotización (una sola vez) y abre el editor. */
export function CreateQuote() {
  const { id = '' } = useParams();
  const { quotes, createQuoteFromReport } = useStore();
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const existing = quotes.find((q) => q.reportId === id);
    if (existing) {
      navigate(`/cotizaciones/${existing.id}`, { replace: true });
      return;
    }
    createQuoteFromReport(id)
      .then((quoteId) => navigate(`/cotizaciones/${quoteId}`, { replace: true }))
      .catch((e) => {
        console.error(e);
        setError(
          (e as { code?: string }).code === 'unavailable'
            ? 'Se necesita conexión a internet para numerar la cotización.'
            : (e as Error).message || 'No se pudo generar la cotización.',
        );
      });
  });

  if (error)
    return (
      <div className="card">
        <div className="alert">{error}</div>
        <Link className="btn" to={`/informes/${id}`}>
          ← Volver al informe
        </Link>
      </div>
    );
  return <p className="muted">Generando cotización…</p>;
}
