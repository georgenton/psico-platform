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

> **Conciliado el 2026-12-03.** Hay **un solo procedimiento**: el **orden** es el de
> la ficha §5, las **decisiones** son las de la ficha §1, y este documento dice
> **qué** hay que tener en cada paso. La primera versión discrepaba en tres cosas,
> corregidas aquí y en la ficha: trataba Sentry como opcional («si se decide
> activarlo») cuando es condición de producción; dejaba fuera de su secuencia los
> textos públicos, que la ficha exige antes del corte; y numeraba nueve decisiones
> que repetían cinco de la ficha. Su §9 ahora sólo dice adónde fue cada una.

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
| Observabilidad            | un proyecto de Sentry de producción y sus DSN                                                           | **condición de producción** (ficha §1, decisión 3): falta la región    |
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

| Variable                                                                           | Staging hoy          | Por defecto en el código | Producción                                                                                           |
| ---------------------------------------------------------------------------------- | -------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------- |
| `NODE_ENV`, `PSICO_DEPLOYED`                                                       | `production`, `true` | —                        | iguales                                                                                              |
| `EMOTIONAL_MAP_V2`, `EMOTIONAL_MAP_OU`, `EMOTIONAL_MAP_PUBLIC`                     | `on`                 | `on`                     | iguales                                                                                              |
| `EMOTIONAL_MAP_LEGACY_UI`, `EMOTIONAL_MAP_LLM_SCORING`, `EMOTIONAL_MAP_EWS_PUBLIC` | `off`                | `off`                    | iguales                                                                                              |
| `EMOTIONAL_MAP_NARRATOR`                                                           | **`off`**            | `on`                     | **`off`**, como staging: encenderlo llama al modelo por cada mapa narrado y sería su propia decisión |
| `CONTENT_RESONANCE`                                                                | **`off`**            | `on`                     | **`off`**, como staging: abrir el ciclo de resonancias sería su propia decisión                      |
| `EMOTIONAL_MAP_CACHE_EPOCH`, `EMOTIONAL_MAP_FACTS_EPOCH`                           | puestas              | —                        | empezar de cero: la caché de producción nace vacía                                                   |
| `VOICE_PROVIDER`, `VIDEO_PROVIDER`                                                 | `whisper`, `console` | iguales                  | iguales; `console` = sin vídeo de terapia, coherente con Terapia cerrada                             |

### 2.4 Ausentes a propósito, o pendientes de una decisión

