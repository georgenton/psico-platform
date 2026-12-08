import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EcoMessage, EcoPersona } from "@psico/types";
import { ECO_ENVIO_INCIERTO, ECO_REVISION_DEL_ENVIO } from "@psico/types";

/**
 * Dos conversaciones de la misma cuenta, con el `ChatArea` real, el consumidor
 * SSE real y la cripto real: lo único sustituido es la red, y ningún modelo.
 *
 * `EcoShell` NO remonta el chat al cambiar de hilo: el mismo componente pasa
 * de A a B. Así que todo lo que A dejó en vuelo —un envío, una página de
 * «Mensajes anteriores», una revisión— vuelve a un componente que ya enseña B.
 * Lo que A termine es de A: no borra el texto de B, no añade filas a B y no
 * invita a reenviar en B. Al volver a A, el envío incierto se resuelve allí.
 */

const PERSONA: EcoPersona = { name: "Eco", voice: "Companion.", caps: [] };

vi.mock("@/lib/crypto/sesion-vigente", () => ({
  useMarcaDelPanel: () => "marca-A",
  porTurno: (pregunta: () => Promise<Response>) => pregunta(),
}));

import { ChatArea } from "./ChatArea";

const CLAVE = new Uint8Array(32).fill(7);
const PAGINA = 50;
const API = "http://api.test/api";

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

const marco = (cuerpo: unknown) => `id: 1\ndata: ${JSON.stringify(cuerpo)}\n\n`;

/** Un flujo SSE que la prueba alimenta y cierra cuando quiere. */
function flujoControlado() {
  let ctrl!: ReadableStreamDefaultController<Uint8Array>;
  const enc = new TextEncoder();
  const res = new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        ctrl = c;
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } },
  );
  return {
    res,
    enviar: (...frames: string[]) => {
      for (const f of frames) ctrl.enqueue(enc.encode(f));
    },
    cerrar: () => ctrl.close(),
  };
}

const numero = (i: number) => String(i).padStart(3, "0");

function respuesta(hilo: string, i: number): EcoMessage {
  return {
    id: `${hilo}-${numero(i)}`,
    kind: "assistant",
    textCiphertext: null,
    textNonce: null,
    assistantText: `${hilo} dice ${numero(i)}`,
    suggestedBookId: null,
    createdAt: new Date(Date.UTC(2026, 10, 1, 10, 0, i)),
  };
}

const conversacion = (hilo: string, n: number) =>
  Array.from({ length: n }, (_, i) => respuesta(hilo, i));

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

/** Lo que guarda el servidor, por hilo y en orden de creación. */
let hilos: Record<string, EcoMessage[]> = {};
/** El contrato de `EcoService.getThread`: hacia atrás desde lo más reciente. */
function pagina(c: EcoMessage[], cursor: string | null) {
  const fin = cursor === null ? c.length : c.findIndex((m) => m.id === cursor);
  if (fin < 0) return { messages: [], hasMore: false };
  const inicio = Math.max(0, fin - PAGINA);
  return { messages: c.slice(inicio, fin), hasMore: inicio > 0 };
}

/** Las lecturas, por hilo, en el orden en que salieron. */
const leidas: string[] = [];
const enviados: Array<{
  threadId: string;
  textCiphertext: string;
  textNonce: string;
}> = [];
/** Lo que responde cada POST /eco/messages, en orden. */
let envios: Array<() => Response> = [];
/** Lecturas que la prueba retiene para soltarlas tarde (`hilo?cursor=x`). */
const retenidas = new Map<string, Array<(r: Response) => void>>();
let retener: ((u: string) => boolean) | null = null;

beforeEach(() => {
  hilos = {};
  leidas.length = 0;
  enviados.length = 0;
  envios = [];
  retenidas.clear();
  retener = null;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const u = String(url);
    if (u === `${API}/eco/messages`) {
      enviados.push(JSON.parse(String(init?.body)));
      const siguiente = envios.shift();
      return siguiente ? siguiente() : json({}, 500);
    }
    const m = /\/eco\/threads\/([^?]+)(?:\?cursor=(.+))?$/.exec(u);
    if (m) {
      const hilo = m[1]!;
      leidas.push(u.slice(API.length));
      const responder = () =>
        json(pagina(hilos[hilo] ?? [], m[2] ? decodeURIComponent(m[2]) : null));
      if (retener?.(u)) {
        return new Promise<Response>((ok) => {
          const cola = retenidas.get(hilo) ?? [];
          cola.push(ok);
          retenidas.set(hilo, cola);
        }).then(() => responder());
      }
      return responder();
    }
    return json({});
  });
});
afterEach(() => vi.restoreAllMocks());

