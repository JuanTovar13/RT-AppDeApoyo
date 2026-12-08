import { useState } from 'react';
import { useStore } from '../store';
import { publicFormUrl } from '../utils/tickets';
import { enablePush, needsInstallOnIos, pushSupported } from '../utils/push';
import { Bell, Check } from 'lucide-react';

/** Pide permiso para los avisos y registra el celular para los push (solo se muestra mientras no se haya decidido). */
export function NotifyButton() {
  const { profile } = useStore();
  const supported = pushSupported();
  const [perm, setPerm] = useState(supported ? Notification.permission : 'denied');
  // en iPhone los avisos solo existen con la app instalada en la pantalla de inicio
  if (!supported && needsInstallOnIos())
    return (
      <span className="muted" title="En Safari: Compartir → Agregar a inicio, y abrir RT Link desde ese ícono">
        <Bell aria-hidden /> Para recibir avisos, agregue RT Link a la pantalla de inicio
      </span>
    );
  if (!supported || perm !== 'default') return null;
  return (
    <button
      className="btn"
      title="Recibir un aviso en este celular o equipo cuando le asignen una visita o llegue algo nuevo, aunque la app esté cerrada"
      onClick={() => enablePush(profile.uid).then(setPerm)}
    >
      <Bell aria-hidden /> Activar avisos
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
        {copied ? <><Check aria-hidden /> Copiado</> : 'Copiar enlace'}
      </button>
      {'share' in navigator && (
        <button className="btn sm" onClick={share}>
          Compartir
        </button>
      )}
    </div>
  );
}
