import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { computeTotals } from '../utils/calc';
import { fmtDate, money } from '../utils/format';
import { StatusBadge } from '../components/StatusBadge';

export function Dashboard() {
  const { reports, quotes } = useStore();
  const navigate = useNavigate();
  const pending = reports.filter((r) => r.status === 'enviado');
  const approved = quotes.filter((q) => q.status === 'aprobada');
  const approvedValue = approved.reduce((a, q) => a + computeTotals(q).total, 0);

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Panel principal</h1>
          <p className="muted">Del informe de campo a la cotización en PDF, en un solo paso.</p>
        </div>
        <Link className="btn primary" to="/informes/nuevo">
          + Nuevo informe de campo
        </Link>
      </header>

      <section className="stats">
        <div className="stat">
          <span className="stat-value">{pending.length}</span>
          <span className="stat-label">Informes por cotizar</span>
        </div>
        <div className="stat">
          <span className="stat-value">{reports.length}</span>
          <span className="stat-label">Informes totales</span>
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

      <section className="card">
        <h2>Informes listos para cotizar</h2>
        {pending.length === 0 ? (
          <p className="muted">No hay informes pendientes. Cuando un técnico envíe un informe a oficina aparecerá aquí.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>N.º</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Servicio</th>
                <th>Técnico</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pending.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link to={`/informes/${r.id}`}>{r.number}</Link>
                  </td>
                  <td>{fmtDate(r.date)}</td>
                  <td>{r.client}</td>
                  <td>{r.serviceType}</td>
                  <td>{r.technician}</td>
                  <td className="right">
                    <button className="btn primary sm" onClick={() => navigate(`/informes/${r.id}/cotizar`)}>
                      Generar cotización →
                    </button>
                  </td>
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
                  <td>
                    <Link to={`/cotizaciones/${q.id}`}>{q.number}</Link>
                  </td>
                  <td>{fmtDate(q.date)}</td>
                  <td>{q.client}</td>
                  <td>
                    <StatusBadge status={q.status} />
                  </td>
                  <td className="right">{money(computeTotals(q).total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
