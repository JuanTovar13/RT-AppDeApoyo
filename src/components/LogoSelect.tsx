import type { LogoKey } from '../types';
import logoRt from '../assets/logo.png';
import logoRodrigo from '../assets/logo-rodrigo-tovar.png';

const LOGOS: { key: LogoKey; name: string; src: string }[] = [
  { key: 'rt', name: 'RT', src: logoRt },
  { key: 'rodrigo', name: 'Rodrigo Tovar', src: logoRodrigo },
];

/** Logo con el que sale el PDF (cotización u orden de servicio). Sin valor = RT. */
export function LogoSelect({ value, onChange, disabled }: { value?: LogoKey; onChange: (v: LogoKey) => void; disabled?: boolean }) {
  const current = value ?? 'rt';
  return (
    <div className="logo-select" role="radiogroup" aria-label="Logo del PDF">
      <span className="logo-select-label">Logo del PDF</span>
      <div className="logo-select-options">
        {LOGOS.map((l) => (
          <button
            key={l.key}
            type="button"
            role="radio"
            aria-checked={current === l.key}
            className={current === l.key ? 'on' : ''}
            disabled={disabled}
            title={`El PDF sale con el logo ${l.name}`}
            onClick={() => onChange(l.key)}
          >
            <img src={l.src} alt="" />
            <span>{l.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
