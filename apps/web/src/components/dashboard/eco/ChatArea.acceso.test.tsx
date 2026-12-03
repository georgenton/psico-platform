import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EcoPersona, EcoSseEvent } from "@psico/types";

/**
 * El chat de Eco cuando el envío no puede hacerse, y cuando el acceso de la
 * página ya venció.
 *
 * Los casos salen de lo medido contra staging el 2026-12-02: un acceso de más
 * de quince minutos responde 401 antes de analizar nada; el límite de frecuencia
 * responde 429; y un mensaje de más de 2000 caracteres vuelve como HTTP 200 con
 * un único marco de texto que el analizador no lee, así que el intento acababa
 * sin ningún evento y el mensaje parecía enviado.
 */

const PERSONA: EcoPersona = { name: "Eco", voice: "Companion.", caps: [] };

const panel = vi.hoisted(() => ({ marca: "marca-A" as string | null }));
vi.mock("@/lib/crypto/sesion-vigente", () => ({
  useMarcaDelPanel: () => panel.marca,
  porTurno: (pregunta: () => Promise<Response>) => pregunta(),
}));

const envio = vi.hoisted(() => ({
  tokens: [] as Array<string | null>,
  /** Lo que pasa en cada intento, en orden. */
  intentos: [] as Array<{ status?: number; eventos?: EcoSseEvent[] }>,
}));

vi.mock("@psico/api-client", () => {
  class ApiError extends Error {
    constructor(
      public statusCode: number,
      message: string,
    ) {
      super(message);
    }
  }
  return {
    ApiError,
    ecoApi: {
      sendMessage: vi.fn(
        async (
          _cuerpo: unknown,
          opts: {
            accessToken: string | null;
            onEvent: (e: EcoSseEvent) => void;
          },
        ) => {
          envio.tokens.push(opts.accessToken);
          const intento = envio.intentos.shift() ?? { eventos: [] };
          if (intento.status) {
            throw new ApiError(
              intento.status,
              `ECO_STREAM_HTTP_${intento.status}`,
            );
          }
          for (const ev of intento.eventos ?? []) opts.onEvent(ev);
        },
      ),
    },
    resonancesApi: { confirm: vi.fn() },
  };
});

vi.mock("@psico/crypto", () => ({
  encryptString: () => ({ ciphertext: "c", nonce: "n" }),
  decryptString: () => "texto",
}));

import { ChatArea } from "./ChatArea";

const ahora = Date.now();
function jwt(segundosHastaVencer: number): string {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = Math.floor(ahora / 1000) + segundosHastaVencer;
  return `${b64({ alg: "HS256" })}.${b64({ sub: "u1", exp })}.firma`;
}
const VENCIDO = jwt(-120);
const VIVO = jwt(600);
const RENOVADO = jwt(900);

const done: EcoSseEvent = {
  event: "done",
  data: { messageId: "m1" },
} as EcoSseEvent;
const crisis: EcoSseEvent = {
  event: "crisis",
  data: { text: "Aviso.", hotline: "911", crisisPath: "/terapia/crisis" },
} as EcoSseEvent;

/** Lo que contesta `/dashboard/eco/acceso`. */
// A factory: each request gets its own response, as from a real server (a
// body can be read once).
let acceso: () => Response | { type: "opaqueredirect"; ok: false; status: 0 };
const pedidasDeAcceso: string[] = [];
/** Lo que contesta la conversación al cargarse. */
let historial: () => unknown;

function json(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  panel.marca = "marca-A";
  envio.tokens.length = 0;
  envio.intentos = [];
  pedidasDeAcceso.length = 0;
  acceso = () => json({ marca: "marca-A", token: RENOVADO });
  historial = () => ({ messages: [], hasMore: false });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    // The chat asks with its account mark: `/dashboard/eco/acceso?marca=…`.
    if (String(url).startsWith("/dashboard/eco/acceso")) {
      pedidasDeAcceso.push(String(url));
      return acceso() as Response;
    }
    if (String(url).endsWith("/eco/threads/t1")) return json(historial());
    return json({});
  });
});
afterEach(() => vi.restoreAllMocks());

function montar(token: string | null) {
  return render(
    <ChatArea
      threadId="t1"
      caps={PERSONA}
      apiBase="http://api.test/api"
      token={token}
      ecoKey={new Uint8Array(32).fill(3)}
      onMessageSent={() => {}}
    />,
  );
}

async function escribir(texto: string) {
  const campo = await screen.findByRole("textbox");
  // Pegado de golpe: escribir 2000 caracteres tecla a tecla no prueba nada más.
  fireEvent.change(campo, { target: { value: texto } });
}

async function enviar(texto = "hola") {
  await escribir(texto);
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: /enviar/i }));
}

const caja = () => screen.findByRole("textbox");
const enlaceAyuda = () =>
  screen.findByRole("link", { name: /ver líneas de ayuda/i });

