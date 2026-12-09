# Ensayo de recuperación de nivel 4 — 2026-12-09

**Resultado: recuperación completa, comprobada y retirada.** Staging se reconstruyó
entero en una instancia nueva de OVH Public Cloud, desde el respaldo de R2, sin
tocar el servidor vivo ni su DNS. La instancia existió de **17:39 a 18:26 UTC**.

Autorización de Jorge Quizamanchuro, 09-12: «Autorizo el ensayo de recuperación de
FeelVerse hasta un máximo total de US$15, impuestos incluidos». Cierra la
**decisión 2** y la **puerta 7** ([ficha §2.2](../operations/tramo-a-produccion.md),
[runbook §3 y §4](../deploy/coolify-runbook.md)).

## 1 · El pedido, antes de contratar

Leído en la cuenta con la sesión de Jorge y registrado en FV-47 §90 **antes** de
crear nada:

| Concepto        | Lo que dijo la cuenta                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Filial, moneda  | WE, dólares; ningún proyecto de Public Cloud previo                                                              |
| Proyecto        | checkout de US$ 0,00, impuesto 0, sin opciones obligatorias                                                      |
| Crédito inicial | no se exigió: la tarjeta registrada es un medio admitido; el mínimo de US$ 30 sólo aplica si se paga con crédito |
| Impuesto de OVH | 0 (catálogo de la filial con `taxRate: 0`; la única factura anterior de la cuenta, también 0)                    |
| Instancia       | `d2-8`, BHS5, por horas, Ubuntu 24.04, sin respaldo automático, volúmenes ni IP flotante                         |
| Tarifas         | US$ 0,0439/h la instancia y US$ 0,00319/h su IPv4                                                                |

Contratos aceptados al crear el proyecto: condiciones generales, condiciones de
Public Cloud y de servicios base, renovación automática (del proyecto, a US$ 0) y
la EULA de Microsoft (sólo para imágenes Windows, que no se usaron).

## 2 · El corte a las 24 horas, sin depender del Mac

La instancia llevó un temporizador propio (`systemd`) que la **borra** —no la
detiene, porque detener no corta la facturación— a las 23 horas de creada. Usa un
usuario de OpenStack del propio proyecto, con rol `compute_operator`. Sus
credenciales viajaron del navegador a OVH y de ahí a la instancia, sin pasar por
el operador. Se comprobó en seco, sin borrar: emite su token y ve la instancia.

## 3 · Qué se reconstruyó

| Pieza            | Cómo                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| Caja             | sólo SSH hacia dentro: `ufw` para el anfitrión y una regla `DOCKER-USER` para los contenedores               |
| Coolify          | 4.7.10, la versión del servidor vivo, con un token acuñado desde la propia aplicación                        |
| PostgreSQL       | `pgvector/pgvector:pg18` por el digest de staging, sin puerto público                                        |
| Redis            | 7, sin puerto público                                                                                        |
| API, Web, worker | construidos desde Git con railpack y los mismos comandos que staging, en `aa0d8d2b`, `d93e4a5f` y `31c843f4` |
| Datos            | el volcado del 09-12 a las 05:00 UTC (1.343.580 bytes), bajado entero **en la caja nueva**                   |
| Sustituto local  | un proceso que recibe lo que iría a R2, al modelo, a los embeddings y a la transcripción                     |

La caja nunca tuvo las credenciales del respaldo: recibió una **URL firmada de un
solo objeto** que caducaba a los 15 minutos. Su SHA-256 coincidió con el del mismo
objeto bajado antes desde el Mac. Las claves que una caja nueva no hereda (la de
Círculos y el par VAPID) estaban fuera del servidor y coincidían por hash con las
vivas.

## 4 · Los seis resultados

