import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store';
import type { LaborLine, ReportLine, WorkReport } from '../types';
import { today, uid } from '../utils/format';
import { SERVICE_TYPES } from '../data/seed';
import { CatalogInput } from '../components/CatalogInput';
import { StatusBadge } from '../components/StatusBadge';

const emptyLine = (unit = 'und'): ReportLine => ({ id: uid(), description: '', unit, quantity: 1 });
const emptyLabor = (): LaborLine => ({ id: uid(), role: '', unit: 'hora', workers: 1, duration: 8 });

export function ReportForm() {
  const { id } = useParams();
  const store = useStore();
  const navigate = useNavigate();
  const existing = store.reports.find((r) => r.id === id);

  const [r, setR] = useState<WorkReport>(
    () =>
      existing ?? {
        id: uid(),
        number: store.nextReportNumber(),
        date: today(),
        client: '',
        clientNit: '',
        contact: '',
        phone: '',
        address: '',
        city: '',
        technician: '',
        serviceType: SERVICE_TYPES[0],
        description: '',
        observations: '',
        materials: [emptyLine()],
        equipment: [emptyLine('día')],
        labor: [emptyLabor()],
        status: 'borrador',
        createdAt: new Date().toISOString(),
      },
  );

  if (id && !existing) return <p>Informe no encontrado.</p>;

  const set = <K extends keyof WorkReport>(k: K, v: WorkReport[K]) => setR((p) => ({ ...p, [k]: v }));
  const locked = r.status === 'cotizado';

  const save = (status: WorkReport['status']) => {
    if (!r.client.trim()) return alert('Indique el cliente.');
    store.upsertReport({ ...r, status });
    return true;
  };

  const updateLine = (key: 'materials' | 'equipment', lineId: string, patch: Partial<ReportLine>) =>
    set(key, r[key].map((l) => (l.id === lineId ? { ...l, ...patch } : l)));

  const updateLabor = (lineId: string, patch: Partial<LaborLine>) =>
    set('labor', r.labor.map((l) => (l.id === lineId ? { ...l, ...patch } : l)));

  const linesTable = (key: 'materials' | 'equipment', kind: 'material' | 'equipo', defaultUnit: string) => (
    <table className="table edit">
      <thead>
        <tr>
          <th>Descripción {kind === 'material' ? 'del material' : 'del equipo / herramienta'}</th>
          <th style={{ width: 90 }}>Unidad</th>
          <th style={{ width: 100 }}>{kind === 'equipo' ? 'Cant. (tiempo)' : 'Cantidad'}</th>
          <th style={{ width: 40 }} />
        </tr>
      </thead>
      <tbody>
        {r[key].map((l) => (
          <tr key={l.id}>
            <td className="c-full c-pad1">
              <CatalogInput
                kind={kind}
                value={l.description}
                placeholder="Escriba o elija del catálogo"
                onChange={(text, item) => updateLine(key, l.id, { description: text, catalogId: item?.id, ...(item ? { unit: item.unit } : {}) })}
              />
            </td>
            <td data-label="Unidad">
              <input value={l.unit} onChange={(e) => updateLine(key, l.id, { unit: e.target.value })} />
            </td>
            <td data-label={kind === 'equipo' ? 'Cant. (tiempo)' : 'Cantidad'}>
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
            Informe {r.number} <StatusBadge status={r.status} />
          </h1>
          <p className="muted">Lo diligencia el técnico en sitio. Las cantidades se trasladan a la cotización sin volver a digitarlas.</p>
        </div>
      </header>

      {locked && (
        <div className="alert">Este informe ya fue cotizado. Los cambios aquí no modifican la cotización generada.</div>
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
        <h2>Materiales</h2>
        {linesTable('materials', 'material', 'und')}
      </section>

      <section className="card">
        <h2>Equipos y herramientas</h2>
        {linesTable('equipment', 'equipo', 'día')}
      </section>

      <section className="card">
        <h2>Mano de obra</h2>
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
                <button className="btn sm" onClick={() => set('labor', [...r.labor, emptyLabor()])}>
                  + Agregar
                </button>
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      <div className="actions sticky">
        <button className="btn" onClick={() => navigate('/informes')}>
          Cancelar
        </button>
        <button className="btn" onClick={() => save(locked ? 'cotizado' : 'borrador') && navigate('/informes')}>
          Guardar {locked ? '' : 'borrador'}
        </button>
        {!locked && (
          <>
            <button className="btn dark" onClick={() => save('enviado') && navigate('/informes')}>
              Enviar a oficina
            </button>
            <button
              className="btn primary"
              onClick={() => {
                if (!save('enviado')) return;
                // el informe se guarda primero; la cotización se crea en el siguiente ciclo
                setTimeout(() => navigate(`/informes/${r.id}/cotizar`), 0);
              }}
            >
              Guardar y generar cotización →
            </button>
          </>
        )}
      </div>
    </div>
  );
}
