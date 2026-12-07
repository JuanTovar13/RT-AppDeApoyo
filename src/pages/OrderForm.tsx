import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store';
import type { OrderPhoto, OrderResult, ServiceOrder } from '../types';
import { SignaturePad } from '../components/SignaturePad';
import { fmtDate, uid } from '../utils/format';
import { MAX_PHOTOS, ORDER_TYPES, RESULT, emptyOrder, missingForClose, orderFromTicket, shrinkPhoto } from '../utils/orders';
import { SERVICE_TYPES, isOpen } from '../utils/tickets';
import { sendOrderMail } from '../utils/mail';

const hhmm = () => new Date().toTimeString().slice(0, 5);

/** Orden de servicio: la llena el técnico en el sitio y la firma el cliente en el celular. */
export function OrderForm({ id }: { id: string }) {
  const store = useStore();
  const { orders, tickets, profile, isOffice, settings } = store;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isNew = id === 'nueva';
  const existing = orders.find((o) => o.id === id);
  const ticket = tickets.find((t) => t.id === (existing?.ticketId ?? params.get('ticket')));

  const [o, setO] = useState<ServiceOrder | undefined>(() => {
    if (!isNew) return existing && { ...existing };
    return ticket ? orderFromTicket(ticket, profile) : emptyOrder(profile);
  });
  const [photos, setPhotos] = useState<OrderPhoto[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [busy, setBusy] = useState('');
  const [copyToClient, setCopyToClient] = useState(true);
  const [mailMsg, setMailMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /** la orden ya existe en Firestore (las fotos necesitan que exista) */
  const stored = useRef(!isNew);

  useEffect(() => {
    if (!isNew) store.loadOrderPhotos(id).then(setPhotos).catch((e) => console.warn('Fotos', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!o)
    return (
      <div className="card">
        <p>Esta orden no existe o fue eliminada.</p>
        <Link to="/ordenes">← Órdenes de servicio</Link>
      </div>
    );

  const live = existing ?? o;
  const number = live.number || o.number;
  const signed = live.status === 'firmada';
  // el técnico ya no la cambia después de firmada; la oficina sí puede corregir datos
  const locked = signed && !isOffice;
  const set = <K extends keyof ServiceOrder>(k: K, v: ServiceOrder[K]) => setO((p) => p && { ...p, [k]: v });
  const current = (): ServiceOrder => ({ ...o, photoCount: photos.length, number });

  const ensureStored = async () => {
    if (stored.current) return;
    stored.current = true;
    await store.upsertOrder(current());
  };

  const addPhotos = async (files: File[]) => {
    if (!files.length) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return alert(`Máximo ${MAX_PHOTOS} fotos por orden.`);
    setPhotoBusy(true);
    try {
      await ensureStored();
      for (const f of files.slice(0, room)) {
        const p: OrderPhoto = { id: uid(), data: await shrinkPhoto(f), createdAt: new Date().toISOString() };
        store.addOrderPhoto(o.id, p);
        setPhotos((xs) => [...xs, p]);
      }
      if (files.length > room) alert(`Solo se agregaron ${room}: el máximo es ${MAX_PHOTOS} fotos.`);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setPhotoBusy(false);
    }
  };
  const removePhoto = (p: OrderPhoto) => {
    if (!confirm('¿Quitar esta foto?')) return;
    store.deleteOrderPhoto(o.id, p.id);
    setPhotos((xs) => xs.filter((x) => x.id !== p.id));
  };

  const saveDraft = async () => {
    if (!o.client.trim()) return alert('Escriba el cliente.');
    setBusy('save');
    const ok = await store.upsertOrder(current());
    stored.current = true;
    setBusy('');
    if (ok) navigate('/ordenes');
  };

  /** Envía el PDF por correo; antes toma el número de la orden si aún no lo tiene. */
  const mail = async (order: ServiceOrder) => {
    setBusy('mail');
    setMailMsg(null);
    try {
      let n = order.number;
      if (!n && navigator.onLine) n = await store.numberOrder(order.id).catch(() => '');
      const err = await sendOrderMail({ ...order, number: n }, photos, settings, copyToClient && !!order.email.trim());
      setMailMsg(
        err
          ? { ok: false, text: err }
          : { ok: true, text: `Enviada a soporte${copyToClient && order.email.trim() ? ` y a ${order.email.trim()}` : ''}.` },
      );
    } finally {
      setBusy('');
    }
  };

  const close = async () => {
    const missing = missingForClose(o).filter((m) => m !== 'la firma del cliente');
    if (missing.length) return alert(`Falta ${missing.join(', ')}.`);
    if (!o.signature && !confirm('El cliente no ha firmado. ¿Cerrar la orden sin firma?')) return;
    if (!o.rating && !confirm('El cliente no calificó el servicio. ¿Cerrar así?')) return;
    const closed: ServiceOrder = { ...current(), status: 'firmada', time: hhmm(), signerName: o.signerName.trim() || o.attendedBy };
    setBusy('close');
    const ok = await store.upsertOrder(closed);
    stored.current = true;
    // la visita queda terminada en el ticket con lo que dice la orden
    if (ok && ticket && isOpen(ticket) && (isOffice || ticket.assignedTo.includes(profile.uid))) await store.closeTicketWithOrder(ticket.id, closed);
    setO(closed);
    setBusy('');
    if (ok) await mail(closed);
  };

  const download = async () => {
    setBusy('pdf');
    try {
      const { buildOrderPdf, orderFileName } = await import('../utils/orderPdf');
      (await buildOrderPdf(current(), photos, settings)).save(orderFileName(current()));
    } finally {
      setBusy('');
    }
  };

  const quote = async () => {
    setBusy('quote');
    try {
      const qid = await store.createQuoteFromOrder(o.id);
      navigate(`/cotizaciones/${qid}`);
    } catch (e) {
      alert((e as Error).message);
      setBusy('');
    }
  };

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>
            Orden de servicio {number || (isNew ? 'nueva' : '(número pendiente)')}{' '}
            <span className={`badge ${signed ? 'b-ok' : 'b-draft'}`}>{signed ? 'Cerrada' : 'Borrador'}</span>
          </h1>
          <p className="muted">
            {ticket ? (
              <>
                Visita del ticket {isOffice ? <Link to={`/tickets/${ticket.id}`}>{ticket.number || 'sin número'}</Link> : ticket.number}
                {' · '}
              </>
            ) : null}
            {signed ? `Cerrada el ${fmtDate(live.date)} a las ${live.time}` : 'Llénela en el sitio y pídale al cliente que firme al final.'}
          </p>
        </div>
        <Link className="btn ghost" to="/ordenes">
          ← Órdenes
        </Link>
      </header>

      {signed && (
        <div className={live.mailedAt ? 'alert info' : 'alert'}>
          {live.mailedAt
            ? `Enviada por correo el ${new Date(live.mailedAt).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}.`
            : 'Esta orden aún no se ha enviado por correo a soporte.'}
          {mailMsg && <p className={mailMsg.ok ? '' : 'error-text'}>{mailMsg.ok ? '✓ ' : ''}{mailMsg.text}</p>}
        </div>
      )}

      <fieldset className="plain" disabled={locked}>
        <section className="card">
          <h2>Cliente y lugar</h2>
          <div className="grid">
            <label className="span4">
              Cliente *
              <input value={o.client} onChange={(e) => set('client', e.target.value)} />
            </label>
            <label className="span2">
              NIT / CC
              <input value={o.clientNit} onChange={(e) => set('clientNit', e.target.value)} />
            </label>
            <label className="span2">
              Dirección *
              <input value={o.address} onChange={(e) => set('address', e.target.value)} />
            </label>
            <label>
              Ciudad
              <input value={o.city} onChange={(e) => set('city', e.target.value)} />
            </label>
            <label>
              Fecha
              <input type="date" value={o.date} onChange={(e) => set('date', e.target.value)} />
            </label>
            <label className="span2">
              Persona que atendió
              <input value={o.attendedBy} onChange={(e) => set('attendedBy', e.target.value)} />
            </label>
            <label className="span2">
              Teléfono
              <input type="tel" value={o.phone} onChange={(e) => set('phone', e.target.value)} />
            </label>
          </div>
        </section>

        <section className="card">
          <h2>Servicio</h2>
          <div className="grid">
            <label className="span2">
              Tipo de servicio
              <select value={o.serviceType} onChange={(e) => set('serviceType', e.target.value)}>
                {[...new Set([...ORDER_TYPES, o.serviceType])].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="span2">
              Sistema
              <select value={o.system} onChange={(e) => set('system', e.target.value)}>
                <option value="">—</option>
                {[...new Set([...SERVICE_TYPES, o.system].filter(Boolean))].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="span4">
              Motivo del servicio
              <textarea rows={2} value={o.reason} onChange={(e) => set('reason', e.target.value)} />
            </label>
            <label className="span4">
              Diagnóstico
              <textarea rows={2} placeholder="Qué se encontró" value={o.diagnosis} onChange={(e) => set('diagnosis', e.target.value)} />
            </label>
            <label className="span4">
              Trabajo realizado *
              <textarea rows={4} placeholder="Qué se hizo y cómo quedó" value={o.work} onChange={(e) => set('work', e.target.value)} />
            </label>
            <label className="span4">
              Equipos / materiales utilizados
              <textarea rows={2} placeholder="Ej.: 1 control inalámbrico, 10 m de cable UTP (vacío = N/A)" value={o.materials} onChange={(e) => set('materials', e.target.value)} />
            </label>
            <label className="span2">
              Estado final
              <select value={o.result} onChange={(e) => set('result', e.target.value as OrderResult)}>
                {(Object.keys(RESULT) as OrderResult[]).map((r) => (
                  <option key={r} value={r}>
                    {RESULT[r]}
                  </option>
                ))}
              </select>
            </label>
            <label className="check span2 quote-check">
              <input type="checkbox" checked={o.needsQuote} onChange={(e) => set('needsQuote', e.target.checked)} />
              <span>
                <b>Requiere cotización</b> (repuesto, equipo nuevo, ampliación…)
              </span>
            </label>
            {o.needsQuote && (
              <label className="span4">
                ¿Qué hay que cotizar? *
                <textarea
                  rows={3}
                  placeholder="Ej.: cambiar la fuente de 12 V de la cámara 3 y un disco duro de 2 TB para el grabador"
                  value={o.quoteNotes}
                  onChange={(e) => set('quoteNotes', e.target.value)}
                />
              </label>
            )}
            <label className="span4">
              Técnico(s)
              <input value={o.technicians} onChange={(e) => set('technicians', e.target.value)} />
            </label>
          </div>
        </section>

        <section className="card">
          <h2>
            Fotos <span className="count">{photos.length}</span>
          </h2>
          <p className="muted">Equipos, evidencia del trabajo, capturas de pantalla. Máximo {MAX_PHOTOS}.</p>
          <div className="photos">
            {photos.map((p) => (
              <figure key={p.id}>
                <img src={p.data} alt="" />
                {!locked && (
                  <button type="button" className="btn sm photo-del" title="Quitar" onClick={() => removePhoto(p)} disabled={signed}>
                    ✕
                  </button>
                )}
              </figure>
            ))}
            {!signed && photos.length < MAX_PHOTOS && (
              <label className="photo-add">
                <input type="file" accept="image/*" multiple onChange={(e) => (addPhotos([...(e.target.files ?? [])]), (e.target.value = ''))} />
                <span>{photoBusy ? 'Procesando…' : '📷 Agregar fotos'}</span>
              </label>
            )}
          </div>
        </section>

        <section className="card">
          <h2>Cierre con el cliente</h2>
          <p className="muted">Pásele el celular al cliente para que califique y firme.</p>
          <div className="rating" role="radiogroup" aria-label="Valoración del servicio">
            <span>Valoración del servicio:</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                type="button"
                key={n}
                className={n <= o.rating ? 'star on' : 'star'}
                aria-label={`${n} estrella${n > 1 ? 's' : ''}`}
                disabled={signed}
                onClick={() => set('rating', n === o.rating ? 0 : n)}
              >
                ★
              </button>
            ))}
          </div>
          <SignaturePad value={o.signature} onChange={(v) => set('signature', v)} disabled={signed} />
          <div className="grid">
            <label className="span2">
              Nombre de quien firma
              <input value={o.signerName} placeholder={o.attendedBy} disabled={signed} onChange={(e) => set('signerName', e.target.value)} />
            </label>
            <label className="span2">
              Correo del cliente (para enviarle copia)
              <input type="email" value={o.email} onChange={(e) => set('email', e.target.value)} />
            </label>
          </div>
          {o.email.trim() && (
            <label className="check">
              <input type="checkbox" checked={copyToClient} onChange={(e) => setCopyToClient(e.target.checked)} />
              <span>Enviarle copia del PDF al cliente</span>
            </label>
          )}
        </section>
      </fieldset>

      <div className="actions sticky">
        {isOffice && !isNew && (
          <button
            className="btn ghost"
            title="Eliminar"
            onClick={() => confirm('¿Eliminar esta orden y sus fotos? No se puede deshacer.') && (store.deleteOrder(o.id), navigate('/ordenes'))}
          >
            🗑
          </button>
        )}
        {signed && (
          <button className="btn" disabled={!!busy} onClick={download}>
            {busy === 'pdf' ? 'Generando…' : 'Descargar PDF'}
          </button>
        )}
        <span className="spacer" />
        {signed && (
          <button className="btn" disabled={!!busy} onClick={() => mail(current())}>
            {busy === 'mail' ? 'Enviando…' : live.mailedAt ? 'Reenviar por correo' : '✉ Enviar por correo'}
          </button>
        )}
        {signed && isOffice && (live.quoteId ? (
          <Link className="btn primary" to={`/cotizaciones/${live.quoteId}`}>
            Ver cotización
          </Link>
        ) : (
          o.needsQuote && (
            <button className="btn primary" disabled={!!busy} onClick={quote}>
              {busy === 'quote' ? 'Creando…' : 'Crear cotización →'}
            </button>
          )
        ))}
        {signed && isOffice && (
          <button className="btn" disabled={!!busy} onClick={saveDraft}>
            Guardar cambios
          </button>
        )}
        {!signed && (
          <>
            <button className="btn" disabled={!!busy} onClick={saveDraft}>
              {busy === 'save' ? 'Guardando…' : 'Guardar borrador'}
            </button>
            <button className="btn primary" disabled={!!busy} onClick={close}>
              {busy === 'close' || busy === 'mail' ? 'Cerrando…' : '✓ Cerrar y enviar'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
