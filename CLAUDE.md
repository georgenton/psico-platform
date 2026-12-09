# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Psico Platform is a psychoeducation SaaS. The repo is a Turborepo monorepo managed with pnpm workspaces.

## Design source of truth

**El diseño completo del producto vive en `docs/design/`.** Es la fuente de verdad para shape de datos, endpoints, estados de pantalla y decisiones de privacidad.

### Cómo se usa

1. **Antes de implementar una pantalla nueva**, lee `docs/design/handoff/INDEX.md`. De ahí navegas al markdown específico (`docs/design/handoff/02-inicio.md`, etc.).
2. **Para diseñar un módulo NestJS desde cero**, primero genera el **Prisma schema** y el **DTO** desde el markdown del área. Eso te da el contrato. Luego el controller + service.
3. **Tabla consolidada de endpoints** está en `docs/design/handoff/99-endpoints.md` — útil para dimensionar y priorizar.
4. **Prototipos HTML** (`docs/design/*.html`) son navegables en el browser para entender flujos visuales. **No copies código de los `.jsx`** que viven ahí — son prototipos de diseño, no producción.

### Decisiones de privacidad (no negociables)

- **Diario**: E2E-encrypted de punta a punta. El backend recibe y devuelve
  `textCiphertext + textNonce`, **nunca** texto plano. La clave del usuario se
  deriva del password con Argon2id en el cliente. **No** existe path de
  recuperación criptográfica.
- **Eco**: cifrado **híbrido**, que no es lo mismo, y conviene no leerlo como
  si lo fuera. Esta línea decía «nunca texto plano» también para Eco, y desde
  la Sesión 26 (S10) eso es falso: el cliente envía plaintext **y**
  ciphertext, el servidor usa el plaintext **en vuelo** para el LLM y para la
  detección de crisis, y persiste:
  - mensajes del **usuario** → sólo `textCiphertext + textNonce`;
  - respuestas de **Eco** y mensajes de **crisis** → **en claro**
    (`assistantText`), porque los genera el modelo y no hay clave de nadie
    con la que cifrarlos de forma recuperable;
  - títulos de hilo → cifrados, cuando el cliente los manda.

  El invariante que sí se sostiene, y que tiene trinquete
  (`eco.privacy.spec.ts`): ningún `logger.*` ni `console.*` toca
  `textPlaintext`, `textCiphertext`, `textNonce` ni los campos del título.
  Ver [ADR 0007 §C](docs/adr/0007-e2e-encryption-diario-eco.md).

- **Crisis** (`/api/terapia/crisis`) es endpoint **público** sin auth. Es decisión ética: alguien en crisis no debería tener que loguearse para ver el número de la línea local.
- **Audio de voz** (`/api/voz/transcribe`) **no se almacena**. Solo se procesa para extraer transcript y se descarta.

### Mapeo de áreas de diseño → módulos NestJS actuales

**Actualizado 2026-06-13 tras audit completo.** Estado real verificado contra schema Prisma, módulos NestJS, web routes, mobile routes.

| Área de diseño                   | Backend                                                                                                                                                       | Web                                                                                                                      | Mobile                                                                               | Estado                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| 01 — Onboarding (4 pasos + tour) | `OnboardingModule` (11 endpoints)                                                                                                                             | ✅ `/onboarding/*` (5 pantallas)                                                                                         | ✅ `(onboarding)/*`                                                                  | ✅ **Completo**                                                                    |
| 02 — Inicio (home)               | `HomeModule` (3 endpoints)                                                                                                                                    | ✅ `/dashboard`                                                                                                          | ✅ `(tabs)/index.tsx`                                                                | ✅ **Completo**                                                                    |
| 03 — Mi Biblioteca (catálogo)    | `BooksModule` (12 endpoints)                                                                                                                                  | ✅ `/dashboard/biblioteca`                                                                                               | ✅ `(tabs)/books/*`                                                                  | ✅ **Completo**                                                                    |
| 04 — Detalle de libro            | `BooksModule` + `BookReview`/`BookFavorite`/`BookBookmark`                                                                                                    | ✅ `/dashboard/biblioteca/[idOrSlug]`                                                                                    | ✅ `(tabs)/books/[slug]`                                                             | ✅ **Completo**                                                                    |
| 05 — Lector + audio              | `LectorModule` + `HighlightsModule` + `AnnotationsModule` (10 endpoints)                                                                                      | ✅ `/dashboard/biblioteca/[idOrSlug]/lector/[chapterOrder]` (full editor)                                                | ✅ `(tabs)/books/[slug]/lector/[chapterOrder]` (view-only + heartbeat + annotations) | ✅ **Completo** (mobile text-selection diferido v2)                                |
| 06 — Diario (E2E)                | `DiarioModule` (8 endpoints, cipher+nonce) + `@psico/crypto`                                                                                                  | ✅ `/dashboard/diario` + `/dashboard/diario/[id]` (edit + delete)                                                        | ✅ `(tabs)/diario` + `(tabs)/diario/[id]` (edit + delete)                            | ✅ **Completo**                                                                    |
| 07 — Voz (dictado)               | `VoiceModule` (2 endpoints, Whisper + Deepgram providers)                                                                                                     | ✅ `/dashboard/voz` (MediaRecorder)                                                                                      | ✅ `(tabs)/voz` (expo-av)                                                            | ✅ **Completo**                                                                    |
| 08 — Eco (compañero IA)          | `EcoModule` (7 endpoints, SSE streaming, crisis layers, cipher+nonce)                                                                                         | ✅ `/dashboard/eco` (chat + ThreadRail + crisis modal + reports)                                                         | ✅ `(tabs)/eco` (paridad + long-press reports)                                       | ✅ **Completo**                                                                    |
| 09 — Mi Plan (billing)           | `BillingModule` (11 endpoints, doble exposure 90d con `SubscriptionModule` legacy)                                                                            | ✅ `/dashboard/plan`                                                                                                     | ✅ `(tabs)/plan`                                                                     | ✅ **Completo**                                                                    |
| 10 — Perfil                      | `UsersModule` (15 endpoints — profile, prefs, notifs, privacy, timezone, password rekey, data export, delete)                                                 | ✅ `/dashboard/perfil` + `/dashboard/security` + `/dashboard/notifications`                                              | ✅ `(tabs)/profile` + `(tabs)/security` + `(tabs)/notifications` (deep-link only)    | ✅ **Completo**                                                                    |
| 11 — Terapia (18 sub-pantallas)  | `TerapiaModule` (24 endpoints — Therapist, Sessions, Prescriptions, Crisis, Notifications, Reports) + `CrisisLog` público sin auth                            | ✅ `/dashboard/terapia/*` (10 rutas: hub, terapeutas, perfil, reservar, sesiones, sala, recetas, notificaciones, crisis) | ✅ `(tabs)/terapia/*` (paridad excepto admin)                                        | ✅ Superficie construida · **oferta cerrada** desde #891 (`THERAPY_OFFER`)         |
| 12 — Patrones (insights)         | `PatronesModule` (3 endpoints) + `WeeklySummary` (LLM-backed) + cron domingo                                                                                  | ✅ `/dashboard/patrones` (paywall FREE)                                                                                  | ✅ `(tabs)/patrones` (paywall FREE)                                                  | ✅ **Completo**                                                                    |
| 13 — Rutas (bundles)             | —                                                                                                                                                             | —                                                                                                                        | —                                                                                    | ❌ **No implementado** (no priorizado v1 — bundles de libros temáticos)            |
| 14 — Dynamic Island              | `LiveActivitiesModule` (stub backend con `LiveActivityToken` schema + APNs strategy ADR-0012)                                                                 | —                                                                                                                        | —                                                                                    | ⚠️ **Backend stub solo** — falta iOS Live Activity surface + sesión activa cliente |
| 15 — Wallpapers                  | —                                                                                                                                                             | —                                                                                                                        | —                                                                                    | ❌ **No implementado** (no priorizado v1 — fondos descargables)                    |
| 16 — Editor de autor (B2B)       | `AuthorModule` (16 endpoints — AuthorBook/Chapter/PublicationRequest/Earning/PayoutSetting)                                                                   | ✅ `/autor/*` (dashboard, libros, capítulos, cobros)                                                                     | —                                                                                    | ✅ **Completo** (web-only por diseño)                                              |
| 17 — Pulso (back-office admin)   | `PulsoModule` (12 endpoints — Overview con sparklines+deltas, Reports resolution, Cohort retention) + `PlatformMetricDaily` cron + `CohortRetentionWeek` cron | ✅ `/dashboard/admin/*` (overview, users, author-requests, reports, cohorts)                                             | —                                                                                    | ✅ **Completo** (web-only por diseño)                                              |

**Resumen:** 14/17 áreas completas (82 %). 1 área backend-stub (Dynamic Island). 2 áreas no implementadas y no priorizadas para v1 (Rutas, Wallpapers).

> **Ese 82 % está fechado el 2026-06-13 y mide SUPERFICIE construida, no
> producto listo.** Es anterior al programa V2 del Mapa Emocional (fases A–H),
> a la migración a Coolify y a la puerta editorial de los ADR 0027/0028. Que
> un área figure «completa» quiere decir que sus pantallas y endpoints
> existen — no que su contenido esté publicado, ni que su promesa pública
> esté comprobada. Para saber qué sirve hoy, se mira el entorno; para saber
> qué promete, el copy; y las dos cosas se comprueban por separado.

### Boundary v1 — orden de sprints de 2026-05, ya ejecutado

> **Histórico, no una instrucción vigente.** Los nueve puntos de abajo se
> completaron entre las sesiones 9 y 35; se conservan porque explican por qué
> los módulos quedaron en el orden en que están. Para lo que viene ahora, el
> roadmap vivo está al final de este archivo y en `docs/ROADMAP.md`.

1. **Cerrar UsersModule** — surface de perfil, prefs, notifs, privacy. Pre-requisito de todo.
2. **HomeModule** — `/api/home` agrega de varios módulos para devolver el dashboard en una sola request.
3. **Expandir ContentModule** — favorites, bookmarks, reviews, highlights, annotations, lector session.
4. **DiaryModule (E2E)** — incluyendo crypto helpers en el cliente y `share-with-therapist` con re-encrypt efímero.
5. **Cerrar SubscriptionModule** — usage, customer-portal, invoice download.
6. **PatternsModule** — Pro feature, depende de DiaryModule.
7. **AIModule: capa Eco** — extender el RAG existente con threads + messages cifrados + SSE streaming + safety/crisis detection.
8. **OnboardingModule** — depende de UsersModule cerrado y ContentModule con recos.
9. **VoiceModule** — Pro only, depende de cuota de SubscriptionModule.

### v2 (después de validar v1 con usuarios pagos)

- TherapyModule (sólo cuando cierren los gates de Pulso — ver `docs/design/pulso/HANDOFF.md`)
- PulsoModule (back-office admin)
- AuthorModule (Editor de autor B2B)
- Push / Live Activities completas

## Commands

```bash
pnpm install          # Install all workspace dependencies
pnpm dev              # Start all apps and packages in dev mode (via Turborepo)
pnpm build            # Build all apps and packages
pnpm lint             # Lint all workspaces
pnpm test             # Run tests across all workspaces

# Run a single workspace
pnpm --filter @psico/api dev
pnpm --filter @psico/web dev
pnpm --filter @psico/mobile start

# Run a single test file (within a workspace)
pnpm --filter @psico/api test -- --testPathPattern=<file>
```

## Architecture

### Workspace layout

```
apps/
  api/       # NestJS REST API
  web/       # Next.js 14 (App Router)
  mobile/    # React Native + Expo
packages/    # Shared libraries (types, config, UI components, etc.)
docs/
  adr/       # Architectural decision records
  design/    # ⬅️ Diseño completo del producto — SOURCE OF TRUTH para UI/UX/endpoints
    handoff/         # Specs markdown por pantalla — empezar por INDEX.md
    pulso/HANDOFF.md # Spec de back-office
    *.html           # Prototipos navegables (no copiar código fuente)
```

### API — `apps/api`

NestJS application with a feature-module structure. Persistence is handled by Prisma (PostgreSQL). Redis is used for caching and session/queue work. Database schema lives in `apps/api/prisma/schema.prisma`; run `pnpm --filter @psico/api prisma migrate dev` to apply migrations in development.

### Web — `apps/web`

Next.js 14 using the App Router. All routes live under `apps/web/src/app/`. Server Components are the default; Client Components are opted in with `"use client"`.

### Mobile — `apps/mobile`

React Native with Expo. Start the dev client with `pnpm --filter @psico/mobile start` (Expo CLI).

### Shared packages — `packages/`

Cross-workspace code (shared types, ESLint/TypeScript configs, UI primitives, etc.). Import them via their workspace alias (e.g. `@psico/types`).

## CI/CD and tooling

- **Husky + lint-staged**: pre-commit hook runs linting and formatting on staged files.
- **Commitlint**: enforces Conventional Commits on every commit message.
- **Changesets**: manages versioning and changelogs for packages. Run `pnpm changeset` to create a new changeset before merging a feature.
- **GitHub Actions**: CI pipeline runs lint, build, and tests on every PR.

## Deployment

**FeelVerse se aloja, ejecuta y despliega EXCLUSIVAMENTE en OVH con Coolify**, en
staging y en producción. Decisión del propietario del **2026-11-05**. Autoridad:
[ADR 0024](docs/adr/0024-migracion-a-coolify-syntavera.md) · pasos, recuperación y
retorno a una versión estable en
[docs/deploy/coolify-runbook.md](docs/deploy/coolify-runbook.md) ·
cuándo se despliega Web: [docs/operations/web-deployment-policy.md](docs/operations/web-deployment-policy.md).

| Servicio                         | Dónde vive    | Dominio                     |
| -------------------------------- | ------------- | --------------------------- |
| `apps/api`                       | OVH · Coolify | `api-staging.feelverse.app` |
| `apps/web`                       | OVH · Coolify | `staging.feelverse.app`     |
| worker                           | OVH · Coolify | sin dominio                 |
| PostgreSQL 18 + pgvector · Redis | OVH · Coolify | sólo red interna            |

Producción **todavía no existe como recurso**: el proyecto de Coolify tiene tres
aplicaciones y las tres son de staging. Que `feelverse.app` resuelva al servidor no
significa que haya producción — el DNS está pre-apuntado y **ningún recurso reclama
ese dominio** (comprobado: HTTP 000, sin certificado, y ante el proxy sólo figuran los
dos hosts de staging).

**Vercel y Railway están RETIRADAS del plan operativo.** No son destino de
despliegue, ni de staging, ni de pruebas alojadas, ni de contingencia, ni de retorno a
una versión anterior. No se vuelve a plantear la elección, y el avance no se condiciona
a mantenerlas disponibles. Lo que la documentación anterior llamaba «respaldo
congelado» queda **sustituido** por esta decisión.

**La recuperación de la plataforma se prepara dentro de OVH.** Volver a una versión
anterior es reapuntar a un artefacto previo del mismo servicio en Coolify
([runbook §3.1](docs/deploy/coolify-runbook.md)); reconstruir tras perder el servidor
es provisionar un host nuevo, instalar Coolify, recrear los tres recursos y restaurar
desde la copia de R2 (nivel 4 del mismo runbook). Ninguna de las dos cosas pasa por
otra plataforma.

**Conservar un recurso y mantener una conexión son cosas distintas.** Los recursos
históricos se conservan; las conexiones del cliente, no. Desde el **2026-11-13**, al
trabajar en este repositorio no se cargan sus servidores MCP, ni el plugin de Vercel
—con sus 37 skills, 3 agentes y 3 hooks—, ni la skill `use-railway`. Es configuración
del cliente, por proyecto, reversible, y no toca nada en esas plataformas: mecanismo,
evidencia y la advertencia de no usar `claude mcp remove` para deshabilitar, en
[runbook §7.1](docs/deploy/coolify-runbook.md).

**Retirar dos plataformas de alojamiento no retira el resto de la casa.** R2, Stripe,
Resend, Anthropic, Voyage, la transcripción, Daily, Cloudflare Stream, Sentry, la
identidad de Google y Expo/EAS siguen exactamente donde estaban: no son hosting.

Dos cosas que conviene conocer antes de tocarlas:

- **El único control de esa retirada que vive en el repositorio** es
  `scripts/vercel-ignore-web.sh`, que Vercel ejecuta como Ignored Build Step y que
  responde «no construyas» a todo. **Borrarlo, o borrar `apps/web/vercel.json`,
  consigue lo contrario de lo que parece**: sin `ignoreCommand` Vercel construiría en
  cada commit de la rama conectada. Hay trinquete en
  `apps/web/src/deploy-policy.test.ts`, verificado por mutación: un `exit 1` por
  cualquier camino, o cualquier condicional nuevo, rompe el build.
- **Retirarlas del plan NO implica borrar nada.** No se elimina ningún proyecto, base,
  dominio, variable ni cuenta de esas plataformas, y menos como efecto secundario de
  una limpieza documental. Las bitácoras que describen el despliegue anterior se
  conservan como historia, no se reescriben.
- **`apps/api/railway.api.json` y `railway.worker.json` también se quedan**, y por una
  razón que conviene escribir antes de que alguien los vea como basura: describen cómo
  estaban configurados los dos procesos —comandos, healthcheck, qué corre las
  migraciones y qué no— y eso es justamente el inventario que hace falta para
  reconstruir en una caja nueva. A diferencia del fichero de Vercel, borrarlos no
  provocaría ningún despliegue; simplemente perderíamos ese registro. Ningún workflow
  de CI despliega a ninguna parte: comprobado, los cinco se limitan a comprobar.

Y dos del código, que la migración obligó a cambiar:

- **`PSICO_ENV` es obligatoria en cualquier caja desplegada**, y `PSICO_DEPLOYED=1` es
  el marcador neutral que la acompaña. Sin la primera, la API se niega a arrancar; eso
  es deliberado (`apps/api/src/emotional-map/cache-identity.ts`).
- **Nada de runtime depende de `VERCEL_ENV` ni de `RAILWAY_*`** como condición. Donde
  esos nombres aparecen todavía es en **detectores con varias alternativas** y en el
  texto de un mensaje de error; ninguno abre un gate al desaparecer, que es la razón
  por la que la regla existe. En Web se pregunta a `@/lib/deploy-env`; en la API, a
  `shared/release-sha` y al resolutor de entorno.

## Quality stack

- **ESLint + Prettier** — shared configs in `config/eslint-config` and `config/prettier-config`, consumed by all workspaces.
- **Vitest** — unit and integration tests. Test files live next to the source file they test (e.g. `auth.service.spec.ts` beside `auth.service.ts`).
- **Husky hooks**:
  - `pre-commit` → lint-staged
  - `commit-msg` → commitlint
  - `pre-push` → `vitest --changed`
- **Changesets release flow**: `pnpm changeset` → `pnpm changeset version` → commit `chore(release): vX.Y.Z` → push.

## NestJS modules — `apps/api`

Feature modules: `AuthModule` · `ContentModule` · `SubscriptionModule` · `UsersModule` · `AIModule` · `NotificationsModule` · `ProgressModule` · `AnalyticsModule`

**Próximos módulos según el diseño** (ver "Mapeo de áreas de diseño" arriba): `OnboardingModule` · `HomeModule` · `DiaryModule` · `VoiceModule` · `PatternsModule` · `TherapyModule` (v2) · `PulsoModule` (v2) · `AuthorModule` (v2).

Shared kernel (imported by all feature modules): `PrismaService` · `ConfigModule` · `LoggerService` · `ExceptionFilter` · global guards · global pipes.

Each module exposes its public surface through a `index.ts` barrel export.

## External integrations

| Integration                  | Purpose                                 | Module                |
| ---------------------------- | --------------------------------------- | --------------------- |
| **Stripe**                   | Subscriptions and webhooks              | `SubscriptionModule`  |
| **Claude API + pgvector**    | AI companion with RAG over book content | `AIModule`            |
| **Resend**                   | Transactional email                     | `NotificationsModule` |
| **Expo Notifications + FCM** | Push notifications                      | `NotificationsModule` |
| **PostHog**                  | Product analytics                       | `AnalyticsModule`     |
| **Cloudflare R2 / AWS S3**   | Storage for PDFs, audio, and video      | (shared infra)        |
| **Whisper / Deepgram**       | Voice transcription (`VoiceModule`)     | (nuevo, sesión 10+)   |
| **Daily.co / Whereby**       | Video for therapy sessions (v2)         | `TherapyModule` (v2)  |

## Code conventions

- TypeScript `strict` mode across the entire monorepo. Avoid `any`; if unavoidable, document the reason with a comment.
- Conventional Commits: `feat` · `fix` · `docs` · `chore` · `refactor` · `test` · `ci` · `perf`.
- Branch naming: `main` (sole integration branch and the base for every PR) · `feature/xxx` · `fix/xxx` · `release/vX.Y.Z` · `chore/xxx`. `develop` is kept as a frozen read-only mirror of `main`: it is not a PR target, not a release source, and there are no `develop → main` promotions. Session logs below predate this and describe the two-branch flow in force at the time.
- Semantic versioning: `MAJOR.MINOR.PATCH`.
- Architectural decisions documented as ADRs in `docs/adr/`.
- All code comments written in English.

## Business context

- **Target market**: Ecuador (validation) → LATAM (scale).
- **Monetisation**: Freemium → Pro $7/mo → Annual $59 → B2B $120+/mo.
- **Anchor books**: _Emociones en Construcción_ and _Familias Ensambladas_.
- **Roadmap**: M1–3 web + validation → M4–6 mobile app + AI → M7–9 B2B → M10+ LATAM.

## Mentor mode

This project doubles as a software architecture mentorship. When generating code:

1. **Lee primero el handoff de diseño** si la sesión involucra una pantalla o módulo nuevo. Cita explícitamente qué archivo de `docs/design/handoff/` usaste.
2. Briefly explain the architectural decision before writing any code.
3. Always produce complete, runnable code — never partial snippets.
4. State exactly which commands to run to verify the result.
5. Mark technical debt inline with `// TODO senior: <description>`.
6. Close every session with a **"Resumen para Notion"** block summarising what was built and what comes next.

### Design-driven workflow

Al implementar una pantalla nueva, sigue este orden:

1. **Leer** `docs/design/handoff/XX-area.md` completo.
2. **Listar** los endpoints que define + sus shapes de request/response.
3. **Diseñar Prisma schema** — modelos + relaciones + índices. Crear migración.
4. **Generar DTOs y tipos** en `@psico/types` para compartir con `apps/web` y `apps/mobile`.
5. **Implementar service** con todos los métodos requeridos por los endpoints.
6. **Implementar controller** con validación, guards (auth + tier), rate-limit donde aplique.
7. **Tests:** happy path + auth/tier denial + rate-limit + un caso de error.
8. **Si la pantalla tiene estado de privacidad E2E** (Diario, Eco), no aceptes texto plano en endpoints — solo `ciphertext + nonce`.
9. **Actualizar el session log** abajo con commit + tests + deuda técnica.

## Session log

### Sesión 1 — 2026-04-24 ✅ COMPLETADA

**Commit:** `chore: scaffold monorepo turborepo with all workspaces`

**Lo que se construyó:**

- Monorepo Turborepo v2 + pnpm workspaces con 11 workspaces
- 3 capas: config/ · packages/ · apps/
- Bootstrap mínimo: NestJS · Next.js 14 · Expo Router
- ESLint + Prettier + Husky + Commitlint + lint-staged operativos
- Changesets configurado
- ADR 0001 documentado
- pnpm install sin errores · build @psico/types exitoso

**Deuda técnica pendiente:**

- Corregir orden de condiciones en exports de packages (warning "types")
- Expandir @psico/types con tipos de dominio reales
- Restringir CORS a dominios de producción en main.ts

---

### Sesión 2 — 2026-04-26 ✅ COMPLETADA

**Rama:** `feature/auth-module`
**Commit:** `feat(api): implement AuthModule with JWT refresh 
tokens, Prisma schema and env validation`

**Lo que se construyó:**

- ConfigModule + validación Zod al startup
- PrismaService adaptado a Prisma 7
- AuthModule completo: register · login · refresh · logout
- JwtStrategy + JwtAuthGuard reutilizables
- 12 tests unitarios 12/12 pasando
- @psico/types v0.1.0 con changeset

**Deuda técnica:**

- Tipado PrismaClient en transacciones
- pnpm test --filter=[HEAD] en pre-push

---

### Sesión 3 — 2026-04-27 ✅ COMPLETADA

**Rama:** `feature/content-module`  
**PR:** #2 — squash mergeado a develop  
**Tests:** 19/19 pasando

**Lo que se construyó:**

- ADR 0003: slugs en URLs + Cloudflare R2
- Schema Prisma: Book · Chapter · Audio · Exercise · UserProgress
- @psico/types v0.2.0 — 8 tipos nuevos
- StorageModule @Global() portable a AWS S3
- ContentModule: books · chapters · progress
- PlanGuard + RolesGuard + @CurrentUser()
- Seed idempotente con 2 libros ancla
- 19/19 tests pasando

### Sesión 4 ✅ COMPLETADA — SubscriptionModule + Stripe + webhooks + 34 tests

### Sesión 5 ✅ COMPLETADA — Web app Next.js 14 (landing + auth + dashboard)

### Sesión 6 ✅ COMPLETADA — Deploy Railway + Vercel (producción activa)

### Sesión 6B — 2026-05-05 ✅ COMPLETADA

**Rama:** `feature/payment-pool`  
**Commit:** `feat(api): payment pool — refactor subscription module to multi-gateway strategy pattern`  
**Tests:** 67/67 pasando

**Lo que se construyó:**

- Paso 0: Resolvió conflictos de merge en 13 archivos (import type → eslint-disable)
- `IPaymentProvider` interface con métodos core + opcionales (`getWebhookEventType?`, `supportsRecurring?`)
- `StripeProvider` — lógica Stripe migrada desde SubscriptionService, 25 tests
- `PayphoneProvider` — stub Ecuador con documentación de endpoints reales, 6 tests
- `PaymentService` — selector de provider vía `DEFAULT_PAYMENT_PROVIDER` env var, 7 tests
- `SubscriptionService` — orquestador puro (delega pagos, retiene `getPlans` y `getMySubscription`), 14 tests
- Tokens DI nombrados: `STRIPE_PROVIDER` · `PAYPHONE_PROVIDER`
- `DEFAULT_PAYMENT_PROVIDER` agregado al env schema (default: `"stripe"`)
- ADR 0005: decisión PaymentPool + roadmap Fase 2

**Providers fase 2 (cuando haya volumen):**

- KushkiProvider — Ecuador + LATAM
- PlaceToPayProvider — alternativa local

### Sesión 7 ✅ COMPLETADA — Mobile app React Native + Expo Router (87 tests)

### Sesión 8 ✅ COMPLETADA — AIModule Claude API + pgvector + RAG (87 tests)

---

### Estado de producción — 2026-05-08

- API: https://psico-platform-production.up.railway.app
- Web: https://psico-platform-web.vercel.app
- Tests: 87/87 pasando
- Módulos activos en producción: Auth · Content · Subscription · AI
- AIModule: pgvector tablas creadas, pendiente ingest de libros ancla
- Fix definitivo: ESLint override para consistent-type-imports en archivos NestJS (services, controllers, guards, modules)

---

### Sesión 9 — 2026-05-25 ✅ COMPLETADA (código local, sin migrar/commit)

**Rama sugerida:** `feature/users-module`

**Lo que se construyó:**

- Schema Prisma extendido: 8 modelos nuevos (`UserPreferences`, `ReaderPreferences`, `NotificationSettings`, `PrivacySettings`, `Achievement`, `UserAchievement`, `EmailChangeRequest`, `DataExportRequest`) + 7 campos nuevos en `User` (`firstName`, `city`, `mood`, `moodUpdatedAt`, `currentStreakDays`, `longestStreakDays`, `streakLastDay`, `deleteRequestedAt`).
- `@psico/types` extendido con 14 tipos nuevos (`UserMeResponse`, `UserStats`, `AchievementProgress`, etc.).
- `apps/api/src/users/` completo: módulo + controller + service + 9 DTOs + 12 endpoints.
- 23 tests en `users.service.spec.ts` (happy path + edge cases) + 3 tests de auth posture en `users.controller.spec.ts`.
- Registrado en `app.module.ts`.

**Deuda técnica abierta (resuelve en sprints posteriores del Plan v2):**

- `requestEmailChange` no dispara email (resuelve en Sprint S2).
- `requestDataExport` no ejecuta el job (Sprint S3).
- `requestDelete` no hace hard delete al vencer cooldown (Sprint S3).
- `stats.diaryEntries` y `stats.minutesTotal` retornan 0 hasta Sprints S6/S7.
- Endpoints aterrizan en `/user/*` sin prefix `/api` hasta Sprint 0.A.

---

### Sesión 10 — 2026-05-25 ✅ COMPLETADA (planning, sin código)

**Output:** [IMPLEMENTATION_PLAN_v2.md](IMPLEMENTATION_PLAN_v2.md) (reemplaza al v1, marcado obsoleto).

**Lo que se hizo:**

- Lectura completa de `docs/design/handoff/` (17 archivos · ~2k líneas).
- Inventario consolidado: **146 endpoints únicos** en 17 módulos Nest.
- Plan en 4 fases / 30 sprints con grafo explícito de dependencias.
- 8 ADRs nuevos identificados (0006–0013): global prefix + URI versioning, E2E encryption para Diario/Eco, rate limiting + idempotency, OAuth Google/Apple, BullMQ + Redis para background jobs, multi-rol sin multi-tenant, video provider strategy (Daily.co), OpenAPI as source of truth.
- Estrategia de versionado: `/api/v1/*` con URI versioning de Nest; doble exposure por 90 días en breaking changes.
- Estrategia de documentación: Swagger auto-gen en `/api/docs`, `@psico/api-client` regenerado desde OpenAPI en CI, READMEs por módulo, CHANGELOGs por módulo grande, ADRs por decisión.

---

### Sesión 11 — 2026-05-25 ✅ COMPLETADA — Sprint 0.A

**Rama sugerida:** `feature/sprint-0a-global-prefix`
**Tests:** 125/125 pasando (baseline 87 + 38 nuevos)
**ADR producido:** [0006 — Global prefix + URI versioning](docs/adr/0006-global-prefix-uri-versioning.md)
**Bitácora:** [docs/informes/sprint-0a.md](docs/informes/sprint-0a.md)

**Lo que se construyó:**

- `main.ts` reescrito con `setGlobalPrefix("api", { exclude })`, `enableVersioning(URI, neutral)`, Swagger en `/api/docs`, HttpExceptionFilter global.
- `apps/api/src/shared/` creado con decorators (CurrentUser, RequiredPlan, RequiredRole) + guards (PlanGuard, RolesGuard) + filter (HttpExceptionFilter).
- `apps/api/src/content/guards/*` convertidos a re-exports `@deprecated` para migración gradual.
- `@ApiTags` agregado a 8 controllers existentes.
- Front clients (web `lib/api.ts`, mobile `client.ts` + `context/auth.tsx`) anteponen `/api` en el `baseUrl`.
- Deps agregadas: `@nestjs/swagger@8.1.1`, `@nestjs/throttler@6.5.0` (este último instalado pero no activado — Sprint 0.B).
- Dep faltante corregida: `"@psico/types": "workspace:*"` en `apps/api/package.json` (bug heredado de Sesión 9).

**Smoke test del bootstrap:**

- `GET /health` → 200 OK (exclusión funcionando)
- `GET /api/health` → 404 (exclusión bidireccional)
- `POST /api/auth/login {}` → 400 con envelope `{ statusCode, code: "VALIDATION_ERROR", message, details, timestamp, path }`
- `GET /api/docs-json` → OpenAPI 3.0.0 válido

**Bugs heredados de Sesión 9 corregidos (cf. bitácora §5):**

1. `@psico/types` no estaba en dependencies de `apps/api` (Vitest lo resolvía, tsc no).
2. Test de `getMe.initials` esperaba "JD" pero el service prioriza firstName → "JA".

**Deuda técnica abierta:**

- Throttler instalado pero sin reglas activas (Sprint 0.B).
- Pipeline `openapi.json → @psico/api-client` aún manual (Sprint 0.B).
- 6 features siguen importando desde `content/guards/*` re-exports `@deprecated`. Migran sprint a sprint. Cleanup total en S30.
- Migración Prisma `add_user_settings_and_account_lifecycle` (Sesión 9) sigue sin aplicarse en Railway prod.

---

### Sesión 12 — 2026-05-25 ✅ COMPLETADA — Sprint 0.B

**Rama sugerida:** `feature/sprint-0b-rate-limit-idempotency`
**Tests:** 140/140 pasando (125 → 140, +15)
**ADR producido:** [0008 — Rate limiting + Idempotency + OpenAPI codegen](docs/adr/0008-rate-limiting-idempotency-openapi-codegen.md)
**Bitácora:** [docs/informes/sprint-0b.md](docs/informes/sprint-0b.md)

**Lo que se construyó:**

- `RedisModule` global con factory `createRedisClient()` agnóstico al proveedor: usa `ioredis` real si `REDIS_URL` está seteado; cae a `ioredis-mock` en dev/test. `envSchema.superRefine` exige `REDIS_URL` en producción.
- `AppThrottlerModule` global — UN throttler (`default: 60/min`) con `RedisThrottlerStorage` custom (script Lua atómico INCR+PEXPIRE). `@SkipThrottle()` aplicado a `HealthController` para no bloquear monitores externos.
- `IdempotencyInterceptor` global con decorator opt-in `@Idempotent()`. Cache key `idemp:<userId>:<route>:<key>` con TTL 24h en Redis. Fire-and-forget en el SET.
- Pipeline OpenAPI → cliente generado: `apps/api/openapi.json` (emitido en boot dev) → `openapi-typescript` → `packages/api-client/src/generated.ts` (30.8 KB committed). Script `generate.mjs` con modo `--check` para CI.
- CI workflow `.github/workflows/openapi-diff.yml` bloquea PRs con drift entre back y cliente.
- Deps agregadas: `@nestjs-modules/ioredis@2.2.1`, `ioredis@5.10.1`, `ioredis-mock@8.13.1` (dev), `openapi-typescript@7.13.0` (dev en api-client).

**Bugs corregidos durante smoke test (cf. bitácora §5):**

1. **Throttler named — footgun de @nestjs/throttler v6:** múltiples throttlers nombrados aplican TODOS a TODOS los handlers por defecto. `patrones-regenerate: 1/día` baneaba todo. Fix: 1 solo throttler global, overrides per-handler.
2. **`/health` throttleado** — `setGlobalPrefix({ exclude })` afecta solo el prefijo, NO la pipeline de guards. Fix: `@SkipThrottle()` clase-level.
3. **DI inline mal armado** en RedisThrottlerStorage — refactor a construcción directa en factory (más testeable).
4. **ConfigService no resoluble** en tests aislados del RedisModule — refactor a función pura `createRedisClient(config)` testeable sin Nest.

**Smoke test del bootstrap:**

- `/health × 5` → 200, 200, 200, 200, 200 (sin throttle)
- `/api/auth/register × 65` → primer 429 en request #61 (límite 60/min default)
- Envelope del 429: `{ statusCode: 429, code: "RATE_LIMIT_EXCEEDED", message, timestamp, path }`
- `generate:check` → "OK — generated.ts is up to date"

**Deuda técnica abierta:**

- Upstash Redis en Railway prod sin provisionar (deploy bloqueado hasta entonces).
- Throttler IP-based — proxies pueden compartir IP. Sprint S1 agrega parse de `X-Forwarded-For`.
- `ioredis-mock` no soporta cluster ni comandos exóticos — si los necesitamos en sprint futuro, migrar CI a Redis real.
- E2E tests con supertest siguen sin existir. Sprint S1 los introduce.

---

### Sesión 13 — 2026-05-25 ✅ COMPLETADA — Sprint S1

**Rama sugerida:** `feature/sprint-s1-auth-hardening`
**Tests:** 159/159 pasando (140 → 159, +19: 9 audit + 10 E2E)
**ADRs producidos:** [0007 — E2E encryption Diario/Eco](docs/adr/0007-e2e-encryption-diario-eco.md) (anticipado, para S6/S9)
**Bitácora:** [docs/informes/sprint-s1.md](docs/informes/sprint-s1.md)

**Lo que se construyó (sin endpoints nuevos — endurecimiento):**

- **Throttles específicos:** `/api/auth/login` 5/15min/IP, `/api/auth/register` 10/hora/IP.
- **Tabla `AuthEvent`** con 6 tipos canónicos (`auth-event.type.ts`) + 3 índices estratégicos (userId/createdAt, type/createdAt, ipAddress/createdAt).
- **Audit logging sync con swallow-on-error** en register/login/refresh/logout. Captura IP + User-Agent + reason en cada caso.
- **Constant-time login preservado** (bcrypt-on-fake-hash siempre se ejecuta).
- **Primera infra E2E con supertest:** harness `createE2EApp` reutilizable + 10 tests del stack completo (global prefix, validation, JwtAuthGuard, ThrottlerGuard, HttpExceptionFilter, audit log).
- **`unplugin-swc` instalado** para que NestJS DI funcione en tests (esbuild no emite `design:paramtypes`).
- README del AuthModule.

**Bugs descubiertos por la nueva infra E2E (5, todos corregidos — cf. bitácora §4):**

1. Vitest esbuild no emite decorator metadata → SWC.
2. Mocks viejos de `@prisma/client` faltaban `PrismaClient` stub → SWC eagerly evaluates.
3. ESM directory imports rotos en `voyageai` → `deps.inline`.
4. Vitest default glob no matchea `*.e2e-spec.ts` → custom `include`.
5. Prisma `Json` field requiere cast a `never`.

**ADR 0007 anticipado:** documenta el modelo criptográfico completo (Argon2id `m=64MB t=3 p=4` + XChaCha20-Poly1305 + ECDH X25519 + HKDF). Escrito 4 sprints antes de su primer uso (S6) → buffer para review externa de seguridad.

**Deuda técnica abierta:**

- Migración Prisma del AuthEvent sigue sin aplicarse en Railway prod.
- E2E test usa mock de Prisma — no captura bugs de queries reales. Migrar a testcontainers en sprint futuro.
- Audit log podría requerir particionado mensual cuando crezca >10M rows.

---

### Sesión 14 — 2026-05-26 ✅ COMPLETADA — Sprint S2

**Rama sugerida:** `feature/sprint-s2-auth-email-oauth`
**Tests:** 179/179 pasando (159 → 179, +20: 13 unit + 7 E2E)
**ADR producido:** [0009 — OAuth via Google ID token verification](docs/adr/0009-oauth-with-google-id-token.md)
**Bitácora:** [docs/informes/sprint-s2.md](docs/informes/sprint-s2.md) (con 4 diagramas Mermaid)

**Decisiones del usuario aplicadas:**

1. Resend (no SendGrid) — confirmado.
2. Google "unverified" mientras la verification (4-6 sem) corre en paralelo — confirmado.
3. Apple Sign-in diferido (sin Apple Developer account) — solo Google en S2.

**Lo que se construyó:**

- **4 endpoints nuevos** en `/api/auth/*`: `forgot-password` (3/hora/IP, no-leak), `reset-password` (5/15min/IP, 410 GONE en token inválido, revoca todos los refresh), `verify-email` (consume token + marca `emailVerified=true`), `oauth/google` (10/15min/IP, ID token verification).
- **`NotificationsModule` global** con `ResendService` (fallback a consola en dev cuando no hay `RESEND_API_KEY`) + 2 templates HTML (`verify-email`, `password-reset`). Plain HTML por sobre @react-email/components para simplicidad.
- **`GoogleVerifier`** con `google-auth-library` — verifica ID token firmado por Google contra `GOOGLE_CLIENT_ID`. **No Passport redirect flow** (ADR 0009).
- **2 modelos Prisma:** `PasswordResetToken` + `EmailVerificationToken`. SHA-256(token) en DB; raw token solo en email. `consumedAt` para replay protection.
- **User schema:** `passwordHash` opcional + `authProvider` enum (LOCAL/GOOGLE) + `providerId` con `@@unique([authProvider, providerId])`.
- **Auto-linking rechazado por defecto:** Google email que colisiona con LOCAL → 409 EMAIL_ALREADY_REGISTERED (mensaje claro), sin merge silencioso.
- **Fire-and-forget verification email** desde `register()` — no bloquea el response, audit captura registro igual.
- **5 nuevos auth event types:** PASSWORD_RESET_REQUESTED, PASSWORD_RESET_COMPLETED, EMAIL_VERIFIED, OAUTH_REGISTER, OAUTH_LOGIN.

**Bugs corregidos durante S2 (4, todos documentados en bitácora §4):**

1. `passwordHash` ahora nullable rompió `bcrypt.compare` en `users.service.ts` (changePassword, requestDelete). Fix: guard explícito con `BadRequestException(OAUTH_USER_NO_PASSWORD)`.
2. Tests de Auth viejos rompieron por nuevas deps en constructor. Fix: agregar mocks (ResendService, GoogleVerifier) al spec.
3. Tests E2E nuevos pidieron extender `e2e-app.ts` con `passwordResetToken` + `emailVerificationToken`.
4. `vi.clearAllMocks` borra `mockResolvedValue` defaults. Fix: re-establecer en `beforeEach`.

**Smoke test del bootstrap:**

- `POST /api/auth/oauth/google` sin `GOOGLE_CLIENT_ID` → 400 OAUTH_NOT_CONFIGURED ✅
- `POST /api/auth/forgot-password` con email inválido → 400 VALIDATION_ERROR ✅
- Boot loggea warnings claros cuando RESEND_API_KEY / GOOGLE_CLIENT_ID faltan.

**Deuda técnica abierta:**

- Migraciones Prisma de S1+S2 sin aplicar en Railway (acumuladas desde Sesión 9). Sprint S3 las aplica.
- `RESEND_API_KEY` y `GOOGLE_CLIENT_ID` no configurados en Railway (S3 + cuando frontend integre Google Sign-in).
- `/api/auth/resend-verification` no existe — si Resend falla al register, usuario está sin verificar. S2.5 lo agrega (~30 min).
- Apple Sign-in queda como `AppleVerifier` análogo a `GoogleVerifier` cuando se obtenga Apple Developer account.

---

### Sesión 15 — 2026-05-26 ✅ COMPLETADA — Sprint S3

**Rama sugerida:** `feature/sprint-s3-users-worker`
**Tests:** 194/194 pasando (179 → 194, +15: 3 producer + 12 processors)
**ADR producido:** [0010 — BullMQ worker: mismo codebase, servicio Railway separado](docs/adr/0010-bullmq-worker-same-codebase-separate-service.md)
**Bitácora:** [docs/informes/sprint-s3.md](docs/informes/sprint-s3.md) (con 4 diagramas Mermaid)

**Decisiones del usuario aplicadas:**

1. Worker en servicio Railway **separado** del API — confirmado.
2. Data export en S3 solo perfil + progress + subscription (Diario/Eco se agregan en S6/S9) — confirmado.

**Lo que se construyó:**

- **Worker como segundo proceso Railway desde el mismo codebase** (ADR 0010): `apps/api/src/worker.ts` + `WorkerAppModule` con 3 processors; NO HTTP listener. `start:worker` script en `apps/api/package.json`.
- **3 queues BullMQ con retry policies específicas:**
  - `email`: 3 attempts, exponential 1s/5s/25s
  - `data-export`: 2 attempts, exponential 30s/15min, `removeOnFail: false`
  - `account-deletion`: 5 attempts, **`delay: 30 días`**
- **`JobsService` (producer)** con 3 métodos: `enqueueEmail`, `enqueueDataExport`, `enqueueAccountDeletion`. Centraliza la política de retry — feature services nunca tocan BullMQ directamente.
- **3 stubs de Sesión 9 ahora reales:**
  - `requestEmailChange` → enqueueEmail (Resend via worker, con HTML template).
  - `requestDataExport` → enqueueDataExport con `requestId`; el worker genera JSON, sube a R2, marca READY + fileUrl, envía email.
  - `requestDelete` → enqueueAccountDeletion con `delay: 30d`; el worker re-valida `deleteRequestedAt` + cooldown antes de ejecutar `prisma.user.delete()` (cascade).
- **Self-correcting account-deletion** (tres defensas):
  1. `delay: 30d` en BullMQ.
  2. Re-check de `User.deleteRequestedAt` (null = canceló).
  3. Re-check de `now - deleteRequestedAt >= 30d` usando timestamp **de la DB**.
- **`_meta.exportSchemaVersion: 1`** en data exports — preparado para evolución cuando S6/S9 agreguen Diario/Eco.
- **Final-attempt bookkeeping** en `DataExportProcessor`: marca `FAILED` solo en el último retry, deja PROCESSING en retries no-finales.

**Smoke test del worker:**

- `node dist/worker` boota limpio · 3 processors registrados · "Awaiting jobs from Redis…" · `kill -0` confirma proceso vivo.

**Deuda técnica abierta:**

- Migraciones acumuladas Prisma (Sesión 9 + S1 + S2 + S3) sin aplicar en Railway — bloqueante para deploy.
- Worker no provisionado en Railway aún (crear servicio cuando se haga deploy de S3).
- `REDIS_URL` (Upstash) sin configurar en Railway.
- Tests no ejercitan round-trip Redis → worker (ioredis-mock no soporta BullMQ delayed jobs correctamente). Aceptado: cobertura unit + smoke manual.
- BullMQ "failed jobs" UI no expuesta — operations debe usar `queue.getFailed()` por código.

---

### Sesión 16 — 2026-05-26 ✅ COMPLETADA — Sprint S4

**Rama sugerida:** `feature/sprint-s4-onboarding`
**Tests:** 217/217 pasando (194 → 217, +23: 20 service + 3 controller)
**ADR producido:** ninguno (sprint mecánico)
**Bitácora:** [docs/informes/sprint-s4.md](docs/informes/sprint-s4.md) (con 3 diagramas Mermaid)

**Lo que se construyó:**

- **11 endpoints** bajo `/api/onboarding/*` — implementación completa de `docs/design/handoff/01-onboarding.md`.
- **3 modelos Prisma:** `OnboardingMotivo` (catálogo, 7 entries seeded), `OnboardingMood` (catálogo, 7 entries), `OnboardingState` (1:1 con User).
- **Audit vs canonical separation:** `OnboardingState` captura **pick original** (motivosIds, initialMoodId, initialVoicePreference, recommendedBookId, chosenBookId); state vivo va a `User.firstName`, `User.mood`, `UserPreferences.voicePreference`.
- **Recommendation algorithm** en `constants.ts`: motivo → bookSlug mapping con fallback al anchor book (`emociones-en-construccion`). Why text personalizado por par `motivo:bookSlug` con fallback genérico.
- **Lifecycle guard** `assertNotAlreadyClosed()`: rechaza step POSTs con 400 después de skip o complete.
- **Validación catalog**: `saveStep1`/`saveStep2` valida cada id contra DB → 400 con código machine-readable + lista de IDs malos.
- **3 DTOs nuevos** + 5 con class-validator (motivosIds[1-5], moodId, firstName con regex Unicode, voicePreference enum, chosenBookId opcional).
- **Seed actualizado** con catálogos idempotentes (`upsert` por id).
- **`@psico/types`** extendido con 14 tipos nuevos. Cliente regenerado 35.0 KB → 44.9 KB.
- **README del módulo** documentando endpoints + audit vs canonical + cómo editar catalogs.

**Conceptos pedagógicos del sprint:**

- **Catálogos en DB vs constants en código** (4 dimensiones de decisión: frecuencia de cambio, necesidad de FK, editor no-técnico, i18n).
- **Audit vs canonical state**: cuando un dato puede cambiar y querrías analizar el original.
- **Idempotency-by-overwrite** vs Idempotency-Key strict: para flows guided (step writes, autosave) la idempotencia es semántica.
- **Validación en aplicación** sobre datos referenciados produce errores más accionables que dejar fallar la FK.
- **Fallback en cascada** para datos faltantes (cover token determinístico por hash, why text con tres niveles).

**Smoke test:**

- 11 endpoints `/api/onboarding/*` mapeados correctamente.
- Boot del API limpio.
- Cliente OpenAPI regenerado.

**Deuda técnica abierta:**

- Migración Prisma de S4 (3 modelos) acumulada — pendiente de aplicar en Railway.
- Seed no ejecutado en Railway — `/onboarding/motivos` devuelve `[]` hasta `prisma db seed`.
- `book.author` hardcoded "Marina Quintana" en recommendation (BookAuthor llega en S5).
- `chapter1Preview` usa `book.description` como stand-in (real preview llega con ChapterBlock en S5).
- Cover token derivado por hash del bookId (real `BookCover.token` llega en S22 Author).
- Frontend del onboarding (web + mobile) inexistente — front companion sprint S4-front pendiente.

---

### Sesión 17 — 2026-05-26 ✅ COMPLETADA — Sprint S5

**Rama sugerida:** `feature/sprint-s5-home-books`
**Tests:** 234/234 pasando (217 → 234, +17: 16 BooksService + 1 net HomeService)
**ADRs producidos:** ninguno (sprint orientado a feature)
**Bitácora:** [docs/informes/sprint-s5.md](docs/informes/sprint-s5.md) (con 4 diagramas Mermaid)

**Decisiones del usuario aplicadas:**

1. Rename directo (sin alias deprecated) — no hay consumers en producción.
2. `BookAuthor` como tabla nueva (preparado para Editor de autor B2B en S19).
3. `BookCategory` también tabla por mismo razonamiento.

**Lo que se construyó:**

- **13 endpoints nuevos:** 10 BooksModule (`list, recos, categories, authors, detail, listReviews, createReview, toggleFavorite, toggleBookmark, startBook`) + 3 HomeModule (`getHome, updateMood, dismissPrompt`).
- **6 modelos Prisma nuevos:** `BookAuthor`, `BookCategory`, `BookFavorite`, `BookBookmark`, `BookReview`, `ReflectionPrompt`, `DismissedReflectionPrompt`. Book extendido con 9 columnas (subtitle, summary, cover, coverArtUrl, pages, durationMinutes, language, authorId, categoryId, publishedAt).
- **`@psico/types` extendido con +50 tipos nuevos** (catálogo, detalle, home, enums).
- **Rebrand completo:** `apps/api/src/content/` eliminado. Top-level modules: `books/`, `chapters/`, `progress/`, `home/`. Routes `/content/*` → `/books|chapters|progress|home`.
- **Cliente frontend rebrand:** nuevo `booksApi` con 10 métodos; `contentApi` queda `@deprecated`. Web (landing + dashboard) y mobile (home + biblioteca + detail) migrados a la nueva shape.
- **Pipeline OpenAPI:** `generated.ts` regenerado de 30.8 KB → 53.0 KB.
- **Seed:** 7 categorías + 1 author Marina Quintana verificada + 7 reflection prompts + libros wired a author/category/cover/pages/durationMinutes.
- **READMEs del módulo Books y Home.**

**Bugs corregidos durante S5 (4, cf. bitácora §4):**

1. Conditional Prisma include produce union; helper cast localizado en books.service.ts:175.
2. Vitest mock `.findUnique().then(...)` undefined porque Promise.all hace 3 llamadas concurrentes; fix: `mockResolvedValue` rico.
3. Tests viejos llamaban a métodos eliminados (findAllPublished/findBySlug); rewrite total con 16 tests nuevos.
4. Web landing FALLBACK_BOOKS shape incompat; convertido a `BookListItem[]` envuelto en `BookListResponse`.

**Smoke test:**

- 51 rutas mapeadas bajo `/api/*` (10 Books + 3 Chapters + 2 Progress + 3 Home + el resto existente).
- `pnpm --filter @psico/api-client generate:check` → OK.
- Web typecheck + lint, Mobile typecheck + lint, API test + typecheck + lint → todos verdes.

**Deuda técnica abierta:**

- Migraciones S5 (`20260526180000_s5_books_*`) acumuladas — pendiente de aplicar en Railway.
- Seed S5 no ejecutado en Railway.
- `stats.diaryEntries`/`minutesTotal` siguen en 0 hasta DiaryModule (S6).
- `ecoMoment.pendingMessages` siempre 0 hasta AIModule conversacional (S10).
- Recos = stub "más recientes"; PatternsModule (S11) lo reemplaza.
- `UserProgress` no separa started vs completed; S6 refactoriza.
- Sin `DELETE` para chapters/reviews. Cuando exista, sincronizar `book.totalChapters` y `book.durationMinutes`.
- Frontend S5-front (skeleton states + favorites UI + reviews modal) pendiente, diferido por decisión hasta cierre Phase 1.

---

### Sesión 18 — 2026-05-26 ✅ COMPLETADA — Sprint S6

**Rama:** `feature/sprint-s6-diary-e2e`
**Tests:** 252/252 pasando (234 → 252, +18: 15 DiarioService + 3 privacy regression)
**ADR aplicado:** [0007 — E2E encryption Diario/Eco](docs/adr/0007-e2e-encryption-diario-eco.md) (escrito en S1, ahora en código)
**Bitácora:** [docs/informes/sprint-s6.md](docs/informes/sprint-s6.md) (con 4 diagramas Mermaid)

**Decisión del usuario aplicada:**

- Continuar backend → S6 DiaryModule (recomendación del Plan v2). Frontend companion sprint queda diferido al final de Fase 1.

**Lo que se construyó:**

- **7 endpoints nuevos** en `/api/diario/*`: list (paginado + moodMap + tags), prompt-of-the-day, detail, create, update, delete, share-with-therapist.
- **3 modelos Prisma:** `DiaryEntry` (cipher + nonce + plaintext metadata), `SharedDiaryEntry` (wrapped key + ephemeral pubkey + expiry), `DiaryPrompt` (catálogo curado, rotación por day-of-year hash).
- **Migración** `20260526210000_s6_diary_e2e_encryption/migration.sql`, additive.
- **`@psico/types` +14 tipos** del wire format (cipher + nonce + summary/detail responses).
- **3 custom DTO validators:** `@IsBase64UrlCipher()` (≤1.4 MB), `@IsBase64UrlNonce()` (24B exactos), `@IsBase64UrlBlob(maxLen)` (genéricos). Single source of truth para shape/size.
- **Privacy defense in depth:**
  - `diario.privacy.spec.ts` — walks `diario/`, `home/`, `users/`, falla si `logger.*`/`console.*` toca campo cifrado.
  - CI workflow job `privacy` en `.github/workflows/ci.yml` — corre el mismo grep antes de build.
- **Cipher/nonce pairing enforced** en `UpdateDiaryEntryDto` service-side (`CIPHER_NONCE_PAIRING`).
- **Share with therapist** persiste sin TherapyModule (v2 lo consume cuando aterrice).
- **Stats wired:** `UsersService.computeStats` y `HomeService.fetchStats` ya cuentan entries reales — `diaryEntries`/`minutesTotal`/`entriesThisWeek` salen de 0.
- **Cliente:** `diarioApi` con 7 métodos en `packages/api-client/src/diario.ts`. `apiClient.delete<T>()` añadido.
- **Seed:** 7 nuevos `DiaryPrompt` curados (distintos de `ReflectionPrompt` de Home).
- **READMEs:** `apps/api/src/diario/README.md`.

**Bugs corregidos durante S6 (3, cf. bitácora §4):**

1. Tests de Home + Users no mockeaban `prisma.diaryEntry.count` → cubrir con `.mockResolvedValue(0)` por defecto.
2. `apiClient` no tenía `delete<T>()` → añadido.
3. Prisma warning: `SharedDiaryEntry.entryId` requerido + `onDelete: SetNull` incompatible. Fix: nullable + documentar (audit trail).

**Smoke boot del API:**

- 58 rutas mapeadas bajo `/api/*` (51 previas + 7 Diario).
- `openapi.json`: 35 KB → 39 KB.
- `generated.ts`: 53 KB → 58 KB.

**Deuda técnica abierta:**

- Migración S6 sin aplicar en Railway (acumulada con todas las previas).
- `SharedDiaryEntry` expiry sweeper sin implementar (v2 TherapyModule).
- Sin rate limit específico en POST entries (60/min global aplica).
- Sin full-text search en diario (cipher → server no puede indexar; búsqueda cliente-side).
- `audioUrl` queda sin storage real hasta VoiceModule (S8).
- Recovery seed-phrase BIP39 es opt-in cliente-side (no aplica al server).

---

### Sesión 19 — 2026-05-26 ✅ COMPLETADA — Sprint S5-front (web)

**Rama:** `feature/sprint-s5-front` · **Commit:** `6effa37` (PR #75 mergeado)
**Tests:** 252/252 backend (sin cambios) + 8 rutas web build.
**Bitácora:** [docs/informes/sprint-s5-front.md](docs/informes/sprint-s5-front.md)

**Lo que se construyó:** 4 páginas (`/dashboard`, `/dashboard/biblioteca`, `/dashboard/biblioteca/[idOrSlug]`, `/dashboard/diario`) + 16 componentes en `apps/web/src/components/dashboard/{home,biblioteca,detalle,diario}/` + helper `cover-gradients.ts` + nav shell rebrand.

**Bug crítico descubierto:** `import type { *Dto }` en 8 controllers stripeaba la metadata runtime → `ValidationPipe` rechazaba todos los query params. Fix: convertir a value imports en books/chapters/progress/subscription/ai/users/diario/onboarding. Era latente desde S1; solo AuthController estaba correcto.

---

### Sesión 20 — 2026-05-27 ✅ COMPLETADA — Sprint S5-front-mobile

**Rama:** `feature/sprint-s5-front-mobile`
**Tests:** 252/252 backend (sin cambios) — sprint orientado a UI mobile.
**ADR aplicado:** ninguno
**Bitácora:** [docs/informes/sprint-s5-front-mobile.md](docs/informes/sprint-s5-front-mobile.md) (con 2 diagramas Mermaid)

**Decisión del usuario aplicada:** Opción A — replicar Home/Biblioteca/Detalle/Diario en RN antes de seguir con backend.

**Lo que se construyó:**

- **4 pantallas:** `/(tabs)` Inicio (rewrite), `/(tabs)/books` Biblioteca (rewrite), `/(tabs)/books/[slug]` Detalle (rewrite), `/(tabs)/diario` (nuevo).
- **Tabs layout rebrand:** 4 tabs visibles (Inicio · Libros · Diario · Mi plan); Perfil queda como `href: null` (deep-link only).
- **Helper:** `apps/mobile/src/components/dashboard/cover-colors.ts` — fallback de color sólido para CoverToken (sin `expo-linear-gradient` por elección).
- **Cliente API extendido:** nuevo `homeApi` en `packages/api-client/src/home.ts` (`get`, `updateMood`, `dismissPrompt`). Web no lo necesita (usa Server Components con cookies); mobile lo usa vía `apiClient` + `TokenStore`.
- **Pull-to-refresh** en Home.
- **Search debounced (250ms)** + view tabs + category chips horizontales en Biblioteca.
- **Composer del Diario disabled** (misma decisión ética que el web, ADR 0007 §G).

**Decisiones del sprint:**

1. Fallback de color sólido en lugar de gradiente — RN sin libs externas.
2. Pull-to-refresh solo en Home (no en Biblioteca/Diario que ya re-fetchan).
3. Composer disabled, no fake-crypto.
4. Avatar de autor con initials (sin `<Image>` por ahora).
5. `profile` tab oculta pero deep-link disponible.
6. Stats grid 2x1 mobile (3 cards apiladas) por ancho de pantalla.

**Smoke verification:**

- API tests 252/252.
- Web typecheck + lint + sin cambios.
- Mobile typecheck + lint OK.
- API-client build OK (homeApi añadido, 62 KB d.ts).
- OpenAPI generate:check in sync.

**Deuda técnica abierta:**

- Avatares reales (`<Image>` con `avatarUrl`).
- Gradientes en covers (agregar `expo-linear-gradient`).
- Cliente cripto S6-crypto (Composer Diario funcional).
- Mood selector funcional en composer.
- Toggles favorito/bookmark en BookGridCard.
- Modal "Escribir reseña".
- Pull-to-refresh en más pantallas.
- Reader screen.
- Eco screen (los shortcuts del Home apuntan a placeholder).
- Profile tab UI.

---

### Sesión 21 — 2026-05-27 ✅ COMPLETADA — Sprint S6-crypto

**Rama:** `feature/sprint-s6-crypto`
**Tests:** 276 pasando (252 API + 24 crypto package nuevos)
**ADR aplicado:** [0007 — E2E encryption Diario/Eco](docs/adr/0007-e2e-encryption-diario-eco.md) — completamente implementado (contrato → schema → cripto cliente real)
**Bitácora:** [docs/informes/sprint-s6-crypto.md](docs/informes/sprint-s6-crypto.md) (con 3 diagramas Mermaid)

**Decisión del usuario aplicada:** Opción A — implementar el cripto cliente que cierra el contrato escrito 4 sprints atrás.

**Lo que se construyó:**

- **Paquete `@psico/crypto`** v0.1.0 — pure JS (sin WASM, sin native modules):
  - `deriveMasterKey` (Argon2id m=64MB t=3 p=4 vía `@noble/hashes`)
  - `deriveSubKey` (HKDF-SHA256 vía `@noble/hashes`)
  - `encryptString` / `decryptString` (XChaCha20-Poly1305 vía `@noble/ciphers`)
  - base64url helpers
  - **24 tests** (roundtrip, avalanche, domain separation, AEAD rejection)
- **Backend:**
  - `User.cryptoSalt String?` (migración `20260527090000_s6_crypto_user_salt`)
  - Generación al `register` + OAuth Google
  - Exposición en `AuthResponseDto` (4 endpoints) y `UserMeResponse`
- **Web:**
  - `lib/crypto/diary-key-context.tsx` — Context, in-memory key (no localStorage)
  - `UnlockGate` + `ActiveComposer` (encripta body + excerpt) + `ActiveEntryList` (descifra excerpts memoized) + `DiarioShell`
  - Removed placeholders: `Composer.tsx`, `EntryList.tsx`, `CryptoNotice.tsx`
  - Diario page consume `/user/me` para el salt
- **Mobile:**
  - `src/crypto/diary-key-store.ts` (Expo SecureStore wrapper)
  - `src/crypto/diary-key-context.tsx` (restore on mount, persist on unlock)
  - `UnlockGate` + ActiveDiarioBody (composer + entries decrypt)
  - `AuthContext.logout` también limpia `diaryKeyStore`
- **Cliente API:**
  - `generated.ts` regenerated (57.9 KB → 59.5 KB) con `cryptoSalt` en 4 endpoints

**Decisiones del sprint:**

1. `@noble/hashes` + `@noble/ciphers` over WASM libs (portable web + RN, no bundling fragilidad).
2. Web: memoria de pestaña; Mobile: SecureStore. Divergencia intencional documentada en ADR.
3. Excerpt cipher por separado para list views sin descargar body completo.
4. `masterKey.fill(0)` después de derivar subkey (minimizar ventana de exposición).
5. Sin migración para cuentas legacy en este sprint (mini-sprint posterior).
6. Sin recovery seed phrase (BIP39) — UX significativo, validar con Pulso primero.

**Smoke verification:**

- Crypto tests 24/24 (incluye Argon2id reales, ~16s tiempo total).
- API tests 252/252.
- Web/Mobile typecheck + lint clean.
- Privacy invariant grep verde (sin ciphertext logged).
- OpenAPI generate:check in sync.

**Deuda técnica abierta:**

- Recovery seed phrase (BIP39) — ADR 0007 §G compromete opt-in.
- Migración cuentas legacy con `cryptoSalt = null`.
- Password change flow → re-encrypt del Diario.
- Detail view del entry (descifrar body completo, no solo excerpt).
- Share with therapist UI — backend ready desde S6, espera TherapyModule v2.
- Eco crypto wire — helper `eco-v1` listo, AIModule lo usará en S10.

---

### Sesión 22 — 2026-05-27 ✅ COMPLETADA — Sprint S6-crypto-polish

**Rama:** `feature/sprint-s6-crypto-polish`
**Tests:** 286 pasando (252 API + 34 crypto, +10 BIP39)
**Bitácora:** [docs/informes/sprint-s6-crypto-polish.md](docs/informes/sprint-s6-crypto-polish.md) (con diagrama de detail flow)

**Decisión del usuario aplicada:** Opción B — polish del cripto. Scope ajustado a 3 features (de 5 candidatos) para mantener PR limpio.

**Lo que se construyó:**

- **Backend:** `AuthService.ensureCryptoSalt(user)` — backfill idempotente del salt para cuentas legacy. Invocado en `login`, `refresh`, OAuth Google path 1. Cero downtime, cero scripts ops, cero overhead para cuentas inactivas.
- **`@psico/crypto` BIP39 toolkit:**
  - `masterKeyToSeedPhrase(key)` — 32B → 24 English words
  - `seedPhraseToMasterKey(phrase)` — reverso con normalización (whitespace + case)
  - `isValidSeedPhrase(phrase)` — validador no-throwing para formularios
  - Dep nueva: `@scure/bip39` v1.5.0
  - **+10 tests** (34 total ahora)
  - **Decisión cripto:** seed phrase = masterKey serializado (no PBKDF2 stretching). Recovery exacto bit-por-bit. Documentado.
- **Web detail view:**
  - `/dashboard/diario/[id]` Server Component
  - `EntryDetailView` con `DiaryKeyProvider` (gate-or-decrypt)
  - Decrypt body completo, render tags, related entries, delete con confirm in-place
  - List cards ahora navegan a detail
- **Mobile detail view:**
  - `app/(tabs)/diario/[id].tsx` con mismo gate-or-decrypt
  - Delete usa nativa `Alert.alert` con destructive style
  - List cards ahora navegan con stopPropagation en "Mostrar más"
  - `_layout.tsx` registra la nueva ruta

**Decisiones del sprint:**

1. Auto-gen salt en login, NO migration script — backfill bajo demanda
2. Seed phrase = masterKey serializado directo (32B exactos)
3. Delete confirm in-place web, Alert nativo mobile (UX idiomática)
4. List cards 100% navegables con stopPropagation para botones interiores
5. **Diferidos a sprints propios:** seed phrase UI (modal + recovery) + password change re-encrypt

**Smoke verification:**

- Crypto tests 34/34 (incluye Argon2id reales + BIP39)
- API tests 252/252
- Web build clean (Diario detail page 4 KB / 120 KB FL)
- Mobile typecheck + lint clean
- OpenAPI generate:check in sync
- Privacy guard verde

**Deuda técnica abierta:**

- Seed phrase UI (modal post-unlock + recovery flow en /login) — usa el toolkit ya escrito
- Password change re-encrypt — endpoint + flow cliente
- Edit entry (el detail tiene delete, falta edit)
- `User.cryptoSeedShownAt` flag para no spam-mostrar el modal

---

### Sesión 23 — 2026-05-27 ✅ COMPLETADA — Sprint seed-and-password-rekey

**Rama sugerida:** `feature/sprint-seed-and-password-rekey`
**Tests:** 286 pasando (252 API + 34 crypto, baseline mantenido)
**ADR aplicado:** [0007 §F + §G](docs/adr/0007-e2e-encryption-diario-eco.md) — password rotation + seed phrase recovery
**Bitácora:** [docs/informes/sprint-seed-and-password-rekey.md](docs/informes/sprint-seed-and-password-rekey.md)

**Lo que se construyó (cierre del módulo de cripto E2E):**

**Backend — 3 endpoints nuevos:**

- `POST /api/user/crypto-seed-acknowledged` — idempotente, marca `User.cryptoSeedShownAt`.
- `POST /api/user/password-change-with-rekey` — atómico: bcrypt(newPassword) + update User + UPDATE de cada DiaryEntry con cipher/nonce nuevos + revoca refresh tokens.
- `GET /api/diario/entries/raw-ciphers` — lean view (sin related-search) usado solo por el rekey flow.

**Schema:** `User.cryptoSeedShownAt: DateTime?` (migración `20260527110000_seed_phrase_shown_at`).

**DTOs:** `PasswordChangeWithRekeyDto` con `ArrayMaxSize(500)`, base64url validation, `NEW_PASSWORD_MIN=10`, `MAX_ENTRIES_PER_REKEY=500`.

**Web:**

- `SeedPhraseModal` (post-unlock first-time, confirm 3 de 24 palabras).
- `UnlockGate` con modo "seed" (textarea de 24 palabras → `seedPhraseToMasterKey` → `adoptMasterKey`).
- `/dashboard/security` con `ChangePasswordCard` (phase machine deriving → fetching → reencrypting → submitting → done).
- `DiaryKeyContext` extendido con `masterKey` + `adoptMasterKey`. Provider hoisted a `/dashboard/layout.tsx` para que la unlock sobreviva navegación.

**Mobile:**

- `SeedPhraseModal` (RN Modal con misma lógica).
- `UnlockGate` con modo seed paridad web.
- `(tabs)/security.tsx` accesible desde Perfil → "Cambiar contraseña".
- `DiaryKeyProvider` hoisted a `(tabs)/_layout.tsx`. masterKey RAM-only en mobile (subkey persistido en SecureStore como antes).

**Shared:**

- `@psico/types`: 6 tipos nuevos (`CryptoSeedAcknowledgedResponse`, `RekeyedDiaryEntry`, `PasswordChangeWithRekey*`, `DiaryRawCipher*`).
- `@psico/crypto`: re-exporta `randomBytes` para evitar que web/mobile dependan de `@noble/ciphers` directo.
- `@psico/api-client`: `diarioApi.listRawCiphers()` + `generated.ts` 58 KB → 62.1 KB.

**Bugs corregidos durante el sprint (4, cf. bitácora §5):**

1. Mobile: `crypto.getRandomValues` no tipado en RN → re-export de `randomBytes` desde `@psico/crypto`.
2. Mobile: `@noble/ciphers/webcrypto` no resoluble como import directo → mismo fix que #1.
3. `users.controller.spec.ts` esperaba 12 handlers — actualizado a 14.
4. Route order en `DiarioController`: `entries/raw-ciphers` declarado antes de `entries/:id` para evitar conflicto del path matcher.

**Smoke boot del API:** 60 rutas bajo `/api/*`. OpenAPI generate:check OK. Privacy spec OK.

**Deuda técnica abierta:**

- Sin unit tests dedicados para los 3 nuevos endpoints. Cubrir antes de cerrar Phase 1 (idempotencia del ack, mismatch del currentPassword, ownership de entry IDs, rollback de la transacción).
- Sin E2E full-circle test (encrypt → POST → decrypt con la nueva key).
- Mobile cold-start: `SeedPhraseModal` no se muestra si el usuario hace cold-start con subkey cached (masterKey null). Aceptable porque vuelve a aparecer en cualquier fresh unlock — pero un user que nunca bloquea su diario podría no verla.
- Migración `20260527110000_seed_phrase_shown_at` acumulada con las anteriores desde Sesión 9 — sin aplicar en Railway.
- Cap de 500 entries por rekey suficiente para v1, subir a 2500 cuando el feature madure.

---

### Sesión 24 — 2026-05-27 ✅ COMPLETADA — Sprint S7 SubscriptionModule

**Rama sugerida:** `feature/sprint-s7-subscription-usage`
**Tests:** 313 pasando (252 → 279 API + 34 crypto, +27 tests nuevos)
**ADRs aplicados:** ninguno nuevo (decisiones documentadas inline + bitácora §3)
**Bitácora:** [docs/informes/sprint-s7-subscription-usage.md](docs/informes/sprint-s7-subscription-usage.md)

**Decisiones del usuario lockeadas antes de implementar:**

1. `/usage` agregador único (no per-feature) — consistente con `/home`.
2. `POST /cancel` + `POST /reactivate` separados (no PATCH con action enum).
3. Counters live + cache Redis 5 min — BullMQ daily rollup escribe `BillingUsageDay` para Pulso, no para `/usage`.

**Lo que se construyó:**

**Backend — 4 endpoints nuevos:**

- `GET /api/subscriptions/usage` — agregador único (books/eco/voice/diary + quotas + period).
- `GET /api/subscriptions/invoices?limit=N` — pasa-thru a `stripe.invoices.list`.
- `POST /api/subscriptions/cancel` — Stripe `cancel_at_period_end=true` + mirror local + invalida cache.
- `POST /api/subscriptions/reactivate` — idempotente, revierte el cancel.

**Schema:** `BillingUsageDay { userId, day, booksCompleted, ecoMessages, voiceMinutes, diaryEntries }` con `(userId, day)` único. Migración `20260528000000_s7_billing_usage_day`.

**Servicios nuevos:**

- `UsageService` — agregador + cache Redis 5min con `invalidate(userId)` post cancel/reactivate.
- `PaymentService` extendido con `listInvoices/cancelAtPeriodEnd/reactivate` (delegating).
- `IPaymentProvider` interface +3 métodos requeridos; `StripeProvider` los implementa, `PayphoneProvider` los stubs.
- `quotas.ts` — `PLAN_QUOTAS` record: FREE 20/0/null, PRO 200/120/null, B2B unlimited.

**BullMQ:**

- Nueva queue `DAILY_USAGE` registrada en producer + worker.
- `JobsService.onModuleInit` registra `upsertJobScheduler` con cron `0 2 * * *` UTC.
- `DailyUsageProcessor` (worker) — fan-out single-job. Idempotente por unique key. Retry 5min/25min/2h.

**Shared:**

- `@psico/types` +14 tipos (Usage*, Invoice*, Cancel/Reactivate\*).
- `@psico/api-client` +5 métodos (`createPortalSession`, `getUsage`, `listInvoices`, `cancel`, `reactivate`). `generated.ts` 62.1 KB → 65.5 KB.

**Bugs corregidos (3, bitácora §8):**

1. `Stripe.Invoice` como namespace no resoluble en Stripe v22 CJS → derivar con `Awaited<ReturnType<...>>`.
2. `SubscriptionService` + `JobsService` specs rompieron con deps nuevas en constructor.
3. Test reactivate fallaba: fixture `sub_stripe_123` vs prisma mock `sub_1` → unificados.

**Smoke boot:** 60+ rutas mapeadas bajo `/api/*`, log "Daily usage rollup scheduled · id=daily-usage-02-utc". OpenAPI generate:check OK.

**Deuda técnica abierta:**

- Eco/Voice counters siempre 0 hasta S8/S10. Quotas YA expuestas para que el front diseñe la UI desde día 1.
- `booksCompletedThisPeriod` aproximado (no usa un `book.completedAt` real).
- Sin enforcement de quotas — los feature modules tienen que respetarlas en S8/S10.
- Sin test integration del `DailyUsageProcessor` (depende de queries Prisma reales).
- 8 migraciones acumuladas en Railway (bloqueante de deploy).
- `InvoiceSummary` no incluye `description` ni `lineItems`.
- Cache invalidation no es proactiva en writes (5min stale window aceptable v1).

---

### Sesión 25 — 2026-05-27 ✅ COMPLETADA — Sprint S8 VoiceModule

**Rama sugerida:** `feature/sprint-s8-voice`
**Tests:** 296/296 API + 34/34 crypto (279 → 296, +17 tests nuevos)
**ADRs aplicados:** ninguno nuevo (decisión documentada en bitácora §3)
**Bitácora:** [docs/informes/sprint-s8-voice.md](docs/informes/sprint-s8-voice.md)

**Decisiones del usuario lockeadas:**

1. **Ambos providers via strategy pattern** (Whisper + Deepgram) — VOICE_PROVIDER env selecciona. Whisper default.
2. **Pre-flight reject 402 + post-flight track** — protege contra abuso financiero ($$$/min).
3. **Cap 25 MB (Whisper-native)** — sin chunking server-side, deuda para v2 si UX lo pide.

**Lo que se construyó:**

**Backend — 2 endpoints nuevos:**

- `POST /api/voz/transcribe` — multipart audio → transcript. Throttle 10/min/user. Quota gates: 403 FREE, 402 over-quota.
- `POST /api/voz/usage` — reconciliación opcional cliente/server.

**Schema:** `VoiceTranscription { userId, durationSec, language, provider, createdAt }` — SOLO metadata, audio nunca se almacena (07-voz.md privacy contract). Migración `20260529000000_s8_voice_transcription`.

**Provider strategy:**

- `IVoiceProvider` interface (analog a `IPaymentProvider`).
- `WhisperProvider` — POST multipart a OpenAI `/audio/transcriptions`.
- `DeepgramProvider` — POST binario a `/v1/listen?model=nova-3`.
- `VoiceService.selectProvider()` lee `VOICE_PROVIDER` env.
- Env `superRefine` exige la API key del provider activo.

**Wire-up con S7:**

- `UsageService.voice.minutesThisPeriod` ahora SUMa `VoiceTranscription.durationSec` real (antes hardcoded 0).
- `DailyUsageProcessor` (BullMQ nightly) popula `BillingUsageDay.voiceMinutes`.
- Post-transcripción: `usageService.invalidate(userId)` busta el cache 5-min.

**Shared:**

- `@psico/types` +3 tipos (`VoiceProvider`, `VoiceTranscribeResponse`, `VoiceUsageReport*`).
- `@psico/api-client` +1 `voiceApi.transcribe(blob, { language })` + nuevo `apiClient.postFormData<T>` para multipart. `generated.ts` 65.5 KB → 67.0 KB.

**Bugs corregidos (3, bitácora §7):**

1. `Stripe.Invoice` namespace pattern reusado para `StripeInvoice` — feedback de S7.
2. Test del Whisper provider con `makeConfig(undefined)` no rechazaba — JS default-parameter sustituye `undefined`. Fix: sentinel `Symbol("unset")`.
3. `@psico/api-client` no soportaba multipart — añadido `postFormData` que skip JSON-stringify + Content-Type.

**Smoke boot:** 2 rutas nuevas mapeadas, OpenAPI generate:check OK, todos los typecheck/lint verdes.

**Deuda técnica abierta:**

- Sin chunking >25 MB (v2 con ffmpeg).
- Sin streaming Deepgram WS (v2).
- Sin idempotencia (retry duplica costo — mitiga el throttle 10/min). Idempotency-Key header en S11.
- Sin tests del DeepgramProvider (mocks anidados; cubrir cuando ops lo active).
- `OPENAI_API_KEY` y `DEEPGRAM_API_KEY` no configurados en Railway — bloqueante para deploy del módulo.
- 9 migraciones acumuladas en Railway.
- Quota cuenta por billing period (no calendar month) cuando hay sub activa — documentado, edge case aceptable.

---

### Sesión 26 — 2026-05-27 ✅ COMPLETADA — Sprint S10 AIModule conversacional (Eco)

**Rama sugerida:** `feature/sprint-s10-eco-chat`
**Tests:** 323/323 API + 34/34 crypto (296 → 323, +27 tests nuevos · 1 skipped sentinel)
**ADRs aplicados:** [0007 §C](docs/adr/0007-e2e-encryption-diario-eco.md) — Eco hybrid encryption, parcialmente.
**Bitácora:** [docs/informes/sprint-s10-eco-chat.md](docs/informes/sprint-s10-eco-chat.md)

**Decisiones del usuario lockeadas:**

1. **Hybrid encryption** — cliente envía plaintext+ciphertext, server usa plaintext in-flight para LLM/crisis y persiste solo ciphertext. Assistant en plaintext.
2. **SSE** (Server-Sent Events) como protocolo de streaming.
3. **Ambos layers de crisis detection** — regex pre-LLM + [CRISIS] sentinel del LLM.

**Lo que se construyó:**

**Backend — 6 endpoints nuevos bajo `/api/eco/*`:**

- `GET /caps` — persona (name, voice, caps).
- `GET /threads`, `POST /threads`, `GET /threads/:id`, `DELETE /threads/:id`.
- `POST /messages` — SSE stream (delta/crisis/suggestion/done/error events). Throttle 30/min/user.
- `POST /messages/:id/report` — flag bad replies (HALLUCINATION/OFF_TONE/SENSITIVE_CONTENT/CRISIS_MISHANDLED/OTHER).

**Schema:**

- `EcoThread { id, userId, titleCiphertext?, titleNonce?, lastMessageAt }`.
- `EcoMessage { id, threadId, kind (USER/ASSISTANT/CRISIS/SUGGESTION), textCiphertext?, textNonce?, assistantText?, suggestedBookId?, input/outputTokens }`.
- `EcoMessageReport { id, messageId, userId, reason enum, comment? }`.
- Backward-compat: `Conversation` y `ConversationMessage` siguen vivos para `/ai/chat`.

**Crisis detection (dos layers):**

- **Layer 1** — `isCrisisText(plaintext)` regex con patrones unambiguos (`suicid`, `quitarme la vida`, `no quiero vivir`, inglés). Si match → emit `crisis` event, persiste `EcoMessage` con `kind=CRISIS`, NO llama al LLM.
- **Layer 2** — system prompt instruye al LLM a responder EXCLUSIVAMENTE con `[CRISIS]` como primer token si detecta señales. Streaming pipeline aborta + reemplaza con canned message.

**Quotas (`PLAN_QUOTAS.eco`):**

- FREE: 10 user-messages por UTC-day.
- PRO/ANNUAL: 200 user-messages por billing period.
- B2B: unlimited.

**Wire-up con S7:** 🎉 cierra el último counter de `/usage`:

- `UsageService.eco.messagesThisPeriod` ahora cuenta `EcoMessage` con `kind=USER`.
- `DailyUsageProcessor` popula `BillingUsageDay.ecoMessages` nightly.
- Post-mensaje: `usageService.invalidate(userId)` busta cache 5-min.

**Shared:**

- `@psico/types` +9 tipos (`EcoMessageKind`, `EcoPersona`, `EcoSseEvent` union, etc.).
- `@psico/api-client`: nuevo `ecoApi` con SSE consumer (`sendMessage` usa fetch + reader, parser de event/data frames). `generated.ts` 67.0 KB → 72.2 KB.

**Privacy invariant:** `eco.privacy.spec.ts` enforce no `logger.*`/`console.*` referencia `textPlaintext`, `textCiphertext`, `textNonce`, `titleCiphertext`, ni `titleNonce`.

**Bugs corregidos (3, bitácora §7):**

1. `Subject.complete()` en `finally` antes del error event → quota gate test veía 0 eventos. Fix: try/catch INSIDE el runner, emit error inline, complete una vez al final.
2. `UsageService` spec mock faltaba `ecoMessage.count`. Añadido al helper.
3. Anthropic SDK mock con `stream.on("text", ...)` necesitó drenar chunks vía `Promise.resolve().then` para que el listener se registre antes.

**Smoke boot:** 7 rutas nuevas mapeadas, OpenAPI generate:check OK, todos los typecheck/lint/privacy verdes.

**Deuda técnica abierta:**

- History parcial del user en LLM (solo current turn + assistant past turns; user past turns son ciphertext, server no puede decrypt). v2 con client-side summary.
- Sin frontend UI (chat screen web + mobile pendiente).
- `intent: "suggest"` no diferencia el system prompt todavía.
- Sin resumen de hilo cada 20 mensajes (design 08-eco.md §thread).
- Sin tests del LLM-sentinel path (layer 2). Layer 1 cubierto.
- 10 migraciones Prisma + 3 API keys (ANTHROPIC/OPENAI/DEEPGRAM) + RESEND_API_KEY + REDIS_URL sin configurar en Railway — bloqueante de deploy.
- `Conversation` viejo + `/ai/chat` siguen vivos. Cleanup en sprint separado cuando el front migre.

---

### Sesión 27 — 2026-05-27 ✅ COMPLETADA — Sprint front-fase1 (Mi Plan UI)

**Rama sugerida:** `feature/sprint-front-fase1`
**Tests:** 323/323 API + 34/34 crypto (sin cambios — sprint orientado a UI)
**Bitácora:** [docs/informes/sprint-front-fase1-mi-plan.md](docs/informes/sprint-front-fase1-mi-plan.md)

**Decisión del usuario:** scope reducido a "Mi Plan (web + mobile) primero" (de las 4 opciones disponibles). Voz y Eco UI quedan para sprints separados.

**Lo que se construyó:**

**Web (`apps/web`):**

- Server actions `cancelSubscriptionAction(formData)` + `reactivateSubscriptionAction()` con `revalidatePath("/dashboard/plan")`.
- Componentes nuevos en `src/components/dashboard/plan/`:
  - `UsageCards.tsx` — Server Component puro, 4 mini-cards (libros/eco/voz/diario) con progress bars y formato i18n.
  - `InvoicesList.tsx` — Server Component, tabla con date/amount/status pill/PDF link. Empty state.
  - `SubscriptionActions.tsx` — Client Component, modal de cancel con textarea de razón (480 chars), ReactivateButton conditional.
- `/dashboard/plan/page.tsx` paraleliza 4 fetches (`/me`, `/plans`, `/usage`, `/invoices`). `dynamic = "force-dynamic"`.

**Mobile (`apps/mobile`):**

- Componentes paridad en `src/components/dashboard/plan/`:
  - `UsageCards.tsx` — grid 2x2.
  - `InvoicesList.tsx` — lista stack con `Linking.openURL` para PDF.
  - `SubscriptionActions.tsx` — Card con badge, fecha, 3 botones, modal RN custom (no `Alert.prompt` por incompatibilidad Android).
- `(tabs)/plan.tsx` ahora orquesta `loadAll()` con `RefreshControl` pull-to-refresh + `onChanged` callback para invalidación manual.

**Shared (`@psico/api-client`):**

- `subscriptionApi.getMySubscription()` añadido (faltaba — el endpoint existe desde S4 pero el cliente nunca lo había wrapped).

**Bugs corregidos (3, bitácora §5):**

1. `Colors.sage[700]` no existe en theme mobile (solo `50/100/400/500/600`). Fix: usar 600.
2. `getMySubscription` faltaba en api-client. Añadido sin breaking changes.
3. TS strict null check en `inv.pdfUrl` — guards correctos en web (ternario) y mobile (`!` post-guard).

**UX trade-offs:**

- UsageCards visible para FREE como preview educativo ("vas a desbloquear esto").
- Cancel reason capture como free-text (no taxonomy todavía — esperar 50-100 cancels para data-driven design).
- Color rojo + progress bar rojo cuando `current >= quota` (sutil, sin gritar).
- Pull-to-refresh solo en mobile; web confía en `revalidatePath`.

**Smoke verification:**

- API tests 323/323 (sin cambios).
- Web/mobile typecheck + lint clean.
- Web `pnpm build` compila sin errores.
- OpenAPI generate:check OK.

**Deuda técnica abierta:**

- Sin tests UI dedicados (Vitest + React Testing Library). Esperar a tener más componentes para amortizar setup.
- Mobile `Linking.openURL` Stripe Portal no usa deep-link return → user vuelve manualmente. v2 requiere Universal Links setup.
- Web `<table>` no es responsive narrow (aceptable — desktop-first).
- Sin error toast global; cancel error aparece dentro del modal.

---

### Sesión 28 — 2026-05-27 ✅ COMPLETADA — Sprint front-voz (Voice UI)

**Rama sugerida:** `feature/sprint-front-voz`
**Tests:** 323/323 API + 34/34 crypto (sin cambios — sprint UI)
**Bitácora:** [docs/informes/sprint-front-voz.md](docs/informes/sprint-front-voz.md)

**Lo que se construyó:**

**Web:**

- `src/lib/voice/use-recorder.ts` — Hook MediaRecorder con state machine. Hard cap 10 min. Sin pausa/resume v1.
- `src/lib/voice/handoff.ts` — sessionStorage read-and-delete para pasar transcript a Diario.
- `src/components/dashboard/voz/VozRecorder.tsx` — Client Component orquestador con sub-components inline (Idle/Recording/Stopped/Transcribing/Ready/Errors).
- `/dashboard/voz/page.tsx` — Server shell con `?return=…` (default /dashboard/diario).
- ActiveComposer extendido con botón "🎙️ Dictar" + `useEffect` para `consumeVoiceHandoff` al mount.

**Mobile:**

- `expo-av@~15.0.0` instalado.
- `src/lib/voice/handoff.ts` — singleton in-memory (no AsyncStorage por privacidad).
- `(tabs)/voz.tsx` — paridad de state machine con web. `Audio.Recording.HIGH_QUALITY` preset. Registrado con `href: null`.
- Diario composer extendido con botón "🎙️ Dictar" + `useFocusEffect` para consumir handoff al regainar foco.

**Decisiones de diseño (bitácora §3):**

1. Handoff por storage (sessionStorage web, singleton mobile) — privacy default, no en URL/disk.
2. Single-take v1 — no pausa/resume.
3. Sin waveform — dot rojo + timer.
4. Cap 10 min cliente vs 25 MB server — UX honesta + cost containment.
5. Mobile usa `{uri,name,type}` shape vs Blob (Android pre-12 mishandle boundary).

**Error states cubiertos:** 403 PRO_REQUIRED, 402 QUOTA_EXCEEDED, 413 TOO_LARGE, 415 FORMAT, network, permission-denied, unsupported.

**Bugs corregidos (2):** `ApiError.status` → `statusCode`. Unused `blob` variable cleanup.

**Verificación:** API tests 323/323 (sin cambios), web/mobile typecheck + lint clean, web build clean, OpenAPI in sync.

**Deuda técnica abierta:**

- Sin tests UI dedicados.
- No waveform / no pausa-resume / no streaming partial transcript.
- Web fetch bypassa apiClient (no retry-on-401-refresh para flow voice).
- `OPENAI_API_KEY` / `DEEPGRAM_API_KEY` no configurados en Railway — bloqueante deploy.

---

### Sesión 29 — 2026-05-27 ✅ COMPLETADA — Sprint front-eco (Eco chat UI)

**Rama sugerida:** `feature/sprint-front-eco`
**Tests:** 323/323 API + 34/34 crypto (sin cambios — sprint UI)
**Bitácora:** [docs/informes/sprint-front-eco.md](docs/informes/sprint-front-eco.md)

**Lo que se construyó (último UI sprint de Fase 1):**

**Shared:**

- `DiaryKeyContext` extendido con `ecoKey` (derivado de masterKey vía HKDF/ECO_KEY_INFO en unlock + adoptMasterKey; zerificado en lock). Web + mobile paridad.
- Mobile `diaryKeyStore.saveEco/loadEco` para persistir en SecureStore. `clear()` borra ambas keys.
- `@psico/api-client`: nuevo `apiClient.getAccessToken()` público (necesario para el SSE bypass).

**Web (`apps/web`):**

- `/dashboard/eco/page.tsx` — Server shell paraleliza `/eco/caps` + `/eco/threads`.
- `EcoShell.tsx` — Client orchestrator, gates por ecoKey, auto-create thread vacío al landing.
- `ThreadRail.tsx` — sidebar con title decryption inline.
- `ChatArea.tsx` — message history + composer + SSE consumer + crisis handling.
- `CrisisModal.tsx` — non-dismissable banner con tel: deep link.
- `_DashboardShell` nav: nuevo item "🌿 Eco".
- `@psico/api-client` añadido como dep de web.

**Mobile (`apps/mobile`):**

- `(tabs)/eco/index.tsx` — chat completo, single screen.
- `KeyboardAvoidingView` iOS; `ScrollView.scrollToEnd` auto-scroll.
- `ThreadRailModal` (bottom-sheet idiomático mobile, no sidebar permanente).
- `CrisisModal.tsx` — paridad web con `Linking.openURL("tel:...")`.
- Eco registrado como tab visible con ícono `leaf` entre Diario y Mi plan.

**Decisiones (bitácora §4):**

1. Single context para diary + eco — masterKey deriva ambos.
2. Rail como sidebar permanente en web, modal bottom-sheet en mobile.
3. Hotline `tel:` deep link en ambas plataformas (one tap to dial en crisis).
4. Auto-scroll instant (web) / animated (mobile) — RN renderiza más lento que red.
5. Title decryption con fallback "🔒 Hilo cifrado" para password-rotation edge cases.

**Bugs corregidos (3):** `@psico/api-client` no era dep de web (añadido). `react-hooks/exhaustive-deps` rule no instalada en web (refactor a `useRef`). `apiClient.getAccessToken()` no existía (añadido).

**Privacy invariants:**

- `textPlaintext` SOLO va in-flight; nunca persiste cliente OR server.
- USER messages persisten cifrados; ASSISTANT/CRISIS persisten plaintext (LLM-generados).
- Title cipher rotation-tolerant (fallback graceful).

**Smoke verification:** API tests 323/323 (sin cambios), web/mobile typecheck + lint clean, web build clean, OpenAPI in sync.

**Deuda técnica abierta:**

- Sin tests UI dedicados (mismo argumento sprints anteriores).
- Reports UI no implementado (backend listo desde S10).
- No thread title generation (cliente cifrando primer msg → enviar como title).
- Sin paginación de mensajes (cargamos primera página de 50).
- Web api-client singleton no configurado (solo sendMessage usa baseUrl+token explícitos).
- Sin retry on SSE network disconnect mid-stream.
- `ANTHROPIC_API_KEY` no configurado en Railway — bloqueante deploy del módulo.

---

### Sesión 30 — 2026-06-01 ✅ COMPLETADA — Deploy a Railway + incident recovery + 3 bugfixes

**Rama:** `fix/deploy-prisma-corruption`
**Bitácora:** [docs/informes/deploy-2026-06-01-incident.md](docs/informes/deploy-2026-06-01-incident.md)

**Síntoma:** primer deploy a Railway desde Sesión 8. El servicio del API servía código pre-Sprint 0.A: `/api/health` 404 porque el global prefix `/api` (Sesión 11) no estaba en producción. Dos `railway up` fallaron con "Deploy failed".

**Causa raíz:** archivos `migration.sql` corruptos con `Loaded Prisma config from prisma.config.ts.` como primera línea literal (Prisma 7 imprime esa línea informativa a stdout al cargar `prisma.config.ts`; se filtró por pipe/redirect mal hecho al generar las migraciones). En Railway, `prisma migrate deploy` lo ejecutó como SQL → `ERROR: syntax error at or near "Loaded"`.

**Lo que se hizo:**

- `sed -i` para limpiar los archivos afectados (`20260526180000_s5_books_*` y `20260526210000_s6_diary_*`).
- `prisma migrate resolve --rolled-back` para reset del estado en Postgres.
- Re-deploy con migraciones limpias.
- `apps/api/railway.json` con `buildCommand: "pnpm install --frozen-lockfile && pnpm --filter @psico/api... build"` + `preDeployCommand: "pnpm --filter @psico/api migrate:deploy"`.
- `apps/web/vercel.json` con `installCommand: "cd ../.. && corepack enable && pnpm install --frozen-lockfile"`.

**3 bugfixes a posteriori:**

1. **Redirect propagation en Next.js layouts** — `serverFetch` lanza `redirect('/login')` pero los `catch {}` lo swallowaban. Fix: helper `isNextThrow(err)` en `apps/web/src/lib/api.server.ts` y re-throw en `dashboard/layout.tsx` + `biblioteca/[idOrSlug]/page.tsx`.
2. **Stripe price IDs reales** — pendiente, tarea del usuario.
3. **Pre-commit hook contra "Loaded Prisma config"** — `scripts/check-migration-sql.sh` que rechaza cualquier `migration.sql` cuya primera línea no sea SQL válida. Hooked vía `husky/.husky/pre-commit`.

**Smoke verification post-fix:**

- `GET /api/health` → 200 OK.
- Prisma migraciones aplicadas (8 acumuladas).
- Worker provisionado como segundo Railway service.
- Smoke walk con el usuario: register → unlock Diario → Eco chat ✅.

**Deuda técnica abierta:**

- Stripe price IDs reales (bugfix #2 sigue pending).
- `pnpm-lock.yaml` quedó duplicado (767 líneas) por `-X ours` merge — corregido con `pnpm install --no-frozen-lockfile`.

---

### Sesión 31 — 2026-06-02 ✅ COMPLETADA — Sprint S11 BillingModule + GET /api/plan + GET /api/billing/return

**Rama:** `feature/sprint-s11-billing-cleanup`
**Tests:** 323/323 API + 34/34 crypto (sin cambios — sprint sin lógica nueva en cripto)
**Bitácora:** [docs/informes/sprint-s11-billing-cleanup.md](docs/informes/sprint-s11-billing-cleanup.md)

**Decisión gigante:** NO movemos `apps/api/src/subscription/` físicamente — creamos `apps/api/src/billing/` que **reusa** los services del legacy module. El legacy controller queda activo con headers `Deprecation: true` + `Sunset` por 90 días según ADR 0006. Cuando esa ventana cierre (2026-08-31), una sesión futura colapsa todo a `billing/`.

**Lo que se construyó:**

**Backend:**

- `apps/api/src/billing/` nuevo con controller que delega a `SubscriptionService` + `UsageService` + `PaymentService`.
- `GET /api/billing/checkout-session` · `POST /api/billing/customer-portal` · `GET /api/billing/usage` · `GET /api/billing/invoices` · `POST /api/billing/cancel` · `POST /api/billing/reactivate` · `GET /api/billing/return`.
- **`GET /api/plan` envolvente** — agrega `/me + /plans + /usage + /invoices` en una sola request (consistente con `/api/home`).
- **`GET /api/billing/return`** — callback post-checkout que detecta status (paid/processing/failed) y produce mensaje accionable. Sin Universal Links en mobile, sin deep-link gymnastics.
- **Webhook doble exposure:** `/api/billing/webhook` + `/api/subscriptions/webhook` (legacy) ambos válidos por 90d.

**Cliente:**

- `packages/api-client/src/billing.ts` nuevo. `subscriptionApi` queda `@deprecated`.
- `generated.ts` 65.5 KB → 67.0 KB.

**Web:** `/dashboard/plan` migrado a `billingApi.getPlan()` (1 request en lugar de 4).
**Mobile:** `(tabs)/plan` migrado igual.

**Smoke verification:**

- API tests 323/323.
- OpenAPI in sync.
- Web typecheck + lint OK, build OK.
- Mobile typecheck + lint OK.

**Deuda técnica abierta:**

- Sunset 2026-08-31 del path `/api/subscriptions/*`.
- Stripe price IDs reales (bugfix #2 sigue pending).

---

### Sesión 32 — 2026-06-02 ✅ COMPLETADA — Sprint S6 LectorModule backend

**Rama:** `feature/sprint-s6-lector`
**Tests:** 348/349 (323 anteriores + 25 nuevos, 1 skipped sentinel)
**Bitácora:** [docs/informes/sprint-s6-lector.md](docs/informes/sprint-s6-lector.md)

**Lo que se construyó (último backend core de Phase 1):**

Cierra el core product que faltaba: la pantalla del **Lector** real. Hasta hoy `/dashboard/biblioteca/[slug]` mostraba metadata + lista de capítulos pero los capítulos no se podían leer porque su contenido no existía en DB. Este sprint introduce `ChapterBlock` (bloques tipados que reemplazan `Chapter.body String`), highlights, annotations, reading session heartbeat y audio signed URL — los 9 endpoints del diseño `docs/design/handoff/05-lector.md`.

**Schema (`apps/api/prisma/schema.prisma`):**

- `ChapterBlock { id, chapterId, order, kind, content, meta?, createdAt, updatedAt }`.
- `Highlight { id, userId, blockId, startOffset, endOffset, color, note? }`.
- `Annotation { id, userId, blockId, text }`.
- `ReadingSession { id, userId, chapterId, lastBlockId?, progressPct, timeSpentSec, completedAt? }`.
- Enums: `ChapterBlockKind` (PARAGRAPH/HEADING/QUOTE/PAUSE/EXERCISE), `HighlightColor` (YELLOW/BLUE/PINK).
- Migración `20260602100000_s6_lector_*` aditiva.

**Por qué `ChapterBlock` en lugar de `Chapter.body String`:**

1. Highlights/annotations anclan a un block ID estable, no a rangos en un string que cambia con cada edición editorial.
2. Audio playback puede mapearse por block ID (timestamps).
3. Renderizado tipado por bloque (un PAUSE no es un PARAGRAPH).

**Endpoints (9 nuevos):**

- `GET /api/lector/:bookId/:order` — fetcha capítulo + bloques + highlights/annotations del user + reading session.
- `PATCH /api/lector/session` — heartbeat cada 5s.
- `POST /api/lector/session/complete` — marca completedAt + dispara cascade en bookProgress.
- `GET/POST/PATCH/DELETE /api/lector/highlights` — CRUD.
- `GET/POST/PATCH/DELETE /api/lector/annotations` — CRUD.
- `PATCH /api/user/reader-preferences` — theme/font/fontSize/lineHeight.

**Seed:** 30 ChapterBlocks reales para los 2 libros ancla (Emociones en Construcción + Familias Ensambladas).

**Cliente:** `lectorApi`, `highlightsApi`, `annotationsApi`. `generated.ts` 67.0 KB → 72.0 KB.

**Smoke verification:**

- API tests 348/349 (323 → 348, +25 nuevos).
- OpenAPI in sync.
- Migración aplicada en producción Railway.

**Deuda técnica abierta:**

- Audio playback URLs: signed por R2, TTL 1h. No streaming, expone direct URL.
- `ChapterBlock.content` plaintext (no E2E) — books son contenido público licenciado.
- Sin búsqueda full-text en blocks (postgres `tsvector` candidate).

---

### Sesión 33 — 2026-06-02 ✅ COMPLETADA — Sprint S6-front Reader UI (web + mobile)

**Rama:** `feature/sprint-s6-front-lector`
**Tests:** 348/349 backend (sin cambios — sprint UI puro)
**Bitácora:** [docs/informes/sprint-s6-front-lector.md](docs/informes/sprint-s6-front-lector.md)

**Lo que se construyó (último UI de Fase 1):**

**Web — `/dashboard/biblioteca/[idOrSlug]/lector/[chapterOrder]`:**

- `page.tsx` Server Component — pre-fetcha el chapter con `serverFetch('/lector/:bookId/:order')` para first-paint con contenido real.
- `LectorShell.tsx` — Client orchestrator. Owns todos los state slices: highlights, annotations, prefs, selection, session. Optimistic UI on todas las mutaciones.
- `BlockRenderer.tsx` — Renderiza cada `ChapterBlockKind` con estilos del prototype `Lector.html`. Cada block expone `data-block-id` para hit-testing.
- `HighlightPopover.tsx` — Popover flotante anclado al `selection.rect`. 3 swatches (YELLOW/BLUE/PINK) + botón "✎ Nota".
- `AnnotationsPanel.tsx` — Side sheet derecho con composer + lista + inline edit + delete con confirm. Filtrable por bloque.
- `ReaderPreferencesModal.tsx` — Aa-style settings sheet (theme + font + fontSize + lineHeight).
- `use-heartbeat.ts` — Hook que dispara `PATCH /api/lector/session` cada 5s. Pausa cuando `document.hidden`. `keepalive: true` para que el último beat sobreviva navegación.

**Mobile:** vista view-only del lector + heartbeat + annotations CRUD via long-press. Web tiene la selección + highlights; mobile defiere a v2 (text selection en RN requiere libraries adicionales).

**Wire del "Leer →":** `ChaptersList.tsx` (detalle del libro) ahora envuelve cada row en `<Link href={\`/dashboard/biblioteca/${bookSlug}/lector/${ch.n}\`}>`.

**Smoke verification:**

- API tests 348/349 (sin cambios).
- Web typecheck + lint OK.
- Mobile typecheck + lint OK.

**Deuda técnica abierta:**

- Mobile text selection + highlight creation.
- Reader audio playback (audio URL ya viene del backend).
- Sin tests UI dedicados.

---

### Sesión 34 — 2026-06-03 ✅ COMPLETADA — Sprint S4-front Onboarding UI

**Rama:** `feature/sprint-s4-front-onboarding`
**Tests:** 348/349 backend (sin cambios)
**Bitácora:** [docs/informes/sprint-s4-front-onboarding.md](docs/informes/sprint-s4-front-onboarding.md)

**Lo que se construyó:**

Backend del onboarding estaba vivo desde Sesión 16 (Sprint S4) con 11 endpoints + 3 modelos Prisma + catálogos seeded. Hasta hoy ningún usuario nuevo lo veía — entraban al `/dashboard` directamente sin contexto, sin firstName, sin reco de libro inicial. Este sprint cierra el gap UI.

**Backend (cambio mínimo):**

- `UserMeResponse.onboardingState: { completedAt, skippedAt, tourCompletedAt } | null` — single source of truth.
- Sin migración Prisma (modelo `OnboardingState` ya existía desde S4).

**Web (`apps/web/src/app/(onboarding)/`):**

- 5-step route group con layout gating: Welcome → Motivos → Mood → Perfil → Recomendación.
- Server actions en cada step: `saveStep1Action(motivosIds)`, `saveStep2Action(moodId)`, `saveStep3Action(firstName, voicePreference)`, `closeOnboarding()`.
- Middleware en `apps/web/middleware.ts` redirige users sin onboarding a `/onboarding`.

**Mobile (`apps/mobile/app/(onboarding)/`):**

- 5 pantallas paridad con state machine.
- Tabs layout gating en `(tabs)/_layout.tsx` redirige a `/onboarding` si no `completedAt && !skippedAt`.

**Smoke verification:**

- API tests 348/349 (sin cambios).
- Web typecheck + lint OK, build OK.
- Mobile typecheck + lint OK.

**Deuda técnica abierta:**

- Tour overlay (paso 5 del design dice "tour" — quedó como `tourCompletedAt: null`).
- Reco copy puede mejorar con A/B test cuando hay datos.

---

### Sesión 35 — 2026-06-03 ✅ COMPLETADA — Sprint S10 PatronesModule + UI

**Rama sugerida:** `feature/sprint-s10-patrones`
**Tests:** 356/356 API + 34/34 crypto (348 → 356, +8 nuevos · 1 skipped sentinel)
**Bitácora:** [docs/informes/sprint-s10-patrones.md](docs/informes/sprint-s10-patrones.md)

**Decisiones lockeadas:**

1. Pro-only **soft-lock** (200 + `locked: true`), no 403. Mismo patrón que `home.ecoMoment`.
2. Aggregation **in-process** sobre plaintext metadata (`mood`, `tags`, `createdAt`). Cripto E2E del Diario solo protege `body`/`excerpt`.
3. `WeeklySummary` **persiste** con `@@unique([userId, weekStart])`. v1 narrative rule-based; LLM-backed cuando AIModule lo permita.
4. **Sincrónico**, no BullMQ. Aggregation <50ms para 90d.
5. `shareWithTherapist` queda **stub** hasta TherapyModule v2.

**Lo que se construyó:**

**Backend — 3 endpoints `/api/patrones/*`:**

- `GET /` → soft-lock FREE o full aggregate (moodMap + hourMood + weeklySummary + period descriptor).
- `POST /weekly-summary/regenerate` → 200 con summary · 403 FREE · 422 NOT_ENOUGH_ENTRIES (<7 weekly entries).
- `POST /share-with-therapist` → stub.

**Schema:** `WeeklySummary { userId, weekStart, headline, narrative, entriesUsed, generatedAt }`. Migración `20260604120000_s10_weekly_summary` ya aplicada en prod.

**`@psico/types` +12 tipos** (PatronesPeriod, PatronesResponse, PatronesMoodMapDay, PatronesHourMoodBucket, PatronesWeeklySummary, etc.).

**8 unit tests:** FREE soft-lock · PRO aggregation · hourMood buckets · fallback swatch · regenerate 403/422/upsert · share stub.

**Web (`apps/web/src/app/dashboard/patrones/page.tsx` + 3 components):**

- `MoodHeatmap.tsx` — calendar strip first-to-last ISO con `warm-100` para gap days.
- `HourMoodChart.tsx` — 24-bar horizontal chart, dominant mood per hour.
- `WeeklySummaryCard.tsx` — Client Component lavender gradient, regenerate handler con 422 inline.
- Header con tabs `?period=30d|90d|1y` como `<Link>` (zero-JS).
- Paywall card lavender gradient para FREE → CTA `/dashboard/plan`.
- Sidebar `_DashboardShell` extendido con `📊 Patrones`.

**Mobile (`apps/mobile/app/(tabs)/patrones.tsx` single-screen):**

- Tabbar item nuevo con `stats-chart` icon (6 ítems totales).
- Mismo state machine: loading | error | locked (paywall) | empty (<7) | full Pro.
- Pull-to-refresh, period tabs como Pressable chips, regenerate handler.

**Cliente:** `patronesApi` con 3 métodos. `generated.ts` regenerated, `generate:check` OK.

**Smoke verification:**

- API tests 356/356.
- @psico/crypto tests 34/34.
- Web typecheck + lint OK · Mobile typecheck + lint OK.
- OpenAPI in sync.

**Deuda técnica abierta:**

- `composeNarrative` rule-based v1 (placeholder LLM).
- Sin cache 5-min de getPatrones (justificable cuando period=1y).
- `shareWithTherapist` stub hasta TherapyModule v2.
- Mobile tabbar a 6 ítems — re-evaluar si se siente apretado.
- WeeklySummary nunca borra rows viejas (~104/año, no crítico).

---

### Sesión 36 — 2026-06-03 ✅ COMPLETADA — Sprint B (pulir Phase 1)

**Rama sugerida:** `feature/sprint-b-polish`
**Tests:** 356/356 API + 34/34 crypto (sin cambios — sprint UI/UX puro).
**Bitácora:** [docs/informes/sprint-b-polish.md](docs/informes/sprint-b-polish.md)

**Lo que se construyó (3 pulidos sobre el Eco chat):**

1. **Reports UI Eco (web)** — `ReportMessageModal` con 5 razones (HALLUCINATION/OFF_TONE/SENSITIVE_CONTENT/CRISIS_MISHANDLED/OTHER) + comentario opcional 500c. Botón "Reportar" muted bajo cada assistant bubble, filtered out local optimistic IDs.
2. **Paginación Eco (web)** — botón "↑ Mensajes anteriores" al tope cuando `hasMore`. Snapshot `scrollHeight + scrollTop` → fetch con `?cursor=oldestId` → prepend → restore vía `requestAnimationFrame`. Scroll-to-bottom effect respeta `loadingMore` para no re-anclar al fondo.
3. **Reports UI Eco (mobile)** — long-press 400ms en assistant bubble → Modal RN con misma lista de razones. Flash toast 4s al tope post-submit.

**Decisiones:**

- Botón visible vs context-menu (web): no-discoverable en touch.
- Long-press en mobile: gesture idiomático.
- Modal con radio-select sobre `Alert.alert`: 5 opciones + comentario opcional no caben en Alert.
- Mobile pagination diferido: data muestra threads cortos en v1.
- Flash 4s no bloqueante.

**Sin cambios:**

- Backend (endpoint `POST /eco/messages/:id/report` listo desde S10).
- `@psico/types` (EcoMessageReportReason ya existía).
- `@psico/api-client` (`reportMessage()` y `cursor` param ya existían).

**Smoke verification:**

- API tests 356/356.
- @psico/crypto 34/34.
- Web typecheck + lint OK · Mobile typecheck + lint OK.
- OpenAPI in sync.

**Deuda técnica abierta:**

- Mobile pagination si threads crecen.
- Edit/withdraw de un report.
- UI tests con Vitest + RTL (sprint propio).
- Tour overlay onboarding (sprint propio).
- Reports admin dashboard (Pulso v2).

---

### Sesión 37 — 2026-06-03 ✅ COMPLETADA — Sprint S37 Tour overlay onboarding

**Rama sugerida:** `feature/sprint-37-tour`
**Tests:** 356/357 API + 34/34 crypto (sin cambios — sprint UI).
**Bitácora:** [docs/informes/sprint-37-tour.md](docs/informes/sprint-37-tour.md)

**Decisión clave:** Backend ya tenía los 2 endpoints (`GET /api/onboarding/tour`, `POST /api/onboarding/tour/complete`) y el catálogo de steps desde Sesión 16. Sprint S37 monta los clientes web + mobile, cerrando `tourCompletedAt` que vivía en `null` en producción. Patrones añadido como 5° step (post-S35).

**Decisiones:**

1. Tour solo dispara con `completedAt && !tourCompletedAt`. Skip explícito del onboarding ⇒ no tour.
2. `showTour` se decide server-side (en layout), no por componente — single source of truth.
3. Persistencia vía `tourCompletedAt` en server, no localStorage — multi-device + analytics gratis.
4. Web: spotlight + coachmark sobre nav items. Mobile: modal centrado (tabs abajo no se prestan a highlight sin Reanimated/blur).
5. Click backdrop = Saltar (dismissal explícito + barato).
6. `Saltar` y `Terminar` ambos POST a `/tour/complete`; diferencia es `stepsCompleted` reportado.

**Lo que se construyó:**

**Backend:**

- `apps/api/src/onboarding/constants.ts` — agregado step 5 `target: "patrones"`.

**Web:**

- `apps/web/src/app/dashboard/_TourOverlay.tsx` — Client Component (nuevo). Fetch del catálogo + DOM query + spotlight + coachmark + state machine de steps.
- `apps/web/src/app/dashboard/_DashboardShell.tsx` — extendido con `tourTarget` por nav item + `data-tour-target` attribute + nueva prop `showTour`.
- `apps/web/src/app/dashboard/layout.tsx` — computa `showTour` y lo pasa al shell.

**Mobile:**

- `apps/mobile/src/components/TourOverlay.tsx` — RN Modal con paridad de state machine.
- `apps/mobile/app/(tabs)/_layout.tsx` — extrae `tourCompletedAt` de `/user/me` + monta `<TourOverlay>` post-Tabs.

**Smoke verification:**

- API tests 356/356.
- @psico/crypto 34/34.
- Web typecheck + lint OK · Mobile typecheck + lint OK.
- OpenAPI in sync.

**Deuda técnica abierta:**

- Mobile no highlightea tabs (decisión de scope — agregar con Reanimated/expo-blur si UX lo pide).
- Sin animación entre steps.
- No vuelve a aparecer si user lo cierra (intencional, pero podría añadirse botón "Volver a ver el tour" en Seguridad).
- `tourStepsCompleted` no se surface — primer panel de funnel cuando Pulso v2 aterrice.
- Tour es por user (no por device) — install mobile post-tour-web no lo dispara.

---

### Sesión 38 — 2026-06-03 ✅ COMPLETADA — Sprint S38 LLM-backed WeeklySummary

**Rama sugerida:** `feature/sprint-38-weekly-narrative`
**Tests:** 358/359 API + 34/34 crypto (356 → 358 · +2 nuevos · 1 skipped sentinel)
**Bitácora:** [docs/informes/sprint-38-llm-weekly.md](docs/informes/sprint-38-llm-weekly.md)

**Lo que se construyó:**

Reemplaza el `composeNarrative` rule-based del `PatronesService.regenerateWeeklySummary` con una llamada al LLM (Claude Sonnet 4.6 via `AIService`). El endpoint, request shape y response shape quedan idénticos — todo cambia bajo el capó.

**Backend:**

- `apps/api/src/ai/ai.service.ts` — nuevo `generateWeeklyNarrative(stats)` + `WEEKLY_SYSTEM_PROMPT` cacheable + parser `parseWeeklyOutput`.
- `apps/api/src/patrones/patrones.module.ts` — importa `AIModule`.
- `apps/api/src/patrones/patrones.service.ts` — inyecta AIService; nuevo `buildNarrative()` try LLM → catch fallback rule-based; helper `computeWeeklyStats()` module-level que centraliza el payload.
- `findMany` extendido con `tags: true` (plaintext metadata).

**Decisiones:**

1. Sonnet 4.6 (no Haiku) — 1×/semana/user, costo despreciable, tono pesa más.
2. Max tokens 512 + cache_control ephemeral en system prompt.
3. Format estricto `HEADLINE:`/`NARRATIVE:` parseado deterministic.
4. Fallback automático ante CUALQUIER error (key, network, parse, 5xx).
5. Tags incluidos (top 5) — plaintext desde S6, semánticos.
6. Sin cap por user (upsert sobre weekStart hace rate-limit natural).
7. Shape `WeeklySummary` sin cambios — consumers no se tocan.

**Privacy hard:** el LLM **nunca** ve `textCiphertext`, body, o texto del diario. Solo metadata categórica (entryCount, dominantMood, moodCounts, topTags, weekStartIso). Test explícito enforces que las keys del payload son exactamente esas — sin `textCiphertext`, sin `body`.

**Tests nuevos:**

- "calls the LLM with aggregated stats and persists its output" + verificación de privacy keys.
- "falls back to the rule-based composer when the LLM call throws" verifica que el headline contiene el mood dominante.

**Smoke verification:**

- API tests 358/358 (+1 skipped sentinel).
- @psico/crypto 34/34.
- API typecheck + lint OK (4 warnings preexistentes, sin errores nuevos).
- OpenAPI in sync (no shape changes).

**Deuda técnica abierta:**

- Sin cap Redis-backed por user/día (justificable cuando costos lo pidan).
- Sin telemetría en BillingUsageDay del LLM cost.
- Sin A/B entre LLM vs rule-based (pinned para Pulso v2).
- Prompt no usa `lastWeekSummary` como contexto editorial.
- Idioma español hardcoded.

---

### Sesión 39 — 2026-06-04 ✅ COMPLETADA — Sprint S39 UI tests web (Vitest + RTL)

**Rama sugerida:** `feature/sprint-39-web-ui-tests`
**Tests:** 24/24 web nuevos + 358/359 API + 34/34 crypto.
**Bitácora:** [docs/informes/sprint-39-web-ui-tests.md](docs/informes/sprint-39-web-ui-tests.md)

**Lo que se construyó:**

Primera capa de tests UI para `apps/web`. Setup completo Vitest + RTL + jsdom + jest-dom + user-event en el workspace, más cobertura de 5 componentes críticos del producto Phase 1.

**Setup:**

- Dev deps: `vitest@^2`, `@vitejs/plugin-react@^4`, `@testing-library/react@^16`, `@testing-library/jest-dom@^6`, `@testing-library/user-event@^14`, `jsdom@^25`.
- `vitest.config.ts` + `vitest.setup.ts` (jest-dom matchers + cleanup global).
- Scripts: `test` (run once) + `test:watch`.

**Tests creados:**

- `UsageCards` — 6 tests: null state, 4 cards renderizadas, progress bar aria-label, over-quota highlight, `ilimitado`, `no incluido`.
- `WeeklySummaryCard` — 4 tests: null state CTA, render con summary, 422 inline error, regenerate success.
- `ReportMessageModal` — 5 tests: render, radio + counter, POST con shape correcto, error inline, Cancelar.
- `MoodHeatmap` — 4 tests: empty state, cells por día consecutivo, gap-fills warm-100, heading.
- `TourOverlay` — 5 tests: first step, advance, Terminar (stepsCompleted=N), Saltar (stepsCompleted=actual), empty catalog dismiss silencioso.

**Decisiones:**

1. Vitest sobre Jest — mismo runner que API/crypto, sin context switch.
2. jsdom v25 sobre happy-dom — fricción default del ecosistema.
3. `globals: true` para `describe/it/expect` sin imports.
4. `vi.mock("next/navigation")` para `useRouter`.
5. `vi.mock("@psico/api-client")` para mockear cliente sin tocar red.
6. `vi.spyOn(globalThis, "fetch")` cuando el componente usa fetch directo.
7. Sin tests de Server Components (Next runtime complejo).
8. Sin coverage thresholds — sprint para sembrar, no enforce.

**Smoke verification:**

- Web tests 24/24 en 1.35s.
- Web typecheck + lint OK.
- API tests 358/358 (sin cambios).
- @psico/crypto 34/34.
- OpenAPI in sync.

**Deuda técnica abierta:**

- Sin tests para Client Components grandes (LectorShell, ChatArea Eco, EcoShell).
- Sin tests para hooks custom (use-heartbeat, useDiaryKey).
- Sin coverage thresholds.
- Wire de `pnpm test` web al workflow CI pendiente.
- Mobile UI tests (RN Testing Library) — sprint propio.
- Tests integration con MSW — cuando se justifique fidelidad.

---

### Sesión 40 — 2026-06-04 ✅ COMPLETADA — Sprint S40 UI tests mobile (Jest + RNTL + jest-expo)

**Rama sugerida:** `feature/sprint-40-mobile-ui-tests`
**Tests:** 16/16 mobile nuevos + 24/24 web + 358/359 API + 34/34 crypto.
**Bitácora:** [docs/informes/sprint-40-mobile-ui-tests.md](docs/informes/sprint-40-mobile-ui-tests.md)

**Lo que se construyó:**

Cierra la simetría que faltaba después de S39 (web): setup completo Jest + jest-expo + RN Testing Library en `apps/mobile` + cobertura de 3 componentes presentacionales críticos paralelos a los del web.

**Setup:**

- Dev deps: `jest@^29.7.0`, `jest-expo@~52.0.6`, `@testing-library/react-native@^12.9.0`, `react-test-renderer@18.3.1`, `@types/jest`, `@types/react-test-renderer`.
- `babel.config.js` con `babel-preset-expo` para Jest.
- `jest.config.js` con preset `jest-expo`, `setupFilesAfterEnv`, testMatch, transformIgnorePatterns **pnpm-safe** (regex con `(.*/)?<pkg>` que matchea cualquier profundidad), moduleNameMapper `@/*`.
- `jest.setup.ts` con `extend-expect` matchers + mock de `@expo/vector-icons` (el real falla con `loadedNativeFonts.forEach is not a function`).
- Scripts: `test` (`jest --passWithNoTests`) + `test:watch`.

**Tests creados:**

- `UsageCards mobile` — 6 tests: null state, 4 cards, ilimitado, no incluido, "de N", date range.
- `InvoicesList mobile` — 5 tests: null return, empty state, render con invoices, `Linking.openURL` con spy, omite botón cuando pdfUrl es null.
- `TourOverlay mobile` — 5 tests: first step, advance, Terminar con stepsCompleted=N, Saltar con index actual, empty catalog dismiss silencioso.

**Decisiones:**

1. Jest + jest-expo, no Vitest — RN babel preset no portable a Vitest.
2. transformIgnorePatterns pnpm-safe — sin esto, Flow types de `@react-native/js-polyfills` rompen el parser.
3. `babel.config.js` explícito — Jest no comparte el resolver de Metro.
4. Mock de `@expo/vector-icons` global en setup — render real necesita Expo's font-loading bridge.
5. `setupFilesAfterEnv` (no "setupFilesAfterEach" — no existe).
6. `@testing-library/react-native/extend-expect` para matchers.
7. Sin tests de screens completos con `expo-router` — diferido a S41.

**Smoke verification:**

- Mobile tests 16/16 en 1.7s.
- Mobile typecheck + lint OK.
- Web tests 24/24 (sin cambios).
- API tests 358/358 (sin cambios).
- @psico/crypto 34/34.

**Deuda técnica abierta:**

- Sin tests para screens completos con `expo-router` (requieren harness con Stack/Tabs mocked).
- Sin tests para `_layout.tsx` (useAuth + useDiaryKey context providers).
- Sin coverage thresholds (sembramos infra; floor 60% en sprint propio).
- Sin integración a CI workflow (cubre el sprint que sigue).
- Sin tests del crypto context ni del auth context.
- Reanimated mock no añadido (no needed v1; agregar cuando atravesemos animaciones).

---

### Sesión 41 — 2026-06-04 ✅ COMPLETADA — Sprint S41 CI tests por workspace + coverage opt-in

**Rama sugerida:** `feature/sprint-41-ci-wire-tests`
**Tests:** 16/16 mobile + 24/24 web + 358/359 API + 34/34 crypto (sin cambios — sprint CI).
**Bitácora:** [docs/informes/sprint-41-ci-wire-tests.md](docs/informes/sprint-41-ci-wire-tests.md)

**Lo que se construyó (cierra deuda técnica S39+S40):**

Hace visible en el GitHub Actions UI que cada workspace tiene su propia suite y status independientes. Añade coverage opt-in en web y mobile como infraestructura para floors futuros.

**CI workflow:**

- `.github/workflows/ci.yml` Test job reescrito — reemplaza el step monolítico `Test (affected)` con **4 steps named**:
  - `Test · API (Vitest + Nest unit)`
  - `Test · Crypto (Argon2id + AEAD roundtrip)`
  - `Test · Web (Vitest + RTL + jsdom)`
  - `Test · Mobile (Jest + jest-expo + RNTL)`
- Cada uno `pnpm turbo run test --filter=@psico/<name>` para preservar cache `.turbo`.
- `--affected` removido del flow CI: la safety net (TODOS los workspaces SIEMPRE) vale más que ahorrar ~40s.

**Coverage opt-in:**

- Web: `apps/web/vitest.config.ts` con `test.coverage` provider `v8` + reporter `text`/`json-summary`. Script `test:cov`. Dev dep `@vitest/coverage-v8@^2`.
- Mobile: `apps/mobile/jest.config.js` con `collectCoverageFrom: src/**/*.{ts,tsx}` + reporter `text`/`json-summary`. Script `test:cov`.
- Ambos warn-only (sin thresholds). Smoke local OK: MoodHeatmap 100% · UsageCards 100% · WeeklySummaryCard 97.8% (web); UsageCards 100% · InvoicesList 100% · TourOverlay 100% (mobile).

**Decisiones:**

1. Split named en lugar de un step monolítico — un fallo no esconde el status de los demás.
2. `turbo run test --filter` por workspace (no `pnpm --filter`) — preserva cache.
3. Sin `--affected` en CI — la safety net vale los segundos.
4. Coverage capability, no gate v1 — cuando crezcamos sobre 60% lines en archivos cubiertos, activar floor real.
5. Provider v8 en web (vitest), istanbul default en mobile (jest).
6. No coverage en API ni crypto (tests sólidos ya, ROI bajo).

**Smoke verification:**

- API tests 358/358 + 1 skipped sentinel · @psico/crypto 34/34 · Web 24/24 · Mobile 16/16.
- Web `test:cov` emite tabla con percentages por archivo.
- Mobile `test:cov` emite tabla equivalente.
- YAML válido (`python3 -c "import yaml; yaml.safe_load(...)"`).

**Deuda técnica abierta:**

- Coverage floors quedan en warn-only — activar `thresholds.lines: 60` cuando cobertura sea >60% en archivos cubiertos.
- Coverage en API + crypto sin wireado — agregar si queremos dashboard global.
- Coverage dashboard (Codecov / Artifact upload) no integrado — pendiente justificación.
- Tests de Client Components grandes (ChatArea, LectorShell, EcoShell) siguen sin cubrir.
- Tests de screens completos con `expo-router` siguen diferidos.

---

### Sesión 42 — 2026-06-04 ✅ COMPLETADA — Sprint S42 Pulso v2 · Admin reports Eco

**Rama sugerida:** `feature/sprint-42-pulso-reports`
**Tests:** 363/364 API + 34/34 crypto (358 → 363, +5 nuevos · 1 skipped sentinel).
**Bitácora:** [docs/informes/sprint-42-pulso-reports.md](docs/informes/sprint-42-pulso-reports.md)

**Lo que se construyó:**

Primera surface de **Pulso v2** — back-office para revisar reportes de mensajes de Eco. Design completo lista 6 vistas + 15 endpoints; este sprint shipea SOLO Reports inbox porque (a) la data ya se acumula sin surface, (b) tiene la privacy story más simple.

**Backend:**

- Nuevo `PulsoModule` con 2 endpoints ADMIN-only:
  - `GET /api/pulso/reports/eco/summary` — counts por reason (zero-fill).
  - `GET /api/pulso/reports/eco?reason=...&limit=...&cursor=...` — paginado, includes assistant snippet + threadId.
- `RolesGuard + @RequiredRole("ADMIN")` a nivel clase. PSYCHOLOGIST NO basta.
- Cursor pagination (peek-ahead con `take: limit + 1`).
- 5 unit tests: summary zero-fill, summary aggregation, list shape sin ciphertext, pagination, reason filter.

**Tipos + cliente:**

- `@psico/types` +4 shapes (`PulsoReportReason`, `PulsoReportRow`, `PulsoReportListResponse`, `PulsoReportSummary`).
- `@psico/api-client` `pulsoApi` con `getEcoSummary` + `listEcoReports`.
- `generated.ts` 92.5 KB → 94.2 KB.

**Web (`apps/web/src/app/dashboard/admin/reports/page.tsx`):**

- Server Component con gate `if user.role !== ADMIN → redirect("/dashboard")`.
- Pre-fetch summary + first page con `Promise.all`.
- `ReasonChips` con counts + active state via querystring.
- `ReportsList` con badges colored por reason + comment + assistant snippet trimmed + IDs truncados (8 chars).
- Sidebar nav: `ADMIN_NAV_ITEMS` separado, renderizado solo cuando `user?.role === "ADMIN"` con eyebrow "Pulso · Admin".

**Privacy hard:**

- El response **no contiene** ningún ciphertext (USER messages siguen cifrados).
- Solo expone assistant text (plaintext LLM output) trimmed a 240 chars.
- Test explícito verifica `JSON.stringify(row)` NO contiene "textCiphertext"/"textNonce".
- Admin ve userId + threadId truncados, sin email/PII.

**Decisiones:**

1. ADMIN-only (no PSYCHOLOGIST) — Pulso es operacional, no clínico.
2. Cursor pagination (más robusto que offset cuando rows crecen rápido).
3. Default limit 50, cap 100 — admin tooling.
4. Frontend gate redundante del backend gate (defensive).
5. Mobile out-of-scope — Pulso es desktop-only en v1.

**Smoke verification:**

- API tests 363/363 + 1 skipped sentinel.
- @psico/crypto 34/34.
- Typecheck + lint OK en API + Web.
- OpenAPI `generate:check` in sync.
- Boot del API muestra `/api/pulso/reports/eco/summary` y `/api/pulso/reports/eco` mapped.

**Deuda técnica abierta:**

- Resto de Pulso v2 (5 vistas adicionales) — diferido, requieren agregación nocturna.
- Sin filtros por rango de fecha en list.
- Sin "marcar como revisado" — añadir `status` field cuando volumen lo justifique.
- Sin export CSV.
- Sin link "Ver thread completo" en UI.
- Mobile companion diferido hasta que un admin lo pida.

---

### Sesión 43 — 2026-06-05 ✅ COMPLETADA — Sprint S43 Push infrastructure (device tokens + Expo)

**Rama sugerida:** `feature/sprint-43-notifications`
**Tests:** 370/371 API + 34/34 crypto (363 → 370, +7 nuevos · 1 skipped sentinel).
**Bitácora:** [docs/informes/sprint-43-notifications.md](docs/informes/sprint-43-notifications.md)

**Scope re-evaluado:** sprint planificado con (a) push infra + (b) WeeklyDigest + (c) InactiveNudge. Scope final: solo (a) — los processors requieren cron orchestration en worker.ts + BullMQ delayed jobs + email templates, eso se merece sprint propio (S44). S43 cierra **todo el plumbing**; los processors aterrizan en S44 con la infra ya cocinada.

**Schema:**

- Enum `DevicePlatform { EXPO, WEB }`.
- Model `DeviceToken { id, userId, platform, token @unique, deviceLabel?, createdAt, lastSeenAt }`.
- `User.deviceTokens DeviceToken[]` + `User.lastNudgedAt DateTime?` (para S44).
- Migración aditiva `20260605200000_s43_device_tokens`.

**Backend:**

- `push.service.ts` — plain fetch sobre Expo Push API (sin `expo-server-sdk`). Retorna `PushReceipt[]` con `invalidToken` flag para self-cleaning de DeviceNotRegistered.
- `devices.controller.ts` — `POST /api/notifications/devices` (upsert idempotente) + `DELETE /api/notifications/devices/:id`.
- NotificationsModule extendido. 7 unit tests.

**Mobile:**

- Deps: `expo-notifications` + `expo-device`.
- `push-registration.ts` con permission flow + token + POST.
- `pushIdStore` en SecureStore.
- `AuthContext`: `useEffect([user])` registra; logout revoca.

**Tipos + cliente:**

- 3 shapes nuevos, `notificationsApi` cliente.
- `generated.ts` 94.2 → 96.1 KB.

**Decisiones:**

1. Plain fetch sobre expo-server-sdk — ~400KB ahorrados.
2. `invalidToken` en receipt para self-cleaning.
3. Upsert por `@unique(token)` — idempotent + account-switch safe.
4. Mobile registra en `useEffect([user])`.
5. `pushIdStore` en SecureStore para revoke en logout.
6. No web push v1, no Live Activities (iOS-only).
7. `lastNudgedAt` declarado pre-S44 (evita 2 migrations).

**Smoke verification:**

- API tests 370/371. API + Web + Mobile typecheck + lint OK. OpenAPI in sync.

**Deuda técnica abierta:**

- **S44** — WeeklyDigestProcessor + InactiveNudgeProcessor.
- Sin UI de opt-in/out.
- Sin Expo receipts poller.
- Web push (VAPID) post-v1.

---

### Sesión 44 — 2026-06-05 ✅ COMPLETADA — Sprint S44 Notification processors

**Rama sugerida:** `feature/sprint-44-notification-processors`
**Tests:** 383/384 API + 34/34 crypto (370 → 383, +13 nuevos · 1 skipped sentinel).
**Bitácora:** [docs/informes/sprint-44-notification-processors.md](docs/informes/sprint-44-notification-processors.md)

**Lo que se construyó:**

Cierra la deuda de S43 — entrega los dos processors prometidos sobre la infra de push ya cocinada.

- **WeeklyDigestProcessor** — lunes 07:00 UTC. Email digest via Resend a usuarios con `weeklyReport=true` + push via PushService a quienes también tengan `dailyReminder=true` con device tokens. 7 unit tests.
- **InactiveNudgeProcessor** — nightly 18:00 UTC. Busca users con ≥1 entry alguna vez + sin actividad 3+ días + `dailyReminder=true` + `lastNudgedAt` null o > 4 días. Push solamente (no email diario). 6 unit tests.
- **Email template** `weekly-digest.template.ts` con stats en lista + CTA Patrones + "no activity" branch.
- **2 queues nuevas** (`WEEKLY_DIGEST`, `INACTIVE_NUDGE`) registradas en producer + worker.
- **2 crons** en `JobsService.onModuleInit` con retry policy.

**Decisiones:**

1. UTC en todos los crons — timezone-aware diferido hasta tener base que lo justifique.
2. Digest = email + push; Nudge = push solo.
3. `weeklyReport` controla email; `dailyReminder` gates push (flags independientes).
4. **Privacy hard:** digest NUNCA incluye texto del diario, solo categorical counts + tags (plaintext).
5. `lastNudgedAt` solo bump si receipt OK; if all stale, deja al user disponible para re-nudge.
6. Stale-token pruning inline en ambos processors (self-healing, sin job adicional).
7. Fanout en proceso (no per-user jobs) — mismo patrón que `DailyUsageProcessor`.
8. `dryRun` flag en InactiveNudge para ops sandboxing.
9. `patronesUrl` hardcoded a Vercel URL (refactor cuando lleguen custom domains).

**Smoke verification:**

- API tests 383/384.
- API typecheck + lint OK (4 warnings preexistentes).
- OpenAPI in sync (sin cambios al wire).

**Deuda técnica abierta:**

- Timezone-aware schedules (multi-fanout per-tz).
- Sin UI de opt-in/out en Settings.
- Sin Resend opens tracking ni Expo receipt poller.
- `SILENCE_DAYS`/`MIN_DAYS_BETWEEN_NUDGES` hardcoded.
- WeeklySummary (S38) no se wirea en el digest semanal.

---

### Sesión 45 — 2026-06-05 ✅ COMPLETADA — Sprint S45 Notifications UI + WeeklySummary wire

**Rama sugerida:** `feature/sprint-45-notifications-ui`
**Tests:** 384/385 API + 34/34 crypto (383 → 384, +1 nuevo · 1 skipped sentinel).
**Bitácora:** [docs/informes/sprint-45-notifications-ui.md](docs/informes/sprint-45-notifications-ui.md)

**Lo que se construyó:**

Cierra la **UX gap** que S43+S44 abrieron — el user ya tiene controles para opt-in/out de cada tipo de notification + wire del WeeklySummary (S38) dentro del digest email (cierra deuda S44).

**Cliente:**

- Nuevo `@psico/api-client/users.ts` con `usersApi.getMe()` + `usersApi.updateNotifications()`.

**Backend (sin tocar endpoints):**

- `weekly-digest.template.ts` extendido con `narrative?: { headline, body }` block lavender ABOVE stats.
- `WeeklyDigestProcessor` ahora `findUnique` sobre `weeklySummary(userId, weekStart)` y pasa al template si existe.
- +1 test verifica wire + privacy.

**Web (`/dashboard/notifications`):**

- Server Component pre-fetcha `/user/me`.
- `NotificationsForm` Client Component con 5 toggles + reminderTime input.
- Server action `updateNotificationsAction` con `revalidatePath`.
- Optimistic save + flash + inline error.
- Sidebar item "🔔 Notificaciones".

**Mobile (`/(tabs)/notifications`):**

- Switch nativos + TextInput para reminderTime + optimistic save.
- Shortcut card "Notificaciones" en profile screen antes de Seguridad.
- Registered con `href: null` (deep-link only desde Perfil).

**Decisiones:**

1. Optimistic UI sin botón Save — toggle = save inmediato.
2. Flash "Guardado" 2.5-3s.
3. Errores inline globales (no per-row).
4. Narrative ABOVE stats en email — editorial cálido primero, cifras después.
5. Wire WeeklySummary en lookup-only, NO genera (PatronesService es el productor).
6. No tocar backend — endpoint `PATCH /api/user/notifications` existía desde S9.

**Smoke verification:**

- API tests 384/385.
- Typecheck + lint OK en API + Web + Mobile.
- OpenAPI in sync.

**Deuda técnica abierta:**

- Sin tests UI para los componentes settings.
- `reminderTime` no aplica timezone (conecta cuando S44 deuda TZ aterrice).
- Sin "Enviar email de prueba".
- Sin `pushEnabled` separado de `dailyReminder`.
- WeeklySummary no se auto-genera el viernes para el digest del lunes.

---

### Sesión 46 — 2026-06-05 ✅ COMPLETADA — Sprint S46 Auto-generate WeeklySummary

**Rama sugerida:** `feature/sprint-46-auto-weekly-summary`
**Tests:** 392/393 API + 34/34 crypto (384 → 392, +8 nuevos · 1 skipped sentinel)
**Bitácora:** [docs/informes/sprint-46-auto-weekly-summary.md](docs/informes/sprint-46-auto-weekly-summary.md)

**Lo que se construyó (cierre del loop S38 → S44 → S45):**

Hasta S45, el flujo era: S38 genera narrative LLM al click, S44 manda digest lunes 07:00 UTC, S45 lee `WeeklySummary` SI existe. La fila casi nunca existía → digest casi nunca incluía editorial. S46 lo cierra con un cron que pre-genera la fila los domingos 23:00 UTC para que cuando el digest del lunes la busque, la encuentre.

**Backend:**

- `QueueName.WEEKLY_SUMMARY_GENERATION` + payload + `RUN_WEEKLY_SUMMARY_GENERATION` job name en `queue-names.ts`.
- `JobsService.onModuleInit` registra cron `0 23 * * 0 UTC` (Sunday 23:00 UTC). Retry 3/exp 5min/25min/2h.
- `JobsModule.registerQueue` + `WorkerAppModule.registerQueue` extendidos.
- `WorkerAppModule` ahora importa `PatronesModule` (cascade: `AIModule` + `PrismaModule`) para que el worker pueda invocar el LLM.
- `WeeklySummaryGenerationProcessor` — fan-out + retry shell. Query Pro+ users con `weeklyReport=true`, llama `PatronesService.regenerateWeeklySummary(userId, plan)` per user. Swallow per-user errors:
  - `NOT_ENOUGH_ENTRIES` → contador `skippedNotEnough`, continue.
  - `ForbiddenException` (race con plan change) → log + continue.
  - Cualquier otro → contador `failed`, log + continue.
- `dryRun=true` short-circuita los LLM calls (útil ops cuando Anthropic spend está near-cap).

**Decisiones:**

1. Domingo 23:00 UTC (no viernes) — cubre semana completa Mon→Sun ISO + 8h buffer antes del digest lunes 07:00.
2. Reusar `PatronesService.regenerateWeeklySummary` en lugar de duplicar — processor solo es fan-out + error isolation.
3. Candidate set: Pro+ con `weeklyReport=true` — FREE devuelve 403, weeklyReport=false el digest skipea de todas formas.
4. Failure isolation per-user — un LLM 5xx no aborta la run.
5. Idempotente — upsert sobre `(userId, weekStart)` significa retries seguros.
6. Worker importa PatronesModule — Anthropic SDK boota en worker; si key falta, fallback rule-based per user.

**Tests (+8):**

- `weekly-summary.processor.spec.ts` — 7 tests: unknown job, where-clause shape + per-user calls, NOT_ENOUGH_ENTRIES swallowed, ForbiddenException swallowed, arbitrary error swallowed, dryRun, empty candidates.
- `jobs.service.spec.ts` — +1 test asserts cron `weekly-summary-sunday-23-utc` + pattern `0 23 * * 0` + job name + retry policy. Constructor del spec actualizado a 7 args.

**Sin cambios:**

- Schema, migración, tipos compartidos, OpenAPI surface (cron interno).
- UI (botón manual "Regenerar" sigue ahí para casos antes del cron).

**Privacy invariant preservado:**

- ADR 0007 intacto. `computeWeeklyStats` opera solo sobre `mood` + `tags` + `createdAt`.
- LLM recibe `{ entryCount, dominantMood, moodCounts, topTags, weekStartIso }` — nunca body, nunca cipher.
- Processor S46 delega 100% al `PatronesService` que ya tiene el invariant cubierto.

**Deuda técnica abierta:**

- Timezone-aware scheduling (S44 deuda sigue abierta).
- Sin telemetría LLM cost en `BillingUsageDay`.
- Sin alerting si el worker está caído un domingo.
- `WeeklyDigestProcessor.lastDigestSentAt` sigue sin tracking (idempotencia del digest).
- Sin diff between weeks anterior/actual en el prompt LLM.

---

### Sesión 47 — 2026-06-05 ✅ COMPLETADA — Sprint S47 Web Push (VAPID)

**Rama sugerida:** `feature/sprint-47-web-push`
**Tests:** 400 API + 24 web + 34 crypto (392 → 400, +8 nuevos · 1 skipped sentinel)
**Bitácora:** [docs/informes/sprint-47-web-push.md](docs/informes/sprint-47-web-push.md)

**Lo que se construyó:**

Cierra la simetría mobile/web del push. Mobile tenía push real desde S43; web se quedaba sin notifications fuera del email. Después de este sprint, ambos transports están en producción detrás de la misma interfaz.

**Backend:**

- `web-push@^3.6.7` + `@types/web-push` deps.
- Script `pnpm --filter @psico/api gen:vapid` — one-shot para generar el VAPID keypair y los 3 envs a stdout.
- `envSchema` extendido con `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` + `VAPID_SUBJECT` (todos opcionales — half-set state rejected por `superRefine`).
- `RegisterDeviceDto.token` length: 256 → 2048 (para serialized PushSubscription).
- `PushService` rewrite a dual-platform:
  - Inyecta `ConfigService` para leer VAPID.
  - Particiona tokens por shape: ExponentPushToken / web: / unknown.
  - `sendExpo` (lógica S43 intacta) + nuevo `sendWeb` (web-push lib, Promise.allSettled).
  - 404/410 del Web Push service → `invalidToken` para pruning automático.
  - `ensureVapid()` memoiza el setup de claves.
  - `parseWebToken()` exportado para tests.

**Web:**

- `apps/web/public/sw.js` — service worker mínimo (push + notificationclick). Sin caching de assets — feature dedicado.
- `apps/web/src/lib/web-push.ts` — `detectWebPushSupport`, `urlBase64ToUint8Array`, `subscribeWebPush(apiBase, accessToken)`, `unsubscribeWebPush(...)`.
- `apps/web/src/components/dashboard/notifications/WebPushToggle.tsx` — Client Component con state machine de 7 phases (loading/unsupported/blocked/off/on/submitting/error). Auth via `apiBase + accessToken` props (patrón EcoShell).
- `/dashboard/notifications` ahora renderiza `<WebPushToggle>` ARRIBA del form.

**Decisiones clave:**

1. `web-push` lib oficial sobre custom JWT/AES-GCM — implementar a mano son ~500 líneas cripto delicado.
2. Token shape `web:<JSON>` para reusar la columna `DeviceToken.token` existente.
3. VAPID env trio: tolerate "todos vacíos" (web push disabled), reject half-set.
4. SW dedicado a push (no Workbox / no offline caching) — versionado por comentario.
5. Lazy + memoized VAPID init en el service.
6. `Promise.allSettled` para fan-out a cada push service (cada sub hits endpoint distinto).
7. Auth via props (no `apiClient` singleton) — mismo patrón que EcoShell, paridad con cookies del web.
8. `BufferSource` cast manual para satisfacer TS lib.dom — documentado en línea.

**Tests (+8 API):**

- `push.service.spec.ts` extendido: constructor a 1 arg (ConfigService mock), `vi.mock("web-push")` con hoisted spies.
- 5 tests nuevos: web sin VAPID, web envía + receipt ok, web 410 → invalidToken, web malformado → invalidToken, orden preservado en mixed batch.
- 4 tests para `parseWebToken`.

**Privacy / security:**

- VAPID private key vive solo en Railway env (API + worker). Nunca en git, nunca en Vercel.
- Web Push payloads se cifran in-transit (ECDH + AES-GCM) — push services intermedios no ven title/body. Solo el browser con la subscription key descifra.
- DiaryEntry ciphertext sigue sin entrar en notifications (ADR 0007 intacto).

**Deuda técnica abierta:**

- Generar VAPID en prod (`pnpm gen:vapid`) y configurar Railway (API + worker) + Vercel (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`). Sin esto el toggle muestra "Falta configurar VAPID".
- Sin tests del SW — requiere Playwright E2E con push test endpoint.
- No re-prompt programático tras `denied` (limitación del spec del browser).
- Sin retry on web push per-sub failure (BullMQ retry global solo).
- iOS Safari < 16.4 sin Web Push; 16.4+ requiere PWA instalada.
- Tour S37 sigue sin re-trigger; idem deuda timezone-aware schedules.

---

### Sesión 48 — 2026-06-05 ✅ COMPLETADA — Sprint S48 Pulso v2 · Overview

**Rama sugerida:** `feature/sprint-48-pulso-overview`
**Tests:** 404/405 API + 24 web + 34 crypto (400 → 404, +4 nuevos · 1 skipped sentinel)
**Bitácora:** [docs/informes/sprint-48-pulso-overview.md](docs/informes/sprint-48-pulso-overview.md)

**Lo que se construyó:**

Segunda surface de Pulso v2 después del reports inbox (S42). Admin tiene ahora un dashboard de "cómo va la plataforma" en una sola pantalla con KPIs agrupados en 4 secciones: Users · Engagement · Content · Business.

**Backend:**

- `@psico/types`: 6 nuevos shapes (`PulsoOverviewResponse` + 4 blocks + `PulsoOverviewPeriod`).
- `PulsoService.getOverview()` agregado al servicio existente. Cache Redis 5min (key global `pulso:overview`).
- 4 bloques en el response:
  - **Users**: total + newToday + newThisWeek + newThisMonth.
  - **Engagement**: DAU/WAU/MAU (distinct users con cualquier actividad en la ventana).
  - **Content**: diaryEntries · ecoMessages USER · ecoCrisis · voiceMinutes · readingSessions (todos last 7d).
  - **Business**: paidUsers (PRO/ANNUAL/B2B) + reportsBacklog (total reports en v1).
- `countActiveUsers(since)` private — une distinct userIds de 4 tablas via `Set<userId>` en aplicación.
- `RedisModule` importado en `PulsoModule`.
- `GET /api/pulso/overview` ADMIN-only.

**Cliente:** `pulsoApi.getOverview()`. OpenAPI regenerado.

**Web:**

- `KpiCard.tsx` componente compacto (label/value/helper/accent — danger/warning/success).
- `/dashboard/admin/overview/page.tsx` Server Component con grid de KPIs. ADMIN gate doble (backend + frontend redirect). `accent="danger"` para crisis count cuando > 0.
- Sidebar nav: "📊 Pulso · Overview" ARRIBA de "📋 Pulso · Reports".

**Decisiones clave:**

1. Rolling windows (24h/7d/30d) — no calendar boundaries.
2. Sin sparklines v1 — `recharts` no justificable para 2-3 curvas.
3. Cache Redis 5min single global key.
4. Active = diary OR eco USER OR voice OR reading. Dedupe via Set en aplicación.
5. `paidUsers` por `User.plan` (no chequea `Subscription.status`).
6. `reportsBacklog = total` v1.
7. Privacy invariant FUERTE — test explícito.

**Tests (+4):** zero state · aggregation · cache hit · privacy invariant.

**Privacy preservada:**

- Response NUNCA contiene `userId`/`email`/IP/snippet.
- ADMIN-only doble gate: backend `RolesGuard + @RequiredRole("ADMIN")` + frontend redirect.

**Deuda técnica abierta:**

- Sin time series / sparklines — sprint propio cuando exista tabla `PlatformMetricDaily`.
- DAU/WAU/MAU via Set en aplicación — escalable hasta ~100k MAU.
- Sin "vs período anterior" delta.
- `paidUsers` no chequea `Subscription.status` — confiamos en `User.plan` por webhook.
- `reportsBacklog = total` v1.
- Cache 5min no invalida en writes.

---

### Sesión 49 — 2026-06-06 ✅ COMPLETADA — Sprint S49 Pulso v2 · Reports resolution flow

**Rama sugerida:** `feature/sprint-49-reports-resolved`
**Tests:** 411/412 API + 24 web + 34 crypto (404 → 411, +7 nuevos · 1 skipped sentinel)
**Bitácora:** [docs/informes/sprint-49-reports-resolved.md](docs/informes/sprint-49-reports-resolved.md)

**Lo que se construyó (cierre del loop S42 → S48 → S49):**

Cierra el loop de admin operations sobre Pulso v2. Después de S42 (inbox) y S48 (overview), el admin podía VER reports pero no MARCAR nada. S49 entrega resolución idempotente + tabs de filtro + UI inline + cache invalidation.

**Schema (`EcoMessageReport`):**

- 3 columnas nuevas: `resolvedAt DateTime?`, `resolvedBy String?`, `resolutionNote String?`.
- Índice compuesto `@@index([resolvedAt, createdAt])` para que el count del backlog (S48) se mantenga barato.
- Migración aditiva `20260606000000_s49_report_resolution`. Rows existentes son implícitamente "open".

**Backend:**

- `markResolved(reportId, adminUserId, note?)` — idempotente (re-resolving sobreescribe). Throws `NotFoundException("REPORT_NOT_FOUND")` si no existe. Busta cache `pulso:overview`.
- `markUnresolved(reportId)` — symmetric inverse, limpia los 3 campos.
- `listEcoReports({ ..., status })` con default `open`. `statusWhereClause` helper module-level.
- `getEcoReportSummary(status?)` propaga el filtro.
- `getOverview.business.reportsBacklog` ahora narrow a `where: { resolvedAt: null }` — **cierra deuda S48**.
- Bug-fix de paso: `readingSession` usaba `updatedAt` (no existe) — corregido a `lastSeenAt`.

**2 endpoints nuevos** bajo `/api/pulso/reports/eco/:id/`:

- `POST /resolve` (idempotente)
- `POST /unresolve`

ADMIN-only doble gate (heredado del controller).

**Tipos compartidos:**

- `PulsoReportRow` extendido con resolución.
- `PulsoReportStatus = "open" | "resolved" | "all"`.
- `PulsoMarkResolvedRequest { note?: string }`.

**Cliente:** `pulsoApi.markResolved(id, body)` y `markUnresolved(id)`. `listEcoReports` con propagación de status.

**Web:**

- Server actions `markReportResolvedAction` y `markReportUnresolvedAction` con `revalidatePath` de reports + overview.
- `StatusTabs.tsx` zero-JS tab strip (`<Link>` × 3).
- `ResolveRowActions.tsx` Client Component con state machine: composer de nota opcional + botón "Marcar resuelto" / "Reabrir" + optimistic `useTransition` + inline error.
- `ReportsList.tsx` extendido con `<ResolveRowActions row={row} />` por row.
- `/dashboard/admin/reports/page.tsx` parsea `?status=…`, fetcha con filtro, renderiza `<StatusTabs>`.

**Decisiones clave:**

1. Resolución idempotente, no transición de estado — re-marking sobreescribe.
2. Default `status=open` en list + summary. Admin landea en inbox accionable.
3. `statusWhereClause` helper module-level → spread-able sin nullish checks.
4. Cache invalidation post mutation (sin esto, KPI del backlog stale 5min).
5. `revalidatePath` toca reports + overview (cierra el loop visual).
6. UI server-driven con tabs + querystring (zero JS); composer de nota inline Client Component.
7. Note inline, no modal — triage de muchos rows seguidos es más rápido.

**Tests (+7):** backlog narrow · markResolved happy · markResolved 404 · markUnresolved · status filter open/resolved/all.

**Privacy preservada:**

- Doble gate ADMIN backend + frontend.
- `resolutionNote` es texto admin-side; no toca cripto del Diario.
- Privacy invariant del Overview NO afectado.

**Deuda técnica abierta:**

- Sin tests UI dedicados para ResolveRowActions / StatusTabs.
- `resolvedBy` no se renderiza en UI (falta join al User).
- Sin auditoría de cambios (admin A → B → A perdemos el historial).
- Sin bulk resolve.
- Mobile no tiene este flow.
- Sin email "report nuevo" para admins.

---

### Sesión 50 — 2026-06-08 ✅ COMPLETADA — Sprint S50 Pulso v2 · Time series + sparklines

**Rama sugerida:** `feature/sprint-50-pulso-timeseries`
**Tests:** 422/423 API + 24 web + 34 crypto (411 → 422, +11 nuevos · 1 skipped sentinel)
**Bitácora:** [docs/informes/sprint-50-pulso-timeseries.md](docs/informes/sprint-50-pulso-timeseries.md)

**Lo que se construyó (cierre visual del Overview):**

Cierra la deuda más visible de S48 ("sin time series / sparklines" + "sin vs período anterior delta"). Entrega tabla materializada de snapshots diarios + cron nightly + extensión del Overview.

**Schema (`PlatformMetricDaily`):**

- Row per UTC day. PK `day`. 11 columns: users (total/new/paid), engagement (dau), content (diary/eco/ecoCrisis/voice/reading), pulso ops (reportsOpened/reportsResolved).
- Migración aditiva — tabla empieza vacía; el cron la llena desde mañana.

**Backend:**

- `QueueName.PLATFORM_SNAPSHOT` + `RUN_PLATFORM_SNAPSHOT` + payload.
- `JobsService.onModuleInit` registra cron `30 2 * * *` UTC.
- `PlatformSnapshotProcessor` — resuelve "yesterday in UTC" (override via `targetDay`), computa 4 bloques en paralelo, upserts en `day` PK. `dryRun: true` no escribe.
- `PulsoService.buildSeriesAndDeltas(now)` — 30-day window zero-filled + `percentDelta` last-7 vs prev-7 (clamp 999, null branches).
- `getOverview` response extiende con `series` + `deltas`. Cache 5min hereda.

**Tipos compartidos:**

- `PulsoOverviewSeries` (7 metrics × number[]).
- `PulsoOverviewDeltas` (5 metrics × number | null).
- `PulsoOverviewResponse` extendido (backward-compat).

**Web:**

- `Sparkline.tsx` — inline SVG polyline + opcional fill, sin libs externas.
- `DeltaBadge.tsx` — chip ↑/↓% con color sage/rose. `inverted` flag para métricas tipo "más = peor".
- `KpiCard.tsx` extendido con props opcionales `series?`, `delta?`, `deltaInverted?`. Backward-compat.
- `/dashboard/admin/overview` — 6 sparklines + 5 deltas wired.

**Decisiones clave:**

1. Tabla separada de `BillingUsageDay` (platform-wide vs per-user, DAU no es suma).
2. Snapshot de "ayer" no "hoy" — closed window, idempotente.
3. Cron 02:30 UTC — justo después del billing rollup.
4. 30-day window default.
5. Last-7 vs prev-7 para delta — menos ruidoso.
6. Clamp delta a 999 cuando prev=0.
7. Sparkline inline SVG — 0 KB runtime.
8. `KpiCard` backward-compat.
9. `deltaInverted` flag para reports/crisis.
10. **Privacy invariant FUERTE**: counts only, ningún userId en la tabla.

**Tests (+11):** processor (6) + series/deltas (4) + cron registration (1).

**Privacy preservada:**

- `PlatformMetricDaily` columns son integer+float counts only.
- DAU dedupe vía `Set<userId>` en RAM, IDs nunca llegan a la columna.
- ADMIN-only doble gate intacto.

**Deuda técnica abierta:**

- Backfill histórico (script ops). Cron natural cierra el gap en 1 semana.
- Sin window selector. 30 es default duro.
- `paidUsers` sin delta (acumulativo).
- Tests UI para Sparkline/DeltaBadge.
- Sin alerting cuando el cron NO corre.

---

### Sesión 51 — 2026-06-08 ✅ COMPLETADA — Sprint S51 Pulso v2 · Cohort retention triangle

**Rama sugerida:** `feature/sprint-51-cohort-retention`
**Tests:** 433/434 API + 24 web + 34 crypto (422 → 433, +11 nuevos · 1 skipped sentinel)
**Bitácora:** [docs/informes/sprint-51-cohort-retention.md](docs/informes/sprint-51-cohort-retention.md)

**Lo que se construyó (cierre analítico de Pulso v2):**

Cierra el loop analítico de Pulso v2 con la métrica clásica SaaS: retention curves por cohort de signup. Después de Overview, Reports y time series, el admin tiene respondida la pregunta "¿se queda la gente que entra?" en un heatmap clásico SaaS.

**Schema (`CohortRetentionWeek`):**

- PK compuesta `(cohortWeek, weekOffset)`. Columns: cohortSize, activeUsers, generatedAt, updatedAt.
- Índice descendente sobre `cohortWeek`.
- Migración aditiva — tabla empieza vacía; el cron la llena el primer lunes post-deploy.

**Backend:**

- `QueueName.COHORT_RETENTION` + payload + `RUN_COHORT_RETENTION` job name.
- `JobsService.onModuleInit` registra cron `0 3 * * 1 UTC` (Lunes 03:00 — justo después del platform snapshot 02:30).
- `CohortRetentionProcessor`:
  - Resuelve `horizonWeeks` (default 52) + lista de Mondays.
  - Para cada cohort: fetch users + `Set<userId>` en RAM.
  - Para cada `weekOffset` 0..N: `countActiveCohortMembers` via Set intersection.
  - Upsert idempotente sobre `(cohortWeek, weekOffset)`.
  - `dryRun` flag.
- `PulsoService.getCohortRetention()` — fetch ordenado + reshape rows + precompute `pct` server-side + cache Redis 5min.
- `GET /api/pulso/cohorts` ADMIN-only.

**Tipos compartidos:** `PulsoCohortCell`, `PulsoCohortRow`, `PulsoCohortRetentionResponse`.

**Cliente:** `pulsoApi.getCohorts()`. OpenAPI regenerado.

**Web:**

- `CohortHeatmap.tsx` — tabla HTML triangular con HSL gradient lavender. Sticky left column. Empty-state copy claro.
- `/dashboard/admin/cohorts/page.tsx` Server Component con ADMIN doble gate.
- Sidebar: `📐 Pulso · Cohorts` como 3a entrada admin.

**Decisiones clave:**

1. Tabla materializada con PK compuesta — triangle O(N²) precomputed.
2. Weekly cron — cohorts son week-anchored.
3. Activity definition reusada de S50 (consistency).
4. Cohort filter client-side (Set intersection) — escala.
5. `pct` precomputado + guard divide-by-zero.
6. Cache Redis 5min.
7. Heatmap como `<table>` — accessible.
8. HSL interpolation para gradient.
9. **Privacy invariant FUERTE**: tabla solo integer counts; userId-sets en RAM se descartan antes del upsert.

**Tests (+11):**

- `cohort-retention.processor.spec.ts` (6): unknown job, no users, single cohort, dryRun, intersection guard, triangle math.
- `pulso.service.spec.ts` (4): empty, group + precompute pct, divide-by-zero, cache hit.
- `jobs.service.spec.ts` (1): cron registration.

**Privacy preservada:**

- `CohortRetentionWeek` columns son integer counts only.
- Processor maneja `Set<userId>` en RAM; IDs nunca llegan a Postgres.
- ADMIN-only doble gate.

**Deuda técnica abierta:**

- Cron primer-run vacío hasta el lunes post-deploy.
- Sin cell hover drill-down.
- Sin filtros (date range, cohort size threshold).
- Sin exportación CSV.
- Sin alerting si week-1 retention cae.
- Sin retention por feature.
- Tests UI dedicados para CohortHeatmap.

---

### Sesión 52 — 2026-06-08 ✅ COMPLETADA — Audit cleanup (ADRs + changesets + tag)

**Rama sugerida:** `chore/changesets-adrs-cleanup`
**Tests:** 433/434 API + 24 web + 34 crypto (sin cambios — sprint de housekeeping)
**Bitácora:** inline en este session log (sin .md dedicado por convención de housekeeping).

**Lo que se construyó (deuda acumulada que la auditoría destapó):**

Una auditoría sistemática del estado del proyecto reveló:

- **18 changesets pendientes sin consumir** desde S34 (último publish 2026-06-03).
- **2 ADRs faltantes** del Plan v2: 0011 (multi-rol) y 0013 (OpenAPI as source of truth).
- **`@psico/crypto` sin CHANGELOG.md.**

S52 cierra todo esto:

**ADRs nuevos:**

- `docs/adr/0011-multi-rol-sin-multi-tenant.md` — documenta el `User.role` enum (USER/AUTHOR/PSYCHOLOGIST/ADMIN) y justifica multi-rol sobre single tenant para evitar overhead de query scoping.
- `docs/adr/0013-openapi-as-source-of-truth.md` — formaliza el pipeline `apps/api → openapi.json → generated.ts` que vive en código desde S12 + el CI `openapi-diff.yml` que enforce.

**CHANGELOGs:**

- `@psico/crypto` ahora tiene CHANGELOG.md con entrada inicial 0.1.0 documentando los primitives + sprints S21/S22/S23.

**Changesets consolidados (5 nuevos):**

- `sprint-s10-patrones.md` — S35 PatronesModule tipos.
- `sprint-s42-pulso-reports.md` — S42 Pulso reports tipos.
- `sprint-s43-notifications.md` — S43 push notifications tipos.
- `sprint-s45-notifications-ui.md` — S45 usersApi + WeeklyDigest wire.
- `sprint-s48-s51-pulso-v2.md` — bundle de S48+S49+S50+S51 Pulso v2 tipos.

**Limpieza de changesets viejos:**

- Removidas referencias a `@psico/web` y `@psico/mobile` (config ignora apps).
- Eliminados 3 changesets que quedaron vacíos tras el strip.

**Version bumps consumidos (`pnpm changeset version`):**
| Paquete | Antes | Después |
|---|---|---|
| `@psico/types` | 0.8.0 | **0.9.0** |
| `@psico/api-client` | 0.0.7 | **0.1.0** |
| `@psico/crypto` | 0.1.0 | **0.2.0** |

**Decisiones de housekeeping:**

1. Single version bump consolidado en lugar de 17 versiones intermedias — releases granulares se pueden hacer a partir de aquí.
2. Changesets retroactivos descritos por sprint (no por commit individual) para mantener el CHANGELOG legible.
3. Sin git tags por ahora — el repo no tiene historial de tags y agregarlos retroactivamente sería confuso. Cuando hagamos el próximo release significativo, etiquetar desde ahí.
4. `@psico/web` y `@psico/mobile` siguen en el ignore — son apps internas, no se publican.

**Smoke verification:**

- API tests 433/434, web tests 24/24, crypto tests 34/34. Sin regresiones.
- Typecheck verde en API + Web + Mobile + types + crypto + api-client.
- Build de los 3 paquetes publishables OK.
- OpenAPI `generate:check` in sync.

**Cobertura post-S52 del proyecto:**

- **12 de 13 áreas v1** del diseño implementadas (92 %).
- **8 ADRs activos + 5 históricos = 13 total.** Solo 0012 (Video provider) queda pendiente para Terapia v2.
- **39 bitácoras** docs/informes + 41 sesiones en CLAUDE.md (S1-S10 inline por convención).
- **507 tests** (API 433 + web 24 + mobile 16 + crypto 34).
- **116 endpoints REST** en producción.

---

### Sesión 53 — 2026-06-08 ✅ COMPLETADA — Sprint S53 Notificaciones conscientes del huso horario

**Rama sugerida:** `feature/sprint-53-timezone-aware`
**Tests:** 451/452 API + 34/34 crypto + 24/24 web + 16/16 mobile (433 → 451, +18 API · 1 skipped sentinel · total 525)
**Bitácora:** [docs/informes/sprint-53-timezone-aware.md](docs/informes/sprint-53-timezone-aware.md)

**Lo que se construyó (cierra deuda S44 + S46):**

Desde Sprint S44 los crons (WeeklyDigest, InactiveNudge) aterrizaban a horas duras UTC. Los users en Ecuador recibían el digest semanal a las **2 am** local. S53 lo cierra.

**Backend:**

- Nuevo helper `apps/api/src/jobs/utils/timezone.ts` puro sobre `Intl.DateTimeFormat` (cero deps): `userLocalHour`, `userLocalWeekday`, `isUserLocalHour`, `isValidTimezone`.
- Endpoint `PATCH /api/user/timezone` con `UpdateTimezoneDto`; valida IANA via constructor probe; 400 `INVALID_TIMEZONE` en garbage; idempotente (`Profile.upsert`).
- `getMe` ahora expone `UserMeResponse.user.timezone` (desde `Profile.timezone`).
- **WeeklyDigestProcessor** refactorizado: cron `0 7 * * 1 UTC` → `0 * * * * UTC` (hourly). Per-user gate: solo envía si `userLocalHour(now, tz) === 7 && userLocalWeekday(now, tz) === 1`.
- **InactiveNudgeProcessor** idem: cron `0 18 * * *` → `0 * * * *`. Per-user gate: `userLocalHour(now, tz) === 18`.
- **Backward compat:** users con `timezone === null` fallback a UTC (preserva S44 para legacy).
- `nowIso` opcional en payload de ambos jobs (test-only escape hatch para fijar el instante UTC sin mockear `Date.now()`).

**Tipos:** `@psico/types`: `UpdateTimezoneRequest`, `UserProfileSummary.timezone: string | null`.

**Cliente:** `usersApi.updateTimezone({ timezone })`. `generated.ts` 96.1 KB → 101.0 KB.

**Web:** Server action `setTimezoneAction(timezone)` con swallow-on-error. Client Component `_TimezoneSync.tsx` invisible (one-shot via `useRef`). Monteado en `dashboard/layout.tsx` cuando `me.user.timezone === null`.

**Mobile:** `AuthContext.probeTimezone()` fire-and-forget. Disparado desde `login`, `register`, y el cold-start refresh path. RN Hermes soporta `Intl.DateTimeFormat` desde SDK 50.

**Decisiones:**

1. Hourly cron + per-user filter (no per-user cron jobs).
2. `Intl.DateTimeFormat` puro — cero deps; Node 20 trae ICU completo.
3. Fallback graceful a UTC para legacy.
4. Auto-detect en cada login (no esperar settings UI explícito).
5. `nowIso` en payload solo para tests deterministas.

**Tests (+18):**

- `timezone.spec.ts` (8): fallback UTC, IANA válidos, day-rollover Tokyo/Guayaquil, garbage handling.
- `weekly-digest.processor.spec.ts` (4): Guayaquil-12UTC=07local, Guayaquil-07UTC skip, Tokyo Sun22UTC=Mon07JST, legacy null→UTC.
- `inactive-nudge.processor.spec.ts` (3): Guayaquil-23UTC=18local, 18UTC=13local skip, legacy null→UTC.
- `users.controller.spec.ts` (handler count 13 → 14).
- Helpers `jobOf` updated en ambos specs legacy con `nowIso` injection por default.

**Bugs corregidos (4):**

1. Test handler list desactualizada.
   2-3. Tests legacy fallaban porque `now = new Date()` no caía en Mon 07:00 / 18:00 UTC.
2. `@ts-expect-error` sin descripción → eslint error.

**Smoke verification:**

- API tests 451/452 + crypto 34/34 + web 24/24 + mobile 16/16 (525/526 total).
- Typecheck + lint OK en API + web + mobile.
- OpenAPI generate:check OK.

**Privacy preservada:** `Profile.timezone` es plaintext (equivalente a `country` existente desde S15). ADR 0007 intacto.

**Deuda técnica abierta:**

- Settings UI explícito para fijar TZ manual.
- Tests UI dedicados del `TimezoneSync` web.
- DST transitions: cron hourly puede saltar/duplicar en spring-forward/fall-back. Mitigación: agregar `lastDigestSentAt` cuando duela.
- Optimización SQL futura: filter por TZ-bucket en el `findMany` cuando user count crezca.

---

### Sesión 54 — 2026-06-08 ✅ COMPLETADA — Sprint S54 TimezoneCard Settings UI + tests UI

**Rama sugerida:** `feature/sprint-54-timezone-settings`
**Tests:** 451/452 API + 34/34 crypto + 38/38 web + 20/20 mobile (525 → 543, +18 UI · 1 skipped sentinel)
**Bitácora:** [docs/informes/sprint-54-timezone-settings.md](docs/informes/sprint-54-timezone-settings.md)

**Lo que se construyó (cierra deuda S53 + deuda tests S39/S47/S53):**

- Server action `setTimezoneActionStrict` además del silent `setTimezoneAction` para distinguir probe invisible vs UI explícita.
- Web `TimezoneCard.tsx` — muestra stored vs browser TZ, botón "Usar la de mi dispositivo" en mismatch, `<select>` con todas las IANA del browser (fallback a 22 zonas LATAM/EU/Asia). Optimistic save + flash + inline error.
- Mobile `TimezoneCard.tsx` — paridad con Modal + FlatList sobre `Intl.supportedValuesOf`. `onChanged` callback.
- Wire web: `/dashboard/notifications/page.tsx`. Wire mobile: `(tabs)/notifications.tsx`.

**Tests UI (+18):**

- Web `TimezoneCard.test.tsx` (6) — null state, render, submit success, inline error, mismatch button branches.
- Web `_TimezoneSync.test.tsx` (3) — fires on needsProbe, no-op false, one-shot useRef.
- Web `WebPushToggle.test.tsx` (5) — unsupported, blocked, off, subscribe + flip, error VAPID.
- Mobile `TimezoneCard.test.tsx` (4) — render, modal open, device row.

**Decisiones:**

1. Dos server actions (silent vs strict) — el strict throws para UI.
2. Auto-submit en select change (sin botón Save).
3. Fallback hardcoded de 22 TZs cuando `Intl.supportedValuesOf` no está.
4. Mobile Modal + FlatList — sin picker libraries.
5. Refactor `useTransition` → `useState(pending)` para tests determinísticos.
6. Mobile test del "pick → commit" full flow saltado (jest-expo + Modal + FlatList frágil); cubierto por web test.

**Bugs corregidos durante S54:**

1. `useTransition` async no flusheaba en jsdom → refactor a useState plain.
2. `navigator.serviceWorker` no en jsdom → `Object.defineProperty` stub.
3. `Intl.DateTimeFormat` retorna TZ del host CI → spyOn pattern para pinear.
4. Modal y FlatList no renderizan children en jest-expo → `jest.mock("react-native")` con stubs.

**Smoke verification:**

- API tests 451/452 (sin cambios).
- @psico/crypto 34/34.
- Web tests 38/38 (+14).
- Mobile tests 20/20 (+4).
- Typecheck + lint OK en web + mobile.

**Privacy preservada:** `Profile.timezone` plaintext (ADR 0007 intacto). `TimezoneCard` no toca cripto del Diario.

**Deuda técnica abierta:**

- Mobile test del commit completo (pick → press → onChanged) — diferido hasta RN 0.77+.
- Botón "Reset to auto-detect" en TimezoneCard si UX lo pide.
- WebPushToggle "unsubscribe" path no testeado.
- E2E real test del `TimezoneSync` con layout SC sigue siendo deuda.

---

### Sesión 55 — 2026-06-13 ✅ COMPLETADA — Sprint Lector Audio Metadata

**Rama sugerida:** `feature/sprint-lector-audio-metadata`
**Tests:** 654/655 API + 122/122 web + 20/20 mobile + 34/34 crypto (sin nuevos)
**Bitácora:** [docs/informes/sprint-lector-audio-metadata.md](docs/informes/sprint-lector-audio-metadata.md)

**Lo que se construyó (cierra deuda de `sprint-lector-audio-background`):**

Hasta hoy el lock-screen en iOS y los controles MediaSession en Android mostraban "Sin título" porque `expo-av` 15 no permite setear metadata dinámica desde JavaScript. Este sprint extiende `LectorAudioResponse` con `metadata: { title, subtitle, artist, artworkUrl }` para que (a) el audio bar renderee artwork + título en ambos clientes; (b) cuando ops embeba tags ID3v2/m4a al subir archivos (receta `ffmpeg` documentada en el nuevo `apps/api/src/lector/README.md`), el lock-screen leerá los tags del archivo directamente; (c) cuando llegue el día de migrar a `expo-audio` o `react-native-track-player`, el `LectorAudioMetadata` ya está en el contrato.

**Backend:**

- `LectorService.getAudio()` extiende la query de `book` con `title`, `cover`, `coverArtUrl`, `author: { name }`.
- Return añade `metadata` con resolución de artwork: `book.coverArtUrl ?? book.cover ?? ""` (URL real PNG → token gradient).
- `title` se compone server-side como `Cap. N · Título`.
- 1 test nuevo: "uses coverArtUrl when present and falls back to cover token otherwise".

**Web:** fila nueva en `AudioBar.tsx` arriba de los controles nativos. `<img>` cuando `artworkUrl` empieza por `http`, `<div>` con `linear-gradient` cuando es token.

**Mobile:** mismo header en `LectorAudioBar.tsx`. `<Image>` con `uri` o `<View>` con `coverColor()` del helper de S5-front-mobile.

**Decisiones:**

1. Embed file-tags + API contract en mismo sprint (vs migrar a expo-audio — ~3-5 días).
2. `title = "Cap. N · Título"` server-side (centraliza el formato).
3. `artworkUrl` puede ser URL real o token de gradient (forward-compat con `coverArtUrl` cuando llegue Author B2B).
4. Sin endpoint nuevo + sin migración Prisma — solo derivar campos existentes.

**Cliente:** `generated.ts` regenerado (323 KB → 327 KB). `getAudio()` castea explícitamente a `LectorAudioResponse` así que la tipización fluye.

**Smoke verification:**

- API 654/655 + crypto 34/34 + web 122/122 + mobile 20/20.
- typecheck + lint OK en los 3 workspaces.
- OpenAPI `generate:check` in sync.

**Deuda técnica abierta:**

- Migrar a `expo-audio` o `react-native-track-player` para metadata dinámica desde JS.
- Re-ejecutar embed ffmpeg para archivos m4a ya subidos a R2.
- Sin validación cover ≤ 500×500 server-side (sprint Author B2B).
- Sin tests UI dedicados del LectorAudioBar.

---

### Sesión 56 — 2026-06-13 ✅ COMPLETADA — Sprint Lector Audio Tests UI

**Rama sugerida:** `feature/sprint-lector-audio-tests`
**Tests:** 135/135 web (+13 nuevos) · 29/29 mobile (+9 nuevos) · 654/655 API + 34/34 crypto (sin cambios)
**Bitácora:** [docs/informes/sprint-lector-audio-tests.md](docs/informes/sprint-lector-audio-tests.md)

**Lo que se construyó (cierra deuda del sprint anterior):**

Hasta hoy el AudioBar — web y mobile — no tenía tests propios, era el componente más complejo del Lector sin coverage. 22 tests nuevos cubriendo:

**Web (`AudioBar.test.tsx`, 13 tests):**

- Pill toggle: cerrada en mount sin fetch; primer fetch con Bearer al abrir.
- Fetch state branches: 403 upsell Pro + link a `/dashboard/plan`; 404 not-found; network error + retry.
- Metadata rendering: `<img>` cuando artworkUrl es URL; gradient `<div>` cuando es token; subtitle + artist; `<audio>` con URL signed.
- Speed control: 4 chips con 1× activo; flip aria-pressed al picar 1.5×.
- Sleep timer (`vi.useFakeTimers`): Off activo por default; picar 15m arma countdown.

**Mobile (`LectorAudioBar.test.tsx`, 9 tests):**

- Mock de `expo-av` con `mock*` prefix (requisito del Jest hoister).
- Pill toggle: sin llamadas en mount; `setAudioModeAsync` ANTES de `Sound.createAsync` (verifica orden de background-audio).
- Fetch state branches: `{ statusCode: 403/404 }` + error genérico.
- Metadata rendering: título + subtitle/artist; play button + 4 speed chips; Off + 1× como únicos selected.

**Decisiones clave:**

1. Mock `fetch` global (web) vs mock `lectorApi.getAudio` (mobile) — cada cliente consume su propia capa.
2. `mock*` prefix en mobile (única forma de referenciar vars en factory de `jest.mock`).
3. `MockInstance<typeof fetch>` (Vitest) en lugar de `ReturnType<typeof vi.spyOn>` (colapsa a `unknown`).
4. `useFakeTimers` solo en el group de sleep timer — fuera bloquea `waitFor`.
5. Sleep chip "Off active" via filter sobre `getAllByRole("button")` con `accessibilityState.selected===true`.

**Smoke verification:**

- Web tests 135/135 (+13). Mobile tests 29/29 (+9).
- Web typecheck + lint OK. Mobile typecheck + lint OK.
- API + crypto sin cambios.

**Deuda técnica abierta:**

- Audio playback lifecycle (play/pause/onStatus) no cubierto — requiere mock de audio nativo.
- Transcript sync no probado — depende de `currentTime` que avanza con audio real.
- Speed `setRateAsync` mobile sin verificar `shouldCorrectPitch`.
- Web sleep timer fire (pause después N min) sin tests del HTMLAudioElement mock.
- Tests del LectorShell (block render + highlights + annotations + heartbeat) siguen sin cobertura.

---

### Sesión 57 — 2026-06-17 ✅ COMPLETADA — Sprint Ops Bundle (código de Sprint 1)

**Rama sugerida:** `feature/sprint-ops-bundle`
**Tests:** 660/661 API (+6 nuevos · 1 skipped sentinel) + 34 crypto + 135 web + 29 mobile
**Bitácora:** [docs/informes/sprint-ops-bundle.md](docs/informes/sprint-ops-bundle.md)
**Roadmap:** [docs/ROADMAP.md §3-4 — Sprint 1](docs/ROADMAP.md)

**Lo que se construyó:**

Cierra la parte código de Sprint 1 del roadmap. Las tareas ops puras (Stripe price IDs en Railway, API keys en Railway, embed real de audio files) quedan en backlog del usuario.

1. **`scripts/embed-audio-metadata.mjs`** — Node 20+ bulk ffmpeg embed para tags ID3v2/m4a. Manifest JSON, idempotente, `--dry-run`. Sin deps externas.
2. **`GET /api/health/integrations`** ADMIN-only — reporta `{configured: boolean, stub?: true}` por cada integración (Stripe, Anthropic, Voice, Resend, Google, Redis, VAPID, R2). NO leak de valores.
3. **Boot-time banner** en `main.ts` — lista `[MISSING]`/`[STUB]` por item al arrancar. Silente en prod cuando todo OK.
4. **6 unit tests** del `IntegrationsService` cubriendo empty env, stubs, voice routing, bootIssues shape.

**Decisiones:**

1. Endpoint ADMIN-only (no público) — el shape revela qué integraciones espera el sistema.
2. `stub` detection heurística por regex `/stub|test/i`.
3. Sin breaking change al `/health` simple — los monitores externos siguen igual.
4. `require()` dinámico en main.ts para resolver el servicio sin circularidad.
5. Banner silente en prod cuando OK — solo informa si hay issues.

**Smoke verification:**

- API tests 660/661 + crypto 34 + web 135 + mobile 29.
- typecheck + lint OK.
- Boot banner detecta 11 issues con env stubs reales.
- Script ffmpeg `--dry-run` válido con manifest sample.
- OpenAPI `generate:check` in sync.

**Deuda ops (no código — usuario en Railway/Stripe):**

- Stripe price IDs reales (Pro mensual, Pro anual, B2B).
- API keys: Anthropic, OpenAI, Resend, Google Client ID, VAPID trio.
- Embed real con ffmpeg + subir a R2 los 4 archivos m4a.

---

### Sesión 58 — 2026-06-17 ✅ COMPLETADA — Sprint Sentry (Sprint 2 del roadmap)

**Rama sugerida:** `feature/sprint-sentry`
**Tests:** 667/668 API (+7 nuevos · 1 skipped sentinel) + 34 crypto + 135 web + 29 mobile
**Bitácora:** [docs/informes/sprint-sentry.md](docs/informes/sprint-sentry.md)

**Lo que se construyó (cierra Sprint 2 del roadmap):**

Wire de Sentry en los 4 surfaces para tener traza de bugs en prod sin recrear el ambiente.

1. **API NestJS** — `@sentry/node@^8`, helper `apps/api/src/observability/sentry.ts` con `initSentry()` + `captureException()`. Init en `main.ts` antes de todo. Hook al `HttpExceptionFilter` para reportar 5xx con `{method, path, statusCode, code}` context.
2. **Worker** — mismo SDK, init en `worker.ts`. Idempotent flag previene doble-init.
3. **Web Next.js** — `@sentry/nextjs@^8` con `instrumentation.ts` + `sentry.server.config.ts` + `sentry.client.config.ts` + `sentry.edge.config.ts`. **Session Replay HARD-OFF** porque grabaría el composer del Diario abierto (plaintext on screen).
4. **Mobile Expo** — `@sentry/react-native@^6`, init en `app/_layout.tsx` al module load. **attachScreenshot/attachViewHierarchy HARD-OFF** por la misma razón.

**Decisiones clave:**

1. `sentryEnabled` flag separado de `initialised` — distingue "init corrió como no-op (sin DSN)" de "init wired al SDK real".
2. `beforeSend` scrubea `authorization`/`cookie`/`x-api-key`/`stripe-signature` — Sentry default solo cubre `authorization`.
3. Session replay + screenshots HARD-OFF en cliente — defensive privacy contra plaintext del Diario.
4. `tracesSampleRate: 0.1` prod / 1.0 dev. Edge 0.05 porque middleware corre por request.
5. DSN cliente vs server separado en web.
6. No corrí `npx @sentry/wizard` — wire mínimo controlable.

**7 tests nuevos** en `apps/api/src/observability/sentry.spec.ts`: empty DSN no-op, init con DSN, idempotencia, header scrubbing, `captureException` con/sin context, no-op cuando init nunca corrió.

**Smoke verification:**

- API tests 667/668 (+7) · crypto 34 · web 135 · mobile 29.
- typecheck + lint OK en los 4 surfaces.

**Qué queda para activar en prod (ops):**

- Crear proyecto Sentry y obtener DSNs.
- Configurar en Railway (API + worker), Vercel (web), EAS Build (mobile).
- Validar con throw 500 controlado post-deploy.

**Deuda técnica abierta:**

- Source maps web no se suben (correr wizard cuando importe).
- Mobile config plugin (`app.json`) no añadido — necesario antes de submit a App Store para dSYM/ProGuard.
- BullMQ `worker.on("failed")` no wireado explícitamente.
- Tests UI dedicados del wire web/mobile diferidos.

---

### Sesión 59 — 2026-06-17 ✅ COMPLETADA — Sprint 3 (E2E re-encrypt + LectorShell UI)

**Rama sugerida:** `feature/sprint-e2e-rekey-lectorshell`
**Tests:** 668/669 API (+1 E2E rekey) + 142/142 web (+7 LectorShell) + 34 crypto + 29 mobile
**Bitácora:** [docs/informes/sprint-e2e-rekey-lectorshell.md](docs/informes/sprint-e2e-rekey-lectorshell.md)

**Lo que se construyó (cierra Sprint 3 del roadmap):**

1. **E2E full-circle del re-encrypt del Diario** — `apps/api/src/users/rekey.e2e-spec.ts`. Ejerce: derive key₁ → encrypt cipher₁ → login HTTP → POST entry → derive key₂ → re-encrypt → POST rekey → decrypt cipher₂ con key₂ ✅. Plus negative control (key₁ no decrypta cipher₂) + assertion atómica de refresh tokens revocados. ~8s por dos Argon2id derivations + HTTP real.
2. **LectorShell UI tests** — 7 tests cubriendo: header (book + chapter title), blocks render en orden, botones aria-label, progress bar style width, annotations panel toggle (cerrado por default + revela annotations al abrir), conditional copy del complete CTA ("sigue leyendo" vs "casi al final" cuando ≥0.9). Mocks: `next/navigation`, `AudioBar`, IntersectionObserver.
3. **Harness extendido** — `apps/api/src/test/e2e-app.ts` ahora incluye `diaryEntry` mock.

**Bug descubierto:**

- **Salt length DTO mismatch:** `password-change-with-rekey.dto.ts` valida `Length(24, 28)` para `newCryptoSalt`, pero `auth.service.ts` produce salts de 22 chars (16 bytes b64url). Cualquier rekey real falla con 400. Mitigado en el E2E con 18-byte salts. **Fix queda como sprint propio** porque cambia el comportamiento de cuentas legacy.

**Decisiones:**

1. E2E con Prisma mock — coherente con harness existente. La cripto es real; la cuenta cripto es lo que se garantiza.
2. `AudioBar` mockeado — tiene su propio test desde el sprint anterior.
3. IntersectionObserver stub global — jsdom no lo implementa.
4. Conditional copy en lugar de button presence — el botón siempre renderiza por decisión UX.
5. Text-selection flow NO cubierto — diferido a Sprint 4.

**Smoke verification:**

- API tests 668/669 + web 142/142 + crypto 34/34 + mobile 29/29.
- typecheck + lint OK en API + Web.

**Deuda técnica abierta:**

- Salt length DTO mismatch — sprint propio para reconciliar.
- Testcontainers para E2E API.
- Text-selection en LectorShell test — Sprint 4.
- `use-heartbeat` hook sin test propio.
- Annotations CRUD en LectorShell no cubierto.

---

### Sesión 60 — 2026-06-17 ✅ COMPLETADA — Sprint 4 (Mobile highlights v1)

**Rama sugerida:** `feature/sprint-mobile-highlights`
**Tests:** 37/37 mobile (+8 BlockActionsSheet) + 668 API + 142 web + 34 crypto
**Bitácora:** [docs/informes/sprint-mobile-highlights.md](docs/informes/sprint-mobile-highlights.md)

**Lo que se construyó (cierra Sprint 4 del roadmap):**

Mobile lector tenía paridad funcional pendiente con web: read + annotations OK, pero **no se podía resaltar**. Este sprint cierra esa deuda con la decisión pragmática de **block-level highlights v1**: long-press en el párrafo marca el bloque entero (`startOffset:0, endOffset:content.length`), reusa el mismo contrato server, ship hoy. Character-level queda diferido hasta que RN tenga selection API estable.

1. **Pantalla mobile** — long-press abre `BlockActionsSheet` con 3 swatches (Amarillo/Azul/Rosa), "Añadir nota" y "Cancelar". Cuarta acción destructiva "Quitar resaltado" gated por `hasHighlight`. Optimistic insert/remove con temp ID. BlockView aplica tint (bg + borderLeft) del primer highlight del block.
2. **`BlockActionsSheet`** extraído a `apps/mobile/src/components/dashboard/lector/` para testabilidad. Componente 100% presentacional + helper `highlightStyleFor(color)`.
3. **8 tests nuevos** del sheet: render, gating del destructive row, callbacks (3 colores + nota + quitar + cancel), `highlightStyleFor` retorna paleta correcta.

**Decisiones:**

1. Block-level v1 vs character-level — RN no tiene selection API first-party; libraries unmaintained para SDK 52.
2. Tint del primer highlight (no merged) — design no define multi-color overlap.
3. Optimistic UI con temp ID — feedback visual instantáneo + rollback al error.
4. TestID en BlockView `block-${id}-${color?}` — útil para tests integrados.
5. Long-press substituye al prompt directo de annotation — gestures unificados.

**Smoke verification:**

- Mobile tests 37/37 + typecheck + lint OK.
- API + web + crypto sin cambios.

**Deuda técnica abierta:**

- Character-level highlights — esperar RN 0.78+ con selection API.
- Multi-color en mismo block — char-level lo resuelve naturalmente.
- Sin test integrado del flow completo (long-press → sheet → POST).
- `note?` en highlight no se setea — feature separada de annotation v1.

---

### Sesión 61 — 2026-06-17 ✅ COMPLETADA — Sprint 5 audit + fix salt-length DTO

**Rama sugerida:** `fix/salt-length-dto`
**Tests:** 674/675 API (+6 nuevos DTO · 1 skipped sentinel) · web/mobile/crypto sin cambios
**Bitácora:** [docs/informes/sprint-fix-salt-length.md](docs/informes/sprint-fix-salt-length.md)

**Lo que se descubrió:**

Empezamos Sprint 5 del roadmap (Recovery seed phrase + Edit entry mobile). Auditoría con agent reveló que **ambos flows ya estaban wireados** desde sprints anteriores:

- **Seed phrase modal web** — montado en `DiarioShell.tsx:69` con gate `!seedAlreadyShown && !ackInThisSession && masterKey`.
- **Seed phrase modal mobile** — `(tabs)/diario/index.tsx:121-126` con lazy-fetch de `/user/me` post-unlock + POST `/api/user/crypto-seed-acknowledged`.
- **Edit entry mobile** — `(tabs)/diario/[id].tsx` con state machine completo + PATCH a `/api/diario/entries/:id`.

El roadmap del 2026-06-13 listaba esos items como pendientes basándose en una auditoría que no miró el detalle de los archivos. Honesto reflejarlo en el doc.

**Lo que sí se construyó: fix del salt-length DTO**

Cierra deuda explícita del Sprint 3 (`sprint-e2e-rekey-lectorshell`): el DTO validaba `Length(24, 28)` para `newCryptoSalt` pero `auth.service.ts` produce salts de 22 chars (16 bytes b64url). Cualquier rekey real fallaba con 400.

1. `apps/api/src/users/dto/password-change-with-rekey.dto.ts` — `SALT_B64_LEN = 24` reemplazado por `SALT_B64_MIN = 22 / MAX = 28`. Comment corregido (era erróneo: 16 bytes b64url unpadded son 22 chars, no 24).
2. `apps/api/src/users/rekey.e2e-spec.ts` — el E2E de Sprint 3 usaba `randomBytes(18)` como workaround. Reemplazado por `randomBytes(16)` (idéntico a auth.service). Convierte el test en regression guard real.
3. `apps/api/src/users/dto/password-change-with-rekey.dto.spec.ts` (nuevo) — 6 tests del DTO cubriendo: acepta 22/24/28, rechaza 21/29, rechaza chars no-b64url.

**Decisiones:**

1. Fix solo el DTO, no cambiar auth.service. Razones: cuentas legacy ya tienen salts de 22 chars; no hay security benefit subir a 18 bytes (encima del floor de 128 bits); single-point fix.
2. Mantener rango 22-28 — forward-compat con clientes futuros que generen salts ligeramente más grandes.

**Smoke verification:**

- API tests 674/675 + typecheck + lint OK.
- E2E rekey corre con salts de 22 chars idénticos a auth real.

---

### Sesión — 2026-07-08 ✅ COMPLETADA — Mapa Emocional · Híbrido Fase A

**Rama sugerida:** `feature/emotional-map-hybrid-phase-a`
**Bitácora:** [docs/informes/emotional-map-hybrid-phase-a.md](docs/informes/emotional-map-hybrid-phase-a.md)

**Contexto:** el usuario probó el Mapa Emocional con 1 reflexión + 3 chats con Eco y obtuvo un radar casi todo al 50 % (dato fabricado). Pidió: cómo se mide, que el usuario vea cómo se llena + botón ⓘ, más completo (reflexiones + Eco + contenido), y respetando el cifrado E2E. Eligió la dirección **"Híbrido: on-device + checkins"**. Esta es la **Fase A** (honestidad + señales ricas + transparencia), sin tocar el cifrado.

**Lo que se construyó:**

- **Confianza por dimensión** — `EmotionalMapResult` extendido con `confidence`, `dimensions[]` y `coverage`. Ejes por debajo de `CONFIDENCE_FLOOR=0.15` muestran "Reuniendo datos" en vez de 50 % falso. `pct` promedia solo ejes cubiertos.
- **Señales ricas** — `compute()` ahora lee Eco USER (+ días distintos), voz, highlights, annotations y sesiones completadas, además del diario. Conexión y Consciencia se encienden desde Eco aunque solo haya 1 reflexión.
- **Transparencia** — web `MapInfoButton` (modal ⓘ con explicación por dimensión + garantía de privacidad), `MapStage` con banner "tu mapa se está formando" (`coverage<0.4`), `MapDims` con estado "Reuniendo datos" + `sources`. Mobile paridad completa (`app/(tabs)/mapa.tsx` con Modal RN).
- **TTL adaptativo** — mapas en formación cachean 15 min (no 24 h) para que la primera reflexión se refleje en minutos.

**Privacidad (ADR 0007 intacto):** el servicio nunca selecciona columnas cipher/nonce; el LLM solo recibe frecuencias categóricas + counts. `emotional-map.privacy.spec.ts` verde.

**Verificación:** API 729/730 · Web 256/256 · Mobile 43/43 · typecheck + lint verdes · OpenAPI in sync. Sin migración, sin endpoint nuevo.

**Siguiente:** Fase B (análisis on-device del texto, sube solo números) + Fase C (micro-checkins validados WHO-5 / auto-compasión) — PRs aparte.

---

### Sesión — 2026-07-09 ✅ COMPLETADA — Mapa Emocional · Etapa 0 (banco de personas offline)

**Rama:** `feature/emotional-map-benchmark` · **PR #452** (develop) + **#453** (sync a main)
**Doc:** [docs/research/emotional-map-benchmark.md](docs/research/emotional-map-benchmark.md)
**Tests:** API 750/751 (sin nuevos endpoints) · typecheck + lint + privacy verdes · OpenAPI in sync.

**Contexto:** el usuario pidió, antes de seguir con mejoras del modelo, (a) un **roadmap por etapas** sólido y (b) un **banco de usuarios sintéticos** para simular "un usuario entra N días e interactúa así → esto le sale". Eligió **Etapa 0 (banco) primero, sabor offline**.

**Lo que se construyó:**

- **Refactor:** la matemática del scoring se extrajo de `EmotionalMapService.compute()` a una función pura `scoreEmotionalMap(input, provider)` en `apps/api/src/emotional-map/emotional-map.scoring.ts`. El servicio ahora solo hace fetch a Prisma (9 queries) y delega. **Comportamiento preservado** (service spec 11/11).
- `benchmark/personas.ts` — 10 arquetipos (nuevo-3d … trimestre-disciplinado, volátil, recuperándose, declive, esporádico, casi-plano) + `buildPersonaInput()` determinista (seeded mulberry32, anclado a `NOW_REF`).
- `benchmark/benchmark.spec.ts` — corre cada persona por el scoring REAL, imprime la tabla, y asserta comportamiento por persona (gathering vs active, confianza ↑ con historia, plano > volátil en estabilidad, cobertura ~ engagement). 5 tests.
- `docs/research/emotional-map-benchmark.md` — tabla capturada + interpretación.

**Hallazgo (para la tesis):** el modelo **v0** lee los saltos normales de ±1 categoría (ok↔good↔great) como volatilidad real → la **Estabilidad sub-reporta** en personas "estables" (trimestre estable = 0%, solo casi-plano = 100%). Argumento concreto y numérico para el **v1 ordinal-latente** (Etapa 4). Además: hoy conviene surfacer Tono/Recuperación con más peso que Estabilidad con poca data (Etapa 1).

**Reconciliación de sync (importante):** el PR #453 destapó que `main` cargaba una versión **monolítica stale** de `emotional-map.service.ts` (427 líneas) que un sync previo con `-X ours` no había actualizado. El sync forzó el árbol a coincidir exactamente con `develop` (`git checkout origin/develop -- .` → `git diff origin/develop` vacío verificado). `main` y `develop` ahora tienen contenido idéntico.

**Privacidad (ADR 0007):** scoring + personas consumen solo ánimo ordinal + timestamps + conteos. Cero texto. Privacy spec verde sobre el código nuevo.

---

### Sesión — 2026-07-09 ✅ COMPLETADA — Mapa Emocional · Etapa 1 (ejes confiables primero)

**Rama:** `feature/emotional-map-stage-1` · **PR** develop + sync a main
**Doc:** [docs/research/emotional-map-benchmark.md](docs/research/emotional-map-benchmark.md) (v0.2, tabla recapturada)
**Tests:** API 752/753 (+2 benchmark) · Web 260 (+1 MapAffectDynamics) · Mobile 43 · typecheck + lint + privacy verdes · OpenAPI in sync.

**Contexto:** cierra el hallazgo de la Etapa 0 — el modelo v0 leía los saltos ordinales normales (±1 nivel) como volatilidad real, así que las personas estables leían 0% de Estabilidad.

**Dos cambios (validados contra el banco):**

1. **Estabilidad desde la dispersión estacionaria + piso de ruido de medición** (`ou.ts` `ouToAxes`). Ahora la estabilidad se calcula sobre `σ_stat = √(σ²/2θ)` (cuánto se aleja el ánimo de su base a largo plazo) menos un piso de ruido ordinal (`STABILITY_MEASUREMENT_SD=0.35`, `STABILITY_REF_SD=0.6`). Antes→después: dos-semanas 0%→**54%**, mes-constante 28%→**62%**, trimestre 0%→**64%**; volátil 0%→0% ✓ y casi-plano 100%→100% ✓ se preservan.
2. **Gating por eje** (`scoring.ts` `computeAffectDynamics`). Tono base + Estabilidad desde ~8 registros (`MIN_OBS_FOR_FIT`); Recuperación + Inercia (derivadas de θ, sesgo severo en series cortas) gated a `RECOVERY_MIN_OBS=20`. Nuevo campo `EmotionalMapAffectDynamics.recoveryNeeded`. La UI (web `MapAffectDynamics` + mobile `mapa.tsx`) muestra "Reuniendo datos · ~N más" en vez de un número poco fiable.

**Tests nuevos (benchmark):** "persona estable ±1 lee estabilidad >0.4" + "recovery/inertia gated hasta recoveryNeeded". Test `ou.spec` de monotonicidad (calm>volatile) preservado.

**Límite honesto (motiva Etapa 4):** personas con **tendencia** (recuperándose, en declive) leen estabilidad baja porque OU asume estacionariedad y trata una tendencia como varianza alta. El modelo v1 ordinal-latente con componente de tendencia (Etapa 4) separaría "voy hacia arriba" de "reboto sin rumbo".

**Privacidad (ADR 0007):** solo cambia la matemática sobre ánimo ordinal + timestamps. Cero texto. Privacy spec verde.

---

### Sesión — 2026-07-09 ✅ COMPLETADA — Mapa Emocional · Etapa 2 (micro-checkins)

**Rama:** `feature/emotional-map-stage-2-checkins` · **PR #470** (develop) + **#471** (sync a main)
**Tests:** API 757/758 (+7: 4 MoodService + 1 benchmark + specs ajustados) · Web 269 (+2 MoodChip) · Mobile 48 · typecheck ×3 + lints + privacy verdes · OpenAPI in sync.

**Qué se construyó:** después de marcar el ánimo del día, el MoodChip (web) / Modal (mobile) hace **una pregunta de 5 segundos** que rota entre 6 ítems adaptados de instrumentos validados (TMMS-24 claridad, SCS-SF auto-compasión, MAAS consciencia), escala 0–4, cero texto. Las respuestas alimentan **Claridad/Compasión/Consciencia como ejes MEDIDOS** del mapa (badge "Medido"), con la señal medida sobre-escribiendo al LLM por eje (mismo patrón que OU→Calma).

- **Schema:** `CheckinResponse {userId, itemKey, score Int, createdAt}` + índices; migración `20260709220000_stage2_checkin_response` aditiva.
- **Catálogo compartido** en `@psico/types`: `CHECKIN_ITEMS` (6), `CHECKIN_SCALE` (5 anclas), tipos request/response. Añadir un ítem = editar el catálogo, sin migración.
- **Endpoints:** `GET /api/mood/checkin/next` (rotación server-side: cooldown rolling ~20h, menos-respondida primero) + `POST /api/mood/checkin` (valida `@IsIn(CHECKIN_ITEM_KEYS)`, invalida cache del mapa fire-and-forget).
- **Scoring:** `computeCheckinAxes` — value = mean/4, confianza satura a 5 respuestas por eje; `measuredAxis()` helper; `EmotionalMapDimension.measured?: boolean` (opcional, cache-tolerant).
- **Banco:** persona `checkin-3sem` + test "checkins turn axes into MEASURED"; control sin checkins sigue unmeasured.
- **Seed demo:** cuentas ≥14 días reciben historial de checkins (re-correr `node scripts/seed-demo-users.mjs` en Railway post-deploy).

**Privacidad (ADR 0007):** puntajes ordinales + timestamps, cero texto. Privacy specs verdes.

---

### Sesión — 2026-07-09 ✅ COMPLETADA — Mapa Emocional · Etapa 4 (modelo v1 ordinal-latente con tendencia)

**Rama:** `feature/emotional-map-stage-4`
**Tests:** API 760/761 (+3: 2 ou.spec + 1 benchmark) · Web 271 (+2 MapAffectDynamics) · Mobile 48 · typecheck ×3 + lints + privacy + OpenAPI verdes.
**Doc:** [docs/research/emotional-map-benchmark.md](docs/research/emotional-map-benchmark.md) §Etapa 4.

**Qué cierra:** el límite honesto de la Etapa 1 — OU asume estacionariedad, así que "voy mejorando" leía como varianza (recuperándose-2m: estabilidad ~0%).

**El modelo v1** (`fitOuWithTrend` en `dynamics/ou.ts`): descompone `x(t) = a + b·t + z(t)` — tendencia lineal OLS + OU de media cero sobre los **residuos detrendados**. La tendencia solo se acepta con |t-stat| ≥ 2 **y** ≥1 nivel ordinal de movimiento total en la ventana (`TREND_T_STAT`, `TREND_MIN_TOTAL`); si no, cae al fit v0 → personas estacionarias intactas.

**Resultados (banco):** recuperándose-2m estabilidad ~0%→**80%**, tono 98% (nivel ACTUAL de la tendencia, no promedio de ventana); declive-mes estabilidad **59%**, tono 19% (honesto); volátil 0% ✓ sin tendencia; estables/casi-plano sin cambios ✓.

**Wire:** `EmotionalMapAffectDynamics.trend?: "up" | "down" | null` (opcional, cache-tolerant).

**UI (web + mobile):** la dirección lidera el titular («Vas en buena dirección: tu ánimo viene subiendo estas semanas») + nota tintada (sage para up, warm para down) explicando que el tono refleja el hoy y que subir/bajar no cuenta como inestabilidad. `affect-copy.ts` twins con `TREND_NOTE` + headline trend-aware.

**Privacidad (ADR 0007):** solo matemática sobre ánimo ordinal + timestamps. Cero texto.

**Pendiente research (Etapa R):** probit ordinal completo con umbrales estimados — el v1 aproxima la medición ordinal con el piso de ruido de Etapa 1 + descomposición de tendencia.

---

### Sesión — 2026-07-09 ✅ COMPLETADA — Mapa Emocional · Etapa 3 (intervalos ± bootstrap)

**Rama:** `feature/emotional-map-stage-3-intervals`
**Tests:** API 764/765 (+4: 3 bootstrap.spec + 1 benchmark) · Web 273 (+2 MapAffectDynamics) · Mobile 48 · typecheck ×3 + lints + privacy + OpenAPI verdes.

**Qué cierra:** la última etapa v1 del roadmap — surfacear la incertidumbre que `bootstrapOuCI` ya sabía calcular. Los chips del bloque afectivo ahora leen «72% ±8» con nota en el footer («El ± marca el rango probable de cada valor»).

- **`bootstrapAxesCI`** (`dynamics/bootstrap.ts`): cada réplica bootstrap se mapea por `ouToAxes` ANTES de tomar percentiles — correcto para estabilidad, que depende de σ y θ conjuntamente. Determinista (seed fijo) → cache reproducible.
- **`TrendOuFit.obsForFit` + `levelNowSe`**: el bootstrap corre sobre la MISMA serie que usó el fit (residuos detrendados cuando hay tendencia); el ± del tono con tendencia sale del SE de predicción OLS en t_last (el μ bootstrap describiría la media residual ≈ 0).
- **Wire:** `EmotionalMapAffectDynamics.margins?: {baseline, recovery, stability} | null` — half-widths 90% en unidades 0–1, opcional/cache-tolerant, null por eje cuando está gated.
- **Comportamiento (banco):** los márgenes se ENCOGEN con la historia — estabilidad ±38 (n=10) → ±25 (n=21) → ±20 (n=77); gathering → null; casi-plano → ~0 (certeza real); volátil ±2 (confiadamente inestable).
- **UI web + mobile:** chip "±N" (filtro de ruido ≤0.4pp) + nota de footer condicional. `affect-copy.ts` twins con `AffectStoryRow.margin`.

**Privacidad (ADR 0007):** solo remuestreo matemático sobre la serie ordinal ya usada. Cero texto.

---

### Sesión — 2026-07-09 ✅ COMPLETADA — Mapa Emocional · Etapa 5 (EWS / resiliencia + E5/E6 del paper)

**Rama:** `feature/emotional-map-stage-5-ews`
**Tests:** API 771/772 (+7: E5 + E5b + E6 + 3 ews.spec + 1 benchmark) · Web 274 (+1) · Mobile 48 · typecheck ×3 + lints + privacy + OpenAPI verdes.
**Docs:** [paper-1-results.md](docs/research/paper-1-results.md) v0.2 (E1–E6 completos) · [emotional-map-benchmark.md](docs/research/emotional-map-benchmark.md) §Etapa 5.

**Qué cierra:** la Etapa 5 del roadmap — early-warning signals por critical slowing down (van de Leemput et al. 2014) + los dos experimentos que faltaban del Paper 1.

- **Detector** (`dynamics/ews.ts`): AC1 + varianza sobre ventanas rodantes (50%) de la serie detrendada; tendencia por Kendall τ; dispara solo si AMBAS suben con τ ≥ 0.65. Gate honesto a ≥60 registros (gates de suficiencia del paper §4.5).
- **Calibración E5** (falsos positivos bajo el nulo estacionario, R=150): grilla τ×regla → punto de operación **FP 6.0% / sensibilidad 40%** (E5b, θ-ramp). Sensibilidad limitada = limitación conocida de los EWS, declarada, no escondida.
- **E6** (missingness 20/50/70%, R=30): μ casi inmune (RMSE 0.062→0.073 a 70% missing); σ acotado (0.051→0.135). Respalda el claim "diseñado para dato disperso real".
- **`simulateOuThetaRamp`** en `synthetic.ts` — θ colapsando linealmente (aproximación a transición) para E5b + banco.
- **Banco:** persona `senal-temprana` (90d: mitad estable → caminata persistente amplificándose) lee **rising** (τ 0.87/0.84); trimestre estable lee **steady**; todos con n<60 → **insufficient**.
- **Wire:** `EmotionalMapAffectDynamics.ews?: {status, tauAc, tauVar, needed} | null` (opcional, cache-tolerant).
- **UI (web + mobile):** nota de autocuidado NO-diagnóstica con tinte lavender, SOLO cuando rising: «Señal temprana: … No es un diagnóstico — tómalo como una invitación a cuidarte…». El flujo de crisis existente queda intacto y separado.

**Privacidad (ADR 0007):** solo matemática sobre la serie ordinal + timestamps. Cero texto.

---

### Sesión — 2026-07-09 ✅ COMPLETADA — Mapa Emocional · Etapa 6 (análisis on-device del texto · Fase B)

**Rama:** `feature/emotional-map-stage-6-ondevice`
**Tests:** API 783/784 (+12: 9 text-features.spec + 3 service) · Web 274 · Mobile 48 · typecheck ×3 + lints + privacy ×4 + OpenAPI verdes.

**Qué cierra:** la última etapa de producto del roadmap — el texto del diario (la señal más rica) alimenta el mapa SIN romper el E2E: el cliente descifra (ya lo hacía en el composer), analiza localmente, y **solo suben números**.

- **Analizador compartido** `analyzeReflectionText` en `@psico/types/text-features.ts` — UNA fuente para web y mobile (cero divergencia). Léxico ES curado (acentos normalizados): auto-foco (Pennebaker), lenguaje absolutista (Al-Mosaiwi 2018), affect labeling, insight/causal, self-kind vs self-critic. Devuelve 10 densidades 0–1 + wordCount; null bajo 5 tokens.
- **Schema:** `DiaryTextFeature` (SOLO columnas numéricas + `entryId? @unique` para upsert). Migración `20260709235000_stage6_diary_text_feature` aditiva.
- **Endpoint:** `POST /api/emotional-map/text-features` — DTO numbers-only (`@IsNumber @Min(0) @Max(1)` × 9 + wordCount), guard de ownership sobre entryId (403 `TEXT_FEATURE_NOT_YOURS`), invalidación del cache del mapa fire-and-forget.
- **Scoring:** `computeTextAxes` — claridad = insight+causal; consciencia = affect labeling; compasión = balance kind−critic alrededor de 0.5 (calla sin evidencia de self-talk). Confianza satura a `TEXT_GOOD_N=8` entradas. **Precedencia: checkin > texto > LLM** (ambos como Medido; source «El lenguaje de tus reflexiones — analizado en tu dispositivo; solo números salen de él»).
- **Clients:** hooks post-guardado en composers web + mobile (best-effort, jamás afecta el guardado). `emotionalMapApi.logTextFeatures` nuevo.
- **Seed demo:** cuentas ≥14 días reciben features verosímiles por arquetipo (re-correr `node scripts/seed-demo-users.mjs` post-deploy).

**Privacidad (ADR 0007):** el DTO no tiene NINGÚN campo capaz de portar texto; whitelist pipe descarta extras; la tabla no tiene columna de texto. El servidor sigue sin poder leer ni una palabra del diario.

---

### 🗺️ Roadmap por etapas — Mapa Emocional (acordado 2026-07-09)

Plan sólido, por etapas, cada una un PR aparte que se valida contra el banco de la Etapa 0.

| Etapa | Qué                                                                                                                                                                                            | Estado       |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| **0** | Banco de personas offline (cimiento de validación)                                                                                                                                             | ✅ **HECHO** |
| **1** | Ejes confiables primero — Tono base + Estabilidad desde ~8 registros; gate Recuperación/Inercia a 20. Estabilidad desde σ estacionaria + piso de ruido ordinal                                 | ✅ **HECHO** |
| **2** | Micro-checkins (Fase C) — 6 ítems adaptados de instrumentos validados (TMMS-24/SCS-SF/MAAS); Claridad/Compasión/Consciencia pasan a MEDIDOS; persona "checkin diario" en el banco              | ✅ **HECHO** |
| **3** | Intervalos ± (bootstrap) visibles en la UI — `bootstrapAxesCI` en espacio de ejes; chips "72% ±8" + nota en el footer; márgenes se encogen con la historia                                     | ✅ **HECHO** |
| **4** | **Modelo v1 ordinal-latente con tendencia** — `x(t) = a + b·t + OU`; estabilidad sobre residuos detrendados, tono = nivel actual, `trend` up/down en el wire. Cierra el hallazgo de la Etapa 0 | ✅ **HECHO** |
| **5** | EWS / resiliencia (critical slowing down) — detector calibrado (FP 6%, gate ≥60 obs) + nudge no-diagnóstico + E5/E6 del paper                                                                  | ✅ **HECHO** |
| **6** | Análisis on-device del texto (Fase B / Capa 8) — analizador ES compartido en @psico/types, 10 features numéricos, precedencia checkin > texto > LLM. Respeta E2E                               | ✅ **HECHO** |
| **R** | Research: Bayesiano/partículas, DSEM/mlVAR networks, NSGA-II multiobjetivo, validación clínica                                                                                                 | ⬜ paper     |

**Banco end-to-end real** (inyectar personas en DB de prueba + llamar la API real) queda como siguiente sabor del banco cuando se justifique probar la fontanería completa.

---

### Sesión — 2026-07-09 ✅ COMPLETADA — Sprint A · Ingesta de capítulos reales (Parte I de _Emociones en Construcción_)

**Rama:** `feature/chapter-ingestion` · **PR #480** (develop) + sync a main
**Bitácora:** [docs/informes/sprint-a-chapter-ingestion.md](docs/informes/sprint-a-chapter-ingestion.md)
**Tests:** API 783/784 · Web 274 · Mobile 48 · typecheck ×3 + lints + privacy + OpenAPI verdes (sin tests nuevos — contenido + tooling).

**Contexto:** para probar la app con un usuario real (entrar, leer, subrayar, anotar, conversar con Eco, ver cómo lo mide el Mapa) hacía falta texto de verdad. El usuario aportó los 3 primeros capítulos de _Emociones en Construcción_ (Parte I) en prosa. Actividades y videos aún no existen como features → se colocan **mocks** para que esos bloques rendericen y el flujo se vea completo.

**Lo que se construyó:**

- **`apps/api/scripts/ingest-chapter-md.mjs`** — parser heurístico Markdown **o** prosa plana → `ChapterBlock`s. Primera línea = título; líneas cortas sin punto = headings; el resto = párrafos. Secciones "Actividades" → sus párrafos como `EXERCISE` + una card `✍️` mock. Inyecta una `PAUSE` de respiración ~45 % y una card `🎬 Video (próximamente)` antes de referencias. Repetible a nivel del contenido, pero **no** idempotente respecto a `blockId` y sus referencias: ejecuta `deleteMany` + `createMany`. Lee sidecars `titles.json` / `parts.json`.

  > **Corrección posterior (2026-08-05).** Esta entrada decía «⚠️ cascade sobre highlights/annotations». Era cierto cuando se escribió, y dejó de serlo con la migración `20260717000000_cc6c_stable_mark_storage`, que soltó ambas FK y las recreó:
  >
  > - `Highlight.blockId` y `Annotation.blockId` usan hoy `ON DELETE SET NULL`, más un `CHECK` de «al menos un ancla». Si la marca solo tiene el ancla legada, no puede soltarse sin violar el `CHECK`: lo que se bloquea es el **borrado del bloque**. Si además tiene `contentBlockId`, sí puede soltarse el vínculo legado sin eliminar la marca.
  > - `ReadingSession.lastBlockId` no tiene FK, así que borrar un `ChapterBlock` lo deja **colgante**, apuntando a una fila que ya no existe.
  >
  > La conclusión operativa no cambia, pero el motivo sí: la reingesta destructiva `deleteMany`/`createMany` **sigue prohibida** en capítulos con actividad. Usar actualizaciones que preserven `blockId` y auditar las referencias antes de eliminar cualquier bloque. Verificado contra producción (`pg_constraint`), no solo contra el schema.

- **`apps/api/content/emociones-en-construccion/`** — `capitulo-01/02/03.md` + `titles.json` (títulos canónicos) + `parts.json` (los 3 son Parte 1 "Deconstruyendo lo que sabíamos").

**Bugs corregidos:** (1) título del Cap. 3 parseado como párrafo de 600 chars → `titles.json` + guard `takeTitle` (≤120 chars, sin punto final); (2) sección "Actividades" del Cap. 3 = 31 párrafos → parser mantiene prosa + una card mock, no fuerza todo a EXERCISE.

**Deuda:** reproductor de video real · actividades interactivas reales · ingestar Partes II/III · re-ingesta destructiva (migrar a diff cuando haya marcas reales).

---

### Sesión — 2026-07-09 ✅ COMPLETADA — Sprint A.2 · Partes del libro + Modo Libro/Guía

**Rama:** `feature/book-parts` · **PR #481** (develop) + **#482** (sync a main)
**Bitácora:** [docs/informes/sprint-a2-book-parts.md](docs/informes/sprint-a2-book-parts.md)
**Tests:** API 783/784 · Web 277 (+3 ChaptersList) · Mobile 48 · typecheck ×3 + lints + OpenAPI verdes.

**Contexto:** _Emociones en Construcción_ tiene 3 partes; los capítulos ingestados son la **Parte I**. El usuario pidió que la Parte I quede clara en la UI y que los 3 capítulos funcionen en **Modo Libro y Modo Guía**.

**Lo que se construyó:**

- **Schema:** `Chapter.partNumber Int?` + `Chapter.partTitle String?` (nullable → fallback a lista plana). Migración aditiva `20260710000000_chapter_part_grouping`. El script de ingesta ya los escribía desde `parts.json`.
- **Backend:** `books.service.buildChaptersList` + `lector.service` devuelven part number/title; `@psico/types` extendido (cache-tolerant).
- **Web:** `ChaptersList` reescrito con `groupByPart` (headings "PARTE I · …" o lista plana); `LectorShell` header con "· Parte I". +3 tests.
- **Mobile:** heading de parte en el detalle + eyebrow "· PARTE I" en el lector.
- **Modo Libro/Guía verificado:** ambos modos rinden los 3 capítulos. Modo Guía muestra el `AudioBar` con placeholder honesto **"Audio en producción"** (los m4a aún no están en R2); cuando ops los suba, reproduce sin cambios cliente.

**Nota de sync:** #482 se mergeó por squash — el repo no permite merge commits. `main` quedó idéntico a `develop` (diff vacío verificado).

**Deuda:** subir los m4a a R2 · tabla `BookPart` cuando llegue Author B2B · Partes II/III.

---

### Sesión — 2026-07-09 ✅ COMPLETADA — Sprint B · Eco contextual en el lector

**Rama:** `feature/eco-contextual-reader` · **PR #483** (develop) + **#484** (sync a main)
**Bitácora:** [docs/informes/sprint-b-eco-contextual.md](docs/informes/sprint-b-eco-contextual.md)
**Tests:** API 783/784 · Web 277 · Mobile 53 (+5: acción Eco en BlockActionsSheet + EcoTopicCard) · Crypto 34 · typecheck ×3 + lints + OpenAPI verdes.

**Contexto:** con los capítulos ya legibles, cerrar el bucle de acompañamiento — que Eco aparezca al abrir un capítulo sugiriendo un tema, y que al subrayar se pueda saltar a profundizar con el pasaje pre-cargado. El resto (sugerencias adaptativas, nudges post-ejercicio) a backlog. Para los prompts de capítulo el usuario eligió **"Yo las genero"** (las redactó el asistente).

**Lo que se construyó:**

- **`EcoTopicCard`** (web + mobile) — tarjeta descartable al inicio del capítulo con un abre-conversación curado. Prompts en `ECO_CHAPTER_PROMPTS` (`@psico/types/eco-chapter-prompts.ts`) por `(bookSlug, chapterOrder)` + fallback por título. Los 3 capítulos de la Parte I tienen tema propio (el título de la tarjeta es el tema de conversación, distinto del título del capítulo).
- **Subrayar → profundizar:** web `HighlightPopover` gana botón "🌿 Eco"; mobile `BlockActionsSheet` gana fila "🌿 Conversar con Eco". Ambos arman el prompt del pasaje y navegan a Eco.
- **Handoff lector → Eco:** web `sessionStorage` (per-tab, consumido una vez al montar → siembra el composer vía `seededRef`); mobile singleton en RAM consumido en `useFocusEffect` (el seed sobrevive el unlock gate). Cargan `source: { bookSlug, chapterOrder, kind }`.

**Privacidad (ADR 0007):** el texto de los libros es contenido PÚBLICO licenciado, no el Diario cifrado — llevar un pasaje entre pantallas no toca ningún ciphertext ni el Mapa. El composer cifra el mensaje del usuario como siempre.

**Bug corregido:** Jest hoist rule en `EcoTopicCard.test.tsx` — la variable del factory `jest.mock` debe tener prefijo `mock` **al inicio** (`pushMock` → `mockPush`).

**Deuda (backlog aprobado):** sugerencias adaptativas según interacción + Mapa · nudges post-ejercicio · video/actividades reales · character-level highlights en mobile.

---

### Sesión — 2026-07-10 ✅ COMPLETADA — Panel compañero del lector (dock/sheet) + actividades interactivas

**Ramas:** `feature/reader-companion-dock` (#487/#488) · `feature/reader-companion-sheet` (#489/#490) · `feature/interactive-exercises` (#491/#492)
**Bitácora:** [docs/informes/sprint-reader-companion.md](docs/informes/sprint-reader-companion.md)
**Tests:** Web 281 · Mobile 58 · API 783/784 · Crypto 34 · typecheck ×3 + lints + privacy + OpenAPI verdes.

**Contexto:** el subrayar→Eco del Sprint B **navegaba** a `/dashboard/eco` y el lector perdía su lugar. El usuario pidió (a) un texto claro «Pregúntale a Eco» en vez de solo un ícono, (b) una ventana lateral tipo Copilot de GitHub que se abra sin salir del lector, (c) distinguir **notas** (apunte sobre el texto) de **reflexiones** (escritura sobre ti). Eligió **Dock completo (3 pestañas: Eco/Notas/Reflexión)** + **Modo Guía como está**.

**Lo que se construyó:**

- **Panel compañero** — web = drawer derecho (`ReaderCompanionDock`), mobile = bottom sheet (`ReaderCompanionSheet`), ambos con 3 pestañas 🌿 Eco · ✎ Notas · 🪷 Reflexión. El lector queda montado detrás (nunca se pierde el lugar). Solo la pestaña activa se monta.
- **Distinción Notas vs Reflexión:** Notas = plaintext (annotation, ancla a `blockId`); Reflexión = **cifrada E2E** (DiaryEntry) que alimenta el Mapa. Dos superficies de escritura con contratos de privacidad opuestos en un solo panel.
- **Seed override pattern:** `passage` (crudo, envuelto por-tab) · `ecoSeed` (prompt Eco listo) · `reflexionSeedOverride` (consigna Reflexión lista), en precedencia.
- **`EcoChat` reutilizable** extraído de la pantalla Eco mobile (SSE, crisis, reveal máquina de escribir, paginación, reporte); la pantalla quedó como wrapper delgado y el sheet monta el mismo componente.
- **`EcoTopicCard` → abre el panel** (no navega) vía `onOpen?(prompt)` opcional; igual `HighlightPopover` (web) y `BlockActionsSheet` (mobile) ganan «🌿 Eco» + «🪷 Reflexión» que abren el dock/sheet sembrado.
- **Actividades interactivas** (backlog #1): catálogo curado `CHAPTER_EXERCISES` en `@psico/types` (como `ECO_CHAPTER_PROMPTS`), 100 % cliente, cero backend. `reflect` → abre Reflexión sembrada (entrada cifrada → Mapa); `breathe` → ejercicio guiado inhala/sostén/exhala animado (overlay web / Modal mobile). **No re-ingesta** (una reingesta destruye los `blockId` de los que cuelgan las marcas — ver la corrección en Sprint A).

**Privacidad (ADR 0007):** Notas plaintext por diseño; Reflexión cifrada (solo ciphertext + números on-device); libros son contenido público; respiración es UX pura.

**Bug clave (#488):** `git merge -X theirs` dejó el árbol sucio y committeó código viejo de `LectorShell.tsx` → CI `TS17001`. Causa: `git checkout origin/develop -- . && git add -A` sin committear antes del push. Fix `--amend` + `--force-with-lease`. **Workflow endurecido:** verificar blob MATCH contra `origin/develop` antes de cada push de sync (#490, #492 limpios).

**Deuda (backlog aprobado):** nudges post-ejercicio _(siguiente)_ · sugerencias adaptativas de Eco · reproductor de video real · character-level highlights mobile.

---

### Sesión — 2026-07-10 ✅ COMPLETADA — Nudges post-ejercicio (backlog #2)

**Rama:** `feature/post-exercise-nudges` · **PR #494** (develop) + sync a main
**Bitácora:** [docs/informes/sprint-post-exercise-nudges.md](docs/informes/sprint-post-exercise-nudges.md)
**Tests:** Web 286 (+5) · Mobile 63 (+5) · API 783/784 · Crypto 34 · typecheck ×3 + lints + OpenAPI verdes.

**Qué cierra:** segundo ítem del backlog. Al **terminar** una actividad, invita a seguir en vez de dejar un callejón: la **respiración** (fase "Listo") muestra dos CTAs suaves («🪷 Escribir cómo me siento» → Reflexión sembrada · «🌿 Conversar con Eco» → Eco sembrado); la **reflexión guardada** añade «🌿 Conversarlo con Eco» que salta a la pestaña Eco. Cero backend, cero migración, todo cliente reusando el dock/sheet.

**Cómo:**

- Seeds compartidos en `@psico/types/chapter-exercises.ts`: `breatheReflectSeed`, `breatheEcoSeed`, `reflexionEcoSeed` (web + mobile dicen lo mismo).
- Web: `BreathingExercise` gana `onReflect?`/`onAskEco?`; `ReflexionTab` gana `onAskEco?`; `ReaderCompanionDock` los propaga; `LectorShell` centraliza el patrón de apertura en `openEcoInDock`/`openReflexionInDock` y los reusa en los 4 sitios (reduce duplicación).
- Mobile: paridad — `BreathingExercise` + `ReflexionSheetTab` + `ReaderCompanionSheet` + la pantalla reusa el `openCompanion(tab, opts)` existente.

**Privacidad (ADR 0007):** los nudges solo abren una superficie / siembran un composer con texto genérico nuestro; la reflexión se cifra como siempre y ningún texto del usuario viaja entre pantallas.

**Tests:** `BreathingExercise.test.tsx` web (+5, `vi.useFakeTimers`) y mobile (+5, `jest.useFakeTimers` + `clearAllTimers` en afterEach para callar el loop de Animated tras el unmount).

**Deuda (backlog aprobado):** sugerencias adaptativas de Eco _(siguiente)_ · reproductor de video real · character-level highlights mobile · subir los m4a a R2.

---

### Sesión — 2026-07-10 ✅ COMPLETADA — Reproductor de video en el lector (backlog #3)

**Rama:** `feature/lector-video-player` · **PR #496** (develop) + sync a main
**Bitácora:** [docs/informes/sprint-lector-video-player.md](docs/informes/sprint-lector-video-player.md)
**Tests:** API 783/784 · Web 294 (+8) · Mobile 63 · Crypto 34 · typecheck ×3 + lints + OpenAPI verdes.

**Qué cierra:** tercer ítem del backlog. La card mock «🎬 próximamente» se convierte en un **reproductor real**: reproduce inline cuando ops sube el archivo, o muestra un placeholder con forma de reproductor («En producción») hasta entonces — mismo patrón que «Audio en producción» de Modo Guía.

**Decisión clave:** el video es **inline por bloque** (una cápsula dentro del flujo de lectura), no por capítulo como el audio → encaja como un `ChapterBlock` kind `VIDEO` con la URL en `meta.videoUrl`.

**Cómo:**

- **Schema:** valor `VIDEO` en `ChapterBlockKind` + migración aditiva `20260710120000_chapter_block_video_kind`.
- **Helper compartido `videoBlockInfo(block)`** en `@psico/types` — única fuente de verdad web + mobile. Detecta kind `VIDEO` **o** (backward-compat) `EXERCISE` con prefijo `🎬` → la data ya sembrada sube al reproductor **sin re-ingestar** (no pierde highlights). Devuelve `{url, poster, caption, durationSec}`.
- **Ingest script:** `VIDEO_MOCK` → bloque kind `VIDEO` (caption limpio).
- **Web `VideoBlock`** (`<video>` o placeholder) wireado en `BlockRenderer`; **Mobile `VideoBlock`** (`expo-av` `Video` o placeholder) wireado en `BlockView`.
- **README §video** con la guía ops (ffmpeg MP4 +faststart, poster, UPDATE del `meta`).

**Privacidad (ADR 0007):** videos = contenido público licenciado; `videoUrl` es URL pública directa (sin firmar, sin cripto). Nada del Diario/Eco toca la reproducción.

**Tests:** `VideoBlock.test.tsx` web (+8) cubre el helper (detección VIDEO + 🎬 legacy + parse meta) y el componente (placeholder / `<video>` real / caption).

**Deuda / ops:** subir los videos reales a R2 + setear `meta.videoUrl` (como los m4a del audio) · migración sin aplicar en Railway.

**Backlog restante:** refinar Eco con contenido _(siguiente, pedido del usuario)_ · sugerencias adaptativas de Eco · character-level highlights mobile.

---

### Sesión — 2026-07-11 ✅ COMPLETADA — Mapa Emocional V2 · Fase A (auditoría) + Fase B (contratos)

**Rama:** `feature/emotional-map-v2-fase-b`
**Bitácora:** [docs/informes/sprint-v2-fase-b-contratos.md](docs/informes/sprint-v2-fase-b-contratos.md)
**Docs nuevos:** [docs/architecture/emotional-map-v2.md](docs/architecture/emotional-map-v2.md) · [docs/product/emotional-map-copy-contract.md](docs/product/emotional-map-copy-contract.md) · [docs/product/learning-vs-emotional-map.md](docs/product/learning-vs-emotional-map.md) · [docs/research/emotional-map-model-registry.md](docs/research/emotional-map-model-registry.md) · [ADR 0014](docs/adr/0014-emotional-map-v2-facts-narrator.md)

**Contexto:** el usuario entregó el prompt maestro "PSICOCONTENT — Auditoría y diseño de la arquitectura V2". La **Fase A** (auditoría read-only, secciones A–M) verificó contra el repo: engagement alimenta ejes psicológicos (conexión/propósito), el LLM crea puntuaciones numéricas, `pct` global "Comprensión emocional" (web + mobile), "Te recuperas rápido" desde n=20 vs paper que exige ~100, "Confianza 100%" alcanzable con n=40 (cobertura CI real ≈78%), **EWS serializado al cliente público** (sensibilidad 40%), análisis local de texto **sin opt-in** y **sin borrado en cascada** de derivados, y la landing prometiendo que Eco "relee lo que escribiste" (imposible con E2E). Lo que ya está bien: cripto E2E, crisis flow separado del mapa, Eco con RAG y sin impersonación, banco de personas, núcleo matemático OU publicable.

**Decisión de producto del usuario:** el Mapa Emocional **se transforma, no se elimina**.

**Fase B construida (cero cambio de comportamiento público):**

- `shared/flags.ts` (6 flags env-based, defaults = comportamiento actual; `EMOTIONAL_MAP_OU` absorbido).
- `emotional-map/model-registry.ts` + spec — IDs canónicos H1/OU-G0/OU-GT/OU-O1/EWS-R1/TXT-L1/CHK-S1; gates anclados a constantes reales (RECOVERY_MIN_OBS=20 pineado como violación conocida).
- Palancas en el scoring puro: `ewsPublic` (false → `ews: null` en el wire) y `llmScoringEnabled` (false → provider jamás llamado, sin números fabricados).
- **Fix privacidad:** FK CASCADE `DiaryTextFeature.entryId → DiaryEntry` (migración `20260711000000_text_feature_entry_cascade` con limpieza de huérfanos).
- Ratchets: `emotional-map.v2-contract.spec.ts` (violaciones 5.1/5.2/5.3 pineadas + tests de palancas) y `copy-contract.spec.ts` (15 términos prohibidos × 8 archivos públicos, snapshot exacto de hoy).

**Decisiones pendientes de aprobación (L1–L6, detalle en emotional-map-v2.md §6):** ~~L1 hotfix B'~~ (✅ aprobada e implementada — ver sesión siguiente) · L2 radar restringido a autoinforme · L3 LLM→Narrator · L4 opt-in análisis local · L6 alcance LearningDashboard.

---

### Sesión — 2026-07-11 ✅ COMPLETADA — Mapa Emocional V2 · Fase B' (hotfix L1)

**Rama:** `feature/emotional-map-hotfix-b-prime`
**Bitácora:** [docs/informes/sprint-v2-fase-b-prime-hotfix.md](docs/informes/sprint-v2-fase-b-prime-hotfix.md)
**Tests:** API 797/798 (1 skipped sentinel) · Web 299 · Mobile 65 · typecheck ×3 + lints + OpenAPI verdes.

**Qué cierra:** la decisión **L1** aprobada por el usuario ("vamos con L1") — los tres claims públicos que el paper no sostiene, usando las palancas pre-cableadas en Fase B:

1. **EWS fuera del wire público** — `EMOTIONAL_MAP_EWS_PUBLIC` default off (sensibilidad 40 %, E5). El detector sigue corriendo interno para research/banco (la función pura mantiene default true; persona `senal-temprana` intacta). La UI además ignora `ews` defensivamente aunque un blob cacheado lo traiga.
2. **Gate de recuperación 20 → 100** — `RECOVERY_MIN_OBS = 100` (θ no identificable bajo n≈100, E1). Fila con nota honesta "Reuniendo más información · ~N registros más".
3. **Copy afectivo neutro descriptivo** — twins `affect-copy.ts` reescritos: "Nivel central en categorías agradables" (no "tu ánimo de base es bueno"), "Ritmo de retorno estimado" (no "te recuperas rápido"), "Variación alrededor de tu tendencia" (no "muy parejo"); headlines de tendencia neutrales. "Confianza N %" → `evidenceBaseLabel` (base limitada/moderada/más sólida). `EWS_NOTE`/`ewsNote` eliminados.
4. **Landing sin claim falso** — chat demo ya no dice "releyendo lo que escribiste esta semana" (imposible con E2E); Eco reflexiona sobre la conversación presente y la resonancia se propone confirmable.

**Ratchets encogidos (nunca crecen):** `copy-contract.spec.ts` 8 → 5 archivos pineados (MapAffectDynamics + ambos affect-copy limpios); "KNOWN VIOLATION 7.4" del v2-contract reemplazada por asserts del flag OFF + vista research viva.

**Sin migración, sin endpoint nuevo, sin cambio de shape** — `ews` era opcional desde Etapa 5. ADR 0007 intacto.

**Decisiones abiertas restantes:** L2 (radar solo autoinforme) · L3 (LLM→Narrator) · L4 (opt-in análisis local) · ~~L6~~ (✅ resuelta en Fase C — ver sesión siguiente).

---

### Sesión — 2026-07-11 ✅ COMPLETADA — Mapa Emocional V2 · Fase C (aprendizaje ≠ mapa)

**Rama:** `feature/emotional-map-fase-c-learning`
**Bitácora:** [docs/informes/sprint-v2-fase-c-learning.md](docs/informes/sprint-v2-fase-c-learning.md)
**Tests:** API 800/801 (+3 palanca) · Web 298 · Mobile 65 · typecheck ×3 + lints + OpenAPI verdes.

**Qué cierra:** la Fase C del programa V2 y la decisión **L6**, con un ajuste razonado sobre la recomendación: **Evolución ES el LearningDashboard** (ya existía con página + endpoint + hitos); en vez de duplicar superficie, se completó con los contadores que faltaban.

1. **`EvolucionStats` +2 campos** — `conversacionesEco` (mensajes USER, all-time) + `marcasLectura` (highlights + annotations). Web `EvoQuarter` y mobile evolución ganan las dos filas. Sin migración, sin cambio OpenAPI.
2. **El mapa deja de presentar actividad como fuentes** (cambio público) — web `MapFeed` y el feed del mapa mobile se reemplazan por un puntero a Mi Evolución ("son parte de tu recorrido, no una medida de tu mundo interior"); ambas pantallas del mapa ya no fetchean `/evolucion`.
3. **Palanca `EMOTIONAL_MAP_V2` cableada** (default off) — con el flag: conexión/propósito dejan de derivar de engagement (confianza 0, "Reuniendo datos" hasta resonancias de Fase E), voz sale de claridad, ecoDays sale de compasión/consciencia, y el **payload del LLM queda en `{entryCount, activeDays}`** (campos de engagement ahora opcionales en el provider interface, prompt condicional).
4. **Ratchets encogidos:** copy-contract 5 → 4 archivos (MapFeed limpio; mapa mobile pierde "minutos de lectura"); v2-contract +3 tests (inversión `+highlights ⇒ mapa no cambia` con flag on · payload sin engagement · default off).

**Privacidad (ADR 0007):** intacta — solo counts y metadata categórica.

**Decisiones abiertas restantes:** L2 (radar solo autoinforme) · L3 (LLM→Narrator) · ~~L4~~ (✅ resuelta en Fase D — ver sesión siguiente). Encender `EMOTIONAL_MAP_V2` queda como decisión de producto por config.

---

### Sesión — 2026-07-11 ✅ COMPLETADA — Mapa Emocional V2 · Fase D (opt-in del análisis local + evidencia)

**Rama:** `feature/emotional-map-fase-d-consent`
**Bitácora:** [docs/informes/sprint-v2-fase-d-consent.md](docs/informes/sprint-v2-fase-d-consent.md)
**Tests:** API 806/807 (+6) · Web 298 · Mobile 65 · typecheck ×3 + lints + OpenAPI verdes.

**Qué cierra:** la Fase D del programa V2 y la decisión **L4** — el análisis on-device del texto (TXT-L1) pasa de silencioso a **consentimiento explícito con borrado en cascada**, más la versión lite del Evidence Ledger.

1. **Opt-in con tres capas de enforcement** — `PrivacySettings.localTextAnalysis` default **false** (migración aditiva `20260711120000`); `POST /emotional-map/text-features` → **403 `TEXT_ANALYSIS_NOT_ENABLED`** sin consentimiento; `compute()` no lee `DiaryTextFeature` sin opt-in (filas pre-consentimiento quedan dormidas). **Opt-out ⇒ `deleteMany` de derivados** + invalidación del cache (`emotionalMapCacheKey` exportado; `UsersService` ganó inject de Redis).
2. **Clientes** — helper cacheado `textAnalysisConsent()` (twins web/mobile, fails closed); los 4 puntos de análisis (composers Diario + pestaña Reflexión del dock/sheet) verifican consentimiento ANTES de analizar. Consent cards en Seguridad (web switch + confirm inline "Desactivar y borrar"; mobile Switch + Alert destructivo, auto-cargada).
3. **Evidence lite** — `EmotionalMapDimension.evidence?: {modelId, n} | null` (cache-tolerant) con IDs del Model Registry (OU-GT/OU-G0 · CHK-S1 · TXT-L1 · H1) + n de observaciones; el modal ⓘ (web + mobile) muestra "Método X · basado en N registros". El Ledger persistido llega con ARC (Fase E).
4. **Cambio público intencional:** con default off, el texto deja de alimentar el mapa para TODOS hasta optar in — ejes "Medido" por texto vuelven a LLM/"Reuniendo datos". Seed demo consiente (`localTextAnalysis: true`) para conservar la fuente; re-correr `seed-demo-users.mjs` post-deploy.

**Privacidad (ADR 0007):** reforzada — el consentimiento gobierna incluso los datos numéricos derivados; el texto sigue E2E siempre.

**Decisiones abiertas restantes:** L2 (radar solo autoinforme) · L3 (LLM→Narrator) — Fase F. Deuda: migración + re-seed en Railway; el texto consentido aún puntúa ejes (V2 lo quiere descriptivo, Fase F).

---

### Sesión — 2026-07-11 ✅ COMPLETADA — Mapa Emocional V2 · Fase E (ciclo ARC: resonancias confirmadas)

**Rama:** `feature/emotional-map-fase-e-arc`
**Bitácora:** [docs/informes/sprint-v2-fase-e-arc.md](docs/informes/sprint-v2-fase-e-arc.md)
**Tests:** API 812/813 (+6) · Web 301 (+3 MapResonances) · Mobile 67 (+2 sheet) · typecheck ×3 + lints + OpenAPI verdes.

**Qué cierra:** la Fase E — el principio "nada entra al mapa silenciosamente" se vuelve código. Subrayar ya no es señal implícita: nace la **resonancia confirmada** (Anclar → Relacionar → Confirmar), la única señal de contenido admitida en el mapa y la fuente legítima que Conexión esperaba bajo V2.

1. **`Resonance` + `ResonancesModule`** — schema (conceptKey único por user, fuente, fecha; sin texto, sin status: toda fila ES una confirmación) + migración `20260711140000`; GET/POST (upsert idempotente)/DELETE (borrado real + ownership) con invalidación del cache del mapa.
2. **Catálogo `CHAPTER_CONCEPTS`** en @psico/types (patrón ECO_CHAPTER_PROMPTS) — concepto curado por capítulo para los 3 de la Parte I + fallback estable. El content graph con tablas (Concept/ContentUnit/BookManifest) se difiere a Author B2B (mismo criterio que L6).
3. **Modelo `ARC-C1`** (registry + scoring): bajo `EMOTIONAL_MAP_V2`, conexión = conceptos confirmados distintos / 4, confianza satura a 2, `measured: true`, evidencia `{ARC-C1, n}`, sources «Las resonancias que confirmaste sobre tus lecturas». El scoring legacy las ignora (ratchet). Flag `CONTENT_RESONANCE` default **on** (el ciclo es consentimiento explícito por diseño).
4. **UI:** web `ResonanceNudge` post-subrayado (una vez por capítulo+sesión, sessionStorage) + sección **«Mis resonancias»** en el mapa (procedencia completa: Confirmado por ti · Cap. N · fecha + Quitar con server action optimistic); mobile fila «🌱 Me resonó» en `BlockActionsSheet` (props opcionales, hint «solo si lo confirmas») + sección paridad en el mapa (Alert destructivo + rollback).

**Privacidad (ADR 0007):** la fila lleva solo metadata de catálogo — nunca el texto subrayado; todo es un tap explícito y todo puede borrarse.

**Deuda:** migración en Railway · propósito sigue "Reuniendo datos" bajo V2 (flujo de temas importantes → Fase F) · fuentes ECO/EXERCISE del enum sin UI (Fase H).

---

### Sesión — 2026-07-11 ✅ COMPLETADA — Mapa Emocional V2 · Fase F (UI V2 + L2 + L3)

**Rama:** `feature/emotional-map-fase-f-ui-v2`
**Bitácora:** [docs/informes/sprint-v2-fase-f-ui-v2.md](docs/informes/sprint-v2-fase-f-ui-v2.md)
**Tests:** API 820/821 (+8) · Web 312 (+11) · Mobile 70 (+3) · typecheck ×3 + lints + OpenAPI verdes.

**Qué cierra:** la última fase del núcleo V2 — las dos decisiones abiertas (**L2** y **L3**) + la UI V2 completa, todo detrás de un rollout server-driven con **cero cambio público** hoy (flags en default).

1. **L3 — el LLM jamás puntúa bajo V2** — `provider.score()` no se invoca (invierte la KNOWN VIOLATION 5.3 bajo el flag); ejes interpretativos sin check-in → "Reuniendo datos". Nace el **Narrator NAR-L1** (`EMOTIONAL_MAP_NARRATOR` default off): método opcional `narrate(facts)` que recibe SOLO números ya calculados y devuelve copy `{headline, body}`; cualquier fallo → mapa intacto sin narrative. Apagarlo no cambia datos (Facts/Narrator, principio 3).
2. **L2 — radar restringido a autoinforme** — la UI V2 no tiene radar de 6 ejes ni "Comprensión emocional N %"; el radar queda solo como **«Cómo me describí»** (3 ejes CHK-S1, chip "Autoinformado", triángulo solo con los 3 respondidos). El mini-map de Inicio usa el mismo componente en modo compact.
3. **Wire V2 + secciones** — `v2` marker (solo con `EMOTIONAL_MAP_V2` on **y** `EMOTIONAL_MAP_LEGACY_UI` off; el service lo strippea en la ventana de dual-run) · `momento` (último ánimo literal) · `lenguaje` (**TXT-L1 pasa a descriptivo-only bajo V2** — cierra deuda de Fase D: el texto ya no puntúa ejes) · `narrative`. `pct` queda en el wire por compat (cron snapshots/Evolución) pero la UI V2 nunca lo renderiza. Gate de tendencia bajo V2: dirección retenida hasta `TREND_PUBLIC_MIN_OBS=60`.
4. **UI V2 web + mobile** — componentes `MapMomento`/`MapSelfReport`/`MapLenguaje`/`MapNarrative` (web) + `MapSelfReportCard` (mobile); páginas ramifican por `map.v2`; modal ⓘ con copy V2 y «charlas con Eco» (única frase pública que cambia hoy).
5. **Ratchets:** copy-contract +6 archivos limpios y snapshot 4→3 (MapInfoButton limpio; lo pineado vive solo en ramas legacy → Fase G las borra); v2-contract +6 tests; service spec +3 (dual-run); registry +NAR-L1 con spec pineando IDs.

**Privacidad (ADR 0007):** el Narrator recibe solo números/tokens categóricos ya calculados — nunca texto ni ciphertext.

**Encender la UI V2** = `EMOTIONAL_MAP_V2=on` + `EMOTIONAL_MAP_LEGACY_UI=off` (decisión de producto por config, con dual-run intermedio opcional). **Siguiente:** Fase G (retiro del layout legacy + serie de Evolución) · Fase H (Eco contextual + flujo de «temas importantes» para Propósito).

---

### Sesión — 2026-07-11 ✅ COMPLETADA — Mapa Emocional V2 · Fase G (el V2 es el producto)

**Rama:** `feature/emotional-map-fase-g-legacy-retirement`
**Bitácora:** [docs/informes/sprint-v2-fase-g-legacy-retirement.md](docs/informes/sprint-v2-fase-g-legacy-retirement.md)
**Tests:** API 820/821 · Web 306 · Mobile 70 · typecheck ×3 + lints + OpenAPI verdes.

**Qué cierra:** la fase de transición del programa V2 — a diferencia de B–F (todo detrás de flags), **este PR SÍ cambia el producto**:

1. **Defaults flipped** — `EMOTIONAL_MAP_V2` default **on** · `EMOTIONAL_MAP_LEGACY_UI` default **off**. `EMOTIONAL_MAP_V2=off` en Railway queda como palanca de rollback a nivel de datos (el scoring legacy sobrevive solo para eso; specs pineados con `pinLegacyMode()`).
2. **Layout legacy BORRADO** — MapStage/MapDims (web, + test) + rama stage/dims del mapa mobile + radar 6-ejes/% del mini-map de Inicio; los clientes renderizan la UI V2 siempre, null-tolerant ante rollback. MapInfoButton con copy V2 único.
3. **Copy-ratchet en CERO** — `KNOWN_VIOLATIONS = {}`; cualquier término prohibido en superficie pública del mapa rompe el build, sin excusa legacy.
4. **Evolución: «Cobertura de tu mapa»** — `EmotionalMapSnapshot.coverage` (migración aditiva `20260711180000`), cron escribe pct+coverage, charts web/mobile trazan cobertura («cuánta información tienes, no cómo estás») y saltan filas pre-Fase-G. `pct` queda sin consumidor de UI — solo historial + rollback.
5. **Seed demo** confirma 2 resonancias de la Parte I (Conexión se enciende bajo V2). Re-correr `seed-demo-users.mjs` post-deploy.

**Deuda ops:** migraciones `20260711120000` + `20260711140000` + `20260711180000` + re-seed en Railway.
**Siguiente:** Fase H — Eco contextual (scopes + citas + propuestas confirmables) + flujo de «temas importantes confirmados» → fuente de Propósito. Remoción total de `pct` cuando cierre la ventana de rollback.

---

### Sesión — 2026-07-12 ✅ COMPLETADA — Mapa Emocional V2 · Fase H (Eco contextual + ARC-P1 Propósito)

**Rama:** `feature/emotional-map-fase-h-eco-contextual`
**Bitácora:** [docs/informes/sprint-v2-fase-h-eco-contextual.md](docs/informes/sprint-v2-fase-h-eco-contextual.md)
**Tests:** API 828/829 (+4) · Web 308 (+2) · Mobile 70 · typecheck ×3 + lints + OpenAPI verdes.

**Qué cierra:** la última fase del programa V2 — Eco se vuelve contextual al lector y **Propósito** obtiene su fuente legítima (cerraba el último eje que reunía datos bajo V2).

1. **Scope de lectura** — `EcoScope {bookSlug, chapterOrder}` opcional en `POST /api/eco/messages` (dock web / sheet mobile). Acota el RAG al libro, ancla el prompt al tema del capítulo y ofrece el concepto como resonancia confirmable. Sin scope, Eco standalone sin cambios.
2. **Citas deterministas** — `done.sources: EcoSource[]` lista los pasajes libro/capítulo realmente recuperados (de los hits del RAG, nunca claims del LLM); UI «Contexto consultado: …».
3. **Ciclo ARC completo** — `done.resonanceOffer` propone el concepto del capítulo; solo un tap explícito lo persiste con `source: "eco"` (nada silencioso). Chip web + card mobile.
4. **ARC-P1 → Propósito** — `Resonance.important` (migración aditiva `20260712000000`) + `PATCH /api/resonances/:id` + toggle ⭐ en «Mis resonancias». Bajo V2, Propósito = temas importantes distintos / 3 (satura), «Medido», evidencia `{ARC-P1, n}`. Legacy conserva el propósito por progreso de lectura (ratchet).
5. **Registry** +ARC-P1 · **spec** pinea el id.

**Privacidad (ADR 0007):** `EcoScope`/`EcoSource` = metadata de catálogo (contenido público), `important` es un booleano; el mensaje a Eco sigue cifrado E2E.

**Deuda ops:** aplicar migración `20260712000000` en Railway.
**Programa V2 CERRADO** con Fase H (A→H): aprendizaje ≠ mapa, sin pct global, LLM nunca puntúa, todo con procedencia + confirmación explícita. Fase I/J (media multimodal + safety tiers) post-v1.

---

### Sesión — 2026-07-12 ✅ COMPLETADA — Sugerencias adaptativas de Eco (backlog de producto)

**Rama:** `feature/eco-adaptive-suggestions`
**Bitácora:** [docs/informes/sprint-eco-adaptive-suggestions.md](docs/informes/sprint-eco-adaptive-suggestions.md)
**Tests:** API +11 · Web +4 · Mobile +4 · typecheck ×3 + lints + OpenAPI verdes.

**Qué cierra:** el último ítem del backlog de producto aprobado — Eco propone aperturas de conversación adaptadas a la actividad reciente (lectura, reflexión) y al ánimo autoinformado del Mapa. **Read-only**: las sugerencias LEEN el mapa/actividad para PROPONER; nunca escriben nada (principio V2). Curadas por reglas, cero LLM, copy honesto (refleja auto-reportes explícitos, jamás "la IA notó").

1. **`GET /api/eco/suggestions`** — selector puro `buildEcoSuggestions(signals)` con reglas priorizadas: continue-chapter (scope) → after-chapter → mood (desde el `momento` del Mapa: hard/low→apoyo, good/great→saborear, ok→nada) → after-reflection (solo el hecho, jamás el texto) → cold-start fallback. `EcoSuggestionService` reúne señales (ReadingSession + `EmotionalMapService.getForUser` cacheado + DiaryEntry.createdAt + conteo EcoMessage).
2. **Home** — `HomeEcoMoment.suggestions` (top 2) vía `topForHome`, en el agregador de `/api/home`.
3. **Web** — `EcoSuggestions` (strip en EcoShell, siembra composer + scope) + `EcoMomentSuggestions` (chips en la Home Eco card → handoff + navega). Handoff reader→Eco generalizado (`source` opcional + `scope?`; EcoShell aplica el scope).
4. **Mobile** — paridad: strip en la pantalla Eco + chips en la Home Eco card; handoff generalizado igual que web.

**Privacidad (ADR 0007):** el selector lee solo metadata categórica/temporal (libro/capítulo, timestamps, token de ánimo autoinformado, conteos). Ningún ciphertext se selecciona.

**Deuda:** sin integration test del service (queries Prisma reales); oferta de resonancia desde `EXERCISE` sigue sin UI.

---

### Sesión — 2026-07-12 ✅ COMPLETADA — Encender el Narrator del Mapa (NAR-L1 default on)

**Rama:** `feature/emotional-map-narrator-on`
**Tests:** API +1 (default pin) · sin cambios en web/mobile/crypto.

**Qué cierra:** decisión de producto pendiente tras Fase H — el **Narrator** (NAR-L1, Fase F) pasa de apagado a **encendido por defecto**. `EMOTIONAL_MAP_NARRATOR` default `false → true` en `shared/flags.ts` (mismo patrón de flip que Fase G).

- Bajo V2, cuando el provider implementa `narrate`, el mapa gana una narrativa corta (`{headline, body}`) construida SOLO de los facts ya calculados (momento, valores de autoinforme, params de dinámica, conteo de resonancias). **Nunca crea ni altera números** (facts/narrator separation, principio 3).
- **Sigue apagable:** `EMOTIONAL_MAP_NARRATOR=off` es el rollback. Cualquier fallo de `narrate()` (incl. `ANTHROPIC_API_KEY` ausente) cae a narrative null y el mapa renderiza igual.
- Test nuevo (ratchet) fija el default on, invirtiendo el pin de Fase F. `MapNarrative` ya estaba en el copy-contract limpio.

**Privacidad (ADR 0007):** el Narrator recibe solo números/tokens categóricos ya calculados — nunca texto ni ciphertext.

**Deuda ops:** para que se vean narrativas en prod hay que configurar `ANTHROPIC_API_KEY` en el servicio API de Railway. Sin la key, el mapa sigue completo sin narrative (comportamiento definido).

---

### Sesión — 2026-07-12 ✅ COMPLETADA — Resonancia desde ejercicios (tercer origen del ciclo ARC)

**Rama:** `feature/arc-exercise-resonance`
**Bitácora:** [docs/informes/sprint-arc-exercise-resonance.md](docs/informes/sprint-arc-exercise-resonance.md)
**Tests:** Web +3 · Mobile +3 · typecheck + lint ×2 · API/crypto sin cambios · OpenAPI sin cambio de wire.

**Qué cierra:** la deuda explícita de Fase H — «oferta de resonancia desde `EXERCISE` (el enum ya la contempla; falta el flujo desde los ejercicios)». El ciclo ARC alimentaba Conexión desde `HIGHLIGHT` (Fase E) y `ECO` (Fase H); el tercer valor `EXERCISE` estaba cableado end-to-end en backend pero sin productor de UI. Un lector que interactúa por ejercicios no tenía forma de confirmar una resonancia.

- **`ExerciseResonanceOffer`** (web + mobile) — componente presentacional standalone (testeable fuera de la pestaña cripto-gated): «Hiciste este ejercicio sobre «X». ¿Te resonó?» → confirma con `source: "exercise"`.
- **ReflexionTab / ReflexionSheetTab** — en el estado guardado, si la reflexión se abrió desde un ejercicio (`fromExercise`), renderizan la oferta sobre los botones existentes.
- **Dock / Sheet / LectorShell / pantalla mobile** — propagan `reflexionFromExercise` + `concept`; se marca `true` SOLO al abrir la reflexión desde un ejercicio (card de reflexión + nudge del ejercicio de respiración). El subrayado→reflexión queda `false` (ya lo cubre el nudge de highlight).

**ARC respetado:** ancla = completar el ejercicio; confirmación = tap explícito; descartar no guarda nada; idempotente por `(user, conceptKey)`.

**Privacidad (ADR 0007):** la resonancia lleva solo metadata de catálogo — nunca el texto de la reflexión (sigue cifrado E2E).

**Deuda:** sin test del flujo completo (crypto gate); character-level highlights mobile + m4a/videos a R2 siguen abiertos.

---

### Sesión — 2026-07-13 ✅ COMPLETADA — Auditoría de env + fix del seed (desbloqueo de Railway)

**Rama:** `fix/seed-idempotent-chapterblocks` · **PR** #522 (develop) + #523 (sync main) · commits `d2da8fa` → `d8ad8a7`
**Bitácora:** [docs/informes/deploy-2026-07-13-seed-fix.md](docs/informes/deploy-2026-07-13-seed-fix.md)

**Contexto:** prod servía un build del 07-10 (`/api/eco/suggestions` → 404). El usuario pidió auditar las variables de entorno de Railway/Vercel, disparar el deploy y corregir lo que persistiera; adjuntó el log del deploy fallido.

**Auditoría de env (solo nombres + set/missing, valores redactados):**

- Railway API (46 vars): 13/13 requeridas ✅ + opcionales (REDIS/RESEND/GOOGLE/OPENAI/VOICE_PROVIDER/VAPID/JWT/NODE_ENV). Faltan solo `DEEPGRAM_API_KEY` (irrelevante, Voice usa Whisper) y `SENTRY_DSN`.
- Railway Worker (40 vars): 13 requeridas + REDIS_URL ✅.
- Vercel web: `NEXT_PUBLIC_API_URL` + `NEXT_PUBLIC_GOOGLE_CLIENT_ID` + `NEXT_PUBLIC_VAPID_PUBLIC_KEY` ✅.
- DB: **38/38 migraciones aplicadas** (incluye Fases D–H) — la deuda de migraciones acumuladas quedó **resuelta**.

**Causa raíz (del log):** `prisma migrate deploy` (Prisma 7) encadena el seed (`migrations.seed`); `seed.ts` crasheaba con **P2002** en `chapterBlock.upsert` — el contenido real ingerido (Parte I, IDs cuid) chocaba con los IDs estables del seed en `(chapterId, order)`. Además el seed revertía los títulos reales a placeholder en cada deploy.

**Fix (`apps/api/prisma/seed.ts`):** seed idempotente + no-destructivo — (1) salta capítulos que ya tienen bloques (contenido ingerido gana), (2) alinea títulos de book1 ch1/ch2 al canónico (`titles.json`) para auto-curarlos.

**Verificación:** `main`=`d8ad8a7`, Railway auto-desplegó, build nuevo online ~5 min. `/api/eco/suggestions` 404→**401**, más `/api/emotional-map/text-features`, `/api/resonances`, `/api/eco/messages`, `/api/patrones` todas 401 (vivas). Env ✅ + DB al día ✅ + seed idempotente ✅ → listo para probar E2E.

**Housekeeping documental (misma sesión):** corregido en docs el flag NAR-L1 (`docs/research/emotional-map-model-registry.md`) que decía "default off" → **default on** (flip del 07-12).

**Deuda:** Stripe price IDs reales (confirmar en dashboard) · Sentry DSN · ingesta de los 3 capítulos reales contra la DB destino para el E2E del lector (ver checklist abajo).

---

### Sesión — 2026-07-14 ✅ COMPLETADA — Login prod fix + Mapa Emocional · radar hexagonal honesto (web)

**Ramas:** fix del login (env Vercel) + `feature/emotional-map-hexagon-radar`
**Bitácora:** [docs/informes/sprint-mapa-radar-hexagono.md](docs/informes/sprint-mapa-radar-hexagono.md)
**Tests:** Web 316/316 (+5 MapRadar, InicioV2 actualizado) · copy-contract + v2-contract verdes.

**1) Fix de login en producción.** El error `digest: 4082070354` era un Server Action de Next crasheando: `NEXT_PUBLIC_API_URL` estaba guardada como **"sensitive"** en Vercel → vacía en build → `lib/api.ts` con `??` no atrapaba el string vacío → URL relativa `/api/...` → `fetch` server-side inválido. Fix: re-agregar la env como `--no-sensitive` con el valor de Railway + `vercel redeploy`. Verificado end-to-end en el navegador (login demo → dashboard). **Ojo:** `NEXT_PUBLIC_GOOGLE_CLIENT_ID` y `NEXT_PUBLIC_VAPID_PUBLIC_KEY` también están sensitive-vacías (afecta Google Sign-in + Web Push); pendiente re-agregarlas con sus valores.

**2) Radar hexagonal honesto.** El usuario pidió recuperar el estilo radar del mapa anterior. Se construyó **`MapRadar.tsx`** (web): hexágono SVG de 6 ejes donde cada punta llega a su valor **solo con señal real** (`confidence >= 0.15`); las que faltan se dibujan punteadas + "Reuniendo datos", nunca un valor por defecto (el `?? 0.5` fabricado del radar viejo). El polígono conecta solo las puntas con datos y crece conforme el usuario alimenta el mapa. Sin porcentaje global. Procedencia por punta (Tu check-in / Tu ánimo / Tus resonancias, mapeado de `evidence.modelId`). Reemplaza a `MapSelfReport` (triángulo de 3 ejes) en `mapa/page.tsx` y en el mini-mapa de Inicio (`compact`). `MapSelfReport` + test eliminados; copy-contract actualizado (cuidado: **"medido"** y **"confianza"** son términos prohibidos). Verificado en el navegador con la cuenta demo: Calma 72 % · Claridad 88 % · Compasión 78 % · Consciencia 83 %, Conexión + Propósito reuniendo datos.

**Privacidad (ADR 0007):** el radar es solo UI — consume `EmotionalMapDimension[]` (números + procedencia), nunca texto.

**3) Paridad mobile (mismo PR).** `react-native-svg 15.8.0` instalado (SDK 52); **`MapRadarCard.tsx`** con el hexágono en react-native-svg + filas honestas, reemplaza a `MapSelfReportCard` en `(tabs)/mapa.tsx` (mobile no tiene mini-mapa en Inicio). 4 tests nuevos, suite mobile 78/78. **Sin rebuild:** el proyecto corre en Expo Go, que ya trae `react-native-svg` bundleado (versión del SDK 52) → el radar se ve al recargar; solo un dev-client/build de tienda necesitaría reconstruirse.

**Cierres posteriores (2026-07-14):** `/logout` 500 → Route Handler (PR #536, en prod); card "Comprensión emocional 74 %" del nav shell reemplazada por un CTA honesto al Mapa (sin % global inventado).

**Deuda:** `shell/Radar.tsx` + `MapaPreviewCard.tsx` quedan sin uso (limpieza opcional) · Google/VAPID `NEXT_PUBLIC_*` sensitive-vacías en Vercel.

---

### Sesión — 2026-10-16 ✅ COMPLETADA — Landing aprobada F2.1 + Open Verse e iconos

**Rama:** `feat/landing-aprobada-f21` · head `00bd5864`, 11 commits sobre `main` `8cb480c0`
**Publicada y en revisión:** [PR #782](https://github.com/georgenton/psico-platform/pull/782), Draft contra `main`, **CI 14/14 verdes** —los seis trabajos en los dos disparadores, más Conventional Commits y Gitleaks—. Sin fusionar.
**Preview de staging BLOQUEADO** (`PREVIEW_WEB_STAGING = BLOCKED_BY_DEPLOYMENT_TARGETING`): `feelverse-staging-web` está fijado a `main`@`HEAD`, la vía limpia `deploy(pull_request_id)` devuelve error interno del servidor, y no hay dominio ni DNS comodín donde servir un preview. Desbloquearlo exigía crear configuración o DNS, las dos fuera de límites. Nada quedó a medias y el artefacto anterior (`sha256:8a3cd36e…`, commit `8cb480c0`) sigue sano e intacto. Staging muestra todavía la landing anterior.
**Tests:** Web 205 archivos / 2386 casos · 50 comprobaciones de navegador · API y crypto sin tocar

**Qué se construyó.** La portada servía `docs/design/redesign-v2/`, la dirección que la
auditoría del 27-09 descartó. Se sustituye por la referencia aprobada ese día con su
ajuste 2.1, recuperada del proyecto de Claude Design `019e08a5-…` y espejada en
`docs/design/web-publica-f2-1/` y `web-publica-f2/` (sin sus cuatro notas internas, que
son privadas, y sin los 20 KB de andamiaje que inyecta la herramienta).

La referencia se identificó **por contenido**: el proyecto tenía cinco carpetas con
nombres parecidos, y la nota de entrega de F2.1 se titula con las tres peticiones
exactas del encargo 2.1 en Notion.

**Cómo se porta sin perder fidelidad.** `src/app/landing.css` y
`src/components/landing/sprite-iconos.ts` son **generados** desde la referencia por
`apps/web/scripts/landing/generar-*.mjs`; el generador falla si una de sus cuatro
adaptaciones deja de aplicar. Las secciones que el prototipo pintaba con JavaScript se
renderizan en servidor desde `datos.ts`. Medido sección por sección a 1440, 1280, 768,
390 y 320 px en los dos temas: **68 de 80 comparaciones coinciden**, con ±1 px CSS de
tolerancia porque capturar a 2× convierte medio píxel en uno. Las 12 restantes tienen
dos causas, las dos pedidas por el encargo: `biblioteca` en 10 —tres obras confirmadas
en lugar de los cuatro títulos de la maqueta, hasta −872 px en móvil, donde desaparece
una fila— y `libro` a 320 px en 2, porque la leyenda de formatos ya no promete audio ni
video. Los dos temas se comportan igual, así que no hay divergencia por tema. El
reflujo a 320 px lo corrige la implementación: la referencia desborda y esta no.

`capturar.mjs` también vive en el repositorio. Sin él, `paquete-revision.mjs`
documentaba entradas que sólo un script temporal sabía producir: el paquete se podía
armar una vez y no volver a armar.

**Lo que el reinicio de Tailwind rompía** (medido, no supuesto): márgenes de párrafo,
el interlineado de `h1/h2/h3` desde un token inexistente, `svg{display:block}` y el
subrayado de enlaces. Se devuelven dentro de `.fh` con la especificidad justa.

**Open Verse e iconos.** La landing traía un segundo componente de marca; ahora toda la
aplicación usa `components/brand/FeelVerse.tsx`. De los iconos de la barra, cinco de los
siete comunes ya eran idénticos al sistema aprobado —la cabecera que los atribuía a
`redesign-v2` era falsa—; los dos que divergían, salir y diario, se alinearon.
`icons.design.test.ts` lo fija comparando contra `docs/design/assets/icons.jsx`.

**Lo que NO hace esta landing.** No vende: los importes son los de la maqueta, con su
aviso «Propuesta de precios · No disponible para compra», sin pasarela, y las seis
condiciones que bloquean abrir cobros aparecen como «Por definir». **D-ORD sigue
abierto.**

**Componentes comunes: el sistema llega fiel.** De 46 tokens `--fv-*` resolubles en la
raíz, **46 coinciden** con la referencia en los dos temas por los cuatro ambientes. Las
únicas diferencias son cuatro alias de tipografía que pasan por `next/font`, `160ms`
escrito `.16s`, y una corrección de contraste declarada con números: `--ren-muted` de
`#706b62` a `#67625a`, porque el valor del diseño se queda en 4,35:1 sobre los paneles
teñidos de Renacimiento. Esa se conserva; reproducir el diseño no incluye reintroducir
un fallo de contraste.

Dos cosas que parecían defectos y no lo son: el radio **cambia con el tema por diseño**
(panel 24 px en Contemporary, 6 px en Renacimiento) y el control principal de envío mide
384×44. El elemento de 24 px era el enlace auxiliar «¿Cómo?».

**Hallazgo del ambiente Noche (#728), inventariado y no corregido.** Doce alias
declarados en `<html>` como `var()` de un token que Noche redefine en `body` se quedan
con el valor claro: bordes y sombras conservan el claro, y un acento de enlace cae a
2,65:1 / 2,58:1 en vez de subir al claro del ambiente. El resolutor determinista ya
modelaba el fenómeno y Círculos lo esquivó en su hoja, pero no estaba escrito qué
alcanza; ahora sí, en `globals.css`. **Hoy es latente** en lo visitable sin sesión
—acceso y registro sólo llegan a Calma, y la landing lleva tema y ambiente en el mismo
elemento—. Las pantallas del panel sí llegan a Noche y **no se recorrieron con sesión**.
Corregirlo mueve valores que fijan `color-contracts.ts`, el trinquete de
`a11y-token-contract` y el apaño de Círculos: es el sistema de color, no la landing.

**Deuda y decisiones abiertas:**

- **Subir los 4 commits, abrir PR y preview de Web en staging**: una sola decisión de
  Jorge, propuesta con su reversión en FV-42. Nada de eso se ejecutó.
- **El espejo de `docs/design/`** no se elimina y **no se da por aprobada su
  exposición**: repositorio público, exportación privada de Claude Design.
- Los importes hipotéticos quedan visibles en `datos.ts` y en los dos `data-f2*.js` del
  espejo.
- La landing carga Geist, Geist Mono, Newsreader y Source Serif 4 **dos veces** —por
  `next/font` y por el `<link>` a Google Fonts—. Unificarlas se probó y se revirtió:
  bajaba la fidelidad de 8/9 secciones a 1–4/9 porque cambian las métricas. Sobre la
  cadena externa, pasar el `@import` de la hoja a un `<link>` en el documento ganó
  **36 ms**, no el orden de magnitud esperado; el remedio real —carga no bloqueante,
  ~90 ms constantes— deja sin resolver el destello de texto.
- **Las pantallas del panel no se revisaron con sesión** en Contemporary/Renacimiento ×
  cuatro ambientes. Es el hueco que queda de la revisión por familias.
- Los CTA de las tarjetas se alinean al pie, que la referencia no hace; con tres obras
  de contenido desigual, sin eso quedaba un hueco de ~190 px.

---

### Sesión — 2026-10-22 ✅ COMPLETADA — Catálogo de Familias + UAT del lector en staging

**Ramas:** `fix/catalogo-familias-ensambladas` ([PR #797](https://github.com/georgenton/psico-platform/pull/797), fusionado en `f22aa84c`) · `chore/uat-lector-staging`
**Bitácora de la UAT:** [docs/informes/uat-2026-10-22-lector-staging.md](docs/informes/uat-2026-10-22-lector-staging.md)
**Tests:** API 254 archivos / 3888 pruebas (+12) · typecheck ×2 · eslint · contrato OpenAPI en OK.

**Lo que se corrigió (PR #797, fusionado):** el seed creaba _Familias Ensambladas_
acreditada a una identidad de fixture y publicada, contra lo que dice la landing
aprobada. Nace sin autor («Autoría por confirmar») y sin publicar. El nombre declarado
el 2026-10-13 **no** se escribe: esa nota no autoriza corregir la fila alojada, así que
la fuente sigue PENDING y la corrección va por el plan de reparación aprobado.
`isPublished` sale también del `update` del upsert, donde reafirmaba la publicación en
cada corrida y hacía imposible despublicar el libro sin editar el archivo.

Retirarlo **rompía el onboarding**, y lo rompió ese mismo PR: dos de los siete motivos
apuntan a ese libro y la búsqueda filtra por publicación, así que el paso final
respondía 404. Ahora cae al ancla; el 404 sobrevive sólo para un catálogo sin ningún
libro recomendable. Las alternativas se resuelven después del fallback, porque en
paralelo el libro recomendado podía volver como su propia alternativa. Y dos razones
más el copy de respaldo dejan de abrir con el nombre de pila del autor de demo.

**Lo que la UAT encontró (sin escribir nada — todo `GET` más una consulta
`BEGIN READ ONLY` dentro del contenedor de la API):**

- **La landing anuncia un modo que el despliegue no puede dar.**
  `ChapterExperienceVersion` tiene **cero filas**: no hay ninguna microguía publicada
  ni en borrador, para ningún libro. El código del lector guiado sí está (es el PR
  #794, el commit que staging sirve); lo que falta es contenido publicado, retenido por
  la puerta editorial de los ADR 0027/0028. No es defecto de código: es una promesa en
  presente que el despliegue no sostiene.

  > **⚠ Corregido el 2026-10-24.** El párrafo de arriba se conserva como se
  > escribió, y su conclusión es **falsa**. Contar
  > `ChapterExperienceVersion` mide **una sola** de las dos fuentes: el
  > repositorio de experiencias es híbrido y también resuelve **en código**, de
  > modo que con la tabla vacía
  > `GET /api/experiences/discovery/emociones-en-construccion/1` devuelve **un**
  > recorrido. Peor: ese recuento **no habla de las cinco microguías** de la
  > landing, que viven en el catálogo de **Guide** y **sí existen**
  > (`eec-c1-teorias-como-lentes@1`, `…rostro-como-pista@1`,
  > `…alarma-antes-del-relato@1`, `…emocion-informa-no-manda@1`,
  > `…construida-no-significa-falsa@1`). La experiencia legado
  > `eec-c1-cuerpo-antes-que-mente@1` no es ninguna de esas cinco y está
  > **retirada para nuevos inicios** —su paso `CATALOG_PRACTICE` ancla a un
  > encabezado que el manuscrito canónico ya no tiene—, así que **abrir el
  > rollout no la haría ejecutable**. Lo que cierra el modo guiado hoy es el
  > rollout: `GUIDE_ROLLOUT_MODE = off`, sin allowlist de piloto. `available`
  > describe al actor que pregunta; el modo efectivo es del entorno. Detalle
  > en `docs/informes/uat-2026-10-22-lector-staging.md`.

- **El nombre de fixture sobrevive en `Book.summary` de _EEC_**, que el repositorio ya
  prohíbe (`seed-authorship.spec.ts:144`). Misma forma que el defecto de publicación:
  el arreglo vive en el seed y la fila alojada conserva el texto viejo. **La reparación
  de autoría tiene que alcanzar los campos de copy, no sólo la clave ajena.**
- La **Lectura** cumple de sobra: 376 bloques reales en el capítulo 1 de _EEC_, los diez
  capítulos agrupados en sus tres partes. La landing, por su parte, es impecable.
- Dos falsos positivos quedan escritos para no volver a investigarlos: dos 503 en el
  primer _prefetch_ fueron arranque en frío (veinte peticiones en paralelo después, todas
  200), y el «Siguiente» del paso 5/5 está **oculto**, no habilitado.

**Deuda abierta:** `Book.summary` de EEC y la bio de la identidad de fixture esperan que
la reparación de autoría cubra copy · la fila alojada de _Familias_ sigue publicada y mal
acreditada (actos editoriales con su propia ventana) · si las cinco microguías se
ejecutan en el lector queda **sin verificar**, porque montarlo escribiría progreso en una
cuenta personal: necesita la cuenta sintética · el worker de staging corre un commit
distinto del de API y Web.

---

### Sesión — 2026-10-23 ✅ COMPLETADA — La reparación de autoría alcanza el copy

**Rama:** `feat/authorship-repair-copy-fields` ([PR #799](https://github.com/georgenton/psico-platform/pull/799), fusionado por squash en `8cc6270c`, CI 15/15)
**Tests:** API 3911 (+2 archivos) · `authorship-repair.pg-spec.ts` **39/39** contra PostgreSQL real (eran 35) · suite de locks 1344 · typecheck ×2 · eslint · prettier · `generate:check` OK.

**Qué cierra:** la deuda que dejó escrita la UAT del 2026-10-22, justo arriba. Retirar la
clave ajena y las credenciales corrigió la firma y nada más: la sinopsis del libro ancla
seguía abriendo con el nombre de la identidad de fixture mientras la cabecera acreditaba
al autor de fuente, y la bio de esa identidad afirmaba una especialidad profesional. Las
dos se servían en público sin sesión. Un lector no distingue una firma de una frase.

**Lo que propone ahora el plan:**

- `withdraw-author-credentials` retira también `bio`, en la **misma** escritura
  condicionada. Es la misma clase de afirmación que el título —algo sobre una persona que
  nadie acreditó— sobre la misma fila; separarla serían dos UPDATE y dos ocasiones de
  aplicar a medias. Va a `null`, que es como esta herramienta dice «sin fuente».
- `withdraw-book-copy`, nueva, sustituye `summary`/`description` por un **marcador
  declarado** cuando nombran una identidad de `FIXTURE_AUTHOR_SLUGS`. No se vacían: una
  sinopsis describe una obra real y publicada, y borrarla degradaría una página legítima
  por un defecto de una cláusula. No se reescriben: el seed enseña cómo fue el arreglo
  honesto —el nombre fuera, el verbo y el artículo recompuestos— y lo hizo una persona con
  criterio; una cirugía con regex produce español agramatical o una afirmación editorial
  que nadie revisó. El literal anterior sobrevive en la preimagen privada para quien
  escriba el reemplazo. Alcanza también a una obra **PENDING**: retirar un nombre sin
  fuente no inventa quién la escribió.

**Los nombres se derivan de `FIXTURE_AUTHOR_SLUGS`**, vía `fixtureIdentitiesNamedIn`, que
comparten el planificador y el trinquete para que no puedan discrepar. Dos estrictezes, y
la razón es medible: el nombre completo cuenta en cualquier caja (dos tokens en secuencia
no son coincidencia), pero un token suelto sólo escrito como nombre propio — un slug
futuro como `luz-blanco` convertiría palabras corrientes en disparadores, y aquí un falso
positivo destruye copy legítimo.

**Tres defectos que destapó ejercitar el plan de verdad** (contenedor `pgvector:pg18`,
migraciones, `seed:catalog`, el estado de la UAT recreado, y el recorrido hasta `--apply`):

1. La **preimagen no guardaba `bio`** — la retirada ya lo borraba, así que revertirla
   habría restaurado una fila distinta de la que reemplazó. Hay trinquete derivado de
   `WITHDRAWAL`: el día que la retirada alcance otra columna, cae.
2. `planAuthorshipRepair` **aceptaba un snapshot sin las columnas nuevas** — `readSnapshot`
   castea el `select` sin comprobar, así que un campo olvidado llega `undefined` y el
   compilador no lo ve: el plan habría informado un catálogo limpio.
3. Con una columna desconocida, «¿ya está retirado?» comparaba `undefined` con `undefined`,
   respondía que sí, y la operación se volvía un **no-op silencioso**. La validación va
   ahora antes que ninguna otra pregunta: un rechazo con cara de éxito es peor que la
   escritura que evita.

**Seed:** deja de sembrar biografía para la identidad de fixture. Era prosa sobre alguien
que nadie acreditó —lo que la reparación retira, así que un catálogo nuevo nacería en el
estado que ella existe para dejar atrás— y el texto que llevaba era vocabulario interno
renderizado en una ficha pública.

**Trinquete nuevo** (`catalog-copy-fixture-names.spec.ts`): ningún campo de copy del
catálogo puede volver a nombrar una identidad de fixture. **Verificado por mutación** —
nombre completo en la sinopsis y nombre de pila en la bio caen; «la vida marina» en
minúsculas pasa, que es el control del falso positivo. `seed-authorship.spec.ts` no se
tocó y sigue pasando.

**Lo que esto NO hace:** no se aplicó nada contra staging ni producción — es el plan y sus
pruebas. `AUTHORSHIP_SOURCES` sigue sin la autoría declarada el 2026-10-13, que el
propietario mantiene entre lo que revisa con aprobación explícita. La fila de fixture no se
renombra (una fila puede cargar varios libros, y renombrarla fusionaría dos identidades).

**Deuda abierta:** la fila alojada sigue con el copy viejo hasta que se autorice aplicar el
plan · _Familias Ensambladas_ sigue publicada y mal acreditada en el despliegue (acto
editorial con su propia ventana) · `title` y `subtitle` quedan fuera de lo que el plan
reescribe —un título es cómo se navega y se cita el catálogo— pero el trinquete sí los
vigila, así que un título que nombrara una identidad de fixture fallaría el build antes de
llegar a una base.

---

### Sesión — 2026-10-23/24 ✅ COMPLETADA — Saneamiento, nueve bloqueos y cierre en staging

**Bitácora de la UAT:** [docs/informes/uat-2026-10-23-cierre-staging.md](docs/informes/uat-2026-10-23-cierre-staging.md)

**`main` al cerrar: `439f5d3221748be3f8d366f46053091c940023b5`** (pipeline
verde: Full CI + Changesets). **Artefactos servidos en staging: `725df576`,
los tres.** Repositorio y artefactos **no coinciden**, y el motivo está
comprobado por enumeración, no a ojo: los separan **23 archivos** y **cero**
son código de runtime — 13 changesets consumidos, **cinco documentos**
(`CLAUDE.md`, `docs/ROADMAP.md`, el runbook y las dos bitácoras de UAT), un
archivo de pruebas y los metadatos de versión de dos paquetes. Un
redespliegue produciría la misma aplicación, así que **no se hizo**.

**Integrado:** #802 `dd4289e1` · #784 `fd3fcc41` · #796 `2bb96025` ·
#801 `68895738` · **#780 `725df576` (merge commit)** · #600 `4d927dac` ·
#803 `b6715b50`. #779 y #781 quedaron **MERGED**, no cerrados: el merge
commit llevó sus heads exactos a `main`. Ocho PR (#786–#793) se cerraron por
ser ancestros estrictos sin commits propios. **Catorce PR abiertos → cero.**

**Tests del árbol integrado, del Full CI de `439f5d32`:** API 4037 (+91
saltados) · Web **2496** · Mobile 196 · crypto 34 · types 85. La suite de
**PostgreSQL real** (1415) **no corre en ese workflow** —necesita
`TEST_DATABASE_URL`— y su número viene de una corrida local; conviene no
sumarlos como si fueran el mismo registro.

**Integrado también:** #804 `439f5d32`, que trajo esta bitácora y el arreglo
de la prueba del arnés de Stripe.

**El CI podía dar verde sin probar nada.** `turbo run --affected` resolvía un
conjunto distinto en cada corrida y tres trabajos pasaron con **cero tareas**
sobre un cambio real. Se retiró `--affected` de lint, typecheck y build: la
red de seguridad vale los cuarenta segundos.

**Nueve bloqueos que una segunda revisión encontró**, los nueve con escenario
reproducido y control negativo ejecutado. Los dos de más peso: la frontera de
disponibilidad seguía abierta **por la rama nativa**, que es por donde pasan
los libros reales —el backfill escribe `accessPlan` desde `book.plan`—; y el
botón «Llamar ahora» del modal de crisis abría `tel:1800-4-SALUD`, porque el
saneador descartaba el paréntesis, que es la única forma numérica de la línea
real. La prueba nueva se llamaba «número marcable» y lo certificaba con un
número inventado.

**Catálogo reparado en staging.** Plan congelado
`3a222cba-2237-4959-8f51-ec4de12f4bc8`, 4 filas escritas, preimagen
verificada antes de la primera escritura, segunda planificación con **0
operaciones**. Familias ensambladas queda **no publicada** y atribuida a
Jorge Quizamanchuro; la sinopsis del ancla deja de nombrar a la identidad de
fixture; esa identidad conserva su fila sin afirmaciones sin fuente. Siete
puertas que servían la obra retirada responden 404, incluida la nativa, y sus
tres capítulos y tres unidades quedan **intactos**. **Parejas que perduran
sigue sin fila identificada**: se deja ausente, sin inventar nada.

**Dos supuestos falsos retirados del rollback de pagos**, contrastados con la
documentación de Stripe: deshabilitar el endpoint **no** conserva las
entregas, y una pendiente antigua **sí** puede reenviarse a mano. Las
pendientes se clasifican ahora por evidencia, no por edad. El ensayo
operativo con la imagen anterior sigue **sin hacer** y ese rollback sigue
condicionado a él.

> **Hecho el 2026-10-24.** El ensayo que esta entrada daba por pendiente se
> ejecutó el mismo día, en una base desechable restaurada del respaldo:
> la imagen anterior **pierde** la pendiente (`Skipping
already-processed`, cero llamadas a Stripe) y la actual la **recupera**
> (`Reapplying …`, fila sellada, inventario a cero), igual con una de diez
> días. Ese rollback **ya no está condicionado a este ensayo**; sigue
> condicionado a su precondición de contenido. Detalle y cifras en
> [el runbook §3.1](docs/deploy/coolify-runbook.md).

**Y una prueba que medía la máquina.** El Test de la CI falló en
`billing-events.pg-spec.ts` sobre un PR que **sólo tocaba documentación**: el
arnés sellaba `created` de la suscripción a «ahora» en cada entrega, así que
la reentrega tardía de una baja publicaba la suscripción vieja como recién
nacida y la guarda de sustitución le daba el sitio. El veredicto dependía de
si el caso cruzaba un **borde de segundo** —dentro del mismo segundo había
empate y pasaba—, y por eso el PR que la introdujo la vio verde. Reproducido
con un retardo inyectado antes de arreglar; `entregar` conserva ahora la
fecha de nacimiento, como hace Stripe, y el caso declara las dos edades.

**UAT acotada sobre la imagen servida**, con cuentas sintéticas `@psico.test`
y **nunca** la cuenta personal. Lo que se recorrió de verdad: lectura de 188
bloques reales, progreso que **persiste** entre sesiones, exportación de
extremo a extremo —worker incluido: 202 → `READY` en 1,17 s → URL firmada de
R2 → 2 837 bytes con sus diez secciones, sin cifrado ni credenciales— y la
exportación ajena en 404. El error de Eco llega por SSE **sin** llamar al
modelo. Leer **no** fabrica emoción: 0/6 ejes tras abrir el capítulo.
**`NOT_AVAILABLE`**: modo guiado y Dúo/Círculos, los dos por su rollout.
**`NOT_VERIFIED`**: la revisión visual con sesión. Los dos crons semanales
corrieron **sin candidatos**, lo que acredita el planificador y **no** una
entrega completa.

La UAT del 22-10 queda **corregida con nota fechada**: contar
`ChapterExperienceVersion` medía una sola de las dos fuentes —el repositorio
es híbrido y resuelve también en código— y no habla de las cinco microguías
de C01, que viven en el catálogo de Guide y **sí existen**. La experiencia
legado no es ninguna de ellas y está retirada para nuevos inicios, así que
abrir el rollout no la haría ejecutable.

**Producción NO se modificó. Cero cobros reales, cero publicaciones
editoriales, cero llamadas facturables al modelo.** La aceptación visual de
la landing F2.1 se conserva; **no hay aceptación visual nueva**.

**Pendientes concretos:** ensayo operativo del rollback · revisión visual con
sesión (el control de credenciales deniega escribir contraseñas en el
navegador) · ejecución del modo guiado (`NOT_AVAILABLE`, rollout en `off`) ·
Dúo/Círculos (`NOT_AVAILABLE`, su propia puerta) · en staging faltan
`RESEND_API_KEY`, `GOOGLE_CLIENT_ID`, `VAPID_*` y `SENTRY_DSN`. **El estado
vigente de todo esto vive en «Próximo paso» al final de este archivo**, que
es la sección que se mantiene; esta entrada es su antecedente fechado.

---

### Sesión — 2026-11-19 ✅ COMPLETADA — Pedir otro enlace de verificación

> **Corregido el 2026-11-22, en el mismo PR (#870).** La revisión encontró
> cuatro casos que estas pruebas no cubrían, y dos frases de esta entrada
> dejaron de ser ciertas: el cupo ya no es un `count` seguido de un `create`
> sueltos —eran dos sentencias, y dos peticiones a la vez podían pasar las
> dos—, y el aviso ya no dice «te enviamos un enlace». Ver la entrada
> «Revisión del reenvío», dos más abajo.

**Rama:** `claude/brave-merkle-ebccad` · commiteada ahí junto con la tanda siguiente · **sin PR, sin desplegar**
**Tests:** API 4497 pasados / 91 saltados (+16: 11 de servicio, 5 E2E) · Web 2641 en 233 ficheros (+8) · typecheck ×2 · eslint · OpenAPI `generate:check` en OK
**Mutación:** 12 mutaciones, 12 muertas, 0 supervivientes, 0 sin aplicar

**El hueco que cierra.** `sendVerificationEmail` sólo se disparaba desde
`register()`: no había ninguna otra ruta, y el propio código lo anticipaba en
un comentario («the user can re-request later via /auth/resend-verification
(future)») que llevaba ahí desde la S2. Si el enlace de 24 horas caducaba, la
única salida era borrar la cuenta. Y la pantalla lo empeoraba: el estado
«el enlace expiró» decía **«Iniciá sesión para que te enviemos uno nuevo
automáticamente»** — voseo, y encima un recorrido que no existía. Los otros
dos callejones decían variantes de lo mismo («Pedile al sistema que te envíe
uno nuevo», «iniciá sesión para pedir un enlace nuevo»): **tres** mentiras, no
una.

**`POST /api/auth/resend-verification`**, sin autenticar y con el contrato
no-leak de su gemelo `forgot-password`: contesta **200 `{ ok: true }` para
toda dirección** —desconocida, inactiva, de Google, ya confirmada o pasada de
cupo—, porque una respuesta que variara sería un oráculo de «¿esta dirección
tiene cuenta aquí?», y la rama de «ya confirmada» filtraría un segundo bit
encima. Las seis ramas quedan en el `AuthEvent`
(`EMAIL_VERIFICATION_REQUESTED`, con su `metadata.reason`), que es el único
sitio donde el resultado real se puede recuperar.

**Dos límites, y el segundo es el que protege a la víctima.** El `@Throttle`
del controller va **por IP** (3/hora, igual que `forgot-password`) y protege
nuestro coste de correo, no a la persona apuntada: con un puñado de
direcciones —o de IPs— se le llena el buzón igual. Así que el servicio
impone además **3 correos por hora y por cuenta**, y ese cupo es **derivado,
no contabilizado aparte**: es un `count` de filas de `EmailVerificationToken`
en la hora anterior, y se escribe una por cada envío. Cuenta exactamente lo
que limita, así que no hay un segundo libro que se desincronice, **no hay
tabla nueva y no hay migración** —`AuthEvent.type` ya es `String`— y sobrevive
a un reinicio de Redis, que un contador en caché no. Dos consecuencias
escritas donde se deciden: el correo de `register()` cuenta (una cuenta nueva
tiene dos reenvíos en su primera hora, que es la lectura correcta), y la fila
se escribe **antes** de llamar al proveedor, así que una caída gasta cupo —
deliberado, para que una avería de Resend no se convierta en un bucle de
reintentos sin medidor.

**La pantalla ahora dice lo que pasa.** Los cuatro callejones —vencido,
inválido, sin token, fallo nuestro— comparten remedio y ninguno lo ofrecía;
los cuatro llevan hoy `ResendVerificationPanel`, el formulario que de verdad
lo pide, ahí mismo y sin pasar por el login (quien llega acaba de pulsar un
enlace muerto: es probable que no tenga sesión). El aviso habla en
condicional —«Si ese correo tiene una cuenta sin confirmar…»— porque una
tarjeta que dijera «te lo enviamos» filtraría por la interfaz justo lo que el
servidor se cuida de no decir.

**Lo que NO hace, a propósito:** no cambia la política de acceso —ningún guard
exige correo verificado y eso se queda igual—, no toca el transporte de correo
ni la recuperación de contraseña (cerradas el 19-11, PR #868), no convierte el
borrado de cuenta en procedimiento, y no amplía `EMAIL_ALLOWLIST`.

**El trinquete de voseo, con su cuenta hecha.** `iniciá` no estaba en
`IMPERATIVO_AR` —de ahí que la frase sobreviviera en verde— y entró. Eso
forzó corregir sus **cuatro** apariciones, dos de ellas fuera de esta
pantalla: `_ResetPasswordForm.tsx:92` y `actions/auth.ts:224`, cambios de una
palabra en flujos cerrados. Al añadirlo se midió el resto, y **siguen fuera
nueve formas, ~17 apariciones**: `desbloqueá` (4) · `llamá` (4) · `solicitá`
(2) · `confirmá` (2) · `ingresá` (1) · `pensá` (1) · `contactá` (1) ·
`reintentá` (1) · `refiná` (1). No se añadieron en la misma pasada porque
viven en terapia, en el perfil, en dos pantallas de móvil y —las cuatro de
`llamá`— en `apps/api/src/terapia/crisis-catalog.ts`, que es el texto que
alguien lee en una crisis. Queda como su propio trabajo, con la cuenta
escrita en el propio fichero de la prueba.

> **Hecho el mismo día.** «Siguen fuera nueve formas» dejó de ser cierto unas
> horas después: el propietario pidió hacer esa limpieza en la misma sesión y
> las nueve entraron, con mutación y control contrario por cada una. Ver la
> entrada siguiente.

**Dos defectos de mis propios instrumentos**, los dos del mismo tipo que este
archivo ya ha registrado varias veces. El guion de mutación informó «línea
base ROJA» porque pasaba la ruta del grupo `(auth)` sin entrecomillar y el
shell se comió los paréntesis. Y su contador daba por **muerta** una mutación
que **no se había aplicado** (ancla con la sangría mal), así que anunció «11
muertas» sobre una que no probó nada: ahora «sin aplicar» es su propio
desenlace y hace fallar la pasada. La mutación del trinquete también estaba
mal planteada —retiraba el detector **y** metía el defecto a la vez, lo que
deja verde por construcción—; reformulada para mutar sólo el copy, más su
control contrario que comprueba que la muerte se debe a `iniciá` y no a otra
entrada de la lista.

**Deuda abierta:** sin PR · **sin comprobar contra staging**, que
exigiría una entrega real a una dirección ya autorizada (y el encargo pide no
ampliar la lista) · `packages/api-client/src/auth.ts` no expone el método
porque móvil no tiene pantalla de verificación, igual que no expone
`forgotPassword` · `_ResetPasswordForm.tsx` arrastra deriva de formato previa
(un import partido en cuatro líneas) que `lint-staged` normalizará al
commitear · el recuento de tests del README del módulo estaba obsoleto desde
varios sprints (decía 21/10 contra 45/23 reales) y queda corregido con nota.

---

### Sesión — 2026-11-19 ✅ COMPLETADA — Las nueve formas de voseo que faltaban

**Rama:** `claude/brave-merkle-ebccad` · commiteada ahí junto con la tanda anterior, en un solo commit · **sin PR, sin desplegar**
**Tests:** API 4497 pasados / 91 saltados · Web 2641 en 233 ficheros · Móvil 229 en 32 suites · typecheck ×3 · eslint ×3 · prettier limpio
**Mutación:** 9 formas × 2 pasadas = 18 ejecuciones · **9 de 9 acreditadas** (mutación ROJA + control contrario VERDE)

**Qué cierra.** La entrada anterior midió nueve formas de imperativo voseante
en -ar que `IMPERATIVO_AR` no detectaba y las dejó fuera a propósito, con la
cuenta escrita. El propietario pidió cerrarlas en la misma sesión. Las **17
apariciones** están corregidas y las nueve formas están en el trinquete:
`desbloqueá` (4) · `llamá` (4) · `solicitá` (2) · `confirmá` (2) · `ingresá`
(1) · `pensá` (1) · `contactá` (1) · `reintentá` (1) · `refiná` (1).

**El catálogo de crisis se revisó entero antes de tocarlo**, que era la
cautela que justificaba haberlo dejado para después. Lo que decidió el cambio
no fue una preferencia de registro: **la propia entrada de Ecuador ya tuteaba**
—«llama al 911» en `safetyTipsShort`, «no la dejes» y «agenda una consulta» en
`nextSteps`—, así que las cuatro formas voseantes eran la excepción dentro de
su mismo párrafo. Ninguna prueba fijaba esas cadenas: web y móvil las
renderizan verbatim con `.map()`, de modo que el cambio llega directo a quien
lee la pantalla y no había nada que actualizar.

**Y ahí apareció un segundo defecto, que no es de voseo y conviene no
confundir con él.** `llamar` por teléfono pide preposición, y las cuatro
frases no la tenían: «Llamá **una** línea», «Llamá **la** línea 106», «Llamá
SAPTEL». Eso era igual de incorrecto en voseo que en tuteo, así que arreglar
sólo el verbo habría dejado «Llama una línea de la lista de arriba» como
estado final de una línea que estaba editando. Quedan «Llama **a** una
línea…», «Llama **a** la línea 106» y «Llama **a** SAPTEL», con el mismo
patrón que la línea 41 del fichero ya usaba («llama al 911»). **Es un cambio
separable del de voseo**: si se prefiere revertir sólo esa parte, son cuatro
preposiciones.

**Dos reformulaciones donde el cambio palabra-por-palabra no era lo correcto.**
`pensar` diptonga, así que «Pensá dos veces» no da «Pensa» sino «Piensa»; se
dejó **«Piénsalo dos veces»**, que es la colocación establecida. Y «contactá
soporte» pasó a «contacta **a** soporte», con la preposición que pide un
complemento de persona. Las otras siete son sustituciones directas.

**La verificación es por forma, no por lote**, y lleva su control contrario:
para cada una se reintroduce su voseo en su fichero real con el trinquete
intacto —tiene que ponerse **ROJO**— y después, con ese voseo puesto, se
retira **esa** entrada de `IMPERATIVO_AR` —tiene que volver a **VERDE**—. Sin
la segunda mitad no se sabría si la muerte se debe a la entrada nueva o a otra
ya existente de la lista. Las nueve pasan las dos.

**El comentario del trinquete dejó de declarar una deuda que ya no existe.**
Antes enumeraba las nueve como pendientes; ahora explica por qué esto es una
lista enumerada y no una regla —«cualquier palabra acabada en -á» marcaría
`está`, `verá`, `podrá`, `acá`, `quizá` y `sofá`, más de 450 apariciones
correctas en este repositorio— y separa eso de **lo que la prueba sigue sin
cubrir**: los imperativos ambiguos en -í/-é, que son un límite del idioma
(`escribí` es orden voseante y pretérito a la vez) y no una lista por
terminar. Para esos sólo salta si la frase lleva además un marcador de
segunda persona.

**Comprobado que no queda nada:** una búsqueda con los mismos límites de
palabra que usa el trinquete no encuentra ninguna de las nueve formas en
`apps/web/src`, `apps/mobile/src`, `apps/mobile/app`, `apps/api/src` ni
`packages/types/src`, fuera del propio fichero de la prueba. Y su segunda
prueba —la que exige haber recorrido más de 300 ficheros, para que un refactor
no deje el trinquete verde por vacío— sigue pasando.

**Deuda abierta:** sin PR · **falta el changeset** de `@psico/api-client`, que
es la convención del repositorio antes de fusionar (el contrato generado ganó
un endpoint; `minor`) y no se añadió por no decidir el salto de versión en
nombre de nadie · el copy de crisis **no se ha visto en
pantalla** tras el cambio, sólo en el fichero (lo renderizan
`/dashboard/terapia/crisis` en web y `(tabs)/terapia/crisis` en móvil) · los
ambiguos en -í/-é siguen dependiendo de que alguien lea la pantalla, y eso
está declarado en la prueba · `_ResetPasswordForm.tsx` llevaba deriva de
formato previa (un import partido en cuatro líneas) y se normalizó al editarlo
de verdad en esta pasada: son cuatro líneas de ruido ajeno en ese diff, lo que
`lint-staged` habría hecho igual al commitear.

---

### Sesión — 2026-11-22 ✅ COMPLETADA — Revisión del reenvío: cuatro hallazgos que las pruebas no veían

**PR:** [#870](https://github.com/georgenton/psico-platform/pull/870), mismo PR que las dos entradas anteriores
**Tests:** API 4503 / 91 saltados (+6) · Web 2646 (+5) · `verification-send-budget.pg-spec.ts` 4/4 contra PostgreSQL real · typecheck ×2 · eslint y prettier en lo tocado
**Mutación:** 9 de 9 muertas — 2 en el cerrojo, 2 en la dependencia del proveedor, 5 en la pantalla

La CI estaba en verde y la revisión encontró cuatro casos que no medía.

**1 · El cupo por cuenta no aguantaba dos peticiones a la vez.** Se contaba y
después se creaba, en dos sentencias: con dos envíos en la ventana, dos
peticiones simultáneas leían «dos», pasaban, y la cuenta quedaba con cuatro.
Comprobar y reservar van ahora en una transacción que primero toma
`pg_advisory_xact_lock` por cuenta —el mismo mecanismo que serializa los
eventos de cobro de una persona—, en `auth/verification-send-budget.ts`. El
correo del registro reserva su hueco por el mismo camino, y un intento
reservado sigue consumiendo cupo aunque la entrega falle después. El envío
queda **fuera** de la transacción: un cerrojo sostenido durante la respuesta
del proveedor haría esperar a Resend a todas las demás peticiones de esa
cuenta.

La regresión pone **dos conexiones reales** a competir por el último hueco, y
su costura tuvo que resolver un problema propio: una cita que esperase a las
dos se bloquearía para siempre con el arreglo puesto, porque la segunda no
puede contar mientras la primera tiene el cerrojo. Así que la puerta se abre
por la primera de dos razones —**la otra también contó** (sólo posible sin
cerrojo: el defecto, reproducido de forma determinista) o **la otra está
esperando el cerrojo**, visto en `pg_locks` desde una tercera conexión—, y la
prueba exige saber cuál fue. Sin eso, dos peticiones que por azar no se
solaparan pasarían sin haber competido. Sin cerrojo da cuatro filas; con un
cerrojo global, dos cuentas distintas se esperan. Las dos mutaciones mueren.

**2 · La respuesta esperaba a Resend en la única rama que envía.** El reenvío
entrega ahora por la **cola `email` de BullMQ** —la que ya usan el cambio de
correo y la exportación— y la entrega el **worker**. El E2E retrasa el
proveedor 1,5 s de forma controlada: la rama que envía contesta por debajo, y
la variante «encola y además espera al proveedor» muere en **1 509 ms**.
**Lo que eso NO prueba**, y se dice donde se decide: igualar código y cuerpo, y
quitar al proveedor, no es igualar la latencia; la rama que envía sigue
haciendo una transacción y una escritura en Redis que las otras no. Un fallo de
la reserva o de la cola tampoco se vuelve un 500, que filtraría la rama.

Y un dato que salió de paso: la prueba E2E previa de «la que sí recibe» llevaba
la cola **real** sobre ioredis-mock, que no puede ejecutarla (su Lua necesita
`cmsgpack`), así que pasaba por la rama de cola fallida sin que nadie lo
viera. Ahora la cola se observa en todo el bloque.

**3 · Quien nunca recibió el primer correo no tenía cómo llegar.** El login
enlaza al mismo formulario —«¿No te llegó el correo para confirmar tu cuenta?
Pide otro enlace»—, con un texto propio en vez de «enlace incompleto». La
prueba sigue el `href` del login en vez de escribir la URL final.

**4 · La confirmación aseguraba un envío que pudo no ocurrir.** Dice ahora que
la solicitud **se recibió**, que el enlace llegará **si puede procesarse**, y
orienta sobre la bandeja, el correo no deseado y las solicitudes recientes. El
estado de enlace vencido y el mensaje del 410 dejan de prometer, o de mandar a
un perfil que no ofrece nada.

**Lo que no cambia:** la política de acceso de las cuentas sin verificar, la
guarda de destinatarios, el cierre del correo y de la recuperación (#868), el
changeset `minor` ya aprobado, el tuteo y el catálogo de crisis.

**Y una protección del 19-11 que no aguantó.** La candidata de reversión de la
API, `c19358a4`, llevaba una segunda etiqueta «fuera de lo que Coolify poda».
El 22-11 esa etiqueta ya no existía —el servidor tiene `force_docker_cleanup`
con limpieza diaria a las 00:00— y la imagen sobrevivía sólo por la retención.
Ahora está guardada **fuera** del almacén de Docker con `docker save`, junto con
`6fe5ff3f`, y el runbook §3.0 corrige la afirmación en su sitio. La carga no
está ensayada.

**Lo que se determinó del worker:** su código de entrega (`EmailProcessor`,
`ResendService`) no cambia, así que no hace falta desplegarlo; lo que cambia
es que ahora procesa también estos trabajos. Despliegue, recorridos en staging
y lo que sigue pendiente de observar: en el cuerpo de #870 y en FV-47.

---

### Sesión — 2026-11-22/23 ✅ COMPLETADA — Release con el mismo montón que CI, y la versión del cliente integrada

**PR:** [#871](https://github.com/georgenton/psico-platform/pull/871), squash `1382b34d` · [#872](https://github.com/georgenton/psico-platform/pull/872) (versión), squash `9314afaa`
**Tests:** trinquete nuevo `apps/web/src/ci-heap-policy.test.ts` 6/6 · rojo contra el `release.yml` anterior · 8 mutaciones con el resultado esperado

**Lo que falló.** El Release de `af671664` (#870) murió en **Full CI ›
Typecheck** con `exit 134` —«JavaScript heap out of memory» en
`@psico/api#typecheck`—, y como **Changesets** tiene `needs: ci` quedó
**saltado**: el changeset de `@psico/api-client` no produjo su PR de versión.
`ci.yml` ya daba 6 GiB a Typecheck y Build; `release.yml` no. Los Release
anteriores pasaban porque la caché de Turbo acertaba, y el primer cambio en
`apps/api` hizo correr `tsc` en frío.

**El arreglo (#871)** pone `NODE_OPTIONS: --max-old-space-size=6144` en esos dos
pasos de `release.yml`, con un comentario que remite al de `ci.yml`. No quita
pasos, no filtra workspaces y no toca el trabajo de changesets: mismos
ficheros, mismo compilador, y un error de tipos sigue rompiendo el trabajo.

**El trinquete protege las invocaciones y formatos actuales; no es un
analizador de YAML.** Lee los workflows como texto con la forma que tienen en
este repositorio —mapeos de bloque, sangría de dos espacios, `run:` en línea o
como bloque `|`/`>`— y resuelve el `NODE_OPTIONS` que ve cada paso (paso, luego
trabajo, luego workflow). Exige ≥ 6144 MB a todo `run:` que contenga `turbo` y
`typecheck` o `build`. **No ve** una compilación lanzada sin `turbo`
(`pnpm --filter … typecheck`), dentro de un script o de una acción compuesta, ni
un `env` en estilo `{…}`, anclas o un `NODE_OPTIONS` escrito en `$GITHUB_ENV`.
Se comprueba a sí mismo: tiene que encontrar los cinco pasos conocidos, y hay
casos de control contrario.

**Release de `1382b34d`** ([run 45105126005](https://github.com/georgenton/psico-platform/actions/runs/45105126005)):
Full CI ✅ y Changesets ✅, que abrió #872 a las 03:25 UTC. Lo que acredita es
**más que la integración del workflow**: la caché de Turbo se restauró de
`turbo-release-8ff3e8e5`, anterior a #870, así que 8 de 12 tareas de typecheck
acertaron pero **`@psico/api:typecheck` y `@psico/api:build` fueron `cache
miss`** y corrieron en frío con el montón nuevo.

**La PR de versión nace sin comprobaciones**, y no es un fallo: la empuja
`github-actions[bot]`, así que sus cuatro workflows de `pull_request` quedan en
`action_required`. Se relanzaron sobre el HEAD revisado `4fc23398`, igual que
se hizo con #807, y pasaron las 9. El diff era exactamente lo previsto: el
changeset borrado, la entrada `0.4.0` del `CHANGELOG` y `0.3.1 → 0.4.0` en
`packages/api-client/package.json`, con `"private": true` intacto. Ningún otro
paquete, ningún cambio funcional.

**Cuatro estados, separados:** changeset preparado (en `af671664`) · PR creada
(#872) · versión integrada (`9314afaa`) · **publicación externa: ninguna**. El
paquete es privado, `access` es `restricted`, y el Release de `9314afaa`
([run 45107211926](https://github.com/georgenton/psico-platform/actions/runs/45107211926),
Full CI y Changesets en verde) lo confirma en su registro: «No unpublished
projects to publish», sin tag `api-client@0.4.0` ni GitHub Release. No se tocó
ningún permiso de publicación.

**Servicios: ninguno redesplegado.** #871 y #872 no cambian código que se
ejecute. Leído en Coolify: API en `af671664` (desplegada el 22-11 a las
18:51 UTC), worker en `6fe5ff3f` y Web en `0ae5db7d`.

---

### Sesión — 2026-11-23 ✅ COMPLETADA — #870 y #874 cerrados en staging, con recepción real del reenvío

**PR:** [#874](https://github.com/georgenton/psico-platform/pull/874), squash `6521dc6f` (HEAD revisado `681a941b`, 15/15) · Release de `6521dc6f` ([run 45221926237](https://github.com/georgenton/psico-platform/actions/runs/45221926237)) con Full CI y Changesets en verde, `@psico/api` y `@psico/web` en frío
**Servido:** API, worker y Web en `6521dc6f` · `EMAIL_ALLOWLIST` con tres entradas exactas en API y worker
**Horas en UTC** (Quito = UTC−5)

**Los tres controles, separados.**

- **A · cuenta QA ya verificada** (`qa@`, 16:20:18): `200 {ok:true}`,
  `ALREADY_VERIFIED`, sin reserva nueva y sin trabajo en el worker. No se repitió
  tras #874: no le afecta.
- **B · sintética retenida**, una cuenta `@psico.test` sin verificar **con
  mayúsculas en su dirección** (17:20:41): encuentra la cuenta, reserva un token
  nuevo, `{queued: true}`, el worker procesa el trabajo 2 y la guarda lo retiene
  (`[email · retenido] … motivo=not-allowlisted`) **antes** de llamar al
  proveedor; Resend no tiene ningún mensaje a `@psico.test`.
- **C · recepción real**, con `qa-verificacion-2@syntavera.dev`, alias
  secundario del buzón de QA y reservado para este control. El correo inicial
  lo envió la API (17:22:54, id de Resend `01a2096e…`) y **no se abrió**; justo
  antes del reenvío la cuenta seguía sin verificar. El reenvío se pidió desde el
  login → «Pide otro enlace» (17:23:20), reservó el token `19bc35863e…`, lo
  entregó el **worker** (trabajo 3, id `01a2096f…`), llegó a la bandeja
  principal, y se abrió **sólo** su enlace —identificado por la huella del
  token, porque el asunto es el mismo—. A las 17:25:26 ese token quedó
  consumido, la cuenta verificada, y el token del inicial (`2e63494032…`), sin
  consumir.

**Dos defectos que sólo salieron así**, corregidos en #874 con su CI y por
mutación:

1. **El control B dio `USER_NOT_FOUND` sobre una cuenta que existe.**
   `register()` guarda la dirección tal cual y `login()` la busca exacta —3 de 19
   cuentas de staging tienen mayúsculas—; el reenvío y `forgotPassword` pasaban a
   minúsculas y buscaban exacta, así que para esas cuentas contestaban 200 y no
   enviaban nada. Ahora comparten `findAccountByTypedAddress`: exacta primero y,
   si falla, sin distinguir mayúsculas sólo si la coincidencia es única.
2. **La confirmación decía «Confirmamos tu correo .»**: la API no devuelve la
   dirección y la pantalla la interpolaba igual. Observada corregida en la Web
   servida: «Confirmamos tu correo. Ya puedes iniciar sesión.».

**El primer alias, `qa-verificacion@`, no sirvió para C**: su enlace inicial se
consumió a las 16:38:59 UTC, antes del reenvío, y la cuenta quedó verificada.
No se desverificó ni se borró. Se usó como control de `ALREADY_VERIFIED` desde
la pantalla (16:44:32).

**Pantallas, en un navegador sin sesión** (Playwright, contexto limpio, porque
los navegadores con sesión abierta no muestran `/login` y no se cerró la sesión
de nadie): login con «Pide otro enlace» → formulario propio → «Recibimos tu
solicitud», y los estados de enlace con token desconocido, mal formado y sin
token, los tres con el formulario. **Crisis**: observado en la Web servida para
**Ecuador** —«Llama a una línea…», los tres `tel:` y su orden—; Colombia y
México, **por la API**, no en pantalla.

**De paso:** el «reinicio» de Coolify para cargar una variable **reconstruye** si
`main` avanzó; la API pasó así de `af671664` a `e4e1f4be` con el mismo código.
Y la etiqueta que protegía la candidata de reversión no sobrevivió a la limpieza
diaria: hoy las candidatas viven en un archivo fuera de Docker, con suma, carga
**no ensayada**.

---

### Sesión — 2026-11-23 (noche) ✅ COMPLETADA — Aceptación estética para responder, imágenes cargadas y ficha única de decisiones

**Sin código ni despliegues:** documentación, una página privada y una carga
acotada en Docker. Horas en UTC (Quito = UTC−5).

**La página de aceptación se rehízo** en
[su mismo enlace](https://claude.ai/artifact/56P67k18svei385pZ2Whn3): 29 pantallas
en cuatro bloques capturadas sobre `6521dc6f`, escritorio y teléfono, con
verificación y confirmación y con el Diario y Eco **por dentro**. De las dieciocho
guardadas, siete medían 400 px y once 800. Termina en un texto para copiar; si no se elige
nada, **no** dice que aceptas. Cuenta sintética nueva, fuera del padrón.

**Lo que salió al mirarlas, medido:** la cabecera de la portada se parte en dos
líneas en todos los anchos de escritorio desde **#783**, un día después de aceptar
F2.1 —la evidencia de aquella PR ya lo mostraba—; el título del muro de Patrones
tiene contraste 1,3:1; la caja de Eco queda 44 px bajo el borde a 1440 × 900; el
avatar dice «AV» para todos porque es un literal. Y frases que no se cumplen:
registro, acceso y Seguridad prometen que sólo tú ves tus charlas con Eco (ADR
0007 §C dice otra cosa), Biblioteca y Reflexiones dicen que leer y escribir
alimentan el Mapa, y **las líneas de ayuda piden iniciar sesión** en la Web.

**Las imágenes archivadas** (20:25–20:30): archivo íntegro por dentro y por fuera,
cargadas e identificadas las dos —`c19358a4`, que ya no existía en Docker, y
`6fe5ff3f`—, 43 contenedores sin cambios. **Reversión no ensayada**; nivel 4
pendiente. El disco va por el 89 % (era 56 % el 09-11).

**Sentry no era «falta un DSN».** Con el `initSentry` real compilado contra un
sumidero local: los errores salen limpios salvo la IP, pero **1 de cada 10
peticiones** se enviaría como traza con `authorization`, cookies, sesión de
invitada, atestación, token de URL, **cuerpo** e IP, porque `beforeSend` no cubre
transacciones; staging se etiqueta `production`; y no hay `release`. La Web no lo
carga: en la imagen servida no hay `instrumentation` y `instrumentationHook` es
falso. Sin acceso a ninguna organización. No hubo fuga: nunca hubo DSN.

**El precio de OVH no subió**: US$ 0,0439/h es la filial World y US$ 0,0461 la de
Estados Unidos, otra entidad; el VPS resuelve a `vps.ovh.ca`.

**Un error mío de instrumento:** el primer
experimento de Sentry acusó fugas en los errores que eran los señuelos de mi
propio guion, porque el SDK adjunta el código fuente de la traza. Repetido con
señuelos aleatorios.

---

### Sesión — 2026-11-24 ✅ COMPLETADA — Catorce ajustes antes de aceptar, ayuda pública y Sentry sin fugas

**PR:** [#878](https://github.com/georgenton/psico-platform/pull/878) llave del diario · [#879](https://github.com/georgenton/psico-platform/pull/879) ayuda pública · [#880](https://github.com/georgenton/psico-platform/pull/880) presentación · [#881](https://github.com/georgenton/psico-platform/pull/881) Sentry · [#883](https://github.com/georgenton/psico-platform/pull/883) promesas exactas · [#884](https://github.com/georgenton/psico-platform/pull/884) tres remates · [#885](https://github.com/georgenton/psico-platform/pull/885) arnés de pruebas
**Servido:** API y worker en `31c843f4`, Web en `46878ca5` · **Horas en UTC** (Quito = UTC−5)

**Los catorce asuntos** —los trece ajustes de la página y Mi plan— quedaron
corregidos, con dos acreditados dentro de ellos y uno pendiente dicho en pantalla:
los hitos de días seguidos no se pueden conseguir porque nadie escribe la racha.
El detalle, asunto por asunto, en [la ficha §2.1](docs/operations/tramo-a-produccion.md).
**La aceptación estética sigue pendiente**: autorizar los ajustes no la cerró.

**Lo que más importa de cada uno:**

- **Eco no es el Diario.** Registro, acceso, Seguridad y la explicación común
  decían de Eco «solo tú puedes verlos». Ahora las superficies comparten la frase
  del tour (`@psico/types/eco-privacy`), y un trinquete lee el texto visible.
- **El libro recomendado** se contrastó con los **diez capítulos canónicos**:
  «burnout» y «rabia productiva» no aparecen en ninguno. Fijado por prueba.
- **Mi plan**: cada línea tiene una regla del servidor detrás. Sin tocar precios,
  cuotas ni derechos.
- **`/ayuda` es pública**, sin cuenta, sin JavaScript y sin la API; el catálogo
  pasó a `@psico/types` sin cambiar un dato.

**Sentry: preparado y sin activar.** El evento se reconstruye desde una lista
cerrada y el transporte sólo deja pasar errores. No bastaba `tracesSampleRate: 0`:
en la 8.x prevalece la decisión heredada. Ensayado en cinco superficies con
señuelos aleatorios y un control negativo contra el código anterior, y repetido
sobre el candidato integrado: 44 de 44. El DSN sigue ausente; eso es de hoy, no
de toda la historia. **(Corregido el mismo día: en esas 44 entraba la fila del
servidor de Web, cuyo lote se vaciaba sin mirarlo. Ver la sesión siguiente.)**

**Un defecto que salió al escribir la privacidad:** cerrar sesión desde Perfil
dejaba la llave del diario en el navegador, y la llave no decía de qué cuenta era.
Corregido en #878; a quien tuviera «Recordar» se le pedirá la contraseña una vez.

**El disco no había crecido.** El 89 % del 23-11 era el acumulado del día: la
limpieza diaria de Coolify (05:00 UTC) vuelve a 54–59 %. Se esperó a esa limpieza
y no se podó nada a mano. Lo que cuesta cada despliegue, medido: 12 GB el primero
tras la limpieza, 10 el segundo y 5 el tercero, casi todo caché de construcción.

**Recapturar encontró tres cosas más** (#884), todas de teléfono o de texto:
títulos alineados a la derecha, el aviso de la caja de Eco cortado por la mitad y
«Es lo último que leíste» bajo el capítulo que aún no se ha leído. Su primer
`git push` falló y **yo había recortado la salida a una línea**, que no distingue
el hook de un rechazo remoto: su causa queda **sin acreditar**.

**Dos fallos de `pre-push` con causa conocida**, los dos con la salida entera. Un
árbol de trabajo nuevo sin `prisma generate` (cien ficheros con `Cannot find module
'.prisma/client/default'`). Y un 404 donde la validación siempre contesta 400: la
petición había llegado a **otro programa del Mac**, porque supertest escucha en
`::` y conecta a `127.0.0.1`, y en macOS gana quien ya tuviera ese puerto en
`127.0.0.1`. El mecanismo se reprodujo aparte (14 de 20 000 conexiones; ninguna
escuchando en loopback) y se arregló en el arnés
([#885](https://github.com/georgenton/psico-platform/pull/885)). Repetir sólo esas
pruebas no discrimina —6 de 6 en verde con y sin el arreglo—: la probabilidad crece
con la batería entera. El de #884 es compatible con esto, y no más que compatible.

**Lo que no se tocó y conviene saber:** Terapia es visible con seis fichas de
demostración «verificadas»; Eco y el catálogo dan líneas de ayuda distintas; la
baja no se puede cancelar; el cambio de correo no termina. Está en la ficha §2.7 y
§2.8 y, con fichero y línea, junto a los borradores legales en Notion.

---

### Sesión — 2026-11-24/25 ✅ COMPLETADA — La llave al cambiar de cuenta, Terapia cerrada, ayuda con fuente y cuatro recorridos de cuenta

**PR:** [#892](https://github.com/georgenton/psico-platform/pull/892) llave · [#891](https://github.com/georgenton/psico-platform/pull/891) Terapia · [#893](https://github.com/georgenton/psico-platform/pull/893) baja · [#887](https://github.com/georgenton/psico-platform/pull/887) cambio de correo · [#888](https://github.com/georgenton/psico-platform/pull/888) interruptores · [#889](https://github.com/georgenton/psico-platform/pull/889) exportación · [#890](https://github.com/georgenton/psico-platform/pull/890) ensayo de Sentry · [#895](https://github.com/georgenton/psico-platform/pull/895) recursos de ayuda · [#896](https://github.com/georgenton/psico-platform/pull/896) clave en móvil · [#897](https://github.com/georgenton/psico-platform/pull/897) aviso de crisis · [#898](https://github.com/georgenton/psico-platform/pull/898) historial · [#899](https://github.com/georgenton/psico-platform/pull/899) cuenta vigente · [#900](https://github.com/georgenton/psico-platform/pull/900) acceso que vuelve tarde · [#894](https://github.com/georgenton/psico-platform/pull/894) versión
**Servido:** API y Web en **`eabe123a`**, worker en `31c843f4` (sin redesplegar: su comportamiento no cambia) · **Horas en UTC** (Quito = UTC−5)

**La llave del Diario cuando cambia la cuenta con el panel abierto** (#892). #878
cerró el caso de salir; faltaba el otro. Con dos cuentas sintéticas y dos pestañas,
**reproducido en staging antes del arreglo**: tras entrar como B en la segunda, la
primera pasaba a B al guardar Perfil, enseñaba Reflexiones **abierto sin
contraseña**, y apagar y encender «Recordar» guardaba un sobre con **dueño B y clave
de A**. En local se reprodujo además escribir en B con la clave de A y la tarjeta de
la frase **ya desbloqueada por A** enseñando sus doce palabras; cerrada, pedía la
contraseña. Las claves llevan ahora la cuenta de la que son, y la pregunta se hace
en el **render**: un efecto llega un render tarde, y en ese render ya se pintó. Lo
que estaba en vuelo pregunta al **terminar**. Comprobado sobre lo servido: con tres
pestañas, **16 de 16** —una de ellas sin recibir avisos—; el acceso que vuelve tarde, **13 de 13**,
con la respuesta de B retenida después de pasar el middleware de staging; la identidad
pendiente, **12 de 12**. En las dos últimas, la primera pasada dio un ✗ que era de mi
comprobación: exigía otra ruta, y la pestaña se recarga en la misma ya como panel de B.
Ahora mira que la carga sea nueva y la marca, exactamente la de B.

**Terapia no se ofrece** (#891). Quitar el menú no bastaba: la API dejaba reservar y
pedir el cobro sobre seis personas inventadas con «licencia verificada». La puerta
`THERAPY_OFFER` **falla cerrada** y responde 503 antes de leer, escribir o llamar a
un proveedor; y la identidad de demostración vive en código, así que ni con la
oferta abierta se lista, se reserva o se cobra. La semilla no reactiva nada.
**Filas e historial intactos**: cero sesiones reales. Volver a una imagen de API
anterior **reabre la oferta**, como pasa con las compras.

**La ayuda dice sólo lo que una fuente acredita** (#895). Una sola fuente para
el aviso nuevo de Eco, el chat anterior, la API y `/ayuda`. Comprobado sin llamar a
nadie: el número «CETAD» es la **central del Ministerio de Agricultura**, el teléfono
«IASP» es el 988 de Estados Unidos, y «1800-4-SALUD» y «Teléfono de la Amistad» no
tienen ninguna. Quedan **sin publicar, en validación**, 171 opción 6 y Línea de la
Vida. Los mensajes que Eco ya guardó no se reescriben.

**Los cuatro recorridos de cuenta.** La baja dice el día en que ocurre —antes, el de
la solicitud— y se cancela hasta ese instante, con cancelación y borrado
serializados por la misma fila (#893, 14 de 14 contra PostgreSQL con dos
conexiones). El cambio de correo se **retiró** porque no podía terminar (#887). Tres
interruptores de privacidad que no movían nada salieron de la pantalla sin borrar
sus valores (#888). La exportación se dice lo que es: un JSON, y qué trae (#889).

**Una cifra mía sin respaldo, corregida** (#890). El ensayo de Sentry vaciaba el
lote del servidor de Web sin mirarlo, así que el «0 de 18» que publiqué por la
mañana no salía de ninguna comprobación — y el «44 de 44» incluía esa. Repetido
mirando cada lote: 72 sobres revisados, 0 sin revisar, 0 de 18 en las **cinco**
superficies que son (API, worker, servidor de Web, Edge, navegador). Con una fuga
abierta a propósito cae **sólo** esa fila. Sigue siendo local: Sentry no se activó.

**Dos revisiones independientes antes de desplegar.** Alguien que no escribió ni
revisó esto buscó fallos reales en lo delicado; la segunda, sobre las correcciones.

- **Uno lo introduje yo** (#892, corregido en #899): una pestaña que no recibió el
  aviso preguntaba refrescando el layout y daba por contestada la pregunta cuando la
  transición acababa; en Next, navegar a la vez **descarta** ese refresco. Volver
  pulsando un enlace dejaba la sesión de B dada por buena bajo el panel de A. Ahora se
  pregunta al servidor directamente y, sin respuesta, se queda cerrada.
- **La segunda encontró cuatro más en esa corrección**, entre ellas una línea que yo
  había quitado porque su mutación sobrevivía y la di por equivalente. No lo era: los
  reintentos se multiplicaban. Desde ahí, una mutación viva se cubre, no se explica.
- **Y el propietario, el que faltaba: «sin marca».** Sin marca local el panel se daba por
  bueno y sólo preguntaba. Reproducido con la aplicación real: con B dentro pero fuera
  del panel, una pestaña tardía de A se abría sola y **lo escrito quedaba en la cuenta B,
  legible sólo con la llave de A**; y además borraba el sobre de B. Ahora la identidad
  **nace pendiente**: sin claves, sin abrir la reja, sin tocar lo guardado y sin
  anunciarse hasta que el servidor confirme. 66 comprobaciones con la aplicación real,
  los 18 recorridos y 46 de 46 mutaciones.
- **Y otro suyo, sobre esa corrección: un acceso que vuelve tarde** (#900). Con dos
  formularios abiertos sin sesión, la respuesta de B podía llegar con el panel de A ya
  confirmado y su Diario abierto. Al salir del formulario se preguntaba al servidor y
  **sólo entonces** se movía la marca; una prueba mía daba por bueno conservarla si
  nadie contestaba. Reproducido con la aplicación construida en sus ocho variantes —y
  al reproducirlo salió que ni siquiera hacía falta la consulta: bastaba con que
  tardara el **destino** de B, porque el formulario seguía montado—. Ahora la marca se
  mueve **en cuanto vuelve lo enviado**, sin preguntar nada. Y como ni eso basta si la
  respuesta se queda parada después de dejar la cookie (reproducido también), las
  pantallas que juntan una llave del panel con su propio token **comprueban que son de
  la misma cuenta** antes de montarse. **162 comprobaciones** con la aplicación real —las
  ocho variantes, tres con la respuesta parada, cinco controles contrarios y los
  recorridos anteriores repetidos— y 29 de 29 mutaciones. Cuesta una cosa: si en otra
  pestaña entra **la misma** cuenta, quien tenía su Diario abierto teclea la contraseña
  una vez.
- **Uno era anterior y grave** (#897): el aviso de crisis de Eco no siempre salía. Sin
  mensajes por hoy, quien pedía ayuda leía «vuelves mañana»; y un fallo al guardar lo
  convertía en error. Ahora sale lo primero y nada posterior lo quita.
- **Uno, consecuencia de cerrar Terapia** (#898): el historial se quedó sin entrada.
  Perfil la enseña sólo a quien tiene algo, y espera segundo y medio como mucho.

Lo que no se corrigió está en la ficha §2.10. Lo más serio es **Eco en el móvil**, y son
tres cosas distintas: el código del componente está corregido (#897); el **transporte
real sigue defectuoso** —no recibe respuestas, tampoco el aviso de crisis; reproducido
con la librería de red de la app, sin dispositivo—; y la **app no está distribuida**.
Hay que arreglarlo antes de distribuirla. Nada de esta tanda es un recorrido móvil.

**Dos pruebas que dependían de algo ajeno.** La de Terapia buscaba «64» en la
respuesta entera y la encontró en el milisegundo de la hora: ahora mira valores. Y
la de exportación móvil no traía el campo que la baja lee, invisible hasta juntar
las dos ramas.

**El móvil, a petición del propietario** (#896). `adoptMasterKey` exigía 32
bytes y la clave mide 16: recuperar con las doce palabras no abría nunca el Diario, y
tras cambiar la contraseña la app seguía con la clave anterior. Reproducidos los dos
con la criptografía real —la prueba que había la sustituía—. **Y una deducción mía
que no se sostuvo:** no es cierto que lo escrito después quedara guardado con la clave
vieja; el cambio revoca todas las sesiones en la misma transacción, la siguiente
petición se rechaza y el dispositivo borra sus claves.

**Lo que se vio y no se tocó**, con impacto y siguiente acción en
[la ficha §2.10](docs/operations/tramo-a-produccion.md).

---

### Sesión — 2026-11-30 ✅ COMPLETADA — Dos ajustes de la revisión estética

**PR:** [#902](https://github.com/georgenton/psico-platform/pull/902), squash `5bd79785` · **Servido:** Web `5bd79785`; API `eabe123a` y worker `31c843f4` sin reconstruir

Jorge revisó el asunto «Privacidad del Diario y de Eco» y pidió dos ajustes de
texto. Es **revisión en curso, no aceptación del conjunto**.

- **Acceso y registro** ya no dicen «Eco funciona con inteligencia artificial y
  se protege de otra forma». La promesa nombra sólo el diario y el botón del
  modal sigue al lado.
- **El modal común** deja de mostrar «Si aparece un mensaje de ayuda en
  crisis…» en sus tres variantes. Conserva la explicación de Eco, la del diario,
  la frase de respaldo y sus cierres. `ECO_PRIVACY_CRISIS_NOTE` sigue en
  `@psico/types` porque el móvil la muestra.
- **El trinquete de privacidad** ya no exige que acceso y registro expliquen Eco
  en su propio fichero: exige que su promesa nombre el diario, que no hable de
  Eco y que ofrezcan el modal, que sigue obligado a decir la diferencia. Tres
  mutaciones mueren.

Sin cambio en la detección ni el aviso de crisis, `/ayuda`, el cifrado, los
límites ni la identidad. La renovación del acceso del chat, los errores antes
del aviso de crisis y el transporte móvil siguen en la ficha §2.10.

> **Un primer `pre-push` falló y no se diagnosticó**: sólo se conservó el final
> de su salida. Las dos ejecuciones siguientes, con la salida entera guardada,
> pasaron.

---

### Sesión — 2026-12-02 ✅ COMPLETADA — Las pruebas de la API dejan de leer el `.env`

**PR:** [#904](https://github.com/georgenton/psico-platform/pull/904), squash `c310a672` sobre el HEAD revisado `fab14915` (15/15; CI de push 46924190863 y de pull_request 46924776451) · Release de `c310a672` en verde (46948691065: Full CI y Changesets; API 5126)
**Sin desplegar, y no hace falta:** la opción sólo cambia bajo `NODE_ENV=test`; fuera de ese modo la configuración es la de antes
**Tests:** API 5126 / 91 saltadas (+6) · PostgreSQL 1471 · typecheck ×2 · eslint · prettier
**Mutación:** 4 de 4 muertas

**La garantía, con su alcance exacto:** las pruebas dejan de incorporar el
archivo `.env` local. Una `REDIS_URL` que ya venga en el entorno del proceso
sigue permitiendo usar Redis real. No es un aislamiento frente a cualquier
configuración de la terminal: lo que se exporte en ella sigue entrando.

**La causa del `pre-push` del 30-11** (5120 pasadas y 12 errores no
capturados de ioredis). `ConfigModule.forRoot` lee `<cwd>/.env` por defecto y
copia sus claves a `process.env`; Vitest corre con el cwd en `apps/api`, así
que el `.env` del desarrollador entraba en las pruebas. El arnés E2E ya
sustituía `REDIS_CLIENT` por ioredis-mock, pero BullMQ abre sus propios
sockets, uno por cola, y con `REDIS_URL` puesto marcaban el Redis de Docker.
CI no lo veía porque no tiene `.env`.

**Medido, no supuesto.** Una sola prueba E2E abrió 16 conexiones a
`psico-redis` (con unas 3 del healthcheck dentro). Una batería completa, 132
clientes distintos desde fuera del contenedor (muestreo: cota inferior); con el
arreglo, **0**. Con Redis apuntado a una dirección que no contesta salen
exactamente **12 `connect ETIMEDOUT`**, una por cola, las mismas del 30-11; con
el arreglo, 0. Y con `psico-redis` parado, la batería pasa entera. Los
rechazos «Connection is closed.» no se reprodujeron a voluntad: dependen de un
instante que no logré provocar. **Reproducidas, las conexiones accidentales y
los `ETIMEDOUT`; el error exacto, no.** Y este mecanismo no explica por sí solo
todos los fallos históricos del `pre-push`: es la tercera causa con nombre,
después de Pandoc (#867) y supertest (#885).

**Qué valió como aceptación.** Las mediciones con un `.env` propio se hicieron
en una copia del repositorio con enlaces simbólicos, que tenía **9 fallos
propios** en 5 ficheros —por las rutas, no por Redis— antes y después. Esa
copia fue instrumento, no prueba de aceptación: la batería normal del
repositorio y la CI terminaron en verde.

**El arreglo.** `config/config-module-options.ts` da las opciones de los dos
`ConfigModule.forRoot` (AppModule y el worker), con `ignoreEnvFile` bajo
`NODE_ENV=test`, la misma señal que ya usan `createBullConnection` y
`JobsService`. Fuera de las pruebas nada cambia. Optar por un Redis real sigue
siendo posible y es explícito: `REDIS_URL=… pnpm --filter @psico/api test`.
Hay prueba con el `ConfigModule` real contra un `.env` temporal, su control
contrario, y un trinquete que exige que todo `forRoot` pase por la función.

> **Dos errores de instrumento.** Ejecutar vitest desde otra carpeta, para leer
> otro `.env`, rompe las pruebas que leen rutas relativas: el «23 ficheros
> fallidos» de ese intento era mío. Y un `ln -sf` sobre un enlace a carpeta
> creó `apps/api/src/src` apuntando a sí mismo y colgó una ejecución; se quitó
> y no queda ninguno.

---

### Sesión — 2026-12-02 ✅ COMPLETADA — El chat de Eco renueva su acceso, y lo que no sale no se da por enviado

**PR:** [#905](https://github.com/georgenton/psico-platform/pull/905), squash `6d4b3387` sobre el HEAD revisado `4e5d005b` (16/16, push y pull_request) · Release de `6d4b3387` en verde (46957070935: Full CI y Changesets) · versión integrada en [#906](https://github.com/georgenton/psico-platform/pull/906) (`3fcebec1`): `@psico/types` 0.15.0 y `@psico/api-client` 0.5.1, privado, sin publicación externa
**Servido:** **sólo la Web**, en `6d4b3387` (desplegada a las 20:00 UTC, healthy, leído del contenedor). La API sigue en `eabe123a` y el worker en `31c843f4`: no cambian de comportamiento, así que no se reconstruyeron. Antes de desplegar: disco al 63 %, ninguna construcción en curso, respaldo del 01-12 OK y tres imágenes de Web anteriores conservadas
**Sobre lo servido:** **13 de 13** con la cuenta sintética, la pantalla abierta 16 minutos hasta que venció el acceso: renovó con la marca de la cuenta, envió con otro token, Eco respondió 200, salió el aviso de crisis y el navegador guardó el par rotado; el mensaje largo no salió, dijo sus caracteres y dejó la ayuda a un enlace
**Tests:** Web 3246 (+36) · API Eco 219 / 1 saltada, con la paridad de longitud · typecheck ×2 · eslint · prettier
**Mutación:** 16 de 16 muertas

**Reproducido contra staging, con una cuenta sintética y sin llamar al modelo.**
Tres casos en los que el mensaje no llega a analizarse, tampoco el de quien
pide ayuda:

- un acceso de la página con **16,9 min** recibe **401** antes del análisis;
- el límite de frecuencia (30 por minuto) recibe **429**;
- un mensaje de **2034 caracteres** vuelve como **HTTP 200** con un único marco
  `event: error` de texto plano. El analizador sólo lee JSON, así que el intento
  terminaba sin ningún evento y **el mensaje quedaba en pantalla como enviado**.

El primero estaba en la ficha como deducido; el tercero no estaba, y era peor.
**Control positivo:** la misma frase, corta y con acceso vigente, recibe el aviso
de crisis.

**El arreglo reutiliza la sesión que ya existe**, sin un segundo protocolo:
`/dashboard/eco/acceso` cuelga de `/dashboard`, donde el middleware ya renueva el
par vencido. Se pregunta por turno, con el mismo cerrojo de `cuenta-vigente`, y
la ruta sólo entrega el token si la petición trae **la marca de esa cuenta**. Un
401 renueva una vez y repite; el mismo token de vuelta es una sesión revocada y
no se repite. La longitud se comprueba antes de enviar con el conteo exacto de
validator.js, y los límites viven en `@psico/types` con el mismo valor que la
API. Todo envío que no sale lo dice, conserva el mensaje y deja a mano
«ver líneas de ayuda». **Cuotas, frecuencia, tamaño, detector de crisis y
`/ayuda` no cambian**, y la API no necesita desplegarse.

**Una revisión independiente encontró cinco cosas, corregidas en el mismo PR.**
La más seria: una sola redirección se leía como sesión terminada, y el enlace
iba a `/logout`. Pero una redirección puede ser otra pestaña renovando a la vez,
porque la API registra el reuso del refresh sin revocar la familia. Ahora se
espera 1,5 s y se pregunta otra vez, y el enlace va a `/login`, que no puede
cerrar una sesión viva. Las otras cuatro:

- el historial ya no habla de un mensaje no enviado;
- el conteo descuenta sólo el selector que sigue a otro carácter;
- reportar, la resonancia, las sugerencias y el panel del lector usan el acceso
  renovado;
- la ruta exige la marca.

**Lo que no cambia:** el móvil, que es alcance separado y cuyo transporte de Eco
sigue defectuoso (§2.10 de la ficha). El límite de frecuencia y una sesión
terminada de verdad **siguen impidiendo el análisis**: lo que cambia es que la
pantalla lo dice y la ayuda queda a un enlace.

**Y el inventario de producción**, escrito sin crear nada:
[docs/operations/inventario-produccion.md](docs/operations/inventario-produccion.md),
con nueve decisiones que lo condicionan.

---

### Sesión — 2026-12-03 ✅ COMPLETADA — Eco distingue un rechazo de un resultado desconocido, y un solo procedimiento hacia producción

**PR:** [#908](https://github.com/georgenton/psico-platform/pull/908), squash `8f4470e0` sobre el HEAD revisado `bdff14e2` (14 de 15 en verde al integrar; el Build del disparador `push` seguía en curso y terminó después —ver abajo—) · la documentación va en su propio PR, sin despliegue
**Servido:** **sólo la Web**, en `8f4470e0` (sana a las 23:11:45 UTC, leído del contenedor). La API sigue en `eabe123a` y el worker en `31c843f4`: lo de la API son pruebas, no comportamiento. Antes de construir: disco al 63 %, ninguna construcción en curso, respaldo del 02-12 correcto y cuatro imágenes de Web para revertir; tras la construcción, 76 %
**Sobre lo servido:** **13 de 13** con la cuenta sintética. Guardado y cortado (camino de crisis, que guarda y emite `done` sin llamar al modelo; el navegador no recibió nada): «No pudimos confirmar el resultado», texto y ayuda conservados, ningún reenvío, y la revisión lo encontró y vació la caja. No llegado: «todavía no aparece» tras el margen, con el texto en la caja
**Tests (CI de `bdff14e2`):** API 5131 / 91 saltadas · PostgreSQL 1477 / 5, con las 6 del caso · Web 3267 (102 en `dashboard/eco`) · api-client 85 · crypto 34 · móvil 365
**Mutación:** 15 de 15 muertas, en dos tandas

**El caso.** El servidor guarda el mensaje de la persona en el paso 4 de
`EcoService.runSendMessageInner` y el primer marco sale después, con el primer
`delta`. Si la conexión termina en ese hueco, el navegador no recibe nada
legible y el mensaje ya está en la base. El chat decía «No pudimos enviar tu
mensaje. Inténtalo de nuevo»: un reenvío creaba **otro** mensaje y gastaba otra
unidad de cuota. Lo mismo con un `error` de los embeddings o del modelo, que
llega **después** de guardar. Parte de esa frase ya existía para una red caída;
#905 la extendió al cierre sin marcos. No es una regresión del detector de
crisis ni del cifrado.

**Reproducido cruzando la escritura, no simulando una lista vacía**
(`apps/api/src/eco/eco-send-outcome.pg-spec.ts`): aplicación real y
PostgreSQL, embeddings retenidos, el modelo sin poder llamarse, y un proxy que
corta en cuanto la fila existe. En ese instante la API **no había emitido ningún
marco** —se mide lo que el proxy recibió de ella—; la base tiene el mensaje,
sólo cifrado y con ese sobre; la cuota ya lo cuenta (`quotaRemaining: 9`), y la
revisión por la API real lo encuentra. **Control contrario**, sin ninguna fila:
cuota agotada, hilo ajeno y validación siguen siendo rechazos.

**Tres resultados y nada más** (`resultadoDelEnvioEco`, en `@psico/types`):
**confirmado** con `done`; **rechazado** con un 4xx o una negativa que consta
como anterior a guardar; **incierto** en todo lo demás. El incierto conserva el
texto, **no reenvía solo** y ofrece «Revisar la conversación», que la lee de
verdad buscando el sobre cifrado exacto (cifrado **y** nonce). «No aparece»
sólo se dice con la conversación leída **entera** y pasado el margen en que el
servidor aún puede escribir (hasta 4 s en crisis), y dice «todavía». Una lectura
fallida o a medias no prueba ausencia. El marco de error de **texto** que Nest
escribe antes del controlador se nombra en el cliente
(`ECO_PETICION_RECHAZADA`) y cuenta como rechazo.

**La revisión independiente encontró dos carreras**, corregidas en el mismo PR:
el resultado se pintaba en otro hilo, y «no aparece» llegaba antes de que el
servidor terminara.

**Lo que queda fuera, dicho:** el camino de crisis sin `done` sigue como estaba
—cambiarlo afecta a quien pide ayuda y es una decisión aparte—, y la paginación
del historial de Eco empieza por los más antiguos (defecto previo, en una tarea
aparte; la revisión lee hacia adelante y no le afecta).

**Un fallo de procedimiento mío, dicho.** Integré con **14 de 15** comprobaciones
terminadas: el Build del disparador `push` arranca al acabar su Test y yo miré
la lista antes de que apareciera. Su gemelo del disparador `pull_request`, sobre
el mismo HEAD, ya había pasado, y el `push` terminó **en verde** a las 23:04:34 UTC. No se revierte,
pero es la misma lección de #805: se espera a que **todas** las comprobaciones
del HEAD final hayan terminado, contando las que aún no han empezado. La Web se
desplegó después de ese resultado, no antes.

**Y un solo procedimiento hacia producción.** La ficha, el inventario y el
runbook describían tres listas que no coincidían. Ahora el orden es la ficha §5,
las decisiones son su §1 y el inventario dice qué hace falta en cada paso.
**Sentry** es condición de producción en los tres (el inventario lo trataba como
opcional). Los **textos públicos** entran en la secuencia, **antes** del corte.
El **correo de producción** no tenía decisión del propietario aunque dos frases
lo daban por elegido: pasa a la decisión 9, con postura provisional de canario
(la bandeja de QA). Y la **capacidad** se midió en vez de suponerla —disco al 63 % y lo que ocupa
cada imagen y cada construcción— y, **calculado** con esas medidas, cinco
recursos más no caben con holgura. Es la decisión 8, gasto recurrente, separada
del ensayo de nivel 4, que es temporal.

---

### Sesión — 2026-12-04 ✅ COMPLETADA — El hilo de Eco se abre por lo último, y lo que termina tarde vuelve a su hilo

**PR:** [#911](https://github.com/georgenton/psico-platform/pull/911), squash `aa0d8d2b` sobre el HEAD revisado `d2565639` — las dos ejecuciones completas, `push` y `pull_request`, terminadas con sus seis trabajos en verde, Build incluido, **antes** de integrar (15/15)
**Servido:** **Web primero y después API**, las dos en `aa0d8d2b`, leído del contenedor: Web terminada a las 17:43:33 UTC y API sana a las 17:53 (`ready=true`, 71/71, sin migraciones pendientes ni fallidas). El worker conserva `31c843f4`. Antes de construir: disco al 63 %, ninguna construcción en curso y respaldo del 03-12 correcto; tras la Web, 76 %; tras la API, 87 %
**Sobre lo servido:** **21 de 22** con la cuenta sintética y ninguna llamada al modelo; lo que falla, abajo
**Tests (CI de `d2565639`):** PostgreSQL de Eco 12 (6 de paginación) · Web 3285 (120 en el chat de Eco, 13 del cambio de hilo) · API Eco 219 / 1 saltada · móvil Eco 16
**Mutación:** paginación 9 de 9 · cambio de hilo 24 de 24, ninguna sin aplicar

**La paginación.** `GET /api/eco/threads/:id` ordenaba ascendente: un hilo de
más de 50 mensajes se abría por el principio y «Mensajes anteriores» traía
páginas solapadas. Reproducido contra PostgreSQL con 120 mensajes. Ahora la
primera página son los 50 **más recientes**, el cursor es el más antiguo que el
cliente ya tiene, y los empates se resuelven por `id` —sin ese desempate el
cursor se saltó 2 de 120—. «Revisar la conversación» lee hacia atrás y una
página solapada cuenta como lectura incompleta. El móvil ya asumía este
contrato. **Se despliega Web antes que API**: al revés, la revisión vieja podía
duplicar en hilos de 51 a ~69 mensajes.

**Y el cambio de hilo, que pidió el propietario antes de integrar.** `EcoShell`
no remonta el chat al cambiar de hilo, así que lo que A dejaba en vuelo
terminaba en un componente que ya enseñaba B. Reproducido con el `ChatArea`
real, el consumidor SSE real y la cripto real, sin modelo:

- un fallo tardío de A **sustituía el borrador de B** por el texto de A, y su
  «Revisar» leía B;
- una página tardía de A **entraba en la lista de B**;
- la respuesta, las fuentes y la oferta de A aparecían en B, y el aviso de
  crisis de A se escribía como **fila** de B;
- una revisión de A que terminaba estando en B **se perdía**.

Ahora cada hilo guarda su texto y su envío sin confirmar al dejarlo, y los
recupera al volver. Lo que termina para un hilo que no se ve no toca nada
visible. Un hilo con un envío en vuelo no admite otro, y un resultado tardío no
pisa un borrador más reciente. **La ayuda de crisis no espera a nada**: sale en
la pantalla abierta, sea cual sea el hilo; sólo su fila va a su hilo.

La mutación encontró **una fuga más dentro del arreglo**: el revelado de la
respuesta sólo se vaciaba al quedar inactivo, y pasar de B, ocupado, a A, también
ocupado, enseñaba en A la respuesta a medias de B. Corregido con su prueba. Dos
líneas equivalentes de verdad se quitaron en vez de justificarlas.

**Sobre lo servido, y lo que no.** Fixture en staging: dos hilos de la cuenta
sintética, A con 120 filas de asistente y B con 3, todas marcadas «Prueba
técnica»; ninguna fila de persona, así que ni la cuota ni el contador de crisis
se mueven. Comprobado:

- la API devuelve primero 070–119, después 020–069 y por último el principio;
- la Web abre A con los 50 más recientes, y «Mensajes anteriores» antepone dos
  veces, sin duplicar, hasta el principio;
- una página de A retenida en el navegador y soltada estando en B no entra en B;
- un envío de A cortado en el navegador **antes de llegar al servidor**, y
  soltado con B abierto y su borrador escrito, deja B intacto —texto, filas y
  aviso—; al volver a A, su envío sigue sin confirmar con su texto, «Revisar»
  lee sólo A y dice «todavía no aparece».

Lo que **falla** es anterior a #911 y no se corrige aquí: el último mensaje
queda **100 px por debajo**, tapado. El hueco coincide con el alto de la franja
«Para empezar»; lo deducido, no medido, es que esa franja llega después del
desplazamiento al final y encoge la caja. Arreglarlo pide otra construcción de
Web con el disco al 87 %, así que queda como tarea aparte. Lo probado sólo en
aislamiento es el envío que el servidor sí guardó, la respuesta y el aviso de
crisis tardíos, y la revisión que termina en otro hilo.

**El aviso de crisis, con su límite dicho.** Que la persona **recibió la
ayuda** no dice que su mensaje **conste en el historial**: el chat cierra el
intento al llegar el aviso, sin esperar `done`. Con la detección **local**, el
aviso sale antes de guardar nada y lo que se escribe después tiene un plazo de
3 s. Con la del **modelo**, el mensaje ya estaba guardado, la fila del aviso
puede faltar y ese camino no emite `done`. Esta tanda no lo cambia ni retrasa
el aviso; la propuesta de experiencia va aparte, en la ficha §2.10.

---

### Sesión — 2026-12-08 ✅ COMPLETADA — El chat de Eco, pegado al final y con la revisión en su conversación

**PR:** [#912](https://github.com/georgenton/psico-platform/pull/912) versión, squash `3c909c0e` · [#913](https://github.com/georgenton/psico-platform/pull/913) documentación, `c2df0db0` · [#914](https://github.com/georgenton/psico-platform/pull/914) pegado al final, `006c946a` · [#915](https://github.com/georgenton/psico-platform/pull/915) revisión por conversación, `d93e4a5f`. Antes de cada una, su HEAD comprobado y todas sus ejecuciones terminadas, Build incluido; ninguna otra sesión había integrado nada desde el 04-12
**Release:** el de `3c909c0e`, Full CI y Changesets en verde: «No unpublished projects to publish». `@psico/types` 0.16.1 y `@psico/api-client` 0.5.3 siguen privados, sin etiqueta ni GitHub Release
**Servido:** **sólo la Web**, en `d93e4a5f`, con #914 y #915 en una construcción (16:17:12–16:25:02 UTC). API en `aa0d8d2b` y worker en `31c843f4`, sin reconstruir. Antes de construir: la limpieza diaria terminada y nada ejecutándola, disco al 63 % con 36 GB libres, ninguna construcción en curso y la Web `aa0d8d2b` disponible para volver; después, 76 % con 24 GB libres, y `aa0d8d2b` sigue ahí
**Sobre lo servido:** **10 de 10**, sólo la comprobación que faltaba en #911 y sus dos controles, con la cuenta sintética y ninguna llamada al modelo. El mismo guion sobre `aa0d8d2b`, antes de desplegar, dio 8 de 10: las dos que fallaron son el defecto. El 21 de 22 del 04-12 queda como histórico; la batería de #911 **no** se repitió
**Tests:** Web 3294 (+9: 7 de pegado al final y 2 de la revisión), 129 en `dashboard/eco`
**Mutación:** pegado al final 11 de 11 · revisión por conversación 8 de 8, ninguna sin aplicar

**Pegado al final (#914).** Al abrir un hilo largo, el último mensaje quedaba
**100 px tapado**. Medido en staging: «Para empezar» llega unos 500 ms después de
la conversación y encoge la caja de 598 a 498 px **después** de que el chat bajó
al final, y ningún efecto volvía a correr porque la lista no cambió. Un
`ResizeObserver` vuelve al final si la persona estaba al final —con 24 px de
holgura— **con el alto de antes** del cambio; si había subido a leer, no la
mueve. No se deduce del evento `scroll`: medido en Chromium, el aviso de tamaño
puede llegar antes que ese evento, que además mide la caja ya encogida.

**Cómo se comprobó sobre lo servido.** El orden natural varía: en una apertura,
la franja llegó antes que la conversación y no había defecto que ver. Por eso el
navegador **retiene** las sugerencias hasta que A está al final y sólo entonces
las suelta: la caja pasa de 598 a 498 px y la última fila se ve entera (hueco 0;
sobre `aa0d8d2b`, 100). Quien había subido a leer no se mueve —misma posición y
misma fila—, y «Mensajes anteriores» deja la fila que se leía donde estaba (74 →
73 px). Guion y capturas en `~/.psico-ops/servido-2026-12-08/`.

**La revisión, de su conversación (#915).** Pedido por el propietario antes de
desplegar: en A hay un envío incierto y se pulsa «Revisar la conversación» con la
lectura pendiente; se pasa a B y se escribe; se vuelve a A antes de que termine.
**Reproducido en aislamiento** con el chat real, el consumidor SSE real y la
cripto real, sin modelo: al volver a A, «Revisando…» había desaparecido, la caja
estaba activa y **Enter enviaba otra petición a A**. La revisión era un único
sí/no que el cambio de conversación apagaba. Ahora se lleva por conversación,
como los envíos en vuelo: A sigue diciendo «Revisando…», conserva su borrador y
Enter no envía; B se usa con normalidad; la lectura resuelve sólo el envío de A.
Esto se probó en aislamiento, **no** sobre lo servido.

**Lo que no cambia:** paginación, identidad, cuotas, cifrado, crisis y el aviso
de crisis —su propuesta de experiencia sigue aparte, en la ficha §2.10—.

---

### Sesión — 2026-12-09 ✅ COMPLETADA — Aceptación visual del conjunto, y el nivel 4 listo para autorizar

**Decisión del propietario**, registrada tal cual: «Aceptación visual de FeelVerse (46878ca5, 24 nov 2026): Acepto el conjunto.» — Jorge Quizamanchuro, 9 de diciembre de 2026, America/Guayaquil
**Sin despliegue:** Web `d93e4a5f`, API `aa0d8d2b` y worker `31c843f4` siguen como el 08-12. Documentación en un solo PR

**Lo que cierra.** La **decisión 1** y la **puerta 1**. La parte visual era lo
único que faltaba: los recorridos funcionales estaban comprobados y la
recuperación por correo se aceptó el 19-11. `46878ca5` y el 24-11 identifican el
**material**; el 09-12 es la fecha **de la decisión**, y no se confunden. Los dos
ajustes de texto del 30-11 (#902) están dentro. Los arreglos posteriores del chat
conservan su propia evidencia, y esta decisión no repite ninguna prueba. La
de #911 es histórica (21 de 22), el recorrido acotado de #914 dio 10 de 10 (8 de
10 en la Web anterior), y #915 se comprobó en aislamiento.

**Lo que no autoriza:** contratar, abrir producción, ampliar el piloto, invitar,
escribir a nadie más, publicar contenido editorial ni abrir cobros. Las ocho
decisiones restantes conservan su número en la ficha §1.

**El nivel 4, comprobado sólo leyendo** (ficha §2.2):

- **Precio** en la lista mundial de OVH, sin cambios desde el 23-11: `d2-8` a
  US$ 0,0439/h e IPv4 a US$ 0,00319/h.
- **Respaldos en R2:** 14 volcados diarios, del 26-11 al 09-12.
- **Acceso sin el servidor:** se llega a ellos desde el Mac. Leída la cabecera
  de cada uno, la fecha de creación es la correcta en los 14.
- **Lo que falta:** tu autorización («hasta US$ 15 en total») y tu sesión de
  OVH, para el proyecto de Public Cloud con tu método de pago.

**Un error mío de instrumento.** Mi primer analizador de la respuesta de R2 dio 7
volcados en días alternos. Leía los campos de cada objeto suponiendo un orden que
R2 no usa. Corregido, salen 14 de 14, y lo confirman las cabeceras.

---

### Sesión — 2026-12-09 ✅ COMPLETADA — Ensayo de recuperación de nivel 4: staging reconstruido en una caja nueva

**Autorización del propietario**, registrada tal cual: «Autorizo el ensayo de recuperación de FeelVerse hasta un máximo total de US$15, impuestos incluidos.»
**Bitácora:** [docs/informes/ensayo-nivel4-2026-12-09.md](docs/informes/ensayo-nivel4-2026-12-09.md)
**Sin despliegue en staging:** Web `d93e4a5f`, API `aa0d8d2b` y worker `31c843f4` siguen como el 08-12. Documentación en un solo PR

**Qué cierra.** La **decisión 2** y la **puerta 7**, la última que quedaba
abierta. Staging se reconstruyó entero en una instancia **nueva** de OVH Public
Cloud (`d2-8`, BHS5), en un proyecto creado sólo para esto, desde el respaldo
de R2 y **sin tocar el servidor vivo ni su DNS**. La instancia existió de 17:39
a 18:26 UTC.

**El pedido, leído antes de contratar** y registrado en FV-47 §90: proyecto a
US$ 0, impuesto de OVH 0, **sin crédito obligatorio** —el mínimo de US$ 30 sólo
aplica si se paga con crédito—. Los US$ 12 de «peor caso» y el 20 % de impuesto
de la ficha eran supuestos y no se usaron.

**Lo reconstruido:** Coolify 4.7.10, PostgreSQL por el digest de staging,
Redis 7, y API, Web y worker desde Git en los commits servidos. La caja **nunca
tuvo las credenciales del respaldo**: recibió una URL firmada de un solo objeto
que caducaba a los 15 minutos.

**Los seis resultados**, con un navegador limpio y una cuenta sintética:

- **A** `pg_restore` con `rc=0`, base idéntica a staging por huella;
- **B** `ready=true`, 71/71, listas vacías;
- **C** acceso y capítulo 1 de _EEC_ (187 bloques);
- **D** la entrada del Diario del 24-10, **anterior al respaldo**, descifrada en
  pantalla y cotejada por SHA-256 sin mostrar su texto;
- **E** el worker procesa una exportación pedida desde la pantalla y su subida
  llega al **sustituto local**;
- **F** la puerta de aislamiento, 19 de 19 sobre el fichero **y** sobre el
  entorno real de API y worker; Web y worker, cero conexiones salientes; la API,
  una (el chequeo de versión de Prisma).

**Lo que costó:** **US$ 0,036** —instancia US$ 0,034 por 46 minutos e IPv4
US$ 0,0025—; nada de crédito; impuesto 0. Borrados la instancia con su IP, el
usuario OpenStack del autoborrado y la clave SSH temporal. **El proyecto**, vacío
y creado sólo para esto, tiene la **baja solicitada**: OVH la confirma con un
enlace al correo de la cuenta, y ese clic es del titular. **Falta además leer la
factura de diciembre**: borrar no es haberla comprobado.

**Tres hallazgos, ninguno bloqueante:** la puerta de aislamiento no cubre el
push de móvil (Expo no lleva clave); `prisma migrate deploy` sale a
`checkpoint.prisma.io` (`CHECKPOINT_DISABLE=1`); y la reja del Diario pide «la
misma contraseña con la que iniciaste sesión», que deja de ser cierto para las
entradas anteriores a un restablecimiento (ADR 0007, por diseño; lo que falla es
la frase).

**Dos errores de instrumento míos.** La primera pasada de D se dio por buena
con la reja todavía en pantalla: el campo se vacía cuando el servidor confirma
la cuenta (#899). Repetida esperando esa confirmación, el botón habilitado y la
desaparición de la reja. Y un límite de 5 accesos que se agotó entre pasadas:
se esperó, sin rodearlo.

---

### Sesión — 2026-12-09 ✅ COMPLETADA — La puerta de aislamiento cubre el push de móvil y el chequeo de Prisma

**PR:** [#919](https://github.com/georgenton/psico-platform/pull/919)
**Sin despliegue y sin variables en Coolify:** código y documentación
**Tests:** API 5147 / 91 saltadas · `rehearsal-isolation.spec.ts` 53 · typecheck · eslint · prettier
**Mutación:** 9 de 9 muertas, ninguna sin aplicar

**Qué cierra.** Los dos primeros hallazgos del ensayo de nivel 4, el mismo día.

- **El push tenía dos transportes y la puerta vigilaba uno.** Vaciar VAPID apaga
  el web; el de móvil va por Expo, que no pide clave. `EXPO_BASE_URL` es ahora
  una costura de destino como las del modelo y R2 (`PushService.expoEndpoint()`):
  ausente es `https://exp.host`, así que ninguna caja desplegada cambia, y la
  puerta la exige apuntando a un sustituto autorizado. Es la única frontera **sin
  credencial**, y por eso su costura es su única guarda.
- **`prisma migrate deploy` consultaba `checkpoint.prisma.io`.** El script
  `migrate:deploy` —el `post_deployment_command` de la API— lleva
  `CHECKPOINT_DISABLE=1`, así que llega a cualquier caja sin tocar Coolify;
  comprobado con el propio registro de depuración de Prisma. La puerta lo exige
  además en el entorno, con el valor `1` exacto.

**Reproducido, no supuesto:** con la forma exacta del entorno de aquel día —las
40 variables que generó la caja, secretos sustituidos—, la puerta anterior dice
«aislado — 19» y la nueva «NO aislado — 2 de 21», y las dos son estas.

**El trinquete tenía dos huecos propios, y por ellos pasó Expo.** Una guarda por
familia, cuando «push» sale por dos transportes: ahora cada transporte se declara
con la suya y la prueba falla si `PushService` gana una llamada o un paquete
nuevo. Y preguntaba **por texto**: el nombre de la guarda en la fuente de la
puerta bastaba, y un comentario lo cumple. Ahora abre cada guarda y exige que la
puerta falle nombrándola. Con la comprobación anterior, quitar la de Expo habría
seguido pasando el trinquete.

**Lo que queda dicho:** el próximo ensayo necesita imágenes de API **y worker**
con #919 —el worker es el que manda el push, y una imagen anterior ignora la
costura en silencio—. Las servidas hoy son anteriores y no hace falta
redesplegarlas. El generador de entorno y el sustituto local del ensayo, fuera del
repositorio, ya llevan la costura y el puerto de Expo.

---

### 🧭 Trabajo vigente — corte del 2026-12-09, tras el ensayo de nivel 4

**Esta es la única sección de este archivo que describe el presente.** Todo lo
de arriba —incluidas las listas de «backlog aprobado» y los «siguientes pasos»
de cada bitácora de sesión— es **antecedente fechado**: explica cómo se llegó
aquí, no lo que toca hacer. Si una instrucción antigua contradice esta
sección, manda esta sección.

#### El corte — 2026-12-09 (tarde): las siete puertas cerradas, siete decisiones abiertas

|                      |                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Qué se decide**    | **[la ficha](docs/operations/tramo-a-produccion.md) §1** — la **única** lista: **nueve** decisiones con su número. La **1 y la 2 están cerradas desde el 09-12**; quedan **siete**                                                                                                                                                                                      |
| Servido              | Web en **`d93e4a5f`**, API en **`aa0d8d2b`**, worker en **`31c843f4`**, leído del contenedor · compras y terapia cerradas, padrón y destinatarios sin cambio. El ensayo no desplegó nada en staging                                                                                                                                                                     |
| Aceptación estética  | ✅ **CERRADA el 09-12** (decisión 1, puerta 1). No se vuelve a encargar                                                                                                                                                                                                                                                                                                 |
| Nivel 4              | ✅ **ENSAYADO el 09-12** (decisión 2, puerta 7): staging reconstruido en una caja nueva desde el respaldo de R2, los seis resultados comprobados, la instancia borrada, US$ 0,036. Quedan dos clics tuyos: **confirmar en el correo de OVH la baja del proyecto**, ya vacío, y **leer la factura de diciembre** ([bitácora](docs/informes/ensayo-nivel4-2026-12-09.md)) |
| Siguiente decisión   | ⬜ **la 3, Sentry: la región.** Es condición de producción y va antes que la capacidad (8), que depende de ella                                                                                                                                                                                                                                                         |
| Avisos               | ⬜ decisión 4: destino y alcance del aviso de respaldo                                                                                                                                                                                                                                                                                                                  |
| Textos y ayuda       | ⬜ decisión 5: condicionan **el corte**, no sólo la apertura                                                                                                                                                                                                                                                                                                            |
| Piloto B             | ⬜ dos autorizaciones separadas (decisiones 6 y 7)                                                                                                                                                                                                                                                                                                                      |
| Capacidad            | ⬜ gasto **recurrente** (decisión 8); el ensayo de nivel 4 no la autoriza                                                                                                                                                                                                                                                                                               |
| Correo de producción | ⬜ decisión 9; mientras, canario con la bandeja de QA                                                                                                                                                                                                                                                                                                                   |
| Hallazgos del ensayo | ✅ push de móvil y chequeo de Prisma **cerrados en [#919](https://github.com/georgenton/psico-platform/pull/919)** (`EXPO_BASE_URL` + `CHECKPOINT_DISABLE=1`); el próximo ensayo necesita imágenes de API **y worker** con #919 · queda el copy de la reja del Diario tras un restablecimiento (ficha §2.10). Trabajo mío, sin decisión                                 |
| Eco en el móvil      | defectuoso en el transporte; se queda en su frente, **antes de distribuir** la app                                                                                                                                                                                                                                                                                      |
| Producción           | **No existe como recurso** y no está preparada: las puertas cerradas no son toda la lista (ficha §5)                                                                                                                                                                                                                                                                    |

> **Lo que esta tanda NO hace.** No amplía el servidor ni crea producción, no
> activa avisos ni Sentry, no abre B ni cobros, no invita, no publica contenido
> editorial. La autorización de US$ 15 era para el ensayo y nada más.

#### Antecedente — 2026-12-03, actualizado el 2026-12-09 por la mañana: la decisión 1 cerrada, ocho abiertas

|                      |                                                                                                                                                                                                                                                                                                                                        |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Qué se decide**    | **[la ficha](docs/operations/tramo-a-produccion.md) §1** — la **única** lista: **nueve** decisiones con su número. La **1 está cerrada desde el 09-12**; quedan **ocho**, cada una con su recomendación. Lo demás es trabajo mío, verificación o material (§0)                                                                         |
| Servido              | Web en **`d93e4a5f`** (08-12, #914 y #915: el chat de Eco sigue al final y la revisión es de su conversación), API en **`aa0d8d2b`**, worker en **`31c843f4`**, leído del contenedor · compras y terapia cerradas, padrón y destinatarios sin cambio                                                                                   |
| Procedimiento        | **uno**: el orden es la ficha §5, las decisiones su §1, y el [inventario](docs/operations/inventario-produccion.md) dice qué hace falta en cada paso. El [runbook](docs/deploy/coolify-runbook.md) remite a los dos                                                                                                                    |
| Aceptación estética  | ✅ **CERRADA el 09-12** (decisión 1, puerta 1). Jorge: «Aceptación visual de FeelVerse (46878ca5, 24 nov 2026): Acepto el conjunto.» El material es del 24-11 y la decisión, del 09-12. [La página](https://claude.ai/artifact/56P67k18svei385pZ2Whn3). No autoriza ningún gasto, producción, piloto, invitación, publicación ni cobro |
| Nivel 4              | ⬜ **el siguiente paso recomendado** (decisión 2, puerta 7). Es gasto **temporal**: propuesta **hasta US$ 15 en total**, no autorizada. Preparado y comprobado el 09-12 (ficha §2.2): faltan tu autorización y tu sesión de OVH                                                                                                        |
| Sentry               | ⬜ **condición de producción** (decisión 3): preparado sin DSN; falta la región                                                                                                                                                                                                                                                        |
| Textos y ayuda       | ⬜ condicionan **el corte**, no sólo la apertura (decisión 5): borradores en Notion, sin publicar                                                                                                                                                                                                                                      |
| Piloto B             | ⬜ dos autorizaciones separadas (decisiones 6 y 7)                                                                                                                                                                                                                                                                                     |
| Capacidad            | ⬜ gasto **recurrente** (decisión 8): medido el 03-12, disco al 63 %; **calculado** con esas medidas, cinco recursos más no caben con holgura                                                                                                                                                                                          |
| Correo de producción | ⬜ **aún sin decidir** (decisión 9); mientras, canario con la bandeja de QA hasta el corte. La conciliación no autoriza destinatarios ni envíos nuevos                                                                                                                                                                                 |
| Eco en el móvil      | defectuoso en el transporte; se queda en su frente, **antes de distribuir** la app                                                                                                                                                                                                                                                     |
| Producción           | **No existe como recurso** y no está preparada                                                                                                                                                                                                                                                                                         |

> **Lo que esta tanda NO hace.** No contrata, no activa avisos ni Sentry, no abre
> B ni cobros, no invita, no publica contenido editorial y no declara producción.
> El alcance vigente son las **tres obras**. OVH con Coolify, y sólo ahí.

#### Antecedente — 2026-11-25, siete decisiones y lo demás en su cajón

|                     |                                                                                                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Qué se decide**   | **[la ficha](docs/operations/tramo-a-produccion.md)** — la **única** lista vigente: **siete** decisiones; lo demás es verificación, material o ejecución (§0)                                                                                                                   |
| Servido             | API en **`eabe123a`**, Web en **`6d4b3387`** (02-12, #905: el chat de Eco renueva su acceso), worker en **`31c843f4`**, leído del contenedor · compras y terapia cerradas, padrón y destinatarios sin cambio                                                                    |
| Aceptación estética | ⬜ tuya, **en curso**. El 30-11 pediste y autorizaste dos ajustes de texto en «Privacidad del Diario y de Eco», ya servidos. [La página](https://claude.ai/artifact/56P67k18svei385pZ2Whn3) conserva el conjunto del 24-11, lo posterior aparte y esos dos ajustes en su asunto |
| Ayuda en crisis     | ✅ una fuente, sólo lo acreditado · ⬜ falta quién la valide                                                                                                                                                                                                                    |
| Terapia             | ✅ cerrada y servida; no es una decisión pendiente                                                                                                                                                                                                                              |
| Sentry              | ✅ preparado, ensayo corregido · ⬜ sin activar: organización y región                                                                                                                                                                                                          |
| Nivel 4             | ⬜ propuesta: **US$ 15 en total, todo incluido**, no autorizado                                                                                                                                                                                                                 |
| Piloto B            | ⬜ dos autorizaciones separadas                                                                                                                                                                                                                                                 |
| Textos públicos     | borradores en Notion, sin publicar; faltan los datos del responsable                                                                                                                                                                                                            |
| Imágenes            | tres cosas distintas: archivadas y cargadas ✅ · reversión ❌ · recuperación completa ❌                                                                                                                                                                                        |
| Producción          | **No existe como recurso** y no está preparada · su [inventario](docs/operations/inventario-produccion.md), escrito el 02-12 sin crear nada, termina en nueve decisiones                                                                                                        |

> **Lo que esta tanda NO hace.** No contrata, no activa avisos ni Sentry, no abre
> B ni cobros, no invita, no publica contenido editorial y no declara producción.
> El alcance vigente son las **tres obras**. OVH con Coolify, y sólo ahí.

#### Antecedente — 2026-11-24, el resultado para aceptar

|                     |                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Qué se decide**   | **[la ficha](docs/operations/tramo-a-produccion.md)** — la **única** lista vigente: trece filas                                                                 |
| Servido             | API y worker en **`31c843f4`**, Web en **`46878ca5`**, leído del contenedor · sin migraciones nuevas · compras cerradas, padrón y destinatarios sin cambio      |
| Aceptación estética | ⬜ tuya, sobre el **resultado**: [la página](https://claude.ai/artifact/56P67k18svei385pZ2Whn3) lleva el antes y el ahora de los catorce y «acepto el conjunto» |
| Ayuda en crisis     | ✅ pública en `/ayuda`. ⬜ falta que alguien valide las líneas                                                                                                  |
| Sentry              | ✅ preparado y servido · ⬜ sin activar: organización y región                                                                                                  |
| Nivel 4             | ⬜ propuesta: **US$ 15 en total, todo incluido**, no autorizado. La filial se confirma en la cuenta o el pedido                                                 |
| Piloto B            | ⬜ dos autorizaciones separadas; antes, decidir Terapia                                                                                                         |
| Textos públicos     | borradores en Notion, sin publicar; faltan los datos del responsable                                                                                            |
| Imágenes            | tres cosas distintas: archivadas y cargadas ✅ · reversión ❌ · recuperación completa ❌                                                                        |
| Producción          | **No existe como recurso** y no está preparada                                                                                                                  |

> **Lo que esta tanda NO hace.** No contrata, no activa avisos ni Sentry, no abre
> B ni cobros, no invita, no publica contenido y no declara producción. OVH con
> Coolify, y sólo ahí.

#### Antecedente — 2026-11-23 (noche), para decidir el lanzamiento

|                      |                                                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Qué se decide**    | **[la ficha](docs/operations/tramo-a-produccion.md)** — es la **única** lista vigente: doce filas con recomendación, efecto y trabajo posterior |
| `main` y servido     | `0fd6bffd` (documental) más esta tanda · API, worker y Web en **`6521dc6f`**, sin redesplegar                                                   |
| Correo y reenvío     | ✅ cerrados y aceptados (#868, #870, #874). No se repiten                                                                                       |
| Aceptación estética  | ⬜ tuya. [29 pantallas](https://claude.ai/artifact/56P67k18svei385pZ2Whn3); 16 observaciones, 13 recomendadas. Las diez decisiones, cerradas    |
| Imágenes archivadas  | ✅ íntegras, cargadas e identificadas · ❌ reversión no ensayada · ❌ reconstrucción del servidor pendiente                                     |
| Trabajo sin decisión | ⚠️ Sentry —cuatro arreglos **antes** del DSN— y la página pública de ayuda en crisis                                                            |
| Nivel 4              | ⬜ propuesta completa: `d2-8` en BHS5, US$ 1,13 por 24 h, **máximo propuesto US$ 15 sin impuestos, no autorizado**                              |
| Piloto B             | ⬜ dos autorizaciones separadas. La invitación dejó de prometer ayuda «sin tener cuenta»                                                        |
| Producción           | **No existe como recurso.** Puertas 1 y 7, y un requisito nuevo: el disco del servidor, al 89 %                                                 |

> **Lo que esta tanda NO hace.** No contrata, no despliega, no invita, no abre
> cobros, no publica contenido y no declara producción preparada. OVH con Coolify,
> y sólo ahí.

#### Antecedente — 2026-11-23 (tarde), #870 y #874 cerrados en staging

|                          |                                                                                                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`                   | **`6521dc6f`** — #874. Release en verde, sin nada que versionar ni publicar                                                                                       |
| Servido en staging       | API, worker y Web en **`6521dc6f`**, leídos del contenedor. `EMAIL_ALLOWLIST`: **tres** direcciones exactas de QA en API y worker, comprobadas dentro             |
| Reenvío de verificación  | ✅ **cerrado en staging**: controles A, B y C, con recepción real y verificación por el enlace del reenvío. Detalle en la sesión de arriba y en #870              |
| Recuperación             | ✅ cerrada desde el 19-11 (#868); #874 sólo le corrige el lookup de direcciones con mayúsculas                                                                    |
| Recuperación de imágenes | candidatas en un archivo fuera de Docker, con suma comprobada; **carga y reversión no ensayadas**                                                                 |
| Piloto B                 | ⬜ **decisión pendiente tuya**, separada de autorizar a la primera persona y el envío a su dirección                                                              |
| Producción               | **No existe como recurso.** Puerta 1: la aceptación estética. Puerta 7: el nivel 4, con US\$ 15 como **propuesta** hasta que haya autorización explícita de gasto |

> **Lo que esta tanda NO hace.** No invita a nadie, no amplía el padrón, no abre
> cobros, no publica contenido editorial y no declara producción. Las dos
> cuentas nuevas son de QA. Infraestructura: OVH con Coolify, y sólo ahí.

#### Antecedente — 2026-11-23 (madrugada), Release y versionado

|                       |                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`                | **`9314afaa`** — #871 (`1382b34d`, el montón de Release) y #872 (`9314afaa`, la versión). Commits y horas, en la sesión del 22/23-11 de arriba                                                                                                                                                                                                                                                                                                |
| Release               | ✅ `1382b34d`: Full CI y Changesets en verde, `@psico/api` en frío dentro del propio run · ✅ `9314afaa`: Full CI y Changesets en verde ([run 45107211926](https://github.com/georgenton/psico-platform/actions/runs/45107211926)), caché restaurada de `1382b34d` (9 de 12 typecheck en caché). Changesets: «No unpublished projects to publish» — sin tag, sin GitHub Release y sin PR de versión abierta                                   |
| `@psico/api-client`   | **`0.4.0` integrada.** Privado, sin publicación externa                                                                                                                                                                                                                                                                                                                                                                                       |
| Servido en staging    | API **`af671664`** · worker **`6fe5ff3f`** · Web **`0ae5db7d`**, leídos en Coolify el 23-11 hacia las 03:20 UTC. **Ninguno redesplegado**: nada de esta tanda se ejecuta                                                                                                                                                                                                                                                                      |
| #870 en staging       | ⚠️ **a medias, y conviene no darlo por cerrado.** El endpoint está servido, porque la API va en `af671664`. **La parte web no**: el formulario de reenvío en `/verify-email` y el enlace del login son 12 ficheros de `apps/web`, y la Web va en `0ae5db7d`. Siguen pendientes la **recepción real de un reenvío**, que necesita una identidad de pruebas **sin verificar** dentro de la lista, y ver en pantalla el copy de crisis corregido |
| Correo y recuperación | ✅ **cerrados** (19-11, #868). Nada de esta tanda los toca                                                                                                                                                                                                                                                                                                                                                                                    |
| Piloto B              | ⬜ **decisión pendiente tuya**, y separada de autorizar a la primera persona y el envío a su dirección. Preparado en `docs/operations/piloto-b-primera-incorporacion.md`                                                                                                                                                                                                                                                                      |
| Producción            | **No existe como recurso.** Quedan la puerta 7 (el ensayo de nivel 4 necesita la caja y su importe, ≤ US\$ 15) y la 1 (la aceptación estética)                                                                                                                                                                                                                                                                                                |

> **Lo que esta tanda NO hace.** No redespliega, no amplía destinatarios ni
> padrón, no abre cobros, no publica contenido editorial ni paquetes, y no
> toca FV-42. Infraestructura: OVH con Coolify, y sólo ahí.

#### Antecedente — 2026-11-19, undécima tanda (frente de correo)

|                                        |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| La decisión, registrada                | **Microsoft 365** para las bandejas que administra Syntavera · **Resend** para los mensajes automáticos de FeelVerse · **OVH con Coolify** como única infraestructura                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| La organización, por evidencia         | Inquilino **Syntavera**, dominio verificado **`syntavera.dev`** — establecido por los cinco usuarios del inquilino, **no** deducido del nombre comercial. `feelverse.app` **NO** está en Microsoft                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Dos bandejas reales                    | ✅ `qa@syntavera.dev` y `soporte@syntavera.dev`, **buzones compartidos** (sin licencia, gratis, inicio de sesión directo bloqueado), Jorge con acceso total en los dos. **Ida y vuelta comprobada**: qa → soporte y la respuesta de vuelta                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Por qué en `syntavera.dev`             | ⚠️ la recepción de `feelverse.app` vive en el **reenvío de Namecheap**, cuya cuenta **no es accesible**. Sin poder acreditar sus destinos, **sus MX se conservan** y el recorrido se termina con una bandeja corporativa — la regla, aplicada. `qa@`/`soporte@feelverse.app` quedan como el punto pendiente de marca, y el buzón creado puede recibirlas de alias                                                                                                                                                                                                                                                                                                            |
| Resend                                 | ✅ la cuenta **ya existía** (equipo `georgenton`, ~5 meses, con una credencial vieja sin usar); se entró por la sesión de Google ya autenticada. **`feelverse.app` VERIFICADO**, región São Paulo                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Y confirmó la advertencia              | ✅ Resend pidió **CNAME**, no el par MX/TXT — el caso que su documentación anuncia para dominios recientes. Una receta genérica escrita de memoria habría publicado registros equivocados: pedirlos a la cuenta era el único camino                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| DNS, sin rozar lo que recibe           | ✅ la zona pasó de **10 a 14**; los cuatro nuevos van en **subdominios**. Revalidado con `dig` **después** de escribir: los 5 MX del ápice, el SPF del ápice y los 3 A, intactos. **No** se publicó el host de «Enable receiving», que competiría con la recepción actual                                                                                                                                                                                                                                                                                                                                                                                                    |
| La lista, antes que la clave           | ✅ `EMAIL_ALLOWLIST=qa@syntavera.dev` escrita en **API y worker** antes de que existiera ninguna credencial, y **comprobada dentro de los dos contenedores**: exacta → `SÍ SALE` · **una letra menos** → `NO SALE` · tercero → `NO SALE`. Esa última fila es el rechazo acreditado **sin invocar al proveedor**                                                                                                                                                                                                                                                                                                                                                              |
| Nada represado                         | ✅ la cola `email` estaba **vacía** antes de habilitar nada. Los `delayed=1` de las otras once colas son la única ocurrencia futura de cada planificador, no trabajo atascado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Credencial                             | ✅ creada: **sólo envío**, **limitada a `feelverse.app`**, nombrada de staging. **No se transcribe** — una clave de API no pasa por el registro de la conversación                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| La credencial, instalada               | ✅ **Jorge pegó el valor** como `RESEND_API_KEY` en los dos recursos — **intervención manual hecha una vez en esta tarea**, no una política. El arranque de los dos procesos dice «Resend client initialised» y «restringido a 1 destinatario(s) autorizado(s)»                                                                                                                                                                                                                                                                                                                                                                                                              |
| El recorrido, completo                 | ✅ contra `qa@syntavera.dev`: registro · verificación recibida y abierta (`emailVerified: true` en la base) · recuperación pedida desde la app · **los tres mensajes a la BANDEJA PRINCIPAL**, ninguno a correo no deseado · contraseña nueva (204) · acceso con ella en sesión limpia (200) · enlace usado **410** · contraseña anterior **401**, que es rechazo de credenciales y **no** un 429 por intentos                                                                                                                                                                                                                                                               |
| El worker, comprobado                  | ✅ por **exportación de datos**, no por cambio de correo: `Building data export… → [email sent] to=qa@syntavera.dev → READY · 2306 bytes`. El aviso llegó, enlaza a `staging.feelverse.app/dashboard/perfil` y **pide iniciar sesión** — el fichero no viaja en un enlace público                                                                                                                                                                                                                                                                                                                                                                                            |
| La restricción, sostenida              | ✅ el registro de Resend de esta ejecución tiene **tres mensajes y los tres a la misma dirección**. Ninguno a ningún tercero                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Una trampa que tumba dos servicios     | ⚠️ `EMAIL_FROM` es `z.string().email()` y el fallo es **fatal al arrancar**: `Nombre <correo>` deja **la API y el worker sin arrancar**, y con ellos el lector, Eco y el diario. Sólo dirección pelada                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Reversión de la API, **ya no abierta** | ✅ **la limitación de la mañana queda cerrada**, y por historia, no por mecanismo nuevo: la API pasa de **una** imagen conservada con la guarda de compras a **dos** (`dbce7e39` y `c19358a4`), con **cero migraciones** entre ellas. Candidata utilizable hoy                                                                                                                                                                                                                                                                                                                                                                                                               |
| Y una suposición desmentida            | ⚠️ por la mañana se dedujo que la retención conserva **tres** y que desplegar desaloja la más vieja. **Medido: conserva cuatro y no desalojó ninguna.** La cuenta se lee, no se predice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| El `pre-push`, diagnosticado           | ⚠️ **el fallo de HOY está reproducido y tiene causa**: `findPdfEngine` del build editorial elegía Pandoc por estar en el PATH, sin comprobar que hubiera un **motor LaTeX** debajo — y Pandoc no produce un PDF por sí mismo. Sin motor, el build moría y tumbaba 4 tests; en CI no se veía porque allí no hay Pandoc. Arreglado: «disponible» pasa a exigir **Pandoc y un motor compatible**. **3 mutaciones, 3 muertas**, y la compilación real observada acredita la combinación **de esta máquina** (tectonic). **Lo que NO afirmo:** que los fallos de `pre-push` de tandas anteriores tuvieran esta causa — no conservo sus registros, así que quedan sin diagnosticar |
| Servido en staging                     | **API y worker a `6fe5ff3f`** (API `ready=true`, `reason=ok`, `pending`/`failed` vacíos, 71/71; worker con sus 12 colas). **Web sin tocar** en `0ae5db7d`: no manda correo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Los seis estados, separados            | configurado ✅ · verificado por el proveedor ✅ · credencial efectiva ✅ · aceptado por el proveedor ✅ · **recibido en Outlook ✅ (bandeja principal)** · **cuenta recuperada ✅** · **mensaje del worker recibido ✅**. Los siete, comprobados por separado                                                                                                                                                                                                                                                                                                                                                                                                                |

> **Lo que esta tanda NO hace.** No abre cobros, no invita a nadie al piloto, no
> publica contenido editorial, no contrata ningún recurso y no declara producción
> lista. El único correo enviado fue **entre las dos bandejas controladas**.

#### Antecedente — 2026-11-19, décima tanda

|                                        |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dónde vive                             | **OVH con Coolify, y sólo ahí.** Vercel y Railway retiradas del plan operativo **y desconectadas del cliente** en este repositorio                                                                                                                                                                                                                                                                                                                                                                                        |
| La receta de reversión, corregida      | ⚠️ **lo que decía no se podía ejecutar**: retirar las credenciales de Stripe para revertir con las compras cerradas **no cierra nada, impide arrancar**. Las cinco `STRIPE_*` son `min(1)` en `21f10095`, en `c19358a4` **y en `main` hoy** — nunca funcionó en ninguna imagen. Retirada, y sustituida por tres opciones con su estado honesto                                                                                                                                                                            |
| Y lo que destapó medir el inventario   | ⚠️ **`21f10095` ya no existe** —la retención se la llevó— y de las imágenes conservadas de la API **sólo la viva llevaba la guarda**. Es decir: esa mañana **no había reversión de API que mantuviera las compras cerradas.** La Web sí: `c19358a4` conservada, con la interfaz cerrada. **Superado la misma tarde**: el despliegue del frente de correo dejó dos imágenes de API con guarda — ver el corte vigente                                                                                                       |
| El criterio para elegir imagen         | ✅ la etiqueta **es el SHA del commit**, así que «¿lleva la guarda?» se contesta con `git merge-base --is-ancestor c19358a4 <etiqueta>` en vez de mirar la fecha. Y el esquema no estorba: **cero migraciones** entre `85ab7c86` y `0ae5db7d`                                                                                                                                                                                                                                                                             |
| La biblioteca móvil, sin carreras      | ✅ una respuesta antigua ya no describe el catálogo de ahora: libros, total y **la consulta que los produjo** viajan juntos, y una respuesta que dejó de ser la vigente se descarta entera. El montaje dispara **dos** peticiones (al recibir categorías cambia la identidad de `load`), así que hay más en vuelo de lo que parece. **3 mutaciones, 3 muertas**                                                                                                                                                           |
| El comprobador de destinatario         | ✅ resuelve el entorno con `resolveEnvironment()`, el mismo criterio que `ResendService`, en vez de leer `PSICO_ENV` a pelo. Con `PSICO_ENV=" Production "` y sin lista los dos caminos daban respuestas **opuestas** — y justo donde la guarda abre. Comprobado también dentro de los dos contenedores                                                                                                                                                                                                                   |
| La prueba que detecta invertir         | ✅ **el hueco de la tanda anterior, cerrado**: las afirmaciones eran de **texto por posición**, así que intercambiar las dos ramas del ternario de compra dejaba la prueba en verde. Las dos piezas se extrajeron a componentes propios y ahora se **montan**: el estado cerrado exige que no haya botón de contratar **ni formulario**, y el abierto que sí los haya                                                                                                                                                     |
| El tour, pospuesto en vez de encima    | ✅ **las dos mitades a la vez**: «Empezar a leer» sigue llevando al capítulo elegido —es lo que la persona pidió— y el tour **espera en Inicio**, que es la pantalla de la que habla su paso 1 de 5. Se **pospone, no se cancela**: `tourCompletedAt` sigue en nulo y hay prueba de que `completeTour` **no** se llama mientras espera                                                                                                                                                                                    |
| La biblioteca dice por qué hay una     | ✅ una línea sobria sobre la rejilla, y **sólo** cuando el catálogo entero —vista catálogo, sin búsqueda ni filtros— tiene una obra. La regla vive en `@psico/types` para que web y móvil no puedan divergir: la implementación obvia y equivocada (`total === 1`) mostraría la nota al filtrar hasta un resultado                                                                                                                                                                                                        |
| Revertir la API borra la guarda        | ⚠️ **escrito donde se decide** ([runbook §3.0](docs/deploy/coolify-runbook.md)): una imagen anterior a #864 **no conoce** `BILLING_PURCHASES`, así que volver a ella **reabre las compras**, y poner la variable en `off` no ayuda. Lo que esta fila decía del candidato quedó superado al medirlo el 19-11: ese candidato **ya no existe** y no hay otro con guarda — ver las dos filas de arriba                                                                                                                        |
| Las compras, cerradas de verdad        | ✅ **la contradicción más visible del producto, cerrada**: la interfaz ofrecía contratar en **dos** sitios mientras los cobros estaban cerrados, y el recorrido llegaba a crear un cliente en el proveedor. Ahora la decisión la toma el servidor UNA vez, **falla cerrada** —ausencia, cadena vacía, «off» y cualquier valor ilegible cierran— y viaja en el contrato. Las dos rutas contestan **503 `PURCHASES_CLOSED`** antes de tocar al proveedor                                                                    |
| Lo que ya no se puede pulsar           | ✅ Mi plan explica que no se puede contratar y conserva los importes **como propuesta**, con el aviso de la landing palabra por palabra; el muro de Patrones deja de ofrecer «Hazte Pro». **Sin botón deshabilitado**: un `disabled` sigue siendo una llamada a contratar                                                                                                                                                                                                                                                 |
| Lo que NO se tocó al cerrarla          | consultas de plan y consumo, facturas, portal, cancelaciones, reactivaciones, webhook y el pago de una sesión de terapia. **Ni una credencial retirada**: cerrar la puerta y quitar las claves son dos cosas, a propósito                                                                                                                                                                                                                                                                                                 |
| Dos etiquetas que prometían de más     | ✅ «Tu progreso de **comprensión**» sobre cinco contadores de actividad pasa a «**Tu actividad**», y el chip de la fila de lectura de «+ comprensión» a «**+ evolución**», que es su destino real                                                                                                                                                                                                                                                                                                                         |
| Tres notas MÍAS, y una con dos vueltas | ⚠️ al medirlas: los **dos muros de cifrado son uno** —el mismo desbloqueo deriva las dos subclaves— y el nombre del tema de Eco no justifica un cambio editorial. Y el **podcast** necesitó **dos** correcciones: existe (52 s) **y es `PRO_ONLY`**, así que una cuenta FREE recibe `403 · PRO_REQUIRED`. El lector ya lo dice y no ofrece contratar; no amplía el piloto FREE ni sustituye el audio editorial                                                                                                            |
| La aceptación visual, de 10 a 0        | ✅ **las diez cerradas, y no de la misma forma**: cuatro cambiaron el producto (compras, «Tu actividad», tour, biblioteca), **dos las decidiste manteniéndolas** (las listas del onboarding, el vacío del primer día) y cuatro se retiraron al medirlas. Capturas **antes y después** adjuntas, identificadas                                                                                                                                                                                                             |
| La incorporación al piloto, doble      | ✅ **el correo va ANTES del registro**, y la razón es medible: al registrarse se dispara la verificación de su cuenta, así que sin su dirección autorizada ese mensaje se retiene. Siete pasos, y «sólo la API» describe **el padrón**, no la incorporación entera                                                                                                                                                                                                                                                        |
| El diagnóstico del correo              | ✅ **cuatro preguntas separadas** en vez de una: lo que dice el DNS, los registros que pide la cuenta, la verificación del proveedor y la **recepción real**. La primera está comprobada; las otras tres no, y la última es la única que acredita que esto funciona                                                                                                                                                                                                                                                       |
| `main`                                 | **`0ae5db7d`** al empezar esta tanda (#865 ya dentro). Esta tanda corrige una receta operativa que **no se podía ejecutar** y cierra tres ajustes menores. **No despliega**: ningún cambio es de un servicio servido — el guion de correo viaja con el despliegue que ese frente exige de todas formas                                                                                                                                                                                                                    |
| El dominio del correo                  | ⚠️ **acotado, no concluido** — y mi redacción del 18-11 estiraba el dato: por **DNS público** en los **cinco nombres consultados** no hay nada de Resend, lo cual acredita **ausencia en lo consultado** y **no** que el dominio no esté configurado. La configuración exacta y el estado del proveedor viven en la cuenta, y Resend puede pedir **CNAME** para dominios recientes. El paso no cambia: publicar los registros exactos que muestre                                                                         |
| Ejecución de B                         | ✅ **preparada, no ejecutada** ([piloto-b-ejecucion.md](docs/operations/piloto-b-ejecucion.md)): cómo se obtiene su `id` tras el registro sin sacar su correo de donde está, cómo se incorpora (el padrón vive **sólo en la API**, así que redespliega **un** servicio), cómo se la acompaña y los **tres niveles** de retirada. Sin nombrar a nadie y sin enviar nada                                                                                                                                                    |
| Aceptación visual                      | ✅ **cerrada como lista de decisiones**: diez de diez. Lo que **sigue siendo tuyo** es la aceptación estética del conjunto — lo medido aquí y en octubre es tipografía, contraste y qué dice cada pantalla, no si te gusta                                                                                                                                                                                                                                                                                                |
| Lo que destapó esa revisión            | ✅ **resuelto en #864**: el producto ofrecía comprar en dos sitios mientras los cobros estaban cerrados. No lo pulsé entonces y no hacía falta — hoy el servidor rechaza esas dos rutas con **503** antes de tocar al proveedor, y la interfaz ya no lo ofrece                                                                                                                                                                                                                                                            |
| Una lista ilegible                     | ✅ **cerrada** (#863), y era la peor de las dos: `entries.length === 0` juntaba «nadie la configuró» con «alguien la configuró mal», así que `EMAIL_ALLOWLIST=dominio.com` —un dominio suelto, rechazado a propósito— caía en **`production-open`** y un error al escribir una restricción terminaba permitiendo **cualquier** destinatario. Reproducido contra el fichero de `main`. Hoy son **tres estados**: ausente abre en producción (deliberado), **ilegible no abre en ningún entorno**, y con entradas restringe |
| El enlace del digest                   | ✅ **cerrado** (#863): llevaba un literal a la Web del alojamiento anterior — no una conexión con ese proveedor, sino **un enlace de producto** que se habría enviado a cada suscrito el día que el correo se encienda. Ahora sale de `APP_URL`, comprobado sobre el mensaje **renderizado** en HTML y texto plano, con trinquete acotado a las superficies de correo                                                                                                                                                     |
| El correo, ANTES de la credencial      | ✅ **la guarda, cerrada** (#862): `RESEND_API_KEY` era el único interruptor, y de las cinco superficies de correo **una la dispara un cron y va a cada cuenta con el digest activo**. Teclear una clave habría mandado el digest del lunes a toda la base de staging. Fuera de producción el correo lo abre ahora **`EMAIL_ALLOWLIST`**: con clave y lista vacía **no sale nada**, y el arranque lo dice                                                                                                                  |
| Decisión **B**, preparada              | ✅ **redactada para resolverse de una vez** (#862, piloto mínimo §8): audiencia y **tamaño** (tres personas, de una en una), entrada por el flujo normal, alcance **en lenguaje de producto**, duración (dos semanas por persona, tope de seis), seis señales de evaluación, ayuda, tres niveles de retirada, y **recomendación: sí**. Ejecutarla es añadir ids a una lista que ya existe                                                                                                                                 |
| El tramo hasta producción              | ✅ **desglosado** (#862, runbook §4.1): siete pendientes con qué falta, qué resultado los cierra, **quién** puede resolverlos y si impiden el piloto, producción o ninguno. Correo bloquea el piloto; nivel 4, aceptación visual, Sentry y lo editorial bloquean **producción**; B y Google, ninguno                                                                                                                                                                                                                      |
| Inicialización del avance              | ✅ **cerrada** (#857): la apertura de la sesión nativa era de dos pasos y se podía pisar con quien escribiera a la vez. Creación por `upsert` sobre la clave única + siembra por **comparar-y-fijar**; 6 regresiones con **dos conexiones** a PostgreSQL y 4 mutaciones                                                                                                                                                                                                                                                   |
| Lo que Eco comunica                    | ✅ **conciliado** (#859): Mi Plan y la puerta de Eco preguntan ahora a la **misma función**. Una cuenta FREE ve el consumo **de su día UTC**, su límite de 10, lo que queda y cuándo vuelve; el consumo del periodo se conserva como **estadística aparte**. Los límites **no cambiaron**                                                                                                                                                                                                                                 |
| El mensaje de agotar la cuota          | ✅ **por plan y por reloj** (#859): a PRO ya no se le recomienda el plan que tiene ni se le promete «mañana», y a nadie se le promete una contratación que el piloto no ofrece. En Quito dice **«hoy a las 19:00»**, que es cuando de verdad vuelve                                                                                                                                                                                                                                                                       |
| La zona de la tarjeta                  | ✅ **cerrada** (#861): Mi Plan es una página de **servidor**, así que la tarjeta contaba en la zona del contenedor. Medido en la ruta real con una cuenta en Quito: **«00:00» → «19:00»**, la misma hora que dice el mensaje de Eco, y el periodo **«1 nov – 1 dic» → «31 oct – 30 nov»**                                                                                                                                                                                                                                 |
| El verificador de manifiestos          | ✅ **su falso verde, cerrado** (#859) **y su lectura parcial, también** (#861): aceptaba un paquete **vacío** con `exit 0`, y después anunciaba como completa una comparación histórica a la que le faltaba un fichero. Inventario **declarado por identidad**, cuatro garantías separadas, y las **doce** lecturas requeridas                                                                                                                                                                                            |
| Conexiones de cliente                  | ✅ **retiradas** (#851): ni los MCP de Railway, ni el plugin de Vercel —37 skills, 3 agentes, 3 hooks—, ni la skill `use-railway`. Por proyecto, reversible, **sin tocar nada remoto**                                                                                                                                                                                                                                                                                                                                    |
| La pestaña del guía                    | ✅ **arreglada y servida** (#852): reconoce un recorrido propio en otro pin del capítulo, así que el historial no desaparece al cambiar la oferta publicada                                                                                                                                                                                                                                                                                                                                                               |
| Decisión **A**                         | ✅ **concedida, firmada, publicada y verificada** el 12-11. Las cinco en `PUBLISHED`                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| UAT de las cinco                       | ✅ **cerrada el 13-11**: MG02, MG03 y MG05 recorridas escena a escena, con MG01 y MG04 del 12-11. Matriz en [la UAT](docs/informes/uat-2026-11-13-microguias-c01.md)                                                                                                                                                                                                                                                                                                                                                      |
| Decisión **B**                         | ⬜ **sigue pendiente de ti**, ahora con la propuesta entera delante (§8 del piloto mínimo). Su alcance está medido en **cuatro dimensiones separadas**, y conviene no colapsarlas: la **API deja empezar** un recorrido de C02 sin Experience publicada; lo que B abre es **la pantalla de lo que C01 publica**                                                                                                                                                                                                           |
| Decisión **1** (sinopsis de EEC)       | ✅ **ejecutada el 13-11**: aplicada en staging con comparar-y-fijar y verificada por SHA en el fichero, la fila y la API                                                                                                                                                                                                                                                                                                                                                                                                  |
| Decisión **2** (nota de C01)           | ✅ **ejecutada el 13-11 como revisión `v1.1`, y SIN firmas nuevas** (#853). Las cinco actas de `v1.0` siguen válidas porque cada una valida contra **su** revisión declarada                                                                                                                                                                                                                                                                                                                                              |
| Receta de manifiestos                  | ✅ **corregida** (#857): regenerar los manifiestos de C01 es **histórico** y se rechaza con su motivo. Lo vigente es `verify-guide-manifests.mjs`, que comprueba el paquete sellado contra sus **propios** ficheros y nunca contra el manuscrito vivo                                                                                                                                                                                                                                                                     |
| Servido en staging                     | **sin cambios.** Web `0ae5db7d`, API `c19358a4`, worker `85ab7c86`, leídos del contenedor. Lo de esta tanda es documental (runbook, ficha), de móvil (que no se distribuye desde aquí) y un guion de operaciones que vive en la imagen de la API. Desplegar para cuadrar un SHA sigue sin ser motivo                                                                                                                                                                                                                      |
| Verificación de esta tanda             | ✅ **5 mutaciones, 5 muertas** (3 de la carrera de la biblioteca, 2 del criterio de entorno), y el guion comprobado **dentro de los dos contenedores** con su control positivo y el caso del entorno con adorno. Suites tocadas: móvil 229 (+3) y API 4475 (+5)                                                                                                                                                                                                                                                           |
| ¿Coinciden?                            | **No, y sigue siendo correcto.** Nada de esta tanda cambia lo que sirve ninguno de los tres                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Capítulo 1 de EEC                      | **187 bloques servidos**, encabezado «Referencias», nota editorial retirada, cero asteriscos, 22 entradas, 49 bloques con énfasis · **5 experiencias ofrecidas**, las cinco `startable`, 7/7/7/8/8 escenas · la legada archivada no reaparece                                                                                                                                                                                                                                                                             |
| Avance del lector en C01               | **conservado en el cambio de revisión** y ahora también **ante escrituras simultáneas**: las 9 sesiones que existían siguen con su porcentaje y su tiempo, las 2 completadas siguen completadas (`pct=0.1383` por HTTP), y lo que alguien guarde durante la inicialización ya no se sustituye por lo anterior                                                                                                                                                                                                             |
| Producción                             | **no existe como recurso.** Tres aplicaciones en el proyecto, las tres de staging                                                                                                                                                                                                                                                                                                                                                                                                                                         |

> **Lo que ya no está pendiente**, y conviene no volver a encargarlo: el
> archivado del piloto legado (11-11), la creación de los cinco borradores
> (11-11), la **firma** y la **publicación** de las cinco (12-11), su **UAT en
> pantalla** (12 y 13-11), la **aplicación de la sinopsis** y la **limpieza de
> las referencias de C01** (las dos el 13-11), y el **ensayo de inicio de C02**
> por la API. El árbol histórico de abajo describe cómo se llegó ahí; **esta
> tabla es el presente**.
>
> **Lo que sigue pendiente.** La decisión **B** —ya con su propuesta entera
> delante, §8 del piloto mínimo— y los insumos externos del §«Lo que pide una
> decisión tuya». **Del correo**, lo nuestro está hecho (#862) y lo que falta son
> los tres insumos; eso no lo cierra ningún código. La frase «ya casi no es
> trabajo técnico»
> que había aquí **se retira**: la revisión del 16-11 encontró un defecto
> funcional acotado en la inicialización del avance, y cerrarlo era trabajo
> técnico con criterio finito. Está cerrado en #857 — pero la lección es que
> «nada técnico pendiente» es una afirmación que conviene no hacer sobre un
> código que nadie ha mirado con esa pregunta. Las decisiones **1**
> y **2** se ejecutaron el 13-11, y la **2 no necesitó firmas nuevas**: una
> afirmación anterior de este mismo archivo decía que las pedía, y era falsa —
> `checkApprovals` construye lo que espera **desde el manifiesto que firmó cada
> acta**, no desde el fichero más reciente del capítulo, así que las cinco actas
> de `v1.0` siguen válidas con el canónico en `v1.1`. Lo que había que adaptar
> era el código que sí leía el fichero vivo, y se adaptó.
>
> **Y una corrección de la fila de B.** El 13-11 escribí que «sólo C01 se puede
> recorrer» como si fuera un límite del producto. Medido por HTTP el mismo día:
> `POST /api/guide/sessions` para `eec-c2-universal-no-significa-uniforme@1`
> devolvió **201**, con sesión `ACTIVE` real y contexto editorial derivado por el
> servidor, y un paso **completado** — aunque el capítulo 2 publique **cero**
> Experiences. No es un defecto: el libro mayor del guía es el catálogo **en
> código** y la Experience es la capa de presentación, así que `start` no
> consulta el registro del CMS. Lo que no se podía recorrer era **la pantalla**;
> la API sí. La sesión del ensayo se cerró por la vía normal (`CANCELLED`, con su
> paso conservado).

> **Un despliegue puede no venir de un commit.** Los tres de hoy se dispararon
> por cambios de **entorno** —abrir Círculos, abrir el modo guiado a QA—, no por
> código nuevo. Un artefacto cuyo SHA coincide con el de ayer puede estar
> ejecutando una configuración distinta, y el SHA no lo dice. Lo que lo dice es
> el entorno del contenedor, que es donde se comprobó.

> **Una trampa de verificación, para la próxima.** Tras desplegar, la tarjeta de
> notificaciones seguía mostrando el texto viejo aunque el contenedor ya servía el
> commit nuevo. No era el despliegue: era la **caché del enrutador de Next en el
> cliente**, que conserva el árbol de una ruta ya visitada. Con una navegación nueva
> aparece el texto correcto. Conviene no leer eso como «el despliegue no llegó» ni,
> peor, como «el arreglo no funciona».

> **El bloqueo del 04-11 está resuelto.** La tabla `personal_access_tokens` de
> Coolify estaba en cero filas: los tokens no caducaron, **se borraron**. Se
> emitieron dos nuevos el 2026-11-05 **sin tocar ninguna contraseña**, invocando
> el `User::createToken` de la propia aplicación desde un script que arranca
> Laravel dentro del contenedor.
>
> Dos cosas que cuestan una hora si no están escritas. La primera: el
> `createToken` de Coolify **sobrescribe** el de Sanctum y pide un cuarto
> argumento, `$teamId`; sin él muere en `session('currentTeam')->id`, que en CLI
> es nulo. La segunda: **`write` no implica `read`** — un token sólo de escritura
> responde 403 a cualquier GET, así que el de despliegue se acuñó
> `['read','write','deploy']`.
>
> **Comprobado por separado, que es lo que pedía el encargo:** consultar recursos
> ✅ · escribir variables de entorno ✅ (ocho escrituras, 201) · desplegar ✅ (el
> despliegue de Web de hoy). Los valores viven en
> `~/.config/syntavera/coolify-read.token` y `coolify-deploy.token`, con permisos
> 600, y no se imprimen en ningún sitio.
>
> **Lo que sigue cerrado:** los dos servidores MCP de Coolify de esta sesión se
> conectaron antes de acuñarlos y conservan el token muerto (401). Se arreglan
> reconectándolos desde `/mcp`; mientras tanto el camino por `curl` funciona.

**Son commits distintos y conviene no confundirlos.** El del repositorio dice
qué está integrado; el servido dice qué se está ejecutando. Y aquí hay una
precisión que la versión anterior de esta tabla se saltaba: **no existe «el
commit servido»** —hay uno por servicio, y pueden ir a tres alturas distintas
a la vez—. Igualarlos «para que cuadre el documento» no es motivo para
desplegar; un cambio funcional sí lo es, y por eso el 25-10 se desplegó
**sólo Web** y el 26-10 **sólo la API**.

| Servicio   | Artefacto                           | Por qué se conserva (o se desplegó)                                                                                                                                                                                                                                                                                   |
| ---------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API        | `aft7nt3p6wsormno2cejtavj:4fdde06a` | **desplegado el 10-11**, y hacía falta: #836 vive en la API, que es la que calcula `presentation`. Comprobado sobre la imagen servida: `ready=true`, `reason=ok`, **71/71**, `pending` y `failed` vacíos. Arrastra #831, #832, #828 y #827                                                                            |
| Web        | `wwsluxasxlko4yf3fliwmkek:8e6e2053` | **desplegado dos veces el 10-11**: la primera con #836, que destapó la regresión del cliente; la segunda con #840, que la arregla. Comprobado en pantalla: cinco «En preparación» deshabilitadas, `presentation: PREPARING` llegando del servidor, y «Completada» conservada en las cinco. Conserva #829, #816 y #818 |
| worker     | `hwxntaqogysfzgt1ehqq3ufl:f15c5c96` | **desplegado** el 07-11: construye con la misma receta que la API, así que el arreglo tenía que alcanzarlo                                                                                                                                                                                                            |
| PostgreSQL | `pgvector/pgvector:pg18@2ba9ca5f…`  | **fijada por digest**, y el pin hace trabajo real: la etiqueta flotante `pg18` ya apunta a otro digest. PG **18.6** · `vector 0.8.6` · 37 días sin reiniciar. Ver [capacidad](docs/operations/capacidad-y-postgresql.md)                                                                                              |

**Un despliegue de la API no se cierra con el verde de Coolify**, que puede
convivir con una migración que falló: lo cierra `ready=true` **con `pending` y
`failed` vacíos**. Comprobado así el 26-10 sobre el artefacto servido:
`ready=true`, `reason=ok`, 71/71, las dos listas vacías. Detalle del mecanismo
en [el runbook §4](docs/deploy/coolify-runbook.md).

> **Cronología de #805, corregida.** Se fusionó a las 19:17:35Z con **cuatro**
> comprobaciones todavía en vuelo, y **tres de ellas eran del disparador
> `pull_request`** (Build, Círculos, Test), no sólo duplicados de `push`
> —que fue una. Las catorce cerraron verdes después, así que el corte no se
> revierte, pero la descripción anterior minimizaba lo ocurrido. **Regla para
> las próximas integraciones:** esperar a que terminen las comprobaciones del
> HEAD final; si cambia el HEAD o la base, reevaluar la evidencia; y no tocar
> las puertas de CI para facilitar un merge.

#### Estado de cada frente

| Frente                                   | Estado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Saneamiento técnico de PR                | ✅ **cerrado** — catorce PR abiertos → cero                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Reparación del catálogo en staging       | ✅ **aplicada y convergente** — segunda planificación en 0 operaciones                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Reparación del texto de _EEC_ en staging | ✅ **aplicada y convergente** — 732 bloques, 0 pendientes, 0 deriva. Dos bloques **excluidos** esperan decisión editorial                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Revisión visual con sesión               | ✅ **las ocho combinaciones** (24-10) · ✅ **re-recorridas el 05-11** con el texto reparado · ✅ **18 pantallas en el orden en que una persona conoce el producto** (18-11) y **las diez decisiones cerradas** el 19-11, con capturas **antes y después** · ✅ **aceptación estética del conjunto dada el 09-12** (`46878ca5`, material del 24-11); lo medido antes era tipografía, contraste y qué dice cada pantalla                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Plataforma                               | ✅ **decidida, única y desconectada del cliente**: OVH con Coolify, en staging y en producción. Vercel y Railway **retiradas del plan operativo** el 05-11 y **retiradas de la configuración de cliente** el 13-11 (#851) — cuatro puertas cerradas por proyecto: los dos MCP de Railway, el plugin de Vercel con sus 37 skills, 3 agentes y 3 hooks, la skill `use-railway` y 33 pre-aprobaciones. No son destino de despliegue, de pruebas, de contingencia ni de retorno. Retirarlas **no borra nada**: ni proyectos, ni bases, ni dominios, ni `scripts/vercel-ignore-web.sh`, que es justo el que impide reconstrucciones                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Acceso operativo a Coolify               | ✅ **recuperado** el 05-11 sin tocar ninguna contraseña · consultar, configurar y desplegar comprobados **por separado** · ⚠️ los dos MCP de esta sesión siguen con el token muerto hasta reconectarlos desde `/mcp`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Despliegue por Coolify                   | ✅ **operativo** — los tres servicios desplegados hoy, de uno en uno: tres construcciones en paralelo tumban el demonio                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| La letra del cuerpo del lector           | ✅ **arreglada, integrada y SERVIDA** (#816) · comprobada sobre la versión servida en las **ocho** combinaciones: Contemporary → Newsreader, Renacimiento → Source Serif 4, cuerpo y títulos con la misma letra en las ocho, contraste 11,06–15,87                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| El copy del producto                     | ✅ **dieciocho frases corregidas y SERVIDAS** (#820), dos de ellas en pantallas de registro. Trinquete por mutación que cubre web, móvil, tipos compartidos y **las plantillas de correo de la API**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Un control deshabilitado                 | ✅ **arreglado, integrado y SERVIDO** (#829, 08-11) — **no había ninguna regla `:disabled` para `.btn`** en toda la hoja, así que un botón inactivo se pintaba idéntico a uno activo y con `cursor: pointer`, en cinco sitios (el de exportar tus datos entre ellos). Lo destapó la evidencia de pantalla. Verificado sobre el elemento real y después en la hoja compilada del contenedor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| El interlineado del lector               | ✅ **arreglado, integrado y SERVIDO** (#818). Lo destapó verificar la letra: el control movía la columna y las citas y los párrafos no. Comprobado sobre lo servido: ahora los tres se mueven juntos, 21,6 → 39,6 → 32,4 px                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Medios del lector                        | ❌ **sin material**: video 0 de 10 bloques con archivo, audio 0 filas. Los reproductores están construidos y con marcador honesto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Construcción de la API**               | ✅ **arreglada y verificada sobre la imagen terminada** (07-11, #826). La causa no era la caché de capas de Docker que dije el 06-11: era la de **Turbo**. `build` declara sus salidas como `dist/**`, pero `prisma generate` escribe fuera del paquete, así que Turbo no lo rastrea y ante un acierto de caché restaura `dist` sin volver a generar. **Reproducido en 64 ms** en local. Arreglo: `prisma:generate` como tarea propia con `cache: false`. Verificado en la configuración exacta que fallaba —construcción forzada con 21 capas en caché—: ayer daba 0 generaciones y una imagen que no arranca, hoy da 1 y una que sí                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| CI                                       | ✅ el fallo intermitente de la suite de PostgreSQL **está cerrado** (#813): lo causaba un `DROP DATABASE … WITH (FORCE)` sobre un pool que acababa de cerrarse                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| UAT                                      | ⚠️ **parcial**, con sus límites escritos en [la bitácora](docs/informes/uat-2026-10-23-cierre-staging.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| PostgreSQL y capacidad                   | ✅ **resueltos como trabajo técnico, no consultados** (07-11). La variante se conserva —`pgvector/pgvector:pg18` **fijada por digest**— y el pin resultó estar haciendo trabajo real: la etiqueta flotante ya divergió, así que sin él una caja nueva traería otra imagen. Medido en reposo, durante un recorrido (+40 KB, 65 filas, CPU de la API al **50,3 % de su única cuota**) y en concurrencia acotada (8 lectores → p50 194 ms). **El techo que se toca primero no es ningún recurso: es el límite de 60 peticiones por minuto** — el primer intento informó «65,8 lec/s» midiendo 429. El frente del **disco se aflojó solo**: vuelto a medir el 09-11 está al **56 %** con 43 GB libres (era 80 % y 20 GB). No lo podé yo —la caja aloja otros seis proyectos—, y lo que importaba sí se comprobó: **los candidatos de reversión siguen ahí**, 3 imágenes para la API, 4 para Web, 3 para el worker. Hay **plan de conservación y limpieza** por orden, de lo que se tira sin pensar a lo que no se toca nunca. [Detalle](docs/operations/capacidad-y-postgresql.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Aviso de respaldo ausente                | ✅ **detector instalado y verificado** (07-11) — guion + cron 06:10 UTC + registro, sólo lectura, con control positivo y negativo y **la cadena de cron ejecutada**. Antes no había aviso posible: `missing_backup_notification_days` está puesto, pero los **cinco canales** están desactivados y sin destino, y un aviso sin canal es un ajuste. **Corre solo desde entonces**: dos ejecuciones desatendidas comprobadas (08 y 09-11, las dos `OK`). La **ventana que comprueba de verdad** está ahora escrita: mira el día **anterior**, así que un respaldo que falla a las 05:00 se detecta a las **06:10 del día siguiente** — hasta **25 h 10 min**, y si la caja no arranca no se entera nadie, porque el detector vive dentro. ⚠️ Falta el **canal**, con tres opciones y una recomendada, y sólo falta el **destino autorizado**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Respaldo fuera del servidor              | ✅ **alcanzable Y restaurable** (06-11). El 05-11 sólo constaba que los objetos estaban subidos; faltaba lo que de verdad decide: **las credenciales del bucket vivían sólo dentro de Coolify, en la caja**, y cifradas con su `APP_KEY`, que vive ahí también — dos dependencias circulares, en el único escenario para el que existe el respaldo. Corregido: copia fuera del repositorio, y desde el Mac **sin pasar por el VPS** se listó el bucket (13 objetos), se bajó el último y `pg_restore` cerró en **rc=0, cero errores**, con el contenido contrastado contra 6 hechos conocidos. Falta el **29-10** en la serie: «diario y activo» es cierto, «todos los días» no                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Recuperar tras perder el servidor        | ✅ **RECUPERADA EN UNA CAJA NUEVA el 2026-12-09** (nivel 4, [bitácora](docs/informes/ensayo-nivel4-2026-12-09.md)): Coolify nuevo, la base restaurada del respaldo de R2 e idéntica por huella, API `ready` 71/71, acceso, capítulo, una entrada del Diario anterior al respaldo y el worker procesando hacia el sustituto local. _Antes de esa fecha:_ **restaurar la base está comprobado; recuperar la plataforma, NO** — y conviene no confundirlos, porque el 06-11 se comprobó lo primero y es fácil leerlo como lo segundo. Comprobado: alcanzar la copia sin el servidor, restaurarla (`rc=0`) y contrastar su contenido; más las **tres** claves destructivas a salvo fuera de la caja, verificadas por hash. **Sin comprobar:** que la aplicación responda en una caja nueva — provisionar host, instalar Coolify, recrear los tres recursos, restaurar y recorrer. Una base restaurada sin servicios no atiende a nadie. Lo que **sí dejó de ser un obstáculo** el 09-11 es la configuración: antes ningún fichero de entorno satisfacía a la vez a la puerta de aislamiento y a la validación de la app, así que el ensayo no podía ni arrancar. Ahora hay uno que arranca los dos procesos de verdad. **Falta la caja**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Aislamiento del ensayo de nivel 4        | ✅ **puerta que falla cerrado** (07-11). La lista anterior era necesaria y no suficiente: de los trece procesadores, **siete** salen de la caja y dos **borran objetos de R2** desde filas restauradas. ✅ **y ejecutable desde el 09-11**, que no es lo mismo: la puerta exigía las claves **vacías**, y el modelo, los embeddings, la transcripción y R2 están declarados **requeridos** — vaciarlos no arranca. Pedía a la vez una app aislada y una app que no existe. Hoy pregunta «¿puede esto alcanzar al proveedor?» y comprueba **19** condiciones, Redis incluido (las colas de BullMQ no se separan por entorno). Demostrado **arrancando los binarios**: API `ready=true` 71/71, worker con 12 colas, el borrado de R2 y la llamada al modelo **llegaron al sustituto local**, cero con destino al proveedor. ✅ **y la puerta autoriza en vez de descartar, desde el 09-11** (#835): eran **tres** negativos, no dos — además de los dos que la revisión reprodujo, una credencial real de formato no listado también aprobaba. Los destinos se autorizan contra un sustituto **declarado fuera del fichero comprobado**, el anfitrión se normaliza (un dominio del proveedor terminado en punto ya no pasa), los centinelas llevan marca declarada y la comprobación de Redis **no puede desvanecerse**. 43 pruebas, 5 mutaciones muertas. **Y el artefacto importa**: las dos costuras llegaron en #831, así que el worker que sirve staging hoy no vale para el ensayo — lo cual no obliga a redesplegarlo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Rollback a la imagen anterior            | ⚠️ **ensayo operativo HECHO** (2026-10-24) para la ventana de pagos. La limitación que apareció el 19-11 por la mañana —ninguna imagen de API conservada con la guarda de compras, porque `21f10095` ya no existe— **se cerró esa misma tarde**: el despliegue del frente de correo dejó **dos** (`dbce7e39` y `c19358a4`), con cero migraciones entre ellas, así que **la reversión de API que mantiene las compras cerradas es ejecutable hoy**. Inventario vigente y el criterio por SHA, en [runbook §3.0](docs/deploy/coolify-runbook.md). La reconciliación manual del residuo de pagos sigue **sin estrenar**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Modo guiado · las cinco de C01           | ✅ **PUBLICADAS, firmadas y recorridas en pantalla** — A ejecutada el 12-11 (actas `jq-2026`, `reseal` + `publish-guides`, 5 `PUBLISHED`), y la **UAT cerrada el 13-11**: las cinco escena a escena con sus **tres interacciones distintas** (`context_plausibility`, `sequence_ordering`, `signal_context_compare`), el salto al pasaje cayendo en tres destinos distintos (2 709 / 4 239 / 10 458 px) y el recuerdo activo **sin `correctOptionKey` en el payload**. Progreso conservado: 68 → 71 sesiones, 166 → 175 pasos, nada borrado · **Tres defectos encontrados y arreglados** (#846): la **nota de la apertura** no llegaba a pantalla —en los 83 manifiestos esa nota es la frase de cuidado de la microguía, «No necesitas recordar una experiencia difícil», aprobada, firmada, servida y nunca mostrada—; el **veredicto del recuerdo** era una rama inalcanzable (`scene-recall` → `scene-summary` en 365 ms, medido dos veces), así que el único panel calificado no devolvía nada; y «no está publicado» se reportaba como avería. 9 mutaciones, 9 muertas · **Alcance de B, medido**: `isAvailable` es una función pura de (modo, padrón, usuario) —sin libro, sin capítulo, sin plan—, así que **B no es «sólo C01»**; ~~la pestaña guiada aparece en 8 de los 10 capítulos y 7 de esas 8 no tienen nada publicado detrás~~ **(superado esa misma noche por #848: la pestaña sólo se ofrece donde hay algo publicado o un recorrido propio)**. El padrón **no** cruza la frontera editorial: la obra PRO retirada responde `available: false` incluso a un miembro del padrón · **Y una corrección del 13-11 por la noche, medida**: escribí «sólo C01 se puede recorrer» como si fuera un límite del producto, y es un límite de **la pantalla**. `POST /api/guide/sessions` para `eec-c2-universal-no-significa-uniforme@1` devolvió **201** con sesión `ACTIVE` real y un paso completado, aunque el capítulo 2 publique **cero** Experiences — porque el libro mayor del guía es el catálogo en código y la Experience es la capa de presentación, así que `start` no consulta el CMS. La sesión del ensayo se cerró por la vía normal (`CANCELLED`, su paso conservado). **Y la pestaña dejó de ofrecerse donde no hay nada detrás** (#848): verificado sobre la Web servida, C01 la conserva y los capítulos 3 y 10 ya no la muestran (20 s y 15 s de muestreo condicionado) · **abierta a personas reales** ❌ — es la decisión **B** |
| Círculos / Dúo                           | ✅ **habilitado** (06-11) **y recorrido con DOS partes** (07-11) — y son dos cosas distintas: lo primero es que la superficie responda, lo segundo que dos personas completen el intercambio. **33/33**: la contraparte inspecciona y **acepta ella misma** por la Web, los dos confirman, el acuerdo se propone y se confirma por ambos, el seguimiento se abre por reloj y **las dos decisiones lo cierran**, y la retirada da el desenlace que anuncia. El invariante medido está en la ventana intermedia: con uno confirmado y el otro no, **ninguno ve lo del otro** — y eso dejó de ser una ausencia que se aprobaba sola: exige lectura 200, el estado de la etapa y que lo del otro **ya exista** en ese instante (dos mutaciones ejecutadas). ⚠️ Pendiente **editorial**: el vínculo del Dúo cuelga de un pin retirado — propuesta de sucesión completa en la bitácora del 07-11. **Y un defecto corregido el 09-11**: con `pilot`, la misma invitada **sin sesión** abría la sala entera y **con sesión**, fuera del padrón, recibía «Círculos no está disponible todavía» — tener cuenta te dejaba peor que no tenerla. Arreglado acotado (la participación deja de consultar el padrón; **crear lo conserva**) **y comprobado sobre staging** con la API en `87a1192b`: la misma cuenta, con sesión y fuera del padrón, abre ahora la sala entera. **Y la continuidad del asiento, reproducida y cerrada el 09-11** (#837): mi propia atribución era **errónea** — escribí que volver tras cerrar sesión fallaba porque el asiento se pierde al salir, y `logoutAction` no toca `fv_circulo_guest`, que dura 30 días. El recorrido limpio —mismo navegador, misma identidad, misma sala, sin otra invitación ni retirada— pasa: aceptar, entrar, **cerrar sesión** (la sala sigue abriendo), volver a entrar, regresar. **No hay defecto.** La causa real, medida aparte: aceptar una **segunda** invitación sustituye la única cookie invitada. La limitación real es **una credencial de invitada por navegador, acotada a una actividad**; atar el asiento a la cuenta es otra decisión, no tomada                                                                                                                                                                                                                                                                                                                                               |
| Contenido editorial de C01               | ✅ **las dos decisiones ejecutadas el 13-11**, y la segunda **sin firmas nuevas**. Sinopsis: comparar-y-fijar, SHA verificado en fichero, fila y API, y vista en pantalla. Nota interna: el capítulo se reabrió como **`v1.1`** —encabezado «Referencias», la nota del gestor bibliográfico retirada, 21 entradas con su texto y su orden— y las cinco actas de `v1.0` **siguen válidas**, porque `checkApprovals` construye lo que espera desde el manifiesto que firmó cada acta. Aplicado en staging: 187 bloques, **exactamente dos** diferencias, 49 marcas de énfasis y cero asteriscos visibles. `v1.0/` queda congelado con sus 5 manifiestos y sus 5 actas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Tubería del manuscrito                   | ✅ **cerrado un hueco que nadie veía** (#849): el build entrega el énfasis dentro de `content` y la ingesta escribe lo que le dan, así que juntas **deshacían la reparación del 26-10** — 49 de los 188 bloques de C01. Con el paso nuevo, `normalize(build(canónico))` reproduce los 188 bloques publicados, content y meta idénticos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Avance de lectura · concurrencia         | ✅ **cerrado** (16-11, #857). La apertura de la sesión nativa era de dos pasos: comprobar «en blanco» y escribir tres consultas después, condicionando sólo por id — más un `create` suelto para la primera visita. Dos aperturas simultáneas dejaban a una persona sin capítulo (P2002) y una escritura intercalada quedaba sustituida por las cifras legadas. Hoy: `upsert` por la clave única y **comparar-y-fijar** para la siembra. La protección va sobre **los datos**, no sobre un cerrojo, porque los escritores reales son `upsert`s sueltos que nadie va a reescribir. **6 regresiones con dos conexiones a PostgreSQL · 4 mutaciones, 4 muertas.** Residuo declarado: el latido suma en memoria, así que puede tapar la semilla —la actividad se conserva, que es el invariante—                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Receta de manifiestos sellados           | ✅ **corregida y con su falso verde cerrado** (16-11, #857 y #859). `build-guide-manifests.mjs` comparaba el manuscrito **vivo** de C01 (v1.1) con el hash **sellado** (v1.0) y abortaba con un hash suelto: queda **histórica** y se rechaza con su motivo. Lo vigente es `verify-guide-manifests.mjs`, que el 16-11 **aceptaba un paquete vacío** —sólo un `SHA256SUMS.txt` sin líneas— con `exit 0` y «coincide con lo que se firmó», porque derivaba la cobertura de los ficheros que encontraba. Hoy el inventario es **declarado por identidad** (`manifestId` a `manifestId`, no por recuento) y el informe separa **cuatro garantías**: consistencia interna, correspondencia con las actas, verificación criptográfica —**nunca aquí**, la clave vive en el entorno— y **comparación histórica** contra un commit declarado (`2bee9db5`, #844). Cuatro controles negativos ejecutados y trinquete en `apps/api`. **El material firmado está intacto; el README sí cambió** — «cero cambios en `v1.0/`» era impreciso. **Y el 17-11 (#861) cerró el escalón que quedaba**: la comparación histórica declaraba su garantía mirando sólo los once ficheros del inventario, así que con `SHA256SUMS.txt` ilegible en el sello imprimía «✔ contra … · 11 ficheros» y cerraba con «IDÉNTICO». Las **doce** lecturas son requeridas; cualquiera que falte retira la garantía, nombra lo que no se pudo leer y cierra con `OK PARCIAL`, sin degradar lo que sí se comprobó                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Eco · cuota FREE                         | ✅ **comprobada sobre el artefacto servido** (16-11, #858): 10 pasan, el 11 recibe `ECO_QUOTA_EXCEEDED` sin llamar al modelo. Destapó un **mensaje falso**, arreglado ese mismo día, y una **cifra que no cuadraba** entre la puerta y Mi Plan. Esa segunda parte quedó **conciliada en #859**, y conviene decir que la presenté mal: no eran «dos cifras ciertas en su sitio» ni una decisión comercial, era una política y una **representación equivocada** de ella — el 20 nunca se aplicó. Los límites no cambiaron                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Eco · la hora que se muestra             | ✅ **una sola, en la zona de la persona** (17-11, #861). Mi Plan es una página de **servidor**: su tarjeta formateaba sin `timeZone`, así que contaba en la del contenedor. Reproducido en la ruta real con una cuenta declarada en Quito — «00:00» en la tarjeta, «19:00» en el mensaje de Eco, el mismo instante. Ahora las dos superficies derivan hora, día y palabra relativa de **la misma función** (`ecoResetParts`, en `@psico/types`), la palabra relativa se **calcula** —en Madrid el mismo reinicio es «mañana a la 01:00»— y sin zona declarada se cuenta en UTC **y se dice**. 7 mutaciones muertas; las pruebas valen bajo cualquier `TZ` del proceso                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Correo · la guarda de destinatarios      | ✅ **cerrada, y su agujero también** (17-11, #862 y **#863**). #862 puso el mecanismo: fuera de producción abre `EMAIL_ALLOWLIST` y no la clave, así que incorporar una credencial no puede activar el digest del lunes a toda la base de staging. #863 cerró lo que #862 tenía mal: una lista **ilegible** se confundía con una lista **ausente**, y en producción eso caía en `production-open` — un error al escribir una restricción permitía a cualquiera. Hoy son tres estados y el arranque dice el que sea. 10 mutaciones entre las dos tandas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Correo · los enlaces de los mensajes     | ✅ **al día** (17-11, #863): el digest llevaba un literal a la Web del alojamiento anterior, que se habría **enviado** a cada suscrito. Ahora sale de `APP_URL`, comprobado sobre el mensaje renderizado en HTML y texto plano, con trinquete acotado a las superficies de correo y control positivo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Correo · bandejas y dominio              | ✅ **montados el 19-11.** Dos buzones compartidos reales (`qa@` y `soporte@syntavera.dev`), gratis, con acceso de Jorge y la ida y vuelta comprobada. `feelverse.app` **verificado en Resend**, con sus cuatro registros publicados en Cloudflare **sin rozar** los MX ni el SPF del ápice. Credencial creada, sólo envío y limitada al dominio                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Correo · el recorrido de recuperación    | ✅ **CERRADO el 19-11.** Una persona que olvida su contraseña **la recupera**: mensaje recibido en la bandeja principal, enlace abierto, contraseña nueva y acceso con ella desde sesión limpia. Más el enlace usado rechazado (410) y la anterior rechazada (401, no 429). El worker comprobado aparte por exportación de datos. Los tres mensajes de la ejecución fueron a la **misma** dirección autorizada                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Cobros reales                            | ⏸️ **cerrados, y desde el 19-11 con MECANISMO, no sólo con una decisión**: `BILLING_PURCHASES` falla cerrada, la interfaz no ofrece contratar y las dos rutas de checkout contestan 503 antes de crear un cliente en el proveedor. Abrirlos vuelve a ser un acto deliberado de una variable, con sus seis condiciones intactas. **No se retiró ninguna credencial** para conseguirlo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

#### Webhooks ≠ D-ORD

Conviene separarlos, porque se agrupaban bajo la misma etiqueta y son cosas
distintas:

- **El arreglo técnico de los webhooks de Stripe está hecho**: reclamación
  antes de aplicar el efecto y sellado después, con la migración
  `20261023120000_dord_stripe_event_claim` aplicada, más los cuatro arreglos
  del proveedor (unicidad por forma del error, existencia de la persona antes
  de escribir, gana la suscripción más nueva con desempate estable).
- **Lo que sigue abierto bajo D-ORD es operativo y comercial**: el ensayo del
  rollback, las condiciones de apertura de cobros y las decisiones de precio.
  Ninguna se desbloquea por el arreglo técnico.

#### Lo que toca, en orden

1. ✅ **Ensayo operativo del rollback** — hecho el 2026-10-24 contra los dos
   artefactos reales sobre una base desechable restaurada del respaldo, con
   Stripe sustituido por un doble sin red. Las cinco situaciones quedaron
   observadas, incluido el residuo de la ventana. Cifras en
   [el runbook §3.1](docs/deploy/coolify-runbook.md).
2. ✅ **Revisión visual con sesión** — hecha el 2026-10-24: las **ocho**
   combinaciones de los dos estilos × cuatro ambientes, con los controles de
   la propia aplicación. **Corrección de un límite que yo había declarado mal:**
   dije que el control de credenciales impedía autenticarse en el navegador.
   La restricción existe, pero tiene excepción para la aplicación propia en un
   host de pruebas **con valores creados en la sesión** — y nunca hubo un
   rechazo observado de ninguna herramienta: lo di por hecho sin provocarlo.
   El mecanismo usado es el flujo normal: contraseña generada aquí, guardada en
   `~/.psico-ops` antes de crear nada, cuenta por `POST /api/auth/register`,
   acceso por el **formulario**. Ni tokens fabricados ni accesos privilegiados.

   **Lo que esa revisión acredita, y lo que no, tras la reparación del 26-10.**
   Se hizo sobre `725df576`, que es lo que Web **sigue** sirviendo, así que su
   veredicto sobre maquetación, contraste y sistema de color **se conserva
   entero**: ese código no cambió. Pero el **texto** del lector sí cambió
   después, y con él su apariencia: 732 bloques pasaron de mostrar asteriscos
   a mostrar negrita y cursiva de verdad. Eso se comprobó el 26-10 en **un
   capítulo y una combinación** (25 negritas, 24 cursivas). **No** es un
   recorrido nuevo de las ocho combinaciones sobre el texto reparado, y no
   conviene leerlo como tal.

3. ✅ **Recorrido funcional de Evolución** — hecho el 2026-10-24: una anotación
   mueve `marcasLectura` de 0 a 1, persiste al reconsultar, la otra cuenta no
   se mueve, y el mapa emocional **no** cambia. Sin defectos.
4. **Integraciones de staging, por recorrido, no en bloque.** `VAPID_*` (push
   web) ✅ **puesta el 05-11** en los tres recursos y activa — era la única que
   no dependía de una cuenta ajena. Siguen ausentes, y ninguna credencial
   autorizada suya existe en el almacén de ops (no se piden en texto ni se
   sacan de otro sitio): `RESEND_API_KEY` (correo del digest, de la exportación
   y **del restablecimiento de contraseña**) · `GOOGLE_CLIENT_ID` (acceso con
   Google) · `SENTRY_DSN` (traza de errores). Ninguna bloquea la lectura.

   **Y una que ya no es sólo un insumo:** `RESEND_API_KEY` arrastraba desde el
   07-11 una precondición —que ponerla no activara correos a otras cuentas— que
   hasta el 17-11 era una promesa de procedimiento. Ahora es **mecanismo**
   (#862): fuera de producción el correo lo abre `EMAIL_ALLOWLIST`, así que la
   clave y la bandeja autorizada entran juntas o no entra nada. Es la diferencia
   entre «acuérdate de dar de baja del digest a las cuentas reales» y «no puede
   salir».

5. ✅ **Piloto mínimo propuesto** — [docs/product/piloto-minimo.md](docs/product/piloto-minimo.md):
   un piloto de **lectura acompañada**, una obra, en staging, de una persona a
   la vez, con sus criterios de entrada, salida y suspensión y **seis
   decisiones** concretas esperando revisión. Es una propuesta, no una
   autorización. **Segunda versión (24-10):** Eco **entra** en el alcance —su
   camino normal quedó comprobado— y las decisiones bajan de seis a cinco.
6. ✅ **Eco, camino normal** — comprobado el 2026-10-24 con cuenta sintética.
   Acotado antes de gastar (`max_tokens` 1024, contexto topado en 5 trozos,
   hilo sin historia → cota ≤ $0,031 por llamada) y **observado** después en la
   propia fila: 407 entrada + 208 salida = **$0,0043**, una sola llamada, de un
   presupuesto de $1. El turno del usuario persiste cifrado y el de Eco en
   claro, conforme al ADR 0007 §C.
7. ✅ **Tres defectos que salieron de esos recorridos, los tres corregidos.**
   Eco se presentaba con el nombre anterior del producto —y ese nombre
   encabezaba **todos** los correos, el de restablecimiento incluido—
   corregido; Eco escribía Markdown que las dos burbujas pintan literal,
   corregido en el prompt, que cubre web y móvil; y el **autor de respaldo
   del audio del lector** (`"Psico Platform"` cuando el libro no tiene autor),
   corregido el 25-10 en #808 — pasa a `null`, que es como se dice «sin
   fuente». No era marca: atribuía el libro a la plataforma, y desde la
   reparación de autoría **sí disparaba**, porque _Familias ensambladas_
   quedó a propósito sin autor.

   Ese arreglo destapó uno peor que nadie había pedido buscar: la portada
   ponía ese mismo nombre como **firma** de los libros sin autoría («por X»),
   que es una afirmación más fuerte que un campo de audio. Los dos van ahora
   por `AUTHORSHIP_UNCONFIRMED` en `@psico/types`, con trinquete que recorre
   la API y exige `null`, cadena vacía, ese marcador o una excepción
   declarada.

8. ✅ **La tarjeta de exportación dejó de prometer lo que no puede cumplir**
   (26-10, #811). Leía **todo** 409 como «la estamos preparando», y de los
   dos códigos que manda el servidor uno significa lo contrario:
   `DATA_EXPORT_UNAVAILABLE` nunca va a descargarse. Peor, `NOT_READY` tampoco
   es siempre «espera» —el servidor lo devuelve para todo estado que no sea
   `READY`, y entre ellos está `FAILED`, que es terminal—, así que ahora se lee
   `details.status`. Un 409 sin código o desconocido tampoco se convierte en
   una promesa. Verificado contra el servidor real: el 409 llega con
   `code` **y** `details.status`, que es el campo del que depende la rama
   nueva. Y el párrafo del alcance ya no atribuye al cifrado una decisión
   nuestra: el mensaje que escribes a Eco viaja en claro para que el modelo
   responda (ADR 0007 §C), lo cifrado es su copia; el archivo no los lleva
   porque su alcance no los incluye.

9. ✅ **El texto de _EEC_ dejó de llevar Markdown dentro** (26-10, #814 + #815).
   El lector pintaba `**negrita**` y `*cursiva*` literales porque el texto
   ingerido los traía, y el contrato del repositorio es el contrario: el
   contenido es exactamente lo que se lee y el formato vive al lado, en
   `meta.inlineMarks`. **Aplicado sobre staging: 732 bloques**, convergido a
   **0** operaciones pendientes, **cero** deriva entre las dos
   representaciones (3385 bloques, 3385 versiones nativas), preimagen de
   353 KB extraída del contenedor con cobertura exacta y sin prosa. En
   pantalla, 25 negritas y 24 cursivas.

   Lo que costó más que el parser fue **no romper las marcas de nadie**. Un
   subrayado guarda desplazamientos UTF-16, así que borrar cuatro asteriscos
   mueve el texto bajo la selección; el plan traslada cada rango y, si no
   puede conservar sus palabras, **bloquea el bloque entero** en vez de
   arreglar el formato moviendo el subrayado de alguien. Dos frentes de
   concurrencia se reprodujeron antes de cerrarlos: una marca creada
   **después** de planificar era invisible porque la consulta usaba los
   identificadores del plan (ahora se consulta por ancla), y una edición entre
   la comprobación y la escritura se sobrescribía (ahora todo va por
   comparar-y-fijar, y `count !== 1` aborta).

   **La exclusión de lectores se acreditó, no se describió.** La versión
   anterior del runbook pedía «quince minutos sin actividad», que habla del
   pasado: una pestaña abierta conserva el texto viejo y puede escribir cuando
   quiera. Se usó la revocación de sesiones del ADR 0015 —subir
   `authRevision` rechaza todo token ya emitido en su siguiente petición— y un
   token capturado antes pasó de **200** a **401**. La bandera de
   mantenimiento de Coolify **no** servía: dejaría de servir, pero no impide
   que un cliente escriba al reabrir con el texto anterior ya cargado.

   **Dos bloques quedan fuera, por decisión editorial**: una cita con un
   backtick (ninguna marca del repositorio representa código en línea) y un
   `EXERCISE`. Los cuatro asteriscos que se ven en pantalla son los de esa
   cita. Las 288 viñetas `- ` siguen fuera de alcance. **Sin reingesta**: una
   reingesta destructiva mata los `blockId` de los que cuelgan las marcas.

   **Residuo honesto, que es un cambio de producto y no de esta herramienta:**
   `mark-anchor.ts` captura la cita del contenido **actual** en vez de validar
   la que afirma el cliente, así que un cliente con texto viejo podría crear
   una marca sobre otras palabras. El daño es la marca de esa persona, visible
   para ella, no el libro.

10. ✅ **El cuerpo del libro dejó de pintarse con Times** (04-11, #816). Lo
    encontró el recorrido de las ocho combinaciones sobre el texto reparado:
    **164 de 188 bloques** —párrafos, citas, pausas, ejercicios— usaban la serif
    por defecto del navegador, mientras los **24 encabezados** sí usaban
    Newsreader. El libro se leía con una letra distinta de la de sus propios
    títulos, y cambiar de estilo **no cambiaba la letra del texto**.

    No faltaba el token: `--fv-font-reader` existe en los dos estilos y resuelve
    distinto —Newsreader en Contemporary, Source Serif 4 en Renacimiento, medido
    con una sonda dentro del subárbol del lector—, y la hoja ya traía
    `.reader-prose` para aplicarlo. La regla estaba **muerta por los dos lados**:
    ningún elemento llevaba la clase, y el lector la habría pisado igual con un
    estilo **en línea** genérico, que gana siempre. La muestra del selector de
    tipografía mentía por lo mismo: previsualizaba Times y entregaba Newsreader.

    Trinquete de cuatro mitades **verificado por mutación**: volver a la genérica
    en el lector mata 1, retirar la clase mata 1, volver a la genérica en la
    muestra mata 2, y hacer que el token valga lo mismo en los dos estilos mata 1.
    **Desplegado y comprobado sobre lo servido** el 05-11, en las ocho
    combinaciones.

11. ✅ **Push web, de la clave al servicio** (04-11 → 05-11). Las claves VAPID se
    generaron el 04-11 con permisos 600 en el almacén de ops; de las cuatro
    integraciones ausentes era la única que **no depende de una cuenta ajena**.
    El 05-11, recuperado el acceso, se escribieron en los tres recursos y se
    desplegó para activarlas. Los valores no aparecen en ningún mensaje, documento
    ni registro: lo que se comprueba es que la clave **está puesta**, nunca qué
    dice.

12. ✅ **La recuperación del Diario, recorrida de extremo a extremo** (04-11).
    Era la fila de más riesgo de toda la matriz: la frase de palabras es la
    **única** vía de recuperación de un diario cifrado —el ADR 0007 no contempla
    otra y el servidor no puede ayudar porque nunca tiene la clave—, y hasta hoy
    sólo estaba cubierta por pruebas unitarias del paquete, que responden «la
    matemática cierra», no «una persona recupera su diario contra el servidor
    real».

    Ocho pasos contra `api-staging`: cifrar, guardar, **borrar de memoria la
    clave derivada de la contraseña**, recuperar la maestra sólo desde la frase,
    leer del servidor y descifrar el texto **exacto**. Con control negativo —otra
    frase no abre la entrada—, sin el cual el recorrido no probaría nada. La
    entrada de prueba se retiró. Detalle en
    [la bitácora](docs/informes/uat-2026-11-04-recuperacion-diario.md).

    **Y dos cosas que este propio archivo dice mal**, que conviene corregir aquí
    para que el próximo no tropiece: la frase es de **12** palabras, no de 24,
    porque la clave maestra mide **16 bytes** por diseño (`MASTER_KEY_LEN = 16`,
    `MASTER_KEY_VERSION = 2`); el log de las sesiones 22 y 23 describe el diseño
    anterior de 32 bytes y 24 palabras. **Manda el código.**

13. ✅ **Acceso operativo a Coolify, recuperado sin tocar ninguna contraseña**
    (05-11). Se descartó el `root:reset-password` que trae Coolify precisamente
    porque cambiaría tu credencial; en su lugar se acuñaron dos tokens desde el
    `createToken` de la propia aplicación. **Comprobado por separado**, que es lo
    que distingue un acceso real de uno que sólo parece bastar: consultar recursos,
    escribir variables y desplegar son tres permisos distintos, y un token que sólo
    despliega no sirve para configurar. Detalle y trampas, en el corte de arriba.

14. ✅ **La letra del lector, comprobada sobre la versión servida** (05-11), en las
    ocho combinaciones de estilo × ambiente y sobre el texto reparado: Contemporary
    entrega Newsreader y Renacimiento Source Serif 4, **cuerpo y títulos con la
    misma letra en las ocho**, 157 párrafos, 25 negritas y 24 cursivas estables, y
    los cuatro asteriscos de la cita excluida —los esperados—. Contraste 11,06 a
    15,87 sobre fondo. La muestra del selector ya entrega lo que previsualiza.

15. ⚠️ **Y verificando eso apareció un defecto hermano**: el control de
    **interlineado** movía el contenedor y las citas (21,6 → 39,6 px entre los
    extremos) mientras los párrafos se quedaban clavados en 30,6, porque el párrafo
    llevaba un `leading-[1.7]` propio que gana a la herencia. Misma familia que el
    de la letra. Arreglado en
    [#818](https://github.com/georgenton/psico-platform/pull/818) con trinquete
    verificado por mutación. **Desplegado y comprobado sobre lo servido** el
    05-11: los tres se mueven juntos, 21,6 → 39,6 → 32,4 px.

16. ✅ **La excepción móvil a las plataformas retiradas, cerrada** (06-11, #823).
    Cubría staging y producción y dejaba fuera **desarrollo**, con una prueba que
    conservaba la excepción a propósito. Esa razón caducó al retirarlas del plan:
    un host que ya no recibe código **parece sano** mientras ejercita un producto
    tres semanas por detrás.

17. ✅ **Círculos funciona en OVH/Coolify** (06-11). El entorno alojado anterior
    existía para una sola pregunta —qué hace el producto cuando navegador, Web y
    API están de verdad separados por una red— y **eso ya lo satisface la
    instalación actual**: no había que reconstruir nada, sino configurar lo que
    hay. Detalle, incluida la incoherencia editorial que queda, en
    [la bitácora](docs/informes/uat-2026-11-06-circulos-y-recuperacion.md).

18. ✅ **El cimiento de la recuperación, comprobado — y un defecto grave
    corregido** (06-11). Las credenciales del respaldo vivían **sólo dentro de
    Coolify, en la caja**, cifradas con su `APP_KEY`, que vive ahí también: en el
    único escenario para el que existe un respaldo fuera del servidor no había
    forma de alcanzarlo. Hay copia fuera, y desde el Mac se listó el bucket, se
    bajó la última copia y `pg_restore` cerró en **rc=0**.

19. ✅ **El correo, preparado para cuando llegue la clave** (06-11, #824). El
    remitente por defecto reclamaba un dominio que no es del producto, y Resend
    lo habría rechazado: la primera prueba de una clave nueva habría fallado por
    eso y habría parecido una clave mala.

20. ✅ **El bloqueo de la construcción, cerrado — y mi diagnóstico del 06-11
    era equivocado** (07-11, #826). Dije que la causa era la caché de capas de
    Docker y que una capa envenenada la perpetuaba. Era la caché de **Turbo**:
    `build` declara sus salidas como `dist/**`, y `prisma generate` escribe
    fuera del paquete, así que Turbo no lo rastrea y ante un acierto restaura
    `dist` sin volver a generar. **Reproducido en 64 ms** en local, que es lo
    que convierte una explicación en una causa.

    De paso, dos frases que se parecen demasiado y no significan lo mismo:
    `force=true` **fuerza la construcción** pero no desactiva la caché, y un
    redespliegue del mismo commit **se salta la construcción entera** («Build
    step skipped»), así que no sirve para probar una.

    Verificado en la configuración exacta que fallaba: construcción forzada con
    **21 capas en caché** — ayer, 0 generaciones y una imagen que no arranca;
    hoy, 1 y una que sí. El worker se desplegó también, porque construye con la
    misma receta.

21. ✅ **Las cinco microguías de C01, recorridas por HTTP** (07-11): **31/31**
    en la pasada final, con control negativo. Pero **mi lectura editorial
    estaba mal y la revisión independiente la corrigió**, así que conviene
    dejarla bien:
    - **`A = APPROVE` no es una aprobación**: la fuente editorial de Notion lo
      presenta como **recomendación** («publicar APPROVE, encender el flag
      HOLD») y en la misma fecha dice, con todas las letras, que «**NO se
      autoriza todavía publicar las cinco Experiences**». La referencia del
      2026-09-03 autoriza **implementar**, que es otra cosa.
    - **Confundí dos campos del manifiesto.** `status: DRAFT` sí describe el
      artefacto de entrada; `publishAllowed: false` **no**: según el
      [ADR 0027](docs/adr/0027-control-de-publicacion-de-una-experiencia.md) es
      la barrera que consulta `publish`, que responde
      **409 `EXPERIENCE_NOT_APPROVED`**. Es una autorización, no una etiqueta.
    - **Y en OVH las cinco Experiences no están en DRAFT: están AUSENTES.**
      `ChapterExperienceVersion` tiene **0 filas** en total, comprobado en sólo
      lectura. El recorrido funciona porque el modo guiado resuelve del
      catálogo **en código**, no de una fila de Experience — y eso es lo que
      explica que se pudiera recorrer sin que exista ninguna.

    **Conviene que esto quede dicho:** el 06-11 encendí ese interruptor sin
    haber encontrado ese documento. El despliegue que lo traía falló, así que
    durante ese día lo que corría no lo tenía. Hoy está encendido con la
    audiencia reducida a **una cuenta sintética**, y el control negativo
    demuestra que una cuenta ordinaria recibe `503`. La sustancia del HOLD se
    sostiene; el interruptor que nombra, no. B sigue pendiente para cualquier
    audiencia que no sea QA.

22. ✅ **El Dúo, con dos partes** (07-11): **33/33**. La contraparte inspecciona
    y **acepta ella misma**, los dos confirman, el acuerdo se confirma por
    ambos, el seguimiento se abre **por reloj** —con la válvula que el propio
    barrido declara, sin tocar ningún reloj— y las dos decisiones lo cierran.

23. ✅ **Dos defectos en mis propios instrumentos, los dos del mismo tipo**
    (07-11). Los encontró la revisión independiente, y no son menores: eran las
    dos comprobaciones que más pesan de los dos recorridos, y las dos se
    aprobaban sin medir nada.
    - **El control negativo del guía**: si la cuenta de fuera no podía entrar
      —el cupo es de cinco accesos por cuarto de hora—, el guion lo anotaba
      como `· omitido:` y **la última línea seguía diciendo ✔**. Una ejecución
      sin su control negativo se leía igual que una con él. De ahí salía, por
      cierto, el **28/28** que la bitácora traía escrito: no era un desliz de
      transcripción, era el número que imprime el instrumento cuando esa
      comprobación falta. Reproducido a propósito antes de arreglarlo: hoy el
      mismo caso da `⊘ INCOMPLETO — 28/28` y código 1.
    - **La ventana de privacidad del Dúo**: afirmaba una **ausencia**
      («no contiene lo del otro»), y un 401, un 404 y un 500 también carecen de
      lo del otro. Ahora exige primero lectura 200, el estado de la etapa, y
      que **lo del otro exista** en ese instante — la tercera es la que separa
      una barrera de una carrera.

    Y un tercero que salió de arreglar el primero: **un 429 del cupo de órdenes
    del guía se contaba como ✗ contra el producto**, que es el mismo error
    —confundir el arnés con lo medido— cometido dos columnas más allá. Ahora hay
    tres desenlaces por microguía: recorrida, **impedida** e incompleta.

    Cinco mutaciones ejecutadas, cada una mata lo suyo. Y los dos recorridos
    re-ejecutados contra staging con los instrumentos estrictos: **31/31** y
    **33/33**, los dos con código 0. Detalle en §2.4 y §3.4 de la bitácora.

24. ✅ **PostgreSQL y capacidad, resueltos midiendo** (07-11). La revisión pedía
    que no te pasara ni la elección de versión ni las cifras, y no hacía falta:
    la variante que ya corre resultó ser la correcta **y estar bien fijada** —
    `pgvector/pgvector:pg18` por digest—. Lo que no se sabía hasta comprobarlo
    es que ese pin **hace trabajo real**: la etiqueta flotante `pg18` apunta hoy
    a otro digest, así que con la etiqueta a secas una caja nueva del nivel 4
    traería una imagen distinta de la que lleva 37 días sirviendo estos datos.
    El digest fijado sigue siendo pullable (200), lo cual cierra esa pieza del
    nivel 4 — con un supuesto fechado: Docker Hub no promete retención
    indefinida, y copiar la imagen a un registro propio queda pendiente.

    **Lo medido**, en reposo y en movimiento: 23 MB de base y 12 192 filas para
    once cuentas, de las que el 27 % es el libro; 846 MiB de los 4 GiB
    declarados; un recorrido guiado completo cuesta **+40 KB, 65 filas y 5,46 s**
    y pone la CPU de la API al **50,3 % de su única cuota**, que es el único
    margen estrecho de toda la medición; ocho lectores concurrentes del capítulo
    real dan p50 **194 ms** con la carga del host en 0,89 de 6 núcleos.

    **Y un error de medición que conviene no repetir.** El primer escenario
    informó «65,8 lecturas por segundo» a concurrencia 16. Era falso: 57 de 64
    respuestas no eran 200. Repetido con los códigos a la vista, resultó que
    **el techo que se alcanza primero no es ningún recurso de la caja, es el
    límite de 60 peticiones por minuto** — a concurrencia 16, las 64 en 429. Un
    escenario lanzado desde una sola cuenta mide el limitador, no la capacidad.

    **El único frente tenso es el disco**: 80 %, 20 GB libres, y 25,9 GB
    reclamables que son **los candidatos de reversión del runbook**. Podarlos
    liberaría espacio y destruiría la capacidad de volver atrás, así que no se
    podó nada: es un hallazgo para decidir con el runbook delante.

25. ✅ **El aviso del respaldo, y el ensayo que podía dañar lo vivo** (07-11).
    Dos piezas del nivel 4, las dos encontradas por la revisión y las dos peores
    de lo que parecían.

    **Nadie recibió aviso del hueco del 29-10 porque no había por dónde.**
    `missing_backup_notification_days` está puesto a 2 —Coolify sí calcula que
    falta—, pero los **cinco** canales están desactivados y sin destino. Un
    aviso sin canal no es un aviso: es un ajuste. Abrir uno necesita una
    dirección autorizada, así que **no se configuró ninguno**; inventar un
    destino sería peor que no tenerlo.

    **Y el detector tenía tres defectos**, el gordo: no filtraba por la base de
    FeelVerse, y hay **nueve** programaciones de respaldo en esta caja. Conviene
    no agravarlo: medido, ninguna ejecución ajena cae en la ventana de las
    05:00, así que daba la respuesta correcta **por accidente** — su ventana
    aislaba a FeelVerse sin pretenderlo, y el primer proyecto que programara un
    respaldo a esa hora la habría satisfecho en silencio. De paso quedó
    corregida una conversión que el runbook tenía **al revés**: Coolify evalúa
    el cron en `America/Guayaquil`, así que `0 0 * * *` es medianoche de Ecuador
    = **05:00 UTC**, no «00:00 UTC».

    **Ahora está instalado, no sólo escrito**, que era la distinción que pedía
    la revisión: `/usr/local/bin/feelverse-backup-check.sh` + cron diario a las
    06:10 UTC + registro, con copia en el repositorio y el mismo sha256. Sólo
    lectura comprobada (un `CREATE TABLE` por esa vía responde «cannot execute
    … in a read-only transaction»), con control positivo (ayer → OK) y negativo
    (29-10 → FALTA), y **la cadena entera ejecutada**: se añadió una línea
    temporal, cron la disparó a las 19:15:01 y dejó su línea. Registra
    **siempre**, también cuando todo va bien, porque un detector que sólo habla
    al fallar no se distingue de uno que dejó de correr — que es exactamente
    cómo pasó inadvertido el hueco. La prueba en seco atrapó un fallo que
    habría gritado FALTA **todos los días**: `psql -tAc` devolvía
    `BEGIN1ROLLBACK` como recuento.

    **El ensayo, aislado de verdad.** La lista anterior —vaciar Resend y VAPID,
    rollouts en `off`— era necesaria y **no suficiente**. Enumerados los trece
    procesadores, **siete** salen de la caja, y los dos peores no estaban:
    `account-deletion` y `data-export-retention` **borran objetos de R2**, y
    leído en el código, la retención calcula la clave desde **las filas
    restauradas** y borra en **el bucket que diga el entorno**. El borrado de
    filas queda contenido —opera sobre la copia—; R2, el correo, el push y el
    modelo no, porque no son copias de nada.

    Hay puerta que **falla cerrado** (`scripts/rehearsal-isolation-check.mjs`,
    9 comprobaciones) y trinquete de 16 pruebas que **sigue un salto** a los
    servicios inyectados — hacía falta: `weekly-summary` no menciona el modelo,
    llama a `PatronesService`, y mirar sólo `processors/` daba tres familias de
    cuatro, perdiendo justo **la que se factura**. Verificado por mutación: un
    procesador que llame a Stripe rompe la prueba, y quitar una guarda también.

26. ✅ **Dos correcciones de contenido** (07-11): la tarjeta de C05 ya no
    muestra los asteriscos del manuscrito —arreglado en el guion de ingesta y en
    la fila servida, sobre las dos representaciones, con preimagen y
    comparar-y-fijar—; y la nota interna de C01 quedó **contrastada contra el
    canónico**: está en él, bajo «Referencias **de trabajo**», con el SHA
    intacto, y con **cero** referencias hoy. No se tocó: retirarla es un acto
    editorial sobre un canónico bloqueado.

27. ✅ **El ensayo de recuperación dejó de pedir una configuración imposible**
    (09-11, [#831](https://github.com/georgenton/psico-platform/pull/831)). La
    puerta exigía las claves **vacías**, y el modelo, los embeddings, la
    transcripción y R2 están declarados **requeridos**: vaciarlos no arranca.
    Pedía a la vez una app aislada y una app que no existe. Y tenía una segunda
    mitad peor: comprobaba el **nombre del bucket** cuando el destino sale de
    `R2_ACCOUNT_ID`, así que copiar la cuenta de staging renombrando el bucket
    **pasaba** y mandaba el borrado a la cuenta viva.

    La pregunta correcta no es «¿está apagada?» sino **«¿puede esto alcanzar al
    proveedor?»**. Demostrado **arrancando los binarios** contra base y Redis
    desechables: el borrado de R2 y la llamada al modelo **llegaron a un
    sustituto local**, con la clave del objeto y el cuerpo del mensaje — que es
    lo que distingue «no salió» de «nunca se hizo».

    Y dos defectos de la aplicación que sólo aparecen arrancándola: una variable
    opcional **vaciada** impedía arrancar (`SENTRY_DSN=` → «Invalid URL», y la
    cadena vacía es cómo Coolify guarda una variable borrada), y
    `OPENAI_API_KEY` es requerida por `superRefine` sin estar en el bloque
    `.min(1)`, así que es fácil de olvidar — se olvidó.

28. ✅ **Tener cuenta te dejaba peor que no tenerla, en Círculos** (09-11,
    [#832](https://github.com/georgenton/psico-platform/pull/832)). Medido en
    pantalla con dos navegadores: la misma invitada, al mismo Dúo, **sin sesión**
    abría la sala entera y **con sesión**, fuera del padrón, recibía «Círculos no
    está disponible todavía». La superficie de invitadas ya está abierta bajo
    `pilot` a propósito —«negarla haría que un miembro del padrón no pudiera
    invitar a nadie»— y ese argumento no se había aplicado a la invitada que
    además tiene cuenta, que en un piloto real son casi todas. Arreglo acotado:
    la participación deja de consultar el padrón, **crear lo conserva**.
    Comprobado sobre staging tras desplegar la API a `87a1192b`: la misma
    cuenta abre ahora la sala entera, y que estaba con sesión se acreditó por
    la redirección a `/onboarding` en vez de `/login`.

    **Y el residuo que dejé escrito era una explicación equivocada** (10-11).
    Dije que volver tras cerrar sesión fallaba porque el asiento de invitada
    «se pierde al salir». El código ya lo desmentía —la salida borra `access`,
    `refresh` y el envoltorio del diario, no `fv_circulo_guest`, que dura 30
    días— y la reproducción limpia de los cinco pasos **pasa entera**: tras
    cerrar sesión la sala sigue abriendo. Lo que vi venía de dos factores que
    introduje yo entre salir y volver: acepté una **segunda invitación** en el
    mismo navegador y roté la contraseña. La sustitución está reproducida
    aparte, con el mismo mensaje. Queda escrita la limitación real: **una
    credencial de invitada por navegador**, acotada a una actividad.

29. ⚠️ **El guía en pantalla: la lista sí, la interacción no** (09-11). Las cinco
    microguías aparecen numeradas, con duración y estado; pulsar «Revisar»
    responde «No pudimos preparar el recorrido». La causa, medida: las cinco no
    tienen **definición de Experience en ningún sitio**, y el panel se niega a
    propósito a pintar una portada cuyo pasaje no puede mostrar. **Es la decisión
    A con su consecuencia visible**, y no se forzó por otra vía. Corrige la
    matriz: «pantalla comprobada» era cierto de la lista y falso de la
    interacción.

30. ✅ **#836 necesitaba API y Web, y desplegar las dos destapó una regresión que
    embarcó** (10-11, #840). Mi propuesta anterior —«desplegar sólo Web»— era
    equivocada: la API es la que calcula `presentation` y la Web sólo cambia la
    acción si lo recibe. Desplegadas las dos, la API quedó bien —`PREPARING` para
    las cinco microguías, `PLAYABLE` para el piloto legado, medido sobre la imagen
    servida— y la pantalla quedó **peor de lo que estaba**.

    **La causa, medida y no deducida.** El cliente valida la respuesta con
    `onlyKeys`, que exige coincidencia **exacta**: una clave desconocida rechaza el
    **lote completo**. Leído del fiber en pantalla:
    `experienceStates {status:"error"}`, `routeVerdicts []`, `routePresentations []`,
    y los cinco controles en «No disponible ahora» — que es la etiqueta de
    `unknown`, el estado de «no se pudo preguntar». **El radio es peor que el defecto
    que #836 arreglaba**: cae toda tarjeta de todo capítulo, incluido un «Continuar»
    a mitad de recorrido.

    **Por qué el CI lo dejó pasar:** el trinquete del contrato comprobaba que cada
    campo esperado **estuviera** en el `onlyKeys` del cliente, y nunca lo contrario.
    Ahora exige igualdad en los dos sentidos, y está **verificado por mutación**:
    devolver el cliente al estado de #836 lo rompe.

    **Y el campo no tenía ninguna prueba en el servidor.** `guide-card-presentation.spec.ts`
    fija las cinco decisiones, y la que más pesa es que **un `DRAFT` no vuelve
    `PLAYABLE`**: publicar sigue siendo la frontera, porque la vista previa es un
    camino ADMIN y aceptar borradores en la resolución del lector abriría el borrador
    privado de un editor a cualquiera. Cuatro mutaciones, cuatro muertas — y la
    cuarta destapó un hueco de mi propia prueba (con la versión 1 en el pin, fijarla
    a 1 era invisible; usa la 2).

    **Cerrado en pantalla sobre lo servido:** cinco «En preparación», `disabled`,
    `cursor: not-allowed`, `presentation: PREPARING` llegando del servidor, cinco
    «Completada» conservadas, y pulsar el control **no produce nada** — ni el
    «No pudimos preparar el recorrido» ni cambio de estado. El error evitable ya no
    está.

    **Una trampa que conviene no repetir:** `generate:check` en local pasó y el CI
    falló. El comprobador local compara contra el `openapi.json` **commiteado**; el
    CI borra ese fichero, arranca la API para emitir uno fresco y entonces compara.
    El verde local no dice nada sobre el documento que produce el código de hoy.

31. ✅ **#839 cerró su CI, y los cuatro fallos no eran del candidato** (11-11,
    HEAD `4bacc8e6`, **15/15 en verde**). Eran pruebas que tomaban su ejemplo de
    «una definición embarcada y **publicada** que reserva una guía» del catálogo de
    **producción** — así que archivar el piloto, que es lo que el candidato
    propone, las dejaba comprobando **cero** sin que nada del puente hubiera
    cambiado. Una prueba que se vuelve vacua con una decisión editorial no estaba
    midiendo el puente: estaba midiendo el catálogo.

    **Lo que se conserva, que es el punto.** El caso publicado se **declara** en
    `experience-code-owned.testing.ts` —no es un doble: la definición es la real,
    su `guidePin` es el real y `guideFor` es el resolutor de producción, así que
    los objetivos se resuelven con las mismas tablas y los mismos modos de fallo—.
    Identidad, lectura consistente y colisión siguen ejercitándose contra un caso
    publicado que de verdad reserva. El **efecto del archivado** se comprueba
    aparte y contra el catálogo de producción, con dos pruebas nuevas. Y la de
    disponibilidad se **partió en tres** en vez de cambiarse de valor: el menú
    conserva su `toEqual` de seis guías, el invariante va con el catálogo
    declarado, y la oferta del piloto archivado es su propia prueba.

    **Cinco mutaciones, cada una mata lo suyo:** publicar lo archivado → sólo las
    dos nuevas; colocar por número de capítulo → los cuatro invariantes
    originales; retirar la colisión → sólo la de colisión; leer el plan antes de
    la llave global → los dos trinquetes de orden de bloqueo; resolver la colisión
    por capítulo → el de identidad.

    **Dos defectos de producción que esto destapó.** `codeOwnedCollisions` no
    aceptaba catálogo mientras su llamante sí, de modo que un llamante que
    declaraba el suyo veía cómo una de las dos comprobaciones leía el de
    producción **en silencio**. Y tres trinquetes de
    `experience-binding-protocol.spec.ts` se rompían por **literalidad**: buscaban
    `planReservations(tx)` con el paréntesis cerrado, así que añadir un segundo
    argumento dejaba el orden de bloqueo sin vigilar. Ahora se anclan en el cliente
    que reciben, que es donde vive la garantía.

    **Y un falso verde propio, que conviene no repetir:** di por bueno un «control
    final» cuyo exit 0 venía del `grep` del final de la tubería, no de la suite —
    que en realidad se había negado por falta de `PG_LOCKS_ADMIN_URL`. El control
    de verdad da **1431 pasadas · 5 saltadas**, y lo da con la variable puesta.

32. ✅ **Las cinco microguías, legibles como experiencias** (11-11). El paquete que
    había daba **contadores** —«7 escenas», «APPROVE»—, no el texto. Ahora hay uno
    con las **37 escenas** palabra por palabra, las cinco prácticas con sus
    opciones y cada recuerdo activo con sus tres opciones, su respuesta y sus dos
    devoluciones: `docs/product/microguias-c01-contenido-para-revision.md`, y la
    misma cosa en Notion como hija de FV-47.

    Ensamblado de dos fuentes del repositorio, unidas igual que las une el
    `preview-report`: los manifiestos aportan las escenas y el catálogo de ingesta
    la interacción y la pregunta. **Sin base de datos a propósito** — el contenido
    es idéntico y así no depende de un entorno temporal, que es exactamente lo que
    le pasó a la evidencia del 10-11.

    Tres defectos del propio ensamblado, corregidos antes de entregarlo: `body` es
    una **lista** de párrafos y se trataba como cadena; la pregunta del recuerdo
    vive en `content`, no en `interaction`, así que las cinco salían sin opciones
    ni respuesta; y el renderizador sólo conocía la forma de **una** de las cinco
    prácticas, de modo que cuatro acabaron con su contenido plegado en un bloque
    JSON — que es peor que un contador, porque parece que está y no se lee.

33. ✅ **Tres frases corregidas donde estaban** (11-11), no rectificadas más abajo:
    - **«las ve sólo QA» era falsa**, y estaba en tres sitios. Lo que sí es
      cierto: `discovery` devuelve las definiciones publicadas **con sus
      escenas** a cualquier sesión, así que **publicar expone el texto por la
      API autenticada** y B no lo impide. **Mi primera corrección se pasó**, y
      quedó rectificada el mismo día — ver el punto 35.
    - **La vista previa no espera a la publicación**: `getDraftPublicView` no
      exige `PUBLISHED`, exige ADMIN. Revisar el contenido es **anterior** a A.
    - **Ejercicio retirado ≠ Experience archivada**: las fuentes de las cinco
      existen y **no** están retiradas; la única entrada retirada del catálogo es
      el par del piloto V1; y lo archivado en Parejas es su Experience.

34. ✅ **La secuencia operativa, con sus siete pasos** (11-11, §7 del candidato).
    Se retira «publicar primero y archivar después» como ejecutable: `create-drafts`
    está bloqueado —es la razón del candidato— y **publicar revalida la misma
    reserva**, con su propio comentario diciéndolo. **No basta invertir dos
    comandos.** Y la trampa escrita: **repetir `create-drafts` NO vuelve a
    sellar**, porque es idempotente por inspección; pasar de «sin aprobar» a
    «aprobado» es `reseal`, un comando propio que no aprueba, no publica y no
    sella contenido distinto del que firmó el acta. Más la distinción que comparte
    línea de terminal sin parecerse: `--confirm-publish` es un cerrojo; la
    aprobación es un acta firmada que el código rechaza por seis motivos, entre
    ellos identidad, revisión y contenido.

35. ✅ **Mi corrección del punto 33 se había pasado, y la rectificación la pidió
    el propietario** (11-11). Escribí que, con A ejecutada y B en HOLD,
    «cualquier cuenta con sesión ve las cinco, **las abre** y lee sus escenas».
    La primera mitad es cierta; **la segunda era falsa**, y el error fue de
    método: inferí el comportamiento de la pantalla de **dónde está colocado el
    decorador** de las órdenes `POST`, en vez de leer qué exige cada superficie.

    **La formulación correcta**, que es la que vale: «publicar permite obtener
    las definiciones mediante la API autenticada; mantener B en HOLD **no vuelve
    privadas** esas definiciones; la interfaz normal de Web y la ejecución guiada
    siguen condicionadas por la disponibilidad del piloto».

    Medido endpoint por endpoint: `GET /experiences/discovery/:libro/:cap` exige
    sólo sesión y devuelve lo **publicado con sus escenas** — ahí está la
    exposición real. `GET /experiences/mine/:clave/:version` exige además un
    **recorrido propio** en ese pin exacto, `ACTIVE` o `COMPLETED`, y rechaza
    `DRAFT`: autenticarse **no basta**, así que una cuenta recién creada no abre
    ninguna portada. Y la disponibilidad se consulta también en los servicios y
    en el lector, no sólo en ese decorador.

    **Tres precisiones más del mismo bloque:** la oferta del capítulo serán
    **cinco, no seis** —archivada la legada, `byChapter` indexa sólo lo
    publicado—; el paquete editorial **se puede leer ya**, antes de que existan
    los DRAFT en staging; y sobre la escritura, el dato es que **tres** de las
    cinco dejan escribir por dos vías distintas: MG04 y MG05 con escena
    dedicada, MG01 y MG04 con texto libre dentro de la práctica. El documento de
    contenido lo **calcula** ahora en vez de afirmarlo de memoria, que es como
    me salió mal la primera vez.

    **Y los guiones que producen ese documento se conservan** en
    `apps/api/scripts/armar-paquete.cjs` y `render-paquete.cjs`, verificados:
    reproducen el fichero del repositorio **byte a byte**. Es la lección de la
    evidencia del 10-11, que se perdió con su entorno.

36. ✅ **El archivado, aprobado y ejecutado de punta a punta** (11-11). Tu
    aprobación llegó con alcance explícito —archivar y crear los cinco borradores,
    **no** A ni B— y la ejecución siguió la secuencia del §7 del candidato:

    | Paso                                  | Resultado                                                                                                        |
    | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
    | CI del HEAD de integración `395cdcf8` | **15/15, cero fallos**                                                                                           |
    | #839                                  | Ready → **squash**, la convención del repositorio para ramas de feature                                          |
    | `main`                                | `28208e57`, con `status: "ARCHIVED"` dentro                                                                      |
    | Despliegue                            | **sólo la API**; imagen `28208e57` servida, `ready=true`, `reason=ok`, 71 migraciones, `pending`/`failed` vacías |
    | Los cinco borradores                  | `create-drafts --apply` → **APPLIED, 5 CREATED**, `drift: false`, `pending: []`                                  |

    **Las siete comprobaciones del alcance**, distinguiendo lo observado de lo
    cubierto por pruebas:
    1. **Oferta legada retirada** — observado sobre la API viva: el capítulo pasó
       de **1** experiencia (`eec-c1-cuerpo-antes-que-mente@1`, ya con
       `startable: false`) a **0**.
    2. **Su definición sigue resolviendo por identidad y versión** — **cubierto por
       las pruebas**, no observado: la ruta por pin exacto exige un recorrido
       propio y en ese pin no hay ninguno en staging.
    3. **Los cinco existen como DRAFT y corresponden** — verificado campo por
       campo contra los manifiestos: pin correcto y **7/7/7/8/8 escenas con texto
       idéntico**. Y mi primera pasada del comparador declaró cinco diferencias
       falsas porque leía el nivel equivocado: la fila anida el texto bajo `copy`
       y añade `sceneKey`, el manifiesto lo tiene plano.
    4. **Ninguna pasó a PUBLISHED** — las cinco con `publishedAt` nulo, y la
       oferta del capítulo **sigue en 0** con los cinco creados, que es la prueba
       de que crear borradores no publicó nada.
    5. **La lectura sigue** — `/api/books` 200 y el capítulo 1 sirviendo sus 188
       bloques.
    6. **Progreso e historia intactos** — idénticos a la línea base: 66 sesiones de
       guía, 194 bloques, 1 anotación, 21 sesiones de lectura.
    7. **Rollout y audiencia sin cambios** — `pilot`, el flag en `on`, y el padrón
       con la misma única cuenta de QA.

    `verify-drafts` da **ocho de nueve** chequeos en ✓. El único `false` es
    `flagOff`, y lo es **porque QA conserva el flag encendido** por tu
    instrucción — de modo que el `ok` agregado engaña y lo que vale son los nueve
    leídos uno a uno. Y un límite más, por si alguien lo cita de más: ese informe
    **no comprueba por sí solo el padrón del piloto**; `flagOff` mira un flag, no
    quién está en la lista.

    **Identidad operativa:** `qa-visual-20261026@psico.test`, cuenta sintética
    existente con rol **USER**. No se promovió a nadie a ADMIN.

    **Lo que NO se pudo obtener, y por qué:** la vista previa del CMS exige rol
    ADMIN y en staging **no hay ninguna cuenta ADMIN**. `preview-report` sí dio las
    cinco por la vía del CLI, con sus URLs registradas para quien tenga el rol.

    > **Corrección del 2026-11-12: presenté sus campos con más alcance del que
    > tienen.** Leído el código, `preview-report` **inspecciona la estructura
    > guardada** y nada más: `anchorResolved` sólo comprueba que exista una escena
    > de tipo `PASSAGE` —no que el ancla resuelva contra el manuscrito—;
    > `publicRecallOptionsPresent`, que exista una de tipo `RECALL` —no que las
    > opciones viajen en el payload—; y `correctOptionKeyExposed` es una **búsqueda
    > de subcadena** sobre la definición almacenada, que dice algo de la fila y
    > nada del payload que recibe un lector. No demuestra resolución del pasaje, ni
    > opciones públicas, ni funcionamiento de la pantalla.
    >
    > Y es una herramienta **distinta** del ensamblador del paquete editorial: ése
    > une manifiestos con el catálogo de ingesta y no toca la base; `preview-report`
    > mira las filas. Conviene no citar uno como respaldo del otro.

    Evidencia con hashes en `~/.psico-ops/eec-c01-drafts-20261111/`, junto al
    comparador que la produce — se vuelve a correr sobre lo guardado y repite.

37. ✅ **Decisión A concedida, y la firma que de verdad falta** (12-11, #843).
    Aprobaste A para publicar en staging las cinco de C01 con el contenido exacto
    del paquete. Lo que se pudo hacer sin la firma está hecho; lo que no, no se
    fingió.

    **El mecanismo, comprobado sobre la instalación y no sobre el ADR:**
    `EDITORIAL_APPROVAL_KEYS` está **ausente** de la lista de variables de la API
    y del worker, y **no definida** dentro del contenedor que sirve. Un llavero
    vacío no verifica ninguna firma, así que hoy nada puede aprobarse ahí.

    **Y el orden importaba, lo cual no era obvio.** `manifestSha256` va **dentro
    del payload firmado** y cubre el manifiesto **menos a sí mismo**,
    `publishAllowed` incluido. Pedir la firma antes de activar la declaración
    habría producido cinco actas inválidas en cuanto el cambio aterrizara. De ahí
    que el cambio vaya primero y la firma después — y de ahí que no te pidiera la
    firma en cuanto llegó tu aprobación.

    **La pareja que sostiene el diseño:** `publishAllowed` es la **declaración**,
    y la escribe cualquiera que pueda hacer un commit; la **autoridad** la da la
    firma. `checkApprovals` exige las dos, y con la declaración puesta y sin acta
    responde cinco veces `EEC_C01_PUBLISH_NOT_ALLOWED`. Medido: **el cambio de
    hoy no publica nada.**

    **Preparado:** los cinco manifiestos declarados con su resumen regenerado —dos
    líneas por fichero—, `SHA256SUMS.txt` al día, las cinco solicitudes compuestas
    sobre el contenido **exacto que guardan los borradores** (los cinco
    `definitionSha256` coinciden con las filas y **no** se movieron con el cambio),
    y `firmar-aprobacion-editorial.mjs`, que comprueba las cinco actas **antes de
    escribir ninguna** y se niega a tocar la clave privada dentro del repositorio.

    **Ensayado con una clave de prueba local** que no tocó staging y cuyas actas se
    borraron: 5/5 válidas, `validate` en cero incidencias. Tres controles
    negativos: llavero vacío → 5 rechazos · misma `keyId` con otra clave pública →
    5 rechazos · una escena tocada tras firmar → `APPROVAL_REVISION_MISMATCH` en
    exactamente esa microguía.

    **Dos pruebas que documentaban la decisión anterior**, actualizadas
    conservando los controles: la declaración esperada pasa a `true`; «cero actas»
    se convierte en «toda acta pertenece a una de las cinco y lleva firma y
    `keyId`» —que sigue atrapando un acta ajena sin exigir una ausencia que la
    firma volverá falsa—; y dos pruebas de `checkApprovals` que **heredaban**
    `publishAllowed` del fichero real ahora lo **declaran**. Es la misma lección
    de ayer, y la segunda vez en dos días: una prueba cuyo ejemplo sale de un
    artefacto que las decisiones editoriales mueven deja de medir su invariante en
    silencio. Verificado por mutación.

    **El control de audiencia, medido ya** con una cuenta sintética fuera del
    padrón y **sesión acreditada**: `available: false`, **503 `GUIDE_UNAVAILABLE`**
    al iniciar, 404 en `/experiences/mine`. Su `0` en el descubrimiento **no
    acredita restricción** — acredita que no hay nada publicado; tras publicar
    devolverá cinco también a ella, y eso es el alcance de A que aceptaste.

    **Lo que NO se pudo hacer:** publicar, y por tanto recorrer las cinco en
    pantalla. Falta **una orden** del titular, que el mecanismo del repositorio
    exige y yo no puedo sustituir: no se fabricó ninguna firma, no se pidió la
    clave privada y no se editó ningún estado a mano.

38. ✅ **Las cinco microguías de C01, PUBLICADAS y recorridas** (12-11). Firmaste
    a las 17:26:35.705Z con `jq-2026`, en tu máquina; la privada nunca salió de tu
    custodia. Los cuatro estados quedaron cerrados el mismo día.

    | Paso                                            | Resultado                                                                                                                                                           |
    | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
    | Actas, verificadas **por mi parte** una por una | `VÁLIDA ×5`; `validate` en cero incidencias. El `manifestSha256` de cada acta coincide con el del manifiesto declarado — el único punto donde esto podía no cuadrar |
    | Controles negativos sobre las actas reales      | sin llavero → `APPROVAL_UNKNOWN_KEY` · otra clave con la misma `keyId` → `APPROVAL_BAD_SIGNATURE`                                                                   |
    | `reseal --apply`                                | **APPLIED · 5 RESEALED**. Antes: `publishAllowed=false` sin acta. Después: `true` con acta — y **las cinco aún en `DRAFT`**, porque sellar no publica               |
    | `publish-guides --apply`                        | **5 PUBLISHED**, una por una, cada una con su `publishedAt`                                                                                                         |
    | Oferta del capítulo                             | **5**, las cinco `startable`, 7/7/7/8/8 escenas, la legada **sin reaparecer**, y los cinco `anchorKey` coincidiendo con su `anchorRef`                              |

    **Dos hallazgos que me habrían costado el paso.** `publish-test-suite` —el
    comando que parecía el de publicar— **rechaza staging** antes de leer nada: es
    para un entorno desechable. La vía es `publish-guides`, que exige
    `--confirm-publish` **además** del gate de entorno, porque escribir un
    borrador y poner una ruta delante de un lector son decisiones distintas. Y
    **no hizo falta ninguna cuenta ADMIN** — el bloqueo que yo daba por seguro el
    11-11: el CLI resuelve el operador de `EEC_C01_OPERATOR_USER_ID`.

    **En pantalla, con la cuenta de QA del padrón:** «RECORRIDO DEL CAPÍTULO ·
    5 de 5», las cinco abriéndose con **su propio** título. Dos recorridos
    completos escena a escena —MG01 y MG04— con el **texto exacto** del paquete:
    apertura → pasaje con su «Ir al pasaje» → concepto con su nota → ejemplo con
    el párrafo que acota la tesis → práctica con su creencia y sus zonas →
    recuerdo con sus tres opciones → cierre. Pasos **0 → 1 → 2 → 3 de 3**.
    «Volver al capítulo» y la consulta posterior, funcionando.

    **Tres promesas al lector, medidas:** `correctOptionKey` **ausente** del
    payload real —esta vez sobre la respuesta que recibe el cliente, no sobre la
    fila, que es lo que yo presenté de más el 11-11—; dos marcas sintéticas de
    escritura personal con **cero apariciones** en `GuideSession`,
    `GuideSessionStep`, `GuideCommandReceipt`, `LearningEvent` y `DiaryEntry`, y
    sin ninguna petición al avanzar desde la reflexión; y la nota de «registra
    avance educativo, no interpreta cómo te sientes» presente en pantalla. El
    alcance de la segunda son esas cinco tablas y las peticiones observadas, no
    todo el sistema.

    **El control de audiencia, repetido con las cinco publicadas**, con sesión
    acreditada y fuera del padrón: `available: false` · **503
    `GUIDE_UNAVAILABLE`** al iniciar · **404** en `/experiences/mine`. Y el
    descubrimiento le da **5**, que **es el alcance de A** y no un defecto.

    **Historia conservada:** 68 sesiones de guía —eran 66, **+2** por mis dos
    repeticiones y **nada borrado**—, 194 bloques, 1 anotación, 21 sesiones de
    lectura.

    **Y una corrección de mi propio instrumento, la tercera en tres días:** mi
    primera pasada por las cinco tarjetas informó que tres mostraban el título de
    MG02. Era mi extracción —espera corta y un corte a desplazamiento fijo—, no la
    interfaz. Conviene desconfiar del medidor antes que de lo medido.

    Evidencia con hashes en `~/.psico-ops/eec-c01-publicacion-20261112/`.

39. ✅ **La UAT de las cinco, cerrada — y tres defectos que sólo aparecen
    recorriéndolas** (13-11, #846). Faltaban MG02, MG03 y MG05; se recorrieron
    escena a escena en la Web servida, con «Repetir experiencia» para no borrar
    nada (68 → 71 sesiones, 166 → 175 pasos). Las **tres prácticas distintas**
    funcionan: clasificar cinco lecturas en tres cajones, **reordenar** cuatro
    tarjetas con ↑/↓ hasta el orden resuelto —con `aria-live` anunciando
    «Posición 1 de 4» y los extremos deshabilitados—, y elegir factores entre dos
    contextos. Los tres saltos al pasaje caen en **tres destinos distintos**
    (2 709 / 4 239 / 10 458 px), y la presencia del botón «Ir al pasaje**»**
    acredita que el ancla resolvió contra el manuscrito — lo que el informe del
    12-11 había dejado sin comprobar. La escritura de MG05 no sale: 0 peticiones
    al escribir, 0 al avanzar, 0 filas con el marcador en cinco tablas.

    **Los tres defectos**, los tres medidos y no deducidos:
    - **La nota de la apertura nunca llegaba a pantalla.** Leído del árbol de
      React en vivo: el cliente **recibe** `note` y `actionLabel` y no mostraba
      ninguno. En los 83 manifiestos aprobados esa nota es la frase de cuidado de
      la microguía — la de MG03, que trata del miedo, dice «**No necesitas
      recordar una experiencia difícil**». Aprobada, firmada, servida y nunca
      mostrada. No se toca `PASSAGE`, y la razón importa: ahí «Leí el pasaje» sin
      punto de control pendiente **sí** reclamaría un registro inexistente.
    - **El único panel calificado no devolvía nada.** El servidor acepta el paso
      y limpia el cursor en la misma respuesta, así que la presentación empujaba
      la escena: `scene-recall` → `scene-summary` en **365 ms**, medido dos veces
      con muestreo de 120 ms. La rama del veredicto era inalcanzable.
    - **«No está publicado» se reportaba como avería.** Siete capítulos decían
      «No pudimos preparar el recorrido», que se lee como un fallo reintentable.

    **Y el alcance de B, medido**, que es lo que el encargo pedía antes de
    proponerla: `isAvailable` es una función pura de (modo, padrón, usuario) —sin
    libro, sin capítulo, sin plan—, así que **B no es «sólo C01»**. La pestaña
    guiada aparece en **8 de los 10** capítulos y **7 de esas 8 no tienen nada
    publicado detrás**. El padrón **no** cruza la frontera editorial: la obra PRO
    retirada responde `available: false` incluso a un miembro del padrón. Tabla
    completa en [la UAT](docs/informes/uat-2026-11-13-microguias-c01.md).

    > ⚠️ **Las dos cifras de ese párrafo quedaron superadas esa misma noche**, con
    > #848: la pestaña ya sólo se ofrece donde hay una Experience publicada o un
    > recorrido propio, así que no son 8 capítulos sino los que publican algo —
    > hoy C01—. Y «lo único ejecutable es C01» describía la **pantalla**: la API
    > admite iniciar cualquier pin del catálogo en código. Las cuatro dimensiones,
    > separadas, en [el piloto mínimo](docs/product/piloto-minimo.md) §«Qué
    > habilita B».

    **Tres veces en esta sesión midió mal el instrumento antes que el producto:**
    el contador del rail leído a 2 s («0 de 5» que a los 4 s era «5 de 5»), la
    primera lectura del capítulo 2 —confirmada después con una espera de 20 s— y
    el cuerpo esperado de un endpoint que resultó ser otro. Las ausencias
    necesitan espera larga; las presencias se confirman solas.

40. ✅ **La segunda tanda del 13-11: cuatro frentes, y uno desmintió a este propio
    archivo** (#851–#854).
    - **Las conexiones de cliente de Railway y Vercel, retiradas** (#851). Había
      **cuatro** puertas, no una: los dos servidores MCP de Railway, el **plugin
      de Vercel** con 37 skills, 3 agentes y 3 hooks, la skill personal
      `use-railway` y 33 pre-aprobaciones de `vercel`/`railway` en los permisos
      del proyecto. Quitar sólo la primera no bastaba — por eso el encargo decía
      que no basta con quitar una entrada si otra vuelve a cargar el mismo
      proveedor. Todo por proyecto y reversible: `disabledMcpServers` cubre el
      repositorio **y sus siete worktrees**, `enabledPlugins` y `skillOverrides`
      viven en `.claude/settings.json`. **Nada remoto se tocó**, y en particular
      `scripts/vercel-ignore-web.sh` y `apps/web/vercel.json` **se conservan**,
      porque borrarlos conseguiría lo contrario. Copia privada previa en
      `~/.psico-ops/config-backup-20261113/` con sus 31 ficheros y sus hashes.
      El inventario se hizo desde la configuración local, sin contactar a ninguna
      de las dos plataformas. Y hay un dato medido que justifica el plugin: su
      presencia dispara telemetría a `vercel.com` en cada arranque.
    - **La pestaña del guía reconoce un recorrido propio en otro pin** (#852).
      Mi arreglo de #848 cerró la pestaña cuando el capítulo no publica nada —y
      eso, para quien ya había recorrido una experiencia que después se archivó,
      le quitaba de la vista su propio historial—. Ahora una sola señal la abre:
      un recorrido **propio** `CONTINUE`/`COMPLETED`, aplicable y no en
      preparación. La señal es **pegajosa** dentro del capítulo —no se apaga
      mientras una recarga está en vuelo—, y se descarta al cambiar de capítulo.
      Dos cosas que el encargo pedía y están cubiertas: una **selección del
      cliente no es prueba de propiedad** (la señal se construye sólo con los
      hechos que devuelve el servidor), y **el control contrario se conserva**
      (sin recorrido propio no hay pestaña vacía: la causa `own-elsewhere` sólo
      se alcanza cuando la hay). 10 + 4 + 9 pruebas nuevas, 5 mutaciones muertas.
    - **La decisión 2, ejecutada como `v1.1` y SIN firmas nuevas** (#853). Lo que
      este archivo afirmaba —que editar el canónico «pide una firma nueva»— era
      **falso**, y conviene decir por qué: `checkApprovals` construye lo que
      espera **desde `m.canonicalSha256` del manifiesto que firmó cada acta**, no
      desde el fichero vivo del capítulo. Las cinco actas de `v1.0` validan
      contra `v1.0`, que sigue congelado en `artifacts/eec/C01/v1.0/`. Lo que sí
      leía el fichero vivo era **el código de producción**, y ése era el defecto
      real: se corrigió con `sealedCanonicalSha256`, que resuelve el canónico en
      tres niveles —sellado, fichero vivo, declarado— y reporta cuál usó. Cinco
      especificaciones dejaron de estar clavadas a `v1.0` y ahora lo derivan del
      sello. **No se pidieron cinco firmas**, no se cambió ningún hash de acta
      antigua, y el paso del paquete que proponía `reseal` sobre las cinco
      `PUBLISHED` quedó corregido: `resealApproved` rechaza por diseño toda fila
      que no esté en `DRAFT`.
    - **El avance del lector sobrevivió al cambio de revisión**, que era el riesgo
      de verdad. El camino nativo abría la sesión poniendo el progreso a cero: con
      9 sesiones vivas en C01 —2 de ellas completadas— eso habría borrado el
      avance de nueve personas en el momento de pasar del espejo legado a Content
      Core. Se eligió **sembrar, no mover**: `openNativeSession` sólo siembra
      sobre una fila **en blanco** (0 %, 0 s, sin completar, sin último bloque),
      así que una reversión encuentra las filas legadas intactas. Ensayado contra
      los datos reales de staging a través del servicio real, y comprobado después
      **sobre lo servido**: las nueve conservadas, los cinco pasajes resolviendo a
      los mismos bloques antes y después, la revisión 1 preservada, nada borrado.
      No se reinició ninguna posición, no se borró ninguna sesión, no se recreó el
      capítulo y no se cambió la contraseña de nadie.
    - **Y el alcance de B, separado en cuatro dimensiones** (#854): lo que el
      catálogo lista, lo que la pantalla ofrece, lo que la API deja empezar y lo
      que el plan deja leer. Mi frase de mediodía —«8 de 10 capítulos ofrecen la
      pestaña»— mezclaba las dos primeras, y la de la noche —«sólo C01 se puede
      recorrer»— describía la pantalla como si fuera el producto. **Limitar los
      inicios nuevos por publicación no rompería necesariamente las sesiones
      existentes**: se puede condicionar `start` sin tocar la continuidad, y
      afirmar lo contrario era una conclusión mía sin medir. Este cambio es
      documental: **no abre B ni cambia la política de inicio**.

41. ✅ **La inicialización del avance de lectura ya no se pisa con quien escribe a
    la vez** (16-11, #857). Dos manifestaciones del mismo defecto, las dos
    reproducidas **contra PostgreSQL con dos conexiones** antes de arreglarlas:
    - **Lo escrito durante la inicialización se perdía.** `openNativeSession`
      comprobaba que la fila estuviera en blanco al leerla y escribía la semilla
      legada **tres consultas después**, condicionando sólo por id. Un latido o un
      «capítulo terminado» que llegara en ese hueco quedaba sustituido por las
      cifras anteriores.
    - **Una de dos primeras aperturas fallaba.** `findUnique` + `create`: las dos
      leen «no existe», las dos crean, y la segunda tropieza con la unicidad
      `(userId, contentUnitId)`. La fila seguía siendo una, pero a esa persona el
      capítulo no se le abría.

    **La protección va sobre los datos, no sobre un cerrojo**, y la razón es que
    los escritores reales —`nativeHeartbeat` y `completeNativeChapter`— son
    `upsert`s sueltos que nadie va a reescribir para pedir permiso: un cerrojo que
    no tomen no protege nada. Así que la creación va por `upsert` sobre la clave
    única —cuya rama de conflicto **no siembra**, porque quien ganó pudo ser un
    latido con avance de verdad— y la siembra por **comparar-y-fijar**, que escribe
    sólo mientras la fila siga en blanco. Y «en blanco» no es una convención que
    haya que recordar: son exactamente las cuatro columnas que esos dos escritores
    tocan, así que cualquier escritura con contenido la rompe por definición.

    **Medido, no supuesto:** el `upsert` de Prisma 7 con el adaptador `pg` resuelve
    el empate en la base — las dos aperturas simultáneas devuelven la misma fila y
    ninguna lanza P2002. **4 mutaciones, 4 muertas**: volver al `create` mata las
    dos pruebas de creación concurrente con P2002; quitar el comparar-y-fijar mata
    las dos de escritura intercalada (`0.85` donde debía haber `0.1` y `1`); no
    sembrar nunca mata el control contrario; y no traerse el avance legado en la
    primera apertura mata otras dos. Las suites de aislamiento, sesión nativa con
    actividad, posición y vuelta atrás **se conservan y pasan**.

    **Lo que NO promete, y su alcance exacto.** El latido lee y luego escribe, y
    lo hace sobre **dos** columnas: `timeSpentSec = existente + delta` (una suma)
    y `progressPct = max(existente, enviado)` (un máximo). Si lee la fila en
    blanco y escribe después de la siembra, gana en las dos — así que **puede
    sustituir tanto el tiempo como el porcentaje** sembrados. La **actividad** se
    conserva, que es el invariante; el avance legado queda tapado. La fila legada
    sigue intacta y ninguna apertura posterior vuelve a sembrar.

    Queda como **deuda separada**, y conviene no subestimarla: un incremento
    atómico **sólo del tiempo** no la cerraría, porque el máximo del porcentaje
    tiene el mismo problema y necesita su propia escritura condicionada. **No se
    observó esta pérdida en staging**, y esto no reabre los dos casos de #857
    —que están aceptados—: lo que impide decir es que «toda la concurrencia del
    avance está resuelta».

    **Y dos precisiones documentales del mismo cierre.** El runbook §3.2 decía que
    el código anterior «habría **borrado** el avance de nueve personas» y que una
    reversión «habría encontrado filas ya puestas a cero»: las dos cosas eran
    falsas —la fila legada siempre sobrevivió, y la que nacía a cero era **otra**,
    la nativa—, y ahora dice qué vuelve y qué no, que es lo que una operación de
    recuperación necesita saber. Y la receta de manifiestos: `build-guide-manifests.mjs`
    comparaba el manuscrito **vivo** (v1.1) con el hash sellado (v1.0) y abortaba
    con un hash suelto que se lee como un build roto. Queda **histórica** y se
    rechaza con su motivo; lo vigente es `verify-guide-manifests.mjs`, que comprueba
    el paquete sellado contra sus propios ficheros, con tres controles negativos
    ejecutados y el paquete restaurado byte a byte. **No se cambió ningún hash
    firmado, ni se regeneró ninguna acta** — y el **material firmado quedó intacto**,
    comprobado después contra su commit de sellado. Lo que sí cambió dentro de
    `v1.0/` fue su `README.md`, que es documentación: decir «cero cambios en
    `v1.0/`» era impreciso y queda corregido. De paso se
    retiró del paquete operativo una afirmación mía que era falsa: que el
    re-sellado del 13-11 había actualizado `canonical_version` en el generador. No
    lo hizo, y **no debía hacerlo**.

42. ✅ **La cuota FREE de Eco, comprobada sobre el servicio desplegado — y dos
    hallazgos del propio recorrido** (16-11, #858). Hasta hoy la cuota sólo estaba
    probada **en aislamiento** (`eco.service.spec.ts`), que demuestra la
    aritmética con Prisma simulado. Ejecutado contra el artefacto servido con una
    cuenta sintética FREE: diez mensajes cortos pasan y el **undécimo** recibe
    `ECO_QUOTA_EXCEEDED` **sin llamar al modelo** —la puerta va antes—, así que el
    coste se acotó a diez llamadas dentro del presupuesto ya autorizado. **La
    puerta dispara.**
    - **Un mensaje falso dos veces, arreglado.** El código llegaba bien, pero el
      texto que viajaba en el flujo era «Algo salió mal. Reintenta en unos
      segundos.», y la burbuja del chat pinta ese texto tal cual. Nada había
      salido mal, y reintentar en unos segundos no funciona hasta medianoche UTC
      — el servicio ya tenía escrita la frase honesta tres líneas más arriba y un
      genérico la sustituía. Ahora una negativa deliberada viaja con **su propio**
      mensaje cuando llega en nuestro sobre `{code, message}`; lo demás conserva
      el genérico. **Y el control contrario importa**: la negativa por hilo ajeno
      es un `NotFoundException("ECO_THREAD_NOT_FOUND")`, cuyo «mensaje» ES el
      código máquina, así que reenviarlo pondría `ECO_THREAD_NOT_FOUND` en una
      burbuja de chat — el defecto #741, que ya pasó una vez. Dos mutaciones, dos
      muertas.
    - **Una cifra que no cuadra, y queda como decisión.** `/api/billing/usage`
      informó `{"messagesThisPeriod":10,"quota":20}` **en el mismo instante** en
      que Eco rechazaba el mensaje. No es un error de lectura: la puerta usa
      `FREE_DAILY_LIMIT = 10` por día UTC y `/usage` publica
      `PLAN_QUOTAS.FREE.eco = 20` por periodo de facturación — dos números y dos
      periodos, cada uno correcto en su sitio. Para una persona, su plan dice «10
      de 20» justo cuando se le niega el 11. **No se tocó ningún número**: cuál es
      la promesa es una decisión de producto, y cambiar el equivocado sería
      tomarla por la puerta de atrás.

43. ✅ **Eco dice ahora la cuota que de verdad aplica, y el verificador dejó de
    aceptar un paquete vacío** (16-11, #859). Dos frentes acotados, los dos
    cerrados midiendo:
    - **Una política y una representación que no cuadraban.** La puerta aplica
      **10 mensajes por día UTC** en FREE; Mi Plan publicaba **20 por periodo de
      facturación**, que sale de `PLAN_QUOTAS.FREE.eco` y que Eco **no aplica
      nunca** —en FREE `computeQuotaRemaining` devuelve antes de leer esa tabla—,
      junto al consumo del **mes**. Así que no eran «dos cifras ciertas en su
      sitio», como escribí el 16-11 por la mañana: era una política y una
      descripción equivocada de ella, y **presentarlo como una decisión comercial
      pendiente estaba mal planteado**. Cambiar 20 por 10 tampoco lo arreglaba:
      seguiría comparando un consumo mensual con un límite diario.

      El arreglo es estructural: `eco-quota.ts` resuelve **la ventana** —límite,
      inicio, fin, clase— y **las dos superficies preguntan ahí**. Los límites se
      conservan tal cual (10/día FREE · 200 por periodo efectivo PRO y ANNUAL ·
      sin límite B2B), no se tocó ningún precio, y las ventanas de voz, Diario y
      libros **siguen siendo las del periodo**, que es lo correcto para ellas. El
      consumo del periodo se conserva como **estadística diferenciada**, dicha
      como tal en web y en móvil.

    - **Un mensaje que mentía según quién lo leyera.** «Vuelve mañana o hazte
      Pro» le recomendaba a una cuenta **PRO** el plan que ya tiene, le prometía
      un reinicio al día siguiente cuando su cuota depende del periodo de su
      suscripción, y a cualquiera le prometía **una contratación que el piloto no
      ofrece** —los cobros están cerrados—. Hoy se compone de la ventana real y
      de la zona de la persona: en Quito, las 00:00 UTC son las **19:00 del mismo
      día**, así que dice «hoy a las 19:00». Se conservan las tres separaciones
      que ya funcionaban: una negativa deliberada muestra su mensaje, un código
      máquina **no** aparece como explicación, y un fallo de proveedor conserva el
      genérico.

      **Comprobado sin volver a gastar**: la cuota FREE alojada (10 pasan, el 11
      no) estaba aceptada y no se repitió, y un periodo PRO **no se comprueba
      enviando doscientos mensajes** — se comprueba donde vive la aritmética. 18
      pruebas de política, 3 de la puerta por plan, 6 de ventana en `/usage` y 6
      de pantalla entre web y móvil; **3 mutaciones, 3 muertas**, y la que más
      importa es la que fija el invariante: _la ventana que informa es la misma
      que aplicaría la puerta_.

    - **Y el verificador aceptaba un paquete vacío.** Ejecutado contra un
      directorio con **sólo un `SHA256SUMS.txt` sin líneas** respondía `exit 0` y
      «coincide con lo que se firmó»: derivaba la cobertura de los ficheros que
      encontraba, así que no encontrar nada era indistinguible de encontrarlo
      todo. Hoy el inventario es **declarado por identidad** —`manifestId` a
      `manifestId`, porque un recuento no basta: cinco ficheros con otros cinco
      identificadores suman cinco igual— y el informe separa **cuatro
      garantías**: consistencia interna, correspondencia con las actas,
      verificación criptográfica (**nunca aquí**: la clave vive en el entorno) y
      **comparación histórica** contra un commit declarado. Esa última es la que
      permite decir algo más que «el paquete es coherente consigo mismo» — y un
      paquete reescrito entero también lo sería.

      **Cuatro controles negativos ejecutados** —vacío, incompleto, identidades
      sustituidas con el recuento intacto, y un byte movido—, el paquete
      restaurado byte a byte, y trinquete en `apps/api` para que el falso verde no
      vuelva. De paso, la comparación histórica contra `2bee9db5` (#844) acredita
      que los 12 ficheros firmados **no se han movido**. Y una frase mía
      corregida: «cero cambios en `v1.0/`» era impreciso — el material firmado
      está intacto, el `README.md` sí cambió.

    **La deuda del latido queda separada y con su alcance dicho**, que es lo que
    faltaba: lee y luego escribe sobre **dos** columnas —suma el tiempo, toma el
    máximo del porcentaje—, así que puede sustituir las dos. Un incremento
    atómico **sólo del tiempo no la cerraría**. No se observó en staging, y no
    reabre los dos casos de #857: lo que impide decir es que «toda la
    concurrencia del avance está resuelta».

44. ✅ **La tarjeta cuenta en la zona de la persona, y el verificador dejó de
    declarar completa una lectura parcial** (17-11, #861). Dos ajustes acotados,
    los dos reproducidos antes de tocar nada.
    - **La tarjeta de Mi Plan contaba en la zona del servidor.**
      `/dashboard/plan` es una página de **servidor** que importa `UsageCards`
      directamente, así que su `toLocaleTimeString` sin `timeZone` se resolvía
      en la del contenedor. Medido en la ruta real, con una cuenta sintética
      declarada en `America/Guayaquil` y el mismo instante de reinicio
      (`2026-11-18T00:00:00Z`): la tarjeta decía **«hoy · vuelve a las 00:00»**
      y el mensaje de Eco, **«hoy a las 19:00»**. El comentario que atribuía la
      conversión al navegador describía un recorrido que esa página no hace.

      El arreglo no es pasar una zona en dos sitios —eso deja dos criterios que
      pueden separarse otra vez—: `nextAvailabilityLabel` se trasladó a
      `@psico/types/eco-reset` junto a `ecoResetParts`, y las dos superficies
      derivan de ahí hora, día y palabra relativa. `UsageResponse` gana
      `timezone`, leído en el **mismo `select`** que ya traía el plan: ninguna
      consulta nueva. La palabra relativa se **calcula** —en Quito el reinicio
      de las 00:00 UTC es _hoy_ a las 19:00; en Madrid, _mañana_ a la 01:00—, y
      sin zona declarada válida se cuenta en UTC **y se dice** («a las 00:00
      UTC»), que es el caso de una Web nueva contra una API anterior. Después de
      desplegar, sobre la misma cuenta: **«hoy · vuelve a las 19:00»** y el
      periodo de «1 nov – 1 dic» a **«31 oct – 30 nov»**.

    - **El verificador anunciaba como completa una lectura histórica parcial.**
      Con los once ficheros del inventario legibles en el sello y
      `SHA256SUMS.txt` no, imprimía «✔ contra 0e8a7259 · 11 ficheros» y cerraba
      con «IDÉNTICO a su referencia histórica declarada», `exit 0`. Trataba la
      lista de sumas como una lectura aparte y opcional. Hoy las **doce** son
      requeridas, no se corta en la primera que falla —leer el resto dice qué
      faltó y sigue comparando lo que sí se pudo— y la consistencia interna y la
      correspondencia con las actas se siguen informando por separado: fueron
      comprobadas, y una historia ilegible no las deshace.

    **7 mutaciones, 7 muertas.** Las pruebas de la tarjeta valen bajo `TZ=UTC`,
    `Asia/Tokyo` y `America/Guayaquil`, que es la propiedad fuerte: la zona ya no
    la pone la máquina que pinta. Y la regresión del verificador fabrica su
    sello parcial en un repositorio temporal, con su **control contrario** en el
    mismo árbol. No se tocaron manifiestos, actas ni sumas, y no se pidió
    ninguna firma. Se desplegaron **API y Web** —la API publica el campo, la Web
    lo consume—; el worker no.

45. ✅ **El correo dejó de ser un interruptor de todo o nada** (17-11, #862), y
    esto no es una mejora cosmética: era la operación más sencilla del mundo
    —pegar `RESEND_API_KEY` en staging— y era insegura.

    **Cinco** superficies mandan correo, y lo que importa es quién las dispara:
    tres las pide la propia persona (verificar cuenta, restablecer contraseña,
    cambiar dirección), una se la lleva ella porque la pidió (su exportación),
    **dos las dispara un ADMIN y van a un tercero** (revisión de autoría
    aprobada o rechazada → el autor) y **una la dispara un cron y va a cada
    cuenta con `weeklyReport=true`**: el digest semanal. Esa última basta ella
    sola — teclear una credencial habría hecho que el lunes siguiente saliera un
    digest a toda la base de staging, cuentas de prueba de meses pasados y
    cualquier dirección real incluidas. No es una prueba de correo: es una
    comunicación no autorizada, y no se deshace.

    **Y una corrección mía dentro de esta misma tanda**, porque la escribí en
    seis sitios antes de comprobarla: dije «de los seis caminos, cuatro no los
    dispara una persona» y conté el **aviso de inactividad** entre ellos. Es
    falso — ese aviso es **push**, y su propio código lo dice con todas las
    letras. El recuento inflado no hacía falta para justificar nada, y un
    argumento que se apoya en una cifra que no se midió es más débil que el
    hecho real.

    **Fuera de producción el correo lo abre `EMAIL_ALLOWLIST`, no la clave.**
    Con clave y la lista vacía **no sale nada** —`RETENIDO` en el arranque,
    `withheld` en `/api/health/integrations`— y en producción, vacía significa
    «escribe a tus usuarios», que es lo correcto allí. La tercera línea de esa
    tabla es la que importa: **falla cerrado**, y acopla las dos cosas que de
    verdad van juntas — la credencial y la bandeja autorizada entran en el mismo
    paso, y sólo esa bandeja recibe.

    La guarda vive en el **único** punto por el que sale correo real
    (`ResendService.send`, por donde pasan los seis), con trinquete que falla si
    alguien vuelve a instanciar el SDK en otro sitio, **y con control positivo**
    para que un patrón roto no lo deje vacuo. Un destinatario retenido se
    registra y **no lanza**: el digest hace fan-out y una dirección no puede
    abortar la tanda.

    **Dos huecos reproducidos antes de cerrarlos.** Un dominio suelto se
    rechaza, porque `endsWith` también aceptaría `x@notdominio.com` y una regla
    de seguridad que a veces abre de más no es una regla. Y `to` se parte por
    comas exigiendo que **todas** pasen: comparar la cadena completa contra un
    sufijo autorizado la aceptaba cuando la **última** dirección era la
    autorizada, y el correo salía a las dos. Mi primera versión de esa prueba
    **describía el hueco sin llegar a tocarlo** —datos con direcciones exactas,
    donde no se alcanza—, así que la mutación sobrevivió; corregida con un
    sufijo, muere. **4 mutaciones, 4 muertas.**

    El informe de salud **cuenta** las entradas y nunca las enumera: una
    dirección es un dato personal y lo lee cualquier ADMIN.

    **Y en la misma pasada, lo documental que §65 pedía:** la pareja de
    recuperación de #861 concretada **y comprobada** contra Coolify (API
    `21f10095` y Web `6b069d17` siguen ahí; inventario del día: 4 imágenes de
    API, 5 de Web, 3 del worker, cuyo actual es del 07-11, así que «la versión
    anterior» no es una altura común), sin preferencia general por revertir Web
    —se revierte el servicio que tenga el defecto—; el puntero de §3.1 marcado
    como antecedente del 24-10; y el alcance real de compartir el criterio de
    zona, que **no** es sincronización instantánea: la respuesta de uso conserva
    cinco minutos de caché cuya clave no lleva la zona, así que tras editar el
    perfil la tarjeta puede contar en la anterior un rato y se cura sola.
    Distinto del defecto de #861, donde contaba en la zona del **contenedor** y
    ninguna espera lo arreglaba.

46. ✅ **La guarda del correo tenía un agujero en el único entorno donde abre, y
    el digest llevaba a la Web de antes** (17-11, #863). Las dos reproducidas
    antes de tocar nada, que es la única forma de saber que se arregla algo.

    **El agujero.** `entries.length === 0` representaba dos cosas **opuestas**:
    que nadie configurara la lista y que alguien la configurara **mal**. Con
    `EMAIL_ALLOWLIST=dominio.com` —un dominio suelto, que se rechaza a propósito
    porque `endsWith` también aceptaría `x@notdominio.com`— la lista utilizable
    quedaba vacía, y en producción eso caía en `production-open`. Medido contra
    el fichero de `main`: `{send:true, reason:"production-open"}` para
    `ajeno@otro.com`, con staging cerrado para el mismo valor. **Un error al
    escribir una restricción terminaba permitiendo cualquier destinatario** — la
    forma más amarga de fallar, porque la intención era justo la contraria.

    Son **tres estados**, derivados del valor crudo y no del recuento: `absent`
    (nadie la puso; producción conserva su comportamiento deliberado y una
    variable **vacía** cuenta aquí, porque así guarda Coolify una borrada y
    tratarla como «configurada» convertiría un borrado en un corte de correo),
    `unusable` (hay valor y nada utilizable; **no abre en ningún entorno**) y
    `usable` (restringe, y mezclar válidas con ilegibles no amplía nada).

    El arranque y el informe de salud derivan del **mismo** `state`, con una
    prueba que lo fija recorriendo las combinaciones: si la guarda retiene, el
    texto no puede decir «abierto». `BLOQUEADO` es distinto de `RETENIDO` porque
    la causa y el arreglo son otros, y `[INVALID]` es distinto de `[STUB]`
    porque en producción eso apaga también el restablecimiento de contraseñas.

    **El enlace.** `WeeklyDigestProcessor` construía el de Patrones con un
    literal a la Web del alojamiento anterior. No era una conexión con ese
    proveedor ni un despliegue allí: era **un enlace de producto** que se habría
    enviado a cada persona suscrita al digest el día que el correo se encienda.
    Ahora sale de `APP_URL`, y se comprueba sobre el mensaje **renderizado** en
    HTML y en texto plano, porque la plantilla lo usa en los dos sitios. En el
    worker servido `APP_URL = https://staging.feelverse.app`, que es el valor
    que tomará. Hay trinquete **acotado a las superficies de correo** —no una
    auditoría de la plataforma—, y el dominio viejo no se transcribe ni en un
    comentario: carvarle una excepción lo volvería menos fiable de lo que cuesta
    reformular la frase.

    **6 mutaciones, 6 muertas**, y dos pruebas anteriores cambiaron de
    expectativa a mejor: una fijaba la forma exacta del objeto, y la otra
    esperaba `no-allowlist-outside-production` para una lista toda ilegible, que
    es exactamente la confusión que el arreglo retira.

    **Y un accidente propio, que conviene dejar escrito.** Al limpiar un
    `prettier --write docs/` que había reformateado cientos de ficheros ajenos,
    un `git stash push` mal entrecomillado falló y el `git checkout -- .` que
    venía detrás **borró mi propio trabajo del árbol**. Se recuperó entero desde
    los blobs que el `git add -A` previo había dejado en la base de objetos
    (`git fsck --unreachable`, identificándolos por marcas del contenido), y el
    árbol restaurado da los mismos 4398. La lección es doble: **un comando
    destructivo no se encadena detrás de uno que puede fallar**, y
    `prettier --write` sobre un directorio entero no es una pasada documental.

47. ✅ **Tanda sin código: el dominio del correo, la ejecución de B y el
    material para la aceptación visual** (18-11). Ningún PR, ningún despliegue
    — lo que había que hacer era operación y preparación, no cambiar el
    producto.

    **El dominio dejó de ser una laguna, con su alcance medido.** El 17-11 lo
    dejé en «pendiente» porque la respuesta vive en la cuenta de Resend, a la
    que no accedo. Hay una fuente que no necesita credencial —el **DNS
    público**, que es lo que mira un servidor cuando recibe— y dice que en los
    **cinco nombres consultados** no hay nada de Resend: sin DKIM, sin `send.`,
    con el SPF del registrador y sin DMARC.

    **Corregido el 19-11 tras la revisión**, porque mi redacción estiraba el
    dato: escribí «no está configurado para enviar» y «hoy no se puede enviar
    aunque llegara la clave», y eso es más de lo que una ausencia en cinco
    nombres sostiene. Los cinco son los que Resend usaba cuando lo escribí, y su
    documentación advierte que para dominios creados después de agosto de 2026
    **puede pedir CNAME** en vez del par MX/TXT. Lo que acredita es **ausencia
    en lo consultado**; la **configuración exacta** y el **estado del
    proveedor** siguen desconocidos. El paso concreto no cambia: añadir el
    dominio en Resend y publicar los registros que muestre su pestaña.

    **La ejecución de B queda escrita y no ejecutada.** El padrón identifica por
    **id de servidor**, que sólo existe tras el registro, así que el orden es
    forzoso y el hueco de dos pasos es deliberado. Se obtiene el id con una
    consulta de **sólo lectura** que devuelve el id y nada más, con el correo
    pasado por entorno para que no quede escrito. Y un dato que ahorra un
    despliegue: `GUIDE_PILOT_USER_IDS` vive **sólo en la API**, así que
    incorporar a alguien redespliega **un** servicio.

    **El material para la aceptación visual son 18 pantallas** en el orden en
    que una persona conoce el producto, con una cuenta sintética FREE **fuera
    del padrón** — lo que verá alguien **antes** de B, que es justo lo que hay
    que mirar. Separa lo funcional ya aceptado de **diez decisiones**.

    **Y la revisión destapó algo que no buscaba**, que es lo que suelen hacer
    las revisiones: **el producto ofrece comprar en dos sitios** —el muro de
    Patrones y Mi plan, con importes y botones de «Actualizar a Pro»— mientras
    los cobros están cerrados y el piloto dice que pagar queda fuera. Las cinco
    variables de Stripe **están presentes** en la caja servida, así que **no
    puedo afirmar que pulsar no haga nada**, y **no lo pulsé**: iniciar un flujo
    de compra no es algo que haga por mi cuenta. La landing ya resolvió esto con
    un aviso de «No disponible para compra»; dentro del producto no hay nada
    equivalente. Es la única de las diez que yo resolvería **antes** de invitar a
    una persona real.

    **Dos frases residuales, corregidas en la pasada normal** como pedía §69: la
    fila agregada del runbook contaba B entre las editoriales y etiquetaba el
    bloque como producción —de modo que B aparecía dos veces con dos impactos
    distintos en la misma tabla—, y el «No podrá» del piloto describía un
    permiso que no existe donde lo que hay es **ausencia de oferta en la
    interfaz**.

    **Y la sonda volvió a romperse por el escapado**, como el 17-11: daba
    «ausente» para `PSICO_ENV`, que es imposible. El control negativo la pilló.
    Repetida pidiendo **sólo nombres** de variables —nunca valores— y con los
    dos controles.

48. ✅ **La interfaz dejó de ofrecer lo que el producto no puede dar** (19-11).
    La revisión visual del 18-11 destapó la contradicción más visible que tenía
    el producto: **ofrecía comprar en dos sitios** —el muro de Patrones y Mi
    plan, este último con importes y botones— mientras el piloto dice que pagar
    queda fuera y los cobros están cerrados. Y no era estético: el recorrido
    llegaba a `createCheckoutSession`, que **crea un cliente en el proveedor y
    guarda su identificador** antes de devolver la sesión. Una persona podía
    empezar una compra que nadie quería abrir.

    **La tentación era arreglarlo en la pantalla, y no basta**: dos sitios que
    deciden por separado acaban contradiciéndose, y el que manda —el servidor—
    se queda sin arreglar. Así que la decisión se resuelve **una vez** en el
    servidor y viaja en el contrato: `PlanResponse.purchases` y
    `PatronesResponse.purchases` la publican, y las pantallas la obedecen con
    `?? false`, porque la ausencia de un permiso no es un permiso.

    **La puerta falla cerrada, y la asimetría es deliberada.** Sólo un sí
    explícito y legible abre; la ausencia, la cadena vacía, un «off» y
    **cualquier valor ilegible** cierran. Es la lección del agujero que tuvo la
    guarda del correo dos días antes, donde «nadie la configuró» y «alguien la
    configuró mal» compartían estado y en producción eso caía en abierto. Aquí
    el daño de equivocarse por el lado abierto es mayor, así que ninguna forma
    de no haber dicho que sí cuenta como un sí. `flagEnabled` no servía: colapsa
    el valor ilegible en el valor por omisión, de modo que una errata se vuelve
    indistinguible de una decisión.

    **La guarda vive en el único punto que llama al proveedor** y **antes** de
    elegirlo — la implementación de Stripe empieza escribiendo en nuestra base,
    así que una guarda dentro del proveedor llegaría tarde—. Cubre las dos
    rutas. Comprobado con **proveedor sustituido**: cero llamadas, y **cero
    métodos de Prisma** salvo la relectura que hace la autenticación. Y por
    HTTP, sobre el stack real, las dos rutas dan **503 `PURCHASES_CLOSED`**; sin
    la guarda esa misma prueba da **500**, porque intenta llegar a Stripe.

    **Lo que NO toca:** consultas de plan y consumo, facturas, portal,
    cancelaciones, reactivaciones, webhook y el pago de una sesión de terapia.
    Cerrar la entrada no deja a nadie dentro sin salida. **Y no se retiró
    ninguna credencial** para conseguirlo: son dos cosas separadas a propósito.

    **Dos etiquetas más, de la misma revisión:** «Tu progreso de
    **comprensión**» sobre cinco contadores de actividad pasa a «**Tu
    actividad**» —todo el programa V2 se dedicó a separar aprendizaje de mundo
    interior, y ese título los volvía a juntar en la primera pantalla— y el chip
    de la fila de lectura pasa de «+ comprensión» a «**+ evolución**», que es su
    destino real.

    **11 mutaciones, 11 muertas**, más una sobre el E2E que demuestra que esa
    prueba se gana su sitio.

49. ✅ **Tres notas mías que no sobrevivieron a medirlas** (19-11), y conviene
    decirlo porque es la tercera tanda seguida en que el instrumento falla antes
    que el producto:
    - **«Escuchar no tiene material detrás»** — falso. El manifiesto que sirve
      staging para el capítulo 1 dice que el **podcast está `AVAILABLE`**
      (edición de demostración, 52 s); el audiolibro y el video están
      `COMING_SOON`. Así que «Escuchar» está habilitado porque hay algo que
      escuchar, y «Ver» aparece deshabilitado con «Próximamente» porque el video
      no existe. **El lector ya distinguía las dos cosas.**
    - **«Contadores de audiolibros y podcasts que no existen»** — el supuesto
      cae con el anterior. No se añade etiqueta de disponibilidad a la tarjeta
      de Mi Evolución, y es deliberado: la disponibilidad es **por capítulo** y
      esa tarjeta recibe totales.
    - **«Dos muros de cifrado seguidos»** — es **uno**. El mismo desbloqueo
      deriva las dos subclaves y el proveedor está montado sobre todo el panel.
      Los vi los dos por no haber abierto ninguno.

    La cuarta, que el tema de Eco repite el nombre de una experiencia archivada,
    se retira por otra razón: una coincidencia no justifica un cambio editorial
    sobre contenido aprobado.

50. ✅ **La incorporación de un participante son DOS cosas, y el orden importa**
    (19-11). El procedimiento de B decía «sólo la API» de toda la incorporación,
    y eso describe **el padrón del guía**, no el paso del correo: su dirección
    va en `EMAIL_ALLOWLIST`, que viven **API y worker** —el digest semanal lo
    manda el worker—. Y el correo va **antes del registro**, por una razón
    medible: al registrarse se dispara la verificación de su cuenta, así que sin
    su dirección autorizada ese mensaje se retiene y ella se queda con una
    cuenta sin verificar y sin saber por qué. Siete pasos, cada uno con qué
    comprobar.

    **Y retirar el acompañamiento no la deja sin recuperación**: ninguno de los
    tres niveles toca `EMAIL_ALLOWLIST`. Mientras su cuenta exista, su cuenta
    tiene que poder recuperarse — su diario está cifrado con una clave derivada
    de su contraseña, y nadie puede devolvérsela.

51. ✅ **El diagnóstico del correo pasa de una pregunta a cuatro** (19-11): lo
    que se observa en el **DNS**, los registros que pide **la cuenta**, la
    **verificación** del proveedor y la **recepción real**. La primera está
    comprobada; las otras tres no. Presentar la primera como prueba de la
    configuración de Resend era colapsarlas — alguien pudo añadir el dominio y
    no publicar los registros, y en ese caso la segunda ya está contestada y
    nosotros no lo sabemos.

    **Y no se escribe una receta genérica de registros**: la documentación del
    proveedor advierte que para dominios creados después de agosto de 2026 puede
    generar CNAME en vez del par MX/TXT, así que lo que vale es lo que muestre
    la pestaña de registros de ese dominio. Lo que sí queda dicho es **qué no
    hay que tocar**: el SPF y los MX del ápice son el reenvío del registrador y
    se conservan, porque los registros de envío van en un subdominio.

52. ✅ **La prueba del cierre de compras detecta ahora invertir las ramas** (19-11),
    que es el hueco que dejó #864 y el que más importaba de esta tanda. Las
    afirmaciones eran de **texto por posición** sobre el fichero: comprobaban que
    aparecieran el aviso de propuesta y el botón de contratar, no **cuál de los
    dos** cuelga de cada rama del ternario. Reproducido: intercambiando las dos
    ramas —de modo que una cuenta con compras cerradas viera el botón— la prueba
    seguía en verde.

    Una afirmación de texto no puede cerrarlo, y conviene decir por qué en vez de
    añadir más patrones: el fichero contiene las dos ramas siempre, así que
    cualquier recuento de apariciones sale igual con el ternario del derecho y del
    revés. Lo único que ata una rama a un valor es **montar el componente con ese
    valor**, y para montarlo hay que poder importarlo — de ahí que
    `PurchasesClosedNotice`/`UpgradeCard` y `PaywallCard` salieran de sus páginas
    de servidor a componentes propios, **verbatim**, sin cambiar una palabra de
    copy ni una clase.

    El estado cerrado exige ahora que **no haya botón de contratar ni
    `<form>`** —las dos, porque un botón retirado dejando el formulario sería
    otra forma del mismo defecto— y el abierto, que sí los haya. Y hay **control
    contrario**: con las compras abiertas no puede aparecer «Sin contratación
    disponible» ni el aviso de propuesta, que es lo que atrapa un cierre
    permanente disfrazado de arreglo. **5 mutaciones, 5 muertas** (invertir y
    abrir siempre, en las dos pantallas). Lo que la prueba de contrato conserva es
    sólo lo que un render no puede ver: el `?? false` de las dos páginas, la
    ausencia de `?? true`, y que **nadie más** importe `createCheckoutAction`.

53. ✅ **El tour espera en Inicio, y el libro se conserva** (19-11). Las dos
    mitades, que es lo que pedía el encargo: quien elige un libro al terminar el
    onboarding sigue aterrizando en **su capítulo**, porque es lo que pidió, y el
    tour ya no aparece encima. El problema no era que tapara el texto: era que su
    **paso 1 de 5 dice «Tu Inicio · Este es tu punto de partida cada día»**
    mientras la persona mira otra pantalla. Los cinco pasos describen la
    navegación, y la navegación se entiende desde Inicio.

    **Se pospone, no se cancela**, y eso es una propiedad comprobada, no una
    intención: `tourCompletedAt` sigue en nulo —nadie lo vio ni lo saltó— y hay
    una prueba de que `completeTour` **no** se llama mientras espera. La primera
    vez que esa persona pase por Inicio, ahí está. `resolveOnboardingGate` sigue
    contestando **quién** lo ve; el predicado nuevo contesta **dónde**, que es una
    pregunta de navegación y por eso se evalúa en el cliente.

    El control que separa comparar de «empieza por» está en las dos plataformas:
    con `startsWith` toda la aplicación sería Inicio y el arreglo no haría nada,
    así que `/dashboard-admin` tiene que dar falso. En móvil la ruta de Inicio es
    `/` —los segmentos entre paréntesis de expo-router no salen en el pathname—, y
    sin ruta el predicado **falla hacia esperar**, que es el lado seguro: el tour
    se retrasa en vez de marcarse visto.

54. ✅ **La biblioteca explica por qué hay una sola obra** (19-11), con la regla
    donde no puede divergir. Una línea sobria sobre la rejilla, y **sólo** cuando
    el catálogo entero —vista catálogo, sin búsqueda, sin categoría, sin autor—
    tiene una obra publicada. La implementación obvia y equivocada es `total === 1`:
    mostraría la nota cuando alguien filtra hasta un resultado, que es cuando es
    más falsa. De las **4 mutaciones**, dos son exactamente ésa (retirar la
    comprobación de vista y retirar la de filtros).

    La regla vive en `@psico/types` porque web y móvil pintan la misma pantalla y
    una condición duplicada acaba divergiendo; su prueba vive en el workspace que
    la consume, como `text-features`. Y ahí saltó **una trampa del instrumento**,
    la tercera en pocas tandas: la primera pasada informó tres supervivientes
    porque la prueba web consume el paquete **compilado** —`turbo.json` declara
    `test → dependsOn: ["^build"]`— así que mutar la fuente no hacía nada hasta
    reconstruirlo. Reconstruido dentro del bucle, las cuatro mueren.

55. ⚠️ **Revertir la API a una imagen anterior a #864 reabre las compras** (19-11),
    escrito donde se decide una reversión y no en una bitácora. Una imagen
    anterior **no conoce** `BILLING_PURCHASES`: no es que la lea y la ignore, es
    que su código no tiene la guarda, así que poner la variable en `off` no
    ayuda. Y el candidato de reversión que el runbook §3.1 nombra para la API
    (`21f10095`) es justo una de ésas. Revertir **sólo la Web** tampoco sirve:
    una Web anterior tampoco pinta el cierre, y una Web nueva contra una API
    vieja recibe `purchases` ausente y cierra por `?? false` —la pantalla queda
    bien y el servidor abierto—.

56. ✅ **Y una nota mía que necesitó dos vueltas** (19-11): escribí que el podcast
    de C01 «existe, así que Escuchar sí tiene material», lo cual retiraba una
    observación falsa y dejaba otra a medias. Medido con una cuenta FREE contra la
    API servida: ese recurso es **`PRO_ONLY`** y devuelve
    `403 · PRO_REQUIRED`. Así que para el piloto FREE no hay nada que escuchar —y
    **el lector ya lo dice honestamente**, con «El podcast es parte de Pro» y
    «Puedes seguir leyendo el capítulo completo», sin ofrecer contratar. No hay
    cambio de código que hacer; sí había una corrección documental. Una
    demostración de 52 s detrás de Pro **no amplía el piloto FREE ni sustituye el
    audio editorial definitivo**.

57. ⚠️ **La receta de reversión decía algo que no se podía ejecutar** (19-11),
    y conviene ser exacto con el motivo. El runbook proponía «retirar las
    credenciales del proveedor» para revertir a una API anterior a #864
    manteniendo las compras cerradas. Eso no deja el servicio con las compras
    cerradas: lo deja **sin arrancar**. Las cinco `STRIPE_*` están declaradas
    `z.string().min(1)` en `env.schema.ts`, y lo están en `21f10095`, en
    `c19358a4` **y en `main` hoy** — comprobado en los tres. **No es una
    limitación del candidato: es el esquema de entorno, y nunca funcionó en
    ninguna imagen.** Vaciarlas tumba Eco, el lector y el diario junto con el
    checkout.

    **Y medir el inventario destapó algo peor que la frase.** De las **tres**
    imágenes conservadas de la API —leídas por las dos vías, `list_rollback_images`
    y `docker images` en el VPS, que coinciden— **sólo la que está sirviendo
    lleva la guarda**; y `21f10095`, el candidato que el runbook nombraba,
    **ya no existe**: la retención se lo llevó. Así que hoy **no hay reversión
    de API que mantenga las compras cerradas**. La Web sí la tiene: `c19358a4`
    está conservada y lleva la interfaz cerrada.

    El criterio para elegir deja de ser la fecha, que es lo que la revisión
    señaló: la etiqueta **es el SHA del commit**, así que
    `git merge-base --is-ancestor c19358a4 <etiqueta>` lo contesta exacto. Y el
    esquema no estorba: **cero migraciones** entre `85ab7c86` y `0ae5db7d`, de
    modo que lo que bloquea es la guarda y nada más.

    En su lugar hay **tres opciones con su estado honesto** (§3.0bis): revertir
    **la Web** si el defecto es suyo (ejecutable hoy); **rehacer hacia
    adelante** fijando `git_commit_sha` a un commit sano y devolviéndolo a
    `HEAD` (**no ensayado**, y por eso escrito como el siguiente acto concreto,
    no como recuperación disponible); o **aceptar una API sin guarda** por una
    ventana acotada manteniendo la Web en una imagen con guarda — lo que deja
    **ninguna pantalla ofreciendo contratar** y sólo el endpoint abierto. Esto
    último sí está comprobado: una API anterior no publica `purchases`, y las
    dos pantallas resuelven la ausencia hacia cerrado con `?? false`, fijado por
    prueba. **No se ejecutó ninguna reversión ni se tocó ninguna credencial.**

58. ✅ **Una respuesta antigua ya no describe el catálogo de ahora** (19-11), en
    la Biblioteca móvil. La nota de «una sola obra» se decide con cuatro datos;
    tres salían del estado vivo y el cuarto —el total— de la última respuesta
    que llegara, fuera cual fuera la consulta que la pidió. Buscar algo que
    devuelve **una** obra, borrar la búsqueda y recibir esa respuesta **después**
    dejaba diez libros en la rejilla con «por ahora una obra publicada» encima.

    Dos mitades: libros, total y **la consulta que los produjo** viajan ahora en
    una sola pieza de estado, y una respuesta que dejó de ser la vigente se
    descarta entera. Reproducido con las promesas resueltas a mano, sin depender
    de temporizadores. **3 mutaciones, 3 muertas**, y los dos controles
    —catálogo que de verdad tiene una obra, búsqueda vigente con un resultado—
    siguen pasando, así que la prueba no es vacua.

    Y un dato que el ensayo destapó de paso: **el montaje dispara dos
    peticiones**, porque al recibir las categorías cambia la identidad de `load`
    y el efecto vuelve a correr. Hay más peticiones en vuelo de las que parece,
    lo que hace la carrera menos teórica de lo que sonaba.

59. ✅ **El comprobador de destinatario usa el criterio del servicio** (19-11).
    Leía `PSICO_ENV` a pelo mientras `ResendService` resuelve con
    `resolveEnvironment()`, que recorta, pasa a minúsculas y en una caja
    desplegada rechaza cualquier palabra que no sea `production` o `staging`.
    Con `PSICO_ENV=" Production "` y sin lista, los dos caminos dan respuestas
    **opuestas** —el servicio abre, el guion decía que no sale—, y justo en el
    entorno donde la guarda abre, que es donde equivocarse cuesta más.

    Ahora carga el **mismo módulo compilado** del que el servicio saca su
    entorno. Comprobado dentro de los **dos** contenedores, con el control
    positivo y con el caso del entorno con adorno; y fijado por prueba que el
    guion no vuelve a leer la variable por su cuenta. **La política de
    destinatarios no cambia**, la dirección sigue entrando por stdin y la salida
    sigue sin imprimir direcciones ni valores. El guion dice ahora, en su
    cabecera, cuáles son las **tres afirmaciones distintas** que no hay que
    colapsar: que la guarda permitiría esa dirección, que el proveedor funciona,
    y que el mensaje llegó.

#### La siguiente ejecución hacia producción

Cinco cajones, y la diferencia entre ellos es quién puede moverlos.

**1 · Integrado y servido** — base `c19358a4`, con #864 dentro. Esta tanda
**sí** añade un PR y **sí** cambia el producto: cierra el hueco de verificación
que dejó #864 y resuelve las cuatro decisiones visuales que quedaban.

**Un solo despliegue, y por la razón de siempre** — no por igualar SHA. Los
cuatro cambios son del **cliente**: los dos componentes extraídos de sus páginas
de servidor, el predicado de la ruta del tour y la nota de la biblioteca. **La
API y el worker no se tocan**, así que conservan su artefacto; el móvil va en el
mismo commit y sale cuando salga su build.

Y conviene decir lo evidente sobre lo que arregla: la prueba de #864 **estaba
verde y no medía lo que decía medir**. Que un trinquete pase no dice nada si
afirma por posición de texto sobre un fichero que contiene las dos ramas. Es la
misma lección de la tanda anterior con la guarda del correo —un mecanismo
comprobado en un solo caso— aplicada esta vez al instrumento.

**La pareja de reversión, releída el 19-11 — y ya no es la que decía §65.**
`21f10095` **ya no existe**: la retención se lo llevó. El inventario vigente y
el criterio para elegir están en
[el runbook §3.0](docs/deploy/coolify-runbook.md), y el saldo es que **hoy no
hay reversión de API que mantenga las compras cerradas** (sólo la imagen viva
lleva la guarda); la Web sí, con `c19358a4`. Sigue sin haber preferencia
general por revertir Web: se revierte el servicio que tenga el defecto. Y que
un cambio no traiga migración dice algo de la base y **nada** del contrato
entre los dos procesos.

**El commit integrado, el artefacto servido y la fecha de observación son tres
cosas**, y conviene no colapsarlas: un commit de documentos no cambia la
aplicación, y un artefacto cuyo SHA coincide con el de ayer puede estar ejecutando
otra configuración. El artefacto de esta tanda, su hora y su `ready` quedan leídos
del contenedor en Notion §68.

**Y una nota sobre el bloqueo de esa integración**, porque la palabra importa. El
trabajo `Typecheck` murió con `exit 134` y «heap out of memory», y lo llamé
intermitente antes de medirlo: **se reproduce**, dos reintentos y dos fallos, sobre
un árbol cuyo código era **idéntico** al que ya había pasado dos veces (`git diff`
entre `954265bb` y `2f77bfcd`, vacío). La primera pasada de `tsc` en `apps/api`
—923 ficheros, y el script corre dos— pica en **795 MB** con `.tsbuildinfo` en
disco y en **2,86 GiB en frío**, que es lo que ve el runner siempre, porque
`typecheck` no declara `outputs` y Turbo no le restaura nada. #855 le da 6 GiB **sin
debilitar la puerta**: mismos ficheros, mismo compilador, un error de tipos sigue
rompiendo el trabajo. Y queda escrito en el workflow que, si vuelve a morir, el
arreglo **no es subir el número otra vez**.

**2 · Aprobado, ejecutado y verificado** — el **archivado** (#839), los **cinco
borradores**, la **decisión A** del 12-11 (firmada por ti, publicada) y su **UAT
completa**: las cinco recorridas escena a escena, MG01 y MG04 el 12-11, MG02,
MG03 y MG05 el 13-11. Las cinco en `PUBLISHED`, el capítulo ofreciendo cinco, y
los controles de audiencia en pie. Este cajón se vació.

**Del modo guiado sólo queda B**, que es tu decisión y no tiene trabajo técnico
por delante: el control está medido —una cuenta fuera del padrón recibe `503` al
iniciar, `404` en `/experiences/mine` y `available: false`— y la maquinaria está
probada de punta a punta.

**Su alcance cambió el 13-11 por la noche, y para mejor.** Lo que escribí a
mediodía —«8 de 10 capítulos ofrecen la pestaña y sólo C01 se puede recorrer»—
describía dos cosas distintas con una frase. Medido: la **pantalla** ya no ofrece
la pestaña donde no hay nada publicado (#848, verificado sobre lo servido: C01 sí,
los capítulos 3 y 10 no), y la **API** sí deja empezar cualquiera de las 50, con
sesión real y paso completado, porque el libro mayor del guía no cuelga del CMS.
Así que B abre hoy **lo que C01 publica**, y no siete salas vacías. El cambio
mínimo para limitar también el inicio queda documentado y **no se propone**:
ataría el libro mayor educativo a un estado editorial, y archivar una Experience
rompería el recorrido de quien ya lo empezó.

**3 · Pendiente de un insumo externo** — **Sentry** (`SENTRY_DSN`), **Google**
(`GOOGLE_CLIENT_ID`, que puede quedar fuera del piloto), el **canal del aviso de
respaldo** (un destino autorizado) y el **ensayo de nivel 4** (un VPS temporal).

**El correo salió de este cajón el 19-11.** Los tres insumos que lo bloqueaban
están resueltos: la **bandeja** existe (`qa@syntavera.dev`, buzón compartido real,
comprobado que recibe), el **dominio** está **verificado** en Resend con sus
cuatro registros publicados, y la **credencial** está creada con permiso de sólo
envío y limitada a `feelverse.app`. Y está **instalada**: Jorge pegó su valor
en los dos recursos el mismo 19-11 —una intervención manual hecha una vez, no
una política— y el recorrido se cerró con recepción real (#868).

De paso quedó escrito un destino plausible para el **aviso de respaldo**, que
seguía esperando «una dirección autorizada»: `soporte@syntavera.dev` ya existe y
lo sería. Es una decisión, no un trabajo.

Sentry y Google siguen comprobados ausentes en los tres recursos y dentro del
contenedor servido — y la segunda lectura importa, porque el token de lectura
redacta los valores, mientras el contenedor distingue «ausente» de «vacía».

**4 · Pendiente de una decisión del propietario** — del paquete editorial quedan
**cinco** de las ocho (la 3 el 12-11, la **1 y la 2 el 13-11**) más la **propuesta
comercial** de su §8.

**Las dos que bloqueaban el piloto están ejecutadas**, y la segunda **no necesitó
ninguna firma nueva**. Lo que yo había escrito aquí —que «pide una firma nueva»
porque las cinco actas llevan el SHA del canónico dentro del payload firmado— era
cierto en la premisa y **falso en la conclusión**: cada acta valida contra **la
revisión que firmó**, y `v1.0` sigue congelado con sus cinco manifiestos. El
canónico se reabrió como `v1.1`, las cinco actas siguen válidas, y de las tres
preguntas que el paquete llevaba dentro dos se contestaron solas (coexisten las dos
revisiones; no hay que volver a firmar) y la tercera —pasar del espejo legado a
Content Core— se ejecutó conservando el avance de las nueve sesiones vivas.

**B ya no va detrás de nada, y desde el 17-11 tampoco le falta la propuesta.**
Está redactada entera en [el piloto mínimo §8](docs/product/piloto-minimo.md):
una pregunta de sí o no, con **recomendación de sí**, audiencia y **tamaño** (tres
personas, de una en una), entrada por el flujo normal, alcance en lenguaje de
producto, duración (dos semanas por persona, tope de seis), seis señales de
evaluación, cómo pide ayuda, y **tres niveles de retirada** del acceso. Ejecutarla
es **añadir ids a una lista que ya existe**, en un modo que ya está puesto: ni
cambiar de modo, ni tocar el interruptor de C01, ni desplegar código.

Un dato operativo que conviene conocer antes de decidir: el padrón identifica por
**id de servidor**, que sólo existe después de que la persona se registre. Así
que hay un hueco deliberado —se registra, lee, y su id entra en un segundo
paso—, y no es un fallo: es el orden que impone identificar a alguien por quien
es y no por lo que escriba en un formulario.

Su decisión acompañante **se encogió** hasta casi desaparecer: desde #848 los
capítulos sin nada publicado no ofrecen pestaña, y desde #852 quien tenga un
recorrido propio en el capítulo la conserva. La pregunta que queda es si eso
basta.

**5 · Ejecutado y comprobado, que no cambia nada servido ni lo cambiará** — la
puerta del ensayo, la matriz comercial, la reproducción del Dúo, el precio del
recurso del nivel 4 y el paquete de revisión del contenido. Son hallazgos y
documentos, no despliegues pendientes.

**Producción sigue sin existir como recurso.** El DNS pre-apuntado, una
aplicación sana en staging y una copia restaurable son **avances parciales**, y
conviene no leerlos como producción a medias: el proyecto de Coolify tiene tres
aplicaciones y las tres son de staging.

**El plan ejecutable de producción, con lo que queda** (las siete puertas viven
en [el runbook §4](docs/deploy/coolify-runbook.md), y aquí va sólo su saldo,
actualizado el 09-12 por la tarde, para no tener dos listas que puedan discrepar):

| Puerta                                | Saldo                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 · staging validado y estable        | ✅ **cerrada el 2026-12-09** con la aceptación visual de Jorge («Acepto el conjunto», material del 24-11, `46878ca5`). Antes quedaba sólo eso: el **correo se había cerrado el 19-11** con recepción real y recuperación completa                                                                                                                      |
| 2 · límites medidos                   | ✅ cerrada el 07-11 · no se vuelve a contar                                                                                                                                                                                                                                                                                                            |
| 3 · versión de PostgreSQL             | ✅ cerrada el 07-11, fijada por digest · no se vuelve a contar                                                                                                                                                                                                                                                                                         |
| 4 · respaldo con restauración         | ✅ hecha, y desde fuera del servidor el 06-11                                                                                                                                                                                                                                                                                                          |
| 5 · artefacto por SHA, nunca `latest` | ✅ hecha                                                                                                                                                                                                                                                                                                                                               |
| 6 · reversión de nivel 1 ensayada     | ✅ **ensayada el 2026-10-24**. La condición del 19-11 —ninguna candidata de API con la guarda de compras— se cerró esa misma tarde (runbook §4, fila 6)                                                                                                                                                                                                |
| 7 · nivel 4 ensayado                  | ✅ **ensayado el 2026-12-09** con la autorización de Jorge (hasta US$ 15 en total): staging reconstruido en una caja nueva desde el respaldo de R2, los seis resultados comprobados y la instancia borrada (US$ 0,036); la baja del proyecto vacío espera la confirmación por correo del titular ([ficha §2.2](docs/operations/tramo-a-produccion.md)) |

Así que el camino a producción no tiene pasos técnicos ocultos. Desde la tarde
del 09-12 **las siete puertas están cerradas**: la 1 con la aceptación visual y
la 7 con el ensayo de nivel 4. Cerrar las puertas no prepara producción. Detrás de las puertas siguen el
resto del orden de [la ficha §5](docs/operations/tramo-a-produccion.md): Sentry,
los avisos, la capacidad, los textos públicos y el correo de producción. Nada de eso
se desbloquea escribiendo código.

#### Lo que pide una decisión tuya

> **Desde el 2026-11-23 la lista vigente es
> [la ficha de decisiones](docs/operations/tramo-a-produccion.md).** Lo de abajo
> es antecedente: explica cómo se llegó, y su recuento quedó superado.

El token de Coolify **ya no está en esta lista**: se recuperó el 05-11 y con él se
desplegó Web y se activó el push web. Quedan nueve, con su recomendación y su efecto
en **[la matriz de F3](https://claude.ai/artifact/UtBZxMUDiqSuSwY3mGh5ah)**:

1. **El correo ya no está aquí: se cerró el 19-11.** Una persona que olvida su
   contraseña **la recupera** — recepción real en la bandeja principal,
   contraseña nueva y acceso con ella, más el aviso del worker. Aceptado por el
   propietario. La tarea aparte que quedaba —
   [pedir otro enlace de verificación](docs/product/tarea-reenvio-verificacion.md)—
   está implementada en #870; su recepción positiva sigue pendiente de una
   identidad de pruebas sin verificar dentro de la lista de destinatarios. **No**
   condiciona el piloto.

   → El estado del correo, en
   [docs/operations/correo-insumos-pendientes.md](docs/operations/correo-insumos-pendientes.md).

2. **`SENTRY_DSN`** — sin él, un fallo en el piloto se investiga a ciegas.
3. **`GOOGLE_CLIENT_ID`** — puede quedar fuera del piloto: sin clave el producto
   sencillamente no ofrece el botón, que es un estado honesto.
4. **Material de audio y video** — con su propuesta concreta en 5.6, para no
   decirlo dos veces.
5. **Las seis decisiones editoriales y comerciales, juntas** — con su propuesta
   lista, como pide el bloque. El detalle vive en
   [la bitácora del 07-11](docs/informes/uat-2026-11-07-build-microguias-duo.md)
   y en [el inventario editorial](docs/product/inventario-editorial.md); aquí va
   lo que hay que decidir. La séptima pieza que pedía el bloque —la propuesta
   comercial— es el punto 6 de esta misma lista, porque arrastra condiciones que
   no son editoriales.
   1. ✅ **La sinopsis de _EEC_: EJECUTADA el 13-11.** La obra publicada ya no
      se presenta con el marcador «Sinopsis en revisión editorial.»: lleva el
      texto del inventario del 04-11, derivado de los títulos de sus propias
      partes y capítulos, sin añadir ninguna afirmación que el libro no haga.
      Aplicada con comparar-y-fijar y verificada por SHA en el fichero, en la
      fila y en la API.
   2. **El vínculo sucesor del Dúo**: se propone
      `eec-c1-emocion-informa-no-manda@1`, porque su propia descripción —separar
      sentir, interpretar, querer hacer y elegir en una situación cotidiana y
      leve— es literalmente lo que piden los campos del Dúo. La sucesión no es
      editar el mapping: hay que **publicar `@3`**, **archivar `@2`** y **mover**
      la entrada de elegibilidad, conservando las actividades históricas, que
      siguen resolviendo por pin.
   3. ✅ **Las cinco microguías de C01: CERRADAS el 12-11, y su UAT el 13-11.**
      Aprobaste A, la firmaste con tu clave, se publicaron, y las cinco se
      recorrieron escena a escena en pantalla. Las cinco en `PUBLISHED`; el
      capítulo ofrece cinco. **Quedan dos cosas, y las dos son tuyas:**
      - **B** — abrir la audiencia más allá de QA. Sin trabajo técnico por
        delante **y sin nada por delante en esta lista**: los puntos 1 y 4 se
        ejecutaron el 13-11. Su alcance se midió a mediodía y **se corrigió dos
        veces**: la pestaña ya no aparece donde el capítulo no publica nada
        (#848) y quien tenga un recorrido propio en el capítulo la conserva
        (#852), así que B abre **lo que C01 publica** y no siete salas vacías.
      - **La pestaña de los otros siete capítulos** — la decisión **se encogió
        hasta casi desaparecer**: desde #848 esos capítulos no la ofrecen y
        desde #852 el historial propio no se pierde al cambiar la oferta. Queda
        sólo si eso basta o si se prefiere alguna otra señal. Las dos opciones y
        su coste siguen en el [piloto mínimo](docs/product/piloto-minimo.md).
      - **Y un límite que conviene tener dicho**: esconder la pestaña **no es un
        límite en la API**. Medido el 13-11, `POST /api/guide/sessions` deja
        empezar un recorrido de C02 sin Experience publicada, con sesión real.
        Es deliberado: el libro mayor educativo no cuelga del CMS.

   4. ✅ **Los dos bloques de _EEC_: CERRADOS el 13-11, y sin firmas nuevas.**
      El de C05 ya estaba corregido. El de C01 —la **nota editorial interna**
      bajo «Referencias **de trabajo**»— se ejecutó reabriendo el capítulo como
      revisión **`v1.1`**: encabezado «Referencias», la nota del gestor
      bibliográfico retirada, y las 21 entradas con su texto y su orden
      intactos. **Mi aviso anterior era equivocado y conviene dejarlo dicho**:
      escribí que pedía una firma nueva porque las cinco actas llevan el
      `canonicalSha256` dentro del payload firmado. La premisa es cierta; la
      conclusión, no — cada acta valida contra **la revisión que firmó**, y
      `v1.0` sigue congelado con sus cinco manifiestos. Las cinco actas del
      12-11 **siguen válidas**, y lo que había que adaptar era el código que sí
      leía el fichero vivo del capítulo. Aplicado en staging: 187 bloques,
      exactamente dos diferencias, 49 marcas de énfasis conservadas, cero
      asteriscos visibles, y el avance de las nueve sesiones vivas intacto.
   5. **Las otras dos obras.** Lo que falta de cada una es **material y
      preparación editorial, no la decisión de si pertenecen al producto**: el
      alcance editorial final incluye las tres obras, y la autoría está
      resuelta — _EEC_ y _Familias ensambladas_ son de Jorge Quizamanchuro,
      _Parejas que perduran_ de David Jaramillo. Hoy _Familias_ existe como
      fila, sin publicar, con tres capítulos y ninguna parte asignada;
      _Parejas_ todavía no tiene fila. El detalle, en el inventario. 6. **El primer recurso de audio o video.** Se propone **audio del capítulo 1
      de _EEC_**: es el capítulo gratuito al que llega cualquiera, y el camino
      del audio es el que más maquinaria valida de una vez —subida a R2, fila
      `Audio`, URL firmada con su vencimiento, barra del lector y metadatos de
      pantalla bloqueada—. Hace falta un fichero y tres datos: título, duración
      en segundos y, si existe, transcripción. Hoy: **10 bloques de video con 0
      archivos** y **0 filas de audio**.

   **Las ocho, juntas y con su propuesta**, en
   [docs/product/paquete-editorial-2026-11-07.md](docs/product/paquete-editorial-2026-11-07.md):
   cada una con qué está en juego, qué se propone, qué implica ejecutarla y
   **qué NO hace**.

   > **Corrección del 2026-11-09.** Aquí se leía que «la decisión A (publicar
   > las cinco Experiences) **sí está aprobada**». Es **falso**, y contradecía
   > al punto 3 de esta misma lista cuatro párrafos más arriba. La fuente
   > primaria registra «Aprobación autoral: BLOCKED — Pendiente de decisión de
   > Jorge», «Readiness para PUBLISHED: BLOCKED» y «Microguías aprobadas: 0»;
   > lo aprobado el 2026-09-03 es **implementar**, que no es publicar. **A y B
   > siguen siendo las dos decisiones del propietario.** La otra corrección de
   > ese párrafo sí se sostiene: mi afirmación de que dos versiones publicadas
   > del Dúo darían 404 era falsa — el resolutor devuelve `null`, silencio y no
   > error, y el acuerdo entre la entrada de elegibilidad y la plantilla es
   > **bidireccional**.

6. **Precios y apertura de cobros**, con sus seis condiciones. **Y una cosa menos
   urgente desde el 19-11**: la interfaz ya no ofrece contratar mientras estén
   cerrados, y el servidor rechaza el checkout. Abrirlos es poner
   `BILLING_PURCHASES` a un sí explícito, un acto deliberado que puede esperar a
   que las seis condiciones estén resueltas.

   > **Las tres fichas que preparan lo que queda**, para no reconstruirlo cada
   > vez: el tramo a producción con su coste y sus destinatarios en
   > [docs/operations/tramo-a-produccion.md](docs/operations/tramo-a-produccion.md);
   > la primera incorporación al piloto, con la invitación ya redactada, en
   > [docs/operations/piloto-b-primera-incorporacion.md](docs/operations/piloto-b-primera-incorporacion.md).

7. **La aceptación ESTÉTICA del conjunto.** La lista de decisiones está cerrada —
   diez de diez en
   [docs/product/aceptacion-visual-2026-11-18.md](docs/product/aceptacion-visual-2026-11-18.md),
   con cuatro resueltas en código, dos que decidiste manteniéndolas y cuatro
   retiradas al medirlas—, así que ya no hay preguntas sueltas esperando. Lo que
   queda es distinto y conviene no confundirlo: todo lo medido en octubre y
   noviembre es tipografía, contraste y qué dice cada pantalla, **no si el
   conjunto te gusta**. Eso no lo puede cerrar una medición.

   ✅ **Cerrada el 2026-12-09**: Jorge aceptó el conjunto (`46878ca5`, material
   del 24-11).

8. **Lo que queda de Círculos es editorial, no de proveedor.** El destino se
   decidió y se ejecutó el 06-11: funciona en OVH/Coolify. Lo que sigue abierto
   es que su única entrada productiva cuelga de `eec-c1-cuerpo-antes-que-mente@1`,
   un pin **retirado para inicios nuevos**, así que el CTA aparece sobre una
   página cuya acción principal no está disponible. Se cierra moviendo la
   elegibilidad a una de las cinco microguías vivas de C01 — un acto editorial
   con su propia aprobación, no una tarea de despliegue.
9. **El nivel 4 del rollback** —reconstruir en OVH tras perder el servidor— tiene
   ya su cimiento comprobado (06-11), su puerta de aislamiento ejecutable (#831,
   #835) y, desde el 09-11, **su coste cerrado con precios leídos**. Lo que pide
   una decisión es **el importe y el compromiso**: abrir un proyecto de Public
   Cloud en la cuenta de OVH.

   **El VPS no es el instrumento**, y ésa es la conclusión: su página no muestra
   tarifa horaria, ni plazo, ni alta, ni si el importe lleva IVA, y cada precio
   va precedido de «From» sin que nada defina qué cualifica esa palabra — los
   «$8,50/mes» de `VPS-2` son un **suelo, no una tarifa pagadera**. Se recomienda
   una instancia de **Public Cloud `d2-8`** (4 vCore / 8 GB) a **$0,0439/h**, que
   es la única candidata con esa forma y una cifra mensual sin plan de 12 meses.

   **Estimación condicionada** —no un techo contractual—: instancia $0,527 + IPv4
   obligatoria $0,038 = **≈ $0,57 excl. IVA por 12 h** (≈ $1,13 por 24 h). La
   versión anterior sumaba un volumen de 50 GB que **no hace falta**: `d2-8` ya
   los incluye. El importe real depende de la selección efectiva de región, red y
   recursos, que tiene que corresponder al presupuesto antes de contratar.

   Y conviene **no** presentar «unas horas y se destruye» como cierre de todos los
   cargos. Aquí hay una corrección de lo que escribí el 09-11: dije que «la página
   no contiene ninguna frase sobre borrar o detener una instancia», y eso era
   cierto de la página de **precios** y engañoso como respuesta — **la
   documentación de OVH sí lo explica**: borrar la instancia **termina su**
   facturación y **no borra automáticamente** almacenamiento, snapshots ni
   respaldos; una **IP flotante desasociada sigue asignada** hasta liberarla
   (≈ $2,33/mes). No es deducción: es lo documentado.
   Por eso el cierre tiene **seis pasos** y el último es comprobar la facturación
   del mes siguiente; y la evidencia se extrae **antes** de destruir nada, porque
   el detector y los registros viven dentro de la caja. El ensayo usará
   `pgvector/pgvector:pg18` **fijada por digest**. Detalle en
   [el runbook §3](docs/deploy/coolify-runbook.md).

#### Deuda de producto que sigue viva (de los arcos anteriores)

Video real y actividades reales en los capítulos (hoy cards mock) · subir los
m4a a R2 para que Modo Guía reproduzca · `expo-av` → `expo-audio` y
resaltado por carácter en móvil · Testcontainers para el E2E de la API.

📖 El roadmap del Mapa Emocional está en la tabla de Etapas 0–6 de arriba
(R = paper). El de infraestructura, en [docs/ROADMAP.md](docs/ROADMAP.md),
cuyo cuerpo es el audit de junio y lleva su propia advertencia de edad.

---

### Histórico — Sesión 57 (deploy ops, no código)

**🎉 Pulso v2 completo + audit cleanup ✅.** Tres caminos:

**Opción A — Deploy a Railway (recomendado):**

```bash
# Prerequisito para probar con users reales:
# - Aplicar 10 migraciones Prisma acumuladas desde S9
# - Configurar 6 envs: ANTHROPIC/OPENAI/DEEPGRAM/RESEND/REDIS/GOOGLE_CLIENT_ID
# - Smoke test cada endpoint en producción
# - Provisionar worker Railway service (running dist/worker)
```

**Opción B — Sprint deuda técnica UI (Reports + tests + paginación):**

```bash
git checkout -b feature/sprint-front-polish
# UI tests (Vitest + RTL setup + happy paths web)
# Reports UI: long-press / context menu en assistant msgs
# Thread title generation: cliente cifra el primer msg → POST /threads
# Paginación de mensajes en /eco/threads/:id
```

**Opción C — Sprint S11 PatternsModule (Pro feature):**

```bash
git checkout -b feature/sprint-s11-patterns
# Análisis de patrones del Diario: heatmap mood, tag clusters
# Pro-tier only. Reads DiaryEntry.mood/tags (plaintext en schema).
# Usa EcoModule (S10) para generar "insights" narrativos.
```

---

### Estado del repo al cerrar Sesión 11

- Back local: 33 rutas mapeadas correctamente bajo `/api/*` + 2 excluidas (`/health`, `/subscriptions/webhook`).
- Tests: 125/125.
- Front local: cliente web + mobile + cold-start mobile actualizados.
- Documentación: Plan v2 + ADR 0006 + Bitácora Sprint 0.A en `docs/informes/`.
- Sin commitear: cambios de Sprint 0.A + cambios de Sesión 9. Recomendado: dos PRs separados (`feat(api): UsersModule` y `feat(api): global prefix + Swagger + shared kernel`).
- ADRs: 0001–0006 escritos; 0007–0013 pendientes.

---

### Estado del repo al cerrar Sesión 10

- API en producción: 23 endpoints (sin prefix `/api`). Tests: 87/87.
- Código local sin commit: schema Prisma extendido + `@psico/types` extendido + `apps/api/src/users/` (12 endpoints) + 26 tests nuevos de UsersModule.
- Planes vigentes: `IMPLEMENTATION_PLAN_v2.md` (este es el válido); `IMPLEMENTATION_PLAN.md` y `BACK_AUDIT.md` quedan como referencia histórica.
- ADRs: 0001–0005 escritos; 0006–0013 pendientes (uno por sprint que los dispare).
