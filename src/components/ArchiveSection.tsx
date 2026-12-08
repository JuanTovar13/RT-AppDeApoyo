import { useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { buildArchive, parseArchive, purge, selectOld } from '../utils/archive';
import { Download, Trash2 } from 'lucide-react';

const yearAgo = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  return d.toISOString().slice(0, 10);
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Configuración → Depurar documentos antiguos: 1) descargar el respaldo completo y guardarlo en el servidor de la empresa;
 * 2) borrar de la nube, eligiendo ese archivo (así se comprueba que quedó guardado y completo).
 */
export function ArchiveSection() {
  const { tickets, orders, quotes, surveys } = useStore();
  const [before, setBefore] = useState(yearAgo);
  const [busy, setBusy] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const sel = useMemo(() => selectOld(before, { tickets, orders, quotes, surveys }), [before, tickets, orders, quotes, surveys]);
  const total = sel.tickets.length + sel.orders.length + sel.quotes.length;

  const download = async () => {
    setBusy('Preparando…');
    try {
      const blob = await buildArchive(before, sel, (n, of) => setBusy(`Descargando fotos de las órdenes: ${n} de ${of}…`));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `rt-depuracion-antes-de-${before}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      alert(
        `Respaldo descargado (${(blob.size / 1024 / 1024).toFixed(1)} MB). Guárdelo en el servidor de la empresa.\n\n` +
          'Después, con el paso 2, elija ese mismo archivo para borrar estos documentos de la nube.',
      );
    } catch (e) {
      alert('No se pudo preparar el respaldo: ' + (e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const remove = async (f: File) => {
    setBusy('Revisando el archivo…');
    try {
      const file = parseArchive(await f.text());
      if (!file) return alert('Ese archivo no es un respaldo de depuración de RT Link.');
      if (file.before !== before)
        return alert(`Ese respaldo es de lo anterior al ${file.before}. Ponga esa misma fecha arriba o descargue uno nuevo con ${before}.`);
      if (
        !confirm(
          `Se borrarán de la nube ${plural(sel.tickets.length, 'ticket', 'tickets')}, ${plural(sel.orders.length, 'orden', 'órdenes')} con sus fotos, ` +
            `${plural(sel.quotes.length, 'cotización', 'cotizaciones')} y ${plural(sel.surveys.length, 'encuesta', 'encuestas')}.\n\n` +
            'Solo se borra lo que está completo en el archivo elegido. Para volver a editarlos: Importar respaldo con ese archivo. ¿Continuar?',
        )
      )
        return;
      setBusy('Borrando de la nube…');
      const r = await purge(sel, file);
      alert(
        `Listo: ${r.deleted} documentos y fotos borrados de la nube.` +
          (r.skipped.length
            ? `\n\nNo se borraron porque cambiaron después de descargar el respaldo o no están en el archivo: ${r.skipped.slice(0, 15).join(', ')}${r.skipped.length > 15 ? '…' : ''}. Descargue un respaldo nuevo para depurarlos.`
            : ''),
      );
    } catch (e) {
      alert('No se pudo depurar: ' + (e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="card">
      <h2>Depurar documentos antiguos</h2>
      <p className="muted">
        Para no llenar el espacio gratuito de la nube: se descarga un respaldo completo (con fotos y encuestas) para guardarlo en el
        servidor de la empresa, y luego se borra de la nube. Si después hay que corregir algo, «Importar respaldo» con ese archivo lo
        devuelve editable. Los consecutivos no se repiten.
      </p>
      <div className="grid">
        <label className="span2">
          Depurar lo cerrado antes del
          <input type="date" value={before} max={new Date().toISOString().slice(0, 10)} onChange={(e) => e.target.value && setBefore(e.target.value)} />
        </label>
      </div>
      <p>
        {total === 0 ? (
          <span className="muted">No hay documentos cerrados antes de esa fecha.</span>
        ) : (
          <>
            Se depurarían <strong>{plural(sel.tickets.length, 'ticket', 'tickets')}</strong>,{' '}
            <strong>{plural(sel.orders.length, 'orden de servicio', 'órdenes de servicio')}</strong> (con sus fotos),{' '}
            <strong>{plural(sel.quotes.length, 'cotización', 'cotizaciones')}</strong> y {plural(sel.surveys.length, 'encuesta', 'encuestas')}.
          </>
        )}
      </p>
      <p className="muted">
        Solo entran tickets terminados o cancelados y órdenes cerradas y enviadas (si piden cotización, que ya la tengan). Lo que esté
        enlazado a algo más reciente se queda hasta que eso también sea antiguo.
      </p>
      <div className="row">
        <button className="btn" disabled={!!busy || total === 0} onClick={download}>
          <Download aria-hidden /> 1. Descargar respaldo
        </button>
        <button className="btn danger" disabled={!!busy || total === 0} onClick={() => fileRef.current?.click()}>
          <Trash2 aria-hidden /> 2. Borrar de la nube…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void remove(f);
          }}
        />
        {busy && <span className="muted">{busy}</span>}
      </div>
    </section>
  );
}
