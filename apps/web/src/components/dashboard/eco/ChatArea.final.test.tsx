import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EcoMessage, EcoPersona } from "@psico/types";

/**
 * El chat sigue pegado al final cuando su caja cambia de alto.
 *
 * Medido en staging el 04-12, sobre Web `aa0d8d2b`: en `/dashboard/eco` la
 * franja «Para empezar» llega unos 500 ms después de la conversación, ocupa
 * 100 px de la misma columna y la caja del chat pasa de 598 a 498 px. El chat
 * ya había bajado al final y nada volvía a bajar: el último mensaje quedaba
 * 100 px por debajo, tapado. Con la franja ya puesta, o sin sugerencias, el
 * hueco era cero.
 *
 * jsdom no calcula el layout: aquí la caja de desplazamiento se simula con sus
 * tres medidas desde antes de montar, y `scrollTop` se limita como lo limita
 * el navegador. Y `ResizeObserver`, que jsdom no tiene, se sustituye por uno
 * que la prueba dispara cuando cambia el alto. El primer aviso puede ser ya el
 * cambio de alto, si la caja cambia en el primer fotograma.
 */

const PERSONA: EcoPersona = { name: "Eco", voice: "Companion.", caps: [] };

vi.mock("@/lib/crypto/sesion-vigente", () => ({
  useMarcaDelPanel: () => "marca-A",
  porTurno: (pregunta: () => Promise<Response>) => pregunta(),
}));

import { ChatArea } from "./ChatArea";

const CLAVE = new Uint8Array(32).fill(7);
const API = "http://api.test/api";
/** Lo que mide cada fila y el resto del contenido, en la caja simulada. */
const ALTO_FILA = 60;
const ALTO_RESTO = 40;

function jwt(segundosHastaVencer: number): string {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + segundosHastaVencer;
  return `${b64({ alg: "HS256" })}.${b64({ sub: "u1", exp })}.firma`;
}

