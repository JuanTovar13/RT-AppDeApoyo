# Firebase en RT Link

Los datos (catálogo, tickets, órdenes de servicio, cotizaciones, configuración y usuarios) viven en **Cloud Firestore**, y el acceso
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

## Correos (Vercel)

Los avisos por correo (solicitud nueva → ingeniería; orden de servicio cerrada por la oficina → soporte y cliente) los envían las funciones de
`api/` en Vercel. Sin esta configuración la app funciona igual, pero no salen correos (al enviar una orden dirá
«Falta configurar…»). En Vercel → el proyecto → **Settings → Environment Variables** agregue:

| Variable | Valor |
|---|---|
| `SMTP_HOST` / `SMTP_PORT` | Servidor de la cuenta que envía. Google Workspace o Gmail: `smtp.gmail.com` / `465`. |
| `SMTP_USER` / `SMTP_PASS` | Correo y **contraseña de aplicación** de esa cuenta (en Google: Cuenta → Seguridad → Verificación en 2 pasos → Contraseñas de aplicaciones). Es secreta: péguela solo en Vercel. |
| `MAIL_FROM` | Opcional. Remitente visible, p. ej. `RT Link <notificaciones@rtsoldeing.com>`. |
| `MAIL_TICKETS` / `MAIL_ORDERS` | Opcionales. Por defecto `ingenieria@rtsoldeing.com` y `soporte@rtsoldeing.com`. |

Después de guardarlas, vuelva a desplegar (Deployments → ⋯ → *Redeploy*). Las direcciones de destino solo se cambian
aquí: la app no puede enviar correos a otras direcciones (salvo la copia, con la encuesta de satisfacción, al correo del cliente que quedó en la orden).

No hace falta clave de cuenta de servicio de Firebase (la organización no permite crearlas): el servidor lee la orden con
la sesión de quien la envía, así que las mismas reglas de `firestore.rules` deciden quién puede enviar qué. Para el aviso
de una solicitud web, las reglas dejan leer esa solicitud sin sesión (solo por su id, que es aleatorio) hasta que se marca
como avisada.

## Notificaciones push (Vercel)

Cuando la oficina asigna o reprograma una visita, `api/notify-assign` le manda un aviso push al celular de cada técnico
(estándar Web Push con claves VAPID propias; no usa Firebase Cloud Messaging ni cuenta de servicio). Para activarlo:

1. En la carpeta del proyecto, genere el par de claves (una sola vez): `npx web-push generate-vapid-keys`
2. En Vercel → **Settings → Environment Variables** agregue:

| Variable | Valor |
|---|---|
| `VITE_VAPID_PUBLIC_KEY` | La *Public Key*. Es pública: la app la usa para suscribir el celular. |
| `VAPID_PRIVATE_KEY` | La *Private Key*. Es secreta: péguela solo en Vercel. |
| `VAPID_SUBJECT` | Opcional. Contacto para los servicios de push; por defecto `mailto:ingenieria@rtsoldeing.com`. |

3. Vuelva a desplegar (la clave pública se incluye al compilar la app).

Sin estas variables la app funciona igual, solo que sin avisos push. Si algún día cambia las claves, cada celular se vuelve a suscribir solo la próxima vez que abra la app.

## Roles

| | Técnico | Oficina |
| --- | --- | --- |
| Tickets | Ve los que tiene asignados y avanza su estado | Todos |
| Órdenes de servicio | Crea y edita las suyas hasta que el cliente firma | Todas |
| Cotizaciones, catálogo, configuración | — | Sí |
| Usuarios | — | Activa, desactiva y cambia roles |

A los técnicos siempre se les pueden asignar tickets. De la oficina, solo a quien tenga marcado **Hace visitas** en
Configuración → Usuarios (p. ej. el gerente): queda como `fieldWork: true` en su perfil y le aparece **Mi agenda**.

## Sin señal

La app guarda una copia local. Un técnico puede llenar y guardar órdenes de servicio sin conexión: se sincronizan
solos al volver la señal. El **número** de la orden (OS-AAAA-0001) se asigna cuando hay conexión, para que
nunca se repita entre dos técnicos. Generar cotizaciones sí necesita conexión.

## Espacio en la nube y depuración

Nada se borra solo. Lo que más ocupa son las fotos de las órdenes (≈150–300 KB cada una); el plan gratuito de
Firestore da 1 GB guardado y 50.000 lecturas al día (el consumo se ve en la consola: Firestore Database → Uso).

En **Configuración → Depurar documentos antiguos** la oficina elige una fecha y:

1. **Descarga el respaldo** `rt-depuracion-antes-de-AAAA-MM-DD.json`, con tickets, órdenes (con fotos),
   cotizaciones y encuestas, y lo guarda en el servidor de la empresa.
2. **Borra de la nube** eligiendo ese mismo archivo: solo se borra lo que está completo en él.

Solo entran tickets terminados o cancelados y órdenes cerradas (si piden cotización, que ya la tengan); lo enlazado
a algo más reciente se queda. Para volver a editar algo antiguo: **Importar respaldo** con ese archivo. Las encuestas
ya respondidas vuelven como copia dentro de la orden (`surveyResult`), porque nadie puede escribir una respuesta del
cliente en `surveys`. Los consecutivos no se repiten.

## Colecciones

| Ruta | Contenido |
| --- | --- |
| `settings/main` | Datos de la empresa y valores por defecto |
| `meta/counters` | Últimos consecutivos usados (`quote`, `ticket`, `order`; `report` es de los antiguos informes) |
| `catalog/{id}` | Ítems del catálogo con precio |
| `reports/{id}` | Antiguos informes de campo: la app ya no los usa; la oficina solo puede leerlos o borrarlos |
| `quotes/{id}` | Cotizaciones |
| `tickets/{id}` | Solicitudes de servicio (`assignedTo` = uids, `orderId` si se cerró con orden) |
| `orders/{id}` | Órdenes de servicio (firma en PNG dentro del documento) |
| `orders/{id}/photos/{id}` | Fotos de la orden, una por documento (JPEG reducido) |
| `pushSubs/{id}` | Celular registrado para los avisos push (uno por navegador, con el uid de quien entró). Cada quien registra el suyo; solo la oficina los lee todos |
| `surveys/{id}` | Encuesta de satisfacción de una orden. El id aleatorio va en el enlace del correo: con él se lee y se responde una vez, sin cuenta; listar es solo de la oficina |
| `public/main` | Teléfono y correo que ve el cliente en el formulario público |
| `users/{uid}` | Perfil: nombre, correo, `role` (`tecnico`/`oficina`), `active` |

## Desarrollo con emuladores (sin tocar los datos reales)

Para probar también los correos: `npm run api:dev` sirve las funciones de `api/` contra los emuladores y, en vez de enviar,
muestra en consola cada correo (con `MAIL_SAVE_DIR=carpeta` guarda además los PDF adjuntos).

Requiere Java instalado.

```bash
npm run emulators   # Auth y Firestore locales, con las reglas de firestore.rules
npm run dev:emu     # la app apuntando a los emuladores
```

En modo emulador el primer usuario se promueve igual, editando su documento en `users`; o con la API REST
del emulador de Firestore.
