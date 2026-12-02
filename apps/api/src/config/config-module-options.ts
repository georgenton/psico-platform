import type { ConfigModuleOptions } from "@nestjs/config";
import { validate } from "./env.validation";

/**
 * The options every `ConfigModule.forRoot` in the API uses: AppModule and the
 * BullMQ worker. One function, so the two entry points cannot drift apart.
 *
 * ── Why a test run does not read `.env` ──────────────────────────────────────
 *
 * By default `@nestjs/config` reads `<cwd>/.env` and then copies every key it
 * found into `process.env`. Vitest runs with the cwd at `apps/api`, so a
 * developer's `apps/api/.env` silently became part of the test environment:
 * whatever `src/test/setup-env.ts` did not stub came from that file.
 *
 * `REDIS_URL` is the case that bit. The E2E harness swaps `REDIS_CLIENT` for
 * ioredis-mock, but BullMQ opens its own sockets (`createBullConnection`), one
 * per queue, and with `REDIS_URL` set they dialed the developer's Docker Redis
 * from every E2E spec. On 2026-11-30 the port forward timed out under
 * full-suite load: 12 `connect ETIMEDOUT`, one per queue, then 12 unhandled
 * ioredis rejections that failed the `pre-push` hook while all 5120 tests
 * passed. CI never saw it because CI has no `.env`.
 *
 * So under test the environment is `setup-env.ts` plus whatever the shell sets
 * on purpose, which is also all CI has. A run that wants a real Redis opts in
 * explicitly, e.g. `REDIS_URL=redis://localhost:6380 pnpm --filter @psico/api
 * test`: a variable in `process.env` still wins, as it always did.
 *
 * Keyed on `NODE_ENV === "test"`, the signal `createBullConnection` and
 * `JobsService` already use for their own test behaviour, so the three
 * decisions cannot disagree. Outside tests nothing changes: `pnpm dev` keeps
 * reading `.env`, and a deployed box has no `.env` to read.
 */
export function configModuleOptions(
  env: NodeJS.ProcessEnv = process.env,
): ConfigModuleOptions {
  return {
    isGlobal: true,
    validate,
    ignoreEnvFile: env.NODE_ENV === "test",
  };
}
