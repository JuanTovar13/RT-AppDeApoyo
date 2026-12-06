# RT Link

App de RT Soluciones de Ingeniería para las **solicitudes de servicio** de los clientes (tickets y agenda de técnicos)
y el paso de los **informes de trabajo en sitio** a las **cotizaciones**.
El técnico registra lo que se necesita (materiales, equipos, mano de obra) y la oficina
convierte el informe en una cotización con un clic: los costos se calculan con el
catálogo de precios y el resultado se descarga en PDF con la imagen de RT.

## Uso

```bash
npm install
npm run dev      # desarrollo en http://localhost:5173
npm run build    # compilación para producción en /dist
```

Los datos y los usuarios están en Firebase (proyecto `rt-link-890dc`). La puesta en marcha, los roles
y el uso con emuladores están en [`FIREBASE.md`](FIREBASE.md). La app está publicada en Vercel.

## Tickets de servicio

1. **El cliente pide el servicio** en el formulario público `…/#/solicitud` (sin cuenta): datos, dirección, qué pasa y qué
   tan urgente es (*Urgente* = hoy, *Pronto* = 1–2 días, *Programar*). El enlace está en **Configuración** y en **Tickets**
   para compartirlo por WhatsApp Business, la web o un QR. Lo que llega por llamada se registra con **+ Registrar solicitud**.
2. **La oficina / el gerente** ve la bandeja **Tickets → Por asignar**, ordenada por urgencia y antigüedad. En cada ticket
   elige quién va (técnicos o él mismo), la fecha, la hora y las indicaciones; la app avisa si esas personas ya tienen
   visitas ese día y si va menos personal del mínimo. Cada ticket recibe un consecutivo `TK-2026-0001`.
3. **El técnico** abre la app en **Mi agenda**: visitas atrasadas, de hoy, de mañana y próximas, con la dirección (botón
   *Cómo llegar* a Google Maps), *Llamar*, *WhatsApp*, el problema y las indicaciones. Avanza la visita con
   *Voy en camino → Llegué al sitio → Hacer orden de servicio*. La oficina ve cada cambio en el historial del ticket al instante.
4. **Avisos:** con **🔔 Activar avisos**, el navegador avisa a la oficina cuando llega una solicitud y al técnico cuando le
   asignan una visita, mientras la app esté abierta. El menú muestra cuántas hay pendientes.

Las reglas de Firestore solo dejan al cliente crear solicitudes nuevas (sin ver ninguna); cada técnico ve únicamente
sus tickets y solo puede cambiar el estado y sus notas.

## Órdenes de servicio

Reemplazan el formulario de Jotform. El técnico la abre desde la visita (sale llena con los datos del ticket) o con
**+ Orden sin ticket**, y anota diagnóstico, trabajo realizado, equipos/materiales usados, estado final y, si hace falta,
**qué hay que cotizar**. Agrega hasta 8 fotos (se reducen a ~150 KB cada una) y le pasa el celular al cliente para que
califique con estrellas y firme con el dedo. Al tocar **Cerrar y enviar**:

- la orden queda cerrada (el técnico ya no la puede cambiar) con consecutivo `OS-2026-0001`;
- el ticket pasa a *Terminado* con el trabajo realizado y el enlace a la orden;
- el PDF (datos, fotos, calificación y firma) llega por correo a **soporte@rtsoldeing.com**, con copia al cliente si dejó su correo.

Sin señal, la orden se guarda en el celular y se sincroniza sola; el correo se envía después con **Enviar por correo**
(la lista marca las órdenes *Sin enviar*). La oficina ve en **Órdenes → Por cotizar** las que piden cotización y con
**Crear cotización** abre una cotización con el cliente, la dirección y lo que hay que cotizar ya escritos.

Cada solicitud que llega por el formulario web también se envía por correo a **ingenieria@rtsoldeing.com**.
Los correos los envía el servidor (carpeta `api/`, funciones de Vercel); ver *Correos* en [FIREBASE.md](FIREBASE.md).

## Cotizaciones

1. **Informe de campo** (`Informes de campo → Nuevo`): datos del cliente, descripción, y
   las cantidades de equipos, materiales eléctricos y mano de obra. Los ítems se eligen del catálogo
   (autocompletado) o se escriben libremente.
2. **Enviar a oficina** o **Guardar y generar cotización**.
3. **Cotización**, con las secciones de las cotizaciones de RT: **1. Equipos** (lo que se suministra e
   instala), **2. Materiales eléctricos**, **3. Mano de obra** y **4. Gastos de viaje**. Los precios se llenan
   desde el catálogo; los ítems sin precio quedan resaltados y el botón 💾 guarda el precio en el catálogo.
   Si se escribe el **costo** de compra, el precio se calcula con el margen (40 % = costo ÷ 0,6).
4. **Cálculo** (formato RT): subtotal = equipos + materiales + mano de obra − descuento %; IVA 19 % sobre el
   subtotal; los gastos de viaje se suman al final, exentos de IVA. Sigue disponible el esquema **AIU**.
   El total siempre incluye todas las líneas: no hay rangos de suma que se queden cortos como en Excel.
5. **⬇ Descargar PDF**: numeración `275-DIC-2026`, ítems 1.1, 1.2…, totales por sección y notas importantes.

**Marcas (Dahua / Hikvision):** cada ítem del catálogo puede tener marca. El informe y la cotización tienen el campo
*Marca de equipos*: al elegir una, solo se sugieren sus productos y los genéricos (cable, tubería, mano de obra), y la
IA también se limita a ellos. Las listas de precios de los distribuidores se cargan desde **Catálogo → Importar lista
de precios** (Excel guardado como CSV): se actualizan las referencias que ya existen y se agregan las nuevas. Si la
lista está en dólares, se multiplica por la TRM.

Opcional: el técnico puede describir todo en un solo texto y la IA llena las listas del informe
(n8n + Gemini). Instrucciones en [`n8n/README.md`](n8n/README.md).

Regla de seguridad: cada instalación lleva mínimo **2 trabajadores** (configurable). El informe avisa
y ajusta al enviarse, y la cotización nunca sale con menos.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `src/types.ts` | Modelos: catálogo, informe, cotización, configuración |
| `src/firebase.ts` | Conexión a Firebase (Auth + Firestore con caché sin conexión) |
| `src/auth.tsx` | Inicio de sesión, registro y perfil del usuario |
| `src/store.tsx` | Datos compartidos en Firestore; todas las pantallas leen y escriben por aquí |
| `firestore.rules` | Reglas de seguridad por rol (técnico / oficina) |
| `src/utils/calc.ts` | Paso de informe a cotización y cálculo de totales |
| `src/utils/pdf.ts` | Generación del PDF (jsPDF + autotable) |
| `src/utils/ai.ts` | Llamada al webhook de n8n y mezcla de la respuesta de la IA con el informe |
| `n8n/` | Flujo de n8n con Gemini (JSON importable) y el código de sus nodos |
| `src/data/seed.ts` | Servicios, configuración por defecto y precios **de ejemplo** |
| `src/pages/*` | Pantallas |

## Limitaciones actuales

- Generar cotizaciones y numerar informes requiere conexión (los informes sí se pueden llenar sin señal).
- Los precios del catálogo son de ejemplo: ajústelos antes de cotizar.