describe("ChatArea · el acceso de la página venció mientras se escribía", () => {
  it("renueva antes de enviar y envía con el token nuevo", async () => {
    envio.intentos = [{ eventos: [done] }];
    montar(VENCIDO);
    await enviar();
    await waitFor(() => expect(envio.tokens).toEqual([RENOVADO]));
    expect(pedidasDeAcceso.length).toBeGreaterThanOrEqual(1);
    expect(await caja()).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("quien pide ayuda pasados los quince minutos recibe el aviso", async () => {
    envio.intentos = [{ eventos: [crisis] }];
    montar(VENCIDO);
    await enviar("no quiero vivir");
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(envio.tokens).toEqual([RENOVADO]);
  });

  it("el historial también se lee con el acceso renovado", async () => {
    montar(VENCIDO);
    await waitFor(() => {
      const hilo = vi
        .mocked(globalThis.fetch)
        .mock.calls.find(([u]) => String(u).endsWith("/eco/threads/t1"));
      expect(hilo).toBeDefined();
      const init = hilo![1] as RequestInit;
      expect((init.headers as Record<string, string>).Authorization).toBe(
        `Bearer ${RENOVADO}`,
      );
    });
  });

  it("con el acceso vivo no pregunta nada", async () => {
    envio.intentos = [{ eventos: [done] }];
    montar(VIVO);
    await enviar();
    await waitFor(() => expect(envio.tokens).toEqual([VIVO]));
    expect(pedidasDeAcceso).toEqual([]);
  });

  it("un 401 con un token que parecía vivo: renueva una vez y repite", async () => {
    envio.intentos = [{ status: 401 }, { eventos: [done] }];
    montar(VIVO);
    await enviar();
    await waitFor(() => expect(envio.tokens).toEqual([VIVO, RENOVADO]));
    expect(await caja()).toHaveValue("");
  });
});

describe("ChatArea · cuando no puede enviarse, lo dice y no lo da por enviado", () => {
  it("sin sesión: el mensaje vuelve a la caja, se ofrece volver a entrar y la ayuda", async () => {
    acceso = () => ({ type: "opaqueredirect", ok: false, status: 0 });
    montar(VENCIDO);
    await enviar();
    // Two redirects with a pause between them: one alone can be another tab
    // renewing at the same moment.
    const alerta = await screen.findByRole("alert", {}, { timeout: 4000 });
    expect(alerta).toHaveTextContent(
      /tu sesión terminó y tu mensaje no se envió/i,
    );
    // /login, not /logout: when the chat cannot tell a dead session from a
    // renewal in another tab, the link must not be able to end a live one.
    expect(
      within(alerta).getByRole("link", { name: /volver a iniciar sesión/i }),
    ).toHaveAttribute("href", "/login");
    expect(pedidasDeAcceso).toHaveLength(2);
    expect(await enlaceAyuda()).toHaveAttribute("href", "/ayuda?desde=eco");
    expect(await caja()).toHaveValue("hola");
    expect(envio.tokens).toEqual([]);
  });

  it("la sesión revocada —401 y el mismo token al renovar— tampoco se repite", async () => {
    envio.intentos = [{ status: 401 }];
    acceso = () => json({ marca: "marca-A", token: VIVO });
    montar(VIVO);
    await enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /tu sesión terminó/i,
    );
    expect(envio.tokens).toEqual([VIVO]);
    expect(await caja()).toHaveValue("hola");
  });

  it("otra cuenta en el navegador: no se usa su token", async () => {
    acceso = () => json({ marca: "marca-B", token: "token-de-B" });
    montar(VENCIDO);
    await enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent(/otra cuenta/i);
    expect(envio.tokens).toEqual([]);
    expect(
      vi
        .mocked(globalThis.fetch)
        .mock.calls.some(([, init]) =>
          JSON.stringify(init ?? {}).includes("token-de-B"),
        ),
    ).toBe(false);
    expect(await caja()).toHaveValue("hola");
  });

  it("si no se pudo renovar, lo dice sin mandar a iniciar sesión", async () => {
    acceso = () => json("", 503);
    montar(VENCIDO);
    await enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /no pudimos renovar tu sesión/i,
    );
    expect(
      screen.queryByRole("link", { name: /volver a iniciar sesión/i }),
    ).not.toBeInTheDocument();
    expect(await enlaceAyuda()).toBeInTheDocument();
  });

  it("el límite de frecuencia: el mensaje vuelve y la ayuda queda a mano", async () => {
    envio.intentos = [{ status: 429 }];
    montar(VIVO);
    await enviar("no quiero vivir");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /vas muy rápido/i,
    );
    expect(await enlaceAyuda()).toHaveAttribute("target", "_blank");
    // Nada se analizó, así que nada dice que se detectó una crisis.
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(await caja()).toHaveValue("no quiero vivir");
  });

  it("más de 2000 caracteres: no sale nada, se dice cuántos y la ayuda queda a mano", async () => {
    montar(VIVO);
    await enviar(`no quiero vivir ${"a".repeat(2000)}`);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /tiene 2016 caracteres y el máximo es 2000/i,
    );
    expect(envio.tokens).toEqual([]);
    expect(pedidasDeAcceso).toEqual([]);
    expect(await enlaceAyuda()).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("exactamente 2000 sí se envía", async () => {
    envio.intentos = [{ eventos: [done] }];
    montar(VIVO);
    await enviar("a".repeat(2000));
    await waitFor(() => expect(envio.tokens).toEqual([VIVO]));
  });

  it("un flujo que se cierra sin ningún marco legible no se da por enviado, ni por perdido", async () => {
    // El servidor guarda el mensaje ANTES de emitir el primer marco: sin `done`
    // no consta ni que llegó ni que no. Ver `ChatArea.resultado.test.tsx`.
    envio.intentos = [{ eventos: [] }];
    montar(VIVO);
    await enviar();
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent(/no pudimos confirmar el resultado/i);
    expect(aviso).not.toHaveTextContent(/no pudimos enviar/i);
    expect(await caja()).toHaveValue("hola");
    expect(
      screen.getByRole("button", { name: /revisar la conversación/i }),
    ).toBeInTheDocument();
    expect(await enlaceAyuda()).toBeInTheDocument();
  });
});

