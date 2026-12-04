import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EcoMessage, EcoPersona } from "@psico/types";
import {
  ECO_ENVIO_INCIERTO,
  ECO_REVISION_DEL_ENVIO,
  ECO_REVISION_DEMASIADO_LARGA,
  buscarEnvioEco,
  resultadoDelEnvioEco,
} from "@psico/types";

/**
 * Lo que el chat afirma de un envío cuando termina, con el consumidor SSE REAL
 * de `@psico/api-client` y la cripto real: lo único sustituido es la red.
 *
 * El orden que esto cubre lo reproduce contra el servidor y PostgreSQL de
 * verdad `apps/api/src/eco/eco-send-outcome.pg-spec.ts`: el mensaje se guarda
 * ANTES del primer marco, así que un flujo que se cierra sin marcos legibles
 * puede venir con el mensaje ya en la base. Aquí se ve qué hace el navegador
 * con exactamente ese cable, y qué hace «Revisar la conversación».
 */

const PERSONA: EcoPersona = { name: "Eco", voice: "Companion.", caps: [] };

vi.mock("@/lib/crypto/sesion-vigente", () => ({
  useMarcaDelPanel: () => "marca-A",
  porTurno: (pregunta: () => Promise<Response>) => pregunta(),
}));

import { ChatArea } from "./ChatArea";

const CLAVE = new Uint8Array(32).fill(7);

function jwt(segundosHastaVencer: number): string {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + segundosHastaVencer;
  return `${b64({ alg: "HS256" })}.${b64({ sub: "u1", exp })}.firma`;
}
const VIVO = jwt(600);

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json" },
  });

// Los marcos salen primero; si `terminar` es «cae», la lectura SIGUIENTE falla.
// (Un `error()` dentro de `start` vaciaría la cola y los marcos no llegarían.)
const flujo = (frames: string[], terminar: "cierra" | "cae" = "cierra") => {
  let entregado = false;
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(c) {
        if (!entregado) {
          entregado = true;
          const enc = new TextEncoder();
          for (const f of frames) c.enqueue(enc.encode(f));
          if (terminar === "cierra") c.close();
          return;
        }
        c.error(new TypeError("network error"));
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } },
  );
};

const marco = (cuerpo: unknown) => `id: 1\ndata: ${JSON.stringify(cuerpo)}\n\n`;

/** Lo que responde POST /api/eco/messages, una vez por envío. */
let envio: () => Response;
/** Lo que responde cada GET de la conversación, en orden. */
let paginas: Array<() => Response | Promise<Response>>;
const enviados: Array<{ textCiphertext: string; textNonce: string }> = [];
const leidas: string[] = [];

function usuario(
  id: string,
  sobre: { textCiphertext: string; textNonce: string },
): EcoMessage {
  return {
    id,
    kind: "user",
    textCiphertext: sobre.textCiphertext,
    textNonce: sobre.textNonce,
    assistantText: null,
    suggestedBookId: null,
    createdAt: new Date(),
  };
}

beforeEach(() => {
  enviados.length = 0;
  leidas.length = 0;
  envio = () => flujo([]);
  paginas = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const u = String(url);
    if (u === "http://api.test/api/eco/messages") {
      enviados.push(JSON.parse(String(init?.body)));
      return envio();
    }
    if (u.startsWith("http://api.test/api/eco/threads/t2")) {
      return json({ messages: [], hasMore: false });
    }
    if (u.startsWith("http://api.test/api/eco/threads/t1")) {
      leidas.push(u);
      // La carga inicial de la conversación: vacía.
      if (leidas.length === 1) return json({ messages: [], hasMore: false });
      const siguiente = paginas.shift();
      return siguiente ? siguiente() : json({}, 500);
    }
    return json({});
  });
});
afterEach(() => vi.restoreAllMocks());

function chat(threadId: string, margen: number) {
  return (
    <ChatArea
      threadId={threadId}
      caps={PERSONA}
      apiBase="http://api.test/api"
      token={VIVO}
      ecoKey={CLAVE}
      onMessageSent={() => {}}
      margenDeRevisionMs={margen}
    />
  );
}

