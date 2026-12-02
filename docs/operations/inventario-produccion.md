# Inventario del entorno de producción · salida Web

**Corte: 2026-12-02.** Documento para revisar, no un procedimiento ejecutado.
Preparar este inventario **no creó ningún recurso, no contrató capacidad, no tocó
ningún dominio y no activó ninguna integración.** Producción sigue sin existir como
recurso: el proyecto `FeelVerse` de Coolify tiene tres aplicaciones y dos bases, y las
cinco son de staging.

Lo que aquí se afirma de staging está **leído** el 2026-12-02 (19:00–19:25 UTC) de
Coolify y del servidor: nombres de recursos, **nombres** de variables —nunca sus
valores secretos—, el valor de las banderas que no son secretas, el disco y los
respaldos. Los secretos se nombran **por su función**.

Alcance: la **salida Web** (API, worker, Web y sus datos). **El móvil queda fuera**
mientras no exista la decisión de incluirlo en la salida inicial (§8).

Dónde encaja: las puertas de producción viven en
[el runbook §4](../deploy/coolify-runbook.md) y el orden en
[la ficha §5](tramo-a-produccion.md). Esto es el **orden 10** de la ficha —«falta
escribir su inventario»—, y lo que necesita el **orden 9**.

---

## 1 · Recursos

### 1.1 En Coolify — cinco, todos nuevos y todos separados

Ninguno se comparte con staging. La forma es la de staging; el contenido, no.

| Recurso de producción (nombre propuesto) | Su gemelo en staging (UUID)                               | Forma                                                                                                         | Dominio                                                  |
| ---------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `feelverse-production-postgres`          | `feelverse-staging-postgres` (`rmucrqybnsllxshfznc7vy6l`) | `pgvector/pgvector:pg18` **por el mismo digest** que staging (runbook §4, puerta 3). Sólo red interna         | ninguno                                                  |
| `feelverse-production-redis`             | `feelverse-staging-redis` (`tnnn92vlwczvathnlcfgum0q`)    | `redis:7-alpine`, con contraseña propia. Sólo red interna                                                     | ninguno                                                  |
| `feelverse-production-api`               | `feelverse-staging-api` (`aft7nt3p6wsormno2cejtavj`)      | misma receta de construcción; migraciones en el `post_deployment_command`, como staging                       | `api.feelverse.app` — **su registro DNS no consta** (§4) |
| `feelverse-production-worker`            | `feelverse-staging-worker` (`hwxntaqogysfzgt1ehqq3ufl`)   | mismo código que la API, proceso `worker`, sin HTTP                                                           | ninguno                                                  |
| `feelverse-production-web`               | `feelverse-staging-web` (`wwsluxasxlko4yf3fliwmkek`)      | Next.js; sus `NEXT_PUBLIC_*` se **hornean al construir**, así que su imagen no puede ser la de staging (§2.4) | `feelverse.app`, con `www` redirigiendo al canónico      |

Los cinco van en un **entorno `production`** del mismo proyecto, que hoy no existe.
Coolify separa la red por entorno, pero eso no sustituye a lo de §3: la separación que
importa es la de credenciales y destinos.

### 1.2 Fuera de Coolify

| Recurso                   | Qué hace falta                                                                                          | Estado                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Almacenamiento de objetos | un **bucket propio** de producción y **credenciales acotadas a ese bucket**                             | no existe                                                              |
| Destino del respaldo      | un destino S3 propio para los volcados de producción, distinto del de staging, y su retención           | no existe; la retención **está por decidir**                           |
| Correo                    | una **credencial de envío propia** en Resend, limitada a `feelverse.app`. El dominio ya está verificado | el dominio sirve tal cual; la credencial no existe                     |
| Modelo, embeddings, voz   | claves **propias de producción** del proveedor de modelo, del de embeddings y del de transcripción      | no existen; staging usa las suyas                                      |
| Pagos                     | cuenta, precios y webhook de producción                                                                 | **no hacen falta para salir**: las compras salen cerradas (§5). Ver §4 |
| Push web                  | un **par VAPID nuevo**                                                                                  | no existe; se genera con `pnpm --filter @psico/api gen:vapid`          |
| Observabilidad            | un proyecto de Sentry de producción y sus DSN                                                           | **decisión pendiente** (ficha §2.3)                                    |
| DNS                       | `api.feelverse.app`. `feelverse.app` y `www` ya resuelven al servidor, sin recurso que los reclame      | `api.feelverse.app` **no consta** (ficha §5, orden 14)                 |