function chat(threadId: string) {
  return (
    <ChatArea
      threadId={threadId}
      caps={PERSONA}
      apiBase={API}
      token={VIVO}
      ecoKey={CLAVE}
      onMessageSent={() => {}}
      margenDeRevisionMs={0}
    />
  );
}

const caja = () => screen.getByRole("textbox") as HTMLTextAreaElement;

/** Los textos de las respuestas en pantalla, en orden. */
const filas = () =>
  screen.queryAllByText(/^[AB] dice \d{3}$/).map((e) => e.textContent ?? "");

const esperado = (hilo: string, desde: number, hasta: number) =>
  Array.from(
    { length: hasta - desde },
    (_, i) => `${hilo} dice ${numero(desde + i)}`,
  );

async function escribir(texto: string) {
  fireEvent.change(await screen.findByRole("textbox"), {
    target: { value: texto },
  });
}

async function enviar(texto: string) {
  await escribir(texto);
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: /^enviar$/i }));
}

/** Deja correr lo que esté pendiente sin esperar nada concreto. */
const asentar = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });

const botonRevisar = () =>
  screen.queryByRole("button", { name: /revisar la conversación/i });

describe("ChatArea · lo que termina tarde en A es de A", () => {
  it("un envío incierto de A no pisa el borrador de B, no añade filas a B ni invita a reenviar allí; en A se resuelve", async () => {
    hilos = { A: conversacion("A", 3), B: conversacion("B", 2) };
    const vuelo = flujoControlado();
    envios = [() => vuelo.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 3)));
    await enviar("mensaje de A");
    await waitFor(() => expect(enviados).toHaveLength(1));

    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 2)));
    await escribir("borrador de B");

    // El servidor ya lo guardó; el navegador no recibe un solo marco.
    hilos.A!.push(usuario("A-enviado", enviados[0]!));
    await act(async () => vuelo.cerrar());
    await asentar();

    expect(caja().value).toBe("borrador de B");
    expect(screen.queryByText(ECO_ENVIO_INCIERTO)).toBeNull();
    expect(botonRevisar()).toBeNull();
    expect(screen.queryByText("mensaje de A")).toBeNull();
    expect(filas()).toEqual(esperado("B", 0, 2));
    expect(enviados).toHaveLength(1);

    // De vuelta en A: el envío sigue sin confirmar, con su texto y su revisión.
    vista.rerender(chat("A"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      ECO_ENVIO_INCIERTO,
    );
    expect(caja().value).toBe("mensaje de A");
    const antes = leidas.length;
    await userEvent.setup().click(botonRevisar()!);
    expect(await screen.findByRole("status")).toHaveTextContent(
      ECO_REVISION_DEL_ENVIO.encontrado,
    );
    // Revisó la conversación de origen, no la que estaba en pantalla antes.
    expect(
      leidas.slice(antes).every((u) => u.startsWith("/eco/threads/A")),
    ).toBe(true);
    expect(caja().value).toBe("");
    expect(enviados).toHaveLength(1);

    // Y B conserva su borrador.
    vista.rerender(chat("B"));
    await waitFor(() => expect(caja().value).toBe("borrador de B"));
  });

  it("una página de «Mensajes anteriores» de A que llega tarde no entra en B", async () => {
    hilos = { A: conversacion("A", 120), B: conversacion("B", 2) };
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 70, 120)));
    retener = (u) => u.includes("/eco/threads/A?cursor=");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /mensajes anteriores/i }));
    await waitFor(() => expect(retenidas.get("A")).toHaveLength(1));

    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 2)));
    retener = null;
    await act(async () => retenidas.get("A")![0]!(new Response()));
    await asentar();

    expect(filas()).toEqual(esperado("B", 0, 2));
    expect(
      screen.queryByRole("button", { name: /mensajes anteriores/i }),
    ).toBeNull();

    // A vuelve a abrirse por lo último, y lo anterior sigue a un clic.
    vista.rerender(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 70, 120)));
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /mensajes anteriores/i }));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 20, 120)));
  });

  it("una respuesta de A que llega estando en B no se escribe en B; al volver, A la tiene", async () => {
    hilos = { A: conversacion("A", 1), B: conversacion("B", 2) };
    const vuelo = flujoControlado();
    envios = [() => vuelo.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    await enviar("hola desde A");
    await waitFor(() => expect(enviados).toHaveLength(1));

    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 2)));
    await escribir("borrador de B");

    hilos.A!.push(usuario("A-u", enviados[0]!), respuesta("A", 1));
    await act(async () => {
      vuelo.enviar(
        marco({ event: "delta", data: { text: "A dice 001" } }),
        marco({
          event: "done",
          data: {
            messageId: "A-001",
            quotaRemaining: 9,
            sources: [{ bookTitle: "Libro de A", chapterTitle: null }],
          },
        }),
      );
      vuelo.cerrar();
    });
    await asentar();

    expect(filas()).toEqual(esperado("B", 0, 2));
    expect(screen.queryByText(/Libro de A/)).toBeNull();
    expect(
      screen.queryByRole("status", { name: /eco está pensando/i }),
    ).toBeNull();
    expect(caja().value).toBe("borrador de B");

    vista.rerender(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 2)));
    expect(screen.getByText("hola desde A")).toBeInTheDocument();
  });

  it("volver a A con su envío aún en vuelo no deja reenviar; cuando termina, A lo muestra", async () => {
    hilos = { A: conversacion("A", 1), B: conversacion("B", 1) };
    const vuelo = flujoControlado();
    envios = [() => vuelo.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    await enviar("hola desde A");
    await waitFor(() => expect(enviados).toHaveLength(1));
    hilos.A!.push(usuario("A-u", enviados[0]!));

    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 1)));
    vista.rerender(chat("A"));
    await waitFor(() => expect(screen.getByText("hola desde A")).toBeTruthy());
    // Mientras ese envío no termine, A no admite otro.
    expect(caja()).toBeDisabled();

    hilos.A!.push(respuesta("A", 1));
    await act(async () => {
      vuelo.enviar(
        marco({ event: "delta", data: { text: "A dice 001" } }),
        marco({
          event: "done",
          data: { messageId: "A-001", quotaRemaining: 9 },
        }),
      );
      vuelo.cerrar();
    });
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 2)));
    await waitFor(() => expect(caja()).not.toBeDisabled());
    expect(enviados).toHaveLength(1);
  });

  it("el aviso de crisis de A se muestra igual estando en B, sin entrar como fila de B", async () => {
    hilos = { A: conversacion("A", 1), B: conversacion("B", 2) };
    const vuelo = flujoControlado();
    envios = [() => vuelo.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    await enviar("no puedo más");
    await waitFor(() => expect(enviados).toHaveLength(1));

    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 2)));
    await escribir("borrador de B");

    await act(async () => {
      vuelo.enviar(
        marco({
          event: "crisis",
          data: {
            text: "Aviso para quien escribió en A.",
            hotline: "911 (Ecuador)",
            crisisPath: "/terapia/crisis",
          },
        }),
      );
      vuelo.cerrar();
    });

    // La ayuda no espera a nada: sale aunque la pantalla sea otra.
    const aviso = await screen.findByRole("alertdialog");
    expect(
      within(aviso).getByText("Aviso para quien escribió en A."),
    ).toBeInTheDocument();
    // …y es la única vez que aparece: no se escribió como fila de B.
    expect(screen.getAllByText("Aviso para quien escribió en A.")).toHaveLength(
      1,
    );
    expect(filas()).toEqual(esperado("B", 0, 2));
    expect(caja().value).toBe("borrador de B");
  });

  it("una revisión de A que termina estando en B no toca B; su resultado espera en A", async () => {
    hilos = { A: conversacion("A", 2), B: conversacion("B", 1) };
    const vuelo = flujoControlado();
    envios = [() => vuelo.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 2)));
    await enviar("mensaje de A");
    await waitFor(() => expect(enviados).toHaveLength(1));
    hilos.A!.push(usuario("A-enviado", enviados[0]!));
    await act(async () => vuelo.cerrar());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      ECO_ENVIO_INCIERTO,
    );

    retener = (u) => u.endsWith("/eco/threads/A");
    await userEvent.setup().click(botonRevisar()!);
    await waitFor(() => expect(retenidas.get("A")).toHaveLength(1));

    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 1)));
    // El mismo texto en B: una revisión que lo encuentra en A no lo vacía aquí.
    await escribir("mensaje de A");
    retener = null;
    await act(async () => retenidas.get("A")![0]!(new Response()));
    await asentar();

    expect(caja().value).toBe("mensaje de A");
    expect(screen.queryByText(ECO_REVISION_DEL_ENVIO.encontrado)).toBeNull();
    expect(filas()).toEqual(esperado("B", 0, 1));

    vista.rerender(chat("A"));
    expect(await screen.findByRole("status")).toHaveTextContent(
      ECO_REVISION_DEL_ENVIO.encontrado,
    );
    expect(caja().value).toBe("");
  });
});

