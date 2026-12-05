import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { fmtDate } from '../utils/format';
import { StatusBadge } from '../components/StatusBadge';

export function Reports() {
  const { reports, quotes, deleteReport, isOffice, profile } = useStore();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('todos');
  const [q, setQ] = useState('');

  // el técnico ve sus propios informes
  const list = reports.filter(
    (r) =>
      (isOffice || r.createdBy === profile.uid) &&
      (filter === 'todos' || r.status === filter) &&
      `${r.number} ${r.client} ${r.technician} ${r.serviceType}`.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>{isOffice ? 'Informes de campo' : 'Mis informes'}</h1>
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
                const quote = quotes.find((x) => x.id === r.quoteId) ?? quotes.find((x) => x.reportId === r.id);
                const canDelete = isOffice || (r.createdBy === profile.uid && r.status === 'borrador');
                return (
                  <tr key={r.id}>
                    <td className="c-title">
                      <Link to={`/informes/${r.id}`}>{r.number || 'Sin número'}</Link>
                    </td>
                    <td className="c-end" data-label="Fecha">{fmtDate(r.date)}</td>
                    <td className="c-full" data-label="Cliente">{r.client}</td>
                    <td className="c-full" data-label="Servicio">{r.serviceType}</td>
                    <td data-label="Técnico">{r.technician}</td>
                    <td className="c-end">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="right nowrap c-actions">
                      {!isOffice ? (
                        <Link className="btn sm" to={`/informes/${r.id}`}>
                          Abrir
                        </Link>
                      ) : quote ? (
                        <Link className="btn sm" to={`/cotizaciones/${quote.id}`}>
                          Ver {quote.number}
                        </Link>
                      ) : (
                        <button className="btn primary sm" onClick={() => navigate(`/informes/${r.id}/cotizar`)}>
                          Cotizar →
                        </button>
                      )}{' '}
                      {canDelete && (
                      <button
                        className="btn ghost sm"
                        title="Eliminar"
                        onClick={() => confirm(`¿Eliminar el informe ${r.number}?`) && deleteReport(r.id)}
                      >
                        🗑
                      </button>
                      )}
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
