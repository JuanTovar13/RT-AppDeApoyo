import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store';
import type { ServiceOrder } from '../types';
import { fmtDate } from '../utils/format';
import { RESULT } from '../utils/orders';

type Tab = 'todas' | 'cotizar' | 'sinEnviar' | 'borradores';

const TABS: { key: Tab; label: string; test: (o: ServiceOrder) => boolean; office?: boolean }[] = [
  { key: 'todas', label: 'Todas', test: () => true },
  { key: 'cotizar', label: 'Por cotizar', test: (o) => o.status === 'firmada' && o.needsQuote && !o.quoteId, office: true },
  { key: 'sinEnviar', label: 'Sin enviar', test: (o) => o.status === 'firmada' && !o.mailedAt },
  { key: 'borradores', label: 'Borradores', test: (o) => o.status === 'borrador' },
];

export function Orders() {
  const { orders, quotes, isOffice } = useStore();
  const tabs = TABS.filter((t) => isOffice || !t.office);
  const [tab, setTab] = useState<Tab>(isOffice && orders.some(TABS[1].test) ? 'cotizar' : 'todas');
  const [q, setQ] = useState('');
  const current = tabs.find((t) => t.key === tab) ?? tabs[0];
  const needle = q.trim().toLowerCase();
  const list = orders
    .filter(current.test)
    .filter((o) => !needle || [o.number, o.client, o.address, o.technicians, o.ticketNumber, o.work].join(' ').toLowerCase().includes(needle))
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>{isOffice ? 'Órdenes de servicio' : 'Mis órdenes de servicio'}</h1>
          <p className="muted">Lo que se hizo en cada visita, con fotos y la firma del cliente. Al cerrarlas llegan a soporte por correo.</p>
        </div>
        <Link className="btn primary" to="/ordenes/nueva">
          + Nueva orden
        </Link>
      </header>

      <div className="tabs">
        {tabs.map((t) => (
          <button key={t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
            {t.label}
            <span className="count">{orders.filter(t.test).length}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <input placeholder="Buscar por cliente, número, técnico…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="card">
        {list.length === 0 ? (
          <p className="muted">
            {needle
              ? 'Ninguna orden coincide con la búsqueda.'
              : tab === 'cotizar'
                ? 'No hay órdenes pendientes de cotizar.'
                : 'No hay órdenes. Se crean al terminar una visita desde la agenda, o con «+ Nueva orden».'}
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>N.º</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Estado final</th>
                <th>Técnico(s)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((o) => {
                const quote = o.quoteId && quotes.find((x) => x.id === o.quoteId);
                return (
                  <tr key={o.id}>
                    <td className="c-title">
                      <Link to={`/ordenes/${o.id}`}>{o.number || 'Sin número'}</Link>
                    </td>
                    <td className="c-end" data-label="Fecha">
                      {fmtDate(o.date)}
                    </td>
                    <td className="c-full" data-label="Cliente">
                      {o.client}
                      {o.ticketNumber && <span className="muted"> · {o.ticketNumber}</span>}
                    </td>
                    <td data-label="Estado final">{o.status === 'borrador' ? <span className="badge b-draft">Borrador</span> : RESULT[o.result]}</td>
                    <td data-label="Técnico(s)">{o.technicians}</td>
                    <td className="right nowrap c-actions">
                      {o.status === 'firmada' && !o.mailedAt && <span className="badge b-warn" title="No se ha enviado por correo">✉ Sin enviar</span>}{' '}
                      {o.needsQuote &&
                        (quote ? (
                          <Link className="btn sm" to={`/cotizaciones/${quote.id}`}>
                            Ver {quote.number}
                          </Link>
                        ) : (
                          <span className="badge b-quote">Requiere cotización</span>
                        ))}{' '}
                      <Link className="btn sm" to={`/ordenes/${o.id}`}>
                        Abrir
                      </Link>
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
