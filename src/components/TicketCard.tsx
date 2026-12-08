import { Link } from 'react-router-dom';
import type { Ticket, TicketStatus, TicketUrgency } from '../types';
import { fmtDate } from '../utils/format';
import { STATUS, URGENCY, ago } from '../utils/tickets';
import { CalendarDays, Globe, HardHat, MapPin, Phone } from 'lucide-react';

export const UrgencyBadge = ({ urgency }: { urgency: TicketUrgency }) => (
  <span className={`badge urg-${urgency}`}>{URGENCY[urgency].label}</span>
);

export const TicketStatusBadge = ({ status }: { status: TicketStatus }) => <span className={`badge tk-${status}`}>{STATUS[status]}</span>;

/** Fecha corta para la agenda: «hoy 09:00», «vie 12/12 14:30». */
export function when(t: Pick<Ticket, 'scheduledDate' | 'scheduledTime'>) {
  if (!t.scheduledDate) return 'Sin fecha';
  const d = new Date(t.scheduledDate + 'T00:00:00');
  const day = d.toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', '');
  return `${day} ${fmtDate(t.scheduledDate).slice(0, 5)}${t.scheduledTime ? ' ' + t.scheduledTime : ''}`;
}

/** Tarjeta de la bandeja de la oficina. */
export function TicketCard({ t }: { t: Ticket }) {
  return (
    <Link to={`/tickets/${t.id}`} className={`ticket-card u-${t.urgency}`}>
      <div className="ticket-top">
        <UrgencyBadge urgency={t.urgency} />
        <TicketStatusBadge status={t.status} />
        <span className="muted ticket-no">{t.number || 'Sin número'}</span>
        <span className="muted ticket-ago" title={t.createdAt}>
          {t.source === 'web' ? <Globe aria-label="Formulario web" /> : <Phone aria-label="Registrada por la oficina" />}{' '}
          {ago(t.createdAt)}
        </span>
      </div>
      <strong className="ticket-client">{t.client || 'Sin nombre'}</strong>
      <span className="ticket-where">
        <MapPin aria-hidden /> {t.address}
        {t.city && `, ${t.city}`}
      </span>
      <p className="ticket-problem">
        {t.serviceType && <b>{t.serviceType}: </b>}
        {t.problem}
      </p>
      {t.assignedTo.length > 0 && (
        <span className="ticket-assign">
          <CalendarDays aria-hidden /> {when(t)} · <HardHat aria-hidden /> {t.assignedNames.join(', ')}
        </span>
      )}
    </Link>
  );
}
