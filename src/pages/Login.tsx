import { useState, type FormEvent } from 'react';
import logo from '../assets/logo.png';
import { authErrorMessage, useAuth } from '../auth';

type Mode = 'login' | 'signup' | 'reset';

export function Login() {
  const { signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'login') await signIn(email, password);
      else if (mode === 'signup') await signUp(name, email, password);
      else {
        await resetPassword(email);
        setMsg({ ok: true, text: 'Le enviamos un correo con el enlace para crear una nueva contraseña.' });
      }
    } catch (err) {
      setMsg({ ok: false, text: authErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const go = (m: Mode) => {
    setMode(m);
    setMsg(null);
  };

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={submit}>
        <img src={logo} alt="RT Soluciones de Ingeniería" className="auth-logo" />
        <h1>RT Link</h1>
        <p className="muted">
          {mode === 'login' && 'Inicie sesión para continuar.'}
          {mode === 'signup' && 'Cree su cuenta. La oficina debe activarla antes de que pueda usar la app.'}
          {mode === 'reset' && 'Escriba su correo y le enviaremos un enlace para crear una nueva contraseña.'}
        </p>

        {mode === 'signup' && (
          <label>
            Nombre completo
            <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label>
          Correo
          <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'reset' && (
          <label>
            Contraseña
            <input
              required
              type="password"
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        )}

        {msg && <div className={msg.ok ? 'alert info' : 'alert'}>{msg.text}</div>}

        <button className="btn primary" disabled={busy}>
          {busy ? 'Un momento…' : mode === 'login' ? 'Iniciar sesión' : mode === 'signup' ? 'Crear cuenta' : 'Enviar enlace'}
        </button>

        <div className="auth-links">
          {mode === 'login' ? (
            <>
              <button type="button" className="link" onClick={() => go('signup')}>
                Crear una cuenta
              </button>
              <button type="button" className="link" onClick={() => go('reset')}>
                Olvidé mi contraseña
              </button>
            </>
          ) : (
            <button type="button" className="link" onClick={() => go('login')}>
              ← Volver a iniciar sesión
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

/** Cuenta creada pero aún no activada por la oficina. */
export function PendingApproval() {
  const { profile, user, signOut } = useAuth();
  return (
    <div className="auth-page">
      <div className="card auth-card">
        <img src={logo} alt="RT Soluciones de Ingeniería" className="auth-logo" />
        <h1>Cuenta pendiente</h1>
        <p>
          Hola{profile?.name ? `, ${profile.name}` : ''}. Su cuenta ({user?.email}) ya está creada, pero la oficina debe activarla
          antes de que pueda usar RT Link. Esta pantalla se actualizará sola cuando la activen.
        </p>
        <button className="btn" onClick={signOut}>
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}
