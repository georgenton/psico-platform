import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import request from "supertest";
import { JwtService } from "@nestjs/jwt";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EcoThreadResponse } from "@psico/types";

import { createE2EApp, closeE2EApp, type E2EHarness } from "../test/e2e-app";
import { dropWhenIdle } from "../test/pg-drop";

/**
 * Cómo se pagina un hilo de Eco, contra PostgreSQL y por la aplicación real.
 *
 * EL DEFECTO QUE ESTO FIJA. `getThread` ordenaba por `createdAt` ascendente,
 * así que la primera página eran los 50 mensajes MÁS ANTIGUOS y `hasMore`
 * significaba «hay más nuevos». Los clientes —el chat web y el móvil— leen lo
 * contrario: cargan la primera página como «lo último», y el botón
 * «↑ Mensajes anteriores» pide `?cursor=<el más antiguo cargado>` y antepone lo
 * que recibe. En un hilo de más de 50 mensajes, al recargar no se veía lo
 * último que se dijo, y el botón volvía a traer los mensajes 2–51 por encima.
 *
 * EL CONTRATO. La primera página son los 50 más RECIENTES; `cursor` es el
 * mensaje más antiguo que el cliente ya tiene y la respuesta son los
 * anteriores a él; `hasMore` dice si quedan más antiguos. Dentro de cada página
 * el orden es el de lectura (del más antiguo al más reciente), así que
 * anteponer páginas reconstruye la conversación tal cual.
 *
 * Los empates de `createdAt` se resuelven por `id`, y hay un empate a caballo
 * del borde de la primera página a propósito: sin desempate, un cursor sobre
 * una columna que no es única puede repetir o saltarse filas.
 *
 * Runs under `test:locks` (TEST_DATABASE_URL set); skipped otherwise.
 */

const base = process.env.TEST_DATABASE_URL;
const suite = base ? describe : describe.skip;
const API_DIR = process.cwd();
const DB = "eco_thread_pagination_db";

const PAGINA = 50;
const TOTAL = 120;
/** Seis mensajes con el mismo instante, alrededor del borde de la página 1. */
const EMPATE = { desde: 67, hasta: 72 };

function withDatabase(url: string, dbName: string): string {
  const u = new URL(url);
  u.pathname = `/${dbName}`;
  return u.toString();
}

