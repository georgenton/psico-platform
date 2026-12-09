import { z } from "zod";

/**
 * The sender used when nobody chose one.
 *
 * Exported so the health report can tell "chosen" from "defaulted" by
 * comparing against this exact value instead of keeping its own copy — two
 * copies of a default is how a report ends up disagreeing with the thing it
 * reports on.
 */
export const DEFAULT_EMAIL_FROM = "no-reply@feelverse.app";

/**
 * Una URL opcional, donde **una cadena vacía cuenta como ausente**.
 *
 * ── El defecto que cierra, encontrado arrancando la app de verdad ──────────
 *
 * `z.string().url().optional()` acepta `undefined` y rechaza `""`: una cadena
 * vacía no es ausencia, así que `.optional()` no la alcanza y `.url()` la
 * rechaza. El arranque muere con «SENTRY_DSN: Invalid URL».
 *
 * Y eso no es una rareza del ensayo: **así es como se escribe una variable
 * borrada**. Coolify guarda una variable que alguien vació como cadena vacía,
 * no la elimina; un `.env` escrito a mano dice `SENTRY_DSN=` para decir
 * «ninguna»; y los cinco campos de esta forma son justamente los que se apagan
 * — Redis, el DSN de Sentry, la base pública de R2 y las dos costuras de
 * destino. Apagar uno de ellos por la vía natural impedía arrancar, y el
 * mensaje —«Invalid URL»— no se parece en nada a la causa.
 *
 * Lo que esto NO hace: aflojar nada. Un valor presente sigue teniendo que ser
 * una URL, y ningún campo requerido se vuelve opcional. Sólo hace que la cadena
 * vacía signifique lo que significa para todo el que la escribe.
 */
const urlOpcional = (mensaje?: string) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    mensaje ? z.string().url(mensaje).optional() : z.string().url().optional(),
  );

