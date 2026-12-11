import { Link } from 'react-router-dom';
import { useStore } from '../store';
import { computeTotals } from '../utils/calc';
import { fmtDate, money } from '../utils/format';
import { StatusBadge } from '../components/StatusBadge';
import { TicketCard } from '../components/TicketCard';
import { byUrgency } from '../utils/tickets';
import { StorageAlert } from '../components/StorageMeter';

export function Dashboard() {
  const { quotes, tickets, orders } = useStore();
  const toQuote = orders.filter((o) => o.status === 'firmada' && o.needsQuote && !o.quoteId);
  const toReview = orders.filter((o) => o.status === 'entregada').sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  const newTickets = tickets.filter((t) => t.status === 'nuevo').sort(byUrgency);
  const approved = quotes.filter((q) => q.status === 'aprobada');
  const approvedValue = approved.reduce((a, q) => a + computeTotals(q).total, 0);

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Panel principal</h1>
          <p className="muted">Solicitudes de servicio, órdenes y cotizaciones.</p>
        </div>
        <Link className="btn primary" to="/tickets/nuevo">
          + Nuevo ticket
        </Link>
      </header>

      <StorageAlert />

      {newTickets.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Solicitudes de servicio por asignar ({newTickets.length})</h2>
            <Link to="/tickets">Ver tickets →</Link>
          </div>
          <div className="ticket-list">
            {newTickets.slice(0, 4).map((t) => (
              <TicketCard key={t.id} t={t} />
            ))}
          </div>
        </section>
      )}

      <section className="stats">
        <div className="stat">
          <span className="stat-value">{newTickets.length}</span>
          <span className="stat-label">Solicitudes por asignar</span>
        </div>
        <div className="stat">
          <span className="stat-value">{toQuote.length}</span>
          <span className="stat-label">Órdenes por cotizar</span>
        </div>
        <div className="stat">
          <span className="stat-value">{quotes.length}</span>
          <span className="stat-label">Cotizaciones</span>
        </div>
        <div className="stat">
          <span className="stat-value">{money(approvedValue)}</span>
          <span className="stat-label">Valor aprobado</span>
        </div>
      </section>

      {toReview.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Órdenes de servicio por revisar y enviar ({toReview.length})</h2>
            <Link to="/ordenes">Ver órdenes →</Link>
          </div>
          <table className="table">
            <tbody>
              {toReview.slice(0, 5).map((o) => (
                <tr key={o.id}>
                  <td className="c-title">
                    <Link to={`/ordenes/${o.id}`}>{o.number || 'Sin número'}</Link>
                  </td>
                  <td className="c-end" data-label="Fecha">{fmtDate(o.date)}</td>
                  <td className="c-full" data-label="Cliente">{o.client}</td>
                  <td data-label="Técnico(s)">{o.technicians}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Órdenes de servicio que piden cotización ({toQuote.length})</h2>
          <Link to="/ordenes">Ver órdenes →</Link>
        </div>
        {toQuote.length === 0 ? (
          <p className="muted">No hay órdenes pendientes de cotizar. Cuando se cierre una orden que pida cotización aparecerá aquí.</p>
        ) : (
          <table className="table">
            <tbody>
              {toQuote.slice(0, 5).map((o) => (
                <tr key={o.id}>
                  <td className="c-title">
                    <Link to={`/ordenes/${o.id}`}>{o.number || 'Sin número'}</Link>
                  </td>
                  <td className="c-end" data-label="Fecha">{fmtDate(o.date)}</td>
                  <td className="c-full" data-label="Cliente">{o.client}</td>
                  <td className="c-full" data-label="Cotizar">{o.quoteNotes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <h2>Cotizaciones recientes</h2>
        {quotes.length === 0 ? (
          <p className="muted">Aún no hay cotizaciones.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>N.º</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Estado</th>
                <th className="right">Total</th>
              </tr>
            </thead>
            <tbody>
              {quotes.slice(0, 6).map((q) => (
                <tr key={q.id}>
                  <td className="c-title">
                    <Link to={`/cotizaciones/${q.id}`}>{q.number}</Link>
                  </td>
                  <td className="c-end" data-label="Fecha">{fmtDate(q.date)}</td>
                  <td className="c-full" data-label="Cliente">{q.client}</td>
                  <td>
                    <StatusBadge status={q.status} />
                  </td>
                  <td className="right c-total">{money(computeTotals(q).total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
