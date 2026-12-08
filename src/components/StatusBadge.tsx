import type { QuoteStatus } from '../types';

const labels: Record<string, string> = {
  borrador: 'Borrador',
  enviada: 'Enviada al cliente',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${status}`}>{labels[status] ?? status}</span>;
}

/** Estado de la cotización con el color de su etiqueta, para cambiarlo sin entrar a editarla. */
export function QuoteStatusSelect({ status, onChange }: { status: QuoteStatus; onChange: (s: QuoteStatus) => void }) {
  return (
    <select
      className={`status-select badge-${status}`}
      value={status}
      title="Cambiar el estado de la cotización"
      onChange={(e) => onChange(e.target.value as QuoteStatus)}
    >
      {Object.entries(labels).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}