|       | Resultado                                            | Evidencia                                                                                                                                                                                                                                                               |
| ----- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A** | La base se restaura completa                         | `pg_restore --exit-on-error` con `rc=0`. 101 tablas; huellas de esquema y de las 71 migraciones, recuentos (26 personas, 2 libros, 3.403 bloques, 1 entrada de Diario) y el cifrado de esa entrada **idénticos** a staging                                              |
| **B** | La API arranca con las migraciones esperadas         | `BUILD_SHA=aa0d8d2b`, `ready=true`, 71 de 71, `pending` y `failed` vacíos. `migrate deploy` no aplicó nada: la última migración de la copia es del 24-10                                                                                                                |
| **C** | Se entra y se abre un capítulo                       | navegador limpio, sin cookies ni almacenamiento: la cuenta sintética entra y abre el capítulo 1 de _Emociones en Construcción_, 187 bloques                                                                                                                             |
| **D** | Se lee una entrada que **ya existía** en el respaldo | la entrada del 24-10 de esa cuenta, desde el mismo navegador limpio. Antes de desbloquear, el texto no está en la página; después se ve, y su SHA-256 coincide con el calculado en local **antes** de contratar. El texto no se mostró ni se guardó: la captura lo tapa |
| **E** | El worker procesa un trabajo sintético               | `BUILD_SHA=31c843f4`, 12 colas en el Redis del ensayo. La exportación pedida desde la pantalla se construyó; su subida (`PUT` de 2.854 bytes) llegó al sustituto local y la fila quedó `READY`. El correo, sin clave de Resend, se quedó en la consola                  |
| **F** | Nada actuó sobre proveedores ni recursos vivos       | ver §5                                                                                                                                                                                                                                                                  |

**La cuenta de D.** Es la única con una entrada de Diario en todo staging. Su
contraseña de acceso se cambió el mismo 24-10 con un restablecimiento, **después**
de escribir la entrada, y por diseño (ADR 0007) la entrada sigue atada a la
contraseña con la que se escribió. Así que para entrar se usó la actual y para
abrir el Diario, la original. Las dos estaban en el almacén de ops desde octubre.

## 5 · Aislamiento

| Comprobación                                              | Resultado                                                                                                     |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Puerta, sobre el fichero de entorno, antes de arrancar    | ✔ 19 de 19                                                                                                    |
| Puerta, sobre el entorno **real** de la API ya en marcha  | ✔ 19 de 19                                                                                                    |
| Puerta, sobre el entorno **real** del worker ya en marcha | ✔ 19 de 19                                                                                                    |
| Sustituto local                                           | una sola petición, el `PUT` de la exportación hacia R2; **cero** al modelo, los embeddings y la transcripción |
| Conexiones salientes de la Web, desde que arrancó         | **0**                                                                                                         |
| Del worker, desde que arrancó                             | **0**                                                                                                         |
| De la API, desde que arrancó                              | **1**: `checkpoint.prisma.io`, el chequeo de versión de `prisma migrate deploy` (ver §7)                      |
| El navegador del recorrido                                | sólo habló con la copia (`localhost:3000` y la API del ensayo)                                                |
| Desde fuera de la caja                                    | sólo el 22 abierto; 80, 443, 8000, 6001 y 8080, cerrados                                                      |
| Staging al terminar                                       | las mismas tres imágenes y el mismo tiempo encendidas; `ready=true`                                           |
| Bucket del respaldo                                       | sus 14 objetos, sin cambios                                                                                   |

Las conexiones se grabaron en la caja desde antes de la primera construcción y se
atribuyeron por la IP de cada contenedor. Las de las construcciones (GitHub,
registros de paquetes, las fuentes de Google que `next/font` baja al compilar) no
cuentan: son de los contenedores de construcción, no de los servicios.

## 6 · Coste y retirada

OVH factura por minuto. El consumo visible al cerrar fue de **US$ 0,0365**
(detalle en §9): la instancia y su IPv4, nada más. El proyecto costó US$ 0. No se
compró crédito, y OVH aplica impuesto 0. Es el **0,24 %** de lo autorizado.

Retirado y comprobado, en este orden:

1. La evidencia, sacada al Mac antes de borrar nada.
2. La instancia, **borrada**; su IPv4 se fue con ella.
3. Sin volúmenes, instantáneas, IPs flotantes ni failover, imágenes privadas,
   respaldos programados, almacenamiento de objetos ni claves SSH en el proyecto.
4. El usuario de OpenStack del autoborrado.
5. La clave SSH temporal, y la copia local del volcado.
6. El proyecto de Public Cloud, creado sólo para esto: **baja solicitada**, vacío
   y a US$ 0. OVH la confirma con un enlace que envía al correo de la cuenta, así
   que el último clic es del titular. Hasta entonces el proyecto existe, sin
   recursos ni coste.

**Pendiente:** la factura de diciembre, que llega a principios de enero. Se mira en
_Facturación_ de la cuenta de OVH, y es lo que cierra el gasto. Borrar los recursos
no equivale a haberla comprobado.

## 7 · Hallazgos