---

## 2 · Configuración: qué cambia respecto a staging

Staging tiene hoy **45** variables en la API, **42** en el worker y **8** en la Web
(contadas sin las de vista previa). Se reparten en cuatro grupos, y el grupo decide
qué se hace con cada una.

### 2.1 Secretos que se generan de nuevo — **nunca** se copian de staging

| Función                                      | Variables                                                                                                                        | Servicios        | Por qué nuevo                                                                                       |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------- |
| Firma de las sesiones                        | `JWT_SECRET`                                                                                                                     | API, worker      | con el mismo, un token de staging sería válido en producción                                        |
| Atestación entre la Web y la API             | `CLIENT_ATTESTATION_SECRET`                                                                                                      | API, worker, Web | **el mismo valor en los tres** de producción; distinto del de staging                               |
| Cifrado de los datos compartidos de Círculos | `CIRCLES_SHARED_DATA_KEY_V1`                                                                                                     | API, worker      | cifra datos; se guarda fuera del servidor, como las otras claves destructivas (runbook §3, nivel 4) |
| Base y colas                                 | `DATABASE_URL`, `REDIS_URL`                                                                                                      | API, worker      | apuntan a los recursos nuevos                                                                       |
| Almacenamiento                               | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`                                                    | API, worker      | bucket y credencial propios (§3)                                                                    |
| Push web                                     | `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`                                                                         | API, worker      | par nuevo; la pública va también a la Web (§2.2)                                                    |
| Correo                                       | `RESEND_API_KEY`                                                                                                                 | API, worker      | credencial propia; cada entorno revoca la suya sin tocar la otra                                    |
| Modelo, embeddings, transcripción            | `ANTHROPIC_API_KEY`, `VOYAGE_API_KEY`, `OPENAI_API_KEY`                                                                          | API, worker      | clave propia: el gasto se mide por entorno y una fuga de staging no alcanza a producción            |
| Pagos                                        | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRO_MONTHLY_PRICE_ID`, `STRIPE_PRO_YEARLY_PRICE_ID`, `STRIPE_B2B_PRICE_ID` | API, worker      | **las cinco son obligatorias para arrancar** (`min(1)`), aunque las compras salgan cerradas. Ver §4 |
| Aprobación editorial                         | `EDITORIAL_APPROVAL_KEYS`                                                                                                        | API              | sólo **claves públicas**; únicamente si se publica contenido desde producción (§4)                  |

### 2.2 Valores que cambian por entorno y no son secretos

| Variable                       | Servicios        | Producción                                                                   |
| ------------------------------ | ---------------- | ---------------------------------------------------------------------------- |
| `PSICO_ENV`                    | API, worker, Web | `production`. Sin ella la API se niega a arrancar                            |
| `NEXT_PUBLIC_PSICO_ENV`        | Web              | `production`, **al construir**                                               |
| `APP_URL`                      | API, worker      | `https://feelverse.app` — los enlaces de los correos salen de aquí           |
| `ALLOWED_ORIGINS`              | API, worker      | el origen de la Web de producción, y sólo ése                                |
| `NEXT_PUBLIC_API_URL`          | Web              | `https://api.feelverse.app`, **al construir** y como no sensible (CLAUDE.md) |
| `NEXT_PUBLIC_APP_URL`          | Web              | `https://feelverse.app`, al construir                                        |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Web              | la pública del par nuevo, al construir                                       |
| `EMAIL_FROM`                   | API, worker      | dirección pelada; `Nombre <correo>` impide arrancar (runbook §2.5.1)         |

