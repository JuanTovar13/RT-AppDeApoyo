import { useState, type ChangeEvent } from 'react';
import { useStore } from '../store';
import type { CatalogItem, CatalogKind } from '../types';
import { money, uid } from '../utils/format';

const TABS: { kind: CatalogKind; label: string; unit: string }[] = [
  { kind: 'material', label: 'Materiales', unit: 'und' },
  { kind: 'equipo', label: 'Equipos y herramientas', unit: 'día' },
  { kind: 'manoObra', label: 'Mano de obra', unit: 'hora' },
];

/** Fila editable: guarda en la nube al salir del campo, no en cada tecla. */
function CatalogRow({ item, onSave, onDelete }: { item: CatalogItem; onSave: (c: CatalogItem) => void; onDelete: () => void }) {
  const [c, setC] = useState(item);
  const [base, setBase] = useState(item);
  // si otro usuario cambia el ítem, se refleja aquí
  if (item !== base) {
    setBase(item);
    setC(item);
  }
  const commit = () => {
    if (c.code !== item.code || c.name !== item.name || c.unit !== item.unit || c.price !== item.price) onSave(c);
  };
  const field = (k: 'code' | 'name' | 'unit') => ({
    value: c[k],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setC({ ...c, [k]: e.target.value }),
    onBlur: commit,
  });

  return (
    <tr>
      <td data-label="Código">
        <input {...field('code')} />
      </td>
      <td className="c-full c-first c-pad1">
        <input {...field('name')} />
      </td>
      <td data-label="Unidad">
        <input {...field('unit')} />
      </td>
      <td data-label="Precio">
        <input type="number" min={0} value={c.price} onChange={(e) => setC({ ...c, price: +e.target.value })} onBlur={commit} />
      </td>
      <td className="right muted c-hide">
        {money(c.price)} / {c.unit}
      </td>
      <td className="c-del">
        <button className="btn ghost sm" title="Eliminar" onClick={() => confirm(`¿Eliminar «${c.name}» del catálogo?`) && onDelete()}>
          🗑
        </button>
      </td>
    </tr>
  );
}

export function Catalog() {
  const { catalog, upsertCatalogItem, deleteCatalogItem, seedCatalog } = useStore();
  const [tab, setTab] = useState<CatalogKind>('material');
  const [q, setQ] = useState('');
  const [seeding, setSeeding] = useState(false);
  const current = TABS.find((t) => t.kind === tab)!;
  const items = catalog
    .filter((c) => c.kind === tab && `${c.code} ${c.name}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.code.localeCompare(b.code));

  const seed = async () => {
    setSeeding(true);
    try {
      await seedCatalog();
    } catch (e) {
      alert('No se pudo cargar el catálogo: ' + (e as Error).message);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Catálogo de precios</h1>
          <p className="muted">
            Precios unitarios antes de impuestos (COP). Las cotizaciones toman de aquí los valores automáticamente. Cada cambio se
            guarda al salir del campo y lo ven todos los usuarios.
          </p>
        </div>
        <button className="btn primary" onClick={() => upsertCatalogItem({ id: uid(), kind: tab, code: '', name: 'Nuevo ítem', unit: current.unit, price: 0 })}>
          + Agregar a {current.label.toLowerCase()}
        </button>
      </header>

      {catalog.length === 0 && (
        <div className="alert info">
          <p>El catálogo está vacío. Puede subir los datos de la versión anterior desde Configuración, o empezar con precios de ejemplo.</p>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn sm" disabled={seeding} onClick={seed}>
              {seeding ? 'Cargando…' : 'Cargar catálogo de ejemplo'}
            </button>
          </div>
        </div>
      )}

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
              <CatalogRow key={c.id} item={c} onSave={upsertCatalogItem} onDelete={() => deleteCatalogItem(c.id)} />
            ))}
          </tbody>
        </table>
        {items.length === 0 && <p className="muted">Sin resultados.</p>}
      </div>
    </div>
  );
}
