import { useEffect, useState, type FormEvent } from 'react';
import { collection, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import logo from '../assets/logo.png';
import type { PublicInfo, TicketUrgency } from '../types';
import { SERVICE_TYPES, URGENCY, telUrl, whatsappUrl } from '../utils/tickets';
import { notifyNewTicket } from '../utils/mail';

/**
 * Formulario público para que los clientes pidan un servicio (#/solicitud). No requiere cuenta:
 * la regla de Firestore solo le deja crear tickets nuevos con los campos de este formulario.
 */

const LAST_KEY = 'rt-link:ultima-solicitud';

const blank = {
  client: '',
  clientNit: '',
  contact: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  serviceType: '',
  problem: '',
  urgency: 'pronto' as TicketUrgency,
};

export function PublicRequest() {
  const [info, setInfo] = useState<Partial<PublicInfo>>({});
  const [f, setF] = useState(blank);
  const [consent, setConsent] = useState(false);
  const [trap, setTrap] = useState(''); // campo oculto: solo lo llenan los robots
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<'ok' | 'queued' | null>(null);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Solicitar servicio · RT Soluciones de Ingeniería';
    getDoc(doc(db, 'public', 'main'))
      .then((s) => s.exists() && setInfo(s.data() as PublicInfo))
      .catch(() => {});
    // quien ya pidió un servicio en este equipo no tiene que volver a escribir sus datos
    try {
      const last = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null');
      if (last) setF((p) => ({ ...p, ...last }));
    } catch {
      // nada guardado
    }
    return () => {
      document.title = prevTitle;
    };
  }, []);

  const set = (k: keyof typeof blank, v: string) => setF((p) => ({ ...p, [k]: v }));
  const company = info.companyName || 'RT Soluciones de Ingeniería';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (f.clientNit.replace(/\D/g, '').length < 5) return setError('Escriba el NIT o la cédula: lo necesitamos para la cotización.');
    if (f.phone.replace(/\D/g, '').length < 7) return setError('Escriba un teléfono válido para poder contactarlo.');
    if (!consent) return setError('Debe autorizar el tratamiento de sus datos para que podamos atender la solicitud.');
    if (trap) return setSent('ok');
    setBusy(true);
    const now = new Date().toISOString();
    const clean = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])) as typeof blank;
    const ticketRef = doc(collection(db, 'tickets'));
    const write = setDoc(ticketRef, {
      ...clean,
      number: '',
      source: 'web',
      status: 'nuevo',
      assignedTo: [],
      consent: true,
      createdAt: now,
      updatedAt: now,
    });
    // sin señal la solicitud queda guardada en el navegador y se envía sola al volver la conexión
    const result = await Promise.race([
      write.then(
        // aviso por correo a ingeniería (si llega tarde porque no había señal, igual sale)
        () => (notifyNewTicket(ticketRef.id), 'ok' as const),
        (err) => err as Error,
      ),
      new Promise<'queued'>((r) => setTimeout(() => r('queued'), 10000)),
    ]);
    setBusy(false);
    if (result instanceof Error) {
      console.error(result);
      return setError('No se pudo enviar la solicitud. Revise los datos o comuníquese por teléfono.');
    }
    const { client, clientNit, contact, phone, email, address, city } = clean;
    localStorage.setItem(LAST_KEY, JSON.stringify({ client, clientNit, contact, phone, email, address, city }));
    setSent(result);
  };

  const contactLine = (
    <p className="muted">
      {info.phone && (
        <>
          Teléfono: <a href={telUrl(info.phone)}>{info.phone}</a> ·{' '}
          <a href={whatsappUrl(info.phone)} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </>
      )}
      {info.phone && info.email && ' · '}
      {info.email && <a href={`mailto:${info.email}`}>{info.email}</a>}
    </p>
  );

  if (sent)
    return (
      <div className="auth-page">
        <div className="card auth-card public-card">
          <img src={logo} alt={company} className="auth-logo" />
          <h1>¡Solicitud recibida!</h1>
          <p>
            {sent === 'ok'
              ? 'Ya la tiene nuestro equipo. Lo contactaremos para confirmar la visita.'
              : 'Parece que no hay conexión: la solicitud quedó guardada en este equipo y se enviará sola apenas vuelva la señal. Si es urgente, llámenos.'}
          </p>
          {f.urgency === 'urgente' && <p className="alert">Marcó la solicitud como urgente. Si no lo hemos llamado pronto, comuníquese con nosotros.</p>}
          {contactLine}
          <button
            className="btn"
            onClick={() => {
              setSent(null);
              setF((p) => ({ ...p, serviceType: '', problem: '', urgency: 'pronto' }));
              setConsent(false);
            }}
          >
            Enviar otra solicitud
          </button>
        </div>
      </div>
    );

  return (
    <div className="auth-page">
      <form className="card auth-card public-card" onSubmit={submit}>
        <img src={logo} alt={company} className="auth-logo" />
        <h1>Solicitar servicio</h1>
        <p className="muted">Cuéntenos qué necesita y dónde. Nuestro equipo programará la visita y lo contactará.</p>

        <div className="grid">
          <label className="span4">
            Nombre o empresa / conjunto *
            <input required minLength={2} maxLength={120} value={f.client} onChange={(e) => set('client', e.target.value)} autoComplete="organization" />
          </label>
          <label className="span2">
            NIT o cédula *
            <input
              required
              maxLength={30}
              value={f.clientNit}
              onChange={(e) => set('clientNit', e.target.value)}
              placeholder="Ej.: 900123456-7"
              title="NIT de la empresa o conjunto, o cédula si es persona natural. Lo necesitamos para la cotización."
            />
          </label>
          <label className="span2">
            Persona de contacto
            <input maxLength={120} value={f.contact} onChange={(e) => set('contact', e.target.value)} autoComplete="name" />
          </label>
          <label className="span2">
            Teléfono / WhatsApp *
            <input required type="tel" maxLength={30} value={f.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" />
          </label>
          <label className="span2">
            Correo
            <input type="email" maxLength={120} value={f.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />
          </label>
          <label className="span4">
            Dirección del servicio *
            <input
              required
              minLength={3}
              maxLength={200}
              placeholder="Calle, número, torre / apto, barrio"
              value={f.address}
              onChange={(e) => set('address', e.target.value)}
              autoComplete="street-address"
            />
          </label>
          <label className="span2">
            Ciudad
            <input maxLength={80} value={f.city} onChange={(e) => set('city', e.target.value)} autoComplete="address-level2" />
          </label>
          <label className="span2">
            Tipo de servicio
            <select value={f.serviceType} onChange={(e) => set('serviceType', e.target.value)}>
              <option value="">Seleccione…</option>
              {SERVICE_TYPES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="span4">
            ¿Qué pasa o qué necesita? *
            <textarea
              required
              minLength={5}
              maxLength={2000}
              rows={4}
              placeholder="Ej.: la cámara de la portería no da imagen desde ayer"
              value={f.problem}
              onChange={(e) => set('problem', e.target.value)}
            />
          </label>
        </div>

        <fieldset className="urgency-pick">
          <legend>¿Qué tan urgente es?</legend>
          {(Object.keys(URGENCY) as TicketUrgency[]).map((u) => (
            <label key={u} className={`urgency-option u-${u} ${f.urgency === u ? 'on' : ''}`}>
              <input type="radio" name="urgency" value={u} checked={f.urgency === u} onChange={() => set('urgency', u)} />
              <strong>{URGENCY[u].label}</strong>
              <span>{URGENCY[u].hint}</span>
            </label>
          ))}
        </fieldset>

        <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(e) => setTrap(e.target.value)} name="website" />

        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Autorizo a {company} a usar estos datos para atender mi solicitud y contactarme (Ley 1581 de 2012).
          </span>
        </label>

        {error && <div className="alert">{error}</div>}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Enviando…' : 'Enviar solicitud'}
        </button>
        {contactLine}
      </form>
    </div>
  );
}
