import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store';
import type { CatalogKind, Quote, QuoteLine, Settings } from '../types';
import { computeTotals, lineTotal } from '../utils/calc';
import { money, uid } from '../utils/format';
const downloadQuotePdf = async (q: Quote, s: Settings) => (await import('../utils/pdf')).downloadQuotePdf(q, s);
import { CatalogInput } from '../components/CatalogInput';
import { BRANDS } from '../data/seed';

type Section = 'materials' | 'equipment' | 'labor';
const SECTIONS: { key: Section; kind: CatalogKind; title: string }[] = [
  { key: 'materials', kind: 'material', title: 'Materiales' },
  { key: 'equipment', kind: 'equipo', title: 'Equipos y herramientas' },
  { key: 'labor', kind: 'manoObra', title: 'Mano de obra' },
];

export function QuoteEditor() {
  const { id } = useParams();
  const store = useStore();
  const navigate = useNavigate();
  const original = store.quotes.find((q) => q.id === id);
  const [q, setQ] = useState<Quote | undefined>(original);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!q && original) setQ(original);
  }, [original, q]);

  if (!q) return <p>Cotización no encontrada.</p>;

  const set = <K extends keyof Quote>(k: K, v: Quote[K]) => {
    setQ((p) => (p ? { ...p, [k]: v } : p));
    setDirty(true);
  };
  const t = computeTotals(q);
  const report = q.reportId ? store.reports.find((r) => r.id === q.reportId) : undefined;
  const missingPrices = [...q.materials, ...q.equipment, ...q.labor].filter((l) => !l.unitPrice).length;

  const updateLine = (key: Section, lineId: string, patch: Partial<QuoteLine>) =>
    set(key, q[key].map((l) => (l.id === lineId ? { ...l, ...patch } : l)));

  const saveToCatalog = (kind: CatalogKind, l: QuoteLine) => {
    const existing = l.catalogId ? store.catalog.find((c) => c.id === l.catalogId) : undefined;
    const newId = existing?.id ?? uid();
    store.upsertCatalogItem({
      id: newId,
      kind,
      code: existing?.code ?? '',
      name: existing?.name ?? l.description,
      unit: l.unit,
      price: l.unitPrice,
    });
    if (!existing) updateLine(kind === 'material' ? 'materials' : kind === 'equipo' ? 'equipment' : 'labor', l.id, { catalogId: newId });
  };

  const save = () => {
    store.upsertQuote(q);
    setDirty(false);
  };

  const pdf = async () => {
    if (missingPrices && !confirm(`Hay ${missingPrices} ítem(s) con precio en $0. ¿Generar el PDF de todas formas?`)) return;
    setBusy(true);
    try {
      save();
      await downloadQuotePdf(q, store.settings);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Cotización {q.number}</h1>
          <p className="muted">
            {report ? (
              <>
                Generada desde el informe <Link to={`/informes/${report.id}`}>{report.number}</Link> ({report.technician || 'sin técnico'}).
              </>
            ) : (
              'Cotización manual.'
            )}{' '}
            Los precios se tomaron del catálogo; revíselos antes de enviar.
          </p>
        </div>
        <div className="row">
          <select value={q.status} onChange={(e) => set('status', e.target.value as Quote['status'])}>
            <option value="borrador">Borrador</option>
            <option value="enviada">Enviada al cliente</option>
            <option value="aprobada">Aprobada</option>
            <option value="rechazada">Rechazada</option>
          </select>
        </div>
      </header>

      {missingPrices > 0 && (
        <div className="alert">
          {missingPrices} ítem(s) no se encontraron en el catálogo y quedaron con precio $0 (resaltados). Ingrese el precio y, si
          quiere reutilizarlo, use 💾 para guardarlo en el catálogo.
        </div>
      )}

      {report?.observations && (
        <div className="note">
          <strong>Observaciones del técnico:</strong> {report.observations}
        </div>
      )}

      <section className="card">
        <h2>Cliente y alcance</h2>
        <div className="grid">
          <label className="span2">
            Cliente
            <input value={q.client} onChange={(e) => set('client', e.target.value)} />
          </label>
          <label>
            NIT / CC
            <input value={q.clientNit} onChange={(e) => set('clientNit', e.target.value)} />
          </label>
          <label>
            Contacto
            <input value={q.contact} onChange={(e) => set('contact', e.target.value)} />
          </label>
          <label>
            Teléfono
            <input value={q.phone} onChange={(e) => set('phone', e.target.value)} />
          </label>
          <label>
            Ciudad
            <input value={q.city} onChange={(e) => set('city', e.target.value)} />
          </label>
          <label className="span2">
            Dirección
            <input value={q.address} onChange={(e) => set('address', e.target.value)} />
          </label>
          <label>
            Fecha
            <input type="date" value={q.date} onChange={(e) => set('date', e.target.value)} />
          </label>
          <label>
            Validez (días)
            <input type="number" min={1} value={q.validityDays} onChange={(e) => set('validityDays', +e.target.value)} />
          </label>
          <label>
            Marca de equipos
            <select value={q.brand ?? ''} onChange={(e) => set('brand', e.target.value || undefined)}>
              <option value="">Todas</option>
              {BRANDS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          <label>
            Asunto
            <input value={q.subject} onChange={(e) => set('subject', e.target.value)} />
          </label>
          <label className="span4">
            Alcance del trabajo
            <textarea rows={3} value={q.scope} onChange={(e) => set('scope', e.target.value)} />
          </label>
        </div>
      </section>

      {SECTIONS.map(({ key, kind, title }) => (
        <section className="card" key={key}>
          <div className="card-head">
            <h2>{title}</h2>
            <span className="subtotal">{money(t[key === 'materials' ? 'materials' : key === 'equipment' ? 'equipment' : 'labor'])}</span>
          </div>
          <table className="table edit">
            <thead>
              <tr>
                <th>Descripción</th>
                <th style={{ width: 80 }}>Unidad</th>
                <th style={{ width: 90 }}>Cant.</th>
                <th style={{ width: 140 }}>Vr. unitario</th>
                <th style={{ width: 130 }} className="right">
                  Vr. total
                </th>
                <th style={{ width: 70 }} />
              </tr>
            </thead>
            <tbody>
              {q[key].map((l) => (
                <tr key={l.id} className={l.unitPrice ? '' : 'missing'}>
                  <td className="c-full c-pad2">
                    <CatalogInput
                      kind={kind}
                      brand={q.brand}
                      value={l.description}
                      onChange={(text, item) =>
                        updateLine(key, l.id, {
                          description: text,
                          catalogId: item?.id ?? l.catalogId,
                          ...(item ? { unit: item.unit, unitPrice: item.price } : {}),
                        })
                      }
                    />
                  </td>
                  <td data-label="Unidad">
                    <input value={l.unit} onChange={(e) => updateLine(key, l.id, { unit: e.target.value })} />
                  </td>
                  <td data-label="Cant.">
                    <input type="number" min={0} step="any" value={l.quantity} onChange={(e) => updateLine(key, l.id, { quantity: +e.target.value })} />
                  </td>
                  <td data-label="Vr. unitario">
                    <input type="number" min={0} step="any" value={l.unitPrice} onChange={(e) => updateLine(key, l.id, { unitPrice: +e.target.value })} />
                  </td>
                  <td className="right c-full c-total" data-label="Vr. total">{money(lineTotal(l))}</td>
                  <td className="nowrap c-del">
                    <button className="btn ghost sm" title="Guardar precio en el catálogo" disabled={!l.unitPrice || !l.description} onClick={() => saveToCatalog(kind, l)}>
                      💾
                    </button>
                    <button className="btn ghost sm" title="Quitar" onClick={() => set(key, q[key].filter((x) => x.id !== l.id))}>
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={6}>
                  <button
                    className="btn sm"
                    onClick={() => set(key, [...q[key], { id: uid(), description: '', unit: kind === 'manoObra' ? 'hora' : kind === 'equipo' ? 'día' : 'und', quantity: 1, unitPrice: 0 }])}
                  >
                    + Agregar ítem
                  </button>
                </td>
              </tr>
            </tfoot>
          </table>
        </section>
      ))}

      <div className="two-col">
        <section className="card">
          <h2>Impuestos y márgenes</h2>
          <div className="grid">
            <label className="span2">
              Esquema
              <select value={q.taxMode} onChange={(e) => set('taxMode', e.target.value as Quote['taxMode'])}>
                <option value="aiu">AIU (IVA sobre la utilidad)</option>
                <option value="iva">IVA sobre el total</option>
              </select>
            </label>
            {q.taxMode === 'aiu' && (
              <>
                <label>
                  Administración %
                  <input type="number" step="any" value={q.adminPct} onChange={(e) => set('adminPct', +e.target.value)} />
                </label>
                <label>
                  Imprevistos %
                  <input type="number" step="any" value={q.contingencyPct} onChange={(e) => set('contingencyPct', +e.target.value)} />
                </label>
              </>
            )}
            <label>
              Utilidad %
              <input type="number" step="any" value={q.profitPct} onChange={(e) => set('profitPct', +e.target.value)} />
            </label>
            <label>
              IVA %
              <input type="number" step="any" value={q.ivaPct} onChange={(e) => set('ivaPct', +e.target.value)} />
            </label>
            <label className="span2">
              Elaborado por
              <input value={q.preparedBy} onChange={(e) => set('preparedBy', e.target.value)} />
            </label>
            <label className="span4">
              Condiciones comerciales
              <textarea rows={5} value={q.conditions} onChange={(e) => set('conditions', e.target.value)} />
            </label>
          </div>
        </section>

        <section className="card totals">
          <h2>Resumen</h2>
          <dl>
            <dt>Materiales</dt>
            <dd>{money(t.materials)}</dd>
            <dt>Equipos y herramientas</dt>
            <dd>{money(t.equipment)}</dd>
            <dt>Mano de obra</dt>
            <dd>{money(t.labor)}</dd>
            <dt className="strong">Costo directo</dt>
            <dd className="strong">{money(t.direct)}</dd>
            {q.taxMode === 'aiu' && (
              <>
                <dt>Administración ({q.adminPct}%)</dt>
                <dd>{money(t.admin)}</dd>
                <dt>Imprevistos ({q.contingencyPct}%)</dt>
                <dd>{money(t.contingency)}</dd>
              </>
            )}
            <dt>Utilidad ({q.profitPct}%)</dt>
            <dd>{money(t.profit)}</dd>
            <dt className="strong">Subtotal</dt>
            <dd className="strong">{money(t.subtotal)}</dd>
            <dt>IVA {q.ivaPct}%{q.taxMode === 'aiu' ? ' s/ utilidad' : ''}</dt>
            <dd>{money(t.iva)}</dd>
          </dl>
          <div className="grand">
            <span>TOTAL</span>
            <span>{money(t.total)}</span>
          </div>
        </section>
      </div>

      <div className="actions sticky">
        <button
          className="btn ghost"
          onClick={() => {
            if (confirm(`¿Eliminar la cotización ${q.number}?`)) {
              store.deleteQuote(q.id);
              navigate('/cotizaciones');
            }
          }}
        >
          Eliminar
        </button>
        <span className="spacer" />
        {dirty && <span className="muted">Cambios sin guardar</span>}
        <button className="btn" onClick={save} disabled={!dirty}>
          Guardar
        </button>
        <button className="btn primary" onClick={pdf} disabled={busy}>
          {busy ? 'Generando…' : '⬇ Descargar PDF'}
        </button>
      </div>
    </div>
  );
}
