// Nodo "Leer respuesta" (Code, Run Once for All Items).
// Toma el JSON que devolvió Gemini y vuelve a aplicar la regla de cuadrilla mínima.

const minimo = $('Preparar solicitud').first().json.minimo;
const candidato = $input.first().json.candidates?.[0];
const texto = (candidato?.content?.parts ?? []).map((p) => p.text ?? '').join('');
if (!texto) throw new Error(`Gemini no devolvió contenido${candidato?.finishReason ? ` (${candidato.finishReason})` : ''}.`);

const datos = JSON.parse(texto);
datos.dudas = Array.isArray(datos.dudas) ? datos.dudas : [];

const manoObra = Array.isArray(datos.manoObra) ? datos.manoObra : [];
const total = manoObra.reduce((acc, l) => acc + (Number(l.personas) || 0), 0);
if (manoObra.length && total < minimo) {
  manoObra[0].personas = (Number(manoObra[0].personas) || 0) + (minimo - total);
  datos.dudas.push(`Se completó la cuadrilla al mínimo de ${minimo} trabajadores por instalación.`);
}
datos.manoObra = manoObra;

return [{ json: datos }];
