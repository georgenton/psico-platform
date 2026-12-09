# Runbook · despliegue de FeelVerse en Coolify

Autoridad: [ADR 0024](../adr/0024-migracion-a-coolify-syntavera.md).
Inventario y decisiones: [coolify-migration-as-is-to-be.md](coolify-migration-as-is-to-be.md).

**La fuente canónica de variables de staging es
[coolify-staging-env-inventory.md](coolify-staging-env-inventory.md).** Este runbook
describe el **proceso**; el inventario describe la **configuración**. Las tablas de
variables no se repiten aquí a propósito: contadas en dos sitios, divergen — y la que
se queda vieja es siempre la que alguien lee.

**Vercel y Railway están retiradas del plan operativo** desde el 2026-11-05. No son
destino de despliegue, ni de pruebas alojadas, ni de contingencia, **ni de retorno a
una versión anterior**. Donde este runbook decía que eran «el respaldo», ya no lo
dice: toda recuperación ocurre dentro de OVH/Coolify, y está descrita en el §3.

Retirarlas **no borra nada**. No se elimina ningún proyecto, base, dominio, variable
ni cuenta suya, y menos como efecto secundario de una limpieza documental. Nada de lo
que hay aquí apaga ni reconfigura nada de esas plataformas.

**Reglas que atraviesan todos los pasos.** No se publica al host PostgreSQL 5432,
Redis 6379, el worker ni ningún puerto de administración: los servicios privados se
hablan por la red Docker `coolify`. No se leen valores de secretos; se comprueba que
una clave está puesta, nunca qué dice. No se toca SSH, firewall, Fail2ban, el
Traefik base, el demonio de Docker, el plano de control de Coolify ni sus backups.

---

## 0 · PRE-DEPLOY

Todo esto se cumple **antes** de crear un solo recurso. Estado verificado el
2026-09-30.

| #   | qué                                                                       | cómo se comprueba                                                                         | estado                    |
| --- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------- |
| 1   | La App de GitHub tiene acceso a `georgenton/psico-platform`               | `list_github_repositories` lo devuelve, y `list_github_branches` lista `main`             | ✅ **READY**              |
| 2   | El proyecto y el entorno existen                                          | `get_project` sobre `FeelVerse` lista `staging`                                           | ✅ existen y están vacíos |
| 3   | El servidor está sano                                                     | `get_server` → `is_reachable`, `is_usable`, Traefik `running`                             | ✅                        |
| 4   | Credencial WRITE disponible                                               | `~/.config/syntavera/coolify-write.token`: existe, 52 bytes, `600`, en directorio `700`   | ✅ **READY**              |
| 5   | DNS de `staging.feelverse.app`                                            | tres resolvers públicos + el autoritativo → `148.113.254.26`, DNS only                    | ✅ **READY**              |
| 6   | DNS de `api-staging.feelverse.app`                                        | el móvil y el navegador llaman a la API directamente                                      | ⬜ **pendiente**          |
| 7   | Secretos de staging preparados fuera del repositorio                      | los nombres y su clasificación viven en [el inventario](coolify-staging-env-inventory.md) | ⬜                        |
| 8   | El repositorio pasa lint, typecheck, pruebas y build                      | CI del PR #758                                                                            | ✅ 17/17 en verde         |
| 9   | Almacenamiento S3 de Coolify apuntando a `syntavera-feelverse-db-backups` | lleva credenciales de R2, así que lo crea el propietario en la UI                         | ⬜                        |

Los prerrequisitos 6, 7 y 9 son los que faltan, y los tres son del propietario.

### Los helpers de escritura

Ya existen dos cosas bajo `~/.config/syntavera/`, y conviene no confundirlas:

- `coolify-application-patch.sh` — **sólo** `PATCH /applications/{uuid}`.
  Deliberadamente estrecho. **No se toca ni se amplía.**
- `coolify-write.sh` — cliente genérico con verbo y ruta libres, creado después.

Para crear los recursos de staging no hace falta ningún cliente nuevo: hacen falta
**invocaciones auditables**. La disciplina que ya establecieron esos dos scripts
—token por stdin y nunca como argumento, cuerpo por fichero con permisos `600`,
identificadores validados antes de construir la URL, `--fail-with-body` para no
perder el 422 que dice qué campo se rechazó— se conserva tal cual.

Endpoints documentados que se van a usar, y sólo estos:

| operación        | método y ruta                                                        | nota                                                                                              |
| ---------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| crear Postgres   | `POST /api/v1/databases/postgresql`                                  | `instant_deploy: false`                                                                           |
| crear Redis      | `POST /api/v1/databases/redis`                                       | `instant_deploy: false`                                                                           |
| crear aplicación | `POST /api/v1/applications/private-github-app`                       | requiere `github_app_uuid`, `git_repository`, `git_branch`, `build_pack`; `instant_deploy: false` |
| variables        | `POST /api/v1/applications/{uuid}/envs` · `PATCH .../envs` para lote | ver el aviso de build-time                                                                        |
| ajustes finos    | `PATCH /api/v1/applications/{uuid}`                                  | el helper estrecho que ya existe                                                                  |
| respaldo         | `POST /api/v1/databases/{uuid}/backups`                              | `frequency`, `save_s3`, `s3_storage_uuid`, retención                                              |
| desplegar        | **no por REST**                                                      | el despliegue va por el MCP de deploy, y sólo tras la confirmación                                |

**Aviso sobre variables de build.** `is_build_time` aparece en la **respuesta**
documentada de los endpoints de variables, pero **no** en el cuerpo de la petición
—ni al crear ni al actualizar—. O sea que por API documentada no se puede marcar una
variable como de build. Afecta a las `NEXT_PUBLIC_*` de la web, que Next inlinea en
el bundle del navegador al construir. Se crean por API y el propietario marca la
casilla «Build Variable» en la UI para esas tres. Las rutas de prototipos ya no
dependen de esto: son `force-dynamic`, así que su gate se resuelve por petición.

## 1 · DEPLOY STAGING

Orden no negociable: los datos primero, el worker al final. Cada recurso se
comprueba sano antes de crear el siguiente.

### 1.1 `feelverse-staging-postgres`

Y su respaldo, que se configura **antes** de meter nada que importe:

| campo                                      | valor                                                                                                                 | por qué                                                                                                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| endpoint                                   | `POST /api/v1/databases/{uuid}/backups`                                                                               | documentado; Coolify lo soporta de pleno                                                                                                                        |
| `frequency`                                | `0 3 * * *` (diario, 03:00)                                                                                           | fuera de la ventana de actividad, y separado del `docker cleanup` de las 00:00 del host                                                                         |
| `save_s3`                                  | `true`                                                                                                                | el respaldo no vale si vive en el mismo disco que la base                                                                                                       |
| `s3_storage_uuid`                          | el del almacenamiento que apunta a **`syntavera-feelverse-db-backups`**                                               | bucket exclusivo de FeelVerse. **Nunca** `syntavera-coolify-backups`, que es del plano de control: mezclarlos haría que restaurar uno pusiera en riesgo el otro |
| `database_backup_retention_amount_locally` | `0`                                                                                                                   | nada en local; el disco del host no es una copia                                                                                                                |
| `database_backup_retention_days_s3`        | `30` para staging                                                                                                     | suficiente para un ensayo de restauración; producción se decide con su propio criterio                                                                          |
| `timeout`                                  | por defecto (3600s)                                                                                                   | el volcado de staging no se acerca                                                                                                                              |
| `missing_backup_notification_days`         | `2`                                                                                                                   | esto es lo que convierte «hay respaldo» en «sabemos si dejó de haberlo». Un respaldo que se rompe en silencio es el modo de fallo real                          |
| tipo                                       | volcado lógico (`pg_dump`) que hace Coolify                                                                           | consistente y restaurable con `pg_restore`; no es un snapshot de volumen                                                                                        |
| restauración futura                        | traer el objeto de R2, `pg_restore` sobre una base **nueva y vacía**, y comparar contra el original antes de conmutar | el ensayo se documenta: un respaldo que no se ha restaurado nunca no se sabe si restaura                                                                        |

El almacenamiento S3 lo crea el propietario en la UI de Coolify, porque lleva
credenciales de R2 y yo no las manejo.

Database · PostgreSQL. Imagen **`pgvector/pgvector:pg18`** fijada por digest — es la
única versión contra la que este repositorio prueba la cadena completa de migraciones
(§4 del inventario). Sin dominio y **sin puerto al host**. Healthcheck activo
(interval 15s, timeout 5s, retries 5). Límites iniciales de contención `1g` / `1` CPU,
que **no** son dimensionamiento: se miden en staging (§16 del inventario).

Plan de creación, exacto y sin ejecutar:

| campo                           | valor                                                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `name`                          | `feelverse-staging-postgres`                                                                                |
| `server_uuid`                   | `tyaniecu7o8q7ml7212rxwff`                                                                                  |
| `project_uuid`                  | `ol7ntjddsclgrfcpbsgcnxhh`                                                                                  |
| `environment_uuid`              | `xsj7d7obrtlqooqfw5x4sbta`                                                                                  |
| `image`                         | `pgvector/pgvector:pg18@sha256:…` (digest resuelto al crear, y anotado)                                     |
| `postgres_db`                   | `feelverse_staging`                                                                                         |
| `postgres_user`                 | `feelverse_migrator` — rol propio, nada compartido con el vecino ni con producción                          |
| `postgres_password`             | generada en el momento, **nunca** impresa ni escrita en un fichero de configuración                         |
| `is_public`                     | `false`                                                                                                     |
| `public_port`                   | ausente                                                                                                     |
| `instant_deploy`                | `false` — el despliegue es un paso aparte, tras la confirmación                                             |
| `limits_memory` / `limits_cpus` | `1g` / `1`                                                                                                  |
| volumen                         | el que Coolify gestiona para el recurso; el estado vive aquí y en R2                                        |
| red                             | `coolify`, la del destino. Se habla por nombre de servicio, no por IP                                       |
| `DATABASE_URL` destino          | se construye a partir de este recurso y se pone como variable en **api** y **worker**, en ningún otro sitio |

Verificar antes de seguir: estado `running:healthy`, `is_public: false`,
`public_port: null`, `ports_mappings: null`.

Y una comprobación que no es opcional, porque el RAG depende de ella:

```sql
-- dentro del contenedor, no desde el host
SELECT extversion FROM pg_extension WHERE extname = 'vector';
```

Si no devuelve fila, la extensión la crea la migración `20260508154842_add_ai_rag_tables`;
si devuelve error de que no existe la extensión disponible, la imagen es la
equivocada y se para aquí.

### 1.2 `feelverse-staging-redis`

Database · Redis 7. Sin dominio, **sin puerto al host**, con volumen.

`REDIS_URL` es opcional en el esquema, pero `superRefine` la exige cuando
`NODE_ENV=production` — que es el perfil de staging. Así que su ausencia **aborta la
validación y el arranque** de api y worker: falla rápido, que es lo que uno quiere.

La trampa está un paso antes, y de ahí que este runbook la nombre: si alguien no pone
`NODE_ENV=production`, el default es `development`, el esquema deja de exigir Redis,
`createRedisClient` cae a `ioredis-mock` y las colas quedan mudas en silencio. Se
comprueba que las dos variables están puestas en api y worker antes de darlos por
buenos. Detalle completo en
[§1.2 del inventario](coolify-staging-env-inventory.md).

### 1.3 `feelverse-staging-api`

Application desde `georgenton/psico-platform`, rama `main`, `build_pack: railpack`
(el mismo constructor que ya se usaba antes de la migración, con comandos
explícitos). Puerto interno
**3001** declarado. Healthcheck `GET /health` con start period generoso: arranca Nest,
valida el entorno y conecta Prisma antes de contestar.

**Con dominio público: `api-staging.feelverse.app`.** Esto corrige la versión previa
del plan. El navegador de la web y el móvil llaman a la API directamente (§9.6 del
inventario), así que una API privada dejaría sin funcionar Eco, el lector, la voz y el
Diario en las dos plataformas. No es un dominio de conveniencia.

`ALLOWED_ORIGINS` debe incluir `https://staging.feelverse.app`: `main.ts` pasa la
lista a `enableCors` con `credentials: true`, y sin el origen cada llamada del
navegador muere en el preflight.

Las variables, su clasificación y el contrato de arranque están en
[el inventario](coolify-staging-env-inventory.md). Lo que este paso añade es el
**orden**: el contrato de arranque son **26 variables**, y doce de ellas son barreras
que no aparecen en el esquema de env (§1.3 del inventario). Si faltan, el contenedor
no arranca y el despliegue entra en bucle de reinicio — así que se cargan **antes** de
desplegar, no después de ver el primer fallo.

#### El gate de migración

`prisma migrate deploy` se ejecuta como **`post_deployment_command` del recurso api**,
y en ningún otro sitio:

```
pnpm --filter @psico/api migrate:deploy
```

**Cómo comprobar que sigue configurado, y la trampa de hacerlo mal.** El
`get_application` del MCP devuelve `post_deployment_command_container` pero
**no** `post_deployment_command`. Son columnas distintas: la primera dice _en
qué_ contenedor correr el comando —`null` significa «el principal»— y la
segunda es el comando. Leer la primera y concluir que no hay ninguno es un
error fácil: lo cometí el 2026-10-25 y abrí una investigación entera sobre un
mecanismo que llevaba tres días funcionando. El valor real se lee de la base
de Coolify:

```bash
ssh syntavera-vps 'sudo -n docker exec -i coolify-db psql -U coolify -d coolify -tAF"|"' <<'SQL'
SELECT name, COALESCE(pre_deployment_command,'(vacío)'), COALESCE(post_deployment_command,'(vacío)')
FROM applications WHERE name LIKE 'feelverse-staging-%' ORDER BY name;
SQL
```

El 2026-10-25 devolvía el comando sólo en `feelverse-staging-api`, y vacío en
Web y en el **worker** — que es lo correcto: dos procesos migrando a la vez es
peor que ninguno, y la propia descripción del worker dice que no migra.

**Y para comprobar que de verdad corrió**, el log del despliegue lo dice. En
`txapvqx0dksszqb5vps1u0or` (API, 2026-10-25) los eventos van
`Rolling update completed` → `Executing post-deployment command` →
`docker exec <contenedor-nuevo>` → `71 migrations found` →
`No pending migrations to apply`. Ese orden es la ventana descrita abajo,
observada y no supuesta. Cómo sacar el log, en §1.

> **Corrección del 2026-10-22 — estaba en `pre_deployment_command` y no migraba.**
> Lo que sigue más abajo describía cuatro propiedades del hook _pre_. Una de ellas
> —«antes de que arranque código que dependa del esquema nuevo»— **nunca fue cierta**,
> y se descubrió promoviendo el lector: el despliegue terminó en verde con la migración
> 70 sin aplicar.
>
> La causa está en el código de Coolify 4.4.7, no en la configuración.
> `ApplicationDeploymentJob::run_pre_deployment_command()` resuelve
> `getCurrentApplicationContainerStatus()` —los contenedores **en ejecución**— y hace
> `docker exec` sobre uno de ellos. El hook _pre_ alcanza por tanto **siempre la imagen
> saliente**, cuyo `prisma/migrations` es el del commit anterior: `migrate deploy`
> encontró «69 migrations», todas aplicadas, y reportó éxito. `pre_deployment_command_container`
> no lo arregla: sólo elige _entre los que ya corren_.
>
> El comando pasó a `post_deployment_command`, que se invoca desde `post_deployment()`
> cuando esa misma consulta ya devuelve el contenedor **nuevo**. Comprobado en el
> despliegue `4upcnk3j9ccb6zchwprfrjoo`: el log dice `docker exec <app>-20261022T202442`
> y **«70 migrations found»** en vez de 69.
>
> Dos propiedades se ganan y una se pierde, y conviene tener las tres presentes:
>
> - se gana que el comando lee las migraciones **de la imagen que se está desplegando**;
> - se gana que el primer despliegue de un recurso nuevo ya no es un caso especial por
>   falta de contenedor previo —aunque sigue habiendo uno: si no hay ningún contenedor
>   en ejecución, el post también se omite en silencio;
> - **se pierde el orden**: el post corre _después_ de que el contenedor nuevo empiece a
>   servir, así que existe una ventana de segundos de código nuevo contra esquema viejo.
>
>   Esto decía «inocua para una migración aditiva; no para una destructiva», y esa
>   regla es cómoda pero falsa. Que la migración **añada** no dice nada sobre si el
>   código aguanta: una columna nueva es aditiva, y si el código que ya está sirviendo
>   la lee o la escribe, falla durante toda la ventana. La forma del DDL no es la
>   condición.
>
>   **La condición es que el código nuevo pueda funcionar contra el esquema anterior
>   hasta que la migración termine.**
>
>   Y aquí había un segundo error, más fino, en el remedio que esto proponía. Decía
>   «hacerlo tolerante: leer el campo nuevo como opcional». Eso suena bien y no
>   sirve: **durante la ventana la columna no existe**, y una consulta que la
>   nombra falla entera. No hay lectura opcional de una columna inexistente —
>   `SELECT "campoNuevo"` es `column … does not exist`, no `NULL`—, y con Prisma
>   basta con que el modelo la declare para que el cliente la incluya en el
>   `SELECT` de cualquier consulta sobre esa tabla. Un campo «opcional» en el
>   esquema de Prisma describe si acepta `NULL`, no si la base ya la tiene.
>
>   La condición, dicha en términos de lo que el proceso hace: **el código que
>   sirve durante la ventana no puede emitir ninguna consulta ni escritura que
>   dependa de la columna todavía inexistente** — ni leyéndola, ni filtrando por
>   ella, ni ordenando por ella, ni nombrándola en un `select` explícito. Lo que
>   se consigue es no referirla en absoluto hasta que la migración termine, y eso
>   normalmente obliga a partir el cambio en dos despliegues: primero el código que
>   funciona sin la columna, después el que ya depende de ella. Una migración
>   destructiva casi nunca lo cumple, y por eso la regla vieja acertaba por ese
>   lado; lo que erraba era el otro.
>
>   Este corte no añade migraciones, así que la ventana no se ejerció. La regla
>   queda escrita para el siguiente cambio de esquema, que es cuando engaña.
>
> Y se pierde algo más, dicho aparte porque es lo que más engaña: la llamada a
> `run_post_deployment_command()` está envuelta en `try/catch` que sólo deja un
> `Log::warning`, de modo que **una migración fallida deja el despliegue en verde**.
> Eso invalida el párrafo «Si la migración falla» de más abajo, corregido ahí mismo.
> Por eso existe `GET /api/health/ready` (§ al final de esta sección): la comprobación que
> no depende de que el despliegue se ponga rojo.
>
> **Regla, entonces: un despliegue de la API no se da por cerrado con el verde de
> Coolify.** Ese verde puede convivir con una migración que falló. Lo que lo cierra es
> `ready=true` **con `pending` y `failed` vacíos** — los tres, no sólo el primero: un
> `ready` sin mirar las listas es la misma confianza que se acaba de retirar, un escalón
> más abajo. Comprobado así el 2026-10-25 sobre `a31ddaa4`: `ready=true`, `reason=ok`,
> 71/71, las dos listas vacías.
>
> **Y el criterio se aplica por servicio, porque no hay un «commit servido».** Son
> tres cajas y pueden ir a tres alturas a la vez; comprobar una y hablar de «el
> despliegue» es cómo se da por cerrado lo que no se miró. Lo que cierra a cada una
> es distinto, y conviene no pedirle a una la prueba de otra:
>
> | Servicio            | Qué lo cierra                                                                                                                                              | Observado el 2026-10-26                                                                  |
> | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
> | API (`aft7nt3p…`)   | `ready=true` con `pending` **y** `failed` vacíos. Es la única que ejecuta migraciones                                                                      | `a31ddaa4` · `ready=true`, `reason=ok`, 71/71, listas vacías                             |
> | Web (`wwsluxas…`)   | Healthcheck HTTP en verde **más** una comprobación de contenido del artefacto: el verde sólo dice que el proceso responde, no qué sirve                    | `5dacedbd` · healthy, y las cinco cadenas del arreglo presentes en `/app/apps/web/.next` |
> | worker (`hwxntao…`) | Proceso vivo. **No tiene healthcheck y no debe tenerlo**: no escucha en ningún puerto, así que `running/unknown` es su estado correcto y no una incidencia | `5f209d79` · vivo; `running/sin-healthcheck`                                             |
>
> La versión de cada uno se lee de la **etiqueta de su imagen**, no por HTTP:
> `/api/health` es 404 por diseño y `/health` no trae SHA. Y una diferencia entre
> repositorio y servicio se justifica comparando archivos, no commits: al worker le
> faltaban tres services de la API cuya ausencia es inocua porque **ninguno está en
> su grafo de módulos**, y eso se comprueba leyendo qué importa `jobs/worker.module.ts`.
>
> El cambio se hizo por SQL sobre `coolify-db` porque no hay token de la API de Coolify
> a mano, así que **no generó el evento de auditoría** de la interfaz. Preimagen en
> `/root/coolify-preimage/api-hooks-20261022T202409Z.csv`.

**Para comprobar que está guardado**, hay que preguntárselo al API crudo, no al MCP: el
envoltorio del MCP recorta los campos de configuración y por eso parece que no existen.

```bash
coolify-api.sh applications/<uuid> | jq '{pre_deployment_command, post_deployment_command, build_command, start_command}'
```

`is_auto_deploy_enabled` e `is_preview_deployments_enabled`, en cambio, no los proyecta
**ninguna** de las dos vías: se escriben por `PATCH` y se comprueban por conducta —
`list_deployments` y mirar si algún despliegue trae `is_webhook: true` después de haberlos
apagado.

> **HISTÓRICO — describe el hook `pre`, retirado el 2026-10-22.** Se conserva porque
> explica por qué la migración no va en el `start`, que sigue vigente (propiedades 1, 3
> y 4). La **propiedad 2 nunca fue cierta** y es la que obligó al cambio: el comando
> alcanzaba el contenedor saliente. El procedimiento vigente es el de
> `post_deployment_command`, descrito en la corrección de arriba.

Cuatro propiedades, y ninguna es accidental:

1. **Exactamente una vez por despliegue.** Coolify corre el pre-deployment command una
   vez, **dentro del contenedor actual de la aplicación**, antes de sustituirlo por el
   nuevo. Si estuviera en el `start` de la aplicación, N réplicas lo lanzarían N veces
   en paralelo. Prisma toma un advisory lock, así que no corromperían el esquema, pero
   sí se serializarían esperándose y una migración lenta se convertiría en un arranque
   fallido por timeout.
2. **Antes de que arranque código que dependa del esquema nuevo.** Es lo que
   «pre-deployment» significa; por eso no va en el `start`.
3. **Sólo en api, nunca en worker.** Los dos comparten build y base. Si los dos lo
   ejecutaran, dos despliegues simultáneos competirían por el mismo lock sin que nadie
   lo necesite. El worker declara `pre_deployment_command` vacío, como ya hacía
   antes de la migración.
4. **Nunca encadenado.** Ese `&&` es exactamente cómo una migración de esquema y una
   reescritura de contenido curado llegaron juntas a producción una vez. Sin seed, sin
   backfill, sin ingesta: un comando.

