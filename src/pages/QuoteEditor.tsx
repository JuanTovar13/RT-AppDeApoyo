import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store';
import type { CatalogKind, Quote, QuoteLine, Settings } from '../types';
import { computeTotals, lineTotal, priceFromCost } from '../utils/calc';
import { money, uid } from '../utils/format';
const downloadQuotePdf = async (q: Quote, s: Settings) => (await import('../utils/pdf')).downloadQuotePdf(q, s);
import { CatalogInput } from '../components/CatalogInput';
import { QuoteStatusSelect } from '../components/StatusBadge';
import { Section } from '../components/Section';
import { LogoSelect } from '../components/LogoSelect';
import { BRANDS } from '../data/seed';
import { Download, Save, X } from 'lucide-react';

type Section = 'equipment' | 'materials' | 'labor' | 'travel';
/** Secciones en el orden de las cotizaciones de RT */
const SECTIONS: { key: Section; kind: CatalogKind; title: string; hint?: string; unit: string }[] = [
  { key: 'equipment', kind: 'equipo', title: 'Equipos', unit: 'und' },
  { key: 'materials', kind: 'material', title: 'Materiales eléctricos', unit: 'und' },
  { key: 'labor', kind: 'manoObra', title: 'Mano de obra', unit: 'servicio' },
  { key: 'travel', kind: 'viaje', title: 'Gastos de viaje', hint: 'Exentos de IVA y sin descuento', unit: 'und' },
];
const sectionOf = (kind: CatalogKind) => SECTIONS.find((x) => x.kind === kind)!.key;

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

  if (!q)
    return (
      <p>
        Cotización no encontrada. <Link to="/cotizaciones">← Cotizaciones</Link>
      </p>
    );

  const set = <K extends keyof Quote>(k: K, v: Quote[K]) => {
    setQ((p) => (p ? { ...p, [k]: v } : p));
    setDirty(true);
  };
  const t = computeTotals(q);
  const order = q.orderId ? store.orders.find((o) => o.id === q.orderId) : undefined;
  const lines = (key: Section) => q[key] ?? [];
  const missingPrices = SECTIONS.flatMap(({ key }) => lines(key)).filter((l) => !l.unitPrice).length;
  const margin = q.marginPct ?? store.settings.marginPct ?? 40;

  const updateLine = (key: Section, lineId: string, patch: Partial<QuoteLine>) =>
    set(key, lines(key).map((l) => (l.id === lineId ? { ...l, ...patch } : l)));

  // al cambiar el margen se recalculan los precios de las líneas que tienen costo
  const setMargin = (m: number) => {
    setQ((p) => {
      if (!p) return p;
      const next: Quote = { ...p, marginPct: m };
      for (const { key } of SECTIONS) {
        const ls = p[key];
        if (ls) next[key] = ls.map((l) => (l.cost ? { ...l, unitPrice: priceFromCost(l.cost, m) } : l));
      }
      return next;
    });
    setDirty(true);
  };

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
    if (!existing) updateLine(sectionOf(kind), l.id, { catalogId: newId });
  };

  const save = () => {
    store.upsertQuote(q);
    setDirty(false);
  };

  // el estado se guarda de una vez, sin tocar los demás cambios pendientes
  const setStatus = (status: Quote['status']) => {
    setQ((p) => (p ? { ...p, status } : p));
    store.setQuoteStatus(q.id, status);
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
    // casi siempre el PDF se descarga para mandarlo
    if (q.status === 'borrador' && confirm('PDF descargado. ¿Marcar la cotización como «Enviada al cliente»?')) setStatus('enviada');
  };

  return (
    <div>
      <nav className="back-row">
        <Link className="btn" to="/cotizaciones">
          ← Cotizaciones
        </Link>
      </nav>
      <header className="page-head">
        <div>
          <h1>Cotización {q.number}</h1>
          <p className="muted">
            {order ? (
              <>
                Generada desde la orden de servicio <Link to={`/ordenes/${order.id}`}>{order.number || 'sin número'}</Link> ({order.technicians || 'sin técnico'}).
              </>
            ) : q.reportNumber ? (
              `Generada desde el informe ${q.reportNumber}.`
            ) : (
              'Cotización manual.'
            )}{' '}
            Revise los precios antes de enviar.
          </p>
        </div>
        <LogoSelect value={q.logo} onChange={(v) => set('logo', v)} />
      </header>

      {missingPrices > 0 && (
        <div className="alert">
          {missingPrices} ítem(s) no se encontraron en el catálogo y quedaron con precio $0 (resaltados). Ingrese el precio y, si
          quiere reutilizarlo, use <Save aria-label="Guardar en el catálogo" /> para guardarlo en el catálogo.
        </div>
      )}

      {order?.diagnosis && (
        <div className="note">
          <strong>Diagnóstico del técnico:</strong> {order.diagnosis}
        </div>
      )}

      <Section title="Cliente y alcance" peek={q.client} defaultOpen={!q.client}>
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
      </Section>

      {SECTIONS.map(({ key, kind, title, hint, unit }, i) => (
        <Section
          key={key}
          title={
            <>
              {i + 1}. {title} {hint && <small className="muted">· {hint}</small>}
            </>
          }
          aside={money(t[key])}
          peek={lines(key).length ? `${lines(key).length} ítem${lines(key).length === 1 ? '' : 's'}` : 'Sin ítems'}
          defaultOpen={lines(key).length > 0}
        >
          <table className="table edit">
            <thead>
              <tr>
                <th>Descripción</th>
                <th style={{ width: 80 }}>Unidad</th>
                <th style={{ width: 90 }}>Cant.</th>
                <th style={{ width: 120 }} title={`Costo de compra: el precio se calcula con el margen (${margin} %). No sale en el PDF.`}>
                  Costo
                </th>
                <th style={{ width: 130 }}>Vr. unitario</th>
                <th style={{ width: 130 }} className="right">
                  Vr. total
                </th>
                <th style={{ width: 70 }} />
              </tr>
            </thead>
            <tbody>
              {lines(key).map((l) => (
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
                  <td data-label="Costo">
                    <div className="money-in">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="—"
                        value={l.cost ?? ''}
                        onChange={(e) => {
                          const cost = e.target.value === '' ? undefined : +e.target.value;
                          updateLine(key, l.id, cost ? { cost, unitPrice: priceFromCost(cost, margin) } : { cost: undefined });
                        }}
                      />
                    </div>
                  </td>
                  <td data-label="Vr. unitario">
                    <div className="money-in">
                      <input type="number" min={0} step="any" value={l.unitPrice} onChange={(e) => updateLine(key, l.id, { unitPrice: +e.target.value })} />
                    </div>
                  </td>
                  <td className="right c-full c-total" data-label="Vr. total">{money(lineTotal(l))}</td>
                  <td className="nowrap c-del">
                    <button className="btn ghost sm" title="Guardar precio en el catálogo" disabled={!l.unitPrice || !l.description} onClick={() => saveToCatalog(kind, l)}>
                      <Save aria-label="Guardar precio en el catálogo" />
                    </button>
                    <button className="btn ghost sm" title="Quitar" onClick={() => set(key, lines(key).filter((x) => x.id !== l.id))}>
                      <X aria-label="Quitar" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={7}>
                  <button className="btn sm" onClick={() => set(key, [...lines(key), { id: uid(), description: '', unit, quantity: 1, unitPrice: 0 }])}>
                    + Agregar ítem
                  </button>
                </td>
              </tr>
            </tfoot>
          </table>
        </Section>
      ))}

      <div className="two-col">
        <Section
          title="Impuestos y márgenes"
          peek={`${q.taxMode === 'aiu' ? 'AIU' : 'IVA'} · margen ${margin} %`}
          defaultOpen={false}
        >
          <div className="grid">
            <label className="span2">
              Esquema
              <select value={q.taxMode} onChange={(e) => set('taxMode', e.target.value as Quote['taxMode'])}>
                <option value="iva">IVA sobre el subtotal (formato RT)</option>
                <option value="aiu">AIU (IVA sobre la utilidad)</option>
              </select>
            </label>
            <label>
              Descuento %
              <input type="number" min={0} max={100} step="any" value={q.discountPct ?? 0} onChange={(e) => set('discountPct', +e.target.value)} />
            </label>
            <label title="Precio = costo ÷ (1 − margen). 40 % equivale a costo ÷ 0,6.">
              Margen sobre costo %
              <input type="number" min={0} max={99} step="any" value={margin} onChange={(e) => setMargin(+e.target.value)} />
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
            <label title={q.taxMode === 'iva' ? 'Normalmente 0: la ganancia ya va en el precio de cada ítem' : undefined}>
              Utilidad %
              <input type="number" step="any" value={q.profitPct} onChange={(e) => set('profitPct', +e.target.value)} />
            </label>
            <label>
              IVA %
              <input type="number" step="any" value={q.ivaPct} onChange={(e) => set('ivaPct', +e.target.value)} />
            </label>
            <label className="span2">
              Asesor
              <input value={q.preparedBy} onChange={(e) => set('preparedBy', e.target.value)} />
            </label>
            <label className="span4">
              Notas importantes (una por línea)
              <textarea rows={6} value={q.conditions} onChange={(e) => set('conditions', e.target.value)} />
            </label>
          </div>
        </Section>

        <section className="card totals">
          <h2>Resumen</h2>
          <dl>
            <dt>Equipos</dt>
            <dd>{money(t.equipment)}</dd>
            <dt>Materiales eléctricos</dt>
            <dd>{money(t.materials)}</dd>
            <dt>Mano de obra</dt>
            <dd>{money(t.labor)}</dd>
            <dt className="strong">Subtotal</dt>
            <dd className="strong">{money(t.direct)}</dd>
            {t.discount > 0 && (
              <>
                <dt>Descuento ({q.discountPct}%)</dt>
                <dd>− {money(t.discount)}</dd>
              </>
            )}
            {q.taxMode === 'aiu' && (
              <>
                <dt>Administración ({q.adminPct}%)</dt>
                <dd>{money(t.admin)}</dd>
                <dt>Imprevistos ({q.contingencyPct}%)</dt>
                <dd>{money(t.contingency)}</dd>
              </>
            )}
            {(q.taxMode === 'aiu' || t.profit > 0) && (
              <>
                <dt>Utilidad ({q.profitPct}%)</dt>
                <dd>{money(t.profit)}</dd>
              </>
            )}
            {(t.discount > 0 || t.profit > 0 || q.taxMode === 'aiu') && (
              <>
                <dt className="strong">Subtotal</dt>
                <dd className="strong">{money(t.subtotal)}</dd>
              </>
            )}
            <dt>IVA {q.ivaPct}%{q.taxMode === 'aiu' ? ' s/ utilidad' : ''}</dt>
            <dd>{money(t.iva)}</dd>
            {t.travel > 0 && (
              <>
                <dt>Gastos de viaje (exentos)</dt>
                <dd>{money(t.travel)}</dd>
              </>
            )}
          </dl>
          <div className="grand">
            <span>TOTAL</span>
            <span>{money(t.total)}</span>
          </div>
        </section>
      </div>

      <div className="actions sticky">
        <button
          className="btn ghost del"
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
        <QuoteStatusSelect status={q.status} onChange={setStatus} />
        {dirty && <span className="muted">Cambios sin guardar</span>}
        <button className="btn" onClick={save} disabled={!dirty}>
          Guardar
        </button>
        <button className="btn primary" onClick={pdf} disabled={busy}>
          {busy ? 'Generando…' : <><Download aria-hidden /> Descargar PDF</>}
        </button>
      </div>
    </div>
  );
}