describe("ChatArea · un resultado tardío no pisa un borrador más reciente", () => {
  it("si la caja de A ya tiene otro texto cuando vuelve su envío, se queda ese texto", async () => {
    hilos = { A: conversacion("A", 1), B: conversacion("B", 1) };
    const vuelo = flujoControlado();
    envios = [() => vuelo.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    await enviar("mensaje de A");
    await waitFor(() => expect(enviados).toHaveLength(1));
    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 1)));
    vista.rerender(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    // La caja está bloqueada mientras ese envío no termine; si aun así tiene
    // texto —el de otra vía, como una sugerencia—, el resultado no lo pisa.
    fireEvent.change(caja(), { target: { value: "otra cosa" } });
    await act(async () => vuelo.cerrar());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      ECO_ENVIO_INCIERTO,
    );
    expect(caja().value).toBe("otra cosa");
  });
});

describe("ChatArea · volver a un hilo cuya lista ya trae lo que llega", () => {
  it("si la conversación recargada ya trae la respuesta, no se añade otra vez", async () => {
    hilos = { A: conversacion("A", 1), B: conversacion("B", 1) };
    const vuelo = flujoControlado();
    envios = [() => vuelo.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    await enviar("hola desde A");
    await waitFor(() => expect(enviados).toHaveLength(1));
    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 1)));
    // El servidor ya guardó la respuesta cuando se vuelve a A.
    hilos.A!.push(usuario("A-u", enviados[0]!), respuesta("A", 1));
    vista.rerender(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 2)));
    await act(async () => {
      vuelo.enviar(
        marco({ event: "delta", data: { text: "A dice 001" } }),
        marco({
          event: "done",
          data: { messageId: "A-001", quotaRemaining: 9 },
        }),
      );
      vuelo.cerrar();
    });
    await waitFor(() => expect(caja()).not.toBeDisabled());
    await asentar();
    expect(filas()).toEqual(esperado("A", 0, 2));
  });

  it("si ya trae el aviso de crisis, el que llega no se escribe dos veces", async () => {
    const AVISO = "Aviso guardado y recibido.";
    hilos = { A: conversacion("A", 1), B: conversacion("B", 1) };
    const vuelo = flujoControlado();
    envios = [() => vuelo.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    await enviar("no puedo más");
    await waitFor(() => expect(enviados).toHaveLength(1));
    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 1)));
    hilos.A!.push({
      id: "A-crisis",
      kind: "crisis",
      textCiphertext: null,
      textNonce: null,
      assistantText: AVISO,
      suggestedBookId: null,
      createdAt: new Date(),
    });
    vista.rerender(chat("A"));
    await waitFor(() => expect(screen.getByText(AVISO)).toBeInTheDocument());
    await act(async () => {
      vuelo.enviar(
        marco({
          event: "crisis",
          data: { text: AVISO, hotline: "911", crisisPath: "/terapia/crisis" },
        }),
      );
      vuelo.cerrar();
    });
    const aviso = await screen.findByRole("alertdialog");
    expect(within(aviso).getByText(AVISO)).toBeInTheDocument();
    // Una fila en la conversación y el aviso en el diálogo: dos, no tres.
    expect(screen.getAllByText(AVISO)).toHaveLength(2);
  });
});