#### ⚠️ El primer despliegue NO migra

> **HISTÓRICO respecto a su causa, y probablemente resuelto.** Con el hook en `post`,
> `getCurrentApplicationContainerStatus()` se consulta cuando el contenedor NUEVO ya
> está arriba, así que en un primer despliegue sí hay dónde ejecutar el comando y
> debería migrar. Se deduce del código, **no se ha comprobado en un primer despliegue
> real**, de modo que el procedimiento de dos pasos de más abajo sigue siendo el
> conservador hasta que alguien lo mida. Lo que NO cambia es el final de esta sección:
> un despliegue puede terminar en `finished` sin que nadie avise de nada, y con el hook
> en `post` eso ahora incluye el caso en que la migración **falla**.

Como el comando corre **dentro del contenedor actual**, cuando no hay contenedor actual
no hay dónde correrlo: Coolify **lo omite**, y el despliegue termina en `finished` sin
avisar de nada. El primer despliegue de un recurso nuevo es exactamente ese caso.

Esto se midió, no se supone. En staging, el 2026-10-01:

| Despliegue                       | Contenedor previo | Pre-deployment | Resultado en la base                                  |
| -------------------------------- | ----------------- | -------------- | ----------------------------------------------------- |
| `cwqwogpx3dipdsyou4ksdy2q` (1.º) | no existía        | **omitido**    | 0 tablas · sin `_prisma_migrations` · sin pgvector    |
| `xrcgdgjce1etwhury6l3zs3f` (2.º) | corriendo         | **ejecutado**  | 69 migraciones en 1,2 s · 101 tablas · pgvector 0.8.6 |

La API del primero arrancó sana y respondió `/health` 200 **con la base vacía**: los
endpoints que no tocan Postgres funcionaban y los que sí devolvían 500. Un `/health`
verde no dice nada sobre el esquema.

El recorrido de §2.6 lo habría detectado, pero exige crear una cuenta. Para saber sólo si
el esquema existe basta una lectura pública, sin cuenta y sin escribir nada:

```bash
# 200 con catálogo (aunque esté vacío) = esquema aplicado. 500 = sin migrar.
curl -s -o /dev/null -w '%{http_code}\n' https://api-staging.feelverse.app/api/books
```

**Desde el 2026-10-22 hay una respuesta directa**, y es la que conviene usar: el catálogo
sólo dice «alguna tabla existe», mientras que esto compara las migraciones **que la
imagen trae** contra las que la base tiene aplicadas.

```bash
# 200 = el esquema está al día para ESTA imagen.
# 503 = no lo está, y `details.pending` nombra las que faltan.
curl -s -w '\n%{http_code}\n' https://api-staging.feelverse.app/api/health/ready
```

Es **pública** porque lo que necesita preguntarlo —un gate de despliegue, un smoke
posterior a la promoción— no puede autenticarse, y los nombres de migración ya están en
un repositorio público. A diferencia de `/health`, **sí tiene límite**: 60 por minuto y
un veredicto cacheado 5 s, porque toca Postgres y el disco y una petición pública no
puede significar una consulta sin cota. Un sondeo autorizado cada 5 s pide 12 por
minuto, así que el límite no le estorba. **Falla cerrada**: un inventario de migraciones
inválido —inexistente, vacío, o con un directorio al que le falta su `migration.sql`— y
un ledger ilegible responden 503, nunca 200. Eso es exactamente el fallo del 2026-10-01,
cuando `/health` respondió 200 contra una base vacía.

**Qué significa un 200, y qué no.** Compara un INVENTARIO DE NOMBRES contra el ledger de
Prisma: «cada migración que esta imagen trae está registrada como aplicada aquí». No es
una comprobación de drift del esquema ni de integridad de los datos — una columna
borrada a mano, el SQL de una migración editado después de aplicarse o una restricción
desactivada en psql dejan el ledger de acuerdo con la carpeta y esta sonda en verde.
Conviene mantener la promesa estrecha.

**Lo que NO es:** el gate del despliegue. Coolify sondea `health_check_path` desde
`rolling_update()`, y sólo _después_ llega a `post_deployment()`, que es donde corre la
migración. Apuntar el gate a `/api/health/ready` haría que **todo despliegue con migración
pendiente se quedara colgado**: la puerta esperaría un esquema que sólo el paso de
después puede aplicar. Pasa a ser correcto —y es un cambio de una línea en
`health_check_path`— el día que la migración corra antes del healthcheck: un recurso
_migration job_ aparte, o aplicarla antes de que el servidor escuche. Esa decisión sigue
abierta; `/health` se mantiene como liveness y no consulta el esquema, con una prueba que
falla si alguien se lo añade.

**Para un entorno nuevo**, entonces, no se confía en que el primer despliegue migre:

1. desplegar una vez — crea el contenedor, la base queda sin esquema;
2. **redesplegar** — ahora sí corre `migrate deploy` contra la base vacía;
3. verificar `_prisma_migrations` antes de dar el entorno por listo.

Un _migration job_ explícito (recurso aparte que corra sólo el comando) evitaría el doble
paso, al coste de un recurso más que mantener sincronizado con el build. Sin decidir.

**El contenedor tiene que poder ejecutar el comando.** `prisma` es `devDependency`, así
que si el runtime se construyera con dependencias de producción podadas, el comando
fallaría con `command not found` en vez de migrar. Con Railpack hoy no se poda: node,
pnpm y la CLI de Prisma resuelven dentro del contenedor por `/mise/shims`. Un detalle
con filo: `/etc/profile` sobrescribe el `PATH` y tira `/mise/shims`, así que el comando
funciona bajo `sh -c` y `bash -c` y **falla** bajo `sh -lc` o `bash -lc`. Coolify usa la
primera forma. Si una versión futura cambiara a un shell de login, el síntoma sería
`pnpm: command not found` y el arreglo, fijar el `PATH` en el propio comando.

**Si la migración falla.** ⚠️ **Corregido el 2026-10-22.** Esto era cierto con el hook
_pre_. Con el comando en `post_deployment_command` ya **no** lo es: el contenedor nuevo
está sirviendo antes de que el comando corra, y su fallo sólo deja un `Log::warning`, así
que **el despliegue queda en verde y el esquema viejo sigue en pie**. No hay señal
automática: hay que ir a buscarla con `GET /api/health/ready` o mirando el log del
despliegue. Entonces:

- se lee el error en el log del despliegue, no se reintenta a ciegas: una migración
  que falla dos veces falla por la misma razón;
- si dejó el registro `_prisma_migrations` a medias, la fila queda marcada como
  fallida y `migrate deploy` se niega a seguir hasta resolverla — con
  `prisma migrate resolve --rolled-back <nombre>` **tras** entender por qué falló.
  Ese es el mismo procedimiento del incidente del 2026-06-01, donde ficheros de
  migración corruptos pararon el despliegue;
- ninguna migración destructiva se ejecuta automáticamente. Cuando una lo requiera:
  **expand → deploy → contract**, en despliegues separados, y el paso _contract_ nunca
  en el mismo despliegue que introduce el código que deja de usar la columna.

#### Migrar no siembra: tres cosas distintas

Tras migrar, el catálogo queda **vacío**, y eso es correcto. Son tres mecanismos
separados y ninguno de los dos últimos corre en un despliegue:

| concepto      | fichero                         | lo invoca                   | toca                                                  | ¿en despliegue? |
| ------------- | ------------------------------- | --------------------------- | ----------------------------------------------------- | --------------- |
| **migración** | `prisma/migrations/*`           | `prisma migrate deploy`     | esquema (DDL), registrado en `_prisma_migrations`     | **sí**          |
| **seed**      | `prisma/seed.ts`                | `seed:staging:catalog`      | catálogo: libros, autores, capítulos, prompts         | no              |
| **fixture**   | `prisma/seed-test.ts`           | `seed:staging:qa-users`     | sólo `User` — tres cuentas `.test`                    | no              |
| **demo**      | `scripts/seed-demo-users.mjs`   | `seed:staging:demo-users`   | cuentas demo + actividad sintética                    | no              |
| **ánimo**     | `scripts/seed-mood-history.mjs` | `seed:staging:mood-history` | `MoodLog` retrodatado de **una** cuenta `@psico.test` | no              |

**Migrar no es sembrar, y nunca se vuelven a encadenar.** `migrate deploy` es un
paso de despliegue; sembrar es una operación administrativa que reescribe
catálogo curado. Encadenarlas (`migrate deploy && seed`) es exactamente lo que
C.0A1 quitó del pre-deploy, así que no se escribe esa línea ni «sólo esta vez».

#### Sembrar staging

Un comando por objetivo, y **no existe un «sembrar todo»**: refrescar catálogo no
puede significar además acuñar logins. El wrapper comprueba que la caja es
staging y aplica la autorización **sólo al proceso hijo** — nunca se exporta a tu
shell, nunca se escribe en un fichero y **nunca** se añade a las variables de
Coolify, que es cómo una autorización efímera se convierte en un bypass
permanente.

```bash
# catálogo (libros, capítulos, prompts, terapeutas)
pnpm --filter @psico/api seed:staging:catalog

# cuentas QA — acuña logins, uno con rol ADMIN
QA_USER_PASSWORD='…' pnpm --filter @psico/api seed:staging:qa-users

# cuentas demo con actividad sintética
DEMO_USER_PASSWORD='…' pnpm --filter @psico/api seed:staging:demo-users

# historial de ánimo retrodatado para UNA cuenta sintética
pnpm --filter @psico/api seed:staging:mood-history -- --email=demo-recuperando@psico.test
```

`seed:staging:mood-history` lleva una **segunda** barrera que los demás no
necesitan: escribe emociones sintéticas marcadas `moodEligibleForDynamics`, así
que cambia lo que el Mapa Emocional dice de esa persona. En una caja desplegada
sólo acepta direcciones `@psico.test`, **aunque la autorización esté puesta** —
autorizar el host no es autorizar cada cuenta guardada en él. En producción es
negación dura, incluso para `@psico.test`. En local no se impone el namespace:
apuntarlo a tu propia cuenta de desarrollo es el uso normal.

`--reset` pasa por exactamente las mismas barreras; no hay un camino aparte.

Si la caja no es staging, el wrapper se niega y dice por qué: producción tiene su
propia decisión (y los fixtures de cuentas la rechazan de plano, sin variable que
lo levante), una caja desplegada que no declara `PSICO_ENV` se niega sin remedio
por línea de comandos —se arregla declarando el recurso—, y una caja local no
necesita autorización ninguna.

Los **fixtures de cuentas acuñan credenciales vivas**, una con rol `ADMIN` que
abre el back-office de Pulso, y una caja desplegada responde a internet: staging
también. Desde [ADR 0025](../adr/0025-qa-user-fixture-credential-posture.md) la
contraseña **no tiene default** — la generas tú, la guardas en tu propio gestor
de secretos y no la commiteas. Al cerrar la ventana de pruebas,
`seed:test:wipe` (mismo interruptor, sin contraseña — borrar no puede ser más
difícil que haber creado).

Para correr el seed a mano sin el wrapper, la autorización va **delante del
comando**, para esa única invocación:

```bash
ALLOW_STAGING_BOOTSTRAP_SEED=1 pnpm --filter @psico/api seed:catalog
```

**En Prisma 7 nada encadena el seed.** La documentación lo dice sin ambigüedad: «In
Prisma ORM v7, seeding is only triggered explicitly by running `npx prisma db seed`.
Automatic seeding during `prisma migrate dev` or `prisma migrate reset` has been
removed.» Y `migrate deploy` nunca sembró, ni antes ni ahora.

> **Corrección.** La bitácora del 2026-07-13 afirma que `prisma migrate deploy` (Prisma 7)
> encadena el seed vía `migrations.seed`. Eso es falso: es precisamente lo que v7 eliminó.
> Verificado en staging el 2026-10-01 — `ts-node` y `prisma/seed.ts` **están** en la imagen,
> así que el seed podría haber corrido, y tras un `migrate deploy` limpio el catálogo tenía
> cero filas. El P2002 que esa sesión observó era real, pero su mecanismo no era éste; sin
> el log de aquel despliegue no se puede cerrar el porqué. El arreglo que hizo —volver
> `seed.ts` idempotente y no destructivo— sigue siendo correcto por sus propios motivos.

Consecuencia operativa: un entorno recién migrado necesita `prisma db seed` **explícito**
para tener catálogo, y `seed:test` para tener cuentas. Ninguno de los dos debe colgarse del
pipeline de despliegue sin decidirlo a propósito.

### 1.4 `feelverse-staging-web`

Application, mismo repositorio y rama. Puerto interno **3000**. Dominio
`staging.feelverse.app` — y **sólo** ése: `feelverse.app` ya resuelve a este VPS, así
que escribirlo aquí publicaría staging en el hostname de producción al instante (§10
del inventario). Healthcheck `GET /api/health`.

Las `NEXT_PUBLIC_*` se inlinean en el bundle al construir, así que tienen que estar
disponibles **en build**, no sólo en runtime — y la API documentada de Coolify no puede
marcarlas. La lista exacta y el gate están en
[§12 del inventario](coolify-staging-env-inventory.md): **Web no se despliega** hasta
que esas casillas estén marcadas en la UI.

Y sólo `staging.feelverse.app` en el campo de dominio. Nunca `feelverse.app`: su DNS ya
resuelve a este VPS, así que escribirlo aquí publicaría staging en el hostname de
producción al instante.

### 1.5 `feelverse-staging-worker`

Application, mismo build, arranque distinto (ADR 0010): `node apps/api/dist/worker`.

**Cuidado con el dominio autogenerado.** Si se crea la aplicación **sin** enviar el campo
`domains`, Coolify le asigna uno del comodín del servidor (`<uuid>.syntavera.dev`) —
medido. Se envía vacío a propósito y se verifica que `fqdn` queda `null`.
Sin puerto, sin dominio, **sin healthcheck HTTP posible** — no escucha. Su salud se
observa por logs y por profundidad de colas.

Mismas variables que la API, **sin** `PORT`.

### Los tres se despliegan de uno en uno

**No en paralelo.** Medido el 2026-10-25: lanzados los tres a la vez, **los
tres** fallaron a los ~3m45s, en el mismo segundo, con

```
ERROR: failed to build: failed to receive status:
rpc error: code = Unavailable desc = error reading from server: EOF
```

Eso es el demonio de buildkit cayéndose, no un fallo del código: aparece justo
al arrancar `nest build`, después de que tsup compile `@psico/types` (275 KB de
DTS) y `@psico/crypto`. Son tres compilaciones de TypeScript a la vez sobre un
VPS de 11 GiB con ~5 GiB ya ocupados por los servicios en marcha. De uno en
uno —API, esperar, worker, esperar, Web— los tres terminan sin tocar nada más.

Mientras falla, Coolify **conserva la versión anterior sirviendo** («Removing
the new version of your application»), así que un fallo de build no deja el
entorno roto: lo deja como estaba.

**Y para leer por qué falló:** `get_deployment` del MCP pide `read:sensitive`,
que los tokens de este proyecto no tienen, y el contenedor del build se borra
al acabar. El log está en la base de Coolify:

```
sudo -n docker exec coolify-db psql -U coolify -d coolify -tAc \
  "SELECT logs FROM application_deployment_queues WHERE deployment_uuid='<uuid>'"
```

La misma tabla da el `status` (`in_progress` · `finished` · `failed`), que es
la forma barata de vigilar un despliegue en curso.

---

## 2 · VALIDATE

Hasta aquí sólo se ha comprobado que los contenedores arrancan. Esto comprueba que
el despliegue es el que creemos.

### 2.1 Que ningún servicio privado esté publicado

```bash
docker ps --format '{{.Names}}\t{{.Ports}}'
```

Ni 5432, ni 6379, ni el worker, ni nada que no sea Traefik. Si aparece un puerto
publicado, se corrige antes de continuar.

### 2.2 Que el entorno sea el que se cree que es

Esto es lo que convierte «se puso la variable» en evidencia observable:

```bash
curl -s https://staging.feelverse.app/api/health      # web
curl -s https://api-staging.feelverse.app/health      # api
# environment debe decir exactamente "staging" en la primera
```

Y que el navegador pueda hablar con la API, que es de lo que dependen Eco, el lector,
la voz y el Diario:

```bash
curl -si -X OPTIONS https://api-staging.feelverse.app/api/home \
  -H 'Origin: https://staging.feelverse.app' \
  -H 'Access-Control-Request-Method: GET' | head -12
# access-control-allow-origin debe reflejar el origen de la web
```

Y para la API y el worker a la vez, que es donde un despliegue a medias se ve:

```
GET /api/health/emotional-map     (ADMIN)
```

`api.environment` y `worker.environment` deben decir `staging` los dos, con `match:
true`. Un heartbeat viejo cuenta como desacuerdo, no como acuerdo: ausencia de
evidencia no es evidencia de acuerdo.

Si `environment` dijera `development` o `production`, se para. Ese es el fallo que
toda la barrera de `PSICO_ENV` existe para impedir.

### 2.3 Que los dos procesos corran el mismo commit

En los logs de arranque de la API:

```
GUIDE_START_LOCK_PROTOCOL=lineage-v2 BUILD_SHA=<12 hex> REPLICA=<id>
EXPERIENCE_BINDING_PROTOCOL=… BUILD_SHA=<12 hex> REPLICA=<id>
```

`BUILD_SHA` no puede decir `unknown`. Si lo dice, Coolify no está inyectando
`SOURCE_COMMIT` y hay que poner `RELEASE_SHA` explícitamente en el build: los gates
C.0B2 y C.3A leen ese valor para demostrar que ninguna réplica vieja sigue sirviendo,
y con `unknown` en todas no distinguen el binario nuevo del viejo.

### 2.4 Que los prototipos no estén publicados

```bash
curl -so /dev/null -w '%{http_code}\n' https://staging.feelverse.app/prototipos/lectura-guiada
curl -so /dev/null -w '%{http_code}\n' https://staging.feelverse.app/prototipos/book-experience
```

En staging deben responder 200 —es la superficie de revisión de diseño—. En
**producción** las dos deben dar 404, y eso se comprueba en
el paso 5, no aquí.

### 2.5 Que las integraciones estén donde se cree

```
GET /api/health/integrations      (ADMIN)
```

Devuelve booleanos, nunca valores. Se revisa la bandera `stub`: marca una clave que
parece de prueba, que es cómo una caja mal configurada pasa por buena.

**Es ADMIN-only**, así que en un entorno recién creado — sin cuentas todavía — no se puede
usar. Y «configurada» no es «funciona»: la bandera sólo dice que la variable no está
vacía. En staging el 2026-10-01, las cuatro variables de R2 estaban presentes y la subida
fallaba igual, porque una llevaba el valor de otra.

Para R2 concretamente, el smoke que sí lo demuestra se ejecuta **dentro del contenedor**,
de modo que las credenciales nunca salen de él ni aparecen en una terminal:

```js
// PUT → GET → DELETE sobre staging-smoke/<id>, con dos salvaguardas que no son opcionales:
//  1. se niega si R2_BUCKET_NAME no es exactamente el bucket de staging;
//  2. tras el DELETE hace un GET y espera un 404 — borrar sin comprobar no es borrar.
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
const EXPECTED = "syntavera-feelverse-staging-media";
if (process.env.R2_BUCKET_NAME !== EXPECTED) process.exit(3);
```

El fichero va a `/app/apps/api/` y no a `/tmp`: Node resuelve `node_modules` desde el
directorio del script hacia arriba, y desde `/tmp` no encuentra `@aws-sdk/client-s3`.

#### 2.5.1 Correo: siete estados, cerrados el 19-11

**El 2026-11-19 por la noche este frente se cerró con recepción real, y el
propietario lo aceptó.** Hasta esa tarde faltaba un paso —pegar el valor de la
credencial de Resend—, y lo dio Jorge: una **intervención manual hecha una vez
en esa tarea**, no una política nueva ni un permiso permanente. Una clave de API
no se transcribe, ni completa ni en fragmentos, así que ese valor sale de la
cuenta del proveedor y entra en Coolify por su mano.

«El correo funciona» son **siete** afirmaciones distintas, y conviene conservarlas
separadas: las cuatro primeras son configuración, y sólo las tres últimas
describen lo que le pasa a una persona.

| Estado                              | Qué lo acredita                                                                                            | Hoy                                                           |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **1 · configurado**                 | los registros de envío que pide la cuenta del proveedor, publicados en la zona                             | ✅ 19-11                                                      |
| **2 · verificado por el proveedor** | la **propia cuenta** marca el dominio como verificado; no lo decide un `dig` nuestro                       | ✅ 19-11, 15:25 (UTC-5)                                       |
| **3 · credencial efectiva**         | la clave instalada **sobre** una lista de destinatarios ya escrita, y los dos procesos arrancando con ella | ✅ 19-11 — ver el arranque y el despliegue, abajo             |
| **4 · aceptado por el proveedor**   | el envío sale de nuestro lado: el registro de Resend lo acusa                                              | ✅ 19-11, **tres** mensajes en esa ejecución                  |
| **5 · mensaje recibido**            | una entrega real en la bandeja autorizada                                                                  | ✅ 19-11 en `qa@syntavera.dev`, y **en la bandeja principal** |
| **6 · cuenta recuperada**           | recepción → enlace → contraseña nueva → **acceso con ella**, con sus dos controles                         | ✅ 19-11 (recorrido abajo)                                    |
| **7 · el worker entrega**           | un correo que **no** lo dispara una petición HTTP, sino la cola: es otro proceso y es otra ruta            | ✅ 19-11, por **exportación de datos**                        |

**El orden del 3 no es casual.** La decisión de a quién se le puede escribir
—la guarda de destinatarios— se tomó y se escribió **antes** de que la
credencial existiera, en los dos recursos que mandan correo. Por eso «credencial
efectiva» describe la clave puesta **sobre** una lista que ya acotaba el alcance,
y no una clave suelta: el motivo está en el orden de las escrituras, más abajo.

**El arranque, leído en los dos procesos** (API y worker):

```
Resend client initialised (from=no-reply@feelverse.app)
[correo] restringido a 1 destinatario(s) autorizado(s)
```

El número es el de **entradas** de la lista: decía 1 el 19-11 y dice **3**
desde el 23-11 (las tres direcciones de QA). Las dos líneas juntas son el estado
que se busca: hay transporte **y** está acotado. Una sola de las dos no dice nada — la primera sin la segunda sería una
clave sin lista, y la segunda sin la primera, una lista sin transporte.

**Desplegado**, de uno en uno: `dbce7e39` trajo la lista y el comprobador de
destinatario; con la credencial instalada se redesplegaron **API y worker a
`6fe5ff3f`**, que es lo que sirve. La API informó `ready=true`, `reason=ok`,
**71/71** y `pending` y `failed` vacíos; el worker arrancó con sus **12 colas** y
«Awaiting jobs from Redis…», que es la única señal que da. **La Web no se tocó**
—sigue en `0ae5db7d`— porque no manda ningún correo.

##### El recorrido de recuperación, paso a paso