describe("ChatArea · lo que no es un envío también usa el acceso renovado", () => {
  it("al cargar la conversación sin sesión no habla de un mensaje no enviado, y se puede reintentar", async () => {
    acceso = () => ({ type: "opaqueredirect", ok: false, status: 0 });
    montar(VENCIDO);
    expect(
      await screen.findByText(
        /tu sesión terminó\. vuelve a iniciar sesión para ver esta conversación/i,
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/no se envió/i)).not.toBeInTheDocument();

    // The session came back (signed in in another tab): retrying loads it.
    acceso = () => json({ marca: "marca-A", token: RENOVADO });
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /reintentar/i }));
    await waitFor(() =>
      expect(screen.queryByText(/tu sesión terminó/i)).not.toBeInTheDocument(),
    );
    const cargas = vi
      .mocked(globalThis.fetch)
      .mock.calls.filter(([u]) => String(u).endsWith("/eco/threads/t1"));
    expect(cargas).toHaveLength(1);
    expect(
      ((cargas[0]![1] as RequestInit).headers as Record<string, string>)
        .Authorization,
    ).toBe(`Bearer ${RENOVADO}`);
  });

  it("el reporte de una respuesta sale con el acceso renovado", async () => {
    historial = () => ({
      messages: [
        {
          id: "a1",
          kind: "assistant",
          textCiphertext: null,
          textNonce: null,
          assistantText: "Una respuesta.",
          suggestedBookId: null,
          createdAt: new Date(ahora).toISOString(),
        },
      ],
      hasMore: false,
    });
    montar(VENCIDO);
    const usuario = userEvent.setup();
    await usuario.click(
      await screen.findByRole("button", { name: /reportar esta respuesta/i }),
    );
    await usuario.click(
      screen.getByRole("radio", { name: /el tono no fue apropiado/i }),
    );
    await usuario.click(
      screen.getByRole("button", { name: /enviar reporte/i }),
    );
    await waitFor(() => {
      const reporte = vi
        .mocked(globalThis.fetch)
        .mock.calls.find(
          ([u]) => String(u) === "http://api.test/api/eco/messages/a1/report",
        );
      expect(reporte).toBeDefined();
      const init = reporte![1] as RequestInit;
      expect(init.method).toBe("POST");
      expect((init.headers as Record<string, string>).Authorization).toBe(
        `Bearer ${RENOVADO}`,
      );
      expect(JSON.parse(String(init.body))).toEqual({ reason: "OFF_TONE" });
    });
    expect(
      await screen.findByText(/gracias — recibimos tu reporte/i),
    ).toBeInTheDocument();
  });

  it("confirmar una resonancia también sale con el acceso renovado", async () => {
    const oferta = { conceptKey: "eec.c1.x", conceptLabel: "Un tema" };
    envio.intentos = [
      {
        eventos: [
          {
            event: "done",
            data: { messageId: "m1", resonanceOffer: oferta },
          } as unknown as EcoSseEvent,
        ],
      },
    ];
    montar(VENCIDO);
    await enviar();
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: /añadir/i }));
    await waitFor(() => {
      const guardado = vi
        .mocked(globalThis.fetch)
        .mock.calls.find(
          ([u]) => String(u) === "http://api.test/api/resonances",
        );
      expect(guardado).toBeDefined();
      const init = guardado![1] as RequestInit;
      expect((init.headers as Record<string, string>).Authorization).toBe(
        `Bearer ${RENOVADO}`,
      );
      expect(JSON.parse(String(init.body))).toEqual({
        ...oferta,
        source: "eco",
      });
    });
    expect(await screen.findByText(/añadido a tu mapa/i)).toBeInTheDocument();
  });
});