export const envSchema = z
  .object({
    DATABASE_URL: z.string().url("DATABASE_URL must be a valid URL"),
    JWT_SECRET: z
      .string()
      .min(32, "JWT_SECRET must be at least 32 characters for security"),
    JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
    JWT_REFRESH_EXPIRES_IN: z.string().default("30d"),
    PORT: z.coerce.number().int().positive().default(3001),
    ALLOWED_ORIGINS: z.string().default("http://localhost:3000"),
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),

    // Redis — required in production (for throttler + idempotency cache).
    // Optional in dev/test so the app boots without Redis; the RedisModule
    // falls back to ioredis-mock in those environments (ADR 0008).
    // Format: standard Redis URL ("redis://..." or "rediss://..." for TLS).
    // Upstash on Railway exposes this directly via plugin.
    REDIS_URL: urlOpcional(),

    // Frontend URL — used to build links that go inside emails
    // (password reset, verify email). Must NOT have a trailing slash; the
    // notification templates append the path themselves.
    APP_URL: z.string().url().default("http://localhost:3000"),

    // Resend (transactional email) — required in production.
    // In dev/test, ResendService logs to console instead of sending real mail.
    RESEND_API_KEY: z.string().optional(),
    // The sender. Defaulted to the PRODUCT's domain, which it was not: this
    // read `no-reply@psico.app` until 2026-11-06, a stale identity the rest of
    // the codebase had already been corrected away from (see the comments in
    // `apps/mobile/.../plan.tsx` and `SubscriptionActions.tsx`, which say in
    // so many words that it is "not the product's domain").
    //
    // Why that mattered more than a cosmetic name: a default sender is only
    // ever exercised when somebody forgot to choose one, and the forgetting is
    // invisible — `RESEND_API_KEY` reads as configured, boot says nothing, and
    // every message leaves claiming a domain nobody verified. Resend rejects
    // sends from an unverified domain, so the first test of a newly arrived key
    // would have failed for this reason and looked like a bad key.
    //
    // A default cannot know what is verified in Resend. What it CAN do is name
    // our own domain, so that the remaining step is a DNS record on something
    // we own rather than a sender nobody recognises. `health/integrations` says
    // when the sender was defaulted rather than chosen.
    EMAIL_FROM: z.string().email().default(DEFAULT_EMAIL_FROM),

    // A quién se puede escribir de verdad. Lista separada por comas de
    // direcciones completas (`qa@dominio.com`) o sufijos de dominio (`@dominio.com`).
    //
    // Fuera de producción esta variable es la que ABRE el correo, no la clave:
    // con `RESEND_API_KEY` y sin lista no sale nada, y el arranque lo dice. El
    // motivo está en `notifications/mail-gate.ts`, y el corto es que de las
    // cinco superficies que mandan correo hay **una que dispara un cron** —el
    // digest semanal— y que escribe a cada cuenta con `weeklyReport=true`, así
    // que teclear una credencial bastaría para mandar correo a toda la base.
    //
    // Tres estados, no dos, y la diferencia decide si producción envía:
    //   - SIN CONFIGURAR (ausente o vacía) → producción escribe a sus usuarios,
    //     que es lo correcto allí; fuera de producción no sale nada.
    //   - CON VALOR Y SIN ENTRADAS UTILIZABLES → no sale nada **en ningún
    //     entorno**. Un error al escribir una restricción no puede terminar
    //     permitiendo cualquier destinatario.
    //   - CON ENTRADAS → restringe. Mezclar válidas e ilegibles no amplía nada.
    EMAIL_ALLOWLIST: z.string().optional(),

    // Google OAuth — required if the frontend exposes "Sign in with Google".
    // Optional otherwise so existing deployments without OAuth keep working.
    // The clientId is also used to *verify* ID tokens server-side, so any
    // mismatch with the frontend's clientId will fail audience validation.
    GOOGLE_CLIENT_ID: z.string().optional(),

    // Cloudflare R2 (S3-compatible object storage)
    R2_ACCOUNT_ID: z.string().min(1, "R2_ACCOUNT_ID is required"),
    R2_ACCESS_KEY_ID: z.string().min(1, "R2_ACCESS_KEY_ID is required"),
    R2_SECRET_ACCESS_KEY: z.string().min(1, "R2_SECRET_ACCESS_KEY is required"),
    R2_BUCKET_NAME: z.string().min(1, "R2_BUCKET_NAME is required"),
    // Optional: it is the PUBLIC base for covers and illustrations only.
    //
    // Audiobook, podcast and transcript masters are read through short-lived
    // presigned GETs and never need it, so a private development bucket is a
    // legitimate configuration. Requiring it here forced a developer to either
    // invent a URL — which could then be stored on an image and 404 forever —
    // or turn on public access for a bucket that is meant to prove PROTECTED
    // media. `StorageService` refuses at the point of use instead.
    R2_PUBLIC_URL: urlOpcional("R2_PUBLIC_URL must be a valid URL"),
    /**
     * Where the object-storage client points. Absent means the endpoint
     * derived from `R2_ACCOUNT_ID`, which is what every deployed box uses.
     *
     * The third seam of the same kind as `VOYAGE_BASE_URL`, and the one that
     * was missing. Two processors — `account-deletion` and
     * `data-export-retention` — issue `DeleteObjectCommand` against whatever
     * this client points at, with the key computed from the rows in front of
     * them. In the level-4 recovery rehearsal those rows come from a RESTORED
     * dump, so they name real people's real objects.
     *
     * Before this existed, the only way to keep that delete away from live
     * storage was to omit the credentials — and the four `R2_*` above are
     * required, so omitting them does not boot. The rehearsal was therefore
     * asked to choose between an app that starts and an app that cannot reach
     * production, which is not a choice. With this, it redirects.
     */
    R2_ENDPOINT: urlOpcional("R2_ENDPOINT must be a valid URL"),

    // Payment gateway selection (Phase 1: stripe | Phase 2: payphone)
    DEFAULT_PAYMENT_PROVIDER: z.enum(["stripe", "payphone"]).default("stripe"),

    /**
     * ¿Están abiertas las compras de planes? Puerta que falla CERRADA.
     *
     * Se queda como `string` a propósito, en vez de un `z.enum`. El enum
     * rechazaría el arranque ante una errata, y eso suena más seguro de lo que
     * es: convertiría un valor mal escrito en una caja que no arranca, cuando
     * lo que queremos es una caja que arranca con las compras cerradas y lo
     * dice. La interpretación vive en `shared/purchase-availability.ts`, que
     * distingue ausente, apagada e ILEGIBLE — y ninguna de las tres abre.
     *
     * La presencia de credenciales del proveedor NO abre compras, y no abrirlas
     * no retira ninguna credencial: son dos cosas separadas a propósito, para
     * que cerrar la puerta no rompa las facturas, las cancelaciones ni el
     * webhook de una suscripción que ya existe.
     */
    BILLING_PURCHASES: z.string().optional(),

    /**
     * ¿Se ofrece terapia? Segunda puerta que falla CERRADA, con el mismo
     * criterio y por las mismas razones que `BILLING_PURCHASES`: `string` y no
     * `enum`, para que una errata cierre la oferta en vez de impedir el
     * arranque. La interpretación vive en `shared/therapy-offer.ts`.
     *
     * Abrirla no hace disponible ninguna ficha de demostración: esas están
     * declaradas en `terapia/demo-therapists.ts` y quedan fuera siempre. Y no
     * abre las compras de planes, que tienen su propia puerta.
     */
    THERAPY_OFFER: z.string().optional(),

    // AI companion
    ANTHROPIC_API_KEY: z.string().min(1, "ANTHROPIC_API_KEY is required"),
    VOYAGE_API_KEY: z.string().min(1, "VOYAGE_API_KEY is required"),
    /**
     * Where the embeddings client points. Absent means the vendor's own
     * endpoint, which is what every deployed box uses.
     *
     * It exists so the external boundary can be driven by a local, declared
     * stand-in while exercising Eco's success, failure and recovery, the way
     * the Anthropic SDK already allows through `ANTHROPIC_BASE_URL`. Without
     * a seam on this side, a QA run cannot reach the model at all: retrieval
     * runs first, and its 401 ends the turn before the model is asked.
     */
    VOYAGE_BASE_URL: urlOpcional(),
    AI_MAX_CONTEXT_CHUNKS: z.coerce.number().int().positive().default(5),

    // Stripe billing
    STRIPE_SECRET_KEY: z.string().min(1, "STRIPE_SECRET_KEY is required"),
    STRIPE_WEBHOOK_SECRET: z
      .string()
      .min(1, "STRIPE_WEBHOOK_SECRET is required"),
    STRIPE_PRO_MONTHLY_PRICE_ID: z
      .string()
      .min(1, "STRIPE_PRO_MONTHLY_PRICE_ID is required"),
    STRIPE_PRO_YEARLY_PRICE_ID: z
      .string()
      .min(1, "STRIPE_PRO_YEARLY_PRICE_ID is required"),
    STRIPE_B2B_PRICE_ID: z.string().min(1, "STRIPE_B2B_PRICE_ID is required"),

    // Voice transcription (Sprint S8). VOICE_PROVIDER selects between
    // Whisper (OpenAI) and Deepgram. Per-provider API keys are optional at
    // the schema level — superRefine below requires the matching key for
    // the selected provider so we don't crash mid-request.
    VOICE_PROVIDER: z.enum(["whisper", "deepgram"]).default("whisper"),
    OPENAI_API_KEY: z.string().optional(),
    /**
     * Where the transcription client points. Absent means the vendor's own
     * base, which is what every deployed box uses. Fourth seam of the same
     * kind as `VOYAGE_BASE_URL` — see `WhisperProvider.endpoint()`.
     */
    OPENAI_BASE_URL: urlOpcional(),
    DEEPGRAM_API_KEY: z.string().optional(),

    // Sprint S69 — Video provider (Terapia sala).
    //
    // VIDEO_PROVIDER selects between console (stub) and daily (real
    // Daily.co API). For "daily", DAILY_API_KEY + DAILY_DOMAIN are
    // required — gated by superRefine below to fail fast at boot.
    VIDEO_PROVIDER: z.enum(["console", "daily"]).default("console"),
    DAILY_API_KEY: z.string().optional(),
    DAILY_DOMAIN: z.string().optional(),
    // Sprint S70 — HMAC signature secret to verify Daily.co webhook events.
    // Set when configuring the webhook in Daily's dashboard (Developers →
    // Webhooks). If unset, /webhooks/daily rejects ALL incoming events with
    // 503 (fail-closed) — safer than accepting unauthenticated state changes.
    DAILY_WEBHOOK_SECRET: z.string().optional(),

    // Sprint S47 — Web Push (VAPID).
    //
    // VAPID = Voluntary Application Server Identification. Mozilla / Chrome /
    // Edge push services require the server to sign each push payload with a
    // VAPID JWT so they can rate-limit and identify the originating service.
    //
    // Generation: `pnpm --filter @psico/api gen:vapid` writes a fresh keypair
    // to stdout. Add the values to Railway (API + worker services) and the
    // PUBLIC key to Vercel as `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
    //
    // All three are OPTIONAL at the schema level — when unset, the PushService
    // skips WEB tokens (returns status="error" + logs a warning) and continues
    // delivering EXPO tokens normally. This keeps existing deploys booting
    // without an env shuffle. superRefine below requires the trio together
    // in production once at least one is set — half-set is a configuration
    // bug we want to catch at boot.
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    VAPID_SUBJECT: z.string().optional(),
    /**
     * Where mobile push (Expo) is sent. Absent means Expo's own base, which is
     * what every deployed box uses. Fifth seam of the same kind as
     * `OPENAI_BASE_URL` — see `PushService.expoEndpoint()`.
     *
     * It closes the gap the level-4 recovery rehearsal of 2026-12-09 found.
     * Expo takes NO credential: emptying VAPID turns web push off and leaves
     * mobile push exactly as it was. `inactive-nudge` and `weekly-digest` would
     * push to every `ExponentPushToken` in a restored dump, which are real
     * people's phones. There is no key to empty, so the only way to keep that
     * delivery inside the rehearsal box is to redirect where it goes.
     */
    EXPO_BASE_URL: urlOpcional(),

    // Errores hacia Sentry. Sin DSN no se envía nada. API y worker comparten
    // proyecto y se distinguen por la etiqueta `service`. La versión NO se
    // configura: sale del commit (`shared/release-sha`). Qué sale y qué no, en
    // `observability/README.md`.
    SENTRY_DSN: urlOpcional(),

    // GR-2 — Cloudflare Stream, the video provider for the chapter explainer.
    //
    // All three are OPTIONAL at the schema level and the boot does NOT require
    // them: the catalog ships the video as DRAFT, so nothing asks Stream for a
    // token yet. When ops publishes a Stream-backed definition, the access
    // service refuses to sign without the trio — a clear runtime failure beats
    // a boot that blocks every other feature.
    //
    // superRefine below rejects the half-set states: those always come from a
    // botched env shuffle, and half a credential set signs nothing.
    CLOUDFLARE_STREAM_ACCOUNT_ID: z.string().optional(),
    CLOUDFLARE_STREAM_API_TOKEN: z.string().optional(),
    CLOUDFLARE_STREAM_CUSTOMER_CODE: z.string().optional(),

    /**
     * Whether the Stream account can actually ACCEPT uploads today.
     *
     * Separate from the credentials, and deliberately not inferred from them.
     * Having a valid token says nothing about having capacity: an account with
     * no minutes allocated authenticates perfectly and then refuses every
     * upload. The only way to learn the truth from the provider is to attempt
     * an allocation, which is a network call on a page load that also creates a
     * real asset we would have to delete.
     *
     * So this is an explicit operational statement, defaulting to OFF. The cost
     * of being wrong is asymmetric: off-when-available hides a button somebody
     * can turn on, while on-when-unavailable walks an editor through choosing a
     * file, uploading it, and hitting a wall.
     */
    CLOUDFLARE_STREAM_UPLOADS_ENABLED: z
      .enum(["true", "false"])
      .optional()
      .default("false"),

    // CC-7.R1 — Guide pilot rollout. Optional HERE only for typing: the
    // DEPLOYED requirement (mode required, `pilot` needs an allowlist) is
    // enforced fail-closed by the Guide rollout resolver
    // (`guide/guide-rollout.ts`) via `resolveEnvironment()`, not by this schema.
    // The allowlist is server-side operational data — never copied to Vercel.
    GUIDE_ROLLOUT_MODE: z.string().optional(),
    GUIDE_PILOT_USER_IDS: z.string().optional(),
  })
  // Cross-field validation: in production, certain optional fields become
  // required. Keeping the rule here (instead of separate per-env schemas)
  // means a single source of truth for production sanity checks.
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && !env.REDIS_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["REDIS_URL"],
        message:
          "REDIS_URL is required in production (used by throttler and idempotency cache)",
      });
    }
    // The selected voice provider must have its API key. We don't gate by
    // NODE_ENV because dev should also fail fast if you set VOICE_PROVIDER=
    // deepgram without DEEPGRAM_API_KEY — easier to catch at boot than at
    // the first /voz/transcribe call.
    if (env.VOICE_PROVIDER === "whisper" && !env.OPENAI_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["OPENAI_API_KEY"],
        message:
          "OPENAI_API_KEY is required when VOICE_PROVIDER=whisper. Set it or switch VOICE_PROVIDER to deepgram.",
      });
    }
    if (env.VOICE_PROVIDER === "deepgram" && !env.DEEPGRAM_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["DEEPGRAM_API_KEY"],
        message:
          "DEEPGRAM_API_KEY is required when VOICE_PROVIDER=deepgram. Set it or switch VOICE_PROVIDER to whisper.",
      });
    }
    // Sprint S69 — Daily.co video provider gating.
    if (env.VIDEO_PROVIDER === "daily") {
      if (!env.DAILY_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DAILY_API_KEY"],
          message:
            "DAILY_API_KEY is required when VIDEO_PROVIDER=daily. Set it or switch VIDEO_PROVIDER to console.",
        });
      }
      if (!env.DAILY_DOMAIN) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DAILY_DOMAIN"],
          message:
            "DAILY_DOMAIN is required when VIDEO_PROVIDER=daily (e.g. 'psico.daily.co'). Set it or switch VIDEO_PROVIDER to console.",
        });
      }
    }
    // Sprint S47 — VAPID trio. We tolerate the all-unset state (web push
    // simply disabled), but reject the half-set states because they ALWAYS
    // come from a botched env shuffle and silently break delivery.
    const anyVapid =
      env.VAPID_PUBLIC_KEY || env.VAPID_PRIVATE_KEY || env.VAPID_SUBJECT;
    const allVapid =
      env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT;
    if (anyVapid && !allVapid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["VAPID_PUBLIC_KEY"],
        message:
          "VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY + VAPID_SUBJECT must be set together (or all three left unset to disable web push).",
      });
    }
    // GR-2 — Cloudflare Stream trio. Same rule, same reason: all three or none.
    const anyStream =
      env.CLOUDFLARE_STREAM_ACCOUNT_ID ||
      env.CLOUDFLARE_STREAM_API_TOKEN ||
      env.CLOUDFLARE_STREAM_CUSTOMER_CODE;
    const allStream =
      env.CLOUDFLARE_STREAM_ACCOUNT_ID &&
      env.CLOUDFLARE_STREAM_API_TOKEN &&
      env.CLOUDFLARE_STREAM_CUSTOMER_CODE;
    if (anyStream && !allStream) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CLOUDFLARE_STREAM_ACCOUNT_ID"],
        message:
          "CLOUDFLARE_STREAM_ACCOUNT_ID + CLOUDFLARE_STREAM_API_TOKEN + CLOUDFLARE_STREAM_CUSTOMER_CODE must be set together (or all three left unset while no Stream media is published).",
      });
    }
  });

/**
 * The validated environment, plus the provenance flags that `validate()` adds.
 *
 * They are not part of the schema on purpose: a schema describes what may be
 * SUPPLIED, and nobody supplies `EMAIL_FROM_EXPLICIT` — it is derived from
 * whether `EMAIL_FROM` was there before defaults. Declaring it here keeps
 * `ConfigService.get` typed without inviting anyone to set it.
 */
export type Env = z.infer<typeof envSchema> & {
  EMAIL_FROM_EXPLICIT: boolean;
};
