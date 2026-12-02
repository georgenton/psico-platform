import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { configModuleOptions } from "./config-module-options";

/**
 * The test run must not read the developer's `.env`.
 *
 * These boot the REAL `ConfigModule` against a throwaway `.env` that points
 * Redis at an address nothing listens on. The file lives in a temp dir and is
 * passed as `envFilePath`, so the developer's own `apps/api/.env` is never
 * touched, and the result is the same on a laptop with that file and on CI
 * without it. The control case reads the same file through the dev/deployed
 * branch: if it stopped reaching `REDIS_URL`, the first case would be passing
 * for nothing.
 */

const DOTENV_REDIS = "redis://127.0.0.1:1";
const SHELL_REDIS = "redis://127.0.0.1:2";

let dir: string;
let envFile: string;
let before: Record<string, string | undefined>;

beforeEach(() => {
  // Nest copies every validated key, defaults included, into `process.env`.
  // Snapshot it so each case starts clean and leaves nothing behind for the
  // next spec in this worker (a stray REDIS_URL would send later E2E apps to
  // a dead address).
  before = { ...process.env };
  delete process.env.REDIS_URL;
  dir = mkdtempSync(join(tmpdir(), "psico-config-options-"));
  envFile = join(dir, ".env");
  writeFileSync(envFile, `REDIS_URL="${DOTENV_REDIS}"\n`);
});

afterEach(() => {
  for (const key of Object.keys(process.env))
    if (!(key in before)) delete process.env[key];
  for (const [key, value] of Object.entries(before))
    if (value !== undefined) process.env[key] = value;
  rmSync(dir, { recursive: true, force: true });
});

async function redisUrlSeenBy(
  options: ReturnType<typeof configModuleOptions>,
): Promise<string | undefined> {
  const moduleRef = await Test.createTestingModule({
    imports: [ConfigModule.forRoot({ ...options, envFilePath: envFile })],
  }).compile();
  const value = moduleRef
    .get(ConfigService)
    .get<string | undefined>("REDIS_URL");
  await moduleRef.close();
  return value;
}

describe("configModuleOptions · the test run reads no .env", () => {
  it("ignores the file only under NODE_ENV=test", () => {
    expect(configModuleOptions({ NODE_ENV: "test" }).ignoreEnvFile).toBe(true);
    expect(configModuleOptions({ NODE_ENV: "development" }).ignoreEnvFile).toBe(
      false,
    );
    expect(configModuleOptions({ NODE_ENV: "production" }).ignoreEnvFile).toBe(
      false,
    );
    expect(configModuleOptions({}).ignoreEnvFile).toBe(false);
  });

  it("under test, a .env that sets REDIS_URL reaches neither the config nor process.env", async () => {
    expect(process.env.NODE_ENV).toBe("test");
    await expect(
      redisUrlSeenBy(configModuleOptions()),
    ).resolves.toBeUndefined();
    expect(process.env.REDIS_URL).toBeUndefined();
  });

  it("control: the dev and deployed branch does read that same file", async () => {
    await expect(
      redisUrlSeenBy(configModuleOptions({ NODE_ENV: "development" })),
    ).resolves.toBe(DOTENV_REDIS);
  });

  it("a REDIS_URL set in the shell on purpose still wins (the opt-in)", async () => {
    process.env.REDIS_URL = SHELL_REDIS;
    await expect(redisUrlSeenBy(configModuleOptions())).resolves.toBe(
      SHELL_REDIS,
    );
  });
});

// ─── Every entry point uses it ──────────────────────────────────────────────

const SRC = join(__dirname, "..");
const TEST_FILE = /\.(spec|e2e-spec|pg-spec)\.ts$/;

function sourceFiles(root: string): string[] {
  return readdirSync(root).flatMap((name) => {
    const path = join(root, name);
    if (statSync(path).isDirectory())
      return path === join(SRC, "test") ? [] : sourceFiles(path);
    return path.endsWith(".ts") && !TEST_FILE.test(path) ? [path] : [];
  });
}

describe("every ConfigModule.forRoot in the API goes through configModuleOptions()", () => {
  // A new entry point with its own inline options would read `.env` again
  // under test. Specs are exempt: they pass their own options on purpose
  // (see `health/integrations.provenance.spec.ts`).
  // Every occurrence is recorded with what follows it, so a call with inline
  // options cannot slip past a pattern that only knows the good shape.
  const calls = sourceFiles(SRC).flatMap((file) => {
    const text = readFileSync(file, "utf8");
    return [...text.matchAll(/ConfigModule\.forRoot\(/g)].map((m) => ({
      file: relative(SRC, file),
      args: text
        .slice(m.index + m[0].length, m.index + m[0].length + 40)
        .replace(/\s+/g, " "),
    }));
  });

  it("finds the entry points it is meant to guard", () => {
    expect(calls.map((c) => c.file)).toEqual(
      expect.arrayContaining(["app.module.ts", "jobs/worker.module.ts"]),
    );
  });

  it("each one passes configModuleOptions()", () => {
    expect(
      calls.filter((c) => !c.args.startsWith("configModuleOptions())")),
    ).toEqual([]);
  });
});
