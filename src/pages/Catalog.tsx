import { useState } from 'react';
import { useStore } from '../store';
import type { CatalogItem, CatalogKind } from '../types';
import { money, uid } from '../utils/format';

const TABS: { kind: CatalogKind; label: string; unit: string }[] = [
  { kind: 'material', label: 'Materiales', unit: 'und' },
  { kind: 'equipo', label: 'Equipos y herramientas', unit: 'día' },
  { kind: 'manoObra', label: 'Mano de obra', unit: 'hora' },
];

export function Catalog() {
  const { catalog, upsertCatalogItem, deleteCatalogItem } = useStore();
  const [tab, setTab] = useState<CatalogKind>('material');
  const [q, setQ] = useState('');
  const current = TABS.find((t) => t.kind === tab)!;
  const items = catalog
    .filter((c) => c.kind === tab && `${c.code} ${c.name}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.code.localeCompare(b.code));

  const update = (c: CatalogItem, patch: Partial<CatalogItem>) => upsertCatalogItem({ ...c, ...patch });

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Catálogo de precios</h1>
          <p className="muted">
            Precios unitarios antes de impuestos (COP). Las cotizaciones toman de aquí los valores automáticamente. Los cambios se
            guardan al instante.
          </p>
        </div>
        <button className="btn primary" onClick={() => upsertCatalogItem({ id: uid(), kind: tab, code: '', name: 'Nuevo ítem', unit: current.unit, price: 0 })}>
          + Agregar a {current.label.toLowerCase()}
        </button>
      </header>

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.kind} className={t.kind === tab ? 'active' : ''} onClick={() => setTab(t.kind)}>
            {t.label} <span className="count">{catalog.filter((c) => c.kind === t.kind).length}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <input placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="card">
        <table className="table edit">
          <thead>
            <tr>
              <th style={{ width: 120 }}>Código</th>
              <th>Descripción</th>
              <th style={{ width: 100 }}>Unidad</th>
              <th style={{ width: 160 }}>Precio unitario</th>
              <th style={{ width: 130 }} className="right">
                Vista
              </th>
              <th style={{ width: 40 }} />
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id}>
                <td data-label="Código">
                  <input value={c.code} onChange={(e) => update(c, { code: e.target.value })} />
                </td>
                <td className="c-full c-first c-pad1">
                  <input value={c.name} onChange={(e) => update(c, { name: e.target.value })} />
                </td>
                <td data-label="Unidad">
                  <input value={c.unit} onChange={(e) => update(c, { unit: e.target.value })} />
                </td>
                <td data-label="Precio">
                  <input type="number" min={0} value={c.price} onChange={(e) => update(c, { price: +e.target.value })} />
                </td>
                <td className="right muted c-hide">
                  {money(c.price)} / {c.unit}
                </td>
                <td className="c-del">
                  <button className="btn ghost sm" title="Eliminar" onClick={() => confirm(`¿Eliminar «${c.name}» del catálogo?`) && deleteCatalogItem(c.id)}>
                    🗑
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <p className="muted">Sin resultados.</p>}
      </div>
    </div>
  );
}