### 2.3 Iguales en nombre y con valor **decidido a propósito**

Staging **no usa los valores por defecto del código** en dos de ellas, y conviene no
copiar staging sin mirarlo:

| Variable                                                                           | Staging hoy          | Por defecto en el código | Producción                                                               |
| ---------------------------------------------------------------------------------- | -------------------- | ------------------------ | ------------------------------------------------------------------------ |
| `NODE_ENV`, `PSICO_DEPLOYED`                                                       | `production`, `true` | —                        | iguales                                                                  |
| `EMOTIONAL_MAP_V2`, `EMOTIONAL_MAP_OU`, `EMOTIONAL_MAP_PUBLIC`                     | `on`                 | `on`                     | iguales                                                                  |
| `EMOTIONAL_MAP_LEGACY_UI`, `EMOTIONAL_MAP_LLM_SCORING`, `EMOTIONAL_MAP_EWS_PUBLIC` | `off`                | `off`                    | iguales                                                                  |
| `EMOTIONAL_MAP_NARRATOR`                                                           | **`off`**            | `on`                     | **decidir**: encendido llama al modelo por cada mapa narrado             |
| `CONTENT_RESONANCE`                                                                | **`off`**            | `on`                     | **decidir**: el ciclo de resonancias confirmadas                         |
| `EMOTIONAL_MAP_CACHE_EPOCH`, `EMOTIONAL_MAP_FACTS_EPOCH`                           | puestas              | —                        | empezar de cero: la caché de producción nace vacía                       |
| `VOICE_PROVIDER`, `VIDEO_PROVIDER`                                                 | `whisper`, `console` | iguales                  | iguales; `console` = sin vídeo de terapia, coherente con Terapia cerrada |

### 2.4 Ausentes a propósito, o pendientes de una decisión

| Variable                                         | Hoy en staging   | En producción                                                                                                                                                                              |
| ------------------------------------------------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `BILLING_PURCHASES`                              | ausente          | **ausente**: compras cerradas (§5)                                                                                                                                                         |
| `THERAPY_OFFER`                                  | ausente          | **ausente**: Terapia cerrada (§5)                                                                                                                                                          |
| `EMAIL_ALLOWLIST`                                | puesta           | **decisión explícita.** Ausente en producción significa «escribe a tus usuarios», y el worker manda el digest semanal a toda cuenta con el aviso activo. Puesta, restringe. No por omisión |
| `GUIDE_ROLLOUT_MODE`, `GUIDE_PILOT_USER_IDS`     | `pilot` + padrón | **decisión**: `off`, o `pilot` con su propio padrón. Los ids de staging no existen en producción                                                                                           |
| `CIRCLES_ROLLOUT_MODE`, `CIRCLES_PILOT_USER_IDS` | `pilot` + padrón | ídem                                                                                                                                                                                       |
| `EEC_C01_GUIDED_SUITE_V1`                        | `on`             | sólo tiene efecto si el modo guiado está abierto                                                                                                                                           |
| `SENTRY_DSN` (los cinco procesos)                | ausente          | decisión de Sentry (ficha §2.3)                                                                                                                                                            |
| `GOOGLE_CLIENT_ID`                               | ausente          | ausente: sin él no se ofrece el botón, que es un estado honesto                                                                                                                            |

**La imagen de la Web no se promueve de staging.** Sus `NEXT_PUBLIC_*` se hornean al
construir —la URL de la API, el entorno y la clave pública de push—, así que la Web
de producción se **construye** con su propio entorno. La API y el worker sí podrían
desplegar el artefacto exacto que se validó en staging; que se haga así o
reconstruyendo es una decisión del procedimiento (§6), y cambia el espacio que hace
falta (§7).

---

## 3 · Cómo se separan datos y procesos

