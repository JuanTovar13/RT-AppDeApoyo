# Asistente de IA: informe desde un solo texto (n8n + Gemini)

El técnico describe el trabajo en un solo texto (escrito o dictado con el micrófono del teclado) y pulsa
**✨ Interpretar y llenar**. La app envía el texto a n8n, n8n se lo pasa a Gemini y la respuesta llena las listas
del informe para que el técnico las revise.

```
App ──POST + X-RT-Token──▶ Webhook ─▶ Preparar solicitud ─▶ Gemini (HTTP) ─▶ Leer respuesta ─▶ Responder
```

- La IA **no pone precios**: solo identifica ítems, cantidades y personal. Los precios salen del catálogo.
- Se envían los nombres del catálogo (sin precios) para que la IA use los mismos nombres y la app los asocie.
- La regla de **mínimo de trabajadores por instalación** se aplica tres veces: en las instrucciones a la IA,
  en el nodo *Leer respuesta* y en la app.
- Nada pasa directo a la cotización: el resultado siempre queda en el formulario del informe para revisarlo.

## Puesta en marcha

1. **Clave de Gemini.** En [Google AI Studio](https://aistudio.google.com/apikey) cree una clave de API.
2. **Importar el flujo.** En n8n: *Workflows → Import from File* → `n8n/rt-interpretar-informe.json`.
3. **Credencial de Gemini.** En el nodo **Gemini** → *Credential* → *Create new* (tipo *Header Auth*):
   - Name: `x-goog-api-key`
   - Value: la clave de Gemini
4. **Credencial de la app.** En el nodo **Webhook** → *Credential for Header Auth* → *Create new*:
   - Name: `X-RT-Token`
   - Value: una contraseña larga inventada (este es el «token de acceso» de la app)
5. **Dominio permitido.** En el nodo **Webhook** → *Options → Allowed Origins (CORS)*, cambie `*` por la dirección
   donde se publique la app (ej. `https://app.rtsoldeing.com`). Mientras prueban en local puede dejar `*`.
6. **Activar** el flujo (interruptor *Active*) y copiar la **Production URL** del nodo Webhook.
7. **En la app:** *Configuración → Asistente de IA (n8n)*: pegue la URL y el token, y guarde.

## Modelo

El nodo **Preparar solicitud** define `const MODEL = 'gemini-2.5-flash'`. Si Google lo retira o publica uno más
nuevo, cambie ese nombre por el modelo *Flash* vigente que aparece en AI Studio.

**Plan gratuito:** Google puede usar lo que se envía para mejorar sus productos, y hay límites de llamadas por minuto
y por día. El texto del técnico puede incluir nombres, direcciones y teléfonos de clientes; si eso es un problema,
pidan a los técnicos que dicten solo la parte técnica o pasen al plan de pago.

## Modificar las instrucciones

El código de los nodos vive en `n8n/code/`. Después de editarlo, regenere el JSON e impórtelo de nuevo:

```bash
npm run n8n:build
```

(También se puede editar directamente en n8n, pero entonces el repositorio queda desactualizado.)

## Formato de respuesta

```json
{
  "cliente": "", "nit": "", "contacto": "", "telefono": "", "direccion": "", "ciudad": "",
  "tipoServicio": "Montajes eléctricos y mantenimiento",
  "descripcion": "Texto formal para la cotización",
  "observaciones": "Hallazgos internos",
  "materiales": [{ "descripcion": "Cable THHN #12 AWG", "unidad": "m", "cantidad": 120 }],
  "equipos":    [{ "descripcion": "Escalera dieléctrica 24 pasos", "unidad": "día", "cantidad": 3 }],
  "manoObra":   [{ "cargo": "Técnico electricista", "personas": 2, "duracion": 2, "unidad": "día" }],
  "dudas": ["¿El tablero es monofásico o trifásico?"]
}
```

La app no sobrescribe los datos generales que el técnico ya escribió, agrega las líneas a las existentes, convierte
días↔horas de mano de obra según la unidad del catálogo (jornada de 8 h) y avisa de los ítems que no están en el
catálogo o cuya unidad no coincide.
