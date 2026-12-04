# @psico/types

## 0.16.1

### Patch Changes

- aa0d8d2: Documenta cómo se pagina un hilo de Eco: la primera página de
  `GET /api/eco/threads/:id` son los mensajes más recientes, `cursor` es el más
  antiguo que ya tienes y `hasMore` dice si quedan más antiguos. Sin cambios de
  forma: `EcoThreadResponse` y `ecoApi.getThread` siguen igual.

## 0.16.0

### Minor Changes

- 8f4470e: Eco: qué se puede afirmar de un envío cuando termina. `resultadoDelEnvioEco` lo clasifica en confirmado (llegó `done`), rechazado (un 4xx o una negativa anterior a guardar: `ECO_QUOTA_EXCEEDED`, `ECO_THREAD_NOT_FOUND` o `ECO_PETICION_RECHAZADA`) o incierto (todo lo demás, porque el servidor guarda el mensaje antes del primer marco). `buscarEnvioEco` busca el sobre cifrado exacto en la conversación leída y sólo responde «ausente» con la conversación entera; `ECO_MARGEN_DE_REVISION_MS` es la espera mínima antes de concluirlo. `ecoApi.sendMessage` nombra como `ECO_PETICION_RECHAZADA` el marco de error de texto que Nest escribe cuando la petición falla antes del controlador.

## 0.15.0

### Minor Changes

- 6d4b338: `ECO_MAX_MESSAGE_CHARS`, `ECO_MAX_CIPHERTEXT_B64` y `ecoMessageLength(text)`: los
  límites de tamaño de un mensaje a Eco, en un solo sitio para la API y los clientes.

  El cliente tiene que comprobarlos antes de enviar: en la ruta SSE de Eco, el rechazo
  del servidor por tamaño no llega como un 400 sino como HTTP 200 con un marco de texto
  que el chat no puede leer. `ecoMessageLength` cuenta como el validador de la API —un
  emoji cuenta uno, y un selector de variante no cuenta cuando sigue a otro carácter,
  aunque sí el que sigue a otro selector—, así que el cliente nunca corta un mensaje
  que el servidor aceptaría ni envía uno que rechazaría.

## 0.14.0

### Minor Changes

- bf38195: La baja de una cuenta dice cuándo ocurre, y se puede cancelar.
  - **`UserPrivacySettings.accountDeleteScheduledFor`** — el día en que la cuenta se
    elimina, calculado por el servidor con el número que usa el worker. Web y móvil
    enseñaban el día en que se **pidió**, treinta antes. Es opcional: contra una API
    que no lo manda no se imprime ninguna fecha.
  - **`CancelAccountDeletionResponse`** y **`usersApi.cancelAccountDeletion()`** —
    `POST /user/delete-request/cancel`, sin cuerpo ni contraseña. Idempotente, y con
    409 cuando ya pasaron los treinta días.
  - **`accountDeletionDateLabel`, `accountDeletionNotice`,
    `cancelAccountDeletionErrorCopy`** y sus dos frases — lo que se lee mientras la
    baja está programada, en la zona de la persona e igual en las dos plataformas.

- 8b0d34b: El cambio de correo se retira hasta que el recorrido pueda terminar.
  - **`EMAIL_CHANGE_UNAVAILABLE_CODE` y `EMAIL_CHANGE_UNAVAILABLE_NOTICE`** — el
    código del rechazo y la frase que dicen el servidor, la web y el móvil.
  - El contrato generado documenta la respuesta real de
    `POST /user/email-change-request`: `503` para cualquier cuerpo válido, en lugar
    del `409` que distinguía una dirección con cuenta. La ruta y su cuerpo no
    cambian.

- 259a888: `DATA_EXPORT_SUMMARY`: el alcance de la exportación de datos en una frase.

  Perfil decía en web y en móvil «un ZIP con tu perfil y tu actividad», que no es
  ni el formato ni el contenido. La frase es una sola para las dos pantallas y una
  prueba de la API la compara con el inventario de lo que el archivo trae. El
  formato, el contenido y la descarga no cambian.

- 9b8efe4: El catálogo de ayuda pasa a ser la fuente común de la API, Eco, `/ayuda` y móvil, y
  describe **únicamente lo acreditado** (comprobado el 2026-11-24).

  Cada recurso lleva su evidencia junto al dato —organismo, fuentes primarias, fecha,
  qué acredita y qué no— y un `estado`. Sólo lo `publicado` se sirve. Salen cuatro
  números sin fuente o de otro organismo, y un rótulo que no existe; el registro vive en
  `ayuda-retirados.ts`, que no va en el paquete.

  Superficie nueva: `CrisisSource`, `CrisisDirectory`, `notes` y `source` en `CrisisLine`,
  `directory` en `CrisisResponse`, `country` en el evento `crisis` de Eco,
  `crisisDirectory`, `crisisEmergencyFor`, `crisisCheckedOn`, `recursosDeAyuda` y los
  tipos `EstadoAyuda`, `FuenteAyuda`, `EvidenciaAyuda`, `RecursoAyuda` y
  `CrisisEmergency`. Todo lo añadido al contrato es opcional, y `phone` sigue siendo
  siempre un texto.

  `CRISIS_FALLBACK` deja de exportarse: traía un teléfono. Lo sustituyen
  `crisisDirectory()` y `getCrisisFor()`, que fuera del catálogo responde `lines: []`
  con el directorio en su propio campo.

- 1d92337: `therapyHistoryEntry(hub)` decide si Perfil enseña «Tu historial de terapia» y
  con qué frase. La usan la web y el móvil, para que no puedan separarse: sólo
  aparece si el servidor dice que hay historial, y con la oferta abierta deja de
  decir que no se ofrecen sesiones.
- 5e4db64: La oferta de terapia se publica en el contrato, y hoy está cerrada.
  - **`TherapyOfferAvailability`** y **`TherapyHistoryPresence`** — el hub, la lista
    de sesiones y el detalle de una sesión publican `offer: { open }`, y el hub
    además qué historial tiene la persona. Los clientes leen `offer?.open ?? false`.
  - **`isDemo`** en `TherapistSummary` y `TherapistListItem`: una ficha de
    demostración no tiene un profesional detrás, con la oferta abierta o cerrada.
  - **`avgRating`**, **`reviewsCount`** y **`licenseNumber`** admiten `null`. Una
    ficha de demostración no enseña puntuación, reseñas ni licencia, y antes el
    tipo obligaba a inventar un número.
  - **`THERAPY_OFFER_CLOSED_*`** y **`THERAPY_DEMO_*`** — los dos códigos de rechazo
    y el copy que comparten el servidor, la web y el móvil.

  El cliente generado declara el 503 de las rutas de oferta y el 409 sobre una
  sesión de demostración.