| Variable                                         | Hoy en staging   | En producción                                                                                                                                                                                                         |
| ------------------------------------------------ | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BILLING_PURCHASES`                              | ausente          | **ausente**: compras cerradas (§5)                                                                                                                                                                                    |
| `THERAPY_OFFER`                                  | ausente          | **ausente**: Terapia cerrada (§5)                                                                                                                                                                                     |
| `EMAIL_ALLOWLIST`                                | puesta           | **la bandeja de QA, como canario**, hasta la decisión 9 de la ficha. Ausente significa «escribe a toda cuenta» —también el digest semanal del worker— y no hay decisión del propietario que lo autorice (ficha §2.12) |
| `GUIDE_ROLLOUT_MODE`, `GUIDE_PILOT_USER_IDS`     | `pilot` + padrón | **`off`**: es lo que ve hoy toda cuenta fuera del padrón. Abrirlo es la decisión B (ficha §1, 6), no una de producción. Los ids de staging no existen allí                                                            |
| `CIRCLES_ROLLOUT_MODE`, `CIRCLES_PILOT_USER_IDS` | `pilot` + padrón | **`off`**, por lo mismo; abrir Círculos sería su propia decisión                                                                                                                                                      |
| `EEC_C01_GUIDED_SUITE_V1`                        | `on`             | sólo tiene efecto si el modo guiado está abierto                                                                                                                                                                      |
| `SENTRY_DSN` (los cinco procesos)                | ausente          | **puesta**: condición de producción. `SENTRY_DSN` en API, worker y Web, y `NEXT_PUBLIC_SENTRY_DSN` al construir la Web (ficha §2.3)                                                                                   |
| `GOOGLE_CLIENT_ID`                               | ausente          | ausente: sin él no se ofrece el botón, que es un estado honesto                                                                                                                                                       |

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
| Procesos programados | el worker de producción corre sus propios crons (digest, recordatorios, resúmenes, instantáneas, cohortes, borrados). **Arranca con el correo en canario** (sólo la bandeja de QA) hasta la decisión 9                                                                      |
| Respaldo             | destino y retención propios; el de staging no se reutiliza                                                                                                                                                                                                                  |
| Servidor             | **compartido** hoy: el mismo VPS aloja staging y otros seis proyectos. Separarlos es una decisión de gasto (§7)                                                                                                                                                             |

---

## 4 · Integraciones que necesitan una decisión o un insumo

| Integración                       | Qué falta                                                                                                                                                                                                                                  | De quién                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Correo (Resend)                   | la credencial de producción (insumo: tu sesión de Resend) y **a quién se escribe desde el corte** (decisión 9)                                                                                                                             | Jorge                                                        |
| Pagos (Stripe)                    | la API **no arranca** sin las cinco variables. Con las compras cerradas van **en modo prueba**: es configuración, no una decisión, porque no abre cobros ni cambia el alcance. La cuenta real llega con los precios y sus seis condiciones | yo, con tu sesión de Stripe para emitir la clave restringida |
| Modelo, embeddings, transcripción | claves de producción y, si se quiere, un tope de gasto en cada proveedor                                                                                                                                                                   | Jorge                                                        |
| Observabilidad (Sentry)           | la región (decisión 3); el resto —proyectos, DSN, cinco eventos— es trabajo mío. El DSN del navegador exige reconstruir la Web                                                                                                             | Jorge, la región                                             |
| Textos públicos y contacto        | **resueltos, o una restricción real de acceso, antes del corte** (ficha §5, orden 13). Faltan los datos del responsable y un canal público (ficha §2.7, decisión 5)                                                                        | Jorge (decisión 5)                                           |
| Avisos (respaldo y fallos)        | destino y alcance del canal                                                                                                                                                                                                                | Jorge (ficha §2.4)                                           |
| DNS                               | crear `api.feelverse.app` en el corte                                                                                                                                                                                                      | yo, con tu sesión de Cloudflare                              |
| Aprobación editorial              | publicar en producción las microguías ya aprobadas es un **acto editorial** con su propia decisión, como lo fue en staging; no se deduce de crear los recursos                                                                             | Jorge, cuando toque                                          |
| Contenido y cuentas iniciales     | catálogo y capítulos **sí**; las cuentas QA y demo de staging **no**. Es configuración                                                                                                                                                     | yo                                                           |
| Google                            | fuera de la salida, salvo que se decida lo contrario                                                                                                                                                                                       | Jorge                                                        |

---

## 5 · Lo que sale cerrado

| Función                        | Mecanismo                                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Compras de planes              | `BILLING_PURCHASES` ausente: la interfaz no ofrece contratar y la API contesta 503 antes de tocar el proveedor |
| Terapia                        | `THERAPY_OFFER` ausente: 503 antes de leer o escribir; la identidad de demostración vive en código             |
| Modo guiado y Círculos         | `off` (§2.4), como lo ve hoy toda cuenta fuera del padrón                                                      |
| Acceso con Google              | sin `GOOGLE_CLIENT_ID` no se ofrece                                                                            |
| Cambio de correo               | retirado (#887)                                                                                                |
| Compartir con un terapeuta     | ninguna pantalla lo ofrece; pendiente de cerrarlo con la puerta de Terapia (ficha §2.10)                       |
| Audio y vídeo editoriales      | sin material; los reproductores dicen «en producción»                                                          |
| Rutas, fondos, Live Activities | no implementados                                                                                               |
| La app móvil                   | alcance separado (§8)                                                                                          |

---

## 6 · Antes del corte

El **orden** es el de [la ficha §5](tramo-a-produccion.md); aquí va **qué** tiene que
estar en cada paso, con su número de orden. Ninguno sustituye al anterior.

| Orden | Qué tiene que estar                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3     | **Puerta 1**: la aceptación estética (decisión 1) — ✅ **cerrada el 09-12**: Jorge aceptó el conjunto (`46878ca5`, material del 24-11)                                                                                                                                                                                                                                                                                       |
| 4     | **Sentry activo y comprobado**: DSN en los tres recursos —`NEXT_PUBLIC_SENTRY_DSN` al construir la Web— y **cinco eventos controlados**, uno por superficie: API, worker, servidor de Web, Edge y navegador. Condición, no opción                                                                                                                                                                                            |
| 5     | El canal de avisos con su recepción comprobada (decisión 4), extendido a la base de producción                                                                                                                                                                                                                                                                                                                               |
| 6     | **Puerta 7**: el ensayo de nivel 4 (decisión 2) — ✅ **hecho el 2026-12-09**: staging reconstruido en una caja nueva desde el respaldo de R2, comprobado y con la instancia borrada ([ficha §2.2](tramo-a-produccion.md))                                                                                                                                                                                                    |
| 8     | La capacidad (decisión 8, §7), las métricas del servidor y la ventana de parches                                                                                                                                                                                                                                                                                                                                             |
| 9–10  | Los cinco recursos con su entorno completo (§1–§3), desplegados **de uno en uno** (runbook §1.5), con el correo en canario                                                                                                                                                                                                                                                                                                   |
| 12    | API con `ready=true` y `pending` y `failed` vacíos · `GET /api/health/integrations` diciendo exactamente lo que este inventario espera · el recorrido mínimo del runbook §2.6 con una cuenta creada para eso y retirada después · **un respaldo de producción restaurado** en una base desechable · y la vuelta atrás dicha: en el primer despliegue no hay candidatos (runbook §3.0), así que es **rehacer hacia adelante** |
| 13    | **Textos públicos resueltos** —privacidad, términos y un canal de contacto—, **o una restricción real de acceso** mientras se preparan (decisión 5, ficha §2.7)                                                                                                                                                                                                                                                              |
| 14    | Corte (runbook §5): con la decisión 9 tomada, reclamar los dominios en los recursos de producción, el certificado ya no es el de Traefik por defecto, `www` redirige, los prototipos dan 404 y el webhook de Stripe se reapunta                                                                                                                                                                                              |

---

## 7 · El servidor: espacio y operación

**Medido el 2026-12-03 a las 22:38 UTC**, diecisiete horas después de la limpieza
diaria y sin ninguna construcción ese día. Las tres cosas que importan se miden por
separado, porque sumar tamaños nominales las confunde:

| Qué                                  | Medido                                                                                                                                                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Espacio ocupado**                  | 60 de 96 GB (63 %), 37 libres. Imágenes 44,9 GB (19,7 reclamables), volúmenes 8,1 GB, caché de construcción 2,7 GB. El suelo tras la limpieza sube despacio: 54 % el 10-11, 58 % el 24-11, 61 % el 25-11 |
| **Espacio propio de cada artefacto** | cada imagen de FeelVerse pesa 2,9 GB y **2,3–2,8 GB son suyos**: sólo comparten 150 MB. Dos construcciones del mismo servicio no se abaratan por parecerse. Hoy hay diez en el disco, unos 27 GB propios |
| **Pico de construcción**             | medido en staging (ficha §4): +12 GB la primera construcción de la API tras la limpieza, +10 el worker, +5 a +11 la Web; dos construcciones seguidas, 23 GB                                              |
| Datos                                | PostgreSQL de staging 82 MB, Redis 15 MB. Producción empieza vacía                                                                                                                                       |
| Memoria                              | 11,7 GB; 5,5 disponibles. Los cinco contenedores de staging usan ~650 MiB                                                                                                                                |

Lo que añadiría producción **en este mismo disco** es un cálculo hecho con esas
medidas, no un consumo observado: tres imágenes en servicio, ~8,4 GB; con la
retención que se ve en staging —la imagen en servicio y dos anteriores—, hasta ~25 GB.
El primer día quedaría en ~68 GB (71 %); una construcción lo subiría a 80–91 GB. Con
las candidatas de reversión acumuladas, el suelo pasaría a ~85 GB (89 %) y **ninguna
construcción cabría**. Por eso la capacidad es la **decisión 8** de la ficha, con su
propuesta.

Además, con cualquier opción:

- Mantener la limpieza diaria de Coolify y **no desplegar producción y staging en la
  misma ventana**.
- **Activar las métricas del servidor**: hoy Coolify responde «Metrics are not enabled
  for this server», así que el disco y la memoria sólo se ven entrando por SSH.
- Una ventana para los parches y el reinicio pendiente del servidor (ficha §5,
  orden 8), **antes** del corte y no después.
- El detector de respaldo ausente (runbook §2.8) extendido a la base de producción.

---

## 8 · El móvil

Fuera de este inventario. Antes de incluirlo hacen falta, como mínimo, el transporte
de Eco que hoy no recibe respuestas (ficha §2.10), un recorrido en dispositivo y la
distribución. Cuando se decida, su configuración apunta a `api.feelverse.app` y no
añade recursos de servidor.

---

## 9 · Las decisiones

Viven en **[la ficha §1](tramo-a-produccion.md)**, que es la única lista. Las nueve
que enumeraba esta sección el 02-12 fueron así:

| Lo que decía aquí                             | Dónde quedó                                                                                                                                                |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aceptación estética                           | ficha, decisión 1 — **cerrada el 09-12**                                                                                                                   |
| Gasto: nivel 4, y disco o servidor            | **dos** decisiones: la 2 (gasto temporal, el ensayo) — ✅ **autorizada y ejecutada el 09-12** — y la 8 (gasto recurrente, la capacidad), que sigue abierta |
| Sentry                                        | ficha, decisión 3; es condición, y sólo falta la región                                                                                                    |
| Avisos                                        | ficha, decisión 4                                                                                                                                          |
| Correo de producción                          | ficha, decisión 9                                                                                                                                          |
| Pagos                                         | **no es una decisión**: modo prueba mientras las compras estén cerradas (§4)                                                                               |
| Modo guiado, Círculos, narrador y resonancias | **no es una decisión de producción**: salen como hoy fuera del padrón (§2.3, §2.4). Abrir el modo guiado es B                                              |
| Textos públicos y ayuda                       | ficha, decisión 5, y orden 13                                                                                                                              |
| Contenido sembrado                            | **no es una decisión**: catálogo y capítulos sí, cuentas de staging no; publicar es un acto editorial                                                      |
