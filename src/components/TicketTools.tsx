import { useState } from 'react';
import { publicFormUrl } from '../utils/tickets';

/** Pide permiso para los avisos del navegador (solo se muestra mientras no se haya decidido). */
export function NotifyButton() {
  const supported = typeof Notification !== 'undefined';
  const [perm, setPerm] = useState(supported ? Notification.permission : 'denied');
  if (!supported || perm !== 'default') return null;
  return (
    <button
      className="btn"
      title="Recibir un aviso en este equipo cuando llegue algo nuevo (con la app abierta)"
      onClick={() => Notification.requestPermission().then(setPerm)}
    >
      🔔 Activar avisos
    </button>
  );
}

/** Enlace del formulario público para pegar en WhatsApp Business, la web, el correo o un código QR. */
export function ShareFormLink({ compact = false }: { compact?: boolean }) {
  const url = publicFormUrl();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      prompt('Copie el enlace:', url);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const share = () => navigator.share?.({ title: 'Solicitar servicio', text: 'Solicite su servicio técnico aquí:', url }).catch(() => {});

  return (
    <div className={compact ? 'share-link compact' : 'share-link'}>
      <span className="muted">Formulario para clientes:</span>
      <a href={url} target="_blank" rel="noreferrer" className="share-url">
        {url}
      </a>
      <button className="btn sm" onClick={copy}>
        {copied ? '✓ Copiado' : 'Copiar enlace'}
      </button>
      {'share' in navigator && (
        <button className="btn sm" onClick={share}>
          Compartir
        </button>
      )}
    </div>
  );
}
