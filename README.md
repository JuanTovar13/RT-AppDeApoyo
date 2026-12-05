# RT Link

App de RT Soluciones de Ingeniería que sirve de puente entre los **informes de trabajo en sitio** y la **oficina de cotizaciones**.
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

## Flujo

1. **Informe de campo** (`Informes de campo → Nuevo`): datos del cliente, descripción, y
   las cantidades de materiales, equipos y mano de obra. Los ítems se eligen del catálogo
   (autocompletado) o se escriben libremente.
2. **Enviar a oficina** o **Guardar y generar cotización**.
3. **Cotización**: los precios se llenan desde el catálogo. Los ítems sin precio quedan
   resaltados; el botón 💾 guarda ese precio en el catálogo para la próxima vez.
4. **Cálculo**: costo directo = materiales + equipos + mano de obra, y luego
   - **AIU**: Administración + Imprevistos + Utilidad, con IVA solo sobre la utilidad, o
   - **IVA**: utilidad opcional + IVA sobre el subtotal.
5. **⬇ Descargar PDF**.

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
