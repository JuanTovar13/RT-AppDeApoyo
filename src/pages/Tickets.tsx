import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store';
import type { Ticket } from '../types';
import { TicketCard } from '../components/TicketCard';
import { NotifyButton, ShareFormLink } from '../components/TicketTools';
import { byAgenda, byUrgency } from '../utils/tickets';

type Tab = 'nuevos' | 'programados' | 'curso' | 'cerrados';

const TABS: { key: Tab; label: string; test: (t: Ticket) => boolean; sort: (a: Ticket, b: Ticket) => number; empty: string }[] = [
  {
    key: 'nuevos',
    label: 'Por asignar',
    test: (t) => t.status === 'nuevo',
    sort: byUrgency,
    empty: 'No hay solicitudes por asignar. Las que envíen los clientes desde el formulario aparecerán aquí.',
  },
  { key: 'programados', label: 'Programados', test: (t) => t.status === 'asignado', sort: byAgenda, empty: 'No hay visitas programadas.' },
  {
    key: 'curso',
    label: 'En curso',
    test: (t) => t.status === 'en_camino' || t.status === 'en_sitio',
    sort: byAgenda,
    empty: 'Ningún técnico está en camino o en sitio en este momento.',
  },
  {
    key: 'cerrados',
    label: 'Cerrados',
    test: (t) => t.status === 'terminado' || t.status === 'cancelado',
    sort: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    empty: 'Aún no hay tickets cerrados.',
  },
];

export function Tickets() {
  const { tickets } = useStore();
  const [tab, setTab] = useState<Tab>(tickets.some((t) => t.status === 'nuevo') ? 'nuevos' : 'programados');
  const [q, setQ] = useState('');
  const current = TABS.find((t) => t.key === tab)!;
  const needle = q.trim().toLowerCase();
  const list = tickets
    .filter(current.test)
    .filter((t) => !needle || [t.number, t.client, t.address, t.city, t.problem, t.phone, ...t.assignedNames].join(' ').toLowerCase().includes(needle))
    .sort(current.sort);
  const shown = tab === 'cerrados' && !needle ? list.slice(0, 60) : list;

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Tickets de servicio</h1>
          <p className="muted">Solicitudes de los clientes: asigne quién va, cuándo, y dé las indicaciones.</p>
        </div>
        <div className="row">
          <NotifyButton />
          <Link className="btn primary" to="/tickets/nuevo">
            + Registrar solicitud
          </Link>
        </div>
      </header>

      <ShareFormLink compact />

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
            {t.label}
            <span className="count">{tickets.filter(t.test).length}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <input placeholder="Buscar por cliente, dirección, número, técnico…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {shown.length === 0 ? (
        <p className="muted card">{needle ? 'Ningún ticket coincide con la búsqueda.' : current.empty}</p>
      ) : (
        <div className="ticket-list">
          {shown.map((t) => (
            <TicketCard key={t.id} t={t} />
          ))}
        </div>
      )}
      {shown.length < list.length && <p className="muted">Se muestran los 60 más recientes. Use la búsqueda para encontrar uno anterior.</p>}
    </div>
  );
}
