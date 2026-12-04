import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EcoMessage, EcoPersona } from "@psico/types";
import { ECO_ENVIO_INCIERTO, ECO_REVISION_DEL_ENVIO } from "@psico/types";

/**
 * El historial de un hilo largo, con el `ChatArea` real y un servidor en
 * memoria que pagina como `EcoService.getThread`.
 *
 * El contrato lo fija contra PostgreSQL
 * `apps/api/src/eco/eco-thread-pagination.pg-spec.ts`: la primera página son
 * los 50 mensajes más RECIENTES, `?cursor=` es el más antiguo que el cliente ya
 * tiene y devuelve los anteriores, y `hasMore` dice si quedan más antiguos.
 * Antes la API leía al revés y un hilo de más de 50 mensajes se abría por el
 * principio. Aquí se ve lo que hace el chat con ese contrato: al abrir, lo
 * último; «↑ Mensajes anteriores», lo anterior una sola vez; y «Revisar la
 * conversación», hacia atrás desde lo último.
 */

const PERSONA: EcoPersona = { name: "Eco", voice: "Companion.", caps: [] };

vi.mock("@/lib/crypto/sesion-vigente", () => ({
  useMarcaDelPanel: () => "marca-A",
  porTurno: (pregunta: () => Promise<Response>) => pregunta(),
}));

import { ChatArea } from "./ChatArea";

const CLAVE = new Uint8Array(32).fill(7);
const PAGINA = 50;

function jwt(segundosHastaVencer: number): string {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + segundosHastaVencer;
  return `${b64({ alg: "HS256" })}.${b64({ sub: "u1", exp })}.firma`;
}

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json" },
  });

/** Un flujo que se cierra sin un solo marco: el resultado queda incierto. */
const flujoVacio = () =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        c.close();
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } },
  );

const numero = (i: number) => String(i).padStart(3, "0");

function respuesta(i: number): EcoMessage {
  return {
    id: `m-${numero(i)}`,
    kind: "assistant",
    textCiphertext: null,
    textNonce: null,
    assistantText: `Respuesta ${numero(i)}`,
    suggestedBookId: null,
    createdAt: new Date(Date.UTC(2026, 10, 1, 10, 0, i)),
  };
}

const conversacion = (n: number) =>
  Array.from({ length: n }, (_, i) => respuesta(i));

/** Lo que guarda el servidor, en orden de creación. */
let conv: EcoMessage[] = [];
/** Cómo pagina el servidor: el contrato de hoy, o el de antes. */
let pagina: (
  c: EcoMessage[],
  cursor: string | null,
) => {
  messages: EcoMessage[];
  hasMore: boolean;
};
const leidas: string[] = [];
const enviados: Array<{ textCiphertext: string; textNonce: string }> = [];

/** El contrato de `EcoService.getThread`: hacia atrás desde lo más reciente. */
function haciaAtras(c: EcoMessage[], cursor: string | null) {
  const fin = cursor === null ? c.length : c.findIndex((m) => m.id === cursor);
  if (fin < 0) return { messages: [], hasMore: false };
  const inicio = Math.max(0, fin - PAGINA);
  return { messages: c.slice(inicio, fin), hasMore: inicio > 0 };
}

/** Lo que hacía la API antes: los más antiguos primero, y el cursor adelante. */
function haciaAdelante(c: EcoMessage[], cursor: string | null) {
  const desde = cursor === null ? 0 : c.findIndex((m) => m.id === cursor) + 1;
  const trozo = c.slice(desde, desde + PAGINA);
  return { messages: trozo, hasMore: desde + PAGINA < c.length };
}

beforeEach(() => {
  conv = [];
  pagina = haciaAtras;
  leidas.length = 0;
  enviados.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const u = String(url);
    if (u === "http://api.test/api/eco/messages") {
      enviados.push(JSON.parse(String(init?.body)));
      return flujoVacio();
    }
    if (u.startsWith("http://api.test/api/eco/threads/t1")) {
      leidas.push(u);
      return json(pagina(conv, new URL(u).searchParams.get("cursor")));
    }
    return json({});
  });
});
afterEach(() => vi.restoreAllMocks());

function montar() {
  return render(
    <ChatArea
      threadId="t1"
      caps={PERSONA}
      apiBase="http://api.test/api"
      token={jwt(600)}
      ecoKey={CLAVE}
      onMessageSent={() => {}}
      margenDeRevisionMs={0}
    />,
  );
}

/** Los textos de las respuestas, en el orden en que se ven. */
const enPantalla = () =>
  screen.queryAllByText(/^Respuesta \d{3}$/).map((e) => e.textContent ?? "");