describe("ChatArea · dos revisiones, una por hilo", () => {
  it("la de A al terminar no suelta la de B, que sigue en curso", async () => {
    hilos = { A: conversacion("A", 1), B: conversacion("B", 1) };
    const vueloB = flujoControlado();
    const vueloA = flujoControlado();
    envios = [() => vueloB.res, () => vueloA.res];
    const vista = render(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 1)));
    await enviar("mensaje de B");
    await waitFor(() => expect(enviados).toHaveLength(1));
    await act(async () => vueloB.cerrar());
    await screen.findByRole("alert");

    vista.rerender(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    await enviar("mensaje de A");
    await waitFor(() => expect(enviados).toHaveLength(2));
    await act(async () => vueloA.cerrar());
    await screen.findByRole("alert");

    retener = (u) => /\/eco\/threads\/[AB]$/.test(u);
    await userEvent.setup().click(botonRevisar()!);
    await waitFor(() => expect(retenidas.get("A")).toHaveLength(1));

    vista.rerender(chat("B"));
    await waitFor(() => expect(botonRevisar()).not.toBeNull());
    await userEvent.setup().click(botonRevisar()!);
    // La recarga de B al volver y su revisión: las dos retenidas.
    await waitFor(() => expect(retenidas.get("B")).toHaveLength(2));
    // Se suelta la carga de B para que la lista esté; su revisión sigue.
    await act(async () => retenidas.get("B")![0]!(new Response()));

    await act(async () => retenidas.get("A")![0]!(new Response()));
    await asentar();
    expect(screen.getByRole("button", { name: /revisando/i })).toBeDisabled();
    expect(caja()).toBeDisabled();
  });
});

