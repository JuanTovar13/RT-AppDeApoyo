import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { fmtDate } from '../utils/format';
import { StatusBadge } from '../components/StatusBadge';

export function Reports() {
  const { reports, quotes, deleteReport } = useStore();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('todos');
  const [q, setQ] = useState('');

  const list = reports.filter(
    (r) =>
      (filter === 'todos' || r.status === filter) &&
      `${r.number} ${r.client} ${r.technician} ${r.serviceType}`.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Informes de campo</h1>
          <p className="muted">Registro de lo encontrado y requerido en sitio: materiales, equipos y mano de obra.</p>
        </div>
        <Link className="btn primary" to="/informes/nuevo">
          + Nuevo informe
        </Link>
      </header>

      <div className="toolbar">
        <input placeholder="Buscar por cliente, número, técnico…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="todos">Todos los estados</option>
          <option value="borrador">Borrador</option>
          <option value="enviado">Enviado a oficina</option>
          <option value="cotizado">Cotizado</option>
        </select>
      </div>

      <div className="card">
        {list.length === 0 ? (
          <p className="muted">No hay informes.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>N.º</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Servicio</th>
                <th>Técnico</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const quote = quotes.find((x) => x.reportId === r.id);
                return (
                  <tr key={r.id}>
                    <td>
                      <Link to={`/informes/${r.id}`}>{r.number}</Link>
                    </td>
                    <td>{fmtDate(r.date)}</td>
                    <td>{r.client}</td>
                    <td>{r.serviceType}</td>
                    <td>{r.technician}</td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="right nowrap">
                      {quote ? (
                        <Link className="btn sm" to={`/cotizaciones/${quote.id}`}>
                          Ver {quote.number}
                        </Link>
                      ) : (
                        <button className="btn primary sm" onClick={() => navigate(`/informes/${r.id}/cotizar`)}>
                          Cotizar →
                        </button>
                      )}{' '}
                      <button
                        className="btn ghost sm"
                        title="Eliminar"
                        onClick={() => confirm(`¿Eliminar el informe ${r.number}?`) && deleteReport(r.id)}
                      >
                        🗑
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
