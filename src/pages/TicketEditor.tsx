import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import type { Ticket, TicketEvent, TicketUrgency } from '../types';
import { TicketStatusBadge, UrgencyBadge, when } from '../components/TicketCard';
import { Section } from '../components/Section';
import { fmtDate, today } from '../utils/format';
import { SERVICE_TYPES, STATUS, URGENCY, ago, emptyTicket, isOpen, mapsUrl, telUrl, whatsappUrl } from '../utils/tickets';
import { ClipboardList, MapPin, MessageCircle, Phone } from 'lucide-react';

export function TicketEditor({ id }: { id: string }) {
  const { tickets, orders, users, settings, profile, upsertTicket, setTicketStatus, deleteTicket } = useStore();
  const navigate = useNavigate();
  const isNew = id === 'nuevo';
  const live = tickets.find((t) => t.id === id);
  const [t, setT] = useState<Ticket | undefined>(() => (isNew ? emptyTicket() : live && { ...live }));
  const [busy, setBusy] = useState(false);

  if (!t)
    return (
      <div className="card">
        <p>Este ticket no existe o fue eliminado.</p>
        <Link to="/tickets">← Volver a tickets</Link>
      </div>
    );

  const set = <K extends keyof Ticket>(k: K, v: Ticket[K]) => setT((p) => p && { ...p, [k]: v });
  // técnicos activos y, de la oficina, solo quienes también hacen visitas (se marca en Configuración → Usuarios);
  // quien ya estaba asignado se sigue mostrando para poder quitarlo
  const people = users.filter((u) => (u.active && (u.role === 'tecnico' || u.fieldWork)) || t.assignedTo.includes(u.uid));
  const toggle = (uid: string) => {
    const assignedTo = t.assignedTo.includes(uid) ? t.assignedTo.filter((x) => x !== uid) : [...t.assignedTo, uid];
    setT({ ...t, assignedTo, assignedNames: assignedTo.map((u) => users.find((x) => x.uid === u)?.name ?? t.assignedNames[t.assignedTo.indexOf(u)] ?? '?') });
  };

  // lo que el técnico cambió mientras la oficina editaba (estado, notas, historial) no se pisa
  const status = live?.status ?? t.status;
  const closed = !isOpen({ ...t, status });

  // visitas de las mismas personas ese mismo día, para no cruzar horarios
  const sameDay = t.scheduledDate
    ? tickets.filter(
        (o) => o.id !== t.id && isOpen(o) && o.scheduledDate === t.scheduledDate && o.assignedTo.some((u) => t.assignedTo.includes(u)),
      )
    : [];

  const save = async () => {
    if (!t.client.trim() || !t.address.trim() || !t.problem.trim()) return alert('Escriba el cliente, la dirección y qué se necesita.');
    const assigned = t.assignedTo.length > 0;
    if (assigned && !t.scheduledDate && !confirm('No eligió fecha para la visita. ¿Guardar así? El técnico la verá como «sin fecha».')) return;
    const history: TicketEvent[] = [...(live?.history ?? t.history)];
    const ev = (s: Ticket['status'], note: string) => history.push({ at: new Date().toISOString(), by: profile.name, status: s, note });
    let next = status;
    const plan = `${t.assignedNames.join(', ')} · ${t.scheduledDate ? fmtDate(t.scheduledDate) : 'sin fecha'}${t.scheduledTime ? ' ' + t.scheduledTime : ''}`;
    if (isNew) ev('nuevo', t.source === 'oficina' ? 'Registrado por la oficina' : 'Solicitud recibida');
    if (status === 'nuevo' && assigned) {
      next = 'asignado';
      ev('asignado', `Asignado: ${plan}`);
    } else if (status === 'asignado' && !assigned) {
      next = 'nuevo';
      ev('nuevo', 'Sin personas asignadas');
    } else if (
      live &&
      isOpen(live) &&
      status !== 'nuevo' &&
      (live.scheduledDate !== t.scheduledDate || live.scheduledTime !== t.scheduledTime || live.assignedTo.join() !== t.assignedTo.join())
    ) {
      ev(status, `Reprogramado: ${plan}`);
    }
    setBusy(true);
    const ok = await upsertTicket({ ...t, status: next, history, closingNotes: live?.closingNotes ?? t.closingNotes });
    setBusy(false);
    if (ok) navigate('/tickets');
  };

  const changeStatus = async (s: Ticket['status'], ask: string) => {
    const note = prompt(ask);
    if (note === null) return;
    if (await setTicketStatus(t.id, s, note.trim() || undefined)) navigate('/tickets');
  };

  return (
    <div>
      <nav className="back-row">
        <Link className="btn" to="/tickets">
          ← Tickets
        </Link>
      </nav>
      <header className="page-head">
        <div>
          <h1>
            {isNew ? 'Registrar solicitud' : t.number || 'Ticket sin número'}
            {!isNew && <TicketStatusBadge status={status} />}
            <UrgencyBadge urgency={t.urgency} />
          </h1>
          <p className="muted">
            {isNew
              ? 'Para solicitudes que llegan por llamada, WhatsApp o correo.'
              : `${t.source === 'web' ? 'Llegó por el formulario web' : 'Registrado por la oficina'} · ${ago(t.createdAt)}`}
          </p>
        </div>
      </header>

      <div className="two-col">
        <div>
          <Section title="Cliente y lugar" peek={[t.client, t.address].filter(Boolean).join(' · ')} defaultOpen={!closed}>
            <div className="grid">
              <label className="span4">
                Cliente / empresa / conjunto
                <input value={t.client} onChange={(e) => set('client', e.target.value)} />
              </label>
              <label className="span2">
                NIT / CC
                <input value={t.clientNit} onChange={(e) => set('clientNit', e.target.value)} />
              </label>
              <label className="span2">
                Contacto
                <input value={t.contact} onChange={(e) => set('contact', e.target.value)} />
              </label>
              <label className="span2">
                Teléfono
                <input type="tel" value={t.phone} onChange={(e) => set('phone', e.target.value)} />
              </label>
              <label className="span2">
                Dirección
                <input value={t.address} onChange={(e) => set('address', e.target.value)} />
              </label>
              <label>
                Ciudad
                <input value={t.city} onChange={(e) => set('city', e.target.value)} />
              </label>
              <label>
                Correo
                <input type="email" value={t.email} onChange={(e) => set('email', e.target.value)} />
              </label>
            </div>
            {(t.phone || t.address) && (
              <div className="row contact-links">
                {t.phone && (
                  <>
                    <a className="btn sm" href={telUrl(t.phone)}>
                      <Phone aria-hidden /> Llamar
                    </a>
                    <a className="btn sm" href={whatsappUrl(t.phone)} target="_blank" rel="noreferrer">
                      <MessageCircle aria-hidden /> WhatsApp
                    </a>
                  </>
                )}
                {t.address && (
                  <a className="btn sm" href={mapsUrl(t)} target="_blank" rel="noreferrer">
                    <MapPin aria-hidden /> Ver en el mapa
                  </a>
                )}
              </div>
            )}
          </Section>

          <Section title="Qué se necesita" peek={t.serviceType} defaultOpen={!closed}>
            <div className="grid">
              <label className="span2">
                Tipo de servicio
                <select value={t.serviceType} onChange={(e) => set('serviceType', e.target.value)}>
                  <option value="">—</option>
                  {[...new Set([...SERVICE_TYPES, t.serviceType].filter(Boolean))].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="span2">
                Urgencia
                <select value={t.urgency} onChange={(e) => set('urgency', e.target.value as TicketUrgency)}>
                  {(Object.keys(URGENCY) as TicketUrgency[]).map((u) => (
                    <option key={u} value={u}>
                      {URGENCY[u].label} — {URGENCY[u].hint}
                    </option>
                  ))}
                </select>
              </label>
              <label className="span4">
                Descripción del cliente
                <textarea rows={4} value={t.problem} onChange={(e) => set('problem', e.target.value)} />
              </label>
            </div>
          </Section>
        </div>

        <div>
          <Section
            className="assign-box"
            title="Asignación"
            peek={t.assignedNames.length ? `${t.assignedNames.join(', ')} · ${when(t)}` : 'Sin asignar'}
            defaultOpen={!closed}
          >
            <div className="people">
              {people.map((u) => (
                <label key={u.uid} className={t.assignedTo.includes(u.uid) ? 'person on' : 'person'}>
                  <input type="checkbox" checked={t.assignedTo.includes(u.uid)} disabled={closed} onChange={() => toggle(u.uid)} />
                  <span>
                    {u.name}
                    {u.uid === profile.uid && ' (usted)'}
                  </span>
                  <small className="muted">{u.role === 'oficina' ? 'Oficina' : 'Técnico'}</small>
                </label>
              ))}
            </div>
            {t.assignedTo.length > 0 && t.assignedTo.length < settings.minCrew && (
              <p className="alert">
                Va {t.assignedTo.length === 1 ? 'una sola persona' : `${t.assignedTo.length} personas`}. Si hay trabajo en alturas o eléctrico, la
                regla es mínimo {settings.minCrew}.
              </p>
            )}
            <div className="grid">
              <label className="span2">
                Fecha de la visita
                <input type="date" min={isNew ? today() : undefined} value={t.scheduledDate} disabled={closed} onChange={(e) => set('scheduledDate', e.target.value)} />
              </label>
              <label className="span2">
                Hora aprox.
                <input type="time" value={t.scheduledTime} disabled={closed} onChange={(e) => set('scheduledTime', e.target.value)} />
              </label>
              <label className="span4">
                Indicaciones para el técnico
                <textarea
                  rows={3}
                  placeholder="Qué llevar, con quién hablar, acceso, parqueadero…"
                  value={t.instructions}
                  onChange={(e) => set('instructions', e.target.value)}
                />
              </label>
            </div>
            {sameDay.length > 0 && (
              <div className="alert info">
                <p>Ese día ya tienen:</p>
                <ul>
                  {sameDay.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime)).map((o) => (
                    <li key={o.id}>
                      <Link to={`/tickets/${o.id}`}>{when(o)}</Link> · {o.client} ({o.assignedNames.filter((n) => t.assignedNames.includes(n)).join(', ')})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Section>

          {!isNew && (
            <Section title="Historial" peek={`${(live?.history ?? t.history).length} movimientos`} defaultOpen={closed}>
              {t.closingNotes || live?.closingNotes ? (
                <p className="note">
                  <b>Trabajo realizado:</b> {live?.closingNotes || t.closingNotes}
                </p>
              ) : null}
              {live?.orderId && (
                <p>
                  <Link className="btn sm" to={`/ordenes/${live.orderId}`}>
                    <ClipboardList aria-hidden /> Ver orden de servicio {orders.find((o) => o.id === live.orderId)?.number ?? ''}
                  </Link>
                </p>
              )}
              <ol className="history">
                {[...(live?.history ?? t.history)].reverse().map((h, i) => (
                  <li key={i}>
                    <span className="muted">
                      {new Date(h.at).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })} · {h.by}
                    </span>
                    <div>
                      <b>{STATUS[h.status]}</b>
                      {h.note && ` — ${h.note}`}
                    </div>
                  </li>
                ))}
                {t.source === 'web' && (
                  <li>
                    <span className="muted">
                      {new Date(t.createdAt).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })} · {t.contact || t.client}
                    </span>
                    <div>
                      <b>Nuevo</b> — Solicitud enviada desde el formulario web
                    </div>
                  </li>
                )}
              </ol>
            </Section>
          )}
        </div>
      </div>

      <div className="actions sticky">
        {!isNew && (
          <button
            className="btn ghost del"
            onClick={() => confirm('¿Eliminar este ticket? No se puede deshacer. Si el cliente desistió, mejor use «Cancelar».') && (deleteTicket(t.id), navigate('/tickets'))}
          >
            Eliminar
          </button>
        )}
        <span className="spacer" />
        {!isNew && !closed && (
          <button className="btn" onClick={() => changeStatus('cancelado', 'Motivo de la cancelación (opcional):')}>
            Cancelar ticket
          </button>
        )}
        {!isNew && closed && (
          <button className="btn" onClick={() => changeStatus(t.assignedTo.length ? 'asignado' : 'nuevo', 'Motivo para reabrir (opcional):')}>
            Reabrir
          </button>
        )}
        {!isNew && !closed && status !== 'nuevo' && (
          <button className="btn" onClick={() => changeStatus('terminado', 'Qué se hizo (lo verá la oficina en el historial):')}>
            Marcar terminado
          </button>
        )}
        {!closed && !t.assignedTo.includes(profile.uid) && (
          <button className="btn" onClick={() => toggle(profile.uid)}>
            Asignarme a mí
          </button>
        )}
        <button className="btn primary" disabled={busy} onClick={save}>
          {busy ? 'Guardando…' : status === 'nuevo' && t.assignedTo.length ? 'Asignar y programar' : 'Guardar'}
        </button>
      </div>
    </div>
  );
}
