# RT Link

App de RT Soluciones de Ingeniería para las **solicitudes de servicio** de los clientes (tickets y agenda de técnicos),
las **órdenes de servicio** que el técnico llena y el cliente firma en el sitio, y las **cotizaciones** que la
oficina arma desde esas órdenes con el catálogo de precios, en PDF con la imagen de RT.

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
   elige quién va (técnicos, o de la oficina quien tenga marcado «Hace visitas» en Configuración → Usuarios), la fecha, la hora y las indicaciones; la app avisa si esas personas ya tienen
   visitas ese día y si va menos personal del mínimo. Cada ticket recibe un consecutivo `TK-2026-0001`.
3. **El técnico** abre la app en **Mi agenda**: visitas atrasadas, de hoy, de mañana y próximas, con la dirección (botón
   *Cómo llegar* a Google Maps), *Llamar*, *WhatsApp*, el problema y las indicaciones. Avanza la visita con
   *Voy en camino → Llegué al sitio → Hacer orden de servicio*. La oficina ve cada cambio en el historial del ticket al instante.
4. **Avisos:** con **🔔 Activar avisos**, al técnico le llega una notificación *push* en el celular cuando la oficina le
   asigna una visita o le cambia la fecha, aunque tenga la app cerrada (al tocarla abre su agenda). En Android funciona
   desde Chrome; en iPhone hay que instalar la app primero (Safari → Compartir → *Agregar a inicio*, iOS 16.4 o
   superior) y activar los avisos desde ese ícono. Con la app abierta, la oficina también recibe un aviso cuando llega
   una solicitud. El menú muestra cuántas hay pendientes.

Las reglas de Firestore solo dejan al cliente crear solicitudes nuevas (sin ver ninguna); cada técnico ve únicamente
sus tickets y solo puede cambiar el estado y sus notas.

## Órdenes de servicio

Reemplazan el formulario de Jotform. El técnico la abre desde la visita (sale llena con los datos del ticket) o con
**+ Orden sin ticket**, y anota diagnóstico, trabajo realizado, equipos/materiales usados, estado final y, si hace falta,
**qué hay que cotizar**. Agrega hasta 8 fotos (se reducen a ~150 KB cada una) y le pasa el celular al cliente para que
firme con el dedo (la calificación ya no se pide en el sitio: va en la encuesta por correo). El técnico solo tiene **Guardar**: si la orden está
completa y firmada queda **Por revisar** (el ticket pasa a *Terminado* con el trabajo realizado y el enlace a la
orden); si le falta algo, queda en borrador. Puede corregirla mientras la oficina no la cierre, pero no la envía.

La oficina la ve en el panel y en *Por revisar*, completa lo que el técnico dejó por fuera y toca **Cerrar y enviar**:

- la orden queda cerrada (el técnico ya no la puede cambiar) con consecutivo `OS-2026-0001`;
- el PDF (datos, fotos y firma) llega por correo a **soporte@rtsoldeing.com**;
- si el cliente dejó su correo, le llega aparte el PDF con una **encuesta de satisfacción**: toca una de las cinco
  estrellas, puede dejar un comentario y la responde una sola vez, sin cuenta. Como la contesta con calma y sin el
  técnico al lado, refleja mejor su opinión que las estrellas en el sitio. La oficina ve la respuesta en la orden y
  en la columna *Encuesta* de la lista; nadie puede cambiarla.

Sin señal, el técnico guarda la orden en el celular y se sincroniza sola. Si el correo falla al cerrar, la oficina
la reenvía con **Enviar por correo** (la lista marca las órdenes *Sin enviar*). La oficina ve en **Órdenes → Por cotizar** las que piden cotización y con
**Crear cotización** abre una cotización con el cliente, la dirección y lo que hay que cotizar ya escritos.

Cada solicitud que llega por el formulario web también se envía por correo a **ingenieria@rtsoldeing.com**.
Los correos los envía el servidor (carpeta `api/`, funciones de Vercel); ver *Correos* en [FIREBASE.md](FIREBASE.md).

## Cotizaciones

1. **Origen**: una orden de servicio que pide cotización (**Crear cotización** en la orden; ya trae el cliente, su NIT,
   la dirección y lo que hay que cotizar) o **Cotizaciones → + Cotización manual**.
2. **Cotización**, con las secciones de las cotizaciones de RT: **1. Equipos** (lo que se suministra e
   instala), **2. Materiales eléctricos**, **3. Mano de obra** y **4. Gastos de viaje**. Los precios se llenan
   desde el catálogo; los ítems sin precio quedan resaltados y el botón 💾 guarda el precio en el catálogo.
   Si se escribe el **costo** de compra, el precio se calcula con el margen (40 % = costo ÷ 0,6).
3. **Cálculo** (formato RT): subtotal = equipos + materiales + mano de obra − descuento %; IVA 19 % sobre el
   subtotal; los gastos de viaje se suman al final, exentos de IVA. Sigue disponible el esquema **AIU**.
   El total siempre incluye todas las líneas: no hay rangos de suma que se queden cortos como en Excel.
4. **⬇ Descargar PDF**: numeración `275-DIC-2026`, ítems 1.1, 1.2…, totales por sección y notas importantes.

**Marcas (Dahua / Hikvision):** cada ítem del catálogo puede tener marca. La cotización tiene el campo
*Marca de equipos*: al elegir una, solo se sugieren sus productos y los genéricos (cable, tubería, mano de obra). Las listas de precios de los distribuidores se cargan desde **Catálogo → Importar lista
de precios** (Excel guardado como CSV): se actualizan las referencias que ya existen y se agregan las nuevas. Si la
lista está en dólares, se multiplica por la TRM.

Regla de seguridad: cada instalación lleva mínimo **2 trabajadores** (configurable en Configuración). El ticket avisa
si se asigna a menos personas.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `src/types.ts` | Modelos: catálogo, tickets, órdenes de servicio, cotización, configuración |
| `src/firebase.ts` | Conexión a Firebase (Auth + Firestore con caché sin conexión) |
| `src/auth.tsx` | Inicio de sesión, registro y perfil del usuario |
| `src/store.tsx` | Datos compartidos en Firestore; todas las pantallas leen y escriben por aquí |
| `firestore.rules` | Reglas de seguridad por rol (técnico / oficina) |
| `src/utils/calc.ts` | Cálculo de totales de la cotización |
| `src/utils/pdf.ts` | Generación del PDF (jsPDF + autotable) |
| `src/data/seed.ts` | Servicios, configuración por defecto y precios **de ejemplo** |
| `src/pages/*` | Pantallas |

## Limitaciones actuales

- Generar cotizaciones y numerar órdenes requiere conexión (las órdenes sí se pueden llenar sin señal).
- Los precios del catálogo son de ejemplo: ajústelos antes de cotizar.
