const labels: Record<string, string> = {
  borrador: 'Borrador',
  enviado: 'Enviado a oficina',
  cotizado: 'Cotizado',
  enviada: 'Enviada al cliente',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${status}`}>{labels[status] ?? status}</span>;
}