1. **La puerta de aislamiento no cubre el push de móvil.** Expo no necesita
   ninguna clave, así que vaciar VAPID no lo apaga: el procesador de avisos por
   inactividad empujaría a las fichas restauradas. Aquí no importó, porque el
   respaldo tiene **cero** fichas de dispositivo y nadie con recordatorios
   activos. Se cierra exigiéndolo en la puerta (o con una costura de destino para
   Expo, como las de R2 y el modelo).

   ✅ **Cerrado el mismo día en
   [#919](https://github.com/georgenton/psico-platform/pull/919)**, con la costura:
   `EXPO_BASE_URL`, que la puerta exige apuntando a un sustituto autorizado.
   Ausente es el destino de siempre, así que ninguna caja desplegada cambia.

2. **`prisma migrate deploy` llama a casa.** Es el chequeo de versión de Prisma:
   no lleva datos de FeelVerse, pero sale. Se evita con `CHECKPOINT_DISABLE=1` en
   la API, aquí y en staging.

   ✅ **Cerrado en #919.** El script `migrate:deploy` —el que ejecuta el
   `post_deployment_command`— lleva `CHECKPOINT_DISABLE=1`, y la puerta lo exige
   además en el entorno. Con la forma exacta del entorno de aquel día, la puerta
   nueva dice «NO aislado — 2 de 21», y las dos son estos hallazgos; la anterior
   decía «aislado — 19». El próximo ensayo necesita imágenes de API **y worker**
   que contengan #919: una anterior ignora `EXPO_BASE_URL` en silencio, y el push
   lo manda el worker.

3. **El copy de la reja del Diario no es cierto tras un restablecimiento.** Dice
   «escribe la misma contraseña con la que iniciaste sesión», y para las entradas
   anteriores a un restablecimiento hace falta la contraseña de entonces. Es la
   consecuencia esperada del ADR 0007; lo que falla es la frase.
4. **El instalador de Coolify 4.7.10 no creó su administrador** con
   `ROOT_USER_*` y no dijo por qué. Se creó desde la propia aplicación, con una
   contraseña aleatoria que no salió de la caja. Para el día malo conviene saberlo.

## 8 · Para repetirlo

Los guiones viven fuera del repositorio, en el almacén de ops
(`nivel4-20261209/`). Lo que no es obvio:

- La URL firmada del volcado se genera en el Mac justo antes de usarla.
- La Web lleva compilada la URL de la API. En el ensayo se le dio el alias
  `ensayo-api` en la red de Coolify, y el navegador del recorrido lo resuelve por
  regla de anfitrión hacia un túnel SSH.
- Si el 3000 del Mac está ocupado, el túnel puede ir por `[::1]` sin cambiar el
  origen `http://localhost:3000` que la copia espera.
- La reja del Diario no acepta la contraseña hasta que el servidor confirma la
  cuenta (#899): se espera esa confirmación antes de escribir. Derivar la clave
  tarda en un navegador sin interfaz.
- El límite de 5 accesos cada 15 minutos también vale en la copia. Se respetó.
- **Desde #919**, el entorno lleva además `EXPO_BASE_URL` hacia el sustituto
  local (puerto 4558, que contesta `{"data":[]}` para no podar ninguna ficha de la
  copia) y `CHECKPOINT_DISABLE=1`. Los guiones del almacén ya los incluyen. Y las
  imágenes de API y worker tienen que contener #919: una anterior ignora la
  costura en silencio.

## 9 · Lectura final del consumo

Leída en la cuenta a las 19:09 UTC, con la actualización de las 19:00, ya
posterior al borrado:

| Concepto                                         | Cantidad         | Importe          |
| ------------------------------------------------ | ---------------- | ---------------- |
| Instancia `d2-8`                                 | 0,774 h (46 min) | US$ 0,033998     |
| Disco local de 50 GB                             | incluido         | US$ 0            |
| IPv4 pública                                     | 0,783 h (47 min) | US$ 0,002499     |
| Volúmenes, instantáneas, almacenamiento, tráfico | —                | US$ 0            |
| **Total del periodo**                            |                  | **US$ 0,036497** |

Antes del borrado del proyecto se comprobó que estaba vacío: cero instancias,
volúmenes, instantáneas, IPs (públicas y failover), claves SSH, usuarios,
contenedores de almacenamiento, redes privadas, clústeres y bases. La cuenta no
tiene ningún otro proyecto de Public Cloud.

Lo que puede añadir el emisor de la tarjeta (IVA ecuatoriano sobre servicios
digitales, si aplica) no está verificado; sobre US$ 0,04 son menos de US$ 0,01.
