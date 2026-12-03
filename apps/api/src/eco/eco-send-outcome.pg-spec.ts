import { execSync } from "node:child_process";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import request from "supertest";
import { JwtService } from "@nestjs/jwt";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { encryptString } from "@psico/crypto";
import {
  ECO_PETICION_RECHAZADA,
  buscarEnvioEco,
  resultadoDelEnvioEco,
  type EcoSseEvent,
  type EcoThreadResponse,
} from "@psico/types";

import { EmbeddingService } from "../ai/embedding/embedding.service";
import { createE2EApp, closeE2EApp, type E2EHarness } from "../test/e2e-app";
import { dropWhenIdle } from "../test/pg-drop";
import { EcoService } from "./eco.service";

/**
 * Un envío a Eco cuyo resultado el navegador no puede conocer.
 *
 * EL ORDEN QUE SE REPRODUCE. `EcoService.runSendMessageInner` guarda el mensaje
 * de la persona en el paso 4 y sólo DESPUÉS pide embeddings y modelo; el primer
 * marco del flujo es el primer `delta`. Si la conexión termina en ese hueco, el
 * navegador no recibe nada legible y el mensaje ya está en la base.
 *
 * Todo aquí es real salvo dos cosas: los embeddings se RETIENEN (el hueco se
 * abre a voluntad y ningún proveedor recibe nada) y el modelo, si alguien lo
 * llamara, falla la prueba. La aplicación es la de `main.ts`, la base es
 * PostgreSQL, y entre el cliente y la API hay un proxy que corta la respuesta
 * cuando la fila YA existe —no antes—, que es justo lo que no podía probarse
 * con una lista vacía de eventos.
 *
 * El cliente lee el cable como lo lee `ecoApi.sendMessage`: `fetch`, el lector
 * del cuerpo y los marcos `data:` con el JSON dentro. Lo que hace el chat con
 * cada resultado se prueba con el consumidor real en
 * `apps/web/src/components/dashboard/eco/ChatArea.resultado.test.tsx`.
 *
 * Runs under `test:locks` (TEST_DATABASE_URL set); skipped otherwise.
 */

const base = process.env.TEST_DATABASE_URL;
const suite = base ? describe : describe.skip;
const API_DIR = process.cwd();
const DB = "eco_send_outcome_db";

const CLAVE = new Uint8Array(32).fill(9);

function withDatabase(url: string, dbName: string): string {
  const u = new URL(url);
  u.pathname = `/${dbName}`;
  return u.toString();
}

/** Lo que el cliente llegó a observar de un envío. */
interface Observado {
  estadoHttp: number | null;
  eventos: EcoSseEvent[];
  cayo: boolean;
}

/** Lee el cable con las reglas de `ecoApi.sendMessage`. */
async function enviarPorElCable(
  url: string,
  token: string,
  cuerpo: unknown,
): Promise<Observado> {
  const eventos: EcoSseEvent[] = [];
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(cuerpo),
    });
  } catch {
    return { estadoHttp: null, eventos, cayo: true };
  }
  if (!res.ok || !res.body) {
    return { estadoHttp: res.status, eventos, cayo: false };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let resto = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      resto += decoder.decode(value, { stream: true });
      let sep = resto.indexOf("\n\n");
      while (sep !== -1) {
        const crudo = resto.slice(0, sep);
        resto = resto.slice(sep + 2);
        const data = crudo
          .split("\n")
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trim())
          .join("");
        try {
          const p = JSON.parse(data) as { event?: unknown };
          if (typeof p.event === "string") eventos.push(p as EcoSseEvent);
        } catch {
          // Un marco de error de TEXTO lo escribe Nest antes del controlador; el
          // cliente lo nombra (`esErrorDeTexto` en @psico/api-client). Cualquier
          // otro marco ilegible se descarta.
          if (crudo.split("\n").some((l) => l.trim() === "event: error")) {
            eventos.push({
              event: "error",
              data: { code: ECO_PETICION_RECHAZADA, message: "" },
            });
          }
        }
        sep = resto.indexOf("\n\n");
      }
    }
  } catch {
    return { estadoHttp: null, eventos, cayo: true };
  }
  return { estadoHttp: null, eventos, cayo: false };
}

