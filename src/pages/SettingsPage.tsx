import { useRef, useState } from 'react';
import { useStore } from '../store';
import { quoteNumber } from '../utils/format';
import type { Settings, UserProfile } from '../types';
import { ShareFormLink } from '../components/TicketTools';
import { ArchiveSection } from '../components/ArchiveSection';
import { StorageMeter } from '../components/StorageMeter';
import { parseArchive, restoreArchive } from '../utils/archive';
import { isOpen } from '../utils/tickets';
import { Check, Download, Upload } from 'lucide-react';

export function SettingsPage() {
  const store = useStore();
  const [s, setS] = useState<Settings>(store.settings);
  const [saved, setSaved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setS((p) => ({ ...p, [k]: v }));
    setSaved(false);
  };

  const exportBackup = () => {
    const blob = new Blob([store.exportData()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `rt-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const [importing, setImporting] = useState(false);
  const legacy = store.legacyData();

  const runImport = async (json: string) => {
    setImporting(true);
    try {
      await store.importData(json);
      return true;
    } catch (e) {
      alert('No se pudo importar: ' + (e as Error).message);
      return false;
    } finally {
      setImporting(false);
    }
  };

  const importBackup = async (file: File) => {
    const text = await file.text();
    // archivo de depuración: vuelven a la nube esos documentos, con fotos, y quedan editables
    const archive = parseArchive(text);
    if (archive) {
      const n = archive.tickets.length + archive.orders.length + archive.quotes.length;
      if (!confirm(`Este es un respaldo de depuración (lo anterior al ${archive.before}) con ${n} documentos. Volverán a la nube y quedarán editables. ¿Continuar?`))
        return;
      setImporting(true);
      try {
        const r = await restoreArchive(archive);
        alert(
          `Listo: ${archive.tickets.length} tickets, ${archive.orders.length} órdenes y ${archive.quotes.length} cotizaciones de nuevo en la nube.` +
            (r.answeredSurveys ? ` Las ${r.answeredSurveys} encuestas respondidas quedan como copia dentro de cada orden.` : ''),
        );
      } catch (e) {
        alert('No se pudo importar: ' + (e as Error).message);
      } finally {
        setImporting(false);
      }
      return;
    }
    if (!confirm('Se agregarán a la nube el catálogo, las cotizaciones, los tickets y las órdenes del respaldo. Los que tengan el mismo identificador se reemplazarán. ¿Continuar?')) return;
    if (await runImport(text)) alert('Respaldo importado. La configuración de la empresa también se actualizó; revísela.');
  };

  const uploadLegacy = async () => {
    if (!legacy || !confirm('Se subirán a la nube el catálogo y las cotizaciones guardados en este navegador. ¿Continuar?')) return;
    if (await runImport(legacy)) {
      store.markLegacyImported();
      alert('Datos subidos. Ya están disponibles para todos los usuarios.');
      location.reload();
    }
  };

  const saveButton = (
    <div className="actions">
      {saved && <span className="muted"><Check aria-hidden /> Guardado</span>}
      <button
        className="btn primary"
        onClick={() => {
          store.saveSettings(s);
          setSaved(true);
        }}
      >
        Guardar configuración
      </button>
    </div>
  );

  return (
    <div>
      <header className="page-head">
        <div>
          <h1>Configuración</h1>
          <p className="muted">Datos de la empresa que aparecen en el PDF y valores por defecto de las nuevas cotizaciones.</p>
        </div>
      </header>

      {legacy && (
        <div className="alert info">
          <p>
            Este navegador tiene datos de la versión anterior de la app (guardados solo aquí). Súbalos a la nube para que los vean todos
            los usuarios.
          </p>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn primary sm" disabled={importing} onClick={uploadLegacy}>
              {importing ? 'Subiendo…' : 'Subir datos de este navegador'}
            </button>
          </div>
        </div>
      )}

      <UsersSection />

      <section className="card">
        <h2>Empresa</h2>
        <p className="muted">
          La dirección, la ciudad y el teléfono son los de la sede principal: salen en el encabezado de cotizaciones y órdenes. Si
          tienen otra sede, escríbala abajo: el pie de cada hoja del PDF muestra las dos.
        </p>
        <div className="grid">
          <label className="span2">
            Razón social
            <input value={s.companyName} onChange={(e) => set('companyName', e.target.value)} />
          </label>
          <label>
            NIT
            <input value={s.nit} onChange={(e) => set('nit', e.target.value)} />
          </label>
          <label>
            Teléfono
            <input value={s.phone} onChange={(e) => set('phone', e.target.value)} />
          </label>
          <label className="span2">
            Dirección
            <input value={s.address} onChange={(e) => set('address', e.target.value)} />
          </label>
          <label>
            Ciudad
            <input value={s.city} onChange={(e) => set('city', e.target.value)} />
          </label>
          <label className="span2">
            Dirección segunda sede
            <input value={s.address2 ?? ''} onChange={(e) => set('address2', e.target.value)} placeholder="Opcional" />
          </label>
          <label>
            Ciudad segunda sede
            <input value={s.city2 ?? ''} onChange={(e) => set('city2', e.target.value)} />
          </label>
          <label>
            Teléfono segunda sede
            <input value={s.phone2 ?? ''} onChange={(e) => set('phone2', e.target.value)} />
          </label>
          <label>
            Correo
            <input value={s.email} onChange={(e) => set('email', e.target.value)} />
          </label>
          <label>
            Sitio web
            <input value={s.website} onChange={(e) => set('website', e.target.value)} />
          </label>
        </div>
      </section>

      <section className="card">
        <h2>Formulario de solicitudes de servicio</h2>
        <p className="muted">
          Los clientes piden servicio desde este enlace, sin crear cuenta. Compártalo por WhatsApp Business (respuesta automática o
          catálogo), en la página web, la firma del correo o un código QR. Muestra el nombre, el teléfono y el correo de la empresa
          guardados arriba.
        </p>
        <ShareFormLink />
      </section>

      <section className="card">
        <h2>Valores por defecto de cotización</h2>
        <div className="grid">
          <label className="span2">
            Esquema de impuestos
            <select value={s.taxMode} onChange={(e) => set('taxMode', e.target.value as Settings['taxMode'])}>
              <option value="iva">IVA sobre el subtotal (formato RT)</option>
              <option value="aiu">AIU (IVA sobre la utilidad)</option>
            </select>
          </label>
          <label>
            Descuento %
            <input type="number" min={0} max={100} step="any" value={s.discountPct ?? 0} onChange={(e) => set('discountPct', +e.target.value)} />
          </label>
          <label title="Precio = costo ÷ (1 − margen). 40 % equivale a costo ÷ 0,6.">
            Margen sobre costo %
            <input type="number" min={0} max={99} step="any" value={s.marginPct ?? 40} onChange={(e) => set('marginPct', +e.target.value)} />
          </label>
          <label>
            Validez (días)
            <input type="number" value={s.validityDays} onChange={(e) => set('validityDays', +e.target.value)} />
          </label>
          <label>
            Trabajadores mínimos por instalación
            <input type="number" min={1} value={s.minCrew} onChange={(e) => set('minCrew', Math.max(1, +e.target.value))} />
          </label>
          <label>
            IVA %
            <input type="number" step="any" value={s.ivaPct} onChange={(e) => set('ivaPct', +e.target.value)} />
          </label>
          <label>
            Administración %
            <input type="number" step="any" value={s.adminPct} onChange={(e) => set('adminPct', +e.target.value)} />
          </label>
          <label>
            Imprevistos %
            <input type="number" step="any" value={s.contingencyPct} onChange={(e) => set('contingencyPct', +e.target.value)} />
          </label>
          <label>
            Utilidad %
            <input type="number" step="any" value={s.profitPct} onChange={(e) => set('profitPct', +e.target.value)} />
          </label>
          <label>
            Próximo n.º de cotización
            <input type="number" min={1} value={s.nextQuoteNumber} onChange={(e) => set('nextQuoteNumber', +e.target.value)} />
            <small className="muted">Saldrá como {quoteNumber(s.nextQuoteNumber || 1)}</small>
          </label>
          <label className="span4">
            Notas importantes por defecto (una por línea)
            <textarea rows={5} value={s.defaultConditions} onChange={(e) => set('defaultConditions', e.target.value)} />
          </label>
        </div>
        {saveButton}
      </section>

      <section className="card">
        <h2>Respaldo de datos</h2>
        <p className="muted">
          Los datos están en la nube (Firebase). Descargue un respaldo de vez en cuando como copia de seguridad. «Importar respaldo»
          también recibe los archivos de la depuración de abajo, para volver a editar documentos antiguos.
        </p>
        <div className="row">
          <button className="btn" onClick={exportBackup}>
            <Download aria-hidden /> Exportar respaldo (.json)
          </button>
          <button className="btn" disabled={importing} onClick={() => fileRef.current?.click()}>
            <Upload aria-hidden /> Importar respaldo
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importBackup(f);
            }}
          />
        </div>
      </section>

      <StorageMeter />
      <ArchiveSection />
    </div>
  );
}

function UsersSection() {
  const { users, updateUser, deleteUser, tickets, profile } = useStore();
  const remove = (u: UserProfile) => {
    const open = tickets.filter((t) => isOpen(t) && t.assignedTo.includes(u.uid));
    if (open.length) {
      alert(
        `${u.name} tiene ${open.length === 1 ? 'un ticket abierto asignado' : `${open.length} tickets abiertos asignados`} (${open
          .map((t) => t.number || t.client)
          .join(', ')}). ${open.length === 1 ? 'Asígnelo a otra persona o ciérrelo' : 'Asígnelos a otra persona o ciérrelos'} antes de eliminarlo.`,
      );
      return;
    }
    if (
      confirm(
        `¿Eliminar a ${u.name} (${u.email})?

Deja de aparecer en la lista y no podrá entrar. Los tickets, órdenes y cotizaciones donde participó conservan su nombre. Si vuelve a trabajar con ustedes, al entrar con su correo aparecerá otra vez como «por activar».`,
      )
    )
      deleteUser(u.uid);
  };
  const pending = users.filter((u) => !u.active).length;
  return (
    <section className="card">
      <h2>Usuarios {pending > 0 && <span className="badge badge-enviado">{pending} por activar</span>}</h2>
      <p className="muted">
        Cada persona crea su cuenta desde la pantalla de inicio de sesión y aquí se activa. Los <strong>técnicos</strong> ven su agenda de
        visitas y llenan las órdenes de servicio; la <strong>oficina</strong> ve todo: cotizaciones, catálogo y configuración. A quien
        es de oficina pero también sale a trabajos (como el gerente), márquele <strong>Hace visitas</strong> para poder asignarle tickets.
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Correo</th>
            <th>Rol</th>
            <th>Hace visitas</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => {
            const me = u.uid === profile.uid;
            return (
              <tr key={u.uid}>
                <td className="c-title">
                  {u.name}
                  {me && <span className="muted"> (usted)</span>}
                </td>
                <td className="c-full" data-label="Correo">
                  {u.email}
                </td>
                <td data-label="Rol">
                  <select value={u.role} disabled={me} onChange={(e) => updateUser(u.uid, { role: e.target.value as UserProfile['role'] })}>
                    <option value="tecnico">Técnico</option>
                    <option value="oficina">Oficina</option>
                  </select>
                </td>
                <td data-label="Hace visitas">
                  {u.role === 'tecnico' ? (
                    <span className="muted">Sí</span>
                  ) : (
                    <label className="check" title="Se le pueden asignar tickets y le aparecen en su agenda">
                      <input type="checkbox" checked={!!u.fieldWork} onChange={(e) => updateUser(u.uid, { fieldWork: e.target.checked })} />
                      <span>{u.fieldWork ? 'Sí' : 'No'}</span>
                    </label>
                  )}
                </td>
                <td data-label="Estado">
                  {me ? (
                    <span className="badge badge-aprobada">Activo</span>
                  ) : (
                    <button
                      className={u.active ? 'btn sm' : 'btn primary sm'}
                      onClick={() =>
                        (u.active ? confirm(`¿Desactivar a ${u.name}? No podrá volver a entrar hasta que lo active de nuevo.`) : true) &&
                        updateUser(u.uid, { active: !u.active })
                      }
                    >
                      {u.active ? 'Desactivar' : 'Activar'}
                    </button>
                  )}
                  {!me && (
                    <button className="btn ghost sm del" onClick={() => remove(u)}>
                      Eliminar
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
