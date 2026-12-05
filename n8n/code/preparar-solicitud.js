// Nodo "Preparar solicitud" (Code, Run Once for All Items).
// Arma la petición a Gemini con el texto del técnico, el catálogo y el formato de respuesta obligatorio.

// Modelo de Gemini. Si Google lo retira, cámbielo por el modelo "Flash" vigente que aparezca en https://aistudio.google.com
const MODEL = 'gemini-2.5-flash';

const body = $input.first().json.body ?? {};
const texto = String(body.texto ?? '').trim().slice(0, 8000);
if (!texto) throw new Error('El texto del informe llegó vacío.');

const minimo = Math.max(1, Number(body.minimoTrabajadores) || 2);
const tipos = Array.isArray(body.tiposServicio) ? body.tiposServicio.map(String) : [];
const catalogo = body.catalogo ?? {};
const lista = (xs) =>
  (Array.isArray(xs) ? xs : []).map((x) => `- ${x.nombre} (unidad: ${x.unidad})`).join('\n') || '(sin ítems)';

const instrucciones = `Eres el asistente de RT Soluciones de Ingeniería, empresa colombiana de instalaciones eléctricas, montajes, certificaciones RETIE, seguridad electrónica, alarmas y sistemas solares.
Recibes la descripción informal que un técnico hizo en sitio (puede venir dictada, con errores o abreviaturas) y extraes los datos para el informe de campo.

Reglas:
1. Extrae solo lo que el texto dice o implica con claridad. No inventes materiales, equipos ni cantidades. Si falta una cantidad, incluye el ítem con cantidad 1 y agrega una pregunta en "dudas".
2. Si un ítem corresponde a uno del catálogo, escribe en "descripcion" el nombre EXACTO del catálogo y usa su unidad. Si no está en el catálogo, escribe una descripción técnica corta y la unidad que corresponda (und, m, día, etc.).
3. Convierte la cantidad a la unidad del catálogo cuando sea directo (ej.: "un rollo de 100 metros" de un cable que se cobra por m → 100).
4. "equipos" son los equipos que RT suministra e instala al cliente (cámaras, grabadores DVR/NVR, discos duros, switches, barreras y mástiles, paneles solares, sirenas, controles de acceso). "materiales" son los materiales eléctricos y de instalación (cable, tubería, cajas, breakers, conectores, chazos). Las herramientas propias (escaleras, taladros) no se incluyen.
5. "manoObra": una línea por cargo, con número de personas, duración y unidad ("hora" o "día"). Por seguridad (trabajo en alturas y riesgo eléctrico) RT nunca envía menos de ${minimo} trabajadores a una instalación: si el texto menciona menos, completa hasta ${minimo} y anótalo en "dudas". Si el texto no menciona personal ni duración, deja la lista vacía y pregunta en "dudas".
6. Datos del cliente (cliente, nit, contacto, telefono, direccion, ciudad): solo si aparecen; si no, cadena vacía.
7. "tipoServicio": el que mejor corresponda de la lista permitida.
8. "descripcion": redacta en tono formal, en 1 a 3 frases, el trabajo requerido; irá en la cotización al cliente. "observaciones": hallazgos o condiciones del sitio para uso interno; cadena vacía si no hay.
9. "dudas": preguntas breves sobre lo ambiguo o faltante. Nunca incluyas precios ni valores en pesos.

Catálogo de MATERIALES ELÉCTRICOS:
${lista(catalogo.materiales)}

Catálogo de EQUIPOS:
${lista(catalogo.equipos)}

Catálogo de MANO DE OBRA (cargos):
${lista(catalogo.manoObra)}`;

const linea = {
  type: 'OBJECT',
  properties: { descripcion: { type: 'STRING' }, unidad: { type: 'STRING' }, cantidad: { type: 'NUMBER' } },
  required: ['descripcion', 'unidad', 'cantidad'],
};
const texto_ = { type: 'STRING' };

const schema = {
  type: 'OBJECT',
  properties: {
    cliente: texto_,
    nit: texto_,
    contacto: texto_,
    telefono: texto_,
    direccion: texto_,
    ciudad: texto_,
    tipoServicio: tipos.length ? { type: 'STRING', enum: tipos } : texto_,
    descripcion: texto_,
    observaciones: texto_,
    materiales: { type: 'ARRAY', items: linea },
    equipos: { type: 'ARRAY', items: linea },
    manoObra: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          cargo: { type: 'STRING' },
          personas: { type: 'INTEGER' },
          duracion: { type: 'NUMBER' },
          unidad: { type: 'STRING', enum: ['hora', 'día'] },
        },
        required: ['cargo', 'personas', 'duracion', 'unidad'],
      },
    },
    dudas: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['cliente', 'nit', 'contacto', 'telefono', 'direccion', 'ciudad', 'tipoServicio', 'descripcion', 'observaciones', 'materiales', 'equipos', 'manoObra', 'dudas'],
};

return [
  {
    json: {
      model: MODEL,
      minimo,
      geminiBody: {
        systemInstruction: { parts: [{ text: instrucciones }] },
        contents: [{ role: 'user', parts: [{ text: texto }] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: schema },
      },
    },
  },
];
