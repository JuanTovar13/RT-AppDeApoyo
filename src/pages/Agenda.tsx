import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import type { Ticket, TicketStatus } from '../types';
import { TicketStatusBadge, UrgencyBadge, when } from '../components/TicketCard';
import { NotifyButton } from '../components/TicketTools';
import { addDays, today } from '../utils/format';
import { Car, ClipboardList, MapPin, MessageCircle, Navigation, Phone, type LucideIcon } from 'lucide-react';
import { agendaGroup, byAgenda, isOpen, mapsUrl, telUrl, whatsappUrl, type AgendaGroup } from '../utils/tickets';

const GROUPS: { key: AgendaGroup; label: string }[] = [
  { key: 'atrasados', label: 'Atrasados' },
  { key: 'hoy', label: 'Hoy' },
  { key: 'manana', label: 'Mañana' },
  { key: 'proximos', label: 'Próximos días' },
  { key: 'sinFecha', label: 'Sin fecha' },
];

/** Agenda de visitas de quien entró: técnicos y también el gerente cuando se asigna a sí mismo. */
export function Agenda() {
  const { tickets, profile } = useStore();
  const mine = tickets.filter((t) => t.assignedTo.includes(profile.uid));
  const open = mine.filter(isOpen).sort(byAgenda);
  const weekAgo = addDays(today(), -7);
  const done = mine
    .filter((t) => t.status === 'terminado' && t.updatedAt.slice(0, 10) >= weekAgo)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Mi agenda</h1>
          <p className="muted">
            {open.length === 0
              ? 'No tiene visitas pendientes.'
              : `${open.length} visita${open.length === 1 ? '' : 's'} pendiente${open.length === 1 ? '' : 's'}, en orden.`}
          </p>
        </div>
        <div className="row">
          <NotifyButton />
          <Link className="btn" to="/ordenes/nueva">
            + Orden sin ticket
          </Link>
        </div>
      </header>

      {GROUPS.map((g) => {
        const list = open.filter((t) => agendaGroup(t) === g.key);
        if (!list.length) return null;
        return (
          <section key={g.key} className={`agenda-group g-${g.key}`}>
            <h2>
              {g.label} <span className="count">{list.length}</span>
            </h2>
            {list.map((t) => (
              <VisitCard key={t.id} t={t} />
            ))}
          </section>
        );
      })}

      {open.length === 0 && (
        <div className="card empty-agenda">
          <p>
            Cuando la oficina le asigne una visita aparecerá aquí con la dirección, el contacto y lo que hay que hacer.
          </p>
        </div>
      )}

      {done.length > 0 && (
        <details className="card">
          <summary>
            <b>Terminados esta semana</b> <span className="count">{done.length}</span>
          </summary>
          {done.map((t) => (
            <div key={t.id} className="done-row">
              <span>
                <b>{t.client}</b> · {t.address}
              </span>
              <span className="muted">{t.closingNotes}</span>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

const NEXT: Partial<Record<TicketStatus, { to: TicketStatus; label: string; icon: LucideIcon }>> = {
  asignado: { to: 'en_camino', label: 'Voy en camino', icon: Car },
  en_camino: { to: 'en_sitio', label: 'Llegué al sitio', icon: MapPin },
  en_sitio: { to: 'terminado', label: 'Hacer orden de servicio', icon: ClipboardList },
};

function VisitCard({ t }: { t: Ticket }) {
  const { setTicketStatus, profile, isOffice, orders } = useStore();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const crew = t.assignedNames.filter((_, i) => t.assignedTo[i] !== profile.uid);
  const next = NEXT[t.status];
  // si ya empezó la orden de esta visita, se retoma
  const draft = orders.find((o) => o.ticketId === t.id && o.status !== 'firmada' && o.createdBy === profile.uid);

  const advance = async () => {
    if (!next) return;
    // la visita se termina al entregar la orden de servicio con la firma del cliente
    if (next.to === 'terminado') return navigate(draft ? `/ordenes/${draft.id}` : `/ordenes/nueva?ticket=${t.id}`);
    setBusy(true);
    await setTicketStatus(t.id, next.to);
    setBusy(false);
  };

  return (
    <article className={`visit u-${t.urgency} s-${t.status}`}>
      <div className="visit-head">
        <span className="visit-when">{when(t)}</span>
        <UrgencyBadge urgency={t.urgency} />
        <TicketStatusBadge status={t.status} />
        <span className="muted visit-no">{t.number}</span>
      </div>

      <h3>{t.client}</h3>
      <a className="visit-where" href={mapsUrl(t)} target="_blank" rel="noreferrer">
        <MapPin aria-hidden /> {t.address}
        {t.city && `, ${t.city}`}
      </a>

      <p className="visit-problem">
        {t.serviceType && <b>{t.serviceType}: </b>}
        {t.problem}
      </p>
      {t.instructions && (
        <p className="visit-instructions">
          <b>Indicaciones:</b> {t.instructions}
        </p>
      )}
      <p className="muted visit-meta">
        {t.contact && <>Contacto: {t.contact} · </>}
        {crew.length > 0 ? `Va con: ${crew.join(', ')}` : 'Va solo'}
      </p>

      <div className="visit-actions">
        {t.phone && (
          <>
            <a className="btn" href={telUrl(t.phone)}>
              <Phone aria-hidden /> Llamar
            </a>
            <a className="btn" href={whatsappUrl(t.phone)} target="_blank" rel="noreferrer">
              <MessageCircle aria-hidden /> WhatsApp
            </a>
          </>
        )}
        <a className="btn" href={mapsUrl(t)} target="_blank" rel="noreferrer">
          <Navigation aria-hidden /> Cómo llegar
        </a>
        {isOffice && (
          <Link className="btn ghost" to={`/tickets/${t.id}`}>
            Editar
          </Link>
        )}
      </div>

      {next && (
        <div className="visit-next">
          <button className="btn primary" disabled={busy} onClick={advance}>
            {busy ? 'Guardando…' : (<><next.icon aria-hidden /> {next.to === 'terminado' && draft ? 'Seguir con la orden' : next.label}</>)}
          </button>
        </div>
      )}
    </article>
  );
}