suite("Eco · paginación del hilo (app real + PostgreSQL)", () => {
  let h: E2EHarness;
  let prisma: PrismaClient;
  let pool: Pool;

  let token = "";
  let ajeno = "";
  let hilo = "";
  let corto = "";
  let vacio = "";
  /** Los ids del hilo largo en el orden en que se leen: el de la base. */
  let enOrden: string[] = [];

  const firmar = (u: { id: string; email: string; authRevision: number }) =>
    h.app
      .get(JwtService)
      .sign({ sub: u.id, email: u.email, ar: u.authRevision });

  async function leer(threadId: string, cursor?: string, como = token) {
    const res = await request(h.app.getHttpServer())
      .get(
        `/api/eco/threads/${threadId}${
          cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""
        }`,
      )
      .set("Authorization", `Bearer ${como}`)
      .expect(200);
    return res.body as EcoThreadResponse;
  }

  const ids = (r: EcoThreadResponse) => r.messages.map((m) => m.id);

  beforeAll(async () => {
    const admin = new Pool({ connectionString: base });
    await dropWhenIdle(admin, DB);
    await admin.query(`CREATE DATABASE "${DB}"`);
    await admin.end();

    const url = withDatabase(base as string, DB);
    execSync("pnpm exec prisma migrate deploy", {
      cwd: API_DIR,
      env: { ...process.env, DATABASE_URL: url, PRISMA_SKIP_SEED: "1" },
      stdio: "inherit",
    });
    pool = new Pool({ connectionString: url });
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
    h = await createE2EApp({ prisma });

    const user = await prisma.user.create({
      data: { email: "pagina@psico.test", name: "pagina", plan: "FREE" },
    });
    const otro = await prisma.user.create({
      data: { email: "otra@psico.test", name: "otra", plan: "FREE" },
    });
    token = firmar(user);
    ajeno = firmar(otro);

    hilo = (await prisma.ecoThread.create({ data: { userId: user.id } })).id;
    corto = (await prisma.ecoThread.create({ data: { userId: user.id } })).id;
    vacio = (await prisma.ecoThread.create({ data: { userId: user.id } })).id;

    const inicio = Date.parse("2026-11-01T10:00:00.000Z");
    const instante = (i: number) =>
      new Date(
        inicio +
          (i >= EMPATE.desde && i <= EMPATE.hasta ? EMPATE.desde : i) * 1000,
      );
    // Alterna turnos como una conversación de verdad: la persona cifrado, Eco
    // en claro. Es irrelevante para el orden, pero así la fila es la real.
    await prisma.ecoMessage.createMany({
      data: Array.from({ length: TOTAL }, (_, i) =>
        i % 2 === 0
          ? {
              threadId: hilo,
              kind: "USER" as const,
              textCiphertext: `cifrado-${i}`,
              textNonce: `nonce-${i}`,
              createdAt: instante(i),
            }
          : {
              threadId: hilo,
              kind: "ASSISTANT" as const,
              assistantText: `respuesta ${i}`,
              createdAt: instante(i),
            },
      ),
    });
    await prisma.ecoMessage.createMany({
      data: Array.from({ length: 3 }, (_, i) => ({
        threadId: corto,
        kind: "ASSISTANT" as const,
        assistantText: `corto ${i}`,
        createdAt: new Date(inicio + i * 1000),
      })),
    });

    enOrden = (
      await prisma.ecoMessage.findMany({
        where: { threadId: hilo },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true },
      })
    ).map((m) => m.id);
  }, 180_000);

  afterAll(async () => {
    if (h) await closeE2EApp(h);
    await prisma?.$disconnect();
    await pool?.end();
  });

  it("el empate está de verdad a caballo del borde de la primera página", () => {
    // Guarda de la guarda: si el borde cayera fuera del empate, la prueba de
    // abajo pasaría sin haber ejercido el desempate.
    const borde = TOTAL - PAGINA;
    expect(EMPATE.desde).toBeLessThan(borde);
    expect(EMPATE.hasta).toBeGreaterThanOrEqual(borde);
    expect(enOrden).toHaveLength(TOTAL);
  });

  it("la primera página son los 50 más recientes, en orden de lectura", async () => {
    const primera = await leer(hilo);
    expect(ids(primera)).toEqual(enOrden.slice(TOTAL - PAGINA));
    expect(primera.hasMore).toBe(true);
  });

  it("«Mensajes anteriores» con el más antiguo cargado trae los anteriores, sin repetir ni saltar", async () => {
    const paginas: EcoThreadResponse[] = [await leer(hilo)];
    while (paginas[0]!.hasMore) {
      const masAntiguo = paginas[0]!.messages[0]!.id;
      paginas.unshift(await leer(hilo, masAntiguo));
      expect(paginas.length).toBeLessThan(10);
    }
    const reconstruida = paginas.flatMap(ids);
    // Lo que el chat antepone, página a página, es la conversación entera, en
    // su orden y una sola vez.
    expect(reconstruida).toEqual(enOrden);
    expect(new Set(reconstruida).size).toBe(TOTAL);
    expect(paginas.map((p) => p.messages.length)).toEqual([20, 50, 50]);
  });

  it("un hilo corto cabe en una página, y uno vacío también responde", async () => {
    const r = await leer(corto);
    expect(r.messages.map((m) => m.assistantText)).toEqual([
      "corto 0",
      "corto 1",
      "corto 2",
    ]);
    expect(r.hasMore).toBe(false);

    const v = await leer(vacio);
    expect(v.messages).toEqual([]);
    expect(v.hasMore).toBe(false);
  });

  it("un cursor de OTRO hilo no trae nada de ese hilo", async () => {
    const delLargo = enOrden[TOTAL - 1]!;
    const r = await leer(corto, delLargo);
    for (const m of r.messages) expect(enOrden).not.toContain(m.id);
  });

  it("el hilo de otra cuenta sigue siendo 404, con o sin cursor", async () => {
    await request(h.app.getHttpServer())
      .get(`/api/eco/threads/${hilo}`)
      .set("Authorization", `Bearer ${ajeno}`)
      .expect(404);
    await request(h.app.getHttpServer())
      .get(`/api/eco/threads/${hilo}?cursor=${enOrden[60]}`)
      .set("Authorization", `Bearer ${ajeno}`)
      .expect(404);
  });
});