describe("ChatArea · volver a A mientras su revisión sigue", () => {
  it("A sigue revisando y Enter no reenvía; B se usa con normalidad; el resultado resuelve sólo A", async () => {
    hilos = { A: conversacion("A", 2), B: conversacion("B", 1) };
    const vuelo = flujoControlado();
    envios = [() => vuelo.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 2)));
    await enviar("mensaje de A");
    await waitFor(() => expect(enviados).toHaveLength(1));
    // El servidor lo guardó; el navegador no recibió un solo marco.
    hilos.A!.push(usuario("A-enviado", enviados[0]!));
    await act(async () => vuelo.cerrar());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      ECO_ENVIO_INCIERTO,
    );

    // «Revisar la conversación»: la lectura queda pendiente. Sólo esa: la
    // recarga de A al volver se sirve normal.
    let primera = true;
    retener = (u) => {
      if (!u.endsWith("/eco/threads/A") || !primera) return false;
      primera = false;
      return true;
    };
    await userEvent.setup().click(botonRevisar()!);
    await waitFor(() => expect(retenidas.get("A")).toHaveLength(1));

    // En B se escribe con normalidad, sin rastro de la revisión de A.
    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 1)));
    expect(caja()).not.toBeDisabled();
    await escribir("borrador de B");
    expect(caja().value).toBe("borrador de B");
    expect(screen.queryByRole("button", { name: /revisando/i })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();

    // De vuelta en A ANTES de que termine la revisión.
    vista.rerender(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 2)));
    // La recarga ya trae el mensaje guardado, aunque la revisión no lo sepa.
    await within(
      vista.container.querySelector<HTMLElement>(".overflow-y-auto")!,
    ).findByText("mensaje de A");
    expect(caja().value).toBe("mensaje de A");
    expect(screen.getByRole("button", { name: /revisando/i })).toBeDisabled();
    // Enter, como lo pulsaría la persona, y también directo sobre la caja.
    await userEvent.setup().type(caja(), "{Enter}");
    fireEvent.keyDown(caja(), { key: "Enter" });
    await asentar();
    expect(enviados).toHaveLength(1);
    expect(caja().value).toBe("mensaje de A");

    // Llega la lectura: resuelve el envío de A, y nada más.
    await act(async () => retenidas.get("A")![0]!(new Response()));
    expect(await screen.findByRole("status")).toHaveTextContent(
      ECO_REVISION_DEL_ENVIO.encontrado,
    );
    expect(caja().value).toBe("");
    expect(caja()).not.toBeDisabled();
    expect(enviados).toHaveLength(1);

    // B conserva su borrador y no recibe el resultado de A.
    vista.rerender(chat("B"));
    await waitFor(() => expect(caja().value).toBe("borrador de B"));
    expect(screen.queryByText(ECO_REVISION_DEL_ENVIO.encontrado)).toBeNull();
  });

  it("si la revisión de A termina estando en B, B sigue igual y al volver A ya no está revisando", async () => {
    hilos = { A: conversacion("A", 2), B: conversacion("B", 1) };
    const vuelo = flujoControlado();
    envios = [() => vuelo.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 2)));
    await enviar("mensaje de A");
    await waitFor(() => expect(enviados).toHaveLength(1));
    await act(async () => vuelo.cerrar());
    await screen.findByRole("alert");

    let primera = true;
    retener = (u) => {
      if (!u.endsWith("/eco/threads/A") || !primera) return false;
      primera = false;
      return true;
    };
    await userEvent.setup().click(botonRevisar()!);
    await waitFor(() => expect(retenidas.get("A")).toHaveLength(1));

    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 1)));
    await escribir("borrador de B");
    // No está guardado: la conversación entera se lee y no aparece.
    await act(async () => retenidas.get("A")![0]!(new Response()));
    await asentar();
    expect(caja()).not.toBeDisabled();
    expect(caja().value).toBe("borrador de B");

    vista.rerender(chat("A"));
    expect(await screen.findByRole("status")).toHaveTextContent(
      ECO_REVISION_DEL_ENVIO.ausente,
    );
    expect(
      screen.getByRole("button", { name: /revisar la conversación/i }),
    ).not.toBeDisabled();
    expect(caja().value).toBe("mensaje de A");
    expect(enviados).toHaveLength(1);
  });
});

