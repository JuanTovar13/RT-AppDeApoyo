# Firebase en RT Link

Los datos (catálogo, informes, cotizaciones, configuración y usuarios) viven en **Cloud Firestore**, y el acceso
se controla con **Firebase Authentication** (correo y contraseña). La configuración web del proyecto está en
`src/firebase.ts`; esos valores son públicos por diseño: lo que protege los datos son las reglas de
`firestore.rules` y el inicio de sesión.

## Puesta en marcha (una sola vez)

En la [consola de Firebase](https://console.firebase.google.com/project/rt-link-890dc):

1. **Authentication → Comenzar → Método de acceso → Correo electrónico/contraseña → Habilitar.**
2. **Firestore Database → Crear base de datos.** Ubicación sugerida: `southamerica-east1` (São Paulo) o
   `us-east1`. No se puede cambiar después. Empiece en *modo de producción*.
3. **Firestore Database → Reglas:** pegue el contenido de `firestore.rules` y pulse *Publicar*.
   **Cada vez que cambie `firestore.rules` hay que volver a publicarlas** (por ejemplo, para los tickets de servicio).
   (Con la CLI de Firebase también se puede: `npm run deploy:rules`, tras `npx firebase-tools login`.)
4. **Authentication → Configuración → Dominios autorizados:** agregue el dominio de Vercel
   (ej. `rt-link.vercel.app`) y su dominio propio si lo conectan.

### Primer usuario de oficina

Las cuentas nuevas quedan como **técnico inactivo** hasta que alguien de oficina las activa. Para el primero:

1. Abra la app y pulse **Crear una cuenta**. Verá la pantalla «Cuenta pendiente».
2. En la consola: **Firestore Database → Datos → `users` →** el documento con su correo. Cambie
   `role` a `oficina` y `active` a `true`.
3. La app se actualiza sola. Desde entonces, los demás usuarios se activan en **Configuración → Usuarios**.

### Subir los datos que ya tenían

Si en algún navegador usaron la versión anterior (sin nube), al entrar como oficina en **Configuración**
aparece el botón **Subir datos de este navegador**. También se puede importar un respaldo `.json`.
Si no hay datos previos, **Catálogo → Cargar catálogo de ejemplo** crea los precios de muestra.

## Roles

| | Técnico | Oficina |
| --- | --- | --- |
| Informes | Crea y edita los suyos mientras no estén cotizados | Todos |
| Cotizaciones, catálogo, configuración | — | Sí |
| Usuarios | — | Activa, desactiva y cambia roles |

## Sin señal

La app guarda una copia local. Un técnico puede llenar y enviar informes sin conexión: se sincronizan
solos al volver la señal. El **número** del informe (INF-AAAA-0001) se asigna cuando hay conexión, para que
nunca se repita entre dos técnicos. Generar cotizaciones sí necesita conexión.

## Colecciones

| Ruta | Contenido |
| --- | --- |
| `settings/main` | Datos de la empresa y valores por defecto |
| `meta/counters` | Últimos consecutivos usados (`report`, `quote`) |
| `catalog/{id}` | Ítems del catálogo con precio |
| `reports/{id}` | Informes de campo (`createdBy` = uid del técnico, `quoteId` si ya se cotizó) |
| `quotes/{id}` | Cotizaciones |
| `users/{uid}` | Perfil: nombre, correo, `role` (`tecnico`/`oficina`), `active` |

## Desarrollo con emuladores (sin tocar los datos reales)

Requiere Java instalado.

```bash
npm run emulators   # Auth y Firestore locales, con las reglas de firestore.rules
npm run dev:emu     # la app apuntando a los emuladores
```

En modo emulador el primer usuario se promueve igual, editando su documento en `users`; o con la API REST
del emulador de Firestore.