## 0.13.0

### Minor Changes

- d5df5e6: El catálogo de líneas de crisis pasa a vivir aquí.

  Vivía dentro de la API, así que la única forma de que una pantalla enseñara un
  teléfono era pedírselo por red. Ahora es dato puro más un resolutor puro, y la
  página pública de ayuda lo lee sin red: las líneas se ven aunque la API esté
  caída. La API sigue sirviendo `GET /api/terapia/crisis` desde **este** módulo —el
  mismo objeto, el mismo resolutor—, de modo que no hay dos copias que puedan
  separarse.

  Superficie nueva, sin tocar la que había: `getCrisisFor`, `CRISIS_COUNTRIES`,
  `CRISIS_COUNTRY_NAMES`, `CRISIS_DEFAULT_COUNTRY`, `CRISIS_FALLBACK`,
  `isCrisisCountry` y el tipo `CrisisCountry`. `CRISIS_COUNTRY_NAMES` está tipado
  contra el catálogo: añadir un país sin ponerle nombre no compila.

  **Ni un dato cambió.** Países, teléfonos, enlaces, horarios, idiomas, consejos,
  pasos y orden son los mismos, y la respuesta HTTP se compara, país por país, con
  literales capturados antes de mover nada.

- 61d508f: La observabilidad de errores pasa de redactar a reconstruir.

  `@psico/types/observability` (también desde la raíz del paquete) lleva ahora la
  **lista blanca** de lo que puede salir hacia un colector de errores:
  `safeEvent` y `safeEnvelope` rehacen el evento y su sobre desde campos
  enumerados, `guardTransport` envuelve el transporte de cualquier cliente para que
  sólo salgan errores, y `nodeFrames` comprueba cada marco contra los ficheros del
  despliegue. La comparten la API, el worker, los tres procesos de Web y el móvil.

  Se retiran `sanitizeSentryEvent`, `sanitizeBreadcrumb`, `scrubUrl`,
  `redactHeaders` y `REDACTED`. Borraban lo conocido: contra un receptor local, el
  binario anterior mandaba las transacciones enteras, la IP y los argumentos de una
  consulta dentro del mensaje de un error. `SENSITIVE_HEADERS` se conserva para los
  diagnósticos de texto.

  Es una entrada nueva del paquete y no sólo una exportación más: importarla desde
  la raíz arrastraba los catálogos al middleware.

- 8ee866a: Copy compartido que web y móvil decían cada uno a su manera, y de más.
  - **`ECO_PRIVACY_NOTE` y `ECO_PRIVACY_CRISIS_NOTE`** — lo que pasa con lo que se
    le escribe a Eco (ADR 0007 §C): el mensaje se procesa con servicios de IA y se
    guarda cifrado; sus respuestas y los mensajes de crisis, no. Acceso, registro,
    Seguridad, las rejas y el componente de privacidad prometían de Eco la
    protección del diario.
  - **`LECTURA_Y_MAPA_NOTA` y `REFLEXION_Y_MAPA_NOTA`** — leer y escribir cuentan
    en Mi Evolución; al Mapa Emocional sólo entra lo que la persona registra,
    confirma o autoriza.
  - **`insightOrigen`, `INSIGHT_*`, `ECO_IDEAS_TITULO` y `ecoIdeasOrigen`** — de
    dónde salen las sugerencias de Inicio. Las eligen reglas, no un modelo, y
    cuando ninguna se cumple la frase es fija.

## 0.12.0

### Minor Changes

- dbcde43: Ningún respaldo de autoría inventa ya a quién atribuir un libro.

  **`LectorAudioMetadata.artist` pasa de `string` a `string | null`.** Es un
  cambio que obliga al consumidor: el audio del lector atribuía el capítulo a la
  **plataforma** cuando el libro no tenía autoría registrada, y un libro sin
  autor es un estado legítimo desde la reparación de autoría —retirar un nombre
  sin fuente no inventa quién escribió la obra—. Los clientes pintan el subtítulo
  solo cuando falta, sin separador colgando. Va en `minor` porque en 0.x un
  `major` saltaría a 1.0.0 y diría algo que no es; el cambio **sí** exige
  manejarlo.

  **`AUTHORSHIP_UNCONFIRMED` nuevo** — «Autoría por confirmar», para los campos
  que van solos en su línea (la ficha de un libro, un _byline_), donde una línea
  vacía no explica nada. Onboarding ya decía esa frase a mano y ahora la lee de
  aquí; el _byline_ de Inicio, que firmaba los libros sin autor como «Psicología
  Educativa», también.

  La regla, que el trinquete de `apps/api/src/books/authorship-fallback.spec.ts`
  sostiene: ausencia cuando el campo se compone con otro, marcador declarado
  cuando va solo, y nunca un nombre que ninguna fuente sustente.

- 9a087b7: Tres datos que estaban repetidos pasan a tener una sola fuente, y el cliente
  se regenera contra el contrato que resulta.

  **`password-policy`** — había cuatro mínimos para la misma pregunta (8 en
  registro, 8 en restablecer, 8 en cambio, 10 en recifrado). Ahora uno, de 15
  caracteres, sin reglas de composición. El tope se mide en **bytes**, no en
  caracteres, que es donde bcrypt trunca: cuarenta «ñ» son 40 caracteres y 80
  bytes, pasaban la validación, y el verificador se quedaba callado con los
  primeros 72. Donde más importaba era el recifrado, porque la misma contraseña
  alimenta bcrypt (72 bytes) y Argon2id (sin tope), así que una más larga habría
  derivado la clave del diario de la cadena entera y el hash de acceso sólo de
  su prefijo. Las contraseñas existentes siguen entrando: la política no se
  consulta al verificar.

  **`data-export-scope`** — lo que la exportación trae y lo que no, en palabras
  que una persona entienda, atado por una prueba al inventario real de modelos.

  **`brand`** — el nombre del producto. Eco se presentaba con el anterior, y el
  armazón de los correos lo llevaba en cabecera, título y pie, incluido el de
  restablecimiento de contraseña.

  En `@psico/api-client`, `generated.ts` pierde los `minLength`/`maxLength` de
  los cuatro campos de contraseña, porque la validación dejó de ser declarativa,
  y sus descripciones dejan de anunciar límites que ya no rigen.