const json = (cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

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

/** Lo que guarda el servidor, por hilo, en orden de creación. */
let hilos: Record<string, EcoMessage[]> = {};
function pagina(c: EcoMessage[], cursor: string | null) {
  const fin = cursor === null ? c.length : c.findIndex((m) => m.id === cursor);
  const inicio = Math.max(0, fin - 50);
  return { messages: c.slice(inicio, fin), hasMore: inicio > 0 };
}

// ─── ResizeObserver sustituido ────────────────────────────────────────────

interface Observado {
  cb: ResizeObserverCallback;
  objetivos: Element[];
  desconectado: boolean;
}
const observadores: Observado[] = [];
class ResizeObserverDePrueba {
  private o: Observado;
  constructor(cb: ResizeObserverCallback) {
    this.o = { cb, objetivos: [], desconectado: false };
    observadores.push(this.o);
  }
  observe(el: Element) {
    this.o.objetivos.push(el);
  }
  unobserve() {}
  disconnect() {
    this.o.desconectado = true;
  }
}

// ─── La caja de desplazamiento, simulada ──────────────────────────────────

interface Caja {
  el: HTMLElement;
  alto: number;
  scrollTop: number;
}

/** El alto de la caja al montar el chat, el de staging antes de la franja. */
const ALTO_AL_NACER = 598;
const cajas = new WeakMap<Element, Caja>();

/**
 * La caja de la lista del chat, creada la primera vez que algo la mide. Así el
 * chat la mide con su alto real ya al montarse, como en el navegador.
 */
function cajaDe(el: Element): Caja | null {
  if (!(el instanceof HTMLElement) || !el.classList.contains("overflow-y-auto"))
    return null;
  let caja = cajas.get(el);
  if (!caja) {
    caja = { el, alto: ALTO_AL_NACER, scrollTop: 0 };
    cajas.set(el, caja);
  }
  return caja;
}

/** El contenido crece con las filas que hay pintadas. */
const contenido = (c: Caja) =>
  c.el.querySelectorAll("p.whitespace-pre-wrap").length * ALTO_FILA +
  ALTO_RESTO;

/**
 * Da a la lista del chat las medidas de una caja real: `scrollTop` nunca pasa
 * de lo que cabe, y cada cambio de posición lanza `scroll`, también si lo
 * mueve el código, como hace el navegador. El resto de elementos conserva las
 * medidas de jsdom.
 */
function instalarCajas() {
  const de = (k: string) =>
    Object.getOwnPropertyDescriptor(Element.prototype, k)!;
  const scrollHeight = de("scrollHeight");
  const clientHeight = de("clientHeight");
  const scrollTop = de("scrollTop");
  Object.defineProperties(HTMLElement.prototype, {
    scrollHeight: {
      configurable: true,
      get(this: HTMLElement) {
        const c = cajaDe(this);
        return c ? contenido(c) : scrollHeight.get!.call(this);
      },
    },
    clientHeight: {
      configurable: true,
      get(this: HTMLElement) {
        const c = cajaDe(this);
        return c ? c.alto : clientHeight.get!.call(this);
      },
    },
    scrollTop: {
      configurable: true,
      get(this: HTMLElement) {
        const c = cajaDe(this);
        return c ? c.scrollTop : scrollTop.get!.call(this);
      },
      set(this: HTMLElement, v: number) {
        const c = cajaDe(this);
        if (!c) return scrollTop.set!.call(this, v);
        const antes = c.scrollTop;
        c.scrollTop = Math.max(0, Math.min(v, contenido(c) - c.alto));
        if (c.scrollTop !== antes) this.dispatchEvent(new Event("scroll"));
      },
    },
  });
}

function retirarCajas() {
  for (const k of ["scrollHeight", "clientHeight", "scrollTop"]) {
    Reflect.deleteProperty(HTMLElement.prototype, k);
  }
}

/**
 * Cuánto falta para ver el final: 0 es que lo último se ve. Si todo cabe en la
 * caja, también es 0.
 */
const hastaElFinal = (c: Caja) =>
  Math.max(0, c.el.scrollHeight - c.el.scrollTop - c.el.clientHeight);

/** Avisa del tamaño actual de la caja a quien la observe. */
function avisarTamano(c: Caja) {
  act(() => {
    for (const o of observadores) {
      if (!o.desconectado && o.objetivos.includes(c.el)) {
        o.cb([], o as unknown as ResizeObserver);
      }
    }
  });
}

/** La caja cambia de alto, y se avisa a quien la observe. */
function cambiarAlto(c: Caja, alto: number) {
  c.alto = alto;
  // El navegador no deja `scrollTop` por encima de lo que ahora cabe.
  c.el.scrollTop = c.scrollTop;
  avisarTamano(c);
}

/** La persona desplaza la lista a mano. */
function desplazar(c: Caja, scrollTop: number) {
  act(() => {
    c.el.scrollTop = scrollTop;
  });
}

beforeEach(() => {
  hilos = {};
  observadores.length = 0;
  instalarCajas();
  vi.stubGlobal("ResizeObserver", ResizeObserverDePrueba);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    const m = /\/eco\/threads\/([^?]+)(?:\?cursor=(.+))?$/.exec(String(url));
    if (m) {
      return json(
        pagina(hilos[m[1]!] ?? [], m[2] ? decodeURIComponent(m[2]) : null),
      );
    }
    return json({});
  });
});
afterEach(() => {
  retirarCajas();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function chat(threadId: string) {
  return (
    <ChatArea
      threadId={threadId}
      caps={PERSONA}
      apiBase={API}
      token={jwt(600)}
      ecoKey={CLAVE}
      onMessageSent={() => {}}
    />
  );
}

/** Monta el chat en una caja de 598 px y espera a la conversación. */
async function montar(hilo: string, filas: number) {
  hilos[hilo] = Array.from({ length: filas }, (_, i) => respuesta(hilo, i));
  const vista = render(chat(hilo));
  const lista = vista.container.querySelector(".overflow-y-auto");
  const caja = lista ? cajaDe(lista) : null;
  if (!caja) throw new Error("no está la lista del chat");
  await screen.findByText(`${hilo} dice ${numero(filas - 1)}`);
  // Al llegar la conversación, el chat bajó al final.
  await waitFor(() => expect(hastaElFinal(caja)).toBe(0));
  return { vista, caja };
}

describe("ChatArea · pegado al final cuando la caja cambia de alto", () => {
  it("si la caja encoge estando al final, lo último se sigue viendo", async () => {
    const { caja } = await montar("A", 20);
    // La franja de sugerencias llega después y le quita 100 px a la caja.
    cambiarAlto(caja, 498);
    expect(hastaElFinal(caja)).toBe(0);
  });

  it("con el primer aviso del navegador delante, encoger también vuelve al final", async () => {
    const { caja } = await montar("A", 20);
    // El navegador avisa una vez al empezar a observar, sin cambio de alto.
    avisarTamano(caja);
    expect(hastaElFinal(caja)).toBe(0);
    cambiarAlto(caja, 498);
    expect(hastaElFinal(caja)).toBe(0);
  });

  it("si la persona subió a leer, que la caja encoja no la mueve", async () => {
    const { caja } = await montar("A", 20);
    desplazar(caja, 100);
    cambiarAlto(caja, 498);
    expect(caja.el.scrollTop).toBe(100);
  });

  it("a 24 px del final aún cuenta como al final; a 25, ya no", async () => {
    const { caja } = await montar("A", 20);
    const tope = caja.el.scrollHeight - caja.el.clientHeight;
    desplazar(caja, tope - 24);
    cambiarAlto(caja, 498);
    expect(hastaElFinal(caja)).toBe(0);

    desplazar(caja, caja.el.scrollHeight - caja.el.clientHeight - 25);
    const antes = caja.el.scrollTop;
    cambiarAlto(caja, 398);
    expect(caja.el.scrollTop).toBe(antes);
  });

  it("si un mensaje nuevo la baja al final, vuelve a contar como al final", async () => {
    const { vista, caja } = await montar("A", 20);
    desplazar(caja, 0);
    // Otra conversación: el chat baja a su final.
    hilos.B = Array.from({ length: 30 }, (_, i) => respuesta("B", i));
    vista.rerender(chat("B"));
    await screen.findByText("B dice 029");
    await waitFor(() => expect(hastaElFinal(caja)).toBe(0));
    cambiarAlto(caja, 498);
    expect(hastaElFinal(caja)).toBe(0);
  });

  it("«Mensajes anteriores» conserva lo que se leía, y encoger después no lo mueve", async () => {
    const { caja } = await montar("A", 70);
    // Sube hasta arriba para pedir lo anterior.
    desplazar(caja, 0);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /mensajes anteriores/i }));
    await screen.findByText("A dice 000");
    // Las 20 filas nuevas quedan encima, y la vista se queda donde estaba.
    await waitFor(() => expect(caja.el.scrollTop).toBe(20 * ALTO_FILA));
    cambiarAlto(caja, 498);
    expect(caja.el.scrollTop).toBe(20 * ALTO_FILA);
  });

  it("al desmontar deja de observar la caja", async () => {
    const { vista } = await montar("A", 20);
    expect(observadores.some((o) => !o.desconectado)).toBe(true);
    vista.unmount();
    expect(observadores.every((o) => o.desconectado)).toBe(true);
  });
});
