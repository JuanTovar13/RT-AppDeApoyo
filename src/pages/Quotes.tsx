import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { computeTotals } from '../utils/calc';
import { fmtDate, money, padNumber, today, uid } from '../utils/format';
import type { Quote, Settings } from '../types';
const downloadQuotePdf = async (q: Quote, s: Settings) => (await import('../utils/pdf')).downloadQuotePdf(q, s);
import { StatusBadge } from '../components/StatusBadge';

export function Quotes() {
  const { quotes, settings, upsertQuote, saveSettings } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const list = quotes.filter((x) => `${x.number} ${x.client} ${x.subject} ${x.reportNumber ?? ''}`.toLowerCase().includes(q.toLowerCase()));

  const newManual = () => {
    const id = uid();
    upsertQuote({
      id,
      number: padNumber('COT', settings.nextQuoteNumber),
      date: today(),
      validityDays: settings.validityDays,
      client: '',
      clientNit: '',
      contact: '',
      phone: '',
      address: '',
      city: '',
      subject: '',
      scope: '',
      materials: [],
      equipment: [],
      labor: [],
      taxMode: settings.taxMode,
      adminPct: settings.adminPct,
      contingencyPct: settings.contingencyPct,
      profitPct: settings.profitPct,
      ivaPct: settings.ivaPct,
      conditions: settings.defaultConditions,
      status: 'borrador',
      preparedBy: '',
      createdAt: new Date().toISOString(),
    });
    saveSettings({ ...settings, nextQuoteNumber: settings.nextQuoteNumber + 1 });
    navigate(`/cotizaciones/${id}`);
  };

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Cotizaciones</h1>
          <p className="muted">Generadas automáticamente desde los informes de campo, o creadas manualmente.</p>
        </div>
        <button className="btn" onClick={newManual}>
          + Cotización manual
        </button>
      </header>

      <div className="toolbar">
        <input placeholder="Buscar por cliente, número o informe…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="card">
        {list.length === 0 ? (
          <p className="muted">
            No hay cotizaciones. Vaya a <Link to="/informes">Informes de campo</Link> y pulse «Cotizar».
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>N.º</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Asunto</th>
                <th>Informe</th>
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
                  <td data-label="Informe">{x.reportNumber ?? '—'}</td>
                  <td className="c-end">
                    <StatusBadge status={x.status} />
                  </td>
                  <td className="right c-total">{money(computeTotals(x).total)}</td>
                  <td className="right c-actions">
                    <button className="btn sm" title="Descargar PDF" onClick={() => downloadQuotePdf(x, settings)}>
                      ⬇ PDF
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
