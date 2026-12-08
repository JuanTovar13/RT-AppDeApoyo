import { useLayoutEffect, useRef, useState } from 'react';

/** Pone los puntos de miles a la parte entera y deja los decimales (con coma) como se escribieron. */
function format(raw: string): string {
  const [int, dec] = raw.split(',');
  const digits = int.replace(/^0+(?=\d)/, '');
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return dec === undefined ? grouped : `${grouped},${dec}`;
}

/** Deja solo dígitos y una coma decimal (máximo 2 decimales); los puntos son de miles y se rehacen. */
function clean(text: string): string {
  const t = text.replace(/[^\d,]/g, '');
  const i = t.indexOf(',');
  return i < 0 ? t : t.slice(0, i + 1) + t.slice(i + 1).replace(/,/g, '').slice(0, 2);
}

const toText = (v: number | undefined) => (v === undefined || v === null || Number.isNaN(v) ? '' : format(String(Math.round(v * 100) / 100).replace('.', ',')));
const toNumber = (raw: string) => (raw === '' || raw === ',' ? undefined : Number(raw.replace(',', '.')));

/**
 * Campo de dinero en pesos: muestra $ al inicio y separa los miles con punto mientras se escribe
 * (1000 → 1.000). Acepta decimales con coma.
 */
export function MoneyInput({
  value,
  onChange,
  onBlur,
  placeholder,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  onBlur?: () => void;
  placeholder?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(() => toText(value));
  const caret = useRef<number | null>(null);

  // si el valor cambia desde afuera (catálogo, margen), mostrarlo; sin pisar lo que se está escribiendo
  const shown = toNumber(clean(text));
  if (shown !== value && !(shown === undefined && (value === 0 || value === undefined) && text === '')) {
    const next = toText(value);
    if (next !== text) setText(next);
  }

  useLayoutEffect(() => {
    if (caret.current !== null && ref.current) {
      ref.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });

  return (
    <div className="money-in">
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        onBlur={onBlur}
        onChange={(e) => {
          const el = e.target;
          // cuántos dígitos o comas hay antes del cursor, para dejarlo en el mismo sitio después de formatear
          const before = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/[^\d,]/g, '').length;
          const raw = clean(el.value);
          const next = format(raw);
          let pos = 0;
          for (let seen = 0; pos < next.length && seen < before; pos++) if (/[\d,]/.test(next[pos])) seen++;
          caret.current = pos;
          setText(next);
          onChange(toNumber(raw));
        }}
      />
    </div>
  );
}