| Qué                  | Cómo                                                                                                                                                                                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base de datos        | instancia propia; ninguna cadena de conexión de staging puede alcanzarla                                                                                                                                                                                                    |
| Colas                | **Redis propio. No es opcional**: las colas de BullMQ tienen el mismo nombre en los dos entornos, y un worker de staging conectado al Redis de producción procesaría trabajos de producción —correos, borrados de cuenta, borrados en el almacenamiento— con su propia base |
| Almacenamiento       | bucket propio con credencial **acotada a ese bucket**. Dos procesos del worker borran objetos a partir de filas de la base; con una credencial de cuenta entera, una base equivocada borraría en el bucket equivocado                                                       |
| Sesiones             | `JWT_SECRET` distinto, y las cookies son **de host** (`lib/cookies.ts` no fija `domain`): `staging.feelverse.app` y `feelverse.app` no comparten sesión                                                                                                                     |
| Correo               | credencial propia. El dominio verificado es el mismo y eso es correcto: el remitente es la marca, no el entorno                                                                                                                                                             |
| Procesos programados | el worker de producción corre sus propios crons (digest, recordatorios, resúmenes, instantáneas, cohortes, borrados). **No se arranca con correo activo antes de decidir `EMAIL_ALLOWLIST`**                                                                                |
| Respaldo             | destino y retención propios; el de staging no se reutiliza                                                                                                                                                                                                                  |
| Servidor             | **compartido** hoy: el mismo VPS aloja staging y otros seis proyectos. Separarlos es una decisión de gasto (§7)                                                                                                                                                             |

---

## 4 · Integraciones que necesitan una decisión o un insumo

| Integración                       | Qué falta                                                                                                                                                                                                                             | De quién           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Correo (Resend)                   | la credencial de producción, y **a quién se escribe**: `EMAIL_ALLOWLIST` puesta o ausente                                                                                                                                             | Jorge              |
| Pagos (Stripe)                    | la API **no arranca** sin las cinco variables. Con las compras cerradas hay dos caminos: valores de modo prueba, o la cuenta real con precios definitivos. Ninguno abre cobros; el segundo depende de las seis condiciones de precios | Jorge              |
| Modelo, embeddings, transcripción | claves de producción y, si se quiere, un tope de gasto en cada proveedor                                                                                                                                                              | Jorge              |
| Observabilidad (Sentry)           | organización y región; el DSN del navegador exige reconstruir la Web                                                                                                                                                                  | Jorge (ficha §2.3) |
| Avisos (respaldo y fallos)        | destino y alcance del canal                                                                                                                                                                                                           | Jorge (ficha §2.4) |
| DNS                               | crear `api.feelverse.app`                                                                                                                                                                                                             | Jorge              |
| Aprobación editorial              | si se publica contenido **en** producción, las claves públicas del firmante; si se migra contenido ya aprobado, el procedimiento de migración                                                                                         | Jorge              |
| Contenido y cuentas iniciales     | qué se siembra: catálogo y capítulos **sí**; las cuentas QA y demo de staging **no**                                                                                                                                                  | Jorge              |
| Google                            | fuera de la salida, salvo que se decida lo contrario                                                                                                                                                                                  | Jorge              |

---

## 5 · Lo que sale cerrado