const esperado = (desde: number, hasta: number) =>
  Array.from(
    { length: hasta - desde },
    (_, i) => `Respuesta ${numero(desde + i)}`,
  );

const anteriores = () =>
  screen.queryByRole("button", { name: /mensajes anteriores/i });

async function enviarSinConfirmar(texto = "hola eco") {
  const campo = await screen.findByRole("textbox");
  fireEvent.change(campo, { target: { value: texto } });
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: /^enviar$/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    ECO_ENVIO_INCIERTO,
  );
}

const revisar = () =>
  userEvent
    .setup()
    .click(screen.getByRole("button", { name: /revisar la conversación/i }));

describe("ChatArea · un hilo de más de 50 mensajes", () => {
  it("al abrirlo se ve lo último que se dijo, y queda la puerta a lo anterior", async () => {
    conv = conversacion(120);
    montar();
    await waitFor(() => expect(enPantalla()).toEqual(esperado(70, 120)));
    expect(anteriores()).not.toBeNull();
    expect(leidas).toEqual(["http://api.test/api/eco/threads/t1"]);
  });

  it("«Mensajes anteriores» antepone lo anterior una sola vez, en orden, hasta el principio", async () => {
    conv = conversacion(120);
    montar();
    await waitFor(() => expect(enPantalla()).toHaveLength(50));

    await userEvent.setup().click(anteriores()!);
    await waitFor(() => expect(enPantalla()).toEqual(esperado(20, 120)));
    expect(leidas[1]).toContain(`?cursor=${respuesta(70).id}`);

    await userEvent.setup().click(anteriores()!);
    await waitFor(() => expect(enPantalla()).toEqual(esperado(0, 120)));
    expect(leidas[2]).toContain(`?cursor=${respuesta(20).id}`);
    // Al llegar al principio no queda nada que pedir.
    expect(anteriores()).toBeNull();
  });
});

describe("ChatArea · revisar la conversación de un hilo largo", () => {
  it("lo busca desde lo más reciente: lo encuentra en la primera página sin leer el resto", async () => {
    conv = conversacion(120);
    montar();
    await enviarSinConfirmar();
    // El servidor sí lo guardó: es lo último del hilo.
    conv = [
      ...conv,
      {
        id: "m-enviado",
        kind: "user",
        textCiphertext: enviados[0]!.textCiphertext,
        textNonce: enviados[0]!.textNonce,
        assistantText: null,
        suggestedBookId: null,
        createdAt: new Date(),
      },
    ];
    const antes = leidas.length;
    await revisar();
    expect(await screen.findByRole("status")).toHaveTextContent(
      ECO_REVISION_DEL_ENVIO.encontrado,
    );
    // Una sola lectura, sin cursor: lo demás no cambia la respuesta.
    expect(leidas.slice(antes)).toEqual(["http://api.test/api/eco/threads/t1"]);
    // Se ve en la conversación, al final, y lo anterior sigue a un clic.
    expect(screen.getAllByText("hola eco").length).toBeGreaterThan(0);
    expect(enPantalla()).toEqual(esperado(71, 120));
    expect(anteriores()).not.toBeNull();
  });

  it("si no está, lee hacia atrás con el más antiguo de cada página hasta el principio", async () => {
    conv = conversacion(120);
    montar();
    await enviarSinConfirmar();
    const antes = leidas.length;
    await revisar();
    expect(await screen.findByRole("status")).toHaveTextContent(
      ECO_REVISION_DEL_ENVIO.ausente,
    );
    expect(leidas.slice(antes)).toEqual([
      "http://api.test/api/eco/threads/t1",
      `http://api.test/api/eco/threads/t1?cursor=${respuesta(70).id}`,
      `http://api.test/api/eco/threads/t1?cursor=${respuesta(20).id}`,
    ]);
    // Leída entera, la conversación queda completa y en su orden.
    expect(enPantalla()).toEqual(esperado(0, 120));
    expect(anteriores()).toBeNull();
  });

  it("páginas que se solapan —un servidor que pagina al revés— no dan «no aparece» ni duplican nada", async () => {
    pagina = haciaAdelante;
    conv = conversacion(120);
    montar();
    await waitFor(() => expect(enPantalla()).toHaveLength(50));
    await enviarSinConfirmar();
    const enLaLista = enPantalla();
    await revisar();
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        ECO_REVISION_DEL_ENVIO.incompleto,
      ),
    );
    expect(screen.queryByText(ECO_REVISION_DEL_ENVIO.ausente)).toBeNull();
    // Lo que se veía no se sustituye por una lectura que no acredita nada.
    expect(enPantalla()).toEqual(enLaLista);
    expect(new Set(enPantalla()).size).toBe(enPantalla().length);
  });
});
