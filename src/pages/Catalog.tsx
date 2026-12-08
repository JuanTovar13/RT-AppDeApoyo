import { useState, type ChangeEvent } from 'react';
import { useStore } from '../store';
import type { CatalogItem, CatalogKind } from '../types';
import { money, uid } from '../utils/format';
import { BRANDS } from '../data/seed';
import { decodeFile, guessBrand, parseCsv, planImport, toTable, type Field, type PriceTable } from '../utils/priceList';
import { Trash2, Upload } from 'lucide-react';

const TABS: { kind: CatalogKind; label: string; unit: string }[] = [
  { kind: 'equipo', label: 'Equipos', unit: 'und' },
  { kind: 'material', label: 'Materiales eléctricos', unit: 'und' },
  { kind: 'manoObra', label: 'Mano de obra', unit: 'servicio' },
  { kind: 'viaje', label: 'Gastos de viaje', unit: 'und' },
];

/** '' = todas, '-' = genéricos (sin marca), o el nombre de la marca */
type BrandFilter = string;
const GENERIC = '-';

/** Fila editable: guarda en la nube al salir del campo, no en cada tecla. */
function CatalogRow({ item, onSave, onDelete }: { item: CatalogItem; onSave: (c: CatalogItem) => void; onDelete: () => void }) {
  const [c, setC] = useState(item);
  const [base, setBase] = useState(item);
  // si otro usuario cambia el ítem, se refleja aquí
  if (item !== base) {
    setBase(item);
    setC(item);
  }
  const commit = (next = c) => {
    if (next.code !== item.code || next.name !== item.name || next.unit !== item.unit || next.price !== item.price || (next.brand ?? '') !== (item.brand ?? ''))
      onSave(next);
  };
  const field = (k: 'code' | 'name' | 'unit') => ({
    value: c[k],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setC({ ...c, [k]: e.target.value }),
    onBlur: () => commit(),
  });
  const setBrand = (brand: string) => {
    const next = { ...c, brand: brand || undefined };
    setC(next);
    commit(next);
  };

  return (
    <tr>
      <td data-label="Código / ref.">
        <input {...field('code')} />
      </td>
      <td className="c-full c-first c-pad1">
        <input {...field('name')} />
      </td>
      <td data-label="Marca">
        <select value={c.brand ?? ''} onChange={(e) => setBrand(e.target.value)}>
          <option value="">Genérico</option>
          {[...new Set([...BRANDS, ...(c.brand ? [c.brand] : [])])].map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
      </td>
      <td data-label="Unidad">
        <input {...field('unit')} />
      </td>
      <td data-label="Precio">
        <div className="money-in">
          <input type="number" min={0} value={c.price} onChange={(e) => setC({ ...c, price: +e.target.value })} onBlur={() => commit()} />
        </div>
      </td>
      <td className="right muted c-hide c-wide">
        {money(c.price)} / {c.unit}
      </td>
      <td className="c-del">
        <button className="btn ghost sm" title="Eliminar" onClick={() => confirm(`¿Eliminar «${c.name}» del catálogo?`) && onDelete()}>
          <Trash2 aria-label="Eliminar" />
        </button>
      </td>
    </tr>
  );
}

const FIELD_LABELS: Record<Field, string> = {
  code: 'Referencia / código',
  name: 'Descripción',
  price: 'Precio',
  unit: 'Unidad',
  brand: 'Marca',
};

/** Importa una lista de precios de distribuidor (CSV guardado desde Excel) a la pestaña actual. */
function ImportPanel({ kind, label, unit, brandHint, onClose }: { kind: CatalogKind; label: string; unit: string; brandHint: string; onClose: () => void }) {
  const { catalog, importCatalog } = useStore();
  const [table, setTable] = useState<PriceTable | null>(null);
  const [cols, setCols] = useState<Record<Field, number> | null>(null);
  const [brand, setBrand] = useState(brandHint);
  const [factor, setFactor] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async (file: File) => {
    setError('');
    if (!/\.(csv|txt|tsv)$/i.test(file.name)) {
      setError('Use un archivo CSV: en Excel, «Archivo → Guardar como → CSV (delimitado por comas)».');
      return;
    }
    const t = toTable(parseCsv(decodeFile(await file.arrayBuffer())));
    if (!t.rows.length) {
      setError('El archivo no tiene filas.');
      return;
    }
    setTable(t);
    setCols(t.guess);
    setBrand(guessBrand(t, t.guess.code) || brandHint);
  };

  const needBrand = !!cols && cols.brand < 0 && !brand.trim();
  const plan = table && cols && cols.price >= 0 ? planImport(table, { kind, cols, brand, factor, defaultUnit: unit }, catalog) : null;

  const run = async () => {
    if (!plan?.items.length) return;
    setBusy(true);
    try {
      await importCatalog(plan.items);
      alert(`Listo: ${plan.created} ítem(s) nuevos y ${plan.updated} actualizados en ${label.toLowerCase()}.`);
      onClose();
    } catch (e) {
      setError('No se pudo importar: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>Importar lista de precios a {label.toLowerCase()}</h2>
        <button className="btn ghost sm" onClick={onClose}>
          Cerrar
        </button>
      </div>
      <p className="muted">
        Sirve para las listas de Dahua, Hikvision o cualquier distribuidor. Abra la lista en Excel y guárdela como <strong>CSV</strong>.
        Si una referencia ya existe en el catálogo (misma marca), se actualiza su precio; las demás se agregan.
      </p>
      <input type="file" accept=".csv,.txt,.tsv,text/csv" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
      {error && (
        <div className="alert" style={{ marginTop: 10 }}>
          {error}
        </div>
      )}

      {table && cols && (
        <>
          <div className="grid" style={{ marginTop: 14 }}>
            {(Object.keys(FIELD_LABELS) as Field[]).map((f) => (
              <label key={f}>
                Columna de {FIELD_LABELS[f].toLowerCase()}
                {f === 'price' ? ' *' : ''}
                <select value={cols[f]} onChange={(e) => setCols({ ...cols, [f]: +e.target.value })}>
                  <option value={-1}>— No hay —</option>
                  {table.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Marca {cols.brand >= 0 ? '(si la fila no la trae)' : 'de la lista'}
              <input list="brands-list" value={brand} onChange={(e) => setBrand(e.target.value)} />
              <datalist id="brands-list">
                {BRANDS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </label>
            <label>
              Multiplicar precios por
              <input type="number" min={0} step="any" value={factor} onChange={(e) => setFactor(+e.target.value || 0)} />
            </label>
            <p className="muted span2" style={{ margin: 0, alignSelf: 'end', fontSize: '0.8rem' }}>
              Si la lista está en dólares, ponga la TRM (ej. 4100). Para aplicar un descuento del distribuidor, ej. 0.85.
            </p>
          </div>

          {cols.price < 0 && <div className="alert" style={{ marginTop: 10 }}>Elija la columna del precio.</div>}
          {needBrand && <div className="alert" style={{ marginTop: 10 }}>Indique la marca de la lista (Dahua, Hikvision…) para no mezclar catálogos.</div>}

          {plan && (
            <>
              <p style={{ marginTop: 14 }}>
                <strong>{plan.created}</strong> nuevos · <strong>{plan.updated}</strong> actualizados
                {plan.skipped > 0 && <span className="muted"> · {plan.skipped} filas omitidas (sin precio, sin referencia o repetidas)</span>}
              </p>
              <table className="table">
                <thead>
                  <tr>
                    <th>Referencia</th>
                    <th>Descripción</th>
                    <th>Marca</th>
                    <th className="right">Precio</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.items.slice(0, 8).map((c) => (
                    <tr key={c.id}>
                      <td>{c.code}</td>
                      <td>{c.name}</td>
                      <td>{c.brand}</td>
                      <td className="right">
                        {money(c.price)} / {c.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {plan.items.length > 8 && <p className="muted">…y {plan.items.length - 8} más.</p>}
              <div className="row" style={{ marginTop: 12 }}>
                <button className="btn primary" disabled={busy || !plan.items.length || needBrand} onClick={run}>
                  {busy ? 'Importando…' : `Importar ${plan.items.length} ítem(s)`}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

export function Catalog() {
  const { catalog, upsertCatalogItem, deleteCatalogItem, seedCatalog } = useStore();
  const [tab, setTab] = useState<CatalogKind>('equipo');
  const [brand, setBrand] = useState<BrandFilter>('');
  const [q, setQ] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [importing, setImporting] = useState(false);
  const current = TABS.find((t) => t.kind === tab)!;

  const inTab = catalog.filter((c) => c.kind === tab);
  const brands = [...new Set([...BRANDS, ...catalog.map((c) => c.brand).filter((b): b is string => !!b)])];
  const byBrand = (c: CatalogItem, b: BrandFilter) => (b === '' ? true : b === GENERIC ? !c.brand : c.brand === b);
  const items = inTab
    .filter((c) => byBrand(c, brand) && `${c.code} ${c.name} ${c.brand ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (a.brand ?? '').localeCompare(b.brand ?? '') || a.code.localeCompare(b.code));
  const realBrand = brand !== '' && brand !== GENERIC ? brand : '';

  const seed = async (b?: string) => {
    setSeeding(true);
    try {
      await seedCatalog(b);
    } catch (e) {
      alert('No se pudo cargar el catálogo: ' + (e as Error).message);
    } finally {
      setSeeding(false);
    }
  };

  const add = () =>
    upsertCatalogItem({
      id: uid(),
      kind: tab,
      code: '',
      name: 'Nuevo ítem',
      unit: current.unit,
      price: 0,
      ...(realBrand ? { brand: realBrand } : {}),
    });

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
        <div className="row">
          <button className="btn" onClick={() => setImporting((v) => !v)}>
            <Upload aria-hidden /> Importar lista de precios
          </button>
          <button className="btn primary" onClick={add}>
            + Agregar {realBrand ? `(${realBrand})` : ''}
          </button>
        </div>
      </header>

      {catalog.length === 0 && (
        <div className="alert info">
          <p>El catálogo está vacío. Puede subir los datos de la versión anterior desde Configuración, o empezar con precios de ejemplo.</p>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn sm" disabled={seeding} onClick={() => seed()}>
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

      {importing && <ImportPanel key={tab} kind={tab} label={current.label} unit={current.unit} brandHint={realBrand} onClose={() => setImporting(false)} />}

      <div className="toolbar">
        <div className="row brand-filter">
          {[
            { v: '', label: 'Todas' },
            ...brands.map((b) => ({ v: b, label: b })),
            { v: GENERIC, label: 'Genéricos' },
          ].map((o) => (
            <button key={o.v} className={`btn sm ${brand === o.v ? 'primary' : 'ghost'}`} onClick={() => setBrand(o.v)}>
              {o.label} <span className="count">{inTab.filter((c) => byBrand(c, o.v)).length}</span>
            </button>
          ))}
        </div>
        <input placeholder="Buscar referencia o descripción…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="card">
        <table className="table edit">
          <thead>
            <tr>
              <th style={{ width: 140 }}>Código / ref.</th>
              <th>Descripción</th>
              <th style={{ width: 115 }}>Marca</th>
              <th style={{ width: 70 }}>Unidad</th>
              <th style={{ width: 120 }}>Precio unitario</th>
              <th style={{ width: 120 }} className="right c-wide">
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
        {catalog.length > 0 && BRANDS.includes(realBrand) && !catalog.some((c) => c.brand === realBrand) && (
          <div className="alert info">
            <p>
              Aún no hay productos {realBrand}. Importe la lista de precios del distribuidor o cargue algunas referencias de ejemplo
              (con precios de muestra).
            </p>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn sm" disabled={seeding} onClick={() => seed(realBrand)}>
                {seeding ? 'Cargando…' : `Cargar ejemplos ${realBrand}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