## 0.11.0

### Minor Changes

- acc056e: Experience: continuidad histórica y aprobación editorial comprobable.

  `@psico/types` suma tres formas, todas aditivas y opcionales:
  `ChapterExperiencePublicView.startable` —si un pin admite recorridos nuevos,
  que es una pregunta distinta de si está publicado—,
  `ExperiencePublicationVerdict` y `AdminExperienceDraft.publication`, que
  llevan a la interfaz el mismo veredicto editorial que aplica el servidor.

  `@psico/api-client` suma `experienceApi.getOwnByPin`: la experiencia que esta
  persona ya empezó, por identidad exacta, para que retirar una de la oferta
  deje de quitarle el camino a quien ya tiene un recorrido en ella. Autoriza la
  propiedad, comprobada en el servidor; sin sesión propia responde 404.

  Nada de esto cambia una firma existente: un consumidor anterior compila igual
  y lee los campos nuevos como ausentes, que es como debe leerlos.

- c7295cd: CC-7.R1 — Guide V1 server-owned pilot rollout gate. Adds
  `GuideAvailabilityResponse` and the `GUIDE_UNAVAILABLE` error code to
  `@psico/types`, and a `guideApi.getGuideAvailability()` client for the new
  opaque `GET /api/guide/availability` endpoint.
- 1205408: Círculos · adult groups of three to six, on the engine the Dúo already runs.

  `@psico/types` gains the `GROUP_ADULT` audience, participant RANGES rather than
  a single number (`circleAllowedSizes`, `circleSizeIsAllowed`), and the published
  `grupo-lo-que-nos-ayuda@1` template. `CircleActivityView.revealed` carries every
  other seat's snapshot under a stable positional label
  (`CircleRevealedParticipant`); `revealed.counterpart` remains, and is present
  only when there IS one other seat. `CircleInvitationPreview` gains
  `participants`, so somebody deciding whether to accept is told how many people
  will read what they write.

  The API contract for creating an activity takes `invitationTokens` — one 256-bit
  secret per seat that is not the organiser's — and an optional `size`. The
  regenerated client follows.

- 43c1423: Círculos publishes its first approved activity.

  `PRODUCTION_CIRCLE_TEMPLATES` carried nothing while no copy had been approved.
  It now carries exactly one template — «Lo que me ayuda cuando estoy así»,
  `duo-lo-que-me-ayuda@1` — with its approved text, its six exclusion conditions
  and its pin to `eec-c1-cuerpo-antes-que-mente@1`.

  The validator, the participant rules and the privacy posture are unchanged: two
  adults, `ALL_CONFIRMED` reveal, a way not to share, and a private gate that
  `REINFORCED` makes mandatory.

- 156fa55: Círculos gains three things and loses one blind spot.

  `CircleActivityDefinition` grows four optional presentation fields —
  `intro`, `topics`, and per-field `optional` and `help` — validated with limits
  and rejecting extra keys. Definitions written before them stay valid unchanged.

  `duo-lo-que-me-ayuda@2` is the published template: three questions instead of
  two, the first asking for a situation rather than a feeling and optional, and
  two pieces of prepared editorial help per question. `ecoMode` stays `NONE` —
  static text is not a model with an opinion.

  @1 moves to `ARCHIVED` in the same change rather than staying beside it.
  Publishing a version is a succession: a link carries a key and no version, so
  exactly one version of a key may be `PUBLISHED` at a time. Archiving withdraws
  @1 from everything that offers a template while `getExact` keeps resolving it,
  so the activities pinned to it keep the wording their participants agreed to.

  `circles-feedback.ts` carries the closed vocabulary of the optional question
  asked after an activity: seven topic keys, three usefulness answers, and the
  versioned notice somebody agrees to. There is no free-text option anywhere in
  it.

  And `observability-redaction.ts` is one shared Sentry redactor for the API and
  the Web's three runtimes, so the list of credential headers cannot drift
  between four copies of it.