/** El resultado que el chat sacaría de lo observado. */
function resultado(o: Observado) {
  const done = o.eventos.find((e) => e.event === "done");
  const error = o.eventos.find((e) => e.event === "error");
  return resultadoDelEnvioEco({
    confirmado: done && done.event === "done" ? done.data.messageId : null,
    estadoHttp: o.estadoHttp,
    codigoDeError: error && error.event === "error" ? error.data.code : null,
  });
}

/**
 * Un proxy entre el cliente y la API que deja pasar la petición y, cuando
 * `listo()` resuelve, corta la respuesta: `cierra` la termina limpia y sin un
 * solo byte de cuerpo; `cae` destruye la conexión. Nada de lo que la API
 * llegue a emitir pasa. Guarda lo que la API le había mandado en el instante
 * del corte, para poder afirmar que no había salido ningún marco todavía.
 */
async function proxyQueCorta(
  destino: number,
  modo: "cierra" | "cae",
  listo: () => Promise<void>,
): Promise<{ server: http.Server; alCortar: () => string | null }> {
  let recibido = "";
  let alCortar: string | null = null;
  const server = http.createServer((req, res) => {
    const arriba = http.request({
      host: "127.0.0.1",
      port: destino,
      path: req.url,
      method: req.method,
      headers: req.headers,
    });
    arriba.on("error", () => undefined);
    arriba.on("response", (r) => {
      r.setEncoding("utf8");
      r.on("data", (c: string) => {
        recibido += c;
      });
      r.on("error", () => undefined);
    });
    req.pipe(arriba);
    void listo().then(
      () => {
        alCortar = recibido;
        arriba.destroy();
        if (modo === "cierra") {
          res.writeHead(200, { "content-type": "text/event-stream" });
          res.end();
        } else {
          res.socket?.destroy();
        }
      },
      () => res.socket?.destroy(),
    );
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", () => ok()));
  return { server, alCortar: () => alCortar };
}

suite(
  "Eco · un envío que el navegador no puede confirmar (app real + PostgreSQL)",
  () => {
    let h: E2EHarness;
    let prisma: PrismaClient;
    let pool: Pool;
    let apiPort = 0;
    let embedding: EmbeddingService;
    let eco: EcoService;
    let liberar: (e: Error) => void = () => undefined;
    const proxies: http.Server[] = [];

    const usuarios: Record<
      string,
      { id: string; token: string; hilo: string }
    > = {};

    async function crearUsuario(clave: string) {
      const user = await prisma.user.create({
        data: { email: `${clave}@psico.test`, name: clave, plan: "FREE" },
      });
      const hilo = await prisma.ecoThread.create({ data: { userId: user.id } });
      const token = h.app
        .get(JwtService)
        .sign({ sub: user.id, email: user.email, ar: user.authRevision });
      usuarios[clave] = { id: user.id, token, hilo: hilo.id };
      return usuarios[clave]!;
    }

    const filas = (threadId: string) =>
      prisma.ecoMessage.findMany({
        where: { threadId },
        select: { kind: true, textCiphertext: true, textNonce: true },
      });

    /** Resuelve cuando el mensaje de ese hilo ya está escrito en PostgreSQL. */
    function cuandoEsteGuardado(threadId: string) {
      return async () => {
        const limite = Date.now() + 10_000;
        while (Date.now() < limite) {
          const n = await prisma.ecoMessage.count({
            where: { threadId, kind: "USER" },
          });
          if (n > 0) return;
          await new Promise((r) => setTimeout(r, 20));
        }
        throw new Error("el mensaje nunca se guardó");
      };
    }

    function cuerpo(threadId: string, texto: string) {
      const sobre = encryptString(texto, CLAVE);
      return {
        sobre,
        body: {
          threadId,
          textPlaintext: texto,
          textCiphertext: sobre.ciphertext,
          textNonce: sobre.nonce,
        },
      };
    }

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
      apiPort = (h.app.getHttpServer().address() as AddressInfo).port;
      embedding = h.app.get(EmbeddingService);
      eco = h.app.get(EcoService);
    }, 180_000);

    afterAll(async () => {
      for (const p of proxies) {
        p.closeAllConnections();
        p.close();
      }
      if (h) await closeE2EApp(h);
      await prisma?.$disconnect();
      await pool?.end();
    });

    beforeEach(() => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      // Los embeddings se retienen: el hueco entre guardar y el primer marco
      // queda abierto hasta que la prueba lo suelte.
      vi.spyOn(embedding, "embed").mockImplementation(
        () =>
          new Promise((_, rechazar) => {
            liberar = rechazar;
          }),
      );
      // El modelo no puede llegar a llamarse en ningún caso de este archivo.
      const sdk = (
        eco as unknown as {
          anthropic: { messages: { stream: (...a: unknown[]) => unknown } };
        }
      ).anthropic.messages;
      vi.spyOn(sdk, "stream").mockImplementation(() => {
        throw new Error("el modelo no debe llamarse en estas pruebas");
      });
    });

    afterEach(() => {
      // Se suelta lo retenido para que el envío termine en el servidor.
      liberar(new Error("liberado al terminar la prueba"));
      vi.restoreAllMocks();
    });

    it("el flujo se cierra sin marcos con el mensaje YA guardado: el resultado es incierto, y la conversación lo tiene", async () => {
      const u = await crearUsuario("cierra");
      const proxy = await proxyQueCorta(
        apiPort,
        "cierra",
        cuandoEsteGuardado(u.hilo),
      );
      proxies.push(proxy.server);
      const puerto = (proxy.server.address() as AddressInfo).port;
      const { sobre, body } = cuerpo(u.hilo, "hola eco");

      const visto = await enviarPorElCable(
        `http://127.0.0.1:${puerto}/api/eco/messages`,
        u.token,
        body,
      );

      // Con el mensaje YA escrito, la API todavía no había emitido ningún marco:
      // eso es lo que se mide, no algo que el proxy fabrique.
      const enElCorte = proxy.alCortar();
      expect(enElCorte).not.toBeNull();
      expect(enElCorte).not.toContain("data:");
      // Lo que recibió el navegador: un 200 sin un solo marco.
      expect(visto).toEqual({ estadoHttp: null, eventos: [], cayo: false });
      // Lo que hay en la base: el mensaje, sólo cifrado, con ESE sobre.
      expect(await filas(u.hilo)).toEqual([
        {
          kind: "USER",
          textCiphertext: sobre.ciphertext,
          textNonce: sobre.nonce,
        },
      ]);
      // Y ya cuenta en la cuota: un reenvío gastaría otra unidad.
      expect(await eco.reportUsage(u.id)).toEqual({ quotaRemaining: 9 });

      // La lectura de antes decía «No pudimos enviar». Lo que se puede decir:
      expect(resultado(visto)).toBe("incierto");

      // Revisar la conversación, por la aplicación real: ahí está.
      const leida = await request(h.app.getHttpServer())
        .get(`/api/eco/threads/${u.hilo}`)
        .set("Authorization", `Bearer ${u.token}`)
        .expect(200);
      const conv = leida.body as EcoThreadResponse;
      expect(buscarEnvioEco(conv.messages, sobre, !conv.hasMore)).toBe(
        "encontrado",
      );
    });

    it("la conexión se pierde con el mensaje ya guardado: incierto, y la conversación lo tiene", async () => {
      const u = await crearUsuario("cae");
      const proxy = await proxyQueCorta(
        apiPort,
        "cae",
        cuandoEsteGuardado(u.hilo),
      );
      proxies.push(proxy.server);
      const puerto = (proxy.server.address() as AddressInfo).port;
      const { sobre, body } = cuerpo(u.hilo, "hola eco");

      const visto = await enviarPorElCable(
        `http://127.0.0.1:${puerto}/api/eco/messages`,
        u.token,
        body,
      );

      expect(proxy.alCortar()).not.toContain("data:");
      expect(visto.cayo).toBe(true);
      expect(visto.eventos).toEqual([]);
      expect(await filas(u.hilo)).toHaveLength(1);
      expect(resultado(visto)).toBe("incierto");
      const conv = (
        await request(h.app.getHttpServer())
          .get(`/api/eco/threads/${u.hilo}`)
          .set("Authorization", `Bearer ${u.token}`)
          .expect(200)
      ).body as EcoThreadResponse;
      expect(buscarEnvioEco(conv.messages, sobre, !conv.hasMore)).toBe(
        "encontrado",
      );
    });

    it("los embeddings fallan DESPUÉS de guardar: llega un `error` que no acredita nada", async () => {
      const u = await crearUsuario("embeddings");
      vi.spyOn(embedding, "embed").mockRejectedValue(new Error("voyage caído"));
      const { body } = cuerpo(u.hilo, "hola eco");

      const visto = await enviarPorElCable(
        `http://127.0.0.1:${apiPort}/api/eco/messages`,
        u.token,
        body,
      );

      expect(visto.eventos.map((e) => e.event)).toEqual(["error"]);
      // El mensaje se guardó antes de la caída…
      expect(await filas(u.hilo)).toHaveLength(1);
      // …así que ese `error` no es un rechazo: el resultado es incierto.
      expect(resultado(visto)).toBe("incierto");
    });

    describe("control contrario: una negativa ANTES de guardar sigue siéndolo", () => {
      it("la cuota agotada: rechazado, y ninguna fila nueva", async () => {
        const u = await crearUsuario("sin-cuota");
        await prisma.ecoMessage.createMany({
          data: Array.from({ length: 10 }, () => ({
            threadId: u.hilo,
            kind: "USER" as const,
            textCiphertext: "previo",
            textNonce: "previo",
          })),
        });
        const { body } = cuerpo(u.hilo, "hola eco");

        const visto = await enviarPorElCable(
          `http://127.0.0.1:${apiPort}/api/eco/messages`,
          u.token,
          body,
        );

        expect(visto.eventos).toHaveLength(1);
        const [ev] = visto.eventos;
        expect(ev?.event === "error" && ev.data.code).toBe(
          "ECO_QUOTA_EXCEEDED",
        );
        expect(resultado(visto)).toBe("rechazado");
        expect(await filas(u.hilo)).toHaveLength(10);
        expect(embedding.embed).not.toHaveBeenCalled();
      });

      it("la validación (más de 2000 caracteres): un marco de TEXTO, rechazado, y ninguna fila", async () => {
        const u = await crearUsuario("demasiado-largo");
        const { body } = cuerpo(u.hilo, "a".repeat(2001));

        const visto = await enviarPorElCable(
          `http://127.0.0.1:${apiPort}/api/eco/messages`,
          u.token,
          body,
        );

        const [ev] = visto.eventos;
        expect(ev?.event === "error" && ev.data.code).toBe(
          ECO_PETICION_RECHAZADA,
        );
        expect(resultado(visto)).toBe("rechazado");
        expect(await filas(u.hilo)).toEqual([]);
        expect(embedding.embed).not.toHaveBeenCalled();
      });

      it("un hilo ajeno: rechazado, y nada escrito en él", async () => {
        const u = await crearUsuario("intruso");
        const otra = await crearUsuario("duena");
        const { body } = cuerpo(otra.hilo, "hola eco");

        const visto = await enviarPorElCable(
          `http://127.0.0.1:${apiPort}/api/eco/messages`,
          u.token,
          body,
        );

        const [ev] = visto.eventos;
        expect(ev?.event === "error" && ev.data.code).toBe(
          "ECO_THREAD_NOT_FOUND",
        );
        expect(resultado(visto)).toBe("rechazado");
        expect(await filas(otra.hilo)).toEqual([]);
      });
    });
  },
);
