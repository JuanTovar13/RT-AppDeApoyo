import { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store';

/** Ruta puente /informes/:id/cotizar → crea la cotización (una sola vez) y abre el editor. */
export function CreateQuote() {
  const { id = '' } = useParams();
  const { quotes, reports, createQuoteFromReport } = useStore();
  const navigate = useNavigate();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (!reports.some((r) => r.id === id)) {
      navigate('/informes', { replace: true });
      return;
    }
    const existing = quotes.find((q) => q.reportId === id);
    const quoteId = existing ? existing.id : createQuoteFromReport(id);
    navigate(`/cotizaciones/${quoteId}`, { replace: true });
  });

  return <p className="muted">Generando cotización…</p>;
}
