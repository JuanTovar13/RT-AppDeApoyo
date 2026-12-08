import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Sección plegable de los editores (tarjeta con título). Se abre o cierra tocando el encabezado.
 * - aside: dato que siempre se ve a la derecha (p. ej. el subtotal).
 * - peek: resumen que solo se ve cerrada (p. ej. el nombre del cliente), para saber qué tiene sin abrirla.
 * El estado inicial se decide una sola vez: no se cierra sola mientras se escribe.
 */
export function Section({
  title,
  aside,
  peek,
  defaultOpen = true,
  className = '',
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  peek?: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details className={`card section ${className}`} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <h2>{title}</h2>
        {!open && peek && <span className="section-peek">{peek}</span>}
        {aside && <span className="section-aside">{aside}</span>}
        <ChevronDown className="section-chev" aria-hidden />
      </summary>
      <div className="section-body">{children}</div>
    </details>
  );
}