/** Sin margen: la espera de la revisión se prueba aparte. */
function montar(margen = 0) {
  return render(chat("t1", margen));
}

async function enviar(texto = "hola eco") {
  const campo = await screen.findByRole("textbox");
  await waitFor(() => expect(leidas).toHaveLength(1));
  fireEvent.change(campo, { target: { value: texto } });
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: /^enviar$/i }));
}

const revisar = () =>
  userEvent
    .setup()
    .click(screen.getByRole("button", { name: /revisar la conversación/i }));

describe("ChatArea · el servidor guardó y el flujo se cerró sin marcos", () => {
  it("no dice que no salió: conserva el texto, no reenvía solo y ofrece revisar", async () => {
    montar();
    await enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      ECO_ENVIO_INCIERTO,
    );
    expect(screen.queryByText(/no pudimos enviar/i)).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("hola eco");
    expect(
      screen.getByRole("link", { name: /ver líneas de ayuda/i }),
    ).toBeInTheDocument();
    // Una sola petición: el resultado incierto no dispara ningún reenvío.
    expect(enviados).toHaveLength(1);
  });

  it("revisar lee la conversación de verdad y encuentra ESE envío", async () => {
    montar();
    await enviar();
    await screen.findByRole("alert");
    // El servidor guardó lo que llegó: el mismo sobre cifrado.
    paginas = [
      () => json({ messages: [usuario("m-1", enviados[0]!)], hasMore: false }),
    ];
    await revisar();
    expect(await screen.findByRole("status")).toHaveTextContent(
      ECO_REVISION_DEL_ENVIO.encontrado,
    );
    // Se ve en la conversación, descifrado con la clave de la cuenta.
    expect(screen.getAllByText("hola eco").length).toBeGreaterThan(0);
    expect(leidas).toHaveLength(2);
    expect(enviados).toHaveLength(1);
  });

  it("si la conversación entera no lo tiene, dice «todavía», y deja revisar otra vez", async () => {
    montar();
    await enviar();
    await screen.findByRole("alert");
    paginas = [() => json({ messages: [], hasMore: false })];
    await revisar();
    expect(await screen.findByRole("status")).toHaveTextContent(
      ECO_REVISION_DEL_ENVIO.ausente,
    );
    // El servidor pudo escribir después: se puede volver a mirar.
    paginas = [
      () => json({ messages: [usuario("m-1", enviados[0]!)], hasMore: false }),
    ];
    await revisar();
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        ECO_REVISION_DEL_ENVIO.encontrado,
      ),
    );
  });

  it("cuando lo encuentra, el texto intacto sale de la caja: ya no hay que reenviarlo", async () => {
    montar();
    await enviar();
    await screen.findByRole("alert");
    paginas = [
      () => json({ messages: [usuario("m-1", enviados[0]!)], hasMore: false }),
    ];
    await revisar();
    await screen.findByRole("status");
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("no lee antes del margen: el servidor puede seguir escribiendo", async () => {
    montar(5_000);
    await enviar();
    await screen.findByRole("alert");
    paginas = [() => json({ messages: [], hasMore: false })];
    await revisar();
    await new Promise((r) => setTimeout(r, 300));
    expect(leidas).toHaveLength(1);
    expect(screen.getByRole("button", { name: /revisando/i })).toBeDisabled();
  });

  it("página 1 bien y página 2 falla: incompleto, nunca «no aparece»", async () => {
    montar();
    await enviar();
    await screen.findByRole("alert");
    paginas = [
      () => json({ messages: [], hasMore: true }),
      () => json({}, 500),
    ];
    await revisar();
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        ECO_REVISION_DEL_ENVIO.incompleto,
      ),
    );
    expect(screen.queryByText(ECO_REVISION_DEL_ENVIO.ausente)).toBeNull();
  });

  it("una conversación más larga que el tope lo dice, sin prometer un reintento", async () => {
    montar();
    await enviar();
    await screen.findByRole("alert");
    let n = 0;
    paginas = Array.from(
      { length: 25 },
      () => () =>
        json({
          messages: [
            usuario(`p-${n++}`, { textCiphertext: "x", textNonce: "y" }),
          ],
          hasMore: true,
        }),
    );
    await revisar();
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        ECO_REVISION_DEMASIADO_LARGA,
      ),
    );
    expect(leidas).toHaveLength(1 + 20);
    expect(
      screen.queryByRole("button", { name: /revisar la conversación/i }),
    ).toBeNull();
  });

  it("si cambias de hilo durante la revisión, su resultado no aparece en el otro", async () => {
    const vista = montar();
    await enviar();
    await screen.findByRole("alert");
    let soltar: (r: Response) => void = () => undefined;
    paginas = [() => new Promise<Response>((ok) => (soltar = ok))];
    await revisar();
    vista.rerender(chat("t2", 0));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    soltar(json({ messages: [usuario("m-1", enviados[0]!)], hasMore: false }));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(ECO_REVISION_DEL_ENVIO.encontrado)).toBeNull();
    expect(screen.getByRole("textbox")).not.toBeDisabled();
  });

  it("una lectura que falla NO demuestra que no exista, y se puede repetir", async () => {
    montar();
    await enviar();
    await screen.findByRole("alert");
    paginas = [() => json({}, 503)];
    await revisar();
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        ECO_REVISION_DEL_ENVIO.incompleto,
      ),
    );
    expect(screen.queryByText(ECO_REVISION_DEL_ENVIO.ausente)).toBeNull();
    paginas = [
      () => json({ messages: [usuario("m-1", enviados[0]!)], hasMore: false }),
    ];
    await revisar();
    expect(await screen.findByRole("status")).toHaveTextContent(
      ECO_REVISION_DEL_ENVIO.encontrado,
    );
  });

  it("sigue las páginas hacia atrás, con el cursor del MÁS ANTIGUO leído", async () => {
    montar();
    await enviar();
    await screen.findByRole("alert");
    const viejo = { textCiphertext: "otro", textNonce: "otro" };
    // La primera página es lo más reciente; la siguiente, lo anterior a ella.
    paginas = [
      () =>
        json({
          messages: [usuario("p1-a", viejo), usuario("p1-z", viejo)],
          hasMore: true,
        }),
      () => json({ messages: [usuario("p2-a", enviados[0]!)], hasMore: false }),
    ];
    await revisar();
    expect(await screen.findByRole("status")).toHaveTextContent(
      ECO_REVISION_DEL_ENVIO.encontrado,
    );
    expect(leidas[2]).toContain("?cursor=p1-a");
  });

  it("una conversación leída a medias no da «no aparece»", async () => {
    montar();
    await enviar();
    await screen.findByRole("alert");
    paginas = [() => json({ messages: [], hasMore: true })];
    await revisar();
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        ECO_REVISION_DEL_ENVIO.incompleto,
      ),
    );
  });
});