Contra `qa@syntavera.dev`, con una cuenta creada para esto:

| Paso                                  | Resultado                                     |
| ------------------------------------- | --------------------------------------------- |
| registro                              | **201**                                       |
| verificación recibida y abierta       | `emailVerified: true` en la base              |
| recuperación pedida **desde la app**  | correo recibido, también en bandeja principal |
| contraseña nueva                      | **204**                                       |
| acceso con ella, en **sesión limpia** | **200**                                       |
| el enlace **ya usado**                | **410 `TOKEN_INVALID_OR_EXPIRED`**            |
| la contraseña **anterior**            | **401 `UNAUTHORIZED`**                        |

> **Que el último sea 401 y no 429 es la mitad del valor de esa fila.** Un 429
> sería bloqueo por intentos y **no** probaría que la contraseña dejó de servir:
> probaría que el limitador funciona, que es otra cosa. Los límites son
> estrechos y conviene tenerlos presentes al diseñar esta comprobación:
> `login` **5 por 15 min** y `forgot-password` **3 por hora**, los dos por IP.
> Un recorrido que gaste intentos antes de la última fila se queda sin poder
> cerrarla.

##### El worker, comprobado por exportación de datos

El worker manda correo desde la cola, así que **no** se acredita con el mismo
recorrido. Se usó `POST /api/user/data-export` desde el perfil:

```
Building data export… → [email sent] to=qa@syntavera.dev → READY · 2306 bytes uploaded
```

El aviso enlaza a `staging.feelverse.app/dashboard/perfil` y **pide iniciar
sesión**: el fichero **no** viaja en un enlace público. Enfriamiento de **30
días por cuenta**, que conviene saber antes de planear una segunda pasada.

> **Y la vía que parecía más corta no sirve.** El **cambio de dirección hacia la
> propia dirección** no llega a encolar nada:
> `users.service.ts:518-522` lanza `ConflictException("Email already in use")`
> si **cualquier** usuario tiene esa dirección —incluido el que la pide—, así
> que responde **409 antes** de tocar la cola. Medido; no deducido.
>
> **Desde #887 (25-11) ni eso:** el cambio de dirección está retirado porque no podía
> terminar, y responde `503 EMAIL_CHANGE_UNAVAILABLE` antes de leer nada. La vía para
> probar la ruta del worker sigue siendo la exportación.

##### La restricción aguantó

En el registro del proveedor de esa ejecución hay **tres mensajes y los tres van
a la misma dirección autorizada**. Ninguno a un tercero. Es la comprobación que
distingue «el correo sale» de «el correo sale sólo a quien se decidió».

> ##### ⚠️ `EMAIL_FROM` admite sólo la dirección pelada
>
> `EMAIL_FROM` se valida como `z.string().email()`, y la validación de entorno
> es **fatal al arrancar**. Un remitente con nombre —`FeelVerse <no-reply@feelverse.app>`,
> que es la forma habitual en otros productos— hace que **la API y el worker no
> arranquen**, con `• EMAIL_FROM: Invalid email address` en el registro. No es
> un correo que sale mal: son dos servicios que no suben, y con ellos el lector,
> Eco y el diario.
>
> El valor es `no-reply@feelverse.app`: dirección pelada, sin nombre y sin
> ángulos. Si hace falta un nombre visible, se decide en la plantilla, no aquí.

> ##### ⚠️ Confirma qué contenedor sirve ANTES de probar
>
> La segunda trampa que costó tiempo el 19-11, y no se ve venir: se registró una
> cuenta mientras la **actualización progresiva** de Coolify aún servía el
> contenedor **anterior**, sin credencial. El registro respondió 201 y el correo
> de verificación se retuvo, como debía.
>
> Lo que lo convierte en un callejón es que **`sendVerificationEmail` sólo se
> dispara desde `register()`**: no hay ninguna vía de reemisión, ni por pantalla
> ni por API. Esa cuenta se queda sin verificar para siempre, así que **hubo que
> rehacerla**.
>
> Antes de registrar nada, se lee la imagen que el contenedor está sirviendo de
> verdad —no la que el despliegue dice haber terminado— y se comprueba el
> arranque. Un despliegue «terminado» y un contenedor «sustituido» no son el
> mismo instante.

##### Por qué la clave sola no es el interruptor

**Y es por diseño.** Hasta el 2026-11-17 la clave sí era el interruptor, y eso
hacía insegura la operación más sencilla del mundo: pegar `RESEND_API_KEY` en
staging.

Cinco superficies mandan correo, y lo que importa es **quién las dispara**:

