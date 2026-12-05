import { useRef, useState } from 'react';
import { useStore } from '../store';
import type { Settings } from '../types';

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

  const importBackup = async (file: File) => {
    if (!confirm('Esto reemplazará todos los datos actuales (catálogo, informes y cotizaciones). ¿Continuar?')) return;
    try {
      store.importData(await file.text());
      alert('Respaldo importado.');
      location.reload();
    } catch (e) {
      alert('No se pudo importar: ' + (e as Error).message);
    }
  };

  const saveButton = (
    <div className="actions">
      {saved && <span className="muted">✓ Guardado</span>}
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

      <section className="card">
        <h2>Empresa</h2>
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
        <h2>Valores por defecto de cotización</h2>
        <div className="grid">
          <label className="span2">
            Esquema de impuestos
            <select value={s.taxMode} onChange={(e) => set('taxMode', e.target.value as Settings['taxMode'])}>
              <option value="aiu">AIU (IVA sobre la utilidad)</option>
              <option value="iva">IVA sobre el total</option>
            </select>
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
          </label>
          <label className="span4">
            Condiciones comerciales por defecto
            <textarea rows={5} value={s.defaultConditions} onChange={(e) => set('defaultConditions', e.target.value)} />
          </label>
        </div>
        {saveButton}
      </section>

      <section className="card">
        <h2>Asistente de IA (n8n)</h2>
        <p className="muted">
          Permite que el técnico describa el trabajo en un solo texto y la IA llene las listas del informe. Requiere el flujo de n8n
          incluido en la carpeta <code>n8n/</code> del proyecto. Deje la URL vacía para ocultar la función.
        </p>
        <div className="grid">
          <label className="span4">
            URL del webhook
            <input
              type="url"
              placeholder="https://su-n8n.example.com/webhook/rt-interpretar"
              value={s.aiWebhookUrl}
              onChange={(e) => set('aiWebhookUrl', e.target.value.trim())}
            />
          </label>
          <label className="span2">
            Token de acceso
            <input type="password" autoComplete="off" value={s.aiWebhookToken} onChange={(e) => set('aiWebhookToken', e.target.value.trim())} />
          </label>
        </div>
        {saveButton}
      </section>

      <section className="card">
        <h2>Respaldo de datos</h2>
        <p className="muted">
          Por ahora los datos se guardan en este navegador. Descargue un respaldo periódicamente o úselo para pasar los datos a otro
          equipo.
        </p>
        <div className="row">
          <button className="btn" onClick={exportBackup}>
            ⬇ Exportar respaldo (.json)
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            ⬆ Importar respaldo
          </button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])} />
        </div>
      </section>
    </div>
  );
}
