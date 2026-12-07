import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import logo from '../assets/logo.png';
import type { PublicInfo, Survey } from '../types';
import { fmtDate } from '../utils/format';

/**
 * Encuesta de satisfacción (#/encuesta/<id>?r=4). La abre el cliente desde el correo de la orden de servicio,
 * sin cuenta: el id aleatorio del enlace es la llave, y las reglas solo dejan responder una vez.
 * ?r= viene de la estrella en la que hizo clic en el correo.
 */
function parseHash() {
  const [path, query = ''] = location.hash.replace(/^#\/encuesta\/?/, '').split('?');
  const r = Number(new URLSearchParams(query).get('r'));
  return { id: path.replace(/\/$/, ''), preset: r >= 1 && r <= 5 ? Math.round(r) : 0 };
}

const LABELS = ['', 'Malo', 'Regular', 'Bueno', 'Muy bueno', 'Excelente'];

export function SurveyPage() {
  const [{ id, preset }] = useState(parseHash);
  const [sv, setSv] = useState<Survey | null | undefined>(undefined);
  const [company, setCompany] = useState('RT Soluciones de Ingeniería');
  const [rating, setRating] = useState(preset);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Encuesta de satisfacción · RT Soluciones de Ingeniería';
    getDoc(doc(db, 'public', 'main'))
      .then((s) => s.exists() && (s.data() as PublicInfo).companyName && setCompany((s.data() as PublicInfo).companyName))
      .catch(() => {});
    if (!/^[A-Za-z0-9]{15,40}$/.test(id)) setSv(null);
    else
      getDoc(doc(db, 'surveys', id))
        .then((s) => setSv(s.exists() ? { ...(s.data() as Survey), id: s.id } : null))
        .catch(() => setSv(null));
    return () => {
      document.title = prevTitle;
    };
  }, [id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) return setError('Elija de 1 a 5 estrellas.');
    setBusy(true);
    setError('');
    try {
      await updateDoc(doc(db, 'surveys', id), { rating, comment: comment.trim().slice(0, 1000), answeredAt: new Date().toISOString() });
      setDone(true);
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar su respuesta. Revise la conexión e intente de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  const page = (children: ReactNode) => (
    <div className="auth-page">
      <div className="card auth-card public-card survey-card">
        <img src={logo} alt={company} className="auth-logo" />
        {children}
      </div>
    </div>
  );

  if (sv === undefined) return page(<p>Cargando…</p>);
  if (sv === null)
    return page(
      <>
        <h1>Encuesta no encontrada</h1>
        <p>El enlace no es válido o la encuesta fue retirada. Si quiere contarnos cómo le fue, escríbanos o llámenos.</p>
      </>,
    );
  if (done || sv.answeredAt)
    return page(
      <>
        <h1>¡Gracias!</h1>
        <p>{done ? 'Recibimos su opinión. Nos ayuda a mejorar el servicio.' : 'Esta encuesta ya fue respondida. Gracias por su opinión.'}</p>
      </>,
    );

  return page(
    <form onSubmit={submit} className="survey-form">
      <h1>¿Cómo le pareció el servicio?</h1>
      <p className="muted">
        {sv.serviceType || 'Visita técnica'} del {fmtDate(sv.date)}
        {sv.orderNumber && ` · Orden ${sv.orderNumber}`}
        <br />
        {sv.client}
        {sv.technicians && ` · Atendido por ${sv.technicians}`}
      </p>
      <div className="rating survey-rating" role="radiogroup" aria-label="Calificación">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            type="button"
            key={n}
            role="radio"
            aria-checked={n === rating}
            className={n <= rating ? 'star on' : 'star'}
            aria-label={`${n} estrella${n > 1 ? 's' : ''}: ${LABELS[n]}`}
            onClick={() => setRating(n)}
          >
            ★
          </button>
        ))}
      </div>
      <p className="survey-label">{rating ? LABELS[rating] : 'Toque las estrellas para calificar'}</p>
      <label>
        Comentarios (opcional)
        <textarea
          rows={4}
          maxLength={1000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="¿Qué le gustó? ¿Qué podemos mejorar?"
        />
      </label>
      {error && <p className="alert">{error}</p>}
      <button className="btn primary" disabled={busy}>
        {busy ? 'Enviando…' : 'Enviar calificación'}
      </button>
    </form>,
  );
}