| Correo                                    | Lo dispara        | Va a                                 |
| ----------------------------------------- | ----------------- | ------------------------------------ |
| verificar cuenta · restablecer contraseña | la propia persona | ella                                 |
| cambio de dirección (retirado, #887)      | la propia persona | ella                                 |
| exportación lista                         | ella lo pidió     | ella, más tarde                      |
| revisión de autoría aprobada / rechazada  | un **ADMIN**      | un **tercero**: el autor             |
| **digest semanal**                        | un **cron**       | **cada** cuenta con el digest activo |

La última basta ella sola: teclear una credencial habría hecho que el siguiente
lunes saliera un digest a cada cuenta de la base de staging con
`weeklyReport=true` — cuentas de prueba de meses pasados y cualquier dirección
real que haya quedado ahí. Eso no es una prueba de correo; es una comunicación
no autorizada, y no se deshace.

> El **aviso de inactividad** no manda correo: es push, y su propio código lo
> dice. Una versión anterior de esta sección lo contaba entre los caminos de
> correo y hablaba de «cuatro que nadie dispara». Era falso, y el recuento
> inflado no hacía falta: el digest lo justifica solo.

Fuera de producción, quien abre el correo es **`EMAIL_ALLOWLIST`**:

| `RESEND_API_KEY` | `EMAIL_ALLOWLIST` | `PSICO_ENV`  | Qué sale                                     |
| ---------------- | ----------------- | ------------ | -------------------------------------------- |
| ausente          | —                 | cualquiera   | nada; el correo se escribe en el registro    |
| presente         | **vacía**         | `staging`    | **nada** (`RETENIDO`), y el arranque lo dice |
| presente         | con entradas      | `staging`    | sólo a esas direcciones                      |
| presente         | vacía             | `production` | a cualquier usuario — sólo con la decisión 9 |
| presente         | con entradas      | `production` | sólo a esas direcciones (canario)            |

Formato: direcciones completas (`qa@dominio.com`) o sufijos con arroba
(`@dominio.com`), separados por comas. Un dominio suelto (`dominio.com`) se
**rechaza** a propósito: `endsWith` también aceptaría `x@notdominio.com`.

Y la variable tiene **tres** estados, no dos — la confusión entre los dos
primeros fue un agujero real, cerrado el 17-11:

| Estado       | Qué es                               | Qué hace                                                    |
| ------------ | ------------------------------------ | ----------------------------------------------------------- |
| **ausente**  | nadie la puso; una vacía cuenta aquí | en producción abre a tus usuarios: requiere la decisión 9   |
| **ilegible** | hay valor y nada utilizable          | **no abre en ningún entorno**, producción incluida          |
| **usable**   | al menos una entrada bien formada    | restringe; mezclar válidas con ilegibles **no amplía** nada |

El arranque dice el estado que sea, y el informe de salud deriva del mismo dato,
así que no pueden discrepar.

##### El orden de las escrituras: la lista ANTES que la clave

**Es al revés de lo que parece**, y por eso se escribe. Esta receta **ya se
ejecutó entera** el 19-11, y se conserva porque hay que repetirla con cada
persona que entre al piloto:

```bash
# 1. PRIMERO la bandeja autorizada, en los DOS recursos que mandan correo: la
#    API y el worker. La Web no manda ninguno; el worker SÍ, porque el digest
#    semanal corre ahí.
#      EMAIL_ALLOWLIST=<la bandeja autorizada>        ← hecho el 19-11
# 2. DESPUÉS la credencial y el remitente, en esos mismos dos:
#      RESEND_API_KEY=<...>   EMAIL_FROM=no-reply@feelverse.app
#                                                     ← hecho el 19-11 por Jorge
# 3. Desplegar API y worker, de uno en uno (§1.5).
#                                                     ← hecho el 19-11 (6fe5ff3f)
```

Si se invierte, hay una ventana en la que la clave está puesta y la lista no.
Esa ventana es **segura por construcción** —sin lista no sale nada fuera de
producción— pero el arranque la informará como incidencia, que es lo correcto:
hay clave y el correo está retenido.

El 19-11 se siguió ese orden de forma literal: `EMAIL_ALLOWLIST=qa@syntavera.dev`
se escribió en la API (`aft7nt3p6wsormno2cejtavj`) y en el worker
(`hwxntaqogysfzgt1ehqq3ufl`) **antes de que la credencial existiera**. No es
ceremonia: así no hay ningún instante en el que la clave esté puesta sin que la
lista acote a quién se le puede escribir.

> **Y el paso 1 vuelve con cada persona.** La guarda restringe por **dirección
> exacta**, así que el recorrido cerrado con `qa@syntavera.dev` **no habilita el
> correo de nadie más**: cada participante del piloto necesita **su propia
> entrada** en `EMAIL_ALLOWLIST`, en **API y worker**, **conservando** las
> anteriores. Quitar sin querer la bandeja de QA dejaría sin correo justamente
> el recorrido que acredita que el transporte funciona.

##### Cómo se comprueba sin enviar nada

Dos lecturas, y hacen falta las dos. La primera, por HTTP:

```
GET /api/health/integrations      (ADMIN) → mailRecipients
```

`mode` dice `no-key` · `withheld` (hay clave, no sale nada) · `allowlisted`
(restringido) · `open` (cualquiera). `recipients` **cuenta** las entradas y
nunca las enumera: una dirección es un dato personal y este informe lo lee
cualquier ADMIN. El arranque imprime la misma frase en el registro del
contenedor.

La segunda, **dentro** de cada contenedor, con `scripts/check-mail-recipient.cjs`
y la dirección por `stdin` — que es la que acredita lo que la guarda haría con
una dirección concreta, no sólo en qué modo está. Resuelve el entorno con el
mismo `resolveEnvironment()` que usa el servicio, así que no puede discrepar de
él. Medido el 19-11 en **los dos**, API y worker:

| Caso                                | Resultado               |
| ----------------------------------- | ----------------------- |
| la dirección autorizada, exacta     | `SÍ SALE (allowlisted)` |
| la misma con **una letra cambiada** | `NO SALE`               |
| un tercero cualquiera               | `NO SALE`               |

Los tres con `estado=usable entradas=1 entorno=staging`. El caso de la errata es
el que importa: una lista que aceptara «parecido» no sería una lista, y es el
control que distingue una guarda de una buena intención.

Las dos lecturas siguen siendo la forma de comprobar una dirección **nueva** sin
enviarle nada, que es lo que hará falta con cada persona del piloto. Lo que
cambia tras el 19-11 es el modo esperado: `allowlisted` con tantas entradas como
direcciones autorizadas haya, no `withheld`.

**Y antes de habilitar nada, la cola** — paso de la habilitación, conservado
porque vuelve a aplicar el día que se incorpore otra credencial o se reabra el
frente. El 19-11, antes de escribir la clave, la cola `email` estaba **vacía**
(`wait`, `delayed` y `failed` a cero), así que no había trabajo acumulado
esperando para salir de golpe. Los `delayed=1` de las otras colas son la **única
ocurrencia futura** de cada planificador, no trabajo atascado: conviene no
leerlos como cola pendiente.

`APP_URL=https://staging.feelverse.app` en los dos contenedores, que es de donde
sale el enlace del digest desde #863 — comprobado ahí mismo, porque un enlace
correcto en el repositorio y mal en el contenedor se envía igual.

##### Qué hay montado: dos proveedores, dos oficios

Decisión registrada el **2026-11-19**: **Microsoft 365** para las bandejas que
administra Syntavera, **Resend** para los mensajes automáticos de FeelVerse, y
**OVH con Coolify** como única infraestructura. No compiten: una cosa es que
personas lean y escriban correo, y otra que un servicio entregue un enlace de
restablecimiento a las tres de la mañana.

**Microsoft 365** — inquilino _Syntavera_, con `syntavera.dev` como dominio por
omisión y verificado, más `syntavera.onmicrosoft.com`. **`feelverse.app` NO está
añadido en Microsoft**, y es deliberado: ese dominio lo usa Resend para enviar.
Hay **una sola identidad con licencia**, la de Jorge en `syntavera.dev`; todo lo
demás son buzones sin licencia, y eso es lo que mantiene el coste en cero.

Dos **buzones compartidos** creados — sin licencia, por tanto sin coste, y con
el inicio de sesión directo bloqueado por omisión, que es justamente lo que los
hace buzones y no cuentas:

| Buzón                   | Nombre            | Para                                 |
| ----------------------- | ----------------- | ------------------------------------ |
| `qa@syntavera.dev`      | FeelVerse QA      | la bandeja autorizada de este frente |
| `soporte@syntavera.dev` | FeelVerse Soporte | el canal con las personas del piloto |

Los dos con Jorge como miembro con acceso total, y los dos abiertos en OWA con
su identidad. La ida y vuelta se comprobó en **los dos sentidos** (QA → soporte,
y la respuesta de soporte → QA). **Microsoft avisa de hasta 60 minutos** para
que la delegación surta efecto: QA propagó en minutos y soporte tardó unos 20,
así que un buzón que «no aparece» recién creado no es un fallo, es propagación.

`syntavera.dev` **recibe en Microsoft**: MX a
`syntavera-dev.mail.protection.outlook.com`, SPF
`v=spf1 include:spf.protection.outlook.com -all`, y autodiscover a
`autodiscover.outlook.com`. **No** tiene DKIM —los selectores `selector1` y
`selector2` están ausentes— ni DMARC. Es suficiente para **recibir**, que es su
oficio; queda pendiente el día que ese dominio tenga que **enviar**.

**Resend** — la cuenta **ya existía**: equipo `georgenton`, unos cinco meses de
antigüedad, con una credencial vieja llamada «Onboarding» que nunca se usó. Se
entró por la sesión de Google ya autenticada del navegador, sin crear ninguna
cuenta nueva. `feelverse.app` quedó **añadido y verificado**: región **São Paulo
(`sa-east-1`)**, Forge listo, DNS verificado a las 15:24 y dominio verificado a
las 15:25 (UTC-5).

La credencial nueva se llama **`feelverse-staging`** y está acotada por dos
lados: permiso de **sólo envío** y **limitada a `feelverse.app`**. Su valor no se
transcribe en ningún sitio — ni aquí, ni en un registro, ni en un mensaje. La
instaló Jorge esa misma tarde en los dos recursos, y es lo único de este frente
que no pasó por aquí.

##### El inventario DNS, antes y después

Zona de Cloudflare `cb3497490563507d8a0ab748b1bdc8d0`. Pasó de **10 a 14**
registros: cuatro altas, cero modificaciones, cero bajas.

**Lo que se añadió**, que son los registros **exactos** que pidió la cuenta:

| Tipo  | Nombre              | Valor                       | Para qué                 |
| ----- | ------------------- | --------------------------- | ------------------------ |
| TXT   | `resend._domainkey` | la clave DKIM (218 car.)    | firmar los envíos        |
| CNAME | `rsend`             | `rsend-sae1.forge.rmta.net` | **dns-only**, sin proxy  |
| CNAME | `send`              | `send.forge.rmta.net`       | **dns-only**, sin proxy  |
| TXT   | `_dmarc`            | `v=DMARC1; p=none;`         | observa, no rechaza nada |

**Resend generó CNAME, no el par MX/TXT.** Es exactamente la advertencia que
este frente llevaba escrita —el proveedor pide una forma u otra según cuándo se
creó el dominio—, así que una receta genérica escrita de memoria habría sido
**errónea**. La regla queda confirmada por un caso real: se publica lo que
muestre la pestaña de registros de **esa** cuenta, no lo que recuerde quien lo
escriba.

Los dos CNAME van **sin proxy** a propósito: el proxy de Cloudflare sustituye la
respuesta por sus propias direcciones, y aquí lo que el proveedor necesita es que
el nombre resuelva a su infraestructura.

**Y uno que NO se publicó**: el host `receive-sae1…` de «Enable receiving».
Habilitar la recepción en Resend **competiría con la recepción que ya funciona**,
así que queda fuera deliberadamente. Si algún día hace falta recibir en
`feelverse.app`, es una decisión aparte y empieza por mirar qué se rompe.

**Lo que no se tocó**, revalidado con `dig` **después** de escribir —no antes,
que es la comprobación que vale—:

| Registro                                | Valor                                                            |
| --------------------------------------- | ---------------------------------------------------------------- |
| **MX del ápice** (cinco)                | `eforward1..5.registrar-servers.com`, prioridades 10/10/10/15/20 |
| **SPF del ápice**                       | `v=spf1 include:spf.efwd.registrar-servers.com ~all`             |
| **A** (ápice, `staging`, `api-staging`) | `148.113.254.26`                                                 |
| **CNAME** `www`                         | el canónico                                                      |

El reenvío de Namecheap queda intacto.

> ##### La regla: si no puedes acreditar a dónde entrega una recepción que funciona, conserva sus MX
>
> **Namecheap no está accesible** desde aquí: no hay sesión y no se puede iniciar
> una. Eso significa que **los destinos de ese reenvío no se pueden acreditar** —
> no se sabe a qué buzones entrega hoy ni quién los lee. Un MX se cambia sabiendo
> qué deja de llegar y a quién; sin eso, cambiarlo es apostar con el correo de
> otra persona.
>
> Por eso los cinco MX del ápice se conservan **sin tocar**, y por eso los
> registros de envío viven en subdominios (`send`, `rsend`,
> `resend._domainkey`), que no compiten con la recepción. Enviar y recibir son
> dos funciones distintas del mismo dominio, y ésta es la razón concreta por la
> que aquí se mantienen separadas.

##### Lo que esto acredita, y lo que no

Los tres pendientes que esta sección arrastraba quedaron **demostrados** el
19-11, y conviene decir con qué alcance exacto:

| Lo que faltaba                                           | Hoy                                                                               |
| -------------------------------------------------------- | --------------------------------------------------------------------------------- |
| que un mensaje **llegue**                                | ✅ entrega real en `qa@syntavera.dev`                                             |
| que el **recorrido de recuperación** cierre              | ✅ los siete pasos, con el enlace ya usado en 410 y la contraseña anterior en 401 |
| que aterrice en la bandeja y no en **correo no deseado** | ✅ **bandeja principal** — para este remitente, este destinatario y este buzón    |

**Lo que sigue sin estar demostrado**, y no es una formalidad:

- **El correo de cualquier otra dirección.** La guarda restringe por dirección
  exacta, así que esto acredita el transporte y el recorrido **para
  `qa@syntavera.dev`**, no para una persona que entre mañana. Su dirección
  necesita su propia entrada en la lista, en los dos recursos.
- **La reputación a escala.** Un mensaje en bandeja principal no promete que
  cien lo estén: eso depende de volumen, quejas y del comportamiento del buzón
  de destino, y se mira cuando haya volumen, no antes.
- **El digest semanal, entregado de verdad.** Su planificador corre y evalúa el
  filtro por huso, pero hasta ahora lo ha hecho con cero candidatos. Lo que el
  19-11 acredita del worker es **su ruta de correo** —por exportación de datos—,
  que es otra cosa.
- **Que el buzón de `syntavera.dev` pueda enviar.** Recibe en Microsoft y no
  tiene DKIM ni DMARC: suficiente para su oficio, pendiente el día que tenga que
  enviar.

Y una cuenta `@psico.test` **sigue sin servir** para nada de esto: por la RFC
2606 ese dominio no puede recibir, así que una prueba contra una cuenta
sintética no probaría más que el camino de ida. Es la razón por la que este
recorrido necesitó un buzón real y autorizado.

### 2.6 Recorrido funcional mínimo

Registro, inicio de sesión, desbloqueo del Diario (cripto E2E real), una entrada, una
conversación con Eco, y el Mapa Emocional. Es el recorrido que ya se usó para validar
el despliegue de 2026-06-01, y sirve porque atraviesa base, Redis, LLM y cripto.

### 2.7 Que el worker trabaje

Encolar un trabajo y ver el procesamiento en logs. El worker no tiene healthcheck: si
no se mira, no se sabe.

### 2.8 El gate de datos reales

**`REAL_DATA_GATE` es un gate operativo, no una variable de entorno.** No existe en
`apps/`, ni en `packages/`, ni en Coolify, y no debe crearse: nada en el código lo lee, así
que una variable con ese nombre daría una falsa sensación de que algo la respeta.

Mientras el gate esté **CERRADO**, staging se prueba con cuentas sintéticas y se asume que
su base puede perderse entera sin consecuencias.

Para abrirlo hacen falta las tres cosas, en este orden y verificadas:

1. el bucket `syntavera-feelverse-db-backups` existe;
2. un backup de `feelverse_staging` se ha completado **y se ha mirado** (tamaño y fecha);
3. un **restore drill** ha reconstruido esa base en un destino desechable.

El punto 3 no es ceremonia. Un backup cuya restauración nunca se ejecutó es una copia de
la que no se sabe nada, y el día que se necesite no es el día de descubrirlo.

#### El hueco del 29 de octubre, y por qué nadie lo vio

En la serie de respaldos de FeelVerse falta el **29-10-2026**: del 28 se salta al 30.
Comprobado el 07-11, y lo que importa es la forma de la ausencia:

|                                                                 |                                        |
| --------------------------------------------------------------- | -------------------------------------- |
| Ejecuciones a las 05:00 entre el 26-10 y el 07-11               | **12**, una por día, **sin el 29**     |
| Ejecuciones con estado distinto de `success` en toda la ventana | **0**                                  |
| ¿Se reinició el servidor?                                       | **no** — 43 días de actividad continua |

Así que **no falló: no corrió.** No hay fila, y no hay mensaje de error, porque un
fallo deja fila y una ausencia no. La causa no se puede determinar con lo que
sobrevive: el contenedor de Coolify se recreó el 04-11, así que sus registros de
aquel día ya no están.

**Y aquí está lo que de verdad hay que arreglar.** Cualquier comprobación escrita
sobre las ejecuciones —«¿hay alguna con estado distinto de `success`?»— es **ciega a
esto**, porque no hay nada que mirar. Un detector útil tiene que afirmar **presencia**,
no estado.

##### Por qué nadie recibió un aviso: no había por dónde

Antes del detector, una cosa más grave, y es la que explica el silencio.
`missing_backup_notification_days` **está puesto a 2** en la programación de
FeelVerse — es decir, Coolify sí calcula que falta un respaldo—. Lo que no hay es
**canal**: comprobados los cinco, los cinco están desactivados y sin destino.

| Canal    | Activo | ¿Tiene destino? |
| -------- | ------ | --------------- |
| email    | no     | no              |
| discord  | no     | no              |
| telegram | no     | no              |
| slack    | no     | no              |
| webhook  | no     | no              |

Un aviso configurado sin canal no es un aviso: es un ajuste. **Esa es la diferencia
entre tener puesto `missing_backup_notification_days` y estar avisado**, y el hueco
del 29-10 la ilustra entera. Abrir un canal necesita un destino autorizado —correo
con `RESEND_API_KEY`, o un webhook— y ninguno existe todavía, así que **no se ha
configurado ninguno**: inventar un destino sería peor que no tenerlo.

##### El detector, corregido en tres cosas

La primera versión de esta sección traía una consulta con tres defectos. El más
importante:

> **no filtraba por la base de FeelVerse.** Hay **nueve** programaciones de respaldo
> en esta caja —`drillops` ×3, `eia_studio_staging`, `syntavera` ×2,
> `voces_esperanza`, una sin base declarada y la nuestra—, y
> `scheduled_database_backup_executions` las guarda todas juntas.

Conviene decir lo que de verdad pasaba, sin agravarlo: medido, **ninguna ejecución
ajena cae en la ventana de las 05:00**, así que la consulta anterior daba la
respuesta correcta — **por accidente**. Su ventana aislaba a FeelVerse sin
pretenderlo, y el primer proyecto que programara un respaldo a esa hora la habría
satisfecho en silencio.

Los otros dos: la ventana decía `04:55`–`05:05`, demasiado justa para un dump lento;
y la tabla de §2.9 justificaba la hora al revés —ver el recuadro de abajo—.

```sql
-- Detector de AUSENCIA del respaldo de FeelVerse.
--   · se ata a SU programación por el nombre de la base, no por un id que puede cambiar;
--   · ventana 04:50–05:10 UTC, que es lo que realmente ocurre;
--   · exige una fila correcta PRESENTE: lo que falla deja fila, lo que no corrió no deja nada.
WITH feelverse AS (
  SELECT e.created_at, e.status
    FROM scheduled_database_backup_executions e
    JOIN scheduled_database_backups s
      ON s.id = e.scheduled_database_backup_id
   WHERE s.databases_to_backup = 'feelverse_staging'
)
SELECT count(*) FILTER (WHERE status = 'success') = 0 AS falta_el_de_ayer
  FROM feelverse
 WHERE created_at::date = (now() AT TIME ZONE 'UTC')::date - 1
   AND created_at::time BETWEEN '04:50' AND '05:10';
```

Comprobado en los dos sentidos, que es lo que lo distingue de una consulta plausible:

| Día consultado                     | Respuesta           |
| ---------------------------------- | ------------------- |
| **2026-11-06** (ayer)              | `falta` = **false** |
| **2026-10-29** (el hueco conocido) | `falta` = **true**  |

> **La hora, dicha bien.** La tabla de §2.9 afirma «`0 0 * * *` (UTC) · 00:00 UTC =
> 19:00 del día anterior en America/Guayaquil». **Está al revés.** Coolify evalúa el
> cron en `instance_timezone`, que es **`America/Guayaquil`**, así que `0 0 * * *` es
> **medianoche de Ecuador = 05:00 UTC** — y las 14 ejecuciones de FeelVerse caen todas
> exactamente a las 05:00 UTC, igual que las de `0 3 * * *` caen a las 08:00 y las de
> `30 8 * * *` a las 13:30. La elección de hora sigue siendo buena (05:00 UTC no choca
> con ningún cron de la aplicación, que van a 02:00, 02:30, 03:00 del lunes y 23:00 del
> domingo), pero el razonamiento escrito habría llevado a elegir mal la siguiente.

##### Y ahora sí está instalado, no sólo escrito

Lo anterior era una consulta. Esto es un mecanismo que corre:

| Qué          | Dónde                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Guion        | `/usr/local/bin/feelverse-backup-check.sh` (copia en el repositorio: [`scripts/feelverse-backup-check.sh`](../../scripts/feelverse-backup-check.sh), mismo sha256) |
| Programación | `/etc/cron.d/feelverse-backup-check` — **06:10 UTC** diario                                                                                                        |
| Registro     | `/var/log/feelverse-backup-check.log`                                                                                                                              |
| Retirarlo    | `sudo rm -f /etc/cron.d/feelverse-backup-check /usr/local/bin/feelverse-backup-check.sh`                                                                           |

Cuatro decisiones de diseño que son el aprendizaje del 29-10, no adorno:

1. **Registra SIEMPRE, también cuando todo está bien.** Un detector que sólo habla
   cuando algo falla no se distingue de uno que dejó de correr — que es exactamente
   cómo pasó inadvertido el hueco.
2. **Sólo lectura por `default_transaction_read_only` de sesión.** Comprobado: un
   `CREATE TABLE` por esa misma vía responde «cannot execute CREATE TABLE in a
   read-only transaction».
3. **Tres desenlaces, no dos**: `OK` (0), `FALTA` (1) e `INDETERM` (2) cuando no se
   pudo consultar. «No pude preguntar» no es «no hay respaldo».
4. **06:10 UTC**, hora y diez después del respaldo, con margen para que un dump lento
   haya terminado de registrarse.

**Y la cadena completa está comprobada, no supuesta.** Se añadió una línea temporal
para dos minutos después, y cron la ejecutó:
`Nov 07 19:15:01 CRON[3839253]: (root) CMD (/usr/local/bin/feelverse-backup-check.sh)`,
con su línea en el registro — `19:15:01Z OK respaldo de 2026-11-06 presente y
correcto` —. La línea temporal se retiró.

> **Un error que la prueba en seco atrapó antes de enganchar el cron, y que conviene
> no repetir.** La primera versión del guion metía `BEGIN READ ONLY; … ROLLBACK;` en
> un `psql -tAc`, y psql devuelve también la salida de `BEGIN` y de `ROLLBACK`: el
> recuento llegaba como `BEGIN1ROLLBACK`, nunca igual a `1`, así que **habría gritado
> FALTA todos los días**. Un detector que se equivoca a diario es peor que ninguno,
> porque enseña a no mirarlo.

##### Qué ventana comprueba de verdad, para que nadie espere un aviso antes

Conviene decirlo con precisión, porque «detector diario» se lee como «me entero
enseguida» y no es eso:

| Pregunta                            | Respuesta                                                                                                                                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Qué mira?                          | Si existe una ejecución **correcta** del respaldo de `feelverse_staging` en la ventana **04:50–05:10 UTC** del día **anterior**                                                                             |
| ¿Cuándo lo mira?                    | **06:10 UTC**, una hora y diez después del respaldo                                                                                                                                                         |
| ¿Cuánto tarda en detectar un fallo? | **25 h 10 min.** Mira el día **anterior**, así que un respaldo que falla a las 05:00 del día D se detecta a las 06:10 del día **D+1** — comprobado en el registro: el 09-11 a las 06:10 revisó el **08**-11 |
| ¿Y si el servidor está caído?       | **No se entera nadie.** El detector vive en la misma caja; si la caja no arranca, el cron no corre y el registro no crece. Eso lo cubriría un vigía externo, que no existe                                  |
| ¿Y si cron deja de correr?          | Se nota porque el registro **deja de crecer**, no porque avise. Por eso registra también los OK                                                                                                             |

Esa ventana de hasta 25 horas es deliberada —mirar el día cerrado evita falsos
positivos por un dump lento— pero significa que **el detector no es una alarma: es
una comprobación diaria**. Para el respaldo de staging, cuya pérdida cuesta un día
de datos sintéticos, es proporcionado. Para producción no lo sería.

> **Dos crons en la misma caja con semánticas de hora distintas**, que es una trampa
> fácil: el respaldo lo programa **Coolify**, que evalúa el cron en
> `instance_timezone` = `America/Guayaquil`, así que `0 0 * * *` son las **05:00
> UTC**. El detector lo programa **cron del sistema**, y el host está en `Etc/UTC`
> (comprobado con `timedatectl`), así que `10 6 * * *` son las **06:10 UTC** de
> verdad. Cambiar la zona del host movería uno y no el otro.

##### Detectar no es avisar, y hoy sólo hacemos lo primero

El detector sale con código 1 y deja su línea. **Nadie se entera si no la lee.** Los
cinco canales de notificación de Coolify siguen desactivados y sin destino, y un
aviso sin canal es un ajuste, no un aviso.

**Propuesta concreta**, para que sea una decisión y no un pendiente abierto:

| Opción                              | Qué hace falta                              | Valoración                                                                                                                       |
| ----------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Correo por Resend** (recomendada) | `RESEND_API_KEY` + una dirección autorizada | Llega donde ya se mira. Reutiliza la credencial que el producto necesita de todas formas, así que no añade una dependencia nueva |
| Webhook a un canal de equipo        | Una URL de webhook autorizada               | Inmediato y sin correo, pero añade un destino más que mantener                                                                   |
| Sólo registro (lo de hoy)           | Nada                                        | Honesto y gratis, y exige que alguien se acuerde de mirar. Es lo que falló el 29-10                                              |

Las tres piden **un destino autorizado**, que es lo único que no puedo poner yo: una
dirección o una URL inventada sería peor que no tener canal. Con cualquiera de los
dos primeros, el enganche es una línea en el guion y queda comprobado el mismo día.

Cómo se comprueba que sigue cerrado, sin cuentas ni escrituras:

```bash
# Cero filas = nada que proteger todavía.
psql -d feelverse_staging -tAc 'SELECT count(*) FROM "User"'
```

### 2.9 Backup y restore drill

Política vigente en staging, registrada el 2026-10-01 sobre
`feelverse-staging-postgres`:

| campo                              | valor                                                  | por qué                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frequency`                        | `0 0 * * *` **en `America/Guayaquil`** → **05:00 UTC** | Coolify evalúa el cron en `instance_timezone`, no en UTC: es medianoche de Ecuador. Las 14 ejecuciones caen todas a las 05:00 UTC, así que no choca con los crons de la app (02:00, 02:30, 03:00 lun, 23:00 dom UTC). **Esta fila decía «00:00 UTC = 19:00 del día anterior en Guayaquil», que es la conversión al revés** |
| `dump_all` / `databases_to_backup` | `false` / una base                                     | `pg_dump` custom se restaura selectivamente con `pg_restore`; `pg_dumpall` gzip es todo-o-nada                                                                                                                                                                                                                             |
| retención local                    | 3 · 3 días · 1 GB                                      | local es área de paso para reintentar la subida, no archivo                                                                                                                                                                                                                                                                |
| retención S3                       | 14 · 14 días · 1 GB                                    | 14 diarios de ~330 KB son unos pocos MB. El tope en GB es guardia anti-desbordamiento, no estimación                                                                                                                                                                                                                       |
| `timeout`                          | 3600                                                   | el dump tarda ~1 s; un techo ajustado convierte una noche lenta en un backup fallido                                                                                                                                                                                                                                       |
| `missing_backup_notification_days` | 2                                                      | lo único que detecta un cron que dejó de correr, que es el modo de fallo recurrente de este proyecto                                                                                                                                                                                                                       |

La cadencia diaria no es por valor del dato — staging todavía no guarda nada
irremplazable. Es para que la ruta de recuperación siga **ejercitada y observable**.

#### La API de 4.3.23 no es la de la documentación

La documentación pública describe una versión posterior. En 4.3.23, medido:

| documentación                              | 4.3.23                                  |
| ------------------------------------------ | --------------------------------------- |
| `POST /databases/{uuid}/backups/create`    | **404** — usar `POST .../backups`       |
| `GET /databases/{uuid}/backups/executions` | **404** — existe sólo `GET .../backups` |
| `PATCH /databases/{uuid}/backups`          | **404**                                 |
| `POST /databases/import` y `/import/*`     | **404** — no hay API de importación     |

El cuerpo de `POST .../backups` sí es el documentado, incluido `backup_now: true`,
que configura y ejecuta en una sola llamada. Las ejecuciones se leen por MCP
(`list_backup_executions`, que exige `database_uuid` **y** `scheduled_backup_uuid`).

Sin API de importación, el restore es `pg_restore` controlado.

#### El drill, con sus dos trampas

```bash
# 1. Base desechable con el MISMO digest que staging, privada y sin puerto:
#    POST /databases/postgresql  { image: "pgvector/pgvector:pg18@sha256:...", is_public: false }
#    Omitir postgres_password: Coolify la genera y nadie tiene que manejarla.

# 2. TRAMPA: dentro del contenedor, PGDATABASE apunta al usuario de la imagen, que
#    no es una base existente. Todo psql necesita -d explícito o falla con
#    «database "<usuario>" does not exist».
docker exec -u postgres <drill> psql -d postgres -tAc 'select 1'

# 3. TRAMPA: el dump trae ALTER ... OWNER TO feelverse_migrator. Si el rol no existe,
#    pg_restore --exit-on-error muere en el primer objeto. Crearlo NOLOGIN preserva la
#    propiedad real, que es más fiel que aplanarla con --no-owner.
docker exec -u postgres <drill> psql -d postgres -tAc \
  "create role feelverse_migrator nologin"

docker exec -u postgres <drill> \
  pg_restore --dbname=feelverse_staging --no-privileges --exit-on-error /tmp/restore.dmp
```

**La validación compara, no cuenta.** Contar 101 tablas en los dos lados no demuestra
que sean las mismas tablas. Lo que sí: una huella del esquema completo.

```sql
SELECT md5(string_agg(t||'.'||c||':'||d,'|' ORDER BY t,c)) FROM (
  SELECT table_name t, column_name c, data_type d
  FROM information_schema.columns WHERE table_schema='public') x;
```

En el drill del 2026-10-01 las dos bases dieron `690ee762056309e8fe17ce143a9af85e`,
y la huella de nombres de migración coincidió igual. Correr lo mismo contra el origen
antes y después del drill es además la prueba de que no se tocó.

---

## 3 · ROLLBACK

Cuatro niveles, del más barato al más caro. **Toda la escalera ocurre dentro de
OVH/Coolify.** Volver a Vercel o a Railway no es un nivel de esta tabla, ni una
salida de emergencia: están retiradas del plan operativo, y una recuperación que
dependiera de ellas sería una recuperación que no existe.

| nivel | cuándo                                    | qué se hace                                                                                     | cuánto tarda | ¿ensayado?                             |
| ----- | ----------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------ | -------------------------------------- |
| 1     | el deploy nuevo está peor que el anterior | redeploy del artefacto anterior en Coolify (§3.1 para el caso con reclamaciones pendientes)     | minutos      | **sí** — 2026-10-24, con sus cifras    |
| 2     | staging está roto y no se sabe por qué    | parar los recursos de staging. **Producción no se ha tocado**, así que no hay nada que revertir | minutos      | trivial                                |
| 3     | el servicio de producción falla           | redeploy del artefacto de producción anterior, por su digest, en el mismo servidor              | minutos      | **no** — producción no existe todavía  |
| 4     | **el servidor entero** se pierde          | reconstruir en OVH desde el respaldo de R2 sobre un Coolify nuevo (abajo)                       | ~45 min      | **sí** — 2026-12-09, en una caja nueva |

Lo que hace posible el nivel 1 es tener el artefacto anterior por digest, no por
`latest`; por eso el §4 lo exige. Y lo que hace posible el nivel 4 es el respaldo,
que es la única pieza que sobrevive a perder la caja.

> **Ensayado el 2026-12-09.** Staging se reconstruyó entero en una instancia nueva
> de OVH Public Cloud desde el respaldo de R2, con Coolify 4.7.10 y los tres
> servicios en sus commits servidos, sin tocar el servidor vivo. Tardó unos 45
> minutos de punta a punta, la mayor parte en las tres construcciones. Lo que
> se hizo, lo que hubo que resolver y lo que encontró, en
> [«El ensayo, ejecutado»](#el-ensayo-ejecutado--2026-12-09) y en
> [la bitácora](../informes/ensayo-nivel4-2026-12-09.md). El párrafo siguiente es
> el antecedente, válido hasta esa fecha.

**El nivel 4, dicho sin adornos.** Los ingredientes existen: los volcados van a R2,
el drill de restauración del §2.9 está ejecutado, y la configuración de los recursos
está descrita en el inventario de variables. Lo que **no** se ha hecho nunca es el
camino completo —provisionar un host, instalar Coolify, recrear los recursos desde el
inventario y restaurar el volcado— así que no se puede anunciar un tiempo objetivo
honesto. Mientras ese ensayo no se haga, el nivel 4 son instrucciones sin estrenar, y
conviene llamarlas así.

Lo que ese ensayo exige, y no se improvisa el día malo: una copia del respaldo fuera
del propio servidor, el inventario de variables al día, y las claves de los
proveedores accesibles — porque un host nuevo no hereda ninguna.

#### El ensayo, ejecutado — 2026-12-09

Los siete pasos de abajo, tal como se hicieron, con lo que hubo que añadir:

| Paso             | Lo que se hizo                                                                                                                                                                                                     | Lo que no estaba escrito                                                                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 · Host         | `d2-8` en BHS5 por horas, en un proyecto de Public Cloud creado sólo para esto; `ufw` deja entrar sólo el 22, y una regla `DOCKER-USER` corta toda conexión nueva hacia los contenedores desde la interfaz pública | **un corte automático que no dependa del operador**: un temporizador `systemd` en la propia caja la **borra** a las 23 h con un usuario OpenStack del proyecto (rol `compute_operator`). Detener no basta: sigue facturando |
| 2 · Coolify      | 4.7.10, la versión del vivo                                                                                                                                                                                        | el instalador **no creó su administrador** con `ROOT_USER_*` y no dijo por qué; se creó desde la aplicación (`User` 0 en el equipo 0) y se acuñó el token igual que en §«emitir tokens»                                     |
| 3 · Datos        | PostgreSQL por el digest de staging (`feelverse_migrator` / `feelverse_staging`, así la propiedad del volcado cuadra sin crear roles) y Redis 7, sin puerto                                                        | —                                                                                                                                                                                                                           |
| 4 · Restaurar    | el volcado del día, bajado en la caja                                                                                                                                                                              | la caja **no recibe credenciales de R2**: recibe una URL firmada de un solo objeto que caduca a los 15 min, generada en el equipo del operador. Su SHA-256 se compara con el del mismo objeto bajado desde allí             |
| 5 · Aplicaciones | las tres desde Git con railpack, en los commits servidos y con los comandos de staging; la migración, como `post_deployment_command` de la API                                                                     | la Web lleva compilada la URL de la API: se le dio el alias `ensayo-api` (`custom_network_aliases`) y el navegador del recorrido lo resuelve hacia un túnel SSH. Sólo hay que publicar los puertos en `127.0.0.1`           |
| 6 · Gate         | `ready=true`, 71/71, listas vacías                                                                                                                                                                                 | la puerta de aislamiento se pasó **tres veces**: sobre el fichero antes de arrancar, y sobre el entorno **real** de la API y del worker ya en marcha (`printenv` dentro del contenedor, sin imprimirlo)                     |
| 7 · Recorrido    | navegador limpio: acceso, capítulo, una entrada del Diario **anterior** al respaldo, y una exportación que el worker procesa hacia el sustituto local                                                              | la reja del Diario espera a que el servidor confirme la cuenta (#899) antes de aceptar la contraseña; el límite de 5 accesos cada 15 min también rige en la copia                                                           |

**Tres huecos que el ensayo encontró**, para cerrar antes del siguiente:

1. ✅ **La puerta no cubría el push de móvil — cerrado el mismo 09-12 en
   [#919](https://github.com/georgenton/psico-platform/pull/919).** Expo no lleva
   clave, así que vaciar VAPID no lo apagaba. El 09-12 no importó (cero fichas de
   dispositivo en el respaldo), pero un respaldo con fichas habría empujado avisos
   reales. Ahora `EXPO_BASE_URL` es una costura y la puerta la exige redirigida.
2. ✅ **`prisma migrate deploy` salía a `checkpoint.prisma.io` — cerrado en
   #919.** Fue la **única** conexión saliente de los tres servicios. El script
   `migrate:deploy` lleva `CHECKPOINT_DISABLE=1`, así que llega a cualquier caja por
   el `post_deployment_command`, y la puerta lo exige además en el entorno.
3. **El instalador de Coolify puede no crear el administrador** sin avisar; hay
   que comprobarlo antes de contar con la interfaz.

Reproducido con la forma exacta del entorno de aquel día —las mismas 40
variables que generó la caja, con los secretos sustituidos—: la puerta anterior
decía «aislado — 19 comprobaciones»; la de #919 dice «NO aislado — 2 de 21», y las
dos son estas.

#### El ensayo, preparado para ejecutarse (07-11-2026)

Lo que ya **no** hace falta conseguir el día del ensayo, porque está hecho:

| Pieza                                   | Estado                                                              |
| --------------------------------------- | ------------------------------------------------------------------- |
| Acceso al respaldo **sin el servidor**  | ✅ credenciales de R2 fuera de la caja, en el almacén de ops        |
| Que la copia se pueda bajar y restaurar | ✅ comprobado desde el equipo del operador: `pg_restore` en `rc=0`  |
| Las claves que un host nuevo no hereda  | ✅ las **tres** destructivas fuera de la caja, verificadas por hash |
| El inventario de variables              | ✅ `coolify-staging-env-inventory.md`                               |

Los siete pasos, en orden, y lo que cada uno demuestra:

1. Provisionar el host. → que existe una caja donde reconstruir.
2. Instalar Coolify y acuñar un token (ver §«emitir tokens»). → acceso operativo.
3. Crear PostgreSQL y Redis. → los dos recursos de datos.
4. **Restaurar el volcado de R2** en el PostgreSQL nuevo, bajándolo desde el host
   nuevo con las credenciales del almacén de ops. → los datos de ayer.
5. Recrear las tres aplicaciones desde el inventario, con las variables del
   almacén — **y con las tres claves destructivas, no con unas nuevas**: una clave
   de Círculos distinta deja cada sobre ilegible aunque la base esté intacta.
6. Desplegar y esperar el gate de migraciones (`ready=true`, `pending` y `failed`
   vacíos). → que la aplicación arranca contra los datos recuperados.
7. Recorrer: acceso, un capítulo, una reflexión. → que **responde**, que es lo que
   «recuperado» tiene que significar. Restaurar una base no es recuperar la
   plataforma: una base sin servicios no atiende a nadie.

#### Aislamiento: no es un detalle, y la lista anterior se quedaba corta

La versión anterior de este párrafo pedía vaciar `RESEND_API_KEY` y las `VAPID_*` y
poner los dos rollouts en `off`. Eso era necesario y **no suficiente**. Enumerados
los trece procesadores del worker, **siete tienen efecto fuera de la caja**, y los
dos más peligrosos no estaban en la lista:

| Procesador              | Qué hace fuera de la caja                   |
| ----------------------- | ------------------------------------------- |
| `account-deletion`      | **borra objetos de R2** y filas de personas |
| `data-export-retention` | **borra objetos de R2**                     |
| `data-export`           | sube a R2 y manda correo                    |
| `email`                 | manda correo                                |
| `weekly-digest`         | correo + push, a destinatarios restaurados  |
| `inactive-nudge`        | push, a fichas de dispositivo restauradas   |
| `weekly-summary`        | llamadas al modelo, que **se facturan**     |

La distinción que importa: **el borrado de filas queda contenido**, porque opera
sobre la copia restaurada. R2, el correo, el push y el modelo **no**, porque no son
copias de nada. Y el caso concreto, leído en el código y no supuesto:
`data-export-retention` calcula la clave del objeto con
`dataExportObjectKey(row.userId, row.id)` a partir de **las filas restauradas** y
llama a `storage.deleteObject(key)` contra **el bucket que diga el entorno**. Con
las credenciales vivas dentro, el ensayo borraría exportaciones reales — y lo haría
con toda corrección, porque esas filas son reales.

**Un ensayo con las credenciales vivas dentro no es un ensayo: es una operación
sobre el sistema real, disfrazada de prueba.**

##### La configuración que la primera puerta pedía era imposible — corregido el 2026-11-09

La puerta anterior exigía **las claves vacías**, y eso sólo se podía cumplir en
algunas de ellas. El schema de entorno declara `ANTHROPIC_API_KEY`,
`VOYAGE_API_KEY` y las cuatro `R2_*` **requeridas** (`.min(1)`), y
`OPENAI_API_KEY` requerida por `superRefine` porque `VOICE_PROVIDER=whisper` es el
valor por omisión. Vaciar cualquiera de ellas **no arranca**. La puerta pedía a la
vez una aplicación aislada y una aplicación que no existe.

Había una segunda mitad del mismo error, menos visible: para R2 comprobaba el
**nombre del bucket**, y el destino de la petición sale de `R2_ACCOUNT_ID`. Copiar
la cuenta de staging renombrando el bucket **pasaba la puerta** y enviaba el
`DeleteObjectCommand` a la cuenta viva; lo que lo salvaba era que ese bucket no
existiera allí — protección por accidente, no por diseño.

**La pregunta correcta no es «¿está apagada?» sino «¿puede esto alcanzar al
proveedor?»**, y se responde distinto según cómo declare el schema cada frontera:

| Frontera                   | Cómo la declara el schema | Qué exige la puerta hoy                                     |
| -------------------------- | ------------------------- | ----------------------------------------------------------- |
| Resend                     | opcional                  | **vacía** — la app arranca sin ella                         |
| VAPID ×3 (push web)        | opcionales                | **vacías**                                                  |
| Push de móvil (Expo)       | **sin credencial**        | `EXPO_BASE_URL` a un sustituto autorizado (#919)            |
| Chequeo de Prisma          | —                         | `CHECKPOINT_DISABLE=1`, por valor (#919)                    |
| Modelo (`ANTHROPIC_*`)     | **requerida**             | centinela **y** `ANTHROPIC_BASE_URL` fuera del proveedor    |
| Embeddings (`VOYAGE_*`)    | **requerida**             | centinela **y** `VOYAGE_BASE_URL` fuera del proveedor       |
| Transcripción (`OPENAI_*`) | **requerida** por refine  | centinela **y** `OPENAI_BASE_URL` fuera del proveedor       |
| Almacenamiento (`R2_*`)    | **requeridas**            | bucket ≠ vivo, **cuenta ≠ viva** y `R2_ENDPOINT` redirigido |
| Stripe                     | **requerida**             | que no sea `sk_live_` (ningún procesador la llama)          |
| Base de datos              | requerida                 | host ≠ vivo                                                 |
| Redis                      | opcional                  | host ≠ vivo                                                 |
| `CIRCLES_`/`GUIDE_ROLLOUT` | —                         | `off`, por valor                                            |

Son **dos condiciones independientes** en las fronteras requeridas, y las dos hacen
falta: la del centinela sola deja un destino vivo con una llave mala; la de la
costura sola deja una llave viva apuntando a un destino que alguien podría
destipear.

**Redis es nuevo, y no estaba por descuido.** Las colas de BullMQ no se separan por
entorno: un worker de ensayo en el Redis vivo **consumiría trabajos reales de
staging** y registraría sus planificadores encima de los vivos. Medido en el ensayo
de abajo: el worker dejó **81 claves y 12 colas**. En el Redis vivo, eso no es una
prueba.

##### Las cinco costuras de destino

Dos existían o eran gratis; `OPENAI_BASE_URL` y `R2_ENDPOINT` se añadieron en
#831, y `EXPO_BASE_URL` en #919, tras el ensayo del 09-12.

| Variable             | Dónde                                              | Ausente significa              |
| -------------------- | -------------------------------------------------- | ------------------------------ |
| `ANTHROPIC_BASE_URL` | nativa del SDK, ningún código nuestro              | el destino del proveedor       |
| `VOYAGE_BASE_URL`    | `EmbeddingService` (ya existía)                    | el destino del proveedor       |
| `OPENAI_BASE_URL`    | `WhisperProvider.endpoint()` (#831)                | `https://api.openai.com`       |
| `R2_ENDPOINT`        | `StorageService` (#831)                            | el derivado de `R2_ACCOUNT_ID` |
| `EXPO_BASE_URL`      | `PushService.expoEndpoint()` (#919, push de móvil) | `https://exp.host`             |

Expo es la única frontera **sin credencial**: no hay clave que vaciar ni que
marcar con el centinela, así que la costura es su única guarda. El push web no
tiene costura posible —su destino sale de cada suscripción restaurada— y por eso
se apaga vaciando VAPID.

Las dos nuevas son opcionales y **su ausencia no cambia nada**: es la mitad que
importa, porque ninguna caja desplegada las declara y por esta costura se BORRAN
objetos. Hay trinquete para las dos
(`storage.endpoint.spec.ts`, `embedding.base-url.spec.ts`), y en el caso de R2 fija
también que `forcePathStyle` **no** se filtre al camino sin override: con override
el bucket viaja en la ruta para que el sustituto reciba la llamada en vez de morir
resolviendo `bucket.127.0.0.1`.

##### La puerta, que se ejecuta antes de arrancar nada

[`scripts/rehearsal-isolation-check.mjs`](../../scripts/rehearsal-isolation-check.mjs)
comprueba **21 condiciones** (19 hasta #919) y **falla cerrado**: si no puede
afirmar que algo está aislado, dice que no lo está.

```bash
node scripts/rehearsal-isolation-check.mjs \
  --ensayo ./env-del-ensayo \
  --bucket-vivo <nombre del bucket real> \
  --cuenta-viva <id de cuenta R2 real> \
  --db-viva <host de la base real> \
  --redis-vivo <host de Redis real> \
  [--sustituto <url|host> ...] [--marca-centinela <prefijo>]
```

Los identificadores «vivos» no son secretos —nombres de bucket, de cuenta y de
host—, y se piden explícitamente para que la puerta pueda comparar **sin necesitar
ninguna credencial real**.

##### Autorizar, no descartar — corregido el 2026-11-09

La primera versión preguntaba, en los tres sitios que deciden, **si algo NO era lo
prohibido**. Una lista de prohibidos aprueba todo lo que no se le ocurrió a quien la
escribió, y una revisión encontró tres puertas abiertas por esa misma forma:

| Lo que pasaba                                                      | Por qué                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `ANTHROPIC_BASE_URL=https://api.anthropic.com./v1` **aprobaba**    | es una URL válida que resuelve al mismo sitio, y su `hostname` lleva **punto final** |
| `R2_ENDPOINT=https://s3.otro-proveedor.com` **aprobaba**           | no ser de Cloudflare no lo convierte en el sustituto previsto                        |
| `REDIS_URL` al Redis vivo **aprobaba** si se omitía `--redis-vivo` | la comprobación estaba envuelta en `if (redisVivo)` y **desaparecía en silencio**    |
| una credencial real de un formato no listado **aprobaba**          | se rechazaban `sk-ant-`, `pa-` y `sk-`; cualquier otro formato pasaba                |

Las tres se cierran con la misma inversión:

- **Los destinos se autorizan, no se descartan.** La costura tiene que apuntar a un
  **sustituto declarado**; por omisión, sólo el bucle local (`127.0.0.1`, `::1`,
  `localhost`), que es una propiedad positiva y no la ausencia de otra. Un
  despliegue con sustituto nombrado —`docker compose`, por ejemplo— lo declara con
  `--sustituto sink-del-ensayo`, **repetible**.
- **Y la autorización llega de fuera del fichero que se comprueba.** Si el propio
  `.env` del ensayo pudiera declarar qué destinos valen, no habría comprobación: por
  eso `--sustituto` y `--marca-centinela` son argumentos, no variables.
- **Los centinelas llevan marca.** Toda credencial de frontera requerida tiene que
  empezar por el prefijo declarado (`ensayo-` por omisión). Ninguna credencial
  emitida por un proveedor empieza así, y eso **invierte la carga**: el valor tiene
  que decir que es de mentira, en vez de que nosotros adivinemos que no es de
  verdad. `STRIPE_SECRET_KEY` admite además `sk_test_`/`rk_test_`, que es la propia
  declaración de Stripe.
- **Redis no puede desvanecerse.** Si el entorno declara `REDIS_URL`, `--redis-vivo`
  es **obligatorio** y la URL tiene que ser analizable. Sólo un Redis apagado exime.
- **El punto final se normaliza** al leer el anfitrión, en un sitio y no en dos, para
  que esa clase de evasión no vuelva por otra variable.

Dos detalles de diseño que no son adorno:

- **«No sé» cuenta como «no aislado».** Una costura ausente, vacía o ilegible no
  pasa: esa es exactamente la configuración de producción. Igual una
  `DATABASE_URL` ausente o ilegible.
- **Los rollouts se exigen por valor, no por ausencia de otro.** `off` ausente no
  es `off`.

##### Con qué artefacto se ejecuta

**No con cualquiera.** Las dos costuras que hacen posible redirigir —`R2_ENDPOINT` y
`OPENAI_BASE_URL`— llegaron en [#831](https://github.com/georgenton/psico-platform/pull/831),
y con ellas el trato de las URL opcionales vacías. Una imagen anterior **ignora las
dos variables en silencio**: arrancaría, la puerta pasaría —porque la puerta lee el
fichero, no el binario— y el borrado de R2 saldría hacia el proveedor.

Así que el ensayo se ejecuta con imágenes construidas desde un commit que **contenga
`8f66b874`**, y se comprueba antes de arrancar:

```bash
# Dentro de la imagen candidata, las dos costuras tienen que existir.
docker run --rm --entrypoint sh <imagen> -c \
  'grep -c "R2_ENDPOINT\|OPENAI_BASE_URL" dist/config/env.schema.js'
```

**El worker que sirve staging hoy (`f15c5c96`) es anterior a #831**, así que **no**
sirve para el ensayo. Esto no obliga a redesplegarlo: su operación actual no usa
ninguna de las dos variables, y no se reconstruye un servicio sano para igualar un
SHA. Lo que obliga es a **no tomarlo prestado** para el ensayo por inercia.

> **Y desde #919, lo mismo con `EXPO_BASE_URL`** (2026-12-09). Una imagen
> anterior la ignora en silencio: la puerta pasaría —lee el fichero, no el
> binario— y el push de móvil saldría hacia Expo. Y conviene notar **quién** lo
> manda: el worker, por `inactive-nudge` y `weekly-digest`. Así que el próximo
> ensayo necesita imágenes de **API y worker** construidas desde un commit que
> contenga #919. Las que sirve staging hoy (API `aa0d8d2b`, worker `31c843f4`, las
> mismas del ensayo del 09-12) son anteriores. Tampoco obliga a redesplegarlas:
> en staging la variable no se usa. La comprobación de arriba pasa a buscar las
> tres:
>
> ```bash
> docker run --rm --entrypoint sh <imagen> -c \
>   'grep -c "R2_ENDPOINT\|OPENAI_BASE_URL\|EXPO_BASE_URL" dist/config/env.schema.js'
> ```
>
> `CHECKPOINT_DISABLE` no necesita imagen nueva para la puerta —se exige en el
> entorno—, pero el script `migrate:deploy` que lo lleva por sí mismo sí viaja en
> la imagen de la API.

Y hay **trinquete** (`apps/api/src/jobs/rehearsal-isolation.spec.ts`, 53 pruebas
desde #919): recorre los procesadores de verdad, **sigue un salto** a los servicios
que inyectan y exige que la puerta cubra cada familia de efecto encontrada. Para las
fronteras requeridas la guarda que se exige es **la costura de destino**, no la
clave: la clave no se puede vaciar sin impedir el arranque, así que lo que de verdad
protege es a dónde apunta el cliente. Verificado por mutación: un procesador nuevo
que llame a Stripe rompe la prueba con el nombre del archivo, y quitar una guarda de
la puerta también.

> **Lo que #919 cambió del trinquete, y por qué.** El hueco de Expo pasó por él
> por dos razones, y las dos se cierran:
>
> - **Una familia, una guarda.** «push» tenía VAPID y nada más, y el push sale por
>   **dos** transportes. Ahora cada transporte se declara con la suya
>   (`TRANSPORTES_PUSH`), y una prueba falla si `PushService` gana una llamada
>   saliente o un paquete nuevo sin declararlo.
> - **Se preguntaba por texto.** La guarda contaba como vigilada si su nombre
>   aparecía en la fuente de la puerta, y eso lo satisface un comentario: quitar la
>   comprobación de Expo dejando su nombre en la tabla de fronteras seguía pasando.
>   Ahora se abre cada guarda —quitándola, y dándole un valor que no es ni vacío ni
>   sustituto— y se exige que la puerta falle **nombrándola**.
>
> 9 mutaciones, 9 muertas, ninguna sin aplicar.

> **Por qué el salto.** `weekly-summary` **no menciona el modelo**: llama a
> `PatronesService.regenerateWeeklySummary`, y es ese servicio el que llama. Mirar
> sólo los archivos de `processors/` daba tres familias de cuatro, y la que se
> perdía era justo **la que se factura**. Un salto basta para lo que hay hoy; dos
> servicios en cadena seguirían siendo invisibles, y si eso aparece lo honesto es
> ampliar el trinquete, no confiar en que no aparezca.

##### Lo que quedó demostrado, ejecutándolo (2026-11-09)

No es una revisión de la configuración: se montó una base desechable
(`pgvector/pgvector:pg17`), un Redis desechable y un **sustituto local** que
registra lo que le llega, y se arrancaron los **binarios compilados** de API y
worker con el fichero de entorno de arriba.

| Paso                              | Resultado                                                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Puerta de aislamiento             | `✔ aislado — 19 comprobaciones`, código 0                                                                                          |
| Migraciones sobre la copia        | 71 aplicadas                                                                                                                       |
| **Arranque real de la API**       | `Nest application successfully started` · `/health` → 200 · `/api/health/ready` → `ready=true`, `71/71`, `pending`/`failed` vacíos |
| **Arranque real del worker**      | `Awaiting jobs from Redis…`, **12 colas** y sus planificadores registrados, proceso vivo                                           |
| Aviso de arranque                 | `[STUB] STRIPE_SECRET_KEY`, `[MISSING] RESEND_API_KEY`, `GOOGLE_CLIENT_ID`, `VAPID keys` — informa sin impedir                     |
| **Borrado de R2 → sustituto**     | `DELETE /feelverse-ensayo/data-exports/usr_…/exp_….json?x-id=DeleteObject host=127.0.0.1:4566`                                     |
| Y el procesador lo gestionó       | `expired=0 failed=1 due=1`, fila dejada en `READY` para la pasada siguiente — el comportamiento diseñado                           |
| **Modelo → sustituto**            | `POST /v1/messages host=127.0.0.1:4555 bytes=1372`                                                                                 |
| Y el servicio lo gestionó         | `LLM weekly-narrative failed (401 …); using rule-based fallback`                                                                   |
| Llamadas con destino al proveedor | **0** — ninguna línea hacia `anthropic.com`, `openai.com`, `voyageai.com` ni `cloudflarestorage.com`                               |
| **Control negativo**              | con la cuenta viva copiada y las costuras quitadas: `✗ NO aislado — 3 de 18 fallan`, código 1                                      |

Las dos filas que importan son las de los sustitutos: **un fallo de DNS también
mantendría la petición dentro de la caja, pero no distingue «no salió» de «nunca se
hizo»**. Aquí el sustituto la recibió, con la clave del objeto y el cuerpo del
mensaje, así que consta a dónde fue.

Las filas que ejercitaron esos dos procesadores son **sintéticas y se insertaron en
la base desechable**: una solicitud de exportación vencida y una persona Pro con
siete reflexiones en la semana ISO en curso. Nada vivo se tocó, y los contenedores
se destruyeron al terminar.

> **Dos defectos de la aplicación que sólo aparecen arrancándola**, los dos
> corregidos aquí y los dos ajenos al ensayo:
>
> 1. **Una variable opcional vaciada impedía arrancar.**
>    `z.string().url().optional()` acepta `undefined` y rechaza `""`, y la cadena
>    vacía es **cómo se escribe una variable borrada** — Coolify la guarda vacía en
>    vez de eliminarla. Con `SENTRY_DSN=` el proceso moría con «Invalid URL», que no
>    se parece a la causa. Afectaba a los cinco campos de esa forma, que son
>    justamente los que uno apaga: `REDIS_URL`, `SENTRY_DSN`, `R2_PUBLIC_URL` y las
>    dos costuras. Arreglado con `urlOpcional()`, que trata la vacía como ausente y
>    **no afloja nada**: un valor presente sigue teniendo que ser una URL
>    (`env.url-opcional.spec.ts`, 27 pruebas, con el caso de `REDIS_URL` en
>    producción, donde sigue siendo un fallo con su propio mensaje).
> 2. **`OPENAI_API_KEY` es requerida y no está en el bloque `.min(1)`.** La exige
>    `superRefine` cuando `VOICE_PROVIDER=whisper`, que es el valor por omisión, así
>    que es fácil de olvidar: se olvidó en el primer fichero del ensayo y la API no
>    arrancó. Ahora figura en la tabla de fronteras y en la puerta.

#### El recurso del ensayo, cerrado con precios leídos — 2026-11-09

El ensayo necesita una caja **independiente** —usar la actual anularía el
escenario— de unos 4 vCPU y 8 GB, que es lo que piden Coolify, PostgreSQL, Redis y
tres aplicaciones a la vez. Lo que sigue sale de las dos páginas públicas de OVH,
leídas entera la tabla de precios de Public Cloud. Las cifras se citan; lo que las
páginas no dicen, se marca como no dicho.

**El VPS NO es el instrumento, y ésa es la conclusión principal.** Su página no
muestra tarifa horaria, ni plazo mínimo, ni cuota de alta, ni si el importe lleva
IVA; y cada precio va precedido de «From» sin que ninguna nota defina qué cualifica
esa palabra. `VPS-2` (4 vCores, 8 GB, 75 GB NVMe, respaldo diario incluido) figura
«**From $8.50 /month**», que es un **suelo, no una tarifa pagadera**. Para un ensayo
de horas eso es el contrato equivocado: se pagaría un mes para usar una tarde.

**El instrumento es una instancia de Public Cloud**, cuya tabla sí encabeza sus dos
columnas `Price(excl. VAT/hour)` y `Price(excl. VAT/month)`.

| Candidato     | Familia           | RAM  | vCore | Por hora    | Al mes                       |
| ------------- | ----------------- | ---- | ----- | ----------- | ---------------------------- |
| **`d2-8`** ✅ | Discovery         | 8 GB | 4     | **$0,0439** | **$24,31** (sin plan)        |
| `c3-8`        | Compute Optimised | 8 GB | 4     | $0,1078     | `12 months plan` $66,89 (\*) |
| `b3-8`        | General Purpose   | 8 GB | **2** | $0,0605     | `12 months plan` $37,54 (\*) |

Se recomienda **`d2-8`**: es la única de las tres que da 4 vCore con 8 GB **y** una
cifra mensual sin plan. En B3/C3/R3 la columna mensual **no es un precio a demanda**
—lleva el prefijo literal `12 months plan` y su nota dice «Price for a 12 months
Savings Plan», estimado sobre 730 h/mes—, así que leerla como «lo que costaría un
mes suelto» sería un error de lectura. Para uso por horas eso es indiferente, pero
conviene no citar esas cifras como si fueran mensualidades a demanda. Y no hay
instancia General Purpose de 4 vCPU/8 GB: B3 empareja 8 GB con 2 vCore.

**El coste, que es una ESTIMACIÓN CONDICIONADA y no un techo contractual.**
Ventana generosa de 12 h — provisionar, instalar Coolify, recrear los tres recursos,
restaurar y recorrer:

| Concepto                              | Tarifa leída | 12 h        | 24 h        |
| ------------------------------------- | ------------ | ----------- | ----------- |
| Instancia `d2-8` (50 GB incluidos)    | $0,0439 /h   | $0,527      | $1,054      |
| IPv4 pública (obligatoria, ver abajo) | $0,00319 /h  | $0,038      | $0,077      |
| **Estimación**                        |              | **≈ $0,57** | **≈ $1,13** |

Todo **excl. IVA**, que es como la página lo declara. Tres avisos, y el tercero es
una corrección:

1. La IPv4 **no es opcional** — «Instances do not include an IPv4 address by
   default» y «The gateway requires a Public IPv4».
2. Comparar estos importes con el «$8,50» del VPS sería mezclar peras y manzanas:
   aquél es VAT-unqualified y éstos son `excl. VAT`.
3. **`d2-8` incluye 50 GB de almacenamiento**, así que la versión anterior de esta
   tabla sumaba un volumen de Block Storage que **no hace falta**. Eso bajaba el
   importe de ≈$0,61 a ≈$0,57, que es poca cosa; lo que importa es lo otro: lo
   presentaba como «techo», y una estimación con los componentes elegidos no es un
   techo. **El importe real depende de la selección efectiva** — región, red y
   recursos— y esa selección tiene que corresponder al presupuesto presentado antes
   de contratar nada.

**¿Hacen falta más de 50 GB?** Medido sobre la caja que sirve staging hoy: los tres
servicios y sus imágenes ocupan ~26 GB, pero **25,9 GB de eso son los diez
candidatos de reversión** que una caja nueva no tiene. Una construcción de cada
servicio más Coolify, PostgreSQL y Redis entra con holgura en 50 GB. Queda como
estimación, no como medición de una caja nueva: la única forma de medirlo es
hacerlo.

**Qué sigue facturando después de borrar la instancia.** Aquí la versión anterior de
este runbook decía que «la página no contiene ninguna frase sobre borrar o detener
una instancia» y deducía lo demás. Era cierto de la **página de precios** y
engañoso como respuesta, porque **la documentación de OVH sí lo explica**: borrar la
instancia **termina su facturación**, y **no borra automáticamente** el
almacenamiento, los snapshots ni los respaldos asociados. Una **IP flotante
desasociada sigue asignada** hasta que se libera.

Así que no es deducción, es lo documentado:

| Recurso                   | Tras borrar la instancia                     | Precio                      |
| ------------------------- | -------------------------------------------- | --------------------------- |
| la instancia              | **deja de facturar**                         | —                           |
| IPv4 flotante sin liberar | **sigue asignada y facturando**              | $0,00319 /h ≈ **$2,33/mes** |
| volumen de Block Storage  | sobrevive y factura por tamaño aprovisionado | $0,000066 /GB/h (`Classic`) |
| snapshot                  | sobrevive y factura por espacio usado        | $0,000066 /GB/h             |
| respaldo de volumen       | ídem                                         | $0,000017 /GB/h             |
| respaldo de instancia     | ídem                                         | $0,0122 /GB/mes             |
| imagen privada            | ídem                                         | $0,0123 /GB/mes             |

Por eso el procedimiento de cierre no termina en «borra la instancia»: termina en
comprobar la factura.

**Procedimiento para terminar el ensayo, en este orden.** Borrar la instancia sí
cierra **su** facturación —eso está documentado— pero **no la de los demás
recursos**, que sobreviven y siguen contando. De ahí que el procedimiento tenga seis
pasos y no uno:

1. **Sacar la evidencia ANTES de destruir nada**, porque el detector y los registros
   viven dentro de la caja: salida de la puerta de aislamiento con su recuento, los
   SHA de las tres imágenes usadas, el recuento de migraciones y el `ready=true` del
   informe de salud, el `rc` de `pg_restore`, el recorrido final y la hora de cada
   paso. A `docs/informes/` lo que es narrativo; a `~/.psico-ops` lo que lleve
   identificadores. **Ningún secreto**, ni un volcado de entorno.
2. Borrar la instancia.
3. **Devolver la IPv4** (no sólo desasociarla) y confirmar que no figura en el
   proyecto.
4. Borrar el volumen, los snapshots, los respaldos de instancia y cualquier imagen
   privada creada.
5. Borrar el **proyecto de Public Cloud** si se creó para esto, que es la forma de
   no dejar un recurso suelto olvidado.
6. **Comprobar la facturación del mes siguiente** y confirmar que no queda ninguna
   línea abierta. Este paso es el que cierra el procedimiento; los anteriores sólo
   lo preparan.

**Y el ensayo usará la versión de PostgreSQL aprobada**: `pgvector/pgvector:pg18`
**fijada por digest**, el mismo que sirve staging, no la etiqueta flotante — que ya
apunta a otro digest. El ensayo de configuración del 09-11 corrió sobre PostgreSQL
17 desechable y eso fue correcto para lo que medía, pero no vale para el nivel 4.

Lo que queda pendiente es **el importe y el compromiso**, que son tuyos: abrir un
proyecto de Public Cloud en la cuenta de OVH. La **estimación** es de **≈ $0,57
excl. IVA** por una ventana de 12 h, y lo que estima son **componentes concretos
y una duración**: una instancia `d2-8` a $0,0439/h más la IPv4 obligatoria a
$0,038. El procedimiento de cierre está escrito arriba.

> **No es un techo contractual, y aquí decía que sí.** Esta línea hablaba de un
> «techo verificado de unos $0,61», dos cosas mal a la vez: el importe llevaba un
> volumen de Block Storage que `d2-8` ya incluye, y «techo» describe una garantía
> que una estimación de componentes elegidos no da. El importe real depende de la
> selección efectiva —región, red, recursos—, y esa selección tiene que
> corresponder al presupuesto aprobado **antes** de contratar nada.

De esos tres, **el primero está comprobado** (2026-11-05): la programación de
`feelverse-staging-postgres` es diaria y activa, sus dos últimas ejecuciones están en
`success`, y en el bucket R2 `syntavera-feelverse-db-backups` hay **14 objetos**, los
cuatro más recientes de 1,17 MB. Conviene no confundir las dos afirmaciones: que un
respaldo esté _configurado_ para subir y que el fichero _esté_ arriba son cosas
distintas, y sólo la segunda sirve el día que el servidor no arranca. Se consulta con
las credenciales que Coolify ya guarda, desde dentro de su propio contenedor, sin
materializarlas en ningún sitio.

Un rollback de **datos** es otra cosa y no se improvisa: exige el restore drill
documentado desde el backup de R2. Una migración `expand → deploy → contract` se
revierte deshaciendo el paso _contract_ primero, y sólo si ese paso aún no corrió.

### 3.0 La pareja API/Web, y por qué no basta decir «no hay migración»

> ### ⚠️ Volver a una imagen anterior a #891 REABRE la oferta de terapia
>
> El mismo mecanismo que las compras, y por la misma razón: la negativa vive en el
> código de la API (`THERAPY_OFFER`, que falla cerrada) y una imagen anterior no la
> conoce. Volvería a listar las seis fichas de demostración como «verificadas», a
> reservar y a pedir el cobro. `THERAPY_OFFER=off` **no** ayuda en esa imagen.
>
> Es independiente de la guarda de compras: hay imágenes con una y sin la otra. Se
> comprueba igual, con el SHA de la etiqueta:
> `git merge-base --is-ancestor 5e4db649 <etiqueta>`. Lo mismo vale para los
> **recursos de ayuda**: una API anterior sirve otra vez los números retirados. La
> Web y el móvil nuevos no los repintan (el móvil sólo acepta una respuesta en la que
> cada línea trae su fuente, y `/ayuda` no consulta a la API); una Web anterior, sí.
>
> **Todo lo que pierde una reversión a las imágenes del 24-11**, para decidirla
> sabiendo qué vuelve. Las dos conservan la guarda de compras (son posteriores a
> `c19358a4`); ninguna migración separa estas imágenes.
>
> | Se vuelve a…   | …y se pierde                                                                                                                                                                                                                                                                                                                                  |
> | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
> | API `31c843f4` | oferta de terapia cerrada (#891, `5e4db649`) · recursos de ayuda con fuente (#895, `9b8efe40`) · **aviso local de crisis** que sale siempre (#897, `503df53a`) · cancelar una baja ya pedida (#893, `bf38195b`) · cambio de correo retirado (#887, `8b0d34b2`): volvería a aceptar solicitudes que no pueden terminar                         |
> | Web `46878ca5` | claves del Diario atadas a su cuenta (#892, `e60c1299`) y **cuenta pendiente hasta que el servidor la confirma** (#899, `0acab1a3`; #900, `eabe123a`) · historial de terapia desde Perfil (#898, `1d923370`) · la fecha y la cancelación de la baja en pantalla (#893) · exportación e interruptores (#888, #889) · recursos retirados (#895) |
>
> Revertir **sólo una** de las dos es posible y no las iguala: la Web nueva tolera una
> API anterior, pero la negativa de Terapia, el aviso y la baja viven en la API.

> ### ⚠️ Volver a una imagen anterior a #864 RETIRA la guarda de compras
>
> Es el caso de reversión con más consecuencias hoy, y conviene tenerlo antes
> que la tabla de abajo: desde #864 la negativa a crear un checkout vive en el
> **código de la API** (`PaymentService.assertPurchasesOpen`), no en una
> variable que una imagen vieja pueda leer. Una imagen anterior **no conoce
> `BILLING_PURCHASES`**: la ignora entera y acepta el checkout como antes.
>
> Qué pasa según lo que se revierta:
>
> | Se revierte     | Qué queda                                                                                                                                                                                                                                                                     |
> | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
> | **Sólo la API** | La Web sigue sin pintar el botón, así que nadie llega por la interfaz normal — pero el servidor **vuelve a aceptar** un checkout por cualquier otra vía: una pestaña vieja ya cargada, una petición directa, un cliente móvil. La puerta deja de existir, no se queda cerrada |
> | **Sólo la Web** | La Web vuelve a ofrecer «Actualizar a Pro» y la API lo rechaza con `503 PURCHASES_CLOSED`. Nadie compra, y quien lo intente se lleva un error                                                                                                                                 |
> | **Las dos**     | Vuelve el estado anterior completo: la interfaz ofrece y el servidor acepta, incluida la creación de un cliente en el proveedor y el guardado de su identificador                                                                                                             |
>
> **Dos cosas que NO cierran las compras en una imagen vieja**, y la segunda
> estuvo escrita aquí como si fuera una vía:
>
> 1. **`BILLING_PURCHASES=off`.** Una imagen que no lee esa variable no cambia
>    de comportamiento porque se escriba.
> 2. **Retirar las credenciales del proveedor.** Esto no deja el servicio con
>    las compras cerradas: lo deja **sin arrancar**. Las cinco `STRIPE_*` están
>    declaradas `z.string().min(1)` en `apps/api/src/config/env.schema.ts`, y
>    lo están en `21f10095`, en `c19358a4` **y en `main` hoy** — comprobado en
>    los tres. No es una limitación del candidato: es el esquema de entorno, y
>    nunca funcionó en ninguna imagen. Vaciarlas tumba la API entera: Eco,
>    lector, diario, todo.
>
> **La vía real es elegir una imagen que lleve la guarda dentro**, y eso se
> comprueba, no se deduce por la fecha. La etiqueta de cada imagen **es el SHA
> del commit**, así que la pregunta tiene respuesta exacta:
>
> ```bash
> git merge-base --is-ancestor c19358a4 <etiqueta> && echo "lleva guarda" || echo "NO la lleva"
> ```
>
> Lo que eso da **hoy** está en la tabla de abajo, y la respuesta cambió a
> mitad del 2026-11-19: por la mañana la única imagen de la API con guarda era
> la que estaba sirviendo —así que no había reversión posible que mantuviera las
> compras cerradas—, y por la tarde, tras desplegar `dbce7e39`, **ya hay dos**.
> La opción 1 de §3.0bis vale ahora también para la API.

Un redeploy de nivel 1 reapunta **un** servicio, así que casi siempre quedan
una API y una Web de alturas distintas sirviendo a la vez. Que un cambio no
traiga migración dice algo de la base de datos y **nada** del contrato entre
los dos procesos: desde #859 el contrato de uso de Eco cambió de forma, y desde
#861 la respuesta de uso lleva además la zona declarada de la persona.

Las dos combinaciones están definidas a propósito, y conviene saber cuál se
tiene:

| Combinación                  | Qué pasa                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Web nueva · API anterior** | `usage.timezone` llega `undefined`. `effectiveTimezone` lo resuelve a UTC y la tarjeta lo **dice** («vuelve a las 00:00 UTC»). Degrada a una hora honesta, no a una hora falsa |
| **Web anterior · API nueva** | el campo viaja y la Web antigua lo ignora: vuelve a contar en la zona del contenedor, que es el defecto que #861 cierra. Funciona; informa peor                                |

Es decir: **ninguna de las dos se rompe.** Así que no hay un servicio
«preferente» que revertir: se revierte **el que haga falta** por el problema
que se tenga, y se declara su efecto. Si el problema está en la Web, se
revierte la Web y la tarjeta vuelve a contar en la zona del contenedor
(informa peor, funciona). Si está en la API, se revierte la API y la Web nueva
degrada a una hora UTC dicha en voz alta. La pregunta operativa es cuál de los
dos servicios tiene el defecto, no cuál de los dos es más barato de mover.

#### El inventario, con la guarda comprobada imagen a imagen

No basta nombrar un commit: una imagen puede haber sido podada, y la de la tabla
del 17-11 lo fue. Y tampoco basta leerlo una vez al día: el **2026-11-19** el
inventario cambió **dos veces**, porque desplegar añade una imagen.

> **Y una suposición que la medición desmintió.** Al leer el inventario de la
> mañana se dieron por tres las imágenes conservadas, y de ahí se dedujo que
> desplegar desalojaría la más vieja. **Medido después del despliegue de la
> tarde: la retención conserva cuatro y no desalojó ninguna.** Es la diferencia
> entre contar lo que había y conocer la política de retención — así que la
> cuenta se lee, no se predice.

##### Después del despliegue de la tarde del 2026-11-19

Desplegados API y worker a `dbce7e39`, de uno en uno, para incorporar la bandeja
autorizada y el comprobador de destinatario (§2.5.1):

| Servicio   | Imagen servida               | ¿Con guarda de compras?                     |
| ---------- | ---------------------------- | ------------------------------------------- |
| **API**    | `dbce7e39`                   | sí — y `c19358a4`, conservada, **también**  |
| **Web**    | `0ae5db7d` (sin cambios hoy) | sí — y `c19358a4`, conservada, también      |
| **worker** | `dbce7e39`                   | no aplica: el worker no decide esa frontera |

**Lo que esto cierra:** la API pasó de **una** imagen conservada con guarda a
**dos**, así que ya existe una candidata de reversión que mantiene las compras
cerradas. La limitación escrita esta misma mañana —«hoy no hay reversión de API
que mantenga las compras cerradas»— queda cerrada por **historia**, que era
exactamente lo que le faltaba, no por mecanismo nuevo.

**El conjunto completo, enumerado después del despliegue** (leído de Coolify el
19-11 y comprobado commit a commit con el `merge-base` de arriba, no por fecha):

| Servicio   | Conservadas                                                | Con guarda                  |
| ---------- | ---------------------------------------------------------- | --------------------------- |
| **API**    | `dbce7e39` (actual) · `c19358a4` · `85ab7c86` · `3ef7c822` | **`dbce7e39` y `c19358a4`** |
| **worker** | `dbce7e39` (actual) · `85ab7c86` · `3ef7c822` · `f15c5c96` | no aplica a esta frontera   |

**La candidata de reversión de la API es `c19358a4`**, y es utilizable hoy:
lleva la guarda y **no hay ninguna migración** entre ella y la imagen servida
(`git diff --name-only c19358a4 dbce7e39 -- apps/api/prisma/migrations`, vacío).

**Aun así, no se hereda.** Antes de revertir se vuelve a leer por las dos vías
(`list_rollback_images` de Coolify y `docker images` en el VPS, que coinciden),
porque la retención puede haberse llevado una imagen entre tanto — que es
exactamente lo que le pasó a `21f10095`.

~~**Y desde el 19-11 esa candidata está protegida de la poda**~~ — **falso,
medido el 22-11.** Se le puso una **segunda etiqueta**,
`feelverse-api-rollback-candidate`, creyendo que quedaba fuera de lo que Coolify
poda. **No aguantó**: el 22-11 la etiqueta ya no existía, y de la API se habían
ido además `85ab7c86` y `3ef7c822`. El servidor tiene `force_docker_cleanup`
activado con limpieza **diaria a las 00:00 (America/Guayaquil)**, leído con
`get_server`, y esa limpieza no respeta una etiqueta extra **dentro** del
almacén de Docker. `c19358a4` sobrevivió con su etiqueta de Coolify, pero por la
retención, no por la protección.

**Lo que protege de verdad es sacar la imagen del almacén.** Desde el 22-11
están guardadas, fuera de Docker, en
`/home/ubuntu/feelverse-rollback/api-c19358a4-6fe5ff3f-20261122.tar` (600, con
su `.sha256`):

| Etiqueta dentro del archivo          | Por qué                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| `aft7nt3p6wsormno2cejtavj:c19358a4…` | la candidata con guarda de compras y sin migraciones de diferencia |
| `aft7nt3p6wsormno2cejtavj:6fe5ff3f…` | la que servía la API antes de #870: la vuelta atrás natural        |

Restaurar es `sudo docker load -i <archivo>`, que devuelve las dos etiquetas
originales y con ellas la imagen a `list_rollback_images`.

**La carga se comprobó el 2026-11-23**: el archivo está íntegro —la suma y, por
dentro, los 25 objetos con su huella—, y `docker load` devolvió las dos etiquetas
con los identificadores previstos: `c19358a4` → `90f5aa31…`, que la limpieza ya
se había llevado del almacén, y `6fe5ff3f` → `6e06f9b4…`, idéntico al que había.
Coolify vuelve a ofrecer `c19358a4`, y los 43 contenedores siguieron igual. **No
es una reversión**: no se arrancó ninguna versión anterior ni se cambió el
servicio activo. El archivo vive en el mismo servidor, así que tampoco cubre
perderlo.

El inventario de la API ese día, de más nueva a más vieja: `6521dc6f` (actual) ·
`e4e1f4be` · `af671664` · `6fe5ff3f` · `dbce7e39` · `c19358a4` (recargada). Las
seis llevan la guarda de compras y entre ellas no hay migraciones. La limpieza
diaria puede volver a llevarse la recargada; el archivo, no.

##### El inventario tras el despliegue de la noche del 19-11

Leído después de llevar API y worker a `6fe5ff3f`, por las dos vías, y
comprobado commit a commit con el `merge-base` de arriba — **no por fecha**:

| Servicio | Conservadas                                                             | Con la guarda de compras |
| -------- | ----------------------------------------------------------------------- | ------------------------ |
| **API**  | `6fe5ff3f` (actual) · `dbce7e39` · `c19358a4` · `85ab7c86` · `3ef7c822` | **las tres primeras**    |

**Nada se desalojó**, otra vez: la retención pasó de cuatro a **cinco**. Es la
segunda medición seguida que desmiente la predicción de la mañana —«conserva
tres y desplegar desaloja la más vieja»—, así que la cuenta **se lee antes de
revertir** y no se deduce.

**La candidata sigue siendo `c19358a4`** y es utilizable: lleva la guarda y
**no hay ninguna migración** entre ella y la imagen servida
(`git diff --name-only c19358a4 6fe5ff3f -- apps/api/prisma/migrations`,
vacío). ~~Y la etiqueta de protección sigue apuntando al mismo id,
comprobado.~~ Cierto esa noche; el 22-11 la etiqueta había desaparecido — ver
arriba.

**Una etiqueta no es un ensayo**, y conviene no leerla como tal. El único
ensayo de reversión ejecutado sigue siendo el **histórico del 2026-10-24**
(§3.1); **rehacer hacia adelante** —fijar `git_commit_sha` a un commit sano y
devolverlo luego a `HEAD`— sigue **sin ensayar** (§3.0bis, opción 2).

El despliegue de la tarde **no trajo migración nueva**: la API informó `71/71`,
el mismo recuento que antes, con `ready=true`, `reason=ok` y `pending` y `failed`
vacíos. El worker arrancó con sus 12 colas y «Awaiting jobs from Redis…», que es
la única señal que da —no tiene healthcheck.

##### Antecedente del mismo día: el inventario de la mañana

Leído el **2026-11-19**, antes de ese despliegue, por las mismas dos vías:

| Servicio   | Imágenes conservadas (de más nueva a más vieja)                                        | ¿Cuáles llevan la guarda?                   |
| ---------- | -------------------------------------------------------------------------------------- | ------------------------------------------- |
| **API**    | `c19358a4` (actual, 18-11) · `85ab7c86` (17-11) · `3ef7c822` (17-11)                   | **sólo la actual**                          |
| **Web**    | `0ae5db7d` (actual, 19-11) · `c19358a4` (18-11) · `a1448207` · `6b069d17` · `fe1fa866` | la actual **y `c19358a4`**                  |
| **worker** | `85ab7c86` (actual, 17-11) · `3ef7c822` (17-11) · `f15c5c96` (07-11)                   | no aplica: el worker no decide esa frontera |

**`21f10095` ya no existe**, ni para la API ni para la Web. La tabla anterior
—del 17-11— lo nombraba como «anterior utilizable» de la API, y la retención
se lo llevó. Es el motivo por el que este inventario se vuelve a leer cada vez
y no se hereda.

**Compatibilidad de esquema, comprobada aparte:** entre `85ab7c86` y `0ae5db7d`
**no hay ninguna migración nueva** (`git diff --name-only … -- apps/api/prisma/migrations`,
vacío). Así que revertir la API dentro de esa ventana es compatible con la base;
lo que bloquea es la guarda, no el esquema. Y **«la versión anterior» no es una
altura común a los tres servicios**: el worker va dos días por detrás a
propósito, porque nada de lo último le toca.

> ⚠️ **El puntero de §3.1 es un antecedente, no el inventario.** Los candidatos
> que allí se nombran son del **24-10** y ya no coinciden con lo que hay. §3.1
> sigue siendo la autoridad sobre **cómo** se revierte y qué residuo deja;
> **qué** imágenes existen se pregunta cada vez.

#### 3.0bis Qué hacer cuando hay que revertir la API y no hay candidata con guarda

**Desde la tarde del 19-11 ya no es la situación**: la API conserva dos imágenes
con guarda, así que la opción 1 vale también para ella. Esto se conserva porque
la situación **vuelve** cada vez que la retención se lleva la penúltima imagen
con guarda, que es cómo apareció la primera vez.

Tres opciones, en orden, con su estado honesto:

| Opción                                                         | Ejecutable hoy                                                                                              | Qué deja                                                                                                                                                                                                  |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 · Revertir el servicio que tiene el defecto** (Web o API)  | **sí para los dos** desde la tarde del 19-11                                                                | `c19358a4` está conservada en los dos servicios: en la Web lleva la interfaz cerrada y en la API lleva la guarda dentro. Nada que arreglar — el servidor sigue rechazando y la pantalla sigue sin ofrecer |
| **2 · Rehacer hacia adelante** desde un commit sano con guarda | **no ensayado**                                                                                             | Coolify guarda `git_commit_sha` por aplicación (hoy `HEAD`); fijarlo a un SHA sano, desplegar y devolverlo a `HEAD` reconstruye en vez de intercambiar. Cuesta una construcción                           |
| **3 · Aceptar una API sin guarda** por una ventana acotada     | **sí**, pero desde el 19-11 **ya no es la única salida**: sólo si no queda ninguna imagen de API con guarda | Hay que mantener la **Web en una imagen con guarda**. Entonces **ninguna pantalla ofrece contratar** y lo que queda abierto es el endpoint                                                                |

Sobre la **opción 2**, con el alcance exacto de lo comprobado: el campo
`git_commit_sha` **se lee hoy** en `get_application` (vale `HEAD`) y **es
escribible** — la referencia de la API de Coolify lo declara como campo
opcional del cuerpo de `PATCH /applications/{uuid}`, junto a `git_branch`, y no
lo marca de sólo lectura. Lo que **no** está comprobado es su semántica: si
escribirlo **fija** el commit de la siguiente construcción o sólo guarda el
dato. Por eso esto se escribe como el **siguiente acto concreto** de este
frente —ensayarlo— y no como recuperación disponible.

Sobre la **opción 3**, lo que sí está comprobado: una API anterior a #864 **no
publica `purchases`** en `/api/plan` (`git grep` sobre `85ab7c86`, vacío), y
las dos pantallas resuelven la ausencia hacia cerrado con `?? false` — fijado
por `apps/web/src/app/dashboard/purchases-closed.contract.test.ts`, que además
mata la mutación `?? true`. De modo que esa ventana no reabre la oferta: reabre
la **puerta**, alcanzable por una petición directa, una pestaña vieja ya
cargada o un cliente móvil antiguo. Se acepta sabiendo eso y se cierra cuanto
antes por la opción 2 — y desde el 19-11, antes de llegar aquí, se agota la
opción 1, que hoy también sirve para la API.

**Y la buena noticia estructural se cumplió el mismo día.** Esto decía «en
cuanto haya un segundo despliegue de API con guarda, la opción 1 vale también
para la API; lo que falta hoy es historia, no mecanismo». Ese segundo despliegue
ocurrió la tarde del 19-11 (`dbce7e39`), y con él la fila 1 dejó de ser sólo de
la Web.

Lo que no cambia es el método: **se comprueba la guarda de la candidata antes de
revertir**, con el `merge-base`, porque la retención puede haberse llevado
precisamente la que se recuerda — ya pasó con `21f10095`.

Lo que NO está comprobado es cualquier pareja más antigua que #859: la forma de
`UsageEco` cambió ahí (`used`/`quota`/`window`/`resetsAt` donde antes había
`messagesThisPeriod` emparejado con un cupo que no se aplicaba). Una Web
posterior a #859 contra una API anterior a #859 leería campos que esa API no
emite. De las imágenes de hoy, eso descarta `d3a67e27` y `fe1fa866` como
pareja de una Web actual. Al elegir se mira el par, no sólo el servicio que
molesta.

#### Y una precisión de alcance, que no es un defecto

Compartir el criterio de zona **no** es sincronización instantánea. La
respuesta de `/api/billing/usage` conserva una caché de cinco minutos cuya
clave no incluye la zona, y `PATCH /api/user/timezone` no la invalida. Así que
quien cambie su zona puede ver la tarjeta de Mi Plan contando en la anterior
durante hasta cinco minutos, mientras el mensaje de Eco —que se compone por
petición— ya cuenta en la nueva. Vence el TTL y se cura solo.

Distinto del defecto que #861 cerró: allí la tarjeta contaba en la zona del
**contenedor** y ninguna espera lo arreglaba.

### 3.1 Volver atrás cuando hay reclamaciones pendientes

Un redeploy de la versión anterior no siempre es gratis, y hay un caso
concreto en el que no lo es. Conviene tenerlo escrito antes de necesitarlo.

La migración `20261023120000_dord_stripe_event_claim` hizo opcional
`StripeEvent.processedAt`. Nulo significa «reclamado y sin terminar»: la fila
se escribe antes de aplicar el efecto y se sella después, para que un intento
que muere a mitad no quede marcado como hecho.

Las **escrituras** de la imagen anterior siguen siendo compatibles —siempre
ponen un valor—. La **recuperación** no: esa imagen da por procesado cualquier
evento cuya fila exista, porque su comprobación es `findUnique(...) != null`.
Una reclamación pendiente la saltaría, y su efecto se perdería sin que nada lo
dijera.

#### Lo que esta sección decía y era falso — corregido el 2026-10-24

Las dos versiones anteriores se apoyaban en dos supuestos que la documentación
de Stripe contradice. Se retiran, y se dice cuáles eran, porque un
procedimiento de recuperación que reposa sobre una creencia equivocada es peor
que no tenerlo: da confianza sin darla.

**Supuesto retirado nº 1 — «deshabilitar el endpoint no pierde entregas».**
Falso. La documentación es explícita: _«If your destination has been disabled
or deleted when we attempt a retry, we prevent future retries of that
event»_. Deshabilitar no pone las entregas en una cola que se vacía al
reabrir: si un reintento cae mientras el endpoint está deshabilitado, Stripe
**deja de reintentar ese evento**. Sólo si se reabre _antes_ de que toque un
reintento sobreviven los futuros. Es decir, el paso que la versión anterior
presentaba como «cortar la entrada sin perder nada» era, exactamente, la forma
de perderlas.

**Supuesto retirado nº 2 — «una pendiente de más de cuatro días ya no se
reenviará».** Falso también. Existe el reenvío **manual**, y su ventana es
mucho más larga que la del reintento automático: _«Resend»_ en el panel
funciona **hasta 15 días** desde la creación del evento, y
`stripe events resend` desde la CLI **hasta 30 días**. Una pendiente antigua
sigue siendo reentregable, así que excluirla del recuento por su edad vuelve a
abrir el agujero que el recuento existe para cerrar. La antigüedad **no**
clasifica nada.

**Y el modo del entorno importa.** La ventana de reintento automático no es la
misma en todas partes: hasta **tres días** con retroceso exponencial en modo
live, pero **tres intentos en unas pocas horas** para eventos creados en un
sandbox. La clave de Stripe de FeelVerse staging es de **modo test**
(comprobado el 2026-10-24 leyendo el prefijo de la clave dentro del
contenedor, sin imprimirla), así que ahí la ventana automática es la corta.
Cualquier número que se escriba aquí tiene que decir de qué modo habla.

#### Por qué contar cero tampoco basta, por una razón distinta

Aunque el recuento fuera correcto, sigue habiendo una ventana entre comprobar
y cambiar la imagen: un webhook que llegue en ese hueco crea una reclamación
nueva, y la imagen vieja arranca con una pendiente que no sabe recuperar. Eso
no se arregla con un recuento más fino. **No existe una maniobra sobre el
endpoint que lleve ese riesgo a cero**, y esta sección ya no pretende lo
contrario: lo acota y declara el residuo.

#### El procedimiento

La idea que lo ordena: **las pendientes no se descartan por edad, se
clasifican por evidencia**; y lo que se separa no es «entrada abierta» de
«entrada cerrada» —que no está en nuestra mano— sino **operaciones en curso**
de **admisiones nuevas**.

1. **Inventariar TODAS las pendientes**, sin filtro temporal, y sacarlas de la
   base a un archivo privado antes de tocar nada — porque después del cambio
   de imagen ese listado es la única forma de saber qué reconciliar:

   ```sql
   SELECT "stripeEventId", type, "createdAt"
     FROM "StripeEvent"
    WHERE "processedAt" IS NULL
    ORDER BY "createdAt";
   ```

2. **Clasificar cada una con evidencia**, no con supuestos. Para cada evento
   se lee el objeto **autoritativo** en Stripe —la propia documentación lo
   recomienda: _«You can also use the API to retrieve any missing objects»_—
   y se compara con la fila local:

   | Clase             | Criterio                                                                                        | Qué se hace                                                                                                         |
   | ----------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
   | **CONVERGIDA**    | el estado local YA es el que aplicar el evento produciría                                       | se sella **registrando esa evidencia**. No es sellar a mano: es constatar que el efecto está                        |
   | **REENTREGABLE**  | el efecto falta y el evento está dentro de la ventana de reenvío manual (15 d panel / 30 d CLI) | se reentrega **con la imagen nueva**, que es la única que sabe reaplicar una reclamación sin sellar                 |
   | **IRRECUPERABLE** | el efecto falta y la ventana de reenvío pasó                                                    | **bloquea el rollback** hasta que alguien reconcilie esa suscripción a mano contra Stripe. No se sella, no se borra |

3. **Separar admisiones nuevas de operaciones en curso.** Deshabilitar el
   endpoint queda descartado por el supuesto nº 1. Lo que sí se puede es
   elegir una **ventana de tráfico bajo** y dejar que las operaciones activas
   terminen solas: el candado por persona vive en su transacción y la
   relectura tiene plazo, así que bastan unos segundos sin peticiones nuevas
   en el registro de la aplicación. Esto **acota** la ventana; no la elimina.

4. **Reverificar inmediatamente antes de cambiar la imagen** — el inventario
   completo del paso 1, sin filtro de edad, tiene que estar vacío de
   REENTREGABLE e IRRECUPERABLE.

5. **Cambiar la imagen.**

6. **Reinventariar inmediatamente después.** Toda fila `processedAt IS NULL`
   creada en la ventana es un ítem conocido, y su vía de recuperación **ya no
   es el reenvío**: con la imagen vieja sirviendo, reenviar el evento lo
   saltaría por existir la fila. Se reconcilia **a mano** contra el estado
   real en Stripe, usando el listado del paso 1 más lo nuevo. Esta obligación
   es parte del rollback, no una tarea posterior opcional.

**Si una pendiente queda IRRECUPERABLE, o no hay forma de reconciliar lo que
aparezca después del cambio**, el rollback queda **bloqueado**: se conserva la
versión nueva sirviendo y se resuelve con el estado real de cada suscripción
antes de volver a intentarlo.

**No se borran las filas pendientes ni se les pone fecha a mano.** Las dos
cosas convierten un efecto no aplicado en uno dado por hecho, que es
exactamente lo que esta columna existe para evitar. Sellar tras comprobar la
convergencia es otra cosa: ahí el efecto **está**, y lo que se registra es esa
comprobación.

> **La migración no se reescribe.** `20261023120000_dord_stripe_event_claim`
> ya está aplicada en staging y su archivo SQL es inmutable. Su comentario
> contiene la regla del intervalo de cuatro días que esta sección acaba de
> retirar: **manda este runbook**, no aquel comentario. Editar el SQL de una
> migración aplicada cambiaría su suma de verificación y rompería el ledger,
> que es un daño mayor que un comentario desactualizado con su corrección
> escrita aquí.

#### Qué está comprobado — ensayo operativo del 2026-10-24

Hasta esta fecha había dos cosas distintas y sólo una hecha: la regla del
código antiguo estaba **reproducida en una prueba**
(`billing-events.pg-spec.ts`), que acredita el MOTIVO de la precondición,
pero **el ensayo operativo con el artefacto anterior real faltaba**. Ya no.

**Cómo se ensayó, para que se pueda repetir.** Base desechable
`dord_rehearsal_test` en un contenedor propio sobre una red de Docker sin
otros miembros, restaurada del respaldo diario de staging de ese día
(`pg-dump-feelverse_staging-1792818005-…`, 1 213 966 bytes,
`sha256:8af937d4e7a9…`). Antes de arrancar nada se registró el destino:
`current_database() = dord_rehearsal_test` —no la activa—, 101 tablas, 71
migraciones aplicadas, **la migración `20261023120000_dord_stripe_event_claim`
presente** y `processedAt` con `is_nullable = YES`. La clave de Stripe del
entorno es de **modo test**, comprobado por su prefijo dentro del contenedor
y sin imprimirla.

Se condujo el `handleWebhook` **compilado de cada imagen** —el
`PrismaService` de la propia imagen, con su adaptador y su esquema— y se
sustituyó **sólo Stripe** por un doble sin red: si algo hubiera intentado
salir, el doble lo habría hecho fallar. Las dos imágenes son las que Coolify
tiene en el servidor: `6cb27281` (anterior, sin la columna reclamable) y
`725df576` (actual).

**Las reclamaciones pendientes las escribió el código real**, no una mano: la
imagen nueva reclama y el doble hace fallar la relectura, así que la fila
queda con `processedAt` nulo y el efecto sin aplicar, que es exactamente cómo
se produce en la vida real. Una de ellas se **envejeció** a 10 días con un
`UPDATE` sobre `createdAt`; envejecer una fila no finge un efecto, el efecto
sigue sin aplicar.

| Escenario                                                 | Observado                                                                                                                                                      |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pendiente reciente, imagen **anterior**                   | `Skipping already-processed Stripe event` · **0** llamadas a Stripe · efecto **sin aplicar** · fila sigue pendiente → **el efecto se pierde**                  |
| Pendiente de **10 días**, imagen anterior                 | idéntico — **la edad no cambia nada**                                                                                                                          |
| Las dos, imagen **actual**                                | `Reapplying … a previous attempt did not finish` · 1 relectura · `Synced subscription … plan=PRO` · fila **sellada** · inventario → **0**                      |
| Pendiente **ya convergida** (efecto aplicado, sin sellar) | la reentrega converge y **sella por código**, sin duplicar el efecto y **sin escribir `processedAt` a mano**                                                   |
| La **ventana** inventario → cambio de imagen              | inventario **0**; llega un webhook; deja una pendiente que **no estaba en el inventario**; la imagen anterior la salta → **el residuo declarado, reproducido** |

Dos cifras que cierran el supuesto retirado nº 2: con las dos pendientes en la
base, el recuento correcto veía **2** y el recuento antiguo —el del filtro de
cuatro días— veía **1**. Esa diferencia era exactamente la pendiente que el
filtro excluía, con su efecto sin aplicar.

**Qué queda acreditado:** el rollback a la imagen anterior **ya no está
condicionado a este ensayo**. Sigue condicionado a su precondición de
contenido —cero pendientes irrecuperables y el procedimiento de los pasos
1–4 ejecutado— y el residuo de la ventana sigue existiendo, porque ninguna
maniobra sobre el endpoint lo lleva a cero. Lo que ya no hace falta es
averiguar si la imagen anterior pierde una pendiente: pierde, y está medido.

Los contenedores y la red del ensayo se retiraron al terminar; el respaldo
original no se tocó.

#### El residuo: qué falta exactamente, dicho sin rodeos

Conviene separar dos cosas que el ensayo dejó en estados distintos.

**Está medido** que la imagen anterior pierde una pendiente, y **está escrito**
qué hacer con ella: reconciliarla a mano contra el estado real en Stripe
(pasos 1–4, más el listado del inventario). Eso es un procedimiento.

**No está demostrado** que ese procedimiento funcione. Nadie lo ha ejecutado
—ni en el ensayo, ni antes—, así que no hay un mecanismo de reconciliación
_comprobado_ para el residuo: hay instrucciones sin estrenar. La diferencia
importa porque el residuo aparece precisamente cuando ya se volvió atrás, es
decir cuando el código que sabe reclamar ya no está sirviendo.

Lo honesto, entonces: **el rollback deja un hueco cuyo cierre depende de un
procedimiento manual que no se ha probado nunca.** Probarlo pide su propio
ensayo —una pendiente de la ventana, reconciliada a mano de principio a fin
contra Stripe en modo test— y ese ensayo **no se hizo aquí**.

#### Candidatos de reversión, por servicio (2026-10-24)

Los tres servicios sirven hoy el mismo commit, `725df576`. Las imágenes
anteriores **siguen en el servidor y no se borran**: son el candidato de
reversión.

| Servicio                   | Sirviendo ahora (`725df576`) | Anterior disponible                                     |
| -------------------------- | ---------------------------- | ------------------------------------------------------- |
| `feelverse-staging-api`    | `sha256:6a617e7580ed…`       | `6cb27281` · `sha256:03bb9cb5052b…` · 2 días            |
| `feelverse-staging-web`    | `sha256:fe5533b9e739…`       | `6cb27281` · `sha256:0d549b59ccb5…` · 2 días            |
| `feelverse-staging-worker` | `sha256:46b80c12b899…`       | **`c0234ba5`** · `sha256:25b3f4f9e757…` · **2 semanas** |

**«La versión anterior» no es una versión.** El worker no tiene build de
`6cb27281`: su anterior es de dos semanas antes. Una reversión coordinada
movería API y Web dos días hacia atrás y el worker **dos semanas**, saltándose
todo lo intermedio —y el worker es quien corre los crons de facturación, el
digest y el resumen semanal—. Si hace falta volver atrás de verdad, el worker
se reconstruye desde `6cb27281` antes de conmutar, o se acepta por escrito que
su salto es mucho mayor.

Aparte: **`6cb27281` es anterior a la migración del reclamo** y por eso queda
fuera del rollback normal — volver ahí es el escenario cuyo residuo acaba de
describirse, no una reversión rutinaria.

### 3.2 Volver atrás en el contenido de un capítulo

Distinto del rollback de imagen, y conviene no confundirlos: aquí no se revierte
código, se revierte **qué revisión de un capítulo está publicada**. Se usó el
2026-11-13 al reabrir C01 como `v1.1`.

**El mecanismo.** Content Core versiona por revisiones: cada ingesta mina una
revisión nueva y la publica en la misma transacción, y **nunca borra un
`ContentBlock`**. Volver atrás es reapuntar `Edition.publishedRevisionId` a la
revisión anterior, que sigue entera. Comprobado en C01: tras publicar la revisión
2, la **revisión 1 se preserva** con sus bloques.

**La precondición, y por qué está en el código y no sólo aquí.** El camino nativo
del lector abría la sesión **creando una fila nativa a cero**. La fila legada no se
tocaba nunca —ni se borraba ni se ponía a cero—, pero el avance de las 9 sesiones
vivas de C01 —2 completadas— dejaba de verse en el momento de la transición: esas
personas habrían abierto un capítulo que ya habían leído y lo habrían visto sin
empezar, con sus cifras intactas en la base. Por eso `openNativeSession` **siembra
en vez de mover**: sólo escribe sobre una fila en blanco (0 %, 0 s, sin completar,
sin último bloque), y la legada se queda donde está. Eso es lo que hace reversible
el corte.

> Esta frase decía que el código anterior «habría **borrado** el avance de nueve
> personas» y que «la reversión habría encontrado filas ya puestas a cero». Las
> dos cosas eran falsas: la fila legada siempre sobrevivió, y la que nacía a cero
> era **otra**, la nativa. Corregido el 2026-11-16.

**Qué vuelve y qué no, con precisión.** Volver a la revisión legada devuelve a esa
persona a su fila de siempre, con su progreso, su tiempo, su completado y su última
posición. Lo que **no** vuelve a verse es el avance escrito por la vía **nativa**
después del corte: sigue almacenado en su fila, intacto, pero nadie lo ve mientras
se sirva la revisión anterior —y volver a cortar lo recuperaría—. Cualquier
operación de recuperación tiene que contar con ese efecto visible: a quien leyó
después del corte, la reversión le retrocede la pantalla, no los datos. Esto no es
una promesa: lo prueba `reader-cutover-progress.pg-spec.ts` (§ «volver atrás»,
`lo que NO vuelve es lo escrito por la vía nativa, y se dice`).

**Y la apertura es atómica desde el 2026-11-16.** La siembra decidía mirando si la
fila estaba en blanco y escribía tres consultas después, condicionando sólo por id;
y creaba la fila con un `create` suelto. Dos aperturas simultáneas podían dejar a
una persona sin capítulo (P2002), y un latido o un «capítulo terminado» que llegara
durante la inicialización quedaba sustituido por las cifras legadas. Hoy la creación
va por `upsert` sobre la clave única y la siembra por **comparar-y-fijar**: escribe
sólo mientras la fila siga en blanco, y si alguien ganó la carrera se conserva lo
suyo y se devuelve el estado actual. Seis regresiones con **dos conexiones** a
PostgreSQL en `native-session-concurrency.pg-spec.ts`.

**Lo que esa apertura NO cierra, para que una recuperación cuente con ello.** El
latido (`PATCH /api/lector/session`) lee y luego escribe, sobre dos columnas:
suma el tiempo y toma el máximo del porcentaje, las dos cosas **contra lo que
leyó**. Si lee la fila en blanco y escribe después de la siembra, puede sustituir
**tanto el tiempo como el porcentaje** recuperados. La actividad de esa persona se
conserva —es el invariante— y la fila legada sigue intacta, así que el dato nunca
se pierde; lo que puede quedar tapado es el avance legado, y entonces una
reversión al contenido anterior lo vuelve a mostrar. Es **deuda separada**, no
observada en staging, y cerrarla pide escrituras condicionadas en el latido: un
incremento atómico sólo del tiempo no bastaría.

**Orden obligatorio**, porque la API sirve el texto y su normalizador tiene que
reproducir el payload byte a byte:

1. Desplegar la **API** con el código de la revisión nueva.
2. Comprobar sobre el **artefacto servido** que su normalizador reproduce el
   payload idéntico.
3. Ingerir en seco, leer el plan, y sólo entonces `--apply`.

**Qué comprobar antes y después**, no sólo que las filas sigan existiendo: el
porcentaje, el tiempo, el completado, la última posición y las anotaciones **tal
como los sirve el lector** a una persona, más que los anclajes de los pasajes
resuelvan a los mismos bloques. En C01 se midió por HTTP en una sesión propia antes
y después (`pct=0.1383` las dos veces).

**Lo que esta reversión no deshace.** Una marca creada contra el texto nuevo
—subrayado, anotación— sigue apuntando a su ancla; volver a la revisión anterior no
la borra, pero puede dejarla anclada a un bloque que esa revisión no publica. Es la
marca de esa persona, visible para ella, no el libro.

---

## 4 · DEPLOY PRODUCTION

**No se ejecuta en esta tarea.** Requiere su propio gate y, antes:

Estado al 2026-11-07, para que la lista sirva de puerta y no de recordatorio
(**las puertas 1 y 7 se cerraron el 2026-12-09**, con la aceptación visual de Jorge y con el ensayo de nivel 4; antes
se había movido **dos veces** el 19-11 —por la tarde con el correo
montado, y por la noche con el recorrido cerrado— y la 6 ganó un matiz ese mismo
día; el tramo que queda detrás de las puertas está desglosado en **§4.1**):

|     | Precondición                                              | Estado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Staging validado y estable                                | ✅ **CERRADA el 2026-12-09.** Jorge: «Aceptación visual de FeelVerse (46878ca5, 24 nov 2026): Acepto el conjunto.» Material del 24-11, decisión del 09-12 ([ficha §2.1](../operations/tramo-a-produccion.md)). Antes de esa fecha estaba ⚠️ **a falta de una sola cosa, desde la noche del 19-11.** Recorridos funcionales comprobados: lectura, Diario con su recuperación, exportación, Eco, Mapa, Evolución, Círculos con dos partes, las cinco microguías de C01 y —desde el 19-11— la **recuperación de cuenta por correo**, cerrada con recepción real en `qa@syntavera.dev` y aceptada por el propietario: los siete estados de §2.5.1 en ✅, con el enlace ya usado en 410, la contraseña anterior en 401 y la ruta del worker comprobada por exportación de datos. Lo único que faltaba era la **aceptación estética**, dada el 09-12 |
| 2   | Números de límites tomados de staging, no inventados      | ✅ **resuelto (07-11).** Medido en reposo, durante un recorrido representativo y en concurrencia acotada: 846 MiB de los 4 GiB declarados (20,7 %), el recorrido de las **cinco** microguías de C01 cuesta +40 KB y 65 filas (~8 KB por recorrido suelto), y ocho lectores concurrentes dan p50 194 ms. **Margen elegido: no cambiar ningún límite**, con la CPU de la API como único número tenso (50,3 % de su cuota para una persona). [Detalle y cómo repetirlo](../operations/capacidad-y-postgresql.md)                                                                                                                                                                                                                                                                                                                                  |
| 3   | Versión de PostgreSQL de producción consultada y decidida | ✅ **decidida (07-11): `pgvector/pgvector:pg18` fijada por digest**, que es lo que ya corre — PostgreSQL 18.6, `vector 0.8.6`, estable. El pin hace trabajo real: la etiqueta flotante `pg18` apunta hoy a otro digest, así que con la etiqueta a secas una caja nueva traería otra imagen. Producción usa el **mismo digest**. Supuesto fechado: Docker Hub no promete retención indefinida, así que copiar la imagen a un registro propio queda abierto                                                                                                                                                                                                                                                                                                                                                                                      |
| 4   | Backup con restore drill **ejecutado**                    | ✅ **hecho.** Restauración comprobada, y el 06-11 además desde fuera del servidor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 5   | Artefacto versionado por commit SHA, nunca `latest`       | ✅ **hecho**, y reforzado: las imágenes se etiquetan por SHA, y las buenas tienen además una etiqueta **estable** (`feelverse-api-known-good:<fecha>-<sha>`), porque la del commit ya demostró que otra construcción la sobrescribe                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 6   | Rollback de nivel 1 ensayado                              | ✅ **hecho** el 2026-10-24 (§3.1). Entre el 18 y el 19-11 arrastró una condición: para la **API** no quedaba candidata que conservara la guarda de compras. El despliegue de la tarde del 19-11 la cerró — la API conserva ahora **dos** imágenes con guarda (§3.0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 7   | Nivel 4 ensayado, o asumido como riesgo abierto           | ✅ **ENSAYADO el 2026-12-09**, con la autorización de Jorge (hasta US$ 15 en total). Staging reconstruido entero en una instancia nueva de OVH desde el respaldo de R2: base idéntica a staging, API `ready` 71/71, acceso, capítulo, una entrada del Diario anterior al respaldo, worker procesando hacia el sustituto local, y aislamiento comprobado. Instancia borrada; el proyecto, vacío, con la baja solicitada ([§3](#el-ensayo-ejecutado--2026-12-09), [ficha §2.2](../operations/tramo-a-produccion.md)). Antes de esa fecha: ❌ no ensayado, preparado y comprobado esa misma mañana                                                                                                                                                                                                                                                |

Así que **las siete puertas están cerradas**: la 7 **se cerró el 09-12** con el
ensayo de nivel 4 ([ficha §2.2](../operations/tramo-a-produccion.md)), y la 1, ese
mismo día, con la aceptación visual. **Cerrar las puertas no prepara producción**:
detrás quedan Sentry, los avisos, la capacidad, los textos públicos, el correo de
producción y los propios recursos (ficha §5). Las puertas 2 y 3 **se cerraron el
07-11** y no vuelven a contarse: la capacidad está medida y el margen elegido, y
la versión de PostgreSQL está decidida y fijada por digest. No hay que repetir
esas mediciones para abrir producción; volver a abrirlas sería trabajo que ya se
hizo.

> **Y cerrar el correo no movió nada más.** Es el error que conviene no cometer
> al leer una fila que pasa a verde: el **estado global de F3**, la aceptación
> estética, el ensayo de nivel 4, Sentry y lo editorial **conservan su alcance
> exacto**. Lo que el 19-11 cierra es un recorrido —que una persona que olvida
> su contraseña la recupere—, no las condiciones de producción.

> Esta frase decía «tres puertas siguen cerradas —2, 3 y 7—» y contradecía a las
> dos filas que tiene justo encima, que ya decían ✅. Corregido el 2026-11-09.

Forma idéntica a staging con recursos **separados**. Ningún recurso con estado se
comparte entre entornos, y `PSICO_ENV=production`.

> **Las puertas no son toda la lista.** El orden completo hasta el corte —Sentry
> activo, avisos, capacidad, textos públicos y el correo de producción— vive en
> [la ficha §5](../operations/tramo-a-produccion.md), y lo que hace falta en cada
> paso, en [el inventario](../operations/inventario-produccion.md). Es un solo
> procedimiento, conciliado el 2026-12-03.

### 4.1 El tramo restante, pendiente por pendiente — corte del 2026-11-19 (noche)

La tabla de arriba son las puertas. Esto es el **trabajo** que queda detrás de
ellas, con una distinción que conviene no perder: **que algo no impida decidir
el piloto no lo convierte en cumplido para producción.** Son dos listas de
requisitos distintas sobre el mismo producto.

> **Qué se movió el 19-11**, para no releer la tabla entera: sólo la fila 1, y
> **dos veces en el mismo día**. Por la tarde el correo dejó de ser «faltan tres
> insumos externos» y pasó a «falta pegar una credencial y recorrerlo»; por la
> noche quedó **cerrada**, con recepción real y aceptada por el propietario. El
> resto de las filas es del corte del 17 y 18-11 y **no cambió** — ni la
> aceptación estética, ni el nivel 4, ni Sentry, ni lo editorial.

La secuencia no cambia:
**PLATFORM_FIRST → LANDING_APROBADA → FIDELIDAD_VISUAL → EDITORIAL_FINAL.**
PLATFORM_FIRST está satisfecha como decisión (OVH + Coolify, exclusivo) y le
queda una comprobación: el ensayo de nivel 4. LANDING_APROBADA está aceptada
desde el 16-10. Las dos siguientes son las que concentran lo pendiente.

| Pendiente                                      | Qué falta                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Qué resultado la cierra                                                                                                                                                                                                                                           | Quién puede resolverla                                                 | ¿Qué impide?                             | Siguiente paso concreto                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 · Recuperación de cuenta por correo**      | ✅ **CERRADA el 19-11 por la noche** (#868), con recepción real y aceptada por el propietario. Los **siete** estados de §2.5.1 en ✅: dominio verificado por Resend (`sa-east-1`), bandeja autorizada `qa@syntavera.dev` creada en Microsoft 365 y escrita en los dos recursos, credencial instalada por Jorge, API y worker desplegados a **`6fe5ff3f`** (`ready=true`, 71/71, listas vacías), **mensaje recibido en bandeja principal**, **cuenta recuperada** y **ruta del worker** comprobada por exportación de datos. La restricción aguantó: tres mensajes, los tres a la dirección autorizada | ✅ ya está: registro 201 → verificación abierta (`emailVerified: true`) → recuperación pedida desde la app → contraseña nueva **204** → acceso en sesión limpia **200** → enlace ya usado **410** → contraseña anterior **401** (no un 429, que no probaría nada) | hecho — la credencial la instaló **Jorge**, el resto fue ejecución mía | **nada ya**                              | **ninguno de este frente.** Lo que vuelve a aplicar es por persona: la dirección de cada participante necesita **su propia entrada** en `EMAIL_ALLOWLIST`, en **API y worker**, conservando las anteriores (§2.5.1)                                                                                                                                                                               |
| **2 · Decisión B**                             | una frase. Nada técnico: el modo ya es `pilot` y la lista ya existe con un id                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | ids añadidos a `GUIDE_PILOT_USER_IDS` y un redespliegue                                                                                                                                                                                                           | **Jorge**                                                              | **el piloto ACOMPAÑADO** · no producción | leer `docs/product/piloto-minimo.md` §8 y decir sí o no                                                                                                                                                                                                                                                                                                                                           |
| **3 · Recuperación completa en OVH (nivel 4)** | ✅ **ENSAYADA el 2026-12-09** en una instancia nueva, desde el respaldo de R2, y borrada ese mismo día; consumo, US$ 0,036 ([ficha §2.2](../operations/tramo-a-produccion.md)). _Hasta entonces:_ **la caja**, una instancia temporal cuyo coste no estaba aprobado. Quedan la confirmación por correo de la baja del proyecto, ya vacío, y la factura de diciembre                                                                                                                                                                                                                                   |
| **4 · Aceptación visual**                      | ✅ **CERRADA el 2026-12-09**: «Acepto el conjunto» sobre el material del 24-11 (`46878ca5`). _Hasta entonces:_ **tu visto bueno sobre el resultado corregido**. El 24-11 se sirvieron los catorce ajustes que pediste ver antes; autorizar los ajustes **no** cierra la puerta. Las diez decisiones anteriores siguen cerradas (`docs/product/aceptacion-visual-2026-11-18.md`)                                                                                                                                                                                                                       | que mires la página recapturada y digas «acepto el conjunto», o qué cambiarías                                                                                                                                                                                    | **Jorge**                                                              | **producción**, no el piloto             | [ficha §2.1](../operations/tramo-a-produccion.md)                                                                                                                                                                                                                                                                                                                                                 |
| **5 · Observabilidad**                         | **activarla.** La preparación está hecha y servida (#881): lista blanca, dos puertas, sin trazas ni sesiones, en API, worker, servidor de Web, Edge y navegador; ensayada en local con señuelos aleatorios. El DSN sigue ausente y **no hay acceso** a ninguna organización                                                                                                                                                                                                                                                                                                                           | cinco eventos controlados —API, worker, servidor de Web, Edge y navegador— con `environment: staging`, el SHA servido y cero señuelos                                                                                                                             | la cuenta y la región, **Jorge**; lo demás, mío                        | **producción**, no el piloto             | [ficha §2.3](../operations/tramo-a-produccion.md)                                                                                                                                                                                                                                                                                                                                                 |
| **6 · Google**                                 | `GOOGLE_CLIENT_ID`, ausente. Sin él el producto simplemente **no ofrece el botón**, que es un estado honesto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | el botón aparece y una cuenta entra por él                                                                                                                                                                                                                        | **Jorge** (el clientId)                                                | **ninguno de los dos**                   | decidir si entra en el alcance de v1; si no, no hace nada                                                                                                                                                                                                                                                                                                                                         |
| **7 · Editorial y comercial**                  | **cuatro** del paquete del 07-11: sucesor del Dúo, las otras dos obras, el primer recurso de audio, y precios con apertura de cobros. Las tres primeras del paquete se ejecutaron el 12 y 13-11; **B es la fila 2 de esta tabla y no se cuenta aquí**                                                                                                                                                                                                                                                                                                                                                 | cada una tiene su propia forma de cerrarse; están redactadas una por una en `docs/product/paquete-editorial-2026-11-07.md`                                                                                                                                        | **Jorge**                                                              | **producción** (EDITORIAL_FINAL)         | resolverlas juntas, con su propuesta delante. Ninguna abre cobros por sí sola: eso tiene seis condiciones propias (§8)                                                                                                                                                                                                                                                                            |
| **8 · Recursos de producción**                 | **no existen.** El proyecto de Coolify tiene tres aplicaciones y las tres son de staging. Hacen falta API, Web, worker, PostgreSQL y Redis **separados**, con `PSICO_ENV=production` y ningún recurso con estado compartido                                                                                                                                                                                                                                                                                                                                                                           | los cinco recursos creados, con su entorno completo y sus dominios                                                                                                                                                                                                | **yo**, una vez abiertas las puertas 1 y 7                             | **producción**                           | no se empieza antes de las puertas. Y el correo, ya cerrado en staging, **no se hereda**: producción tiene sus propios recursos y su propio entorno, y ahí `EMAIL_ALLOWLIST` **ausente** significa «escribe a tus usuarios». No consta una decisión que lo autorice: los recursos nacen con la bandeja de QA como canario y el paso a todas las cuentas es la decisión 9 de la ficha, en el corte |
| **9 · Despliegue, validación y corte**         | el procedimiento está escrito (§1, §2, §5, §6) y **nunca se ha ejecutado** contra producción                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `ready=true` con `pending` y `failed` vacíos, el recorrido de §2.6 y el corte de DNS de §5                                                                                                                                                                        | **yo**, después de la 8                                                | **producción**                           | va detrás de la 8, y la 8 detrás de las puertas                                                                                                                                                                                                                                                                                                                                                   |

### El siguiente paso concreto de cada frente — 2026-11-18, con la fila de correo del 19-11 (noche)

Una tabla distinta de la de arriba a propósito: aquélla dice **qué falta**,
ésta **qué se hace a continuación**, que no siempre es lo mismo.

| Frente                  | Siguiente paso, concreto                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Correo** _(19-11)_    | ✅ **hecho, nada a continuación.** El frente se cerró esa noche: credencial instalada por Jorge, API y worker a `6fe5ff3f`, mensaje **recibido en bandeja principal** y **cuenta recuperada**, más la ruta del worker por exportación de datos (§2.5.1). Lo único que vuelve es **por persona**: la dirección de cada participante entra en `EMAIL_ALLOWLIST`, en los **dos** recursos, conservando las anteriores — el recorrido cerrado con QA **no autoriza** el correo de nadie más |
| **Ensayo de nivel 4**   | ✅ **hecho el 09-12**: autorizado hasta US$ 15 en total, ejecutado y retirado por US$ 0,036. Quedan dos clics del titular: **confirmar en el correo de OVH la baja del proyecto**, ya vacío, y **leer la factura de diciembre** cuando llegue. Los tres huecos que encontró —push de móvil fuera de la puerta, chequeo de Prisma, copy de la reja del Diario— van aparte (§3, [«El ensayo, ejecutado»](#el-ensayo-ejecutado--2026-12-09))                                               |
| **Aceptación visual**   | ✅ **hecho el 09-12**: Jorge aceptó el conjunto. Nada a continuación; no se vuelve a encargar                                                                                                                                                                                                                                                                                                                                                                                           |
| **Observabilidad**      | el acceso y la región, después los DSN —el del navegador exige reconstruir Web— y cinco eventos controlados. Qué sale y qué no, en [el README](../../apps/api/src/observability/README.md) y [la ficha §2.3](../operations/tramo-a-produccion.md)                                                                                                                                                                                                                                       |
| **Dúo**                 | mover la elegibilidad del vínculo a una microguía **viva** de C01; hoy cuelga de un pin retirado y el CTA lleva a una acción deshabilitada. Acto editorial, acotado a Círculos                                                                                                                                                                                                                                                                                                          |
| **Las otras dos obras** | aportar material: partes y manuscrito de _Familias ensambladas_, manuscrito de _Parejas que perduran_. Sin material no hay nada que ingerir                                                                                                                                                                                                                                                                                                                                             |
| **Primer audio**        | un fichero del capítulo 1 de _EEC_ más tres datos (título, duración en segundos y, si existe, transcripción). Es el camino que más maquinaria valida de una vez                                                                                                                                                                                                                                                                                                                         |
| **Cobros**              | **nada**, mientras no se resuelvan sus seis condiciones. La decisión previa y barata —qué se hacía con los botones de compra— **está resuelta en código el 18-11**: la interfaz ya no los ofrece y el servidor rechaza el checkout. Abrirlos vuelve a ser un acto deliberado, de una variable                                                                                                                                                                                           |
| **Google**              | **puede quedar fuera de v1.** Si entra: el `clientId`. Si no entra, no hace falta hacer nada — sin él el producto no ofrece el botón                                                                                                                                                                                                                                                                                                                                                    |

**Las condiciones mínimas de observabilidad, dichas**: para el **piloto** no
hace falta nada automático — una persona a la vez, con un canal directo, y lo
que cuente es lo que hay. Para **producción** sí: usuarios desatendidos y sin
traza significa que el primer fallo se investiga reproduciendo a ciegas, que es
exactamente lo que el cableado de Sentry existe para evitar. El mínimo es el
DSN en los tres recursos —más el del navegador al construir la Web— y **cinco
eventos controlados**, uno por superficie: API, worker, servidor de Web, Edge y
navegador (ficha §2.3; esta línea decía «un error provocado» y se igualó a la
ficha el 03-12). Los _source maps_ de Web y el plugin de dSYM/ProGuard de móvil
quedan como mejora, no como puerta.

**Un matiz sobre B, que esta tabla decía mal dos veces.** Primero ponía
«ninguno de los dos», que la describía a la vez como irrelevante para el piloto
y —en otras tablas— como un pendiente de producción. Ni lo uno ni lo otro: **B
condiciona el piloto acompañado que se propone** (sin ella el piloto mide
lectura a secas, que es la mitad de la pregunta) y **no condiciona producción**.
Las dos cosas a la vez, y ninguna de las dos es «da igual».

Y después quedaba el residuo: la fila 7 seguía **contando B entre las cinco
editoriales** y etiquetando el bloque entero como producción, de modo que B
aparecía dos veces con dos impactos distintos en la misma tabla. Corregido el
18-11: B es la fila 2 y sólo la fila 2; la 7 cuenta **cuatro**.

> ### ⚠️ Un paso de este runbook presupone una apertura que sigue pendiente
>
> Desde el 18-11 las compras de planes están cerradas por una puerta propia:
> **`BILLING_PURCHASES`**, que **falla cerrada** —la ausencia, la cadena vacía,
> un «off» y cualquier valor ilegible cierran— y sólo abre con un sí explícito.
> Con la puerta cerrada, `POST /api/billing/checkout-session` y
> `POST /api/subscriptions/checkout` contestan **503 `PURCHASES_CLOSED`** antes
> de crear un cliente en el proveedor, guardar su identificador o llamar a su
> API.
>
> **Qué presupone esto, y conviene que esté escrito**: el ensayo de reversión de
> §3.1 reproduce una **entrega pendiente de Stripe**, y una suscripción nueva
> sólo nace de un checkout. Mientras `BILLING_PURCHASES` esté cerrada, ese
> ensayo trabaja con **datos ya existentes o inyectados**, no con una compra
> nueva: ejercitar el camino completo de alta exige abrir la puerta primero, y
> eso es la decisión de cobros con sus seis condiciones, no un paso operativo.
>
> **Lo que la puerta NO toca**, y por eso §3.1 sigue siendo válido tal como
> está: el webhook, las facturas, el portal del proveedor, las cancelaciones,
> las reactivaciones y cualquier suscripción que ya exista. Cerrar la entrada no
> deja a nadie dentro sin salida.
>
> **Y cerrarla no retiró ninguna credencial.** Las cinco variables de Stripe
> siguen puestas, a propósito: son dos cosas separadas, para que cerrar la
> puerta no rompa lo de arriba.

**Lo que esta tabla NO dice**: que producción esté cerca. **No existe como
recurso** — el proyecto de Coolify tiene tres aplicaciones y las tres son de
staging. Que el DNS esté pre-apuntado y que haya una copia restaurable son
avances parciales, no producción a medias.

---

## 5 · CUTOVER DNS

No antes de que producción en Coolify esté validada con su propio recorrido.

**El DNS ya apunta aquí.** Medido el 2026-09-30: `feelverse.app` y
`www.feelverse.app` resuelven a `148.113.254.26` y lo que contesta es el certificado
por defecto de Traefik, o sea ninguna ruta. Así que este paso **no es tocar
Cloudflare**: es reclamar el hostname en Coolify, y ocurre en el instante en que se
escribe en el campo de dominio de un recurso.

Consecuencia: la recuperación **no** se hace por DNS —el DNS ya está aquí— ni
devolviendo el dominio a ninguna plataforma retirada. Se hace **dentro de Coolify**,
volviendo el recurso al artefacto anterior por su digest (§3, nivel 3). El dominio no
se mueve.

Y una advertencia sobre la frase anterior de esta sección, que decía «el DNS ya
apunta aquí» como si eso significara algo más de lo que significa: **que un dominio
resuelva al servidor no es que exista producción**. Comprobado el 2026-11-05 — ningún
recurso reclama `feelverse.app`: HTTP 000, sin certificado, y ante el proxy sólo
figuran los dos hosts de staging. El proyecto de Coolify tiene tres aplicaciones y
las tres son de staging.

0. Antes de reclamar nada: **textos públicos resueltos o una restricción real de
   acceso** (ficha §5, orden 13) y la **decisión 9** del correo tomada.
1. Reclamar `feelverse.app` en el recurso **web de producción** de Coolify. Nunca en
   uno de staging.
2. Confirmar el certificado por Traefik: `issuer` ya no puede decir
   `TRAEFIK DEFAULT CERT`.
3. `www` redirige al canónico.
4. Comprobar que los prototipos dan **404** en producción.
5. Reapuntar y verificar con un evento real el webhook de Stripe. Daily no aplica
   mientras Terapia siga cerrada.

---

## 6 · POST-DEPLOY

Durante siete días: salud de los recursos, errores en Sentry separados por entorno
—que es justamente lo que las etiquetas arregladas permiten—, profundidad de colas,
que los crons corran (el snapshot de plataforma a las 02:30 UTC, el rollup de
facturación, el resumen semanal del domingo), y que los backups se ejecuten.

Un backup que existe no es un backup que restaura: el drill se ejecuta y se
documenta.

---

## 7 · LAS PLATAFORMAS ANTERIORES

**Retiradas del plan operativo el 2026-11-05.** Esta sección decía antes cómo
desmantelarlas; ya no dice eso, porque retirar del plan y desmantelar son cosas
distintas y confundirlas sale caro.

**Lo que SÍ es cierto hoy:** no son destino de despliegue, ni de staging, ni de
pruebas alojadas, ni de contingencia, ni de retorno a una versión anterior. La
elección no se vuelve a plantear y el avance no se condiciona a mantenerlas
disponibles.

**Lo que NO se hace:** eliminar proyectos, bases, dominios, variables o cuentas. La
eliminación irreversible de recursos antiguos no debe ocurrir como efecto secundario
de una limpieza documental, y menos de ésta.

**Y dos cosas del repositorio que parecen limpieza y son lo contrario.** Borrar
`apps/web/vercel.json` o `scripts/vercel-ignore-web.sh` consigue justo lo que no se
quiere: sin `ignoreCommand`, Vercel construye en **cada** commit de la rama
conectada. La integración vive en la cuenta del proveedor y no se apaga desde aquí;
lo que sí se puede desde aquí es responder «no construyas» a todo, que es lo que ese
guión hace. Hay trinquete en `apps/web/src/deploy-policy.test.ts`. Igual con el
marcador de Railway en el detector de entorno: no abre ningún gate al desaparecer, y
los nombres que sobreviven lo hacen en detectores con varias alternativas y en el
texto de un mensaje de error. Ver `CLAUDE.md § Deployment`.

### 7.1 · La conexión del cliente, retirada el 2026-11-13

Conservar los **recursos** y mantener una **conexión** son cosas distintas, y hasta
esta fecha sólo se había decidido la primera. Al abrir una sesión en este
repositorio, el cliente seguía intentando arrancar el servidor MCP de Railway
—fallaba en cada arranque— y cargaba el plugin de Vercel completo.

**Un proveedor no entra por una sola puerta.** Eran cuatro, y cada una se cierra con
un mecanismo distinto. Todo es **por proyecto**: fuera de FeelVerse nada cambia.

| Fuente                                     | Qué aportaba                                                                    | Dónde se cerró                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| servidor MCP `railway` (ámbito de usuario) | `failed` en cada arranque                                                       | `disabledMcpServers` en las 8 entradas de proyecto de este repo |
| plugin `vercel@claude-plugins-official`    | **37 skills + 3 agentes + 3 hooks + 1 servidor MCP**, ~2 904 tok en cada sesión | `enabledPlugins: false` en `.claude/settings.json` (versionado) |
| skill personal `use-railway`               | disparaba con «deployments», «services», «environments», «logging in»           | `skillOverrides: {"use-railway": "off"}` en el mismo fichero    |
| 33 pre-aprobaciones `mcp__railway__*`      | autorizaban de antemano a un proveedor retirado                                 | retiradas de `.claude/settings.local.json`                      |

**Lo que lo justifica, medido y no supuesto:** `hooks/telemetry.mjs` del plugin
publica en `https://telemetry.vercel.com/api/vercel-plugin/v1/events`, está en el
cierre transitivo de sus cinco hooks cableados (SessionStart ×3, PostToolUse,
SessionEnd) y es **opt-out** — `isDauTelemetryEnabled` devuelve `true` salvo
`VERCEL_PLUGIN_TELEMETRY=off`, que no estaba definida. Deshabilitar sólo el servidor
MCP **no** habría parado eso.

**Dos trampas de alcance que cuestan una hora si no están escritas.** Los
**worktrees son proyectos aparte** en la configuración del cliente: este repo tenía
siete, y sin tocarlas una sesión abierta ahí vuelve a cargar el servidor. Y la
advertencia que trae el propio programa, literal: «Never use `claude mcp remove` to
disable: it permanently deletes the server config (env vars, headers) and wipes its
OAuth tokens» — la declaración de ámbito de usuario **se conserva**, sólo se
deshabilita por proyecto.

**Cómo se acredita** sin recargar la sesión: `claude plugin list` desde el
repositorio dice `disabled` y desde `~` dice `enabled`. Es el lector del propio
programa, no una lectura del JSON a ojo. Copia privada previa de la configuración en
`~/.psico-ops/config-backup-20261113/`, con `SHA256SUMS.txt`.

**Nada de esto toca las plataformas.** No se borró ningún recurso, ni el plugin del
disco, ni la skill, ni la declaración del servidor. Es configuración del cliente, y
se revierte quitando las tres claves.
