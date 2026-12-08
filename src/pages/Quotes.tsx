import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { computeTotals } from '../utils/calc';
import { fmtDate, money } from '../utils/format';
import type { Quote, Settings } from '../types';
const downloadQuotePdf = async (q: Quote, s: Settings) => (await import('../utils/pdf')).downloadQuotePdf(q, s);
import { QuoteStatusSelect } from '../components/StatusBadge';
import { Download } from 'lucide-react';

export function Quotes() {
  const { quotes, settings, createManualQuote, setQuoteStatus } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const list = quotes.filter((x) => `${x.number} ${x.client} ${x.subject} ${x.reportNumber ?? ''}`.toLowerCase().includes(q.toLowerCase()));

  const newManual = async () => {
    setCreating(true);
    try {
      navigate(`/cotizaciones/${await createManualQuote()}`);
    } catch (e) {
      alert('No se pudo crear la cotización. Revise la conexión a internet.\n' + (e as Error).message);
      setCreating(false);
    }
  };

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Cotizaciones</h1>
          <p className="muted">Creadas desde las órdenes de servicio que piden cotización, o manualmente.</p>
        </div>
        <button className="btn" disabled={creating} onClick={newManual}>
          + Cotización manual
        </button>
      </header>

      <div className="toolbar">
        <input placeholder="Buscar por cliente, número u orden…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="card">
        {list.length === 0 ? (
          <p className="muted">
            No hay cotizaciones. Abra una <Link to="/ordenes">orden de servicio</Link> que pida cotización y pulse «Crear cotización».
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>N.º</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Asunto</th>
                <th>Orden</th>
                <th>Estado</th>
                <th className="right">Total</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id}>
                  <td className="c-title">
                    <Link to={`/cotizaciones/${x.id}`}>{x.number}</Link>
                  </td>
                  <td className="c-end" data-label="Fecha">{fmtDate(x.date)}</td>
                  <td className="c-full" data-label="Cliente">{x.client}</td>
                  <td className="c-full" data-label="Asunto">{x.subject}</td>
                  <td data-label="Orden">{x.reportNumber ?? '—'}</td>
                  <td className="c-end">
                    <QuoteStatusSelect status={x.status} onChange={(s) => setQuoteStatus(x.id, s)} />
                  </td>
                  <td className="right c-total">{money(computeTotals(x).total)}</td>
                  <td className="right c-actions">
                    <button
                      className="btn sm"
                      title="Descargar PDF"
                      onClick={async () => {
                        await downloadQuotePdf(x, settings);
                        if (x.status === 'borrador' && confirm(`PDF de ${x.number} descargado. ¿Marcarla como «Enviada al cliente»?`))
                          setQuoteStatus(x.id, 'enviada');
                      }}
                    >
                      <Download aria-hidden /> PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
