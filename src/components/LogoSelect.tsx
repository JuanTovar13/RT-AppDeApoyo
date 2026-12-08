import type { LogoKey } from '../types';

const LOGOS: Record<LogoKey, string> = { rt: 'RT', rodrigo: 'Rodrigo Tovar' };

/** Logo con el que sale el PDF (cotización u orden de servicio). Sin valor = RT. */
export function LogoSelect({ value, onChange, disabled }: { value?: LogoKey; onChange: (v: LogoKey) => void; disabled?: boolean }) {
  return (
    <label className="logo-select" title="Logo del encabezado del PDF">
      <span>Logo del PDF</span>
      <select value={value ?? 'rt'} disabled={disabled} onChange={(e) => onChange(e.target.value as LogoKey)}>
        {Object.entries(LOGOS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
