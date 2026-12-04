import { useId } from 'react';
import type { CatalogItem, CatalogKind } from '../types';
import { useStore } from '../store';

interface Props {
  kind: CatalogKind;
  value: string;
  placeholder?: string;
  /** Se llama con el texto y, si coincide con el catálogo, con el ítem encontrado */
  onChange: (text: string, item?: CatalogItem) => void;
}

/** Campo de texto con sugerencias del catálogo. Permite texto libre si el ítem no existe. */
export function CatalogInput({ kind, value, placeholder, onChange }: Props) {
  const { catalog } = useStore();
  const listId = useId();
  const options = catalog.filter((c) => c.kind === kind);

  return (
    <>
      <input
        list={listId}
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          const text = e.target.value;
          const match = options.find((o) => o.name === text);
          onChange(text, match);
        }}
      />
      <datalist id={listId}>
        {options.map((o) => (
          <option key={o.id} value={o.name}>
            {o.code} · {o.unit}
          </option>
        ))}
      </datalist>
    </>
  );
}