| Función                        | Mecanismo                                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Compras de planes              | `BILLING_PURCHASES` ausente: la interfaz no ofrece contratar y la API contesta 503 antes de tocar el proveedor |
| Terapia                        | `THERAPY_OFFER` ausente: 503 antes de leer o escribir; la identidad de demostración vive en código             |
| Modo guiado y Círculos         | según la decisión de §2.4; `off` los cierra                                                                    |
| Acceso con Google              | sin `GOOGLE_CLIENT_ID` no se ofrece                                                                            |
| Cambio de correo               | retirado (#887)                                                                                                |
| Compartir con un terapeuta     | ninguna pantalla lo ofrece; pendiente de cerrarlo con la puerta de Terapia (ficha §2.10)                       |
| Audio y vídeo editoriales      | sin material; los reproductores dicen «en producción»                                                          |
| Rutas, fondos, Live Activities | no implementados                                                                                               |
| La app móvil                   | alcance separado (§8)                                                                                          |

---

## 6 · Antes del corte

En este orden, y ninguno sustituye al anterior:

1. **Puertas del runbook §4**: hoy faltan la aceptación estética (puerta 1) y el
   ensayo de nivel 4 (puerta 7).
2. Los cinco recursos creados con su entorno completo, desplegados **de uno en uno**
   (runbook §1.5).
3. API con `ready=true` y `pending` y `failed` vacíos.
4. `GET /api/health/integrations` diciendo exactamente lo que este inventario espera,
   ni más ni menos.
5. El recorrido funcional mínimo del runbook §2.6, con una cuenta de producción
   creada para eso y retirada después.
6. **Un respaldo de producción restaurado** en una base desechable, no sólo
   programado.
7. Los candidatos de reversión de producción existen (runbook §3.0); en el primer
   despliegue no hay ninguno, así que la vuelta atrás es **rehacer hacia adelante**.
8. Sentry con un evento controlado por proceso, si se decide activarlo.
9. Corte (runbook §5): reclamar los dominios en los recursos de producción, el
   certificado ya no es el de Traefik por defecto, `www` redirige, los prototipos
   dan 404 y los webhooks se reapuntan.

---

## 7 · El servidor: espacio y operación

**Medido el 2026-12-02 a las 19:20 UTC:** disco `/` de 96 GB con **60 GB usados (63 %)
y 37 GB libres**; 6 núcleos; 11 GiB de memoria; 46 contenedores. Las imágenes de
staging pesan **~2,9–3,0 GB cada una**; Docker ocupa 44,8 GB en imágenes, de los que
19,7 son reclamables. El respaldo diario de staging pesa 1,3 MB.

Lo que añadiría producción, por estimación:

| Concepto                                    | Espacio aproximado                                     |
| ------------------------------------------- | ------------------------------------------------------ |
| Tres imágenes en servicio                   | ~9 GB                                                  |
| Dos candidatas de reversión por servicio    | ~18 GB más                                             |
| Caché de construcción durante un despliegue | 5–12 GB por construcción, medido en staging (ficha §4) |
| Datos (PostgreSQL, Redis, volcados locales) | bajo hoy; crece con las personas                       |

Con eso, **producción no cabe con holgura en el disco actual junto a staging**, que es
lo que ya dice la ficha §4. Condiciones mínimas antes de crear recursos:

- **Ampliar el disco o separar el servidor** (ficha §4, decisión de gasto). Separar
  además saca a producción del servidor que comparten otros proyectos.
- Mantener la limpieza diaria de Coolify y **no desplegar producción y staging en la
  misma ventana**.
- **Activar las métricas del servidor**: hoy Coolify responde «Metrics are not enabled
  for this server», así que el disco y la memoria sólo se ven entrando por SSH.
- Una ventana para los parches y el reinicio pendiente del servidor (ficha §5,
  orden 8), **antes** del corte y no después.
- El detector de respaldo ausente (runbook §2.8) extendido a la base de producción, y
  su canal de aviso decidido.

---

## 8 · El móvil

Fuera de este inventario. Antes de incluirlo hacen falta, como mínimo, el transporte
de Eco que hoy no recibe respuestas (ficha §2.10), un recorrido en dispositivo y la
distribución. Cuando se decida, su configuración apunta a `api.feelverse.app` y no
añade recursos de servidor.

---

## 9 · Decisiones que condicionan este inventario

1. Aceptación estética (puerta 1).
2. Gasto: el ensayo de nivel 4, y **disco ampliado o servidor separado** para
   producción.
3. Sentry: organización y región.
4. Avisos: destino y alcance.
5. Correo de producción: **a quién se escribe** (`EMAIL_ALLOWLIST`).
6. Pagos: modo prueba o cuenta real, con las compras cerradas en los dos casos.
7. Modo guiado, Círculos, narrador y resonancias: abiertos o cerrados en la salida.
8. Responsables de los textos públicos y de validar las líneas de ayuda (ficha §2.7 y
   §2.8).
9. Qué contenido se siembra y si se publica desde producción.