- df0527a: CMS V1 (#637): chapter experience definitions can now live in the database.

  `@psico/types` gains the back-office view shapes (`AdminChapterExperiences`,
  `AdminExperienceRow`, `AdminExperienceDraft`); the generated client picks up the
  ADMIN-only endpoints that create, save and publish them. The runtime read
  contract is unchanged — `ChapterExperienceDefinition` is still exactly what the
  Player consumes, which is why the editor can store it verbatim.

- c07d1cf: Chapter illustrations get a shared contract. `imageBlockInfo` reads an IMAGE
  block's metadata the same way in the web reader, the mobile reader and the
  Content Studio preview, and refuses an image without alt text rather than
  rendering one a screen reader cannot describe. The generated client gains the
  two Content Studio upload endpoints — a book's catalog cover and a chapter's
  illustration bytes.
- b96cb9f: Experience Player V2 — the presentation contract (ADR 0021) and server-owned
  session recovery.

  Adds `ExperienceSceneKind` (twelve ordered panels) alongside the four
  `GuideStepKind` values, which are unchanged. A scene may bind to at most one
  pinned Guide step; six of the twelve kinds can never bind at all, so a summary
  or an intro is structurally incapable of moving somebody's record.

  Also adds `ChapterExperienceDefinition`, `ExperiencePin` and the
  scene/step binding matrix as data.

  Adds `RecoverableGuideSessionResponse` and
  `guideApi.getRecoverableSession({ guideKey, guideVersion })` — the read that
  lets a reader pick a journey back up on another device. The answer is derived
  from the accepted-step ledger rather than from anything a client stored, and
  "not recoverable" is one indistinguishable answer for every situation that
  produces it, so the read cannot be used to learn about sessions that are not
  the caller's.

- 50752c5: Add the contextual Guide discovery response and its client method.

  `GuideDiscoveryResponse` is a closed union: the unavailable arm carries no pin,
  so a negative answer cannot be mined for a guide key. `getGuideDiscovery`
  validates the slug and chapter order before building the route and never emits
  a request for malformed input.

  Additive: no existing Guide type or command changes.

### Patch Changes

- d232f06: Add the Parejas que perduran chapter concept to the shared catalog.

  One curated entry (`pqp-c1-contacto-sostenido`) so the demo Guide's targets can
  be materialized in an already-bootstrapped book. Keyed by platform chapter order
  2 — the book's chapter 1 sits there because the ingest manifest gave order 1 to
  the preface.

  Additive: no existing key, label or shape changes.

## 0.10.0

### Minor Changes

- 0b515b3: Sprint S53 — Notificaciones conscientes del huso horario.

  **`@psico/types`:**
  - New `UpdateTimezoneRequest { timezone: string }` — payload del nuevo endpoint
    `PATCH /api/user/timezone`.
  - `UserProfileSummary` extendido con `timezone: string | null` — null = el
    cliente aún no ha hecho probe; los crons de notificaciones fallback a UTC
    hasta que se setea.

  **`@psico/api-client`:**
  - New `usersApi.updateTimezone({ timezone })` — idempotente, auto-llamado
    por web y mobile post-login con
    `Intl.DateTimeFormat().resolvedOptions().timeZone`.
  - `generated.ts` regenerado desde el OpenAPI spec: 96.1 KB → 101.0 KB con
    el path `/api/user/timezone` añadido.

  **Backend impact (no shape changes, behavioral):**
  - `WeeklyDigestProcessor` y `InactiveNudgeProcessor` ahora corren hourly UTC
    (era Mon 07:00 y daily 18:00) y filtran per-user por su local hour/weekday
    via `Intl.DateTimeFormat`. Users en LATAM ya no reciben el digest a las
    2 am local.
  - Backward compat: users con `timezone === null` (legacy + pre-S53) fallback
    a UTC, preservando comportamiento S44.

## 0.9.0

### Minor Changes

- 642d6e1: Plan v2 foundation + Fase 1 core (Sprints 0.A through S4)

  ## `@psico/types` — 0.7.0 → 0.8.0

  Added types for new feature surfaces:
  - **Users** (Sesión 9): `UserMeResponse`, `UserStats`, `AchievementProgress`, `UserPreferences`, `UserReaderPreferences`, `UserNotificationSettings`, `UserPrivacySettings`, `UpdateProfileRequest`, `PasswordChangeRequest`, `DeleteAccountRequest`, `EmailChangeRequestPayload`, `AvatarUploadResponse`, and 14 more.
  - **Onboarding** (Sprint S4): `OnboardingIntro`, `OnboardingMotivo`, `OnboardingMood`, `OnboardingTourStep`, `OnboardingVoicePreference`, `OnboardingStep1Request`, `OnboardingStep2Request`, `OnboardingStep3Request`, `OnboardingBookRecommendation`, `OnboardingRecommendationResponse`, `OnboardingCompleteRequest`, `OnboardingCompleteResponse`, `OnboardingTourCompleteRequest`, `OnboardingStepResponse`.

  All additions — no breaking changes to existing exports.

  ## `@psico/api-client` — 0.0.6 → 0.1.0

  Pipeline change: `generated.ts` is now auto-emitted from `apps/api/openapi.json` via `openapi-typescript`.
  - New file: `src/generated.ts` (auto-generated, 44.9 KB at the time of this release).
  - New script: `pnpm generate` writes the file; `pnpm generate:check` is used by CI to block PRs with back↔client drift.
  - New CI workflow `.github/workflows/openapi-diff.yml` enforces the contract.
  - Re-exports `paths`, `components`, `operations` from `generated.ts` at the package root.
  - All existing exports (`apiClient`, `authApi`, `contentApi`, `subscriptionApi`, `ApiError`) preserved with identical signatures.

  Why this is a `minor` and not `major` despite the pipeline change: the public API of `@psico/api-client` (the functions consumers call) didn't change. The new exports are additive. Existing consumers continue to work.

  ADRs introduced in this release:
  - [0006 — Global API prefix + URI versioning](../docs/adr/0006-global-prefix-uri-versioning.md)
  - [0007 — E2E encryption Diario/Eco](../docs/adr/0007-e2e-encryption-diario-eco.md) (anticipated, applies in S6/S9)
  - [0008 — Rate limiting + Idempotency + OpenAPI codegen](../docs/adr/0008-rate-limiting-idempotency-openapi-codegen.md)
  - [0009 — OAuth via Google ID token verification](../docs/adr/0009-oauth-with-google-id-token.md)
  - [0010 — BullMQ worker: same codebase, separate Railway service](../docs/adr/0010-bullmq-worker-same-codebase-separate-service.md)

- 0f5774a: Sprint S10 — AIModule conversacional (Eco).

  Six new endpoints close the conversational AI surface per
  docs/design/handoff/08-eco.md. Hybrid E2E encryption, SSE streaming,
  two-layer crisis detection, plan-aware quota enforcement.

  **Backend (`@psico/api`):**
  - `GET /api/eco/caps` — Eco persona (name, voice, capabilities).
  - `GET /api/eco/threads` — sidebar rail (last 50 threads).
  - `POST /api/eco/threads` — create a new thread.
  - `GET /api/eco/threads/:id?cursor=` — paginated thread view.
  - `DELETE /api/eco/threads/:id` — delete thread + cascaded messages.
  - `POST /api/eco/messages` — SSE-streamed reply. 30 req/min/user throttle.
  - `POST /api/eco/messages/:id/report` — flag a bad answer.

  Schema: `EcoThread`, `EcoMessage` (with `kind` enum: USER/ASSISTANT/CRISIS/
  SUGGESTION), `EcoMessageReport`. Backward-compat: legacy `Conversation` and
  `/ai/chat` endpoint untouched.

  **Crisis detection (two layers):**
  - Layer 1 (regex, pre-LLM): `isCrisisText()` matches unambiguous signals
    (`suicid`, `quitarme la vida`, `no quiero vivir`, English fallbacks).
    Accent-insensitive.
  - Layer 2 (LLM sentinel): system prompt instructs the model to respond
    only with `[CRISIS]` if it detects risk signals the regex missed.

  Both paths persist a `kind=CRISIS` message + emit a `crisis` SSE event
  with the Línea 1800-4-SALUD hotline.

  **Quotas (`PLAN_QUOTAS.eco`):**
  - FREE: 10 user messages per UTC day.
  - PRO/ANNUAL: 200 messages per billing period.
  - B2B: unlimited.

  Wires the last counter of `/api/subscriptions/usage` — every counter
  now reports real data. `DailyUsageProcessor` populates
  `BillingUsageDay.ecoMessages` nightly.

  **`@psico/types`:**
  - `EcoMessageKind`, `EcoMessageReportReason`, `EcoPersona`,
    `EcoThreadRailItem`, `EcoThreadListResponse`, `EcoThreadCreatedResponse`,
    `EcoMessage`, `EcoThreadResponse`, `EcoSendMessageRequest`,
    `EcoSseEvent` (union), `EcoReportMessageRequest`.

  **`@psico/api-client`:**
  - `ecoApi` with `getCaps`, `listThreads`, `createThread`, `getThread`,
    `deleteThread`, `sendMessage` (SSE consumer via fetch + reader),
    `reportMessage`.
  - `generated.ts` regenerated (67.0 KB → 72.2 KB).

- Sprint S10 (Sesión 35) — PatronesModule (Pro-gated diary analytics).

  **`@psico/types`** — 14 new shapes:
  - `PatronesPeriod` — union `"30d" | "90d" | "1y"`.
  - `PatronesPeriodDescriptor` — `{ from, to, label }`.
  - `PatronesMoodMapDay` — heatmap cell with `date`, `moodId`, `swatch`.
  - `PatronesHourMoodBucket` — `{ hour, moodCounts: Record<string, number> }`.
  - `PatronesWeeklySummary` — `{ weekStart, headline, narrative, entriesUsed, generatedAt }`.
  - `PatronesResponse` — soft-lock for FREE (`tier: "free"`, `locked: true`) or full Pro view.
  - `PatronesShareWithTherapistResponse` — `{ ok, status }` (stub until v2).

  **`@psico/api-client`** — new `patronesApi`:
  - `getPatrones(period)` — agreggated analytics.
  - `regenerateWeeklySummary()` — POST, returns the new summary or 422 NOT_ENOUGH_ENTRIES.
  - `shareWithTherapist()` — stub.

  Generated client regenerated.

  Privacy invariant: server reads only `DiaryEntry.mood` + `createdAt` + `tags` (plaintext metadata). Body cipher is never decrypted.

- e3f735b: Sprint S11 — BillingModule + GET /api/plan + GET /api/billing/return.

  Renames the subscription surface to `/api/billing/*` per design 09-plan.md.
  The legacy `/api/subscriptions/*` keeps serving the same handlers with
  `Deprecation: true` + `Sunset: 2026-08-31` headers for the 90-day window
  declared in ADR 0006.

  **New endpoints**
  - `GET /api/plan` — envolvente that returns subscription + usage + invoices
    - plans catalog + tier in a single request. Replaces the 4 parallel
      fetches the Mi Plan screen used to issue.
  - `GET /api/billing/return?session_id=` — Stripe Checkout success callback.
    Reads the session directly so the success page can render without polling
    `/api/billing/me` and racing the webhook.
  - `PATCH /api/billing/subscription` — consolidated cancel/reactivate
    (switch-plan reserved, returns 501 until a follow-up sprint wires Stripe
    proration).

  **Client**
  - `billingApi` in `@psico/api-client` is the new canonical client. Includes
    `getPlan()`, `getReturn(sessionId)`, `patchSubscription({action})` plus
    all the Sprint S7 methods under the new path prefix.
  - `subscriptionApi` becomes a `@deprecated` re-export.

  **Frontend**
  - Web `/dashboard/plan` and mobile `(tabs)/plan` migrate to
    `billingApi.getPlan()` (1 fetch instead of 4).

  Decisions documented in `docs/informes/sprint-s11-billing-cleanup.md`.

- 98f461b: Sprint S4-front — Onboarding UI (web + mobile) consuming the 11 endpoints
  from Sesión 16 backend.

  **Backend (minimal change)**
  - `UserMeResponse` exposes new `onboardingState: { completedAt, skippedAt,
tourCompletedAt } | null` so the front can gate without an extra fetch.
    No DB migration — `OnboardingState` model already existed.

  **Client**
  - `onboardingApi` in `@psico/api-client`: all 11 methods (getIntro/skip/
    motivos/step1/moods/step2/step3/recommendation/complete/tour/tourComplete).

  **Web (`apps/web`)**
  - New route group `/onboarding` with 5 pages (welcome, motivos, mood,
    perfil, recomendación). Server Components prefetch catalogs; Client
    Components own form state and submit via Server Actions in
    `actions/onboarding.ts`.
  - `dashboard/layout.tsx` redirects to `/onboarding` when neither
    `completedAt` nor `skippedAt` are set.
  - `onboarding/layout.tsx` does the reverse: redirect to `/dashboard` if
    the user already finished onboarding.
  - `OnboardingShell` shows progress dots + Skip button + brand mark.

  **Mobile (`apps/mobile`)**
  - `app/onboarding.tsx` — single screen with a `step: 0|1|2|3|4` state
    machine (justified trade-off vs. 5-screen stack; details in bitácora).
  - `(tabs)/_layout.tsx` fetches `/user/me` on mount and `<Redirect>`s to
    `/onboarding` if pending. Loading spinner during the fetch so the
    tabbar never flashes before the decision is made.

  **Deferred to a future sprint**
  - Tour overlay (backend ready; UI requires tooltip lib decision).
  - Transition animations between steps.

  Decisions documented in `docs/informes/sprint-s4-front-onboarding.md`.

- Sprint S42 (Sesión 42) — Pulso v2 admin reports inbox.

  **`@psico/types`** — 4 new shapes for the admin back-office:
  - `PulsoReportReason` — union of the 5 report categories
    (`HALLUCINATION`, `OFF_TONE`, `SENSITIVE_CONTENT`, `CRISIS_MISHANDLED`,
    `OTHER`).
  - `PulsoReportRow` — shape used by the admin reports table. Includes
    `userId`, `messageId`, `threadId`, `messageKind`, and the trimmed
    `assistantTextSnippet`.
  - `PulsoReportListResponse` — paginated `{ items, nextCursor, hasMore }`.
  - `PulsoReportSummary` — `{ total, byReason }` for chip counters.

  **`@psico/api-client`** — new `pulsoApi`:
  - `getEcoSummary()` — counts grouped by reason.
  - `listEcoReports({ reason?, limit?, cursor? })` — paginated list.

  ADMIN-only at the server. The frontend gates the route additionally
  via `getSessionUser().role === "ADMIN"`.

  Privacy invariant FUERTE: the response NEVER contains the USER message
  ciphertext or nonce — only the assistant text (LLM plaintext) is
  exposed, trimmed to 240 chars.

- Sprint S43 (Sesión 43) — Push notifications infrastructure (device tokens + Expo).

  **`@psico/types`** — 3 new shapes:
  - `DevicePlatform` — union `"EXPO" | "WEB"`. WEB is reserved at this point;
    S47 will activate it.
  - `DeviceTokenRegistration` — `{ platform, token, deviceLabel? }` body
    for the POST.
  - `RegisteredDeviceResponse` — `{ id }`.

  **`@psico/api-client`** — new `notificationsApi`:
  - `registerDevice(body)` — idempotent on `token`.
  - `unregisterDevice(id)` — revocation.

  Schema additions (in DB, not in `@psico/types`): `DeviceToken { id, userId,
platform, token @unique, deviceLabel?, createdAt, lastSeenAt }`, plus
  `User.lastNudgedAt`.

  Privacy: `lastSeenAt` is bumped on every register so the server can prune
  stale tokens. The token itself is opaque (Expo's `ExponentPushToken[...]`).

- Sprints S48–S51 (Sesiones 48–51) — Pulso v2 admin analytics (Overview +
  Resolution + Time series + Cohorts).

  This changeset bundles the four Pulso v2 sprints that mutated the shared
  types and client surface in series.

  **S48 — Overview KPIs** (`GET /api/pulso/overview`, cached 5min):
  - `PulsoOverviewPeriod` — `{ from, to }` UTC ISO dates.
  - `PulsoOverviewUsersBlock` — `{ total, newToday, newThisWeek, newThisMonth }`.
  - `PulsoOverviewEngagementBlock` — `{ dau, wau, mau }` (rolling windows).
  - `PulsoOverviewContentBlock` — `{ diaryEntriesThisWeek, ecoMessagesThisWeek,
ecoCrisisThisWeek, voiceMinutesThisWeek, readingSessionsThisWeek }`.
  - `PulsoOverviewBusinessBlock` — `{ paidUsers, reportsBacklog }`.
  - `PulsoOverviewResponse` — top-level aggregator.

  **S49 — Reports resolution flow** (`POST /:id/resolve` + `/unresolve`,
  `?status=open|resolved|all` filter):
  - `PulsoReportRow` extended with `resolvedAt`, `resolvedBy`, `resolutionNote`.
  - `PulsoReportStatus = "open" | "resolved" | "all"`.
  - `PulsoMarkResolvedRequest { note?: string }`.

  **S50 — Time series + sparklines** (extends `getOverview` response):
  - `PulsoOverviewSeries` — 7 metrics × `number[]` (windowDays = 30).
  - `PulsoOverviewDeltas` — 5 metrics × `number | null` (last-7 vs prev-7 %).
  - `PulsoOverviewResponse` extended with `series` + `deltas`.

  **S51 — Cohort retention triangle** (`GET /api/pulso/cohorts`):
  - `PulsoCohortCell { weekOffset, activeUsers, pct }`.
  - `PulsoCohortRow { cohortWeek, cohortSize, cells }`.
  - `PulsoCohortRetentionResponse { generatedAt, rows, maxWeekOffset }`.

  **`@psico/api-client`** — new methods on `pulsoApi`:
  - `getOverview()` (S48).
  - `getEcoSummary(status?)` updated to take optional status filter (S49).
  - `listEcoReports({ ..., status })` updated (S49).
  - `markResolved(id, body)` / `markUnresolved(id)` (S49).
  - `getCohorts()` (S51).

  Privacy invariant FUERTE preserved: all four Pulso v2 responses contain
  ONLY aggregate integer counts and percentages. No `userId`/`email`/`IP`/
  content snippet appears in any response. The cohort retention processor
  handles `Set<userId>` in RAM during compute; IDs never reach Postgres
  columns.

  Generated client regenerated to 96.1 KB.

- 2556539: Sprint S5 — BooksModule expandido + HomeModule.

  `@psico/types`:
  - Books catalog: `BookCategory`, `BookAuthorSummary`, `BookAuthorDetail`,
    `BookListItem`, `BookListResponse`, `Pagination`, `BookRecosResponse`,
    `BookCategoriesResponse`, `BookAuthorsResponse`, `BookToggleResponse`.
  - Book detail: `BookDetail`, `BookDetailResponse`, `ChapterListItem`,
    `BookRating`, `BookRatingBreakdown`, `BookReviewSummary`,
    `BookReviewsResponse`, `CreateBookReviewRequest`,
    `CreateBookReviewResponse`, `StartBookResponse`,
    `BookUserProgressSummary`.
  - Home dashboard: `HomeResponse`, `HomeUser`, `HomeGreeting`,
    `HomeContinueBook`, `HomeEcoMoment`, `HomeReco`, `HomeStats`,
    `HomeReflectionPrompt`, `HomeShortcut`, `UpdateUserMoodRequest`,
    `UpdateUserMoodResponse`, `DismissReflectionPromptResponse`.
  - Enums: `CoverToken`, `BookListSort`, `BookListView`, `RecoKind`,
    `ShortcutId`.

  `@psico/api-client`:
  - New `booksApi` with 10 methods covering list, recos, categories,
    authors, detail, reviews list/create, favorite/bookmark toggles, and
    start-book.
  - Legacy `contentApi` kept as deprecated thin shim — now returns
    `BookListResponse`/`BookDetailResponse` shape against the new `/books`
    routes.
  - `generated.ts` regenerated from the new OpenAPI surface (30.8 KB → 53.0 KB).

- 4b5771c: Sprint S6-crypto — End-to-end encryption en producción.

  `@psico/types`:
  - `AuthUser.cryptoSalt: string | null` added — base64url Argon2id salt
    returned at register / login / refresh / oauth.
  - `UserMeResponse.cryptoSalt: string | null` added — same value, returned
    from GET /api/user/me so web Server Components can hydrate without an
    extra round-trip.

  `@psico/api-client`:
  - `generated.ts` regenerated to include the new `cryptoSalt` field in 4
    endpoints. No new methods; the client surface is unchanged.

  New package: `@psico/crypto` v0.1.0 (private):
  - Pure JS Argon2id + HKDF-SHA256 + XChaCha20-Poly1305 (via @noble/hashes
    and @noble/ciphers).
  - Powers the Diary E2E encryption client-side in web + mobile.
  - See docs/informes/sprint-s6-crypto.md and ADR 0007 for the contract.

- 1dd2405: Sprint S6 — DiarioModule with E2E encryption.

  `@psico/types`:
  - Diary wire format: `DiaryEntryKind`, `DiaryEntrySummary`, `DiaryEntryDetail`,
    `DiaryListResponse`, `DiaryDetailResponse`, `DiaryMoodMap`, `DiaryTagCount`,
    `CreateDiaryEntryRequest`, `UpdateDiaryEntryRequest`,
    `CreateDiaryEntryResponse`, `DeleteDiaryEntryResponse`,
    `DiaryPromptOfTheDay`, `ShareDiaryEntryRequest`, `ShareDiaryEntryResponse`.

  `@psico/api-client`:
  - New `diarioApi` with 7 methods (list, getDetail, create, update, remove,
    getPromptOfTheDay, share). Ciphertext and nonce pass through unchanged.
  - `apiClient.delete<T>()` added — symmetric with get/post/patch.
  - `generated.ts` regenerated from the new OpenAPI surface (53 KB → 58 KB).

- 8a9fbfa: Sprint S6 — LectorModule (reader backend complete).

  **New endpoints (9):**
  - `GET /api/lector/:bookId/:chapterOrder` — envolvente returning
    book + chapter + blocks + lessons + highlights + annotations +
    session + reader preferences in a single request.
  - `GET /api/lector/:bookId/:chapterOrder/audio` — Pro-gated signed URL +
    transcript.
  - `PATCH /api/lector/session` — heartbeat (cada 5 s) que actualiza
    `progressPct`, `timeSpentSec`, `lastBlockId`. Capa delta a 60 s y
    jamás decrementa progress.
  - `POST /api/lector/:bookId/:chapterOrder/complete` — marca el capítulo
    completo en transacción atómica (ReadingSession + UserProgress).
  - `POST /api/highlights` · `DELETE /api/highlights/:id` — subrayados con
    YELLOW/BLUE/PINK + nota opcional.
  - `POST /api/annotations` · `PATCH /api/annotations/:id` ·
    `DELETE /api/annotations/:id` — notas plaintext ancladas a block.

  **Schema (4 modelos):** `ChapterBlock`, `Highlight`, `Annotation`,
  `ReadingSession`. Migración additive — no toca tablas existentes.

  **Client:** `lectorApi`, `highlightsApi`, `annotationsApi` exported.

  **Seed:** 30 ChapterBlocks reales (5 capítulos × 6 blocks) para los
  2 libros ancla — el reader del front va a tener data desde día uno.

  Decisions documented in `docs/informes/sprint-s6-lector.md`.

- 70a7911: Sprint S7 — SubscriptionModule completo.

  Four new endpoints close the billing surface per docs/design/handoff/09-plan.md.

  **Backend (`@psico/api`):**
  - `GET /api/subscriptions/usage` — single aggregator: books completed, eco
    messages, voice minutes, diary entries, plus per-plan quotas. Cached in
    Redis for 5 minutes.
  - `GET /api/subscriptions/invoices?limit=N` — passthrough to `stripe.invoices.list`.
  - `POST /api/subscriptions/cancel` — Stripe `cancel_at_period_end=true` +
    local mirror + busts the usage cache.
  - `POST /api/subscriptions/reactivate` — idempotent, reverts the cancel.
  - Schema: new `BillingUsageDay` rollup table, populated nightly at 02:00
    UTC by the new BullMQ `daily-usage` queue. Read by Pulso admin (v2), not
    by the live `/usage` endpoint.
  - `IPaymentProvider` interface gains three required methods (`listInvoices`,
    `cancelAtPeriodEnd`, `reactivate`); StripeProvider implements them,
    PayphoneProvider stubs them.

  **`@psico/types`:**
  - `UsageResponse` + sub-shapes (`UsagePeriod`, `UsageBooks`, `UsageEco`,
    `UsageVoice`, `UsageDiary`).
  - `InvoiceSummary`, `InvoiceListResponse`, `InvoiceStatus`.
  - `CancelSubscriptionRequest`, `CancelSubscriptionResponse`,
    `ReactivateSubscriptionResponse`.

  **`@psico/api-client`:**
  - `subscriptionApi.createPortalSession`, `.getUsage`, `.listInvoices`,
    `.cancel`, `.reactivate`.
  - `generated.ts` regenerated from the updated OpenAPI spec (62.1 KB → 65.5 KB).

  **Quotas (default):**

  | Plan       | Eco msgs  | Voice mins | Diary entries |
  | ---------- | --------- | ---------- | ------------- |
  | FREE       | 20        | 0          | unlimited     |
  | PRO/ANNUAL | 200       | 120        | unlimited     |
  | B2B        | unlimited | unlimited  | unlimited     |

  `null` means unlimited. Enforcement lives in the feature modules; this
  sprint only exposes the caps.

  Eco/Voice counters return 0 until AIModule conversational (S10) and
  VoiceModule (S8) land — the response shape is stable from day 1.

- f7f285c: Sprint S8 — VoiceModule.

  Two new endpoints close the voice transcription surface per
  docs/design/handoff/07-voz.md. Pro-tier only. Audio is NEVER stored.

  **Backend (`@psico/api`):**
  - `POST /api/voz/transcribe` — multipart audio → transcript. Pre-flight
    quota gate (403 VOICE_REQUIRES_PRO for FREE, 402 VOICE_QUOTA_EXCEEDED
    when over the 120 min/period cap). 10 req/min/user throttle.
  - `POST /api/voz/usage` — optional client/server reconciliation.

  Schema: new `VoiceTranscription` audit table (userId, durationSec,
  language, provider, createdAt). No audio buffer, no waveform, no IP.

  Provider strategy (analog to PaymentPool):
  - `IVoiceProvider` interface.
  - `WhisperProvider` (OpenAI, default) — POST multipart, normalises language.
  - `DeepgramProvider` — POST binary to `/v1/listen?model=nova-3`.
  - `VOICE_PROVIDER` env selects (`whisper` | `deepgram`).
  - Env superRefine requires the active provider's API key at boot.

  Wire-up with S7:
  - `UsageService.voice.minutesThisPeriod` now reports `SUM(durationSec)/60`
    rounded to 0.1 min (was hardcoded 0).
  - `DailyUsageProcessor` (nightly BullMQ) populates
    `BillingUsageDay.voiceMinutes`.

  **`@psico/types`:**
  - `VoiceProvider` ("whisper" | "deepgram").
  - `VoiceTranscribeResponse`, `VoiceUsageReportRequest`,
    `VoiceUsageReportResponse`.

  **`@psico/api-client`:**
  - `voiceApi.transcribe(blob, { language })` + `voiceApi.reportUsage()`.
  - New `apiClient.postFormData<T>(path, FormData)` — skips JSON-stringify
    and lets the browser set the multipart boundary.
  - `generated.ts` regenerated (65.5 KB → 67.0 KB).

- 298ed0c: Sprint seed-and-password-rekey — Backup UI + atomic password rotation.

  Closes the two flows deferred from S6-crypto-polish: showing the BIP39 seed
  phrase as a one-time backup, recovering access from that phrase, and
  rotating the user's password while re-encrypting every diary entry without
  plaintext ever leaving the device.

  **Backend (`@psico/api`):**
  - `POST /api/user/crypto-seed-acknowledged` — idempotent, marks
    `User.cryptoSeedShownAt`.
  - `POST /api/user/password-change-with-rekey` — atomic transaction:
    bcrypt(newPassword), update `passwordHash` + `cryptoSalt`, UPDATE every
    `DiaryEntry` with the client-supplied re-encrypted cipher/nonce, revoke
    every active refresh token.
  - `GET /api/diario/entries/raw-ciphers` — lean fetch (no related-search,
    no tags) used exclusively by the rekey flow to avoid N detail calls.
  - Schema: `User.cryptoSeedShownAt: DateTime?` + migration.
  - DTOs cap `ArrayMaxSize(500)` per rekey, base64url validation for
    cipher/nonce, `NEW_PASSWORD_MIN=10`.

  **`@psico/types`:**
  - `UserMeResponse.cryptoSeedShownAt` (Date | null).
  - New: `CryptoSeedAcknowledgedResponse`, `RekeyedDiaryEntry`,
    `PasswordChangeWithRekeyRequest`, `PasswordChangeWithRekeyResponse`,
    `DiaryRawCipherEntry`, `DiaryRawCiphersResponse`.

  **`@psico/api-client`:**
  - `diarioApi.listRawCiphers()`.
  - `generated.ts` regenerated from updated OpenAPI spec (58 KB → 62.1 KB).

  **`@psico/crypto`:**
  - Re-exports `randomBytes` from `@noble/ciphers/webcrypto` so app code can
    generate fresh salts without a direct dependency on `@noble/ciphers`.

  **Web (`@psico/web`):**
  - `SeedPhraseModal` post-unlock first-time, with 3-of-24 confirm step.
  - `UnlockGate` gains a "seed phrase recovery" mode that bypasses Argon2id.
  - New `/dashboard/security` route with `ChangePasswordCard` running the
    full rekey phase machine client-side.
  - `DiaryKeyProvider` hoisted to `/dashboard/layout.tsx` so unlock state
    survives navigation between Diario and Security; the context now exposes
    `masterKey` + `adoptMasterKey` alongside the subkey.

  **Mobile (`@psico/mobile`):**
  - `SeedPhraseModal` (RN `Modal`), `UnlockGate` seed-mode, and
    `(tabs)/security.tsx` mirror the web flow.
  - `DiaryKeyProvider` hoisted to `(tabs)/_layout.tsx`. masterKey is
    RAM-only on mobile (only the subkey is persisted in SecureStore).

## 0.8.0

### Minor Changes

- 125d222: Add AI module types: ContentChunk, Conversation, ConversationMessage, ChatRequest, ChatResponse, IngestResponse
- 125d222: feat(types): add Subscription, SubscriptionStatus, PlanInfo and billing types (v0.3.0)

  New exports:
  - `SubscriptionStatus` — union type for subscription lifecycle states
  - `BillingInterval` — PRO_MONTHLY | PRO_YEARLY | B2B
  - `Subscription` — subscription domain entity
  - `PlanInfo` / `PlanPrice` — plan catalog response shapes
  - `CheckoutSessionResponse` / `PortalSessionResponse` — Stripe session URL responses

## 0.7.0

### Minor Changes

- e391519: Add AI module types: ContentChunk, Conversation, ConversationMessage, ChatRequest, ChatResponse, IngestResponse
- e391519: feat(types): add Subscription, SubscriptionStatus, PlanInfo and billing types (v0.3.0)

  New exports:
  - `SubscriptionStatus` — union type for subscription lifecycle states
  - `BillingInterval` — PRO_MONTHLY | PRO_YEARLY | B2B
  - `Subscription` — subscription domain entity
  - `PlanInfo` / `PlanPrice` — plan catalog response shapes
  - `CheckoutSessionResponse` / `PortalSessionResponse` — Stripe session URL responses

## 0.6.0

### Minor Changes

- 11eac29: feat(types): add Subscription, SubscriptionStatus, PlanInfo and billing types (v0.3.0)

  New exports:
  - `SubscriptionStatus` — union type for subscription lifecycle states
  - `BillingInterval` — PRO_MONTHLY | PRO_YEARLY | B2B
  - `Subscription` — subscription domain entity
  - `PlanInfo` / `PlanPrice` — plan catalog response shapes
  - `CheckoutSessionResponse` / `PortalSessionResponse` — Stripe session URL responses

## 0.5.0

### Minor Changes

- 75c3ec4: feat(types): add Subscription, SubscriptionStatus, PlanInfo and billing types (v0.3.0)

  New exports:
  - `SubscriptionStatus` — union type for subscription lifecycle states
  - `BillingInterval` — PRO_MONTHLY | PRO_YEARLY | B2B
  - `Subscription` — subscription domain entity
  - `PlanInfo` / `PlanPrice` — plan catalog response shapes
  - `CheckoutSessionResponse` / `PortalSessionResponse` — Stripe session URL responses

## 0.4.0

### Minor Changes

- bc91378: feat(types): add Subscription, SubscriptionStatus, PlanInfo and billing types (v0.3.0)

  New exports:
  - `SubscriptionStatus` — union type for subscription lifecycle states
  - `BillingInterval` — PRO_MONTHLY | PRO_YEARLY | B2B
  - `Subscription` — subscription domain entity
  - `PlanInfo` / `PlanPrice` — plan catalog response shapes
  - `CheckoutSessionResponse` / `PortalSessionResponse` — Stripe session URL responses

## 0.2.0

### Minor Changes

- Add content domain types: Book, Chapter, Audio, Exercise, UserProgress, ExerciseType enum, BookWithChapters and ChapterWithContent API shapes

## 0.1.0

### Minor Changes

- Add User, UserProfile, RefreshToken domain types and AuthResponse API shapes aligned with AuthModule implementation
