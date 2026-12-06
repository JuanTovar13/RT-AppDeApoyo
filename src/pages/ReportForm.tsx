import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store';
import type { LaborLine, ReportLine, WorkReport } from '../types';
import { today, uid } from '../utils/format';
import { BRANDS, SERVICE_TYPES } from '../data/seed';
import { CatalogInput } from '../components/CatalogInput';
import { StatusBadge } from '../components/StatusBadge';
import { catalogForBrand, crewSize, enforceMinCrew } from '../utils/calc';
import { applyAiResult, interpretText } from '../utils/ai';

const emptyLine = (unit = 'und'): ReportLine => ({ id: uid(), description: '', unit, quantity: 1 });
const emptyLabor = (workers = 2): LaborLine => ({ id: uid(), role: '', unit: 'hora', workers, duration: 8 });

export function ReportForm() {
  const { id } = useParams();
  const store = useStore();
  const navigate = useNavigate();
  const existing = store.reports.find((r) => r.id === id);
  const minCrew = store.settings.minCrew ?? 2;

  const [r, setR] = useState<WorkReport>(
    () =>
      existing ?? {
        id: uid(),
        number: '',
        date: today(),
        client: '',
        clientNit: '',
        contact: '',
        phone: '',
        address: '',
        city: '',
        technician: store.isOffice ? '' : store.profile.name,
        serviceType: SERVICE_TYPES[0],
        description: '',
        observations: '',
        materials: [emptyLine()],
        equipment: [emptyLine()],
        labor: [emptyLabor(minCrew)],
        status: 'borrador',
        createdAt: new Date().toISOString(),
      },
  );

  const [aiText, setAiText] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState<{ ok: boolean; text: string; notes: string[] } | null>(null);

  if (id && !existing) return <p>Informe no encontrado.</p>;

  const set = <K extends keyof WorkReport>(k: K, v: WorkReport[K]) => setR((p) => ({ ...p, [k]: v }));
  const locked = r.status === 'cotizado';
  // el técnico solo modifica sus propios informes y no los cotizados
  const canSave = store.isOffice || (!locked && (!existing || existing.createdBy === store.profile.uid));
  const number = existing?.number || r.number;

  // equipos elegidos de otra marca (p. ej. se cambió la marca del proyecto después)
  const otherBrand = r.brand
    ? [...r.materials, ...r.equipment]
        .map((l) => store.catalog.find((c) => c.id === l.catalogId))
        .filter((c) => c?.brand && c.brand !== r.brand)
        .map((c) => c!.name)
    : [];

  const crew = crewSize(r.labor);
  const crewShort = crew > 0 && crew < minCrew;

  const [saving, setSaving] = useState(false);

  const save = async (status: WorkReport['status']) => {
    if (!r.client.trim()) {
      alert('Indique el cliente.');
      return false;
    }
    let labor = r.labor;
    if (status === 'enviado' && crewShort) {
      const ok = confirm(
        `La mano de obra suma ${crew} trabajador${crew === 1 ? '' : 'es'}. Por seguridad (alturas / riesgo eléctrico) cada instalación lleva mínimo ${minCrew}.

¿Ajustar a ${minCrew} y continuar?`,
      );
      if (!ok) return false;
      labor = enforceMinCrew(labor, minCrew);
    }
    setSaving(true);
    const ok = await store.upsertReport({ ...r, labor, status });
    setSaving(false);
    return ok;
  };

  const interpret = async () => {
    if (!aiText.trim()) return;
    setAiBusy(true);
    setAiMsg(null);
    try {
      const scoped = catalogForBrand(store.catalog, r.brand);
      const ai = await interpretText(aiText, store.settings, scoped);
      const { report, notes, added } = applyAiResult(r, ai, scoped, minCrew);
      setR(report);
      const total = added.materiales + added.equipos + added.manoObra;
      setAiMsg({
        ok: total > 0,
        text: total
          ? `Se agregaron ${added.materiales} material(es), ${added.equipos} equipo(s) y ${added.manoObra} línea(s) de mano de obra. Revise todo antes de enviar.`
          : 'El asistente no encontró materiales, equipos ni mano de obra en el texto.',
        notes,
      });
    } catch (e) {
      setAiMsg({ ok: false, text: (e as Error).message, notes: [] });
    } finally {
      setAiBusy(false);
    }
  };

  const updateLine = (key: 'materials' | 'equipment', lineId: string, patch: Partial<ReportLine>) =>
    set(key, r[key].map((l) => (l.id === lineId ? { ...l, ...patch } : l)));

  const updateLabor = (lineId: string, patch: Partial<LaborLine>) =>
    set('labor', r.labor.map((l) => (l.id === lineId ? { ...l, ...patch } : l)));

  const linesTable = (key: 'materials' | 'equipment', kind: 'material' | 'equipo', defaultUnit: string) => (
    <table className="table edit">
      <thead>
        <tr>
          <th>Descripción {kind === 'material' ? 'del material' : 'del equipo'}</th>
          <th style={{ width: 90 }}>Unidad</th>
          <th style={{ width: 100 }}>Cantidad</th>
          <th style={{ width: 40 }} />
        </tr>
      </thead>
      <tbody>
        {r[key].map((l) => (
          <tr key={l.id}>
            <td className="c-full c-pad1">
              <CatalogInput
                kind={kind}
                brand={r.brand}
                value={l.description}
                placeholder="Escriba o elija del catálogo"
                onChange={(text, item) => updateLine(key, l.id, { description: text, catalogId: item?.id, ...(item ? { unit: item.unit } : {}) })}
              />
            </td>
            <td data-label="Unidad">
              <input value={l.unit} onChange={(e) => updateLine(key, l.id, { unit: e.target.value })} />
            </td>
            <td data-label="Cantidad">
              <input type="number" min={0} step="any" value={l.quantity} onChange={(e) => updateLine(key, l.id, { quantity: +e.target.value })} />
            </td>
            <td className="c-del">
              <button className="btn ghost sm" title="Quitar" onClick={() => set(key, r[key].filter((x) => x.id !== l.id))}>
                ✕
              </button>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={4}>
            <button className="btn sm" onClick={() => set(key, [...r[key], emptyLine(defaultUnit)])}>
              + Agregar
            </button>
          </td>
        </tr>
      </tfoot>
    </table>
  );

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>
            Informe {number || (existing ? '(numeración pendiente)' : 'nuevo')} <StatusBadge status={r.status} />
          </h1>
          <p className="muted">Lo diligencia el técnico en sitio. Las cantidades se trasladan a la cotización sin volver a digitarlas.</p>
        </div>
      </header>

      {locked && (
        <div className="alert">
          Este informe ya fue cotizado.{' '}
          {store.isOffice ? 'Los cambios aquí no modifican la cotización generada.' : 'Solo la oficina puede modificarlo.'}
        </div>
      )}
      {!locked && !canSave && <div className="alert">Este informe es de otro técnico: puede consultarlo pero no modificarlo.</div>}
      {existing && !number && (
        <div className="alert info">El número del informe se asignará automáticamente cuando haya conexión a internet.</div>
      )}

      {!locked && canSave && (
        <section className="card ai-box">
          <h2>Describir el trabajo con IA</h2>
          {store.settings.aiWebhookUrl ? (
            <>
              <p className="muted">
                Escriba o dicte en un solo texto lo que vio en sitio: cliente, trabajos, materiales con cantidades, equipos y personal. El
                asistente llena las listas de abajo para que las revise.
              </p>
              <textarea
                rows={5}
                value={aiText}
                disabled={aiBusy}
                placeholder="Ej.: Edificio Ejemplo, Bogotá, administradora Ana. Cambiar el disco del grabador por uno de 4 TB e instalar 2 cámaras domo Hikvision. 30 m de cable UTP y 4 conectores. Técnico y ayudante, 1 día."
                onChange={(e) => setAiText(e.target.value)}
              />
              <div className="row">
                <button className="btn dark" disabled={aiBusy || !aiText.trim()} onClick={interpret}>
                  {aiBusy ? 'Interpretando…' : '✨ Interpretar y llenar'}
                </button>
              </div>
              {aiMsg && (
                <div className={aiMsg.ok ? 'alert info' : 'alert'}>
                  <p>{aiMsg.text}</p>
                  {aiMsg.notes.length > 0 && (
                    <ul>
                      {aiMsg.notes.map((n, i) => (
                        <li key={i}>{n}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="muted">
              Para llenar el informe desde un solo texto, configure el asistente en <Link to="/configuracion">Configuración</Link>.
            </p>
          )}
        </section>
      )}

      <section className="card">
        <h2>Datos generales</h2>
        <div className="grid">
          <label>
            Fecha de visita
            <input type="date" value={r.date} onChange={(e) => set('date', e.target.value)} />
          </label>
          <label>
            Técnico responsable
            <input value={r.technician} onChange={(e) => set('technician', e.target.value)} />
          </label>
          <label className="span2">
            Tipo de servicio
            <select value={r.serviceType} onChange={(e) => set('serviceType', e.target.value)}>
              {SERVICE_TYPES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Marca de equipos
            <select value={r.brand ?? ''} onChange={(e) => set('brand', e.target.value || undefined)}>
              <option value="">Todas</option>
              {BRANDS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          <label className="span2">
            Cliente *
            <input value={r.client} onChange={(e) => set('client', e.target.value)} />
          </label>
          <label>
            NIT / CC
            <input value={r.clientNit} onChange={(e) => set('clientNit', e.target.value)} />
          </label>
          <label>
            Contacto
            <input value={r.contact} onChange={(e) => set('contact', e.target.value)} />
          </label>
          <label>
            Teléfono
            <input value={r.phone} onChange={(e) => set('phone', e.target.value)} />
          </label>
          <label>
            Ciudad
            <input value={r.city} onChange={(e) => set('city', e.target.value)} />
          </label>
          <label className="span2">
            Dirección del sitio
            <input value={r.address} onChange={(e) => set('address', e.target.value)} />
          </label>
          <label className="span4">
            Descripción del trabajo requerido
            <textarea rows={4} value={r.description} onChange={(e) => set('description', e.target.value)} />
          </label>
          <label className="span4">
            Observaciones / hallazgos en sitio (uso interno)
            <textarea rows={3} value={r.observations} onChange={(e) => set('observations', e.target.value)} />
          </label>
        </div>
      </section>

      <section className="card">
        <h2>Equipos</h2>
        <p className="muted">Lo que se suministra e instala: cámaras, grabadores, discos, barreras, paneles…</p>
        {otherBrand.length > 0 && (
          <div className="alert">
            <p>El proyecto es {r.brand}, pero hay ítems de otra marca:</p>
            <ul>
              {otherBrand.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}
        {linesTable('equipment', 'equipo', 'und')}
      </section>

      <section className="card">
        <h2>Materiales eléctricos</h2>
        {linesTable('materials', 'material', 'und')}
      </section>

      <section className="card">
        <h2>Mano de obra</h2>
        {crewShort && (
          <div className="alert">
            Hay {crew} trabajador{crew === 1 ? '' : 'es'} y cada instalación lleva mínimo {minCrew} (trabajo en alturas / riesgo eléctrico). Al enviar el informe se ajustará.
          </div>
        )}
        <table className="table edit">
          <thead>
            <tr>
              <th>Cargo</th>
              <th style={{ width: 100 }}>Personas</th>
              <th style={{ width: 110 }}>Duración</th>
              <th style={{ width: 110 }}>Unidad</th>
              <th style={{ width: 40 }} />
            </tr>
          </thead>
          <tbody>
            {r.labor.map((l) => (
              <tr key={l.id}>
                <td className="c-full c-pad1">
                  <CatalogInput
                    kind="manoObra"
                    brand={r.brand}
                    value={l.role}
                    placeholder="Ej. Técnico electricista"
                    onChange={(text, item) => updateLabor(l.id, { role: text, catalogId: item?.id, ...(item ? { unit: item.unit } : {}) })}
                  />
                </td>
                <td data-label="Personas">
                  <input type="number" min={0} value={l.workers} onChange={(e) => updateLabor(l.id, { workers: +e.target.value })} />
                </td>
                <td data-label="Duración">
                  <input type="number" min={0} step="any" value={l.duration} onChange={(e) => updateLabor(l.id, { duration: +e.target.value })} />
                </td>
                <td data-label="Unidad">
                  <select value={l.unit} onChange={(e) => updateLabor(l.id, { unit: e.target.value })}>
                    <option value="hora">hora</option>
                    <option value="día">día</option>
                  </select>
                </td>
                <td className="c-del">
                  <button className="btn ghost sm" title="Quitar" onClick={() => set('labor', r.labor.filter((x) => x.id !== l.id))}>
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5}>
                <button className="btn sm" onClick={() => set('labor', [...r.labor, emptyLabor(r.labor.some((l) => l.workers > 0) ? 1 : minCrew)])}>
                  + Agregar
                </button>
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      <div className="actions sticky">
        <button className="btn" onClick={() => navigate('/informes')}>
          {canSave ? 'Cancelar' : '← Volver'}
        </button>
        {canSave && (
          <button className="btn" disabled={saving} onClick={async () => (await save(locked ? 'cotizado' : 'borrador')) && navigate('/informes')}>
            Guardar {locked ? '' : 'borrador'}
          </button>
        )}
        {canSave && !locked && (
          <button className="btn dark" disabled={saving} onClick={async () => (await save('enviado')) && navigate('/informes')}>
            {saving ? 'Guardando…' : 'Enviar a oficina'}
          </button>
        )}
        {store.isOffice && !locked && (
          <button
            className="btn primary"
            disabled={saving}
            onClick={async () => (await save('enviado')) && navigate(`/informes/${r.id}/cotizar`)}
          >
            Guardar y generar cotización →
          </button>
        )}
      </div>
    </div>
  );
}
