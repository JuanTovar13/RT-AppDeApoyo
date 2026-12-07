const labels: Record<string, string> = {
  borrador: 'Borrador',
  enviada: 'Enviada al cliente',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${status}`}>{labels[status] ?? status}</span>;
}