describe("ChatArea · con el aviso de crisis en pantalla", () => {
  it("la conexión cae tras el aviso: el aviso sigue, y revisar no lo borra", async () => {
    const aviso = {
      text: "Si estás en peligro, llama ahora al 911.",
      hotline: "911",
      crisisPath: "/ayuda",
    };
    envio = () => flujo([marco({ event: "crisis", data: aviso })], "cae");
    montar();
    await enviar("no quiero vivir");
    await screen.findByRole("alert");
    // El aviso está dos veces: en el modal y como burbuja de la conversación.
    const antes = screen.getAllByText(aviso.text).length;
    expect(antes).toBeGreaterThanOrEqual(2);
    // El servidor aún no devolvió el aviso guardado: la conversación no lo trae.
    paginas = [
      () => json({ messages: [usuario("m-1", enviados[0]!)], hasMore: false }),
    ];
    await revisar();
    await screen.findByRole("status");
    // Y sigue en la conversación, no sólo en el modal.
    expect(screen.getAllByText(aviso.text)).toHaveLength(antes);
  });
});

describe("ChatArea · los otros cierres", () => {
  it("un marco de error de TEXTO (la validación, antes del controlador): rechazo", async () => {
    envio = () => flujo(["event: error\ndata: Bad Request Exception\n\n"]);
    montar();
    await enviar();
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent(/no pudimos enviar tu mensaje/i);
    expect(aviso).not.toHaveTextContent(ECO_ENVIO_INCIERTO);
    expect(
      screen.queryByRole("button", { name: /revisar la conversación/i }),
    ).toBeNull();
  });

  it("la conexión cae a mitad de la lectura: incierto, no «no se envió»", async () => {
    envio = () => flujo([], "cae");
    montar();
    await enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      ECO_ENVIO_INCIERTO,
    );
  });

  it("un 5xx antes del flujo: incierto", async () => {
    envio = () => json({}, 503);
    montar();
    await enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      ECO_ENVIO_INCIERTO,
    );
  });

  it("un 429 se negó antes de leer nada: rechazo, sin ofrecer revisar", async () => {
    envio = () => json({ code: "RATE_LIMIT_EXCEEDED" }, 429);
    montar();
    await enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /vas muy rápido/i,
    );
    expect(
      screen.queryByRole("button", { name: /revisar la conversación/i }),
    ).toBeNull();
    expect(screen.getByRole("textbox")).toHaveValue("hola eco");
  });

  it("la cuota agotada llega por el flujo: rechazo con su frase", async () => {
    envio = () =>
      flujo([
        marco({
          event: "error",
          data: {
            code: "ECO_QUOTA_EXCEEDED",
            message: "Llegaste al límite de mensajes con Eco por hoy.",
          },
        }),
      ]);
    montar();
    await enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /llegaste al límite/i,
    );
    expect(
      screen.queryByRole("button", { name: /revisar la conversación/i }),
    ).toBeNull();
  });

  it("con `done`, el envío consta y el compositor queda limpio", async () => {
    envio = () =>
      flujo([
        marco({ event: "delta", data: { text: "Te leo." } }),
        marco({ event: "done", data: { messageId: "m-9", quotaRemaining: 3 } }),
      ]);
    montar();
    await enviar();
    await waitFor(
      () => expect(screen.getByText(/Te leo\./)).toBeInTheDocument(),
      { timeout: 3000 },
    );
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("las dos reglas, sin pantalla", () => {
  it("resultadoDelEnvioEco", () => {
    const r = (
      confirmado: string | null,
      estadoHttp: number | null,
      codigoDeError: string | null,
    ) => resultadoDelEnvioEco({ confirmado, estadoHttp, codigoDeError });
    expect(r("m", null, null)).toBe("confirmado");
    expect(r(null, null, null)).toBe("incierto");
    expect(r(null, 503, null)).toBe("incierto");
    expect(r(null, 400, null)).toBe("rechazado");
    expect(r(null, 429, null)).toBe("rechazado");
    expect(r(null, null, "ECO_QUOTA_EXCEEDED")).toBe("rechazado");
    expect(r(null, null, "ECO_THREAD_NOT_FOUND")).toBe("rechazado");
    expect(r(null, null, "ECO_UNKNOWN")).toBe("incierto");
    expect(r(null, null, "ECO_REQUEST_REJECTED")).toBe("rechazado");
  });

  it("buscarEnvioEco exige cifrado Y nonce, y una lectura entera para decir «ausente»", () => {
    const enviado = { ciphertext: "c1", nonce: "n1" };
    expect(
      buscarEnvioEco(
        [{ textCiphertext: "c1", textNonce: "n1" }],
        enviado,
        false,
      ),
    ).toBe("encontrado");
    expect(
      buscarEnvioEco(
        [{ textCiphertext: "c1", textNonce: "n2" }],
        enviado,
        true,
      ),
    ).toBe("ausente");
    expect(buscarEnvioEco([], enviado, false)).toBe("incompleto");
    // El mismo nonce con otro cifrado no es ESTE envío.
    expect(
      buscarEnvioEco(
        [{ textCiphertext: "c2", textNonce: "n1" }],
        enviado,
        true,
      ),
    ).toBe("ausente");
  });
});