describe("ChatArea · lo que se ve en un hilo no se queda al pasar al otro", () => {
  it("el contexto consultado y la oferta de resonancia de A no aparecen en B", async () => {
    hilos = { A: conversacion("A", 1), B: conversacion("B", 1) };
    envios = [
      () => {
        const v = flujoControlado();
        v.enviar(
          marco({ event: "delta", data: { text: "A dice 001" } }),
          marco({
            event: "done",
            data: {
              messageId: "A-001",
              quotaRemaining: 9,
              sources: [{ bookTitle: "Libro de A", chapterTitle: null }],
              resonanceOffer: {
                conceptKey: "c-a",
                conceptLabel: "Tema de A",
                bookSlug: "libro-a",
                chapterOrder: 1,
              },
            },
          }),
        );
        v.cerrar();
        return v.res;
      },
    ];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    await enviar("hola desde A");
    await waitFor(() => expect(screen.getByText(/Libro de A/)).toBeTruthy());
    expect(screen.getByText(/Tema de A/)).toBeInTheDocument();

    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 1)));
    expect(screen.queryByText(/Libro de A/)).toBeNull();
    expect(screen.queryByText(/Tema de A/)).toBeNull();
  });

  it("al volver a A con su envío en vuelo, no se ve la respuesta a medias de B", async () => {
    hilos = { A: conversacion("A", 1), B: conversacion("B", 1) };
    const vueloA = flujoControlado();
    const vueloB = flujoControlado();
    envios = [() => vueloA.res, () => vueloB.res];
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    await enviar("hola desde A");
    await waitFor(() => expect(enviados).toHaveLength(1));

    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 0, 1)));
    await enviar("hola desde B");
    await waitFor(() => expect(enviados).toHaveLength(2));
    await act(async () =>
      vueloB.enviar(
        marco({ event: "delta", data: { text: "Respuesta a medias de B" } }),
      ),
    );
    await waitFor(() =>
      expect(screen.getByText(/Respuesta a medias de B/)).toBeTruthy(),
    );

    vista.rerender(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 0, 1)));
    await asentar();
    expect(screen.queryByText(/Respuesta a medias de B/)).toBeNull();
    await act(async () => {
      vueloA.cerrar();
      vueloB.cerrar();
    });
  });

  it("una página tardía de A no reabre «Mensajes anteriores» de B mientras B sigue cargando", async () => {
    hilos = { A: conversacion("A", 120), B: conversacion("B", 120) };
    const vista = render(chat("A"));
    await waitFor(() => expect(filas()).toEqual(esperado("A", 70, 120)));
    retener = (u) => u.includes("?cursor=");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /mensajes anteriores/i }));
    await waitFor(() => expect(retenidas.get("A")).toHaveLength(1));

    vista.rerender(chat("B"));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 70, 120)));
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /mensajes anteriores/i }));
    await waitFor(() => expect(retenidas.get("B")).toHaveLength(1));

    await act(async () => retenidas.get("A")![0]!(new Response()));
    await asentar();
    // B sigue esperando su página: el botón no vuelve a ofrecerse a medias.
    expect(screen.getByRole("button", { name: /cargando/i })).toBeDisabled();
    expect(filas()).toEqual(esperado("B", 70, 120));

    await act(async () => retenidas.get("B")![0]!(new Response()));
    await waitFor(() => expect(filas()).toEqual(esperado("B", 20, 120)));
  });
});
