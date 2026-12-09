# Ficha de decisiones de lanzamiento

> **Corte del 2026-11-25, conciliado el 2026-12-03.** Es la **única** lista
> vigente de lo que espera una decisión tuya. Las puertas completas viven en
> [runbook §4](../deploy/coolify-runbook.md), y qué cambia respecto a la lista
> anterior está en §8.
>
> **Decisión del 2026-12-09: la aceptación visual está CERRADA.** Jorge
> Quizamanchuro, el 9 de diciembre de 2026 (America/Guayaquil): «Aceptación
> visual de FeelVerse (46878ca5, 24 nov 2026): Acepto el conjunto.» `46878ca5` y
> el 24-11 identifican el **material** aceptado; el 09-12 es la fecha **de la
> decisión**. Con ella se cierran la **decisión 1** y la **puerta 1**. Quedan
> ocho decisiones abiertas, con su mismo número (§1). Lo que las líneas de abajo
> dicen sobre la aceptación, «en curso» o «sigue pendiente», es lo que valía en
> su fecha. Qué cambió con ella, en §9.
>
> **Ensayo de recuperación del 2026-12-09: HECHO.** Con la
> autorización de Jorge («hasta US$ 15 en total, impuestos incluidos») se
> reconstruyó staging entero en una instancia nueva de OVH, desde el respaldo de
> R2 y sin tocar el servidor vivo. Se comprobaron los seis resultados pedidos
> (§2.2). Se cierran la **decisión 2** y la **puerta 7**. Quedan **siete**
> decisiones abiertas, con su número. La instancia vivió 47 minutos y ya no
> existe; el consumo visible al cerrar fue de **US$ 0,036** (§2.2). Queda tu
> clic en el correo de OVH que confirma la baja del proyecto, ya vacío. Qué
> cambia, en §8.
>
> **Actualizado el 2026-11-30.** La revisión estética está **en curso**. Jorge
> pidió y autorizó dos ajustes de texto en «Privacidad del Diario y de Eco», y
> están servidos en Web `5bd79785` (#902). La aceptación del conjunto sigue
> pendiente (§2.1). Las siete decisiones no cambian.
>
> **Actualizado el 2026-12-02.** El chat web de Eco renueva su acceso y no da por
> enviado lo que no salió (#905, Web `6d4b3387`, §2.10); el inventario de
> producción está escrito sin crear nada (§5, orden 10). La aceptación del
> conjunto **sigue pendiente**, y las siete decisiones no cambian.
>
> **Conciliado el 2026-12-03.** Esta ficha, el
> [inventario](inventario-produccion.md) y el [runbook](../deploy/coolify-runbook.md)
> describen **un solo procedimiento**: el orden es §5, las decisiones son §1 y el
> inventario dice qué hace falta en cada paso. Las decisiones pasan de **siete a
> nueve** —capacidad (8) y correo de producción (9)— y ninguna se repite; lo que
> cambió entonces está en §10.
>
> **Y en la web, el 03-12:** un envío a Eco que se corta después de guardarse ya
> no se da por no enviado (#908, Web `8f4470e0`, §2.10).
>
> **Y el 04-12:** un hilo de Eco se abre por lo último, y lo que termina tarde en
> un hilo ya no se pinta en otro (#911, Web y API `aa0d8d2b`, §2.10). Las nueve
> decisiones no cambian.
>
> **Y el 08-12:** al abrir un hilo largo de Eco, el último mensaje se ve entero
> aunque «Para empezar» encoja la caja después (#914), y volver a una
> conversación mientras se revisa su envío ya no deja reenviarlo (#915). Servido
> sólo en Web `d93e4a5f` (§2.10). Las nueve decisiones no cambian.

## 0 · Los cinco cajones

Nada está en dos a la vez.

| Cajón                                       | Qué hay dentro                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 · Corregido y servido en staging**      | los catorce ajustes y la ayuda pública (24-11) · la llave del Diario cuando cambia la cuenta, Terapia sin oferta de demostración, la baja con fecha y cancelación, el cambio de correo retirado, los interruptores sin efecto retirados, la exportación dicha como es, los recursos de ayuda con su fuente, el aviso de crisis que sale primero, la entrada al historial de terapia y la identidad de la pestaña pendiente hasta confirmarse (25-11, §2.9) · el chat web de Eco renueva su acceso (02-12), distingue un rechazo de un resultado desconocido (03-12), abre el hilo por lo último y deja cada hilo con lo suyo (04-12), y sigue al final con la revisión en su conversación (08-12, §2.10) |
| **2 · Verificaciones pendientes**           | reversión a una imagen anterior (§3) · un evento real en Sentry (§2.3) · el **transporte de Eco en el móvil**, antes de distribuir la app (§2.10)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **3 · Decisiones tuyas**                    | las de §1: la 1 y la 2, cerradas el 09-12; quedan **siete**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **4 · Contenido o documentación que falta** | los datos para los textos públicos (§2.7) · quién responde por las líneas de ayuda (§2.8) · las otras dos obras y el primer audio                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **5 · Ejecución operativa para producción** | §5. Producción no existe como recurso                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

**Sentry sigue sin activar** —y es condición de producción— y **las compras siguen
cerradas**.

## 1 · Las decisiones

**Son nueve, y es la única lista.** La **1 y la 2 están cerradas desde el
2026-12-09**; las otras **siete** necesitan tu intervención. Ninguna se renumera: las siete de
antes conservan su número, y la 8 y la 9 salieron al conciliar el inventario de
producción (2026-12-03). Ninguna está autorizada por estar escrita aquí: una
recomendación es una propuesta. Cerrar la 1 no autoriza ninguna de las demás.

| #   | Qué hay que decidir                                                 | Lo que ya existe                                                                                                                          | Recomendación                                                                                                                                                                      | Qué permite hacer                                                             | Afecta                                   |
| --- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | ~~**Aceptación estética** del resultado~~ — ✅ **CERRADA el 09-12** | **aceptada**: «Aceptación visual de FeelVerse (46878ca5, 24 nov 2026): Acepto el conjunto.» Material del 24-11, decisión del 09-12 (§2.1) | —                                                                                                                                                                                  | ✅ puerta 1 cerrada                                                           | producción                               |
| 2   | ~~**Ensayo de recuperación (nivel 4)**~~ — ✅ **HECHO el 09-12**    | **autorizado** hasta US$ 15 en total; **ejecutado y comprobado** el mismo día, con la instancia borrada (§2.2)                            | —                                                                                                                                                                                  | ✅ puerta 7 cerrada                                                           | producción                               |
| 3   | **Sentry**: la región                                               | preparado y servido sin DSN (#881, #890). **Es condición de producción**: no consta ninguna decisión que lo vuelva opcional               | organización de Syntavera, región **Unión Europea**: el evento ya sale sin datos personales y así queda bajo el régimen más estricto. No se cambia después                         | dos proyectos, los DSN y cinco eventos controlados (§5, orden 4)              | producción                               |
| 4   | **Aviso de respaldo**: destino y alcance                            | ninguna autorización; propuesta en §2.4                                                                                                   | `soporte@syntavera.dev`, seis avisos, sabiendo que es de todo el servidor                                                                                                          | canal en Coolify y prueba de recepción                                        | producción, y staging con él             |
| 5   | **Quién responde** por los textos públicos y por la ayuda           | borradores de privacidad, términos y contacto en Notion, **sin publicar**; recursos de ayuda con su fuente (§2.7, §2.8)                   | los datos de §2.7 y una persona que valide los recursos de §2.8                                                                                                                    | revisión profesional y páginas públicas; sin esto **no hay corte** (§5, 13)   | el **corte de producción** y la apertura |
| 6   | **Piloto B**                                                        | propuesta completa en [piloto §8](../product/piloto-minimo.md)                                                                            | sí: tres personas, de una en una, dos semanas cada una                                                                                                                             | nada hasta la 7                                                               | piloto                                   |
| 7   | **Primera persona** y el envío a su dirección                       | ninguna; no se deduce de la 6                                                                                                             | después de la 6                                                                                                                                                                    | los siete pasos de [la incorporación](piloto-b-primera-incorporacion.md)      | piloto                                   |
| 8   | **Capacidad para producción** — gasto **recurrente**                | §4 la pedía «antes de los recursos» sin cifra ni propuesta; ninguna autorización                                                          | **un servidor aparte para producción**, del tamaño del actual (VPS-3: 6 vCore, 12 GB, 100 GB), «desde US$ 12,32/mes» en la lista de OVH; el precio final lo dice el pedido (§2.11) | crear los cinco recursos de producción (§5, orden 9)                          | producción                               |
| 9   | **Correo de producción**: a quién se escribe desde el corte         | **ninguna decisión tuya.** La regla del código (#862) y una frase de esta ficha (#876) lo daban por elegido; lo corrige §2.12             | canario con la bandeja de QA hasta validar; **en el corte**, escribir a cada cuenta (`EMAIL_ALLOWLIST` ausente) para que verificar y recuperar la contraseña funcionen             | arrancar el worker con correo y, en el corte, que el correo llegue a la gente | el **corte de producción**               |

**No son decisiones, y son trabajo mío** —con el insumo que se dice, cuando toque—:
Stripe en **modo prueba** mientras las compras estén cerradas (tu sesión de Stripe para
la clave restringida); el modo guiado, Círculos, el narrador y las resonancias **como
hoy los ve quien no está en el padrón**, es decir cerrados; sembrar el catálogo y los
capítulos sin las cuentas de staging; las claves de producción del modelo, los
embeddings, la transcripción y Resend (tu sesión en cada proveedor); y el registro de
`api.feelverse.app` en el corte (tu sesión de Cloudflare). Abrir cualquiera de esas
funciones, o publicar en producción las microguías, conserva su propia decisión.

**No esperan por ti para avanzar**, y por eso no se numeran: el alcance de salida
(las **tres obras** siguen siendo el vigente; salir por etapas es una propuesta,
§2.6), el vínculo del Dúo, los precios y el material de las otras dos obras y del
audio. Se deciden cuando quieras moverlos. **El transporte de Eco en el móvil** se
queda en su frente, antes de distribuir la app (§2.10).

Las autorías, la sinopsis de _EEC_, la nota de C01, la publicación de las cinco
microguías, las diez decisiones visuales, **la retirada de Terapia** y, desde el
09-12, **la aceptación visual del conjunto** y **el ensayo de recuperación** están
decididas y no se preguntan otra vez. **B cuenta una sola vez**, en las filas 6 y 7.
El acceso con Google queda fuera de la primera versión sin que haya que decidir
nada.

## 2 · Cada una, con lo que hace falta para decidir

### 2.1 · Aceptación estética — ✅ CERRADA el 2026-12-09

**La decisión, como Jorge la dio:**

> «Aceptación visual de FeelVerse (46878ca5, 24 nov 2026): Acepto el conjunto.»
> — Jorge Quizamanchuro, 9 de diciembre de 2026, America/Guayaquil.

| Qué                  | Valor                                                                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Material aceptado    | el conjunto capturado el **24-11-2026** sobre Web **`46878ca5`**, en [la página de aceptación](https://claude.ai/artifact/56P67k18svei385pZ2Whn3)                                                                        |
| Fecha de la decisión | **09-12-2026**. No es la fecha del material                                                                                                                                                                              |
| Qué cierra           | la **decisión 1** y la **puerta 1** del runbook, cuya parte visual era lo único pendiente. Los recorridos funcionales ya estaban comprobados, y la recuperación de cuenta por correo, aceptada el 19-11 (runbook §2.5.1) |
| Qué incluye          | los dos ajustes de texto que pidió el 30-11 en «Privacidad del Diario y de Eco» (#902). Ya estaban implementados y aceptados técnicamente; no hay que aprobarlos uno por uno                                             |
| Qué no es            | no es una prueba nueva. Los arreglos posteriores del chat (#905, #908, #911, #914, #915) conservan su propia evidencia (§2.10), y esta decisión no repite ni amplía ninguna                                              |
| Qué no autoriza      | contratar, abrir producción, ampliar el piloto, invitar, enviar correo a nadie más, publicar contenido editorial ni abrir cobros. Cada una conserva su decisión                                                          |

No se vuelve a encargar: la aceptación estética deja de ser un bloqueo. Lo que
sigue de esta sección es el antecedente de cómo se llegó a ella.

**→ [Las pantallas](https://claude.ai/artifact/56P67k18svei385pZ2Whn3)** —
página privada. Conserva el conjunto del 24-11, capturado sobre Web `46878ca5`, y
enseña **aparte** lo que cambió después, capturado el 25-11 sobre Web y API
`eabe123a`, worker `31c843f4`.

**Revisión en curso — 30-11** _(antecedente)_. Jorge revisó el asunto 1, «Privacidad del Diario
y de Eco», y pidió dos ajustes de texto. Es una respuesta válida aunque no la dejó
como comentario en la página. **No es la aceptación del conjunto.**

| Ajuste                                                                                                        | Solicitado | Implementado     | Servido y comprobado                 |
| ------------------------------------------------------------------------------------------------------------- | ---------- | ---------------- | ------------------------------------ |
| Acceso y registro sin «Eco funciona con inteligencia artificial y se protege de otra forma»; Eco, en el modal | 30-11      | #902, `5bd79785` | Web `5bd79785`, 75 de 75 en pantalla |
| El modal sin «Si aparece un mensaje de ayuda en crisis…», en sus tres variantes                               | 30-11      | #902, `5bd79785` | Web `5bd79785`, 75 de 75 en pantalla |

La constante de esa nota sigue en `@psico/types` porque el móvil (`DiarySecurityInfo`)
la muestra todavía; cambiar el móvil sería otro ajuste. La página enseña el antes
y el ahora de las dos pantallas y de las tres variantes del modal en ese mismo
asunto.

Los trece ajustes recomendados y la revisión de Mi plan, uno por uno:

| #   | Asunto                      | Resultado                                                                                                                   |
| --- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 1   | Privacidad del Diario y Eco | corregido en registro, acceso, Seguridad, las rejas y el componente común; la frase de Eco es la del tour, compartida       |
| 2   | Mapa y Evolución            | corregido; «Esto alimenta tu Mapa» tras el check-in se acreditó y se queda                                                  |
| 3   | Sugerencias de Inicio       | corregido en los dos estados: son reglas, y ahora lo dicen                                                                  |
| 4   | Primer libro                | corregido contra los diez capítulos canónicos; explorar se acreditó                                                         |
| 5   | Mi plan                     | corregido: cada línea tiene una regla del servidor detrás; lo demás, retirado                                               |
| 6   | Cabecera de la portada      | corregido: una línea de 320 a 1920 px                                                                                       |
| 7   | Título de Patrones          | corregido: de 1,05–3,02 a 7,03–7,10 de contraste                                                                            |
| 8   | Caja de Eco                 | corregido: siempre dentro de la pantalla                                                                                    |
| 9   | Nombre e iniciales          | corregido; el correo ya no aparece en el armazón                                                                            |
| 10  | Separador «o»               | corregido: sólo si hay otra forma de entrar                                                                                 |
| 11  | Portada del mismo libro     | corregido: una sola fuente                                                                                                  |
| 12  | Hitos pendientes            | corregido. **Pendiente y dicho en pantalla:** los tres de días seguidos no se pueden conseguir porque nadie cuenta la racha |
| 13  | Lenguaje de la ayuda        | corregido                                                                                                                   |
| 14  | Ayuda sin cuenta            | corregido: pública, enlazada desde portada, acceso, bienvenida, panel y el aviso de crisis de Eco                           |

Se conservan las dos preferencias opcionales —el hueco de Inicio y los botones
verdes y morados— y las diez decisiones cerradas.

**Además, un defecto encontrado al redactar la privacidad y corregido (#878):**
cerrar sesión desde Perfil dejaba en el navegador la llave del diario y la
sesión viva en el servidor; y la llave guardada no decía de qué cuenta era.

**Y tres remates que salieron al recapturar (#884):** en el teléfono, los títulos de
once pantallas iban pegados a la derecha; el aviso de la caja de Eco se cortaba; y
«Es lo último que leíste» aparecía bajo el capítulo que aún no se ha leído.

### 2.2 · Ensayo completo de recuperación — nivel 4 — ✅ HECHO el 2026-12-09

**Autorizado y ejecutado el 09-12.** Jorge: «Autorizo el ensayo de recuperación
de FeelVerse hasta un máximo total de US$15, impuestos incluidos». La instancia
existió de **17:39 a 18:26 UTC** y ya no existe. Bitácora completa:
[docs/informes/ensayo-nivel4-2026-12-09.md](../informes/ensayo-nivel4-2026-12-09.md).

**El pedido, leído en tu cuenta antes de contratar** (registrado en FV-47 §90):

| Concepto        | Lo que dijo la cuenta                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Filial y moneda | WE, dólares. Ningún proyecto de Public Cloud previo: el que se creó fue sólo para esto                                                    |
| Proyecto        | pedido de **US$ 0,00**, impuesto 0, sin opciones obligatorias                                                                             |
| Crédito inicial | **no se exigió.** La tarjeta registrada es un medio admitido; los US$ 30 de mínimo sólo aplican si se paga con crédito. No se compró nada |
| Impuesto de OVH | **0**: el catálogo de la filial lleva `taxRate: 0`, y la única factura anterior de la cuenta también                                      |
| Instancia       | `d2-8` en BHS5, por horas, sin respaldo automático, volúmenes ni IP flotante: US$ 0,0439/h + IPv4 US$ 0,00319/h                           |

Los US$ 12 de «peor caso» y el 20 % de impuesto que figuraban abajo **eran
supuestos**, y no se usaron: el pedido real no pedía crédito y lleva impuesto 0.
Fuera de OVH, el emisor de la tarjeta **puede** percibir IVA ecuatoriano sobre
servicios digitales; no está verificado y, sobre centavos, es despreciable.

**Lo que se recuperó.** Staging entero en una caja independiente: Coolify 4.7.10
(la misma versión del servidor vivo), PostgreSQL `pgvector/pgvector:pg18` por el
digest de staging, Redis 7, y la API, la Web y el worker construidos desde Git en
los commits servidos (`aa0d8d2b`, `d93e4a5f`, `31c843f4`). Los datos vienen del
volcado del **09-12 a las 05:00 UTC**, bajado entero en la caja nueva. Para eso la
caja recibió una URL firmada de un solo objeto que caducaba a los 15 minutos, así
que nunca tuvo las credenciales del respaldo.

|       | Resultado                                           | Cómo se comprobó                                                                                                                                                                           |
| ----- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A** | la base se restaura completa                        | `pg_restore` con `rc=0`; esquema, migraciones (71), recuentos y el cifrado de la entrada del Diario **idénticos** a staging, comparados por huella                                         |
| **B** | la API arranca con sus migraciones                  | `ready=true`, 71 de 71, `pending` y `failed` vacíos; `migrate deploy` no aplicó nada                                                                                                       |
| **C** | se entra y se abre un capítulo                      | navegador limpio: la cuenta sintética entra y abre el capítulo 1 de _EEC_ (187 bloques)                                                                                                    |
| **D** | se lee una entrada que **ya estaba** en el respaldo | la del 24-10 se ve descifrada en pantalla; antes de desbloquear no está en la página; su SHA-256 es el calculado antes de contratar. El texto no se mostró                                 |
| **E** | el worker procesa un trabajo                        | 12 colas en el Redis del ensayo; la exportación pedida desde la pantalla se construyó y su subida (2.854 bytes) llegó al **sustituto local**; el correo se quedó en la consola             |
| **F** | nada salió hacia proveedores ni recursos vivos      | puerta 19 de 19 sobre el fichero **y** sobre el entorno real de API y worker; Web y worker, **0** conexiones salientes; la API, **una**: el chequeo de versión de Prisma; staging, intacto |

**Lo que costó.** OVH factura por minuto: **US$ 0,036** en total —la instancia
US$ 0,034 por 46 minutos y su IPv4 US$ 0,0025—, leído en la cuenta tras el
borrado. El proyecto, US$ 0. Borrados y comprobados: la instancia con su IPv4, el
usuario de OpenStack del autoborrado y la clave SSH temporal. No quedó ningún
volumen, instantánea, IP flotante, imagen privada, respaldo ni almacenamiento.
**El proyecto**, vacío y creado sólo para esto, tiene la **baja solicitada**: OVH
la confirma con un enlace que manda al correo de la cuenta, y ese clic es tuyo.
Mientras, no cuesta nada. **La
factura de diciembre**, que llega a principios de enero, es la comprobación que
cierra el gasto: queda pendiente de leer en _Facturación_ de la cuenta.

**Tres hallazgos, ninguno bloqueante:**

1. ✅ **La puerta de aislamiento no cubría el push de móvil — cerrado en
   [#919](https://github.com/georgenton/psico-platform/pull/919).** Expo no
   necesita clave, así que vaciar VAPID no lo apagaba. No afectó al ensayo: el
   respaldo tiene cero fichas de dispositivo. Ahora su destino es una costura
   (`EXPO_BASE_URL`) que la puerta exige redirigida.
2. ✅ **`prisma migrate deploy` llamaba a casa — cerrado en #919.** El script
   `migrate:deploy` lleva `CHECKPOINT_DISABLE=1`, así que llega a cualquier caja,
   staging incluido, en su próximo despliegue de la API; la puerta lo exige
   además en el entorno.
3. **Tras restablecer la contraseña, el Diario anterior sigue atado a la
   contraseña con la que se escribió** (ADR 0007, por diseño). La reja dice
   «escribe la misma contraseña con la que iniciaste sesión», y eso deja de ser
   cierto para esas entradas. Es copy y producto, no del ensayo: queda en §2.10.

> **Antecedente: así estaba antes de autorizarlo.** Lo que sigue es la
> preparación del 09-12 por la mañana, válida en su fecha.

**Estado al 2026-12-09: listo para ejecutarse.** Falta tu autorización de gasto y
tu sesión de OVH. Es el siguiente paso recomendado. Comprobado hoy, sólo leyendo:

| Comprobación                                                    | Resultado                                                                                                                                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Precio en la lista mundial de OVH (US$, sin impuestos), releído | `d2-8` a **US$ 0,0439/h** (US$ 24,31/mes) e IPv4 `/32` a **US$ 0,00319/h** (~US$ 2,33/mes). Igual que el 23-11. La página sigue anunciando US$ 200 de crédito de prueba         |
| El respaldo que se restauraría                                  | 14 volcados diarios en R2, del 26-11 al 09-12, todos `success` en Coolify. El último es del 09-12 a las 05:00 UTC, 1,34 MB                                                      |
| Que se llegue a él **sin el servidor**                          | desde el Mac, con las credenciales del almacén de ops: los 14 listados y la cabecera de cada uno leída, con su fecha de creación correcta. No se descargó ningún volcado entero |
| Las claves que una caja nueva no hereda                         | las tres destructivas, fuera de la caja; verificadas por hash el 06-11 y no vueltas a comprobar hoy                                                                             |
| La puerta de aislamiento                                        | `scripts/rehearsal-isolation-check.mjs`, 19 condiciones; ejecutable desde el 09-11 (runbook §3)                                                                                 |

> Una primera lectura mía dio 7 volcados en días alternos. El error estaba en
> cómo yo analizaba la respuesta de R2, no en el respaldo. Corregido el
> analizador, salen 14 de 14, y cada cabecera dice su día.

**Lo que se recupera y cómo se comprueba.** Lo que se reconstruye es staging entero
en una caja nueva, con los tres servicios en los commits servidos hoy: API
`aa0d8d2b`, Web `d93e4a5f` y worker `31c843f4`. Se parte del último volcado de R2
y del entorno aislado de la puerta. Se da por recuperado sólo con cinco hechos:

1. La puerta de aislamiento, 19 de 19, antes de arrancar nada.
2. `pg_restore` termina con `rc=0`.
3. `ready=true`, 71 de 71 migraciones y `pending` y `failed` vacíos.
4. Una cuenta sintética entra y abre un capítulo.
5. Esa cuenta lee el Diario cifrado.

**Lo que falta, y nada más:**

1. **Tu autorización**, con el importe: «autorizo el ensayo de nivel 4 hasta
   US$ 15 en total». Este máximo es una propuesta: la aceptación visual no lo
   autoriza.
2. **Tu sesión de OVH**, para activar el proyecto de Public Cloud con **tu**
   método de pago y, si aplica, el crédito de prueba. Yo no introduzco datos de
   pago.
3. **El acceso a la caja.** Hay dos maneras, y eliges una:
   - creas tú la instancia `d2-8` en BHS5 con la parte pública de una clave SSH
     temporal que genero para el ensayo;
   - me autorizas a crearla desde tu sesión, después de ver el pedido con su
     total.

   Lo demás es ejecución mía, con su evidencia y su cierre.

**Qué se contrataría**

| Componente                  | Elección                                                                                        | Precio sin impuestos                                                                           |
| --------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Proveedor                   | OVHcloud Public Cloud. **La filial y sus condiciones se confirman en la cuenta o en el pedido** | —                                                                                              |
| Región                      | BHS5 (Beauharnois)                                                                              | —                                                                                              |
| Instancia                   | `d2-8`, 4 vCore y 8 GB, por horas, con 50 GB locales incluidos                                  | US$ 0,0439/h en la lista mundial ([precios](https://www.ovhcloud.com/es/public-cloud/prices/)) |
| IPv4                        | _Basic Public IP_, ligada a la instancia                                                        | US$ 0,00319/h                                                                                  |
| Tráfico                     | entrante y saliente                                                                             | incluido                                                                                       |
| Volúmenes, copias, IP extra | ninguno; las instantáneas automáticas vienen activadas y se desactivan                          | 0                                                                                              |

**Un único máximo: US$ 15 en total, todo incluido.** Es una **propuesta**, no una
autorización recibida.

| Qué cuenta dentro del máximo | Cuánto                                                                                                                                                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Consumo**                  | US$ 1,13 por 24 h, que es lo previsto; US$ 2,26 si hay que repetirlo; US$ 7,91 si quedara una semana encendida por error                                                                                                                                                              |
| **Crédito comprado**         | si el alta exigiera US$ 10 por adelantado, cuentan **enteros**: OVH no los reembolsa y caducan a los 13 meses ([guía](https://docs.ovhcloud.com/en/guides/account-and-service-management/managing-billing-payments-and-services/add-cloud-credit-to-project)). El consumo sale de ahí |
| **Impuestos**                | el que muestre el pedido. Se reserva un 20 % porque el tipo para Ecuador no está acreditado                                                                                                                                                                                           |
| **Peor caso previsto**       | US$ 10 de crédito + 20 % = **US$ 12**; el resto es margen                                                                                                                                                                                                                             |
| **Retenciones**              | **no son gasto**: un cargo de comprobación de la tarjeta que se devuelve o se abona. Su cuantía no está acreditada; si no vuelve, cuenta dentro del máximo                                                                                                                            |

**A favor, por confirmar en la cuenta:** la primera vez que se activa un proyecto
de Public Cloud, OVH ofrece en su lista mundial
[US$ 200 de crédito de prueba](https://www.ovhcloud.com/en/public-cloud/free-trial/),
válido un mes, si la cuenta nunca tuvo uno. Exige un método de pago y va sin
impuestos. Si aplica, el ensayo no consumiría dinero.

Antes de contratar se te enseña el pedido con su total real. Si pasa del máximo,
si la moneda no es dólar, si la filial no es la esperada o si aparece un cargo no
previsto, **se para y se pregunta**.

**Duración, qué se ensaya, vigilancia y cierre**, sin cambios: 8 horas de trabajo
y 24 de tope; Ubuntu 24.04 → Coolify → PostgreSQL `pgvector/pgvector:pg18` por
digest, Redis, API, worker y Web → restaurar la copia de R2 → la puerta de
aislamiento (`scripts/rehearsal-isolation-check.mjs`) → arrancar, entrar, abrir
un capítulo, comprobar el Diario cifrado y `ready`. No toca el DNS ni el
servidor vivo. OVH no ofrece tope duro: alerta en US$ 5 y lecturas a las 4, 12,
20 y 24 h; apagar no detiene el cobro, sólo **borrar**.

1. Evidencia al Mac **antes** de destruir.
2. Borrar la instancia; comprobar que la IP se fue con ella.
3. Comprobar que no queda volumen, instantánea, copia ni IP flotante.
4. Retirar la clave SSH temporal.
5. Leer el consumo final y borrar el proyecto.
6. Revisar la factura del mes siguiente.

### 2.3 · Sentry: preparado, sin activar — y condición de producción

**Qué sale y qué no.** El evento se **reconstruye** desde una lista cerrada, y hay
una segunda puerta en el transporte que sólo deja pasar errores. Sin trazas, sin
sesiones, sin grabaciones, sin capturas, sin adjuntos. Detalle en
[el README](../../apps/api/src/observability/README.md).

Ensayo con un receptor local, señuelos aleatorios y los artefactos construidos y
ejecutándose. **Las cinco superficies son API, worker, servidor de Web, Edge y
navegador**:

| Superficie        | El error útil llega | Señuelos que salen | Transacciones, sin y con traza entrante | Sin DSN                |
| ----------------- | ------------------- | ------------------ | --------------------------------------- | ---------------------- |
| API               | sí                  | 0 de 32            | 0 de 60 · 0 de 60                       | 0 conexiones ajenas    |
| Worker            | sí                  | 0 de 32            | 0 en 60 trabajos                        | 0                      |
| Servidor de Web   | sí                  | 0 de 18 (ver nota) | 0 de 60 · 0 de 60                       | 0                      |
| Edge (middleware) | sí                  | 0 de 18            | las mismas peticiones                   | 0                      |
| Navegador         | sí                  | 0 de 18            | 0 de 60 · 0 de 60                       | el SDK ni se construye |

Con el código anterior, el mismo ensayo dejaba salir 29 de 32 señuelos en la API
y 18 de 32 en el worker, y **60 de 60 transacciones** con traza entrante. El
muestreo es probabilístico y los ensayos son finitos: se afirma lo que dice la
tabla, no más. **Hoy no hay DSN en ningún proceso; eso no dice nada de épocas
anteriores.**

> **La cifra del servidor de Web no tenía respaldo hasta el 24-11 por la tarde.**
> El ensayo vaciaba su lote de sobres sin mirarlo, así que el «0 de 18» que publiqué
> esa mañana no salía de ninguna comprobación. Corregido en #890: **todo lote se
> mira antes de vaciarse** y el ensayo falla si queda un sobre sin revisar. Repetido
> entonces, con su control negativo: servidor **0 de 18** (12 señuelos introducidos en
> 3 eventos), Edge 0 de 18 (11 en 2), navegador 0 de 18 (5 en 6) y una acción de
> servidor 0 de 18 (3 en 1); **72 sobres revisados, 0 sin revisar**. Si se le abre a
> propósito una fuga en el servidor, falla **sólo** esa fila. No es evidencia de un
> Sentry real: es local.

> **Dos frases de la ficha anterior eran inexactas.** «Los errores salen limpios,
> salvo la IP» no se sostiene: mensaje, causa, migas y contextos también salían.
> Y `tracesSampleRate: 0` **no** era el arreglo: en la versión instalada puede
> prevalecer la decisión que trae la petición.

**Para activarlo:** `SENTRY_DSN` en API, worker y Web, y `NEXT_PUBLIC_SENTRY_DSN`
**en la construcción** de Web, porque se incrusta; después, **cinco** eventos
controlados —API, worker, servidor de Web, Edge y navegador— y buscar los señuelos
en cada uno. En el proyecto hay que activar «Prevent Storing of IP Addresses»: la
conexión revela la IP aunque el evento no la lleve. No se ensayó contra un Sentry
real.

**Lo mínimo que hace falta de ti:** entrar en `sentry.io` con la cuenta dueña y
decir **Estados Unidos o Unión Europea**. No hace falta que me pases ningún DSN.

### 2.4 · Aviso de respaldo

El detector corre solo cada día a las 06:10 UTC y lleva registro, pero **no
avisa**: los canales de Coolify están desactivados.

**Propuesta.** Correo de Coolify a **`soporte@syntavera.dev`**, con seis avisos
—respaldo fallido, disco, servidor inalcanzable, límite de reinicios, limpieza
fallida y tarea programada fallida—. Transporte: una **clave de Resend propia de
Coolify**, sólo de envío.

| Conviene saberlo antes de autorizar                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------- |
| El canal es **del equipo de Coolify**: avisará de los siete proyectos del servidor, no sólo de FeelVerse                                  |
| **No pasa por `EMAIL_ALLOWLIST`**: lo manda Coolify. Autorizar una dirección en la lista del producto no autoriza este canal, ni al revés |
| Cubre respaldos **fallidos**; uno que no llegó a ejecutarse lo ve el detector, y que avise por correo es una línea más en el mismo canal  |
| Si la caja se apaga no avisa nadie: los dos viven dentro. Para producción hará falta un vigía externo                                     |

**Lo mínimo que hace falta de ti:** el sí al destino y al alcance, y **pegar una
vez** la clave en Coolify. **No se activa en esta tanda.**

### 2.5 · Piloto B — dos autorizaciones

1. **Aprobar B**: sí o no a la propuesta de [piloto §8](../product/piloto-minimo.md).
   Recomendación: **sí**.
2. **Autorizar a la primera persona y el envío a su dirección.** No se deduce de
   la primera, y el dato que falta es uno: su dirección exacta, con su
   consentimiento, por canal directo.

La invitación y los siete pasos están en
[piloto-b-primera-incorporacion.md](piloto-b-primera-incorporacion.md). Ya puede
decir que las líneas de ayuda se abren sin cuenta, porque ahora es cierto.
Terapia ya no está a la vista (§2.9), que era lo que había que resolver **antes** de
invitar a nadie.

### 2.6 · Alcance, editorial y precios

- **Alcance.** El vigente son las **tres obras**; hoy se lee una. Salir con
  una sola **no está aprobado**. Si quieres esa opción, la propuesta sería salir
  por etapas: _EEC_ primero, diciéndolo en la portada, y las otras dos con su
  propio acto editorial. Es una alternativa a decidir, no la que se ejecuta.
- **Dúo.** Sucesor propuesto: `eec-c1-emocion-informa-no-manda@1`.
- **Materiales.** Cuando existan. Aportar un audio **no** modifica por sí
  solo lo que se lee o se escucha en Gratuito y en Pro: eso son derechos, y se
  deciden aparte.
- **Precios.** No abre cobros: tienen sus seis condiciones y una variable que
  falla cerrada. Hay una rareza que conviene resolver al fijarlos: Eco gratuito
  permite 10 mensajes **al día** y Pro, 200 **por periodo**.

### 2.7 · Textos públicos

Tres borradores —privacidad, términos y contacto— escritos **desde el código**,
con cada afirmación atada a su fichero, en Notion (privado, hijos de FV-47). **No
se publican**: son para tu revisión y, después, la de un profesional. No llevan
identidad, correos, plazos ni garantías inventados: los huecos van numerados.

**Tienen que estar resueltos antes del corte de producción** (§5, orden 13), o debe
existir una restricción real de acceso mientras se preparan. Sin una de las dos no
hay corte.

| Lo que falta de ti                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------- |
| Responsable: nombre o razón social, identificación, domicilio y contacto; y si hay delegado de datos                 |
| Un canal público de contacto y de privacidad, quién lo atiende y en cuánto tiempo. Hoy no hay ninguno                |
| Edad mínima, país y ley aplicable                                                                                    |
| Condiciones contratadas con Anthropic, Voyage, OpenAI, Resend, Cloudflare y OVH: retención, entrenamiento y regiones |
| Plazos de conservación de los registros de acceso, los respaldos y las cuentas inactivas                             |

**Al escribirlos salieron defectos que los textos no podían disimular.** Cuatro se
corrigieron (§2.9); los demás siguen abiertos, con su impacto y su siguiente acción,
en §2.10.

### 2.8 · Los recursos de ayuda

**Una sola fuente** (`packages/types/src/crisis-catalog.ts`): la leen el aviso nuevo de
Eco, el chat anterior, la API y `/ayuda`. Cada entrada lleva al lado quién la opera,
la página que lo dice, el día en que se comprobó, qué acredita **y qué no**. Sólo se
muestra lo que está `publicado`. La tabla entera, con sus enlaces, en
[ayuda-evidencia.md](../product/ayuda-evidencia.md). No se llamó a ninguna línea.

| País          | Se muestra                                                                                           | Se retiró                                                                                                                     | Por validar                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Ecuador       | **911 · ECU 911**: 24 horas, gratuito, todo el país                                                  | «CETAD» —el número es la **central del Ministerio de Agricultura**—, «Teléfono de la Amistad», 1800-4-SALUD y el rótulo «SAS» | **171 opción 6** (Ministerio de Salud): vigente y gratuita; el horario se contradice |
| Colombia      | **106 · Ministerio de Salud**: 24 horas, gratuita y confidencial; algunos territorios tienen la suya | «anónima»: el Ministerio no lo dice                                                                                           | 123 como emergencia nacional                                                         |
| México        | **SAPTEL**: gratuito. Su horario no se afirma: su propio sitio publica dos                           | «24/7»                                                                                                                        | **Línea de la Vida 800 911 2000** y 911                                              |
| Internacional | Un **directorio** (findahelpline), dicho como directorio                                             | El teléfono atribuido a IASP: es la línea 988 de Estados Unidos                                                               | —                                                                                    |

Los mensajes que Eco guardó antes **no se reescriben**: son historia de esa
conversación.

**Lo que hace falta de ti:** nombrar a una persona que responda por el catálogo,
que conteste por escrito las quince preguntas de la evidencia y que lo revise cada
cierto tiempo. **Recomiendo** que lo primero que valide sean 171 opción 6 y Línea de
la Vida: son las dos que ampliarían la ayuda con fuente oficial.

### 2.9 · Lo corregido el 24 y el 25 de noviembre

| Qué                                                      | Qué pasaba                                                                                                                                                                                                                                                      | Qué pasa ahora                                                                                                                                                                                                                                                                            | PR   |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| **Llave del Diario**                                     | con el Diario abierto, si en otra pestaña se entraba con otra cuenta, la primera conservaba la llave de la anterior y «Recordar» la guardaba a nombre de la nueva                                                                                               | las claves llevan su cuenta y sólo se entregan a ella; lo que estaba en marcha se descarta                                                                                                                                                                                                | #892 |
| **Terapia**                                              | seis fichas inventadas «con licencia verificada», y se podía reservar y pedir el cobro                                                                                                                                                                          | no se ofrece en ninguna parte: el servidor la cierra antes de leer, escribir o cobrar, y una ficha de demostración no puede pasar por real ni con la oferta abierta. Filas e historial intactos                                                                                           | #891 |
| **Baja de cuenta**                                       | Perfil decía el día de la solicitud como si fuera el de la eliminación, y no se podía cancelar                                                                                                                                                                  | dice el día en que ocurre y se cancela desde ahí hasta ese momento. Mismo plazo de 30 días                                                                                                                                                                                                | #893 |
| **Cambio de correo**                                     | enviaba un enlace que no terminaba                                                                                                                                                                                                                              | retirado, dicho así; [la tarea](../product/tarea-cambio-de-correo.md) queda escrita                                                                                                                                                                                                       | #887 |
| **Interruptores de privacidad**                          | tres no movían nada                                                                                                                                                                                                                                             | retirados de la pantalla; los valores guardados no se tocan y el del análisis local sigue, con su revocación                                                                                                                                                                              | #888 |
| **Exportación**                                          | se anunciaba como ZIP completo                                                                                                                                                                                                                                  | se dice lo que es: un JSON, y qué trae y qué no                                                                                                                                                                                                                                           | #889 |
| **Ensayo de Sentry**                                     | el servidor de Web no se miraba                                                                                                                                                                                                                                 | §2.3                                                                                                                                                                                                                                                                                      | #890 |
| **Recursos de ayuda**                                    | dos pantallas daban líneas distintas y varias no tenían fuente                                                                                                                                                                                                  | §2.8                                                                                                                                                                                                                                                                                      | #895 |
| **Móvil: la clave maestra**                              | recuperar con las doce palabras no abría nunca el Diario, y tras cambiar la contraseña la app seguía con la clave anterior hasta la siguiente petición                                                                                                          | pregunta la longitud al esquema; reproducido antes con la criptografía de verdad. La app no está distribuida                                                                                                                                                                              | #896 |
| **Aviso de crisis de Eco**                               | no siempre se emitía: sin mensajes por hoy salía «vuelves mañana», y un fallo al guardar lo convertía en error                                                                                                                                                  | sale lo primero —con la detección local, antes de la cuota y de guardar; con la del modelo, el mensaje ya estaba guardado—; nada posterior lo quita, aunque no acredita que el mensaje conste en el historial (§2.10). En el móvil está corregido el componente, no el transporte (§2.10) | #897 |
| **Historial de terapia**                                 | al cerrar la oferta se quedó sin entrada                                                                                                                                                                                                                        | Perfil la enseña sólo a quien tiene algo                                                                                                                                                                                                                                                  | #898 |
| **La cuenta de la pestaña, pendiente hasta confirmarla** | sin marca, o navegando a la vez, el panel de A se daba por bueno con la sesión de B: se abría solo, lo escrito quedaba en B bajo la llave de A y borraba el sobre de B                                                                                          | nace pendiente: ni claves, ni reja, ni lo guardado, ni anuncio hasta que el servidor confirme; sin respuesta, cerrada                                                                                                                                                                     | #899 |
| **Un acceso que vuelve tarde**                           | con dos formularios abiertos sin sesión, la respuesta de B podía llegar con el panel de A ya abierto: la marca seguía siendo la de A mientras se preguntaba —o ni se preguntaba, si lo que tardaba era el destino— y lo escrito quedaba en B bajo la llave de A | la identidad queda pendiente en cuanto vuelve el acceso, sin preguntar nada; y la pantalla que junta llave y token comprueba que son de la misma cuenta                                                                                                                                   | #900 |

Las cuatro últimas filas las encontraron **dos revisiones independientes y tú**, antes
de desplegar; las dos últimas las había introducido esta misma tanda.

**Comprobado sobre lo servido** (Web y API `eabe123a`, 25-11, con cuentas sintéticas):
tres pestañas y dos cuentas 16 de 16 · acceso que vuelve tarde 13 de 13 · identidad
pendiente 12 de 12 · aviso de crisis 14 de 14, por detección sin modelo y cortando la
conexión después · Perfil, Terapia, ayuda y baja en pantalla 23 de 23 · por HTTP, baja,
correo, terapia y compras 23 de 23. **Sólo en aislamiento:** el historial de terapia
con filas —nadie lo tiene en staging y no se fabricó— y la respuesta de un acceso parada
tras las cabeceras. Con esa respuesta parada, en una pantalla que A **ya tenía** puede
abrir su Diario y guardar: va a la cuenta de A, con su token y su llave.

No hay indicio de que nada de lo anterior haya afectado a una persona real. Leído de
la base de staging sin escribir: cero sesiones de terapia, cero bajas pendientes,
cero entradas compartidas, cero avisos de crisis guardados (el único de hoy es el de la
comprobación, en una cuenta sintética) y **una** petición de
cambio de correo, del 25 de octubre, vencida y de una cuenta de prueba.

### 2.10 · Lo que sigue abierto, con su impacto y su siguiente acción

Ninguno se amplió en silencio. Los cerrados desde el corte —el acceso del chat
de Eco (02-12), el resultado desconocido de un envío (03-12), y la paginación y
el cambio de hilo (04-12), y el chat pegado al final y la revisión por
conversación (08-12)— se conservan tachados con su resultado. Uno es **nuevo
del 09-12**, visto en el ensayo de nivel 4: la frase de la reja del Diario tras
un restablecimiento de contraseña.

| Asunto                                                                                                                                                                                                                                                                                                                                                              | A quién afecta y cómo                                                                                                                                                                                 | Siguiente acción                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cambiar la contraseña deja **ilegibles los mensajes que escribiste a Eco**                                                                                                                                                                                                                                                                                          | a quien cambie la contraseña. Las respuestas de Eco se siguen leyendo                                                                                                                                 | recifrarlos en el mismo cambio o avisar antes; toca el cifrado, así que pide su propio ADR                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Tras **restablecer** la contraseña, la reja del Diario pide «la misma contraseña con la que iniciaste sesión», y las entradas anteriores **no se abren con ella**                                                                                                                                                                                                   | a quien restablezca la contraseña con entradas escritas antes: siguen cifradas con la de entonces (ADR 0007); cambiarla desde Seguridad sí las vuelve a cifrar. Visto en el ensayo de nivel 4 (09-12) | decir en la reja que, tras un restablecimiento, las entradas anteriores se abren con la contraseña con la que se escribieron; es copy, no cifrado                                                                                                                                                                                                                                                                                                                                                                                           |
| No hay pantalla para **borrar una conversación con Eco**                                                                                                                                                                                                                                                                                                            | la ruta existe y ninguna pantalla la llama                                                                                                                                                            | añadir la acción en web y móvil                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| El **registro de accesos** conserva correo, IP y navegador después de la baja                                                                                                                                                                                                                                                                                       | a quien se dé de baja                                                                                                                                                                                 | fijar el plazo de conservación (§2.7) y aplicarlo en el borrado                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Baja**: si falla el encolado queda sin trabajo; vencido el plazo no se cancela ni se repite                                                                                                                                                                                                                                                                       | caso raro; quien lo viva no puede resolverlo solo                                                                                                                                                     | un barrido que recupere solicitudes sin trabajo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Baja con Google**: pide una contraseña que esa cuenta no tiene                                                                                                                                                                                                                                                                                                    | a nadie hoy: no hay acceso con Google                                                                                                                                                                 | resolverlo antes de abrir ese acceso                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| El cambio de correo **no existe**                                                                                                                                                                                                                                                                                                                                   | quien pierda su buzón no puede mover la cuenta                                                                                                                                                        | [la tarea](../product/tarea-cambio-de-correo.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| La exportación no trae el Diario ni Eco                                                                                                                                                                                                                                                                                                                             | está dicho en la pantalla                                                                                                                                                                             | decidir si una exportación hecha en el dispositivo los añade                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Compartir** una reflexión con un terapeuta acepta cualquier identificador y no comprueba un consentimiento; compartir patrones responde «hecho» sin hacer nada                                                                                                                                                                                                    | ninguna pantalla lo ofrece; no consta que se haya usado (cero filas)                                                                                                                                  | cerrarlas con la misma puerta de Terapia                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Siete preferencias** se guardan y no mueven nada (recordatorios de racha y de Eco, hora, voz, tema, mejor momento y avisos de ánimo)                                                                                                                                                                                                                              | quien las cambie no notará nada                                                                                                                                                                       | conectarlas o retirarlas, como se hizo con las de privacidad                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| La **racha** no la cuenta nadie                                                                                                                                                                                                                                                                                                                                     | tres hitos inalcanzables, dicho en pantalla                                                                                                                                                           | contarla o retirar los hitos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Móvil**: la clave guardada en el dispositivo no dice de qué cuenta es                                                                                                                                                                                                                                                                                             | salir la borra, así que no se conoce un camino que la cruce                                                                                                                                           | atarla a la cuenta, como en la web                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Móvil ya instalado** seguirá enseñando el formulario de correo                                                                                                                                                                                                                                                                                                    | recibirá «No pudimos enviar la verificación»                                                                                                                                                          | se corrige con la siguiente versión                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Eco en el móvil, antes de distribuir.** El código del componente está corregido (#897); el **transporte real sigue defectuoso**: la red de React Native no da la respuesta por trozos, que es lo que Eco espera; y la **app no está distribuida**                                                                                                                 | no llegan respuestas ni el aviso de crisis. Reproducido con la misma librería de red que usa la app, sin dispositivo; no hay un recorrido móvil completo                                              | usar un transporte que sí las dé y comprobarlo en un dispositivo, **antes** de distribuir                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ~~En la web, el **acceso del chat de Eco dura quince minutos**~~ — **cerrado el 02-12 (#905)**, reproducido antes (401 a los 16,9 min)                                                                                                                                                                                                                              | el chat renueva su acceso con la sesión que ya existe, sólo si la cuenta es la del panel; si la sesión terminó de verdad, lo dice y el mensaje sigue en la caja                                       | **Comprobado sobre lo servido** (Web `6d4b3387`): 16 min con la pantalla abierta, renovó, envió y salió el aviso de crisis (13/13)                                                                                                                                                                                                                                                                                                                                                                                                          |
| ~~En la web, un envío a Eco que **se cortaba después de guardarse** se daba por no enviado~~ — **cerrado el 03-12 (#908)**, reproducido antes con PostgreSQL: mensaje guardado, cero marcos en el navegador y la cuota ya contada                                                                                                                                   | quien reenviaba creaba otro mensaje y gastaba otra unidad. Ahora dice «No pudimos confirmar el resultado», conserva el texto, no reenvía solo y ofrece revisar la conversación de verdad              | **Comprobado sobre lo servido** (Web `8f4470e0`): 13 de 13 con la cuenta sintética: el servidor guardó y cerró con `done` (camino de crisis, sin modelo) mientras el navegador no recibía nada, y la pantalla dijo «No pudimos confirmar el resultado», conservó el texto y la ayuda, no reenvió, y «Revisar la conversación» lo encontró; un envío que no llegó dijo «todavía no aparece» y conservó el texto. El camino de crisis sin `done` sigue como estaba: cambiarlo es otra decisión                                                |
| ~~En la web, un hilo de Eco de **más de 50 mensajes se abría por el principio**~~ — **cerrado el 04-12 (#911)**, reproducido antes con PostgreSQL (120 mensajes)                                                                                                                                                                                                    | al recargar no se veía lo último que se dijo, y «Mensajes anteriores» traía páginas solapadas                                                                                                         | la API pagina hacia atrás desde lo más reciente, con desempate por `id`, y la revisión del envío lee en la misma dirección. **Comprobado sobre lo servido** (API y Web `aa0d8d2b`, cuenta sintética): la API devuelve primero 070–119 de 120, y la Web abre por lo más reciente y antepone sin duplicar hasta el principio. Lo que quedaba abierto —el último mensaje 100 px tapado al abrir— se cerró el 08-12: ver dos filas más abajo                                                                                                    |
| ~~En la web, **lo que terminaba tarde en un hilo se pintaba en otro**~~ — **cerrado el 04-12 (#911)**, reproducido antes con el `ChatArea` real: el fallo tardío de A sustituía el borrador de B, una página de A entraba en B, la respuesta y el aviso de A se escribían en B, y la revisión de A se perdía                                                        | quien cambiaba de conversación con un envío o una página en vuelo                                                                                                                                     | cada hilo guarda su texto y su envío sin confirmar, y lo resuelve al volver; un hilo con un envío en vuelo no admite otro; la ayuda de crisis sale igual en la pantalla abierta. **Comprobado sobre lo servido** (Web `aa0d8d2b`): un envío de A cortado antes de llegar al servidor, y soltado con B abierto y su borrador escrito, deja B intacto; al volver, A conserva su envío sin confirmar, y «Revisar» lee sólo A y dice «todavía no aparece». Una página tardía de A tampoco entra en B. Lo demás, en aislamiento con el chat real |
| ~~En la web, al abrir un hilo largo de Eco **el último mensaje quedaba 100 px tapado**~~ — **cerrado el 08-12 (#914)**, medido antes en staging: «Para empezar» llega unos 500 ms después de la conversación y encoge la caja de 598 a 498 px cuando el chat ya bajó al final                                                                                       | quien abría una conversación larga no veía lo último sin desplazar                                                                                                                                    | el chat vuelve al final si la persona estaba al final cuando cambia el alto, y si había subido a leer no la mueve. **Comprobado sobre lo servido** (Web `d93e4a5f`, cuenta sintética, sugerencias retenidas hasta que A está al final): la franja encoge la caja de 598 a 498 px y la última fila se ve entera; quien había subido a leer no se mueve, y «Mensajes anteriores» deja la fila que se leía donde estaba. Sobre `aa0d8d2b` el mismo guion dio 100 px tapados                                                                    |
| ~~En la web, **volver a una conversación mientras se revisaba su envío dejaba reenviarlo**~~ — **cerrado el 08-12 (#915)**, reproducido en aislamiento con el chat real y sin modelo: al volver a A, «Revisando…» había desaparecido y Enter enviaba otra petición                                                                                                  | quien cambiaba de conversación con una revisión pendiente podía duplicar su mensaje                                                                                                                   | la revisión se lleva por conversación: al volver, A sigue diciendo «Revisando…», conserva el borrador y Enter no envía; B se usa con normalidad; la lectura resuelve sólo el envío de A. **Probado en aislamiento**, no sobre lo servido                                                                                                                                                                                                                                                                                                    |
| **El aviso de crisis acredita la ayuda, no el historial.** El chat cierra el intento al llegar el aviso, sin esperar `done`. Con la detección **local** el aviso sale antes de guardar nada y lo que se escribe después tiene un plazo de 3 s; con la del **modelo** el mensaje ya estaba guardado, la fila del aviso puede faltar y ese camino **no emite `done`** | quien pide ayuda la recibe siempre; lo que puede no quedar es su mensaje o el aviso en la conversación, y la pantalla no lo distingue                                                                 | **propuesta, no aplicada:** sin retrasar el aviso, decir debajo, cuando no llegue `done`, que la ayuda está en pantalla y que la conversación puede no haberlo guardado, con «Revisar la conversación»; y que el camino del modelo emita `done` tras guardar el aviso. Es un cambio de experiencia de crisis: necesita tu visto bueno                                                                                                                                                                                                       |
| **Móvil:** `EcoChat` tampoco se monta de nuevo al cambiar de hilo                                                                                                                                                                                                                                                                                                   | deducido de la lectura, no reproducido: el mismo patrón que tenía la web                                                                                                                              | revisarlo junto con el transporte de Eco en el móvil, **antes** de distribuir la app                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Antes del aviso de crisis** todavía pueden impedirlo una sesión terminada de verdad y el límite de frecuencia (reproducido: 401 y 429). Desde #905 el de más de 2000 caracteres se detiene antes de salir —volvía como un 200 ilegible y parecía enviado—                                                                                                         | quien escriba en ese caso. Ahora la pantalla dice que no se envió, conserva el mensaje y deja «ver líneas de ayuda» a un enlace                                                                       | detectar antes de esos dos; no se tocaron cuotas ni límites                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Avisos que Eco guardó antes** con un número retirado se releen como se enviaron                                                                                                                                                                                                                                                                                   | nadie hoy: cero guardados en staging                                                                                                                                                                  | por decisión no se reescriben; una nota junto a ellos, si llegara a haberlos                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Cambio de cuenta**: con el acceso vencido, una falsa alarma y un clic casi inmediato cierran la sesión; y un navegador que no deja guardar nada no puede comparar                                                                                                                                                                                                 | raro; falla hacia cerrado en el primer caso                                                                                                                                                           | renovar el acceso por turno también al navegar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Cada frase de crisis **guarda dos filas aunque no queden mensajes**, y borrar un hilo devuelve cuota                                                                                                                                                                                                                                                                | deducido: abuso de almacenamiento, no del modelo; lo frena el límite de 30 por minuto                                                                                                                 | contar el uso aparte de los mensajes guardados                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Un **cobro de terapia** empezado antes del cierre seguiría pagable hasta que caduque                                                                                                                                                                                                                                                                                | nadie: no hubo ninguno                                                                                                                                                                                | comprobar la oferta también al recibir el pago                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Eco, aviso dado por el modelo**: si la marca interna llega partida en dos trozos, se ve un fragmento antes del aviso                                                                                                                                                                                                                                              | leído en el código, no observado. El aviso sale igual; el fragmento es ruido                                                                                                                          | retener los primeros caracteres hasta saber si es la marca                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| En el **panel del lector del móvil**, el aviso de Eco no ofrece «Ver más recursos»                                                                                                                                                                                                                                                                                  | la ayuda sigue en su pestaña                                                                                                                                                                          | abrirla por encima del panel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| El acceso ya emitido vive hasta 15 minutos después de salir                                                                                                                                                                                                                                                                                                         | quien tenga ese token en la mano                                                                                                                                                                      | decidir si salir revoca también el de acceso                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Eco gratuito (10 al día) da más que Pro (200 por periodo)                                                                                                                                                                                                                                                                                                           | la oferta                                                                                                                                                                                             | resolverlo al fijar precios                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### 2.11 · Capacidad para producción — decisión 8

Gasto **recurrente**, separado del ensayo de la decisión 2, que es temporal y se
cierra en un día.

**Lo medido el 03-12** (detalle en [el inventario §7](inventario-produccion.md)):
el disco tiene 60 de 96 GB ocupados (63 %) diecisiete horas después de la limpieza;
cada imagen de FeelVerse ocupa **2,3–2,8 GB propios**, porque dos construcciones sólo
comparten 150 MB; y una construcción sube el disco **12 GB** en el peor caso medido
(23 GB dos seguidas).

**Lo calculado con esas medidas, no observado:** producción en este mismo disco
empezaría en ~71 %, pasaría de 83 % a 95 % al construir, y con sus candidatas de
reversión el suelo quedaría en ~89 %, donde **ninguna construcción cabe**. Staging
ya vive con dos despliegues por día como máximo por la misma razón (§4).

| Opción                                                                                | Precio de lista de OVH                                  | A favor                                                                                                                                              | En contra                                                                                                                                   |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Servidor aparte para producción** (VPS-3: 6 vCore, 12 GB, 100 GB) — **recomendada** | «desde US$ 12,32/mes»                                   | producción no comparte disco ni ventana de construcción con staging ni con los otros seis proyectos; perder un servidor no se lleva los dos entornos | un servidor más que vigilar; Coolify lo gobierna desde el actual, así que si cae el actual, producción sigue sirviendo pero no se despliega |
| Subir el servidor actual (VPS-4: 8 vCore, 24 GB, 200 GB)                              | «desde US$ 23,37/mes» en total, unos US$ 11 más que hoy | un solo servidor; el cambio, según OVH, sin migrar datos                                                                                             | producción y staging siguen en la misma caja y el mismo disco                                                                               |

Los precios son el «desde» de la página pública de OVH, leídos el 03-12: **no
dicen plazo, ni impuestos, ni alta**, y el importe que se paga es el del pedido. Que
el servidor actual sea un VPS-3 se deduce de sus medidas (6 núcleos, 11,7 GB, 96 GB),
no de la factura.

**Lo mínimo que hace falta de ti:** «sí» a una opción y tu sesión de OVH para el
pedido; el pago es tuyo. No se contrata nada sin eso.

### 2.12 · Correo de producción — decisión 9

**No había decisión.** Esta ficha decía, en su orden 10, «`EMAIL_ALLOWLIST` ausente
… a propósito», y el runbook, que «abre a tus usuarios, que es lo correcto allí».
Las dos frases venían del **diseño del código** (#862: sin lista, producción escribe a
sus usuarios) y no de una autorización tuya: buscada en el repositorio, en las
bitácoras y en FV-47, **no consta ninguna**. Las autorizaciones de correo que sí
constan son de staging —la bandeja de QA y, para el piloto, una persona a la vez— y
**no se heredan**.

**Postura provisional, que no autoriza a nadie:** los recursos de producción se crean
con `EMAIL_ALLOWLIST` = la bandeja de QA que ya está autorizada. Así se puede validar
el recorrido de verificación y recuperación (§5, orden 12) sin escribir a ningún
tercero, y el digest semanal del worker no sale a nadie más.

**Lo que se decide** es el paso siguiente, y conviene decidirlo **antes del corte**:
con la lista puesta, quien se registre en producción **no recibe** el enlace de
verificación ni el de recuperar su contraseña, y su Diario cifrado depende de esa
contraseña. Por eso la recomendación es retirar la lista **en el corte**, junto con
los textos públicos que dicen qué correos se envían.

**Lo mínimo que hace falta de ti:** el sí a «en el corte, producción escribe a cada
cuenta». Hasta entonces, nada sale fuera de la bandeja de QA.

## 3 · Tres resultados distintos, y dos están hechos

| Resultado                                         | Estado                                                                                                                                                                                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Imágenes archivadas, íntegras y cargadas**      | ✅ 2026-11-23, 20:25–20:30 UTC: suma `5ba17422…`, 25 objetos internos, `c19358a4` (id `90f5aa31…`) y `6fe5ff3f` (id `6e06f9b4…`). El archivo y su suma siguen fuera de Docker, **en el mismo servidor**. La limpieza diaria puede llevarse la imagen cargada |
| **Reversión del servicio** a una imagen anterior  | ❌ **no ensayada**                                                                                                                                                                                                                                           |
| **Recuperación completa** tras perder el servidor | ✅ **ensayada el 2026-12-09** en una caja nueva de OVH, desde el respaldo de R2 y sin tocar el servidor vivo: base, API, Web y worker comprobados (§2.2)                                                                                                     |

## 4 · El margen del servidor

Se revisa **antes** de cada tanda de construcciones, no después.

**El 89 % del 23-11 no era crecimiento.** La limpieza diaria de Coolify (05:00 UTC,
00:00 de Quito) vuelve cada noche a 54–61 %; sólo los días con varios despliegues
suben a 84–89 %. Lo que sí sube es el suelo: de 54 % el 10-11 a 58 % el 24-11 y 61 %
el 25-11.

| Momento (UTC)                                                    | Ocupado | Libre | Qué pasó                                                                                                        |
| ---------------------------------------------------------------- | ------- | ----- | --------------------------------------------------------------------------------------------------------------- |
| 24-11, antes de las 05:00                                        | 89 %    | 11 GB | **no** había margen para tres servicios: se esperó, sin podar nada                                              |
| 24-11, 05:00:07, tras la limpieza automática                     | 58 %    | 41 GB | se conservó la imagen en servicio y dos anteriores por aplicación, y el archivo                                 |
| 24-11, 05:11, API desplegada                                     | 71 %    | 29 GB | 12 GB: la primera construcción repuebla la caché                                                                |
| 24-11, 05:18, worker desplegado                                  | 82 %    | 19 GB | 10 GB                                                                                                           |
| 24-11, 05:26, Web desplegada                                     | 86 %    | 14 GB | 5 GB. Mínimo durante la construcción: 14 GB                                                                     |
| 24-11, 05:58, Web con #884                                       | 84 %    | 16 GB | al empezar, la caché se recortó sola (14 → 22 GB libres) sin limpieza de Coolify                                |
| 24-11, 22:45, antes de la limpieza                               | 88 %    | 13 GB | **no** había margen para dos servicios: se esperó, sin podar nada                                               |
| 25-11, 05:01:15, tras la limpieza automática (núm. 61, 05:00:05) | 61 %    | 38 GB | ejecución nueva y terminada; la anterior ya vista era la núm. 60                                                |
| 25-11, 15:41, antes de construir                                 | 62 %    | 38 GB | diez horas después; ninguna construcción propia ni ajena en curso                                               |
| 25-11, 15:49, API desplegada                                     | 74 %    | 26 GB | 12 GB, como el 24. Mínimo durante la construcción: 26 GB                                                        |
| 25-11, 15:58, Web desplegada                                     | 85 %    | 15 GB | **11 GB**, y yo contaba con 5: la primera construcción de Web tras la limpieza repuebla su caché. Mínimo: 15 GB |

**Quién ocupa:** cuatro imágenes nuevas, unos 11 GB; y la **caché de construcción**,
que pasó de unos 4 GB a **21 GB** en una mañana. Al empezar la cuarta construcción
se liberaron 8 GB sin que Coolify limpiara nada y con todas las imágenes en su
sitio, así que lo razonable es que la caché se recorta sola al crecer; no encontré
un registro que lo diga, y no cuento con ello para planificar. El archivo de recuperación, su suma y
los otros seis proyectos, intactos: 43 contenedores antes y después.

| Intervención                                                                                                                  | Qué consigue                  | Impacto                                                      | ¿Hace falta tu sí?                                  |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------ | --------------------------------------------------- |
| **Ninguna:** desplegar después de las 05:00 UTC, dos por día y un tercero sólo si se mide antes (dos costaron 23 GB el 25-11) | margen de sobra en staging    | ninguno                                                      | no; es lo que se hace                               |
| Limitar el tamaño de la caché de construcción de Coolify                                                                      | evita el pico de 17 GB        | es del servidor entero: construcciones más lentas para todos | **sí**, y no es urgente                             |
| Ampliar el disco o separar el servidor antes de producción                                                                    | que quepan cinco recursos más | gasto recurrente                                             | **sí**: es la decisión 8, con su propuesta en §2.11 |

## 5 · El orden hacia producción

| Orden | Qué                                                                                                                                                                                                                                             | Depende de          | Estado                                                                                                                                                                                 |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Los catorce ajustes, la ayuda pública y lo de §2.9                                                                                                                                                                                              | —                   | ✅ servidos                                                                                                                                                                            |
| 2     | Preparación segura de Sentry                                                                                                                                                                                                                    | —                   | ✅ servida, sin DSN                                                                                                                                                                    |
| 3     | Aceptación estética del resultado                                                                                                                                                                                                               | decisión 1          | ✅ **aceptada el 09-12**: «Acepto el conjunto» (46878ca5, 24-11); puerta 1 cerrada                                                                                                     |
| 4     | **Activar Sentry**: en staging ahora y, al crear producción, en sus tres recursos con cinco eventos controlados. Es **condición**, no opción — **el siguiente paso recomendado**                                                                | decisión 3          | preparado; falta tu decisión                                                                                                                                                           |
| 5     | Canal de avisos y su recepción                                                                                                                                                                                                                  | decisión 4          | sin empezar                                                                                                                                                                            |
| 6     | Ensayo de recuperación, evidencia y cierre                                                                                                                                                                                                      | decisión 2          | ✅ **hecho el 09-12**: recuperado y comprobado; instancia borrada, US$ 0,036 (§2.2). Faltan tu clic en el correo de OVH para la baja del proyecto vacío y leer la factura de diciembre |
| 7     | Piloto B, en paralelo: no bloquea ni es bloqueado por producción                                                                                                                                                                                | decisiones 6 y 7    | preparado                                                                                                                                                                              |
| 8     | Capacidad (§2.11), métricas del servidor y una ventana para los parches y el reinicio pendiente                                                                                                                                                 | 3–6 y decisión 8    | hoy no caben cinco recursos con holgura: medido el 03-12                                                                                                                               |
| 9     | Recursos **separados**: PostgreSQL por digest, Redis, API, worker y Web; bucket propio; respaldo y retención por decidir                                                                                                                        | 3–6 y 8             | no existen                                                                                                                                                                             |
| 10    | Entorno de producción: 28 valores de arranque, 7 de recorrido y los de construcción de Web, con secretos nuevos y `PSICO_ENV=production`. Compras cerradas; `EMAIL_ALLOWLIST` con la bandeja de QA como **canario** hasta la decisión 9 (§2.12) | 9                   | [inventario](inventario-produccion.md) escrito el 02-12 y conciliado el 03-12; ningún recurso creado                                                                                   |
| 11    | Despliegue de uno en uno, migraciones y contenido                                                                                                                                                                                               | 10                  | procedimiento escrito, nunca ejecutado                                                                                                                                                 |
| 12    | Validación: `ready` con listas vacías, el recorrido de §2.6 del runbook y respaldo con restauración                                                                                                                                             | 11                  | —                                                                                                                                                                                      |
| 13    | **Textos públicos resueltos, o una restricción real de acceso**                                                                                                                                                                                 | decisión 5          | borradores listos                                                                                                                                                                      |
| 14    | Corte: `feelverse.app`, `www` y `api.feelverse.app`, certificado, prototipos en 404 y el webhook de Stripe; el correo pasa del canario a cada cuenta                                                                                            | 12, 13 y decisión 9 | el DNS de `api.feelverse.app` no consta                                                                                                                                                |
| 15    | Siete días de vigilancia                                                                                                                                                                                                                        | 14                  | —                                                                                                                                                                                      |
| 16    | Apertura pública                                                                                                                                                                                                                                | 15 y decisión 5     | —                                                                                                                                                                                      |

**Producción no está preparada** por tener staging sano, por haber recibido la
aceptación estética ni por haber ensayado la recuperación: las puertas 1 y 7
están cerradas, pero faltan Sentry, los avisos, la capacidad, los textos
públicos, el correo de producción y los propios recursos (órdenes 4, 5, 8–16).

## 6 · Lo que hace falta de ti, en concreto

| Para           | Intervención mínima                                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estética       | ✅ hecho el 09-12: nada más                                                                                                                                |
| Nivel 4        | ✅ hecho el 09-12. Te quedan dos clics: confirmar en el correo de OVH la baja del proyecto, ya vacío, y mirar la factura de diciembre cuando llegue (§2.2) |
| Sentry         | **lo siguiente**: entrar en `sentry.io` y decir la región                                                                                                  |
| Avisos         | el sí al destino y al alcance, y pegar una clave                                                                                                           |
| Quién responde | los datos de §2.7 y el nombre de quien valide las líneas                                                                                                   |
| Piloto         | el sí a B y, por separado, la dirección de la primera persona                                                                                              |
| Capacidad      | el sí a una opción de §2.11 y tu sesión de OVH para el pedido                                                                                              |
| Correo         | el sí a «en el corte, producción escribe a cada cuenta»                                                                                                    |

Lo demás **no espera por ti**: el sí o no al Dúo, salir por etapas, los precios y el
material se hablan cuando existan o cuando quieras moverlos.

## 7 · Lo que esta ficha NO hace

No contrata nada, no activa el canal de avisos ni Sentry, no abre B ni cobros, no
invita a nadie, no publica contenido editorial y no declara ninguna condición
cerrada que no lo esté.

## 8 · Qué cambia con el ensayo de nivel 4 — 2026-12-09

- **La decisión 2 y la puerta 7 se cierran.** El ensayo se autorizó y se ejecutó
  el mismo día, y su instancia ya no existe. Staging se reconstruyó entero en una caja independiente
  desde el respaldo de R2, y se comprobaron sus seis resultados (§2.2).
- **Quedan siete decisiones**, con su número. La siguiente en el orden hacia
  producción es la **3, Sentry**: la región. Es condición de producción y va
  antes que la capacidad (decisión 8), que depende de ella.
- **El gasto se cerró dentro de lo autorizado:** US$ 0,036 de consumo, sin
  crédito comprado y con impuesto 0 en OVH. Quedan dos cosas tuyas: confirmar en
  el correo de OVH la baja del proyecto, ya vacío y sin coste, y leer la factura
  de diciembre cuando llegue.
- **Tres hallazgos para corregir aparte** (§2.2): el push de móvil fuera de la
  puerta de aislamiento, el chequeo de versión de Prisma y el copy de la reja
  del Diario tras restablecer la contraseña. Los dos primeros quedaron cerrados
  el mismo día en #919; el tercero sigue en §2.10.
- **Lo que este ensayo no mueve:** Sentry, los avisos, la capacidad permanente,
  los textos públicos, el correo de producción, el piloto B y su primera
  invitación conservan su propia decisión. No se desplegó nada en staging: sigue
  en Web `d93e4a5f`, API `aa0d8d2b` y worker `31c843f4`.

## 9 · Antecedente: qué cambia con la aceptación visual — 2026-12-09

- **La decisión 1 se cierra.** Jorge aceptó el conjunto el 09-12, sobre el
  material del 24-11 (`46878ca5`). Con ella se cierra la **puerta 1**. Las
  otras ocho decisiones conservan su número y su recomendación.
- **El siguiente paso recomendado es el ensayo de nivel 4** (decisión 2,
  puerta 7). Su preparación se comprobó hoy leyendo precio, respaldos y acceso
  sin el servidor (§2.2). Falta tu autorización de gasto y tu sesión de OVH.
- **Lo que esta decisión no mueve:** ningún gasto, ni el temporal (decisión 2)
  ni el recurrente (decisión 8). Tampoco Sentry, los avisos, quién responde
  por los textos y por la ayuda, el correo de producción ni el piloto B.
- **No se desplegó nada.** Los servicios siguen en Web `d93e4a5f`, API
  `aa0d8d2b` y worker `31c843f4`.

## 10 · Antecedente: qué cambia el 2026-12-03

- **Siete decisiones pasan a nueve, sin repetir ninguna.** Se añaden la **capacidad**
  (8), gasto recurrente que §4 pedía sin cifra, y el **correo de producción** (9),
  que esta ficha daba por elegido sin que constara una decisión.
- **Sentry es condición de producción**, como decía esta ficha; el inventario lo
  trataba como opcional y queda corregido. No consta ninguna decisión que lo cambie.
- **Los textos públicos** están ahora también en la secuencia del inventario, antes
  del corte, y la decisión 5 dice que condiciona el corte, no sólo la apertura.
- **Cuatro filas del inventario no eran decisiones**: pagos (modo prueba con las
  compras cerradas), modo guiado y Círculos, narrador y resonancias (como hoy fuera
  del padrón) y el contenido sembrado. Quedan como trabajo mío.
- El ensayo de nivel 4 (gasto temporal) y la capacidad (gasto recurrente) se piden
  por separado.
- **En la web, Eco** ya no da por no enviado un mensaje que se guardó y cuya
  respuesta se cortó: lo dice incierto, conserva el texto y ofrece revisar la
  conversación (#908, §2.10). No cambia ninguna decisión.

## 11 · Antecedente: qué cambia respecto al 24-11

- **Trece filas pasan a siete.** Terapia deja de ser una decisión: está cerrada.
  Alcance, Dúo, materiales y precios no esperan por ti para avanzar.
- Los recursos de ayuda tienen una fuente común y sólo dicen lo acreditado; lo que
  queda es quién los valida.
- Cuatro de los defectos que salieron al escribir los textos están corregidos; los
  demás siguen en §2.10, cada uno con su impacto y su siguiente acción.
- Los eventos de Sentry son **cinco**, no cuatro, y la cifra del servidor de Web de
  la ficha anterior no tenía respaldo (§2.3).

## 12 · Antecedente: qué cambió el 24-11 respecto al 23-11

- Los trece ajustes y Mi plan pasan de «recomendados» a servidos; la aceptación
  sigue pendiente.
- La ayuda pública y la preparación de Sentry eran trabajo ejecutable y están
  hechas.
- El máximo del ensayo es **uno y total**: antes decía «sin impuestos».
- La filial de OVH se confirma en la cuenta o en el pedido; no se deduce del
  nombre del servidor.
- El disco al 89 % no era crecimiento: era el acumulado del día (§4).
- Se añaden Terapia, las líneas de ayuda, el alcance de salida y los borradores.
- Los textos públicos pasan **antes** del corte, no antes de la apertura.
