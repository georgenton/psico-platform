"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  EcoMessage,
  EcoPersona,
  EcoScope,
  EcoSource,
  EcoSseEvent,
  EcoThreadResponse,
} from "@psico/types";
import {
  ECO_ENVIO_INCIERTO,
  ECO_MARGEN_DE_REVISION_MS,
  ECO_MAX_CIPHERTEXT_B64,
  ECO_MAX_MESSAGE_CHARS,
  ECO_REVISION_DEL_ENVIO,
  ECO_REVISION_DEMASIADO_LARGA,
  type EnvioEcoPorConfirmar,
  type HallazgoDelEnvioEco,
  buscarEnvioEco,
  ecoErrorCopy,
  ecoMessageLength,
  resultadoDelEnvioEco,
} from "@psico/types";
import { ApiError, ecoApi } from "@psico/api-client";
import { decryptString, encryptString } from "@psico/crypto";
import { hrefAyuda } from "@/lib/ayuda";
import {
  type AccesoFallido,
  fetchConAcceso,
  useAccesoDeEco,
} from "@/lib/eco/acceso-del-chat";
import { CrisisModal } from "./CrisisModal";
import { ReportMessageModal } from "./ReportMessageModal";

/**
 * Lo que se dice cuando un envío no se hizo. `reingresar` añade el enlace para
 * volver a iniciar sesión, y sólo va cuando la sesión terminó de verdad.
 */
interface FalloDeEnvio {
  texto: string;
  reingresar: boolean;
  /**
   * Presente cuando el resultado no pudo confirmarse: el sobre que salió, el
   * texto tal como se envió y cuándo terminó el intento. Con eso se ofrece
   * revisar la conversación ANTES de reenviar.
   */
  revisar?: EnvioPorRevisar;
  /** `estado` cuando lo que se dice no es un fallo (p. ej. «sí llegó»). */
  tono?: "alerta" | "estado";
}

interface EnvioPorRevisar {
  sobre: EnvioEcoPorConfirmar;
  borrador: string;
  terminoEn: number;
}

/**
 * Lo que un hilo deja pendiente mientras se ve otro: el texto de su caja y,
 * si lo hay, lo que se le dijo de su último envío. Vuelve al abrirlo.
 */
interface PendienteDelHilo {
  borrador: string;
  error: FalloDeEnvio | null;
}

/** Cuántas páginas de 50 se leen como mucho al revisar la conversación. */
const PAGINAS_DE_REVISION = 20;

/**
 * A cuánto del final se considera que la persona sigue «al final». Un poco de
 * holgura: un desplazamiento de un par de píxeles no es subir a leer.
 */
const UMBRAL_DEL_FINAL_PX = 24;

const SESION_TERMINADA: FalloDeEnvio = {
  texto:
    "Tu sesión terminó y tu mensaje no se envió: sigue en la caja. Vuelve a iniciar sesión para continuar.",
  reingresar: true,
};

/**
 * Por qué no se pudo hablar con la API con un acceso de esta cuenta. Ninguna de
 * estas frases dice que el mensaje se envió, porque no se envió.
 */
function falloDeAcceso(acceso: AccesoFallido): FalloDeEnvio {
  switch (acceso.estado) {
    case "sin-sesion":
      return SESION_TERMINADA;
    case "otra-cuenta":
      return {
        texto:
          "Este navegador tiene ahora abierta otra cuenta, así que tu mensaje no se envió. Recarga la página para continuar.",
        reingresar: false,
      };
    case "no-disponible":
      return {
        texto:
          "No pudimos renovar tu sesión y tu mensaje no se envió. Inténtalo de nuevo en unos segundos.",
        reingresar: false,
      };
  }
}

/**
 * Lo mismo al CARGAR la conversación, donde nadie ha enviado nada: decir «tu
 * mensaje no se envió» ahí sería falso.
 */
function falloAlLeer(acceso: AccesoFallido): FalloDeEnvio {
  switch (acceso.estado) {
    case "sin-sesion":
      return {
        texto:
          "Tu sesión terminó. Vuelve a iniciar sesión para ver esta conversación.",
        reingresar: true,
      };
    case "otra-cuenta":
      return {
        texto:
          "Este navegador tiene ahora abierta otra cuenta. Recarga la página para continuar.",
        reingresar: false,
      };
    case "no-disponible":
      return {
        texto:
          "No pudimos cargar esta conversación ahora. Inténtalo de nuevo en unos segundos.",
        reingresar: false,
      };
  }
}

/**
 * La frase de una negativa que consta como anterior a guardar. Una respuesta
 * 4xx dice su estado; un marco `error` trae su propio mensaje, salvo el hilo
 * ajeno o inexistente, cuyo «mensaje» es el código máquina y el servidor lo
 * sustituye por el genérico (#858): esa frase la pone el chat.
 */
function textoDelRechazo(
  estadoHttp: number | null,
  codigo: string | null,
  mensaje: string | null,
): string {
  if (estadoHttp !== null) return ecoErrorCopy(estadoHttp).message;
  if (codigo === "ECO_THREAD_NOT_FOUND") return ecoErrorCopy(404).message;
  return mensaje ?? ecoErrorCopy(null).message;
}

function demasiadoLargo(largo: number | null): FalloDeEnvio {
  return {
    texto:
      largo === null
        ? "Tu mensaje es demasiado largo para enviarlo. Acórtalo un poco."
        : `Tu mensaje tiene ${largo} caracteres y el máximo es ${ECO_MAX_MESSAGE_CHARS}. Acórtalo para enviarlo.`,
    reingresar: false,
  };
}

/**
 * ChatArea — Sprint front-eco (web).
 *
 * The chat surface for a single active thread. Loads the message history,
 * decrypts USER ciphertexts inline, and streams Eco's replies via the
 * Server-Sent Events consumer from `@psico/api-client`.
 *
 * Sending a message:
 *   1. Encrypt the plaintext with ecoKey → { ciphertext, nonce }.
 *   2. Optimistically append a USER message to the visible list.
 *   3. Start an SSE stream — relay `delta` events into a growing
 *      assistant-message bubble, finalize on `done`, surface `crisis`
 *      via a non-dismissable modal, show inline error banner on `error`.
 *
 * Streaming feel: the LLM emits deltas in bursts (10–40 chars at a time),
 * which used to "pop" the text in jerky chunks. We now accumulate the full
 * text as it arrives (`streamTarget`) and reveal it through `useSmoothReveal`,
 * a typewriter buffer that catches up a few characters per animation frame —
 * so the reader sees a calm, steady stream regardless of network jitter.
 * Before the first token lands we show an animated three-dot "thinking"
 * indicator instead of frozen placeholder text.
 *
 * Crisis events take over the UI: we set `crisisData` and render the
 * modal — per ADR 0007 + 08-eco.md design, the user MUST see the
 * derivation message. It is painted when it ARRIVES, not when the stream
 * closes, so nothing that happens to the connection afterwards takes it away.
 */
export function ChatArea({
  threadId,
  caps,
  apiBase,
  token,
  ecoKey,
  onMessageSent,
  initialComposerText,
  onComposerSeedConsumed,
  scope,
  tituloComo = "p",
  margenDeRevisionMs = ECO_MARGEN_DE_REVISION_MS,
}: {
  threadId: string;
  caps: EcoPersona;
  apiBase: string;
  token: string | null;
  ecoKey: Uint8Array;
  onMessageSent: () => void;
  /** Sprint B — reader→Eco handoff: pre-fill the composer once (then clear). */
  initialComposerText?: string | null;
  onComposerSeedConsumed?: () => void;
  /**
   * #732 — el nivel del título lo decide QUIÉN monta el chat, no el chat.
   *
   * En `/dashboard/eco` la conversación ES la pantalla, así que su título
   * visible es el `<h1>` de la ruta. En el panel del lector, el mismo chat
   * cuelga de una pestaña dentro de una página cuyo `<h1>` es el capítulo:
   * ahí un `<h1>` sería el segundo de la ruta. Por eso el valor por defecto
   * conserva el comportamiento que ya tenía el dock.
   */
  tituloComo?: "p" | "h1";
  /** Sólo para pruebas: cuánto esperar antes de leer al revisar. */
  margenDeRevisionMs?: number;
  /**
   * Fase H — reading context for a reader-dock conversation. Scopes the RAG
   * to the book and lets the server offer the chapter's concept as a
   * confirmable resonance. Absent on the standalone Eco page.
   */
  scope?: EcoScope;
}) {
  const [messages, setMessages] = useState<EcoMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyError, setHistoryError] = useState<FalloDeEnvio | null>(null);
  // Bumped by "Reintentar" to load the conversation again.
  const [recarga, setRecarga] = useState(0);
  const [text, setText] = useState("");
  // Streaming state machine:
  //   "idle"      — nothing in flight
  //   "receiving" — SSE stream open, deltas arriving
  //   "revealing" — stream closed, typewriter still catching up to the target
  const [phase, setPhase] = useState<"idle" | "receiving" | "revealing">(
    "idle",
  );
  // Full assistant text accumulated so far (the reveal target).
  const [streamTarget, setStreamTarget] = useState("");
  const [sendError, setSendError] = useState<FalloDeEnvio | null>(null);

  // ─── Cada hilo con lo suyo ───────────────────────────────────────────────
  //
  // `EcoShell` no remonta el chat al cambiar de hilo: el mismo componente pasa
  // de A a B. Lo que A dejó en vuelo —un envío, una página anterior, una
  // revisión— termina después en un componente que ya enseña B. Antes lo
  // pintaba aquí: el texto de A sustituía el borrador de B, sus filas entraban
  // en la lista de B, y «Revisar» invitaba a reenviar en B y leía B.
  //
  // `hiloMostrado` es el hilo al que pertenecen AHORA la lista, la caja y el
  // aviso; cambia en el mismo efecto que guarda y repone lo de cada uno.
  // Lo que termina para un hilo que no se ve no toca nada visible: su texto y
  // su resultado esperan en `pendientes` hasta que se vuelva a él.
  const hiloMostrado = useRef(threadId);
  const pendientes = useRef(new Map<string, PendienteDelHilo>());
  // Sube con cada cambio de hilo: una página anterior pedida en otra vista no
  // se antepone a la lista de ésta.
  const vista = useRef(0);
  // Espejos de la caja y del aviso, al día también entre `set` y render.
  const textoRef = useRef(text);
  textoRef.current = text;
  const errorRef = useRef(sendError);
  errorRef.current = sendError;
  // Los hilos con un envío aún en vuelo. Volver a uno de ellos no deja enviar
  // otro hasta que ése termine.
  const [enVuelo, setEnVuelo] = useState<ReadonlySet<string>>(() => new Set());
  // Los hilos con una revisión en curso, tras un resultado incierto. Volver a
  // uno de ellos sigue diciendo «Revisando…» y no deja reenviar hasta que la
  // revisión termine: reenviar justo entonces es el duplicado que la revisión
  // existe para evitar. Antes era un único sí/no que el cambio de hilo
  // apagaba, y al volver a A, Enter enviaba otra vez.
  const [enRevision, setEnRevision] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const revisando = enRevision.has(threadId);

  const ponerTexto = useCallback((ajustar: (t: string) => string) => {
    const siguiente = ajustar(textoRef.current);
    textoRef.current = siguiente;
    setText(siguiente);
  }, []);
  const ponerError = useCallback((error: FalloDeEnvio | null) => {
    errorRef.current = error;
    setSendError(error);
  }, []);

  /**
   * Entrega a su hilo lo que dejó un envío o una revisión: en pantalla si es
   * el que se ve, y si no, guardado para cuando se vuelva a él. `ajustar`
   * recibe el texto que tenga la caja de ESE hilo, nunca el de otro.
   */
  const entregar = useCallback(
    (
      hilo: string,
      error: FalloDeEnvio | null,
      ajustar: (t: string) => string,
    ) => {
      if (hiloMostrado.current === hilo) {
        ponerError(error);
        ponerTexto(ajustar);
        return;
      }
      const previo = pendientes.current.get(hilo) ?? {
        borrador: "",
        error: null,
      };
      pendientes.current.set(hilo, {
        borrador: ajustar(previo.borrador),
        error,
      });
    },
    [ponerError, ponerTexto],
  );
  // The token the page rendered with lives fifteen minutes; this hands out one
  // that is alive and belongs to this account, renewing it when needed.
  const obtenerAcceso = useAccesoDeEco(token);
  const [crisisData, setCrisisData] = useState<{
    text: string;
    hotline: string;
    crisisPath: string;
    country?: string;
  } | null>(null);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportFlash, setReportFlash] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // Fase H — sources retrieved for the last reply + the resonance offer.
  const [lastSources, setLastSources] = useState<EcoSource[]>([]);
  const [offer, setOffer] = useState<{
    conceptKey: string;
    conceptLabel: string;
    bookSlug: string;
    chapterOrder: number;
  } | null>(null);
  const [offerState, setOfferState] = useState<
    "idle" | "saving" | "done" | "error"
  >("idle");

  // Sprint B — seed the composer from a reader→Eco handoff exactly once.
  const seededRef = useRef(false);
  useEffect(() => {
    if (seededRef.current || !initialComposerText) return;
    seededRef.current = true;
    setText(initialComposerText);
    onComposerSeedConsumed?.();
  }, [initialComposerText, onComposerSeedConsumed]);

  // Holds the finalized reply while the typewriter finishes revealing it, so
  // we can swap the streaming bubble for a persisted message with no snap.
  const finalizeRef = useRef<{
    id: string;
    text: string;
  } | null>(null);

  const busy = phase !== "idle" || enVuelo.has(threadId);
  const displayed = useSmoothReveal(streamTarget, busy);

  // ─── Change of thread: each one keeps what is its own ────────────────────
  useEffect(() => {
    const previo = hiloMostrado.current;
    if (previo === threadId) return;
    // Lo que se deja: el texto de la caja y, si un envío quedó sin confirmar,
    // su aviso con la revisión. Los demás avisos ya cumplieron.
    const error = errorRef.current;
    pendientes.current.set(previo, {
      borrador: textoRef.current,
      error: error?.revisar ? error : null,
    });
    hiloMostrado.current = threadId;
    vista.current += 1;
    // Lo que se encuentra: lo que este hilo dejó, o una caja vacía.
    const guardado = pendientes.current.get(threadId);
    pendientes.current.delete(threadId);
    ponerTexto(() => guardado?.borrador ?? "");
    ponerError(guardado?.error ?? null);
    // Nada de lo que estaba en curso en la vista anterior sigue aquí. (Una
    // respuesta de A a medio revelar no llega a la lista de B: la carga de B
    // la sustituye, y su propio envío pone `finalizeRef` a cero antes de usarlo.)
    setStreamTarget("");
    setPhase("idle");
    setLoadingMore(false);
    setLastSources([]);
    setOffer(null);
  }, [threadId, ponerTexto, ponerError]);

  // ─── Load history when thread changes ────────────────────────────────────

  useEffect(() => {
    let active = true;
    setLoading(true);
    setHistoryError(null);
    setMessages([]);
    void (async () => {
      try {
        const r = await fetchConAcceso(
          obtenerAcceso,
          `${apiBase}/eco/threads/${threadId}`,
        );
        if (!active) return;
        if ("acceso" in r) {
          setHistoryError(falloAlLeer(r.acceso));
          return;
        }
        if (!r.res.ok) throw new Error(`HTTP ${r.res.status}`);
        const data = (await r.res.json()) as EcoThreadResponse;
        if (!active) return;
        setMessages(data.messages);
        setHasMore(data.hasMore);
      } catch {
        if (active)
          setHistoryError({
            texto: "No pudimos cargar este hilo.",
            reingresar: false,
          });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [threadId, apiBase, obtenerAcceso, recarga]);

  // Scroll to bottom on new messages + every typewriter tick. We skip this
  // when `loadingMore` is true — that's the only path that prepends to the
  // list and the user is reading at the top, not the bottom.
  useEffect(() => {
    if (loadingMore) return;
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, displayed, phase, loadingMore]);

  // ─── Pegado al final aunque la caja cambie de alto ───────────────────────
  //
  // Bajar al final no basta si la caja encoge DESPUÉS. Medido en staging: en
  // `/dashboard/eco` la franja «Para empezar» llega unos 500 ms después de la
  // conversación, ocupa 100 px de la misma columna y la caja pasa de 598 a 498:
  // el último mensaje quedaba tapado hasta que la persona desplazaba. Ningún
  // efecto vuelve a correr, porque la lista no cambió.
  //
  // Si la persona estaba al final cuando cambia el alto, se vuelve al final.
  // Si había subido a leer, no se la mueve. «Estaba al final» se calcula con
  // el alto de ANTES, que es lo que veía: al encoger, `scrollTop` no cambia.
  // No se deduce del evento `scroll`, y la razón está medida en Chromium. El
  // aviso de tamaño puede llegar antes que ese evento en el mismo fotograma, y
  // el evento puede medir una caja que ya encogió y concluir que no está al
  // final.
  //
  // El alto se mide al montar, no en el primer aviso: si la caja cambia en el
  // primer fotograma, ese aviso ya trae el alto nuevo.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let alto = el.clientHeight;
    const observador = new ResizeObserver(() => {
      const antes = alto;
      alto = el.clientHeight;
      const estabaAlFinal =
        el.scrollHeight - el.scrollTop - antes <= UMBRAL_DEL_FINAL_PX;
      if (estabaAlFinal) el.scrollTop = el.scrollHeight;
    });
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  // ─── Commit the reply once the typewriter catches up ─────────────────────
  //
  // While `phase === "revealing"` the stream is already closed and the full
  // text lives in `streamTarget`; we wait for `displayed` to reach it, then
  // persist the assistant bubble and go idle. Because both bubbles render the
  // exact same text at that instant, the swap is invisible.
  useEffect(() => {
    if (phase !== "revealing") return;
    if (displayed.length < streamTarget.length) return;
    const fin = finalizeRef.current;
    finalizeRef.current = null;
    if (fin && fin.text) {
      // Al volver a un hilo con su envío en vuelo, la lista se cargó de nuevo:
      // si ya trae esta respuesta, no se añade otra vez.
      setMessages((m) =>
        m.some((x) => x.id === fin.id)
          ? m
          : [
              ...m,
              {
                id: fin.id,
                kind: "assistant",
                textCiphertext: null,
                textNonce: null,
                assistantText: fin.text,
                suggestedBookId: null,
                createdAt: new Date(),
              },
            ],
      );
    }
    setPhase("idle");
    setStreamTarget("");
    onMessageSent();
  }, [phase, displayed, streamTarget, onMessageSent]);

  // ─── Load older (pagination) ─────────────────────────────────────────────

  const loadOlder = useCallback(async () => {
    if (!hasMore || loadingMore || messages.length === 0) return;
    const oldestId = messages[0]?.id;
    if (!oldestId || oldestId.startsWith("local-")) return; // optimistic msg
    // Pedida en ESTA vista: si se cambia de hilo antes de que llegue, la página
    // es de otra lista y no se antepone a la que se ve.
    const miVista = vista.current;
    setLoadingMore(true);

    // Snapshot scroll geometry so we can restore position after prepending.
    const el = scrollRef.current;
    const prevHeight = el?.scrollHeight ?? 0;
    const prevTop = el?.scrollTop ?? 0;

    try {
      const r = await fetchConAcceso(
        obtenerAcceso,
        `${apiBase}/eco/threads/${threadId}?cursor=${encodeURIComponent(oldestId)}`,
      );
      if ("acceso" in r) throw new Error(r.acceso.estado);
      if (!r.res.ok) throw new Error(`HTTP ${r.res.status}`);
      const data = (await r.res.json()) as EcoThreadResponse;
      if (vista.current !== miVista) return;
      setMessages((prev) => [...data.messages, ...prev]);
      setHasMore(data.hasMore);

      // After React commits, restore scroll so the user stays anchored on
      // the message they were reading.
      requestAnimationFrame(() => {
        if (el) {
          const delta = el.scrollHeight - prevHeight;
          el.scrollTop = prevTop + delta;
        }
      });
    } catch {
      // Silent fail — user can retry by scrolling again.
    } finally {
      // El cambio de hilo ya lo soltó; aquí podría soltar el de otra vista.
      if (vista.current === miVista) setLoadingMore(false);
    }
  }, [hasMore, loadingMore, messages, apiBase, threadId, obtenerAcceso]);

  // ─── Send ────────────────────────────────────────────────────────────────

  const send = useCallback(async () => {
    // Mientras se revisa la conversación no sale nada: reenviar justo entonces
    // es el duplicado que la revisión existe para evitar.
    if (!text.trim() || busy || revisando) return;
    const plain = text.trim();

    // The size limit is checked HERE, before anything leaves. Over the limit
    // the API's ValidationPipe rejects the request, and on this SSE route that
    // rejection arrives as HTTP 200 with a plain-text `event: error` frame the
    // parser cannot read — measured against staging. The attempt then ended
    // with no event at all, the message looked sent, and nothing had been
    // analysed. The draft stays in the box.
    const largo = ecoMessageLength(plain);
    if (largo > ECO_MAX_MESSAGE_CHARS) {
      setSendError(demasiadoLargo(largo));
      return;
    }
    const envelope = encryptString(plain, ecoKey);
    if (envelope.ciphertext.length > ECO_MAX_CIPHERTEXT_B64) {
      setSendError(demasiadoLargo(null));
      return;
    }

    // Este envío es de ESTE hilo. Si se cambia de hilo antes de que termine, lo
    // que traiga no se pinta en el otro —ni filas, ni texto, ni avisos— y su
    // resultado espera en el suyo. Sólo la ayuda de crisis no espera a nada.
    const hilo = threadId;
    const enPantalla = () => hiloMostrado.current === hilo;

    finalizeRef.current = null;
    setPhase("receiving");
    setStreamTarget("");
    ponerError(null);
    ponerTexto(() => "");
    setEnVuelo((s) => new Set(s).add(hilo));

    // Optimistically push the user's message so it shows immediately
    // even before the server confirms.
    const optimisticId = `local-${Date.now()}`;
    const optimisticUser: EcoMessage = {
      id: optimisticId,
      kind: "user",
      textCiphertext: envelope.ciphertext,
      textNonce: envelope.nonce,
      assistantText: null,
      suggestedBookId: null,
      createdAt: new Date(),
    };
    setMessages((m) => [...m, optimisticUser]);

    let buffered = "";
    // Un `error` dentro del flujo NO lanza: el `break` sale del switch y la
    // ejecución continúa hasta el final del envío. Sin esta bandera, los
    // deltas ya recibidos entraban en `if (buffered)` y una respuesta
    // parcial FALLIDA se revelaba y se guardaba como burbuja del asistente,
    // con un id inventado y sin `done`. El intento se marca aquí y se cierra
    // abajo, en un solo sitio.
    let fallo: string | null = null;
    let codigoDeError: string | null = null;
    let avisado = false;
    let doneMessageId: string | null = null;

    /**
     * El aviso se pinta al llegar, y no es parte del intento: lo que le pase
     * después a la conexión rebobina lo que la persona escribió, no esto.
     *
     * La ayuda sale SIEMPRE, también si en pantalla hay ya otro hilo: no se
     * retiene para nadie. Lo que sólo va a su hilo es la fila del aviso.
     */
    const avisar = (
      aviso: Extract<EcoSseEvent, { event: "crisis" }>["data"],
    ) => {
      avisado = true;
      setCrisisData(aviso);
      if (!enPantalla()) return;
      setMessages((m) =>
        m.some((x) => x.kind === "crisis" && x.assistantText === aviso.text)
          ? m
          : [
              ...m,
              {
                id: `crisis-${Date.now()}`,
                kind: "crisis",
                textCiphertext: null,
                textNonce: null,
                assistantText: aviso.text,
                suggestedBookId: null,
                createdAt: new Date(),
              },
            ],
      );
    };

    /** Lo que se ve de este intento, sólo si su hilo es el que se ve. */
    const soltarVista = () => {
      if (!enPantalla()) return;
      finalizeRef.current = null;
      setStreamTarget("");
      setPhase("idle");
    };

    /**
     * Deshacer este intento: ni burbuja huérfana, ni texto perdido, ni fase
     * ocupada. Lo usan los dos caminos de fallo —el `catch` y el evento del
     * flujo— para que no puedan discrepar.
     *
     * El texto vuelve a la caja de SU hilo, y sólo si esa caja está vacía: un
     * borrador más reciente no se pisa.
     */
    const rebobinar = (motivo: FalloDeEnvio) => {
      if (enPantalla()) {
        setMessages((m) => m.filter((msg) => msg.id !== optimisticId));
      }
      soltarVista();
      entregar(hilo, motivo, (t) => (t.trim() ? t : plain));
    };

    /**
     * El resultado no pudo confirmarse: el mensaje pudo quedar guardado o no.
     * El texto vuelve a la caja —nada se pierde—, pero ni se dice que no salió
     * ni se reenvía solo: se ofrece revisar la conversación, buscando ESTE
     * sobre cifrado, antes de que la persona decida reenviarlo.
     */
    const dejarIncierto = () =>
      rebobinar({
        texto: ECO_ENVIO_INCIERTO,
        reingresar: false,
        revisar: {
          sobre: { ciphertext: envelope.ciphertext, nonce: envelope.nonce },
          borrador: plain,
          terminoEn: Date.now(),
        },
      });

    // One attempt with a given token. A 401 is thrown before any event is
    // read, so a second attempt never repeats something that was processed.
    const intentar = (accessToken: string) =>
      ecoApi.sendMessage(
        {
          threadId: hilo,
          textPlaintext: plain,
          textCiphertext: envelope.ciphertext,
          textNonce: envelope.nonce,
          ...(scope ? { scope } : {}),
        },
        {
          baseUrl: apiBase.replace(/\/api$/, ""), // ecoApi adds /api itself
          accessToken,
          onEvent: (ev: EcoSseEvent) => {
            switch (ev.event) {
              case "delta":
                buffered += ev.data.text;
                if (enPantalla()) setStreamTarget(buffered);
                break;
              case "crisis":
                avisar(ev.data);
                break;
              case "suggestion":
                // v1 just appends a note. Future: render a book/exercise card.
                buffered += `\n\n📚 Sugerencia: ${ev.data.rationale}`;
                if (enPantalla()) setStreamTarget(buffered);
                break;
              case "done":
                doneMessageId = ev.data.messageId;
                // Fase H — surface the retrieved sources + the resonance offer,
                // only under the conversation they belong to.
                if (enPantalla()) {
                  setLastSources(ev.data.sources ?? []);
                  if (ev.data.resonanceOffer) {
                    setOffer(ev.data.resonanceOffer);
                    setOfferState("idle");
                  }
                }
                break;
              case "error":
                // Sólo se anota. El rebobinado vive en un único sitio, tras
                // cerrarse el flujo, para que no haya dos versiones de qué
                // significa que este intento falló.
                fallo = ev.data.message;
                codigoDeError = ev.data.code ?? null;
                break;
            }
          },
        },
      );

    try {
      try {
        // Nothing is sent without an access of THIS account that is alive. The
        // page's token lives fifteen minutes and the person may have been here
        // longer; past that, the request was refused before Eco could read it.
        const acceso = await obtenerAcceso();
        if (acceso.estado !== "vigente") {
          rebobinar(falloDeAcceso(acceso));
          return;
        }
        try {
          await intentar(acceso.token);
        } catch (err) {
          if (!(err instanceof ApiError) || err.statusCode !== 401) throw err;
          // Refused although it looked alive: ask once for a fresh one. The
          // same token back means the session was revoked, not that it expired.
          const otro = await obtenerAcceso({ forzar: true });
          if (otro.estado !== "vigente") {
            rebobinar(falloDeAcceso(otro));
            return;
          }
          if (otro.token === acceso.token) {
            rebobinar(SESION_TERMINADA);
            return;
          }
          await intentar(otro.token);
        }
      } catch (err) {
        // El diagnóstico se queda en la consola, que es donde sirve; a la
        // pantalla sólo va una frase escrita para leerse. Antes iba
        // `err.message`, y como el cliente metía ahí el cuerpo de la respuesta,
        // la burbuja llegó a enseñar el sobre JSON del API con su código dentro
        // (#741).
        console.error("Eco sendMessage failed", err);
        const status = err instanceof ApiError ? err.statusCode : null;
        if (status === 401) {
          rebobinar(SESION_TERMINADA);
          return;
        }
        // Un 4xx se negó antes de leer nada. Sin respuesta, con un 5xx o con el
        // flujo cortado a medias, el mensaje pudo quedar guardado: el servidor
        // lo escribe antes de emitir el primer marco.
        const resultado = resultadoDelEnvioEco({
          confirmado: doneMessageId,
          estadoHttp: status,
          codigoDeError,
        });
        if (resultado === "rechazado") {
          rebobinar({
            texto: textoDelRechazo(status, codigoDeError, fallo),
            reingresar: false,
          });
          return;
        }
        if (resultado === "incierto") {
          dejarIncierto();
          return;
        }
        // `done` llegó antes del corte: el envío consta, y se cierra abajo.
      }

      // Crisis takes over immediately — it should feel urgent, not gently
      // typed. It is already on screen; what is left is to close the attempt.
      //
      // OJO con lo que esto NO afirma: que la persona recibiera la ayuda no
      // dice que su mensaje conste en el historial. Con la detección local el
      // aviso sale antes de guardar nada, y lo que se guarda después —con un
      // plazo— puede no llegar; con la del modelo, el mensaje ya estaba
      // guardado y es la fila del aviso la que puede faltar.
      if (avisado) {
        soltarVista();
        onMessageSent();
        return;
      }

      // Sin `done` no hay confirmación, y sólo una negativa de la lista de
      // `ECO_RECHAZOS_ANTES_DE_GUARDAR` acredita que no se guardó. El resto —un
      // flujo que se cerró sin un solo marco legible, un `error` del modelo o
      // de los embeddings, o una respuesta a medias— puede llegar con el
      // mensaje ya en la base: el servidor lo guarda antes de emitir el primer
      // `delta`. Lo que haya llegado de respuesta no se revela como si
      // estuviera completa.
      const resultado = resultadoDelEnvioEco({
        confirmado: doneMessageId,
        estadoHttp: null,
        codigoDeError,
      });
      if (resultado === "rechazado") {
        rebobinar({
          texto: textoDelRechazo(null, codigoDeError, fallo),
          reingresar: false,
        });
        return;
      }
      if (resultado === "incierto") {
        dejarIncierto();
        return;
      }

      // Confirmado. Si su hilo ya no se ve, no hay nada que pintar: al volver
      // a él, la conversación se carga de nuevo y la respuesta está.
      if (buffered && enPantalla()) {
        // Hand off to the reveal phase: keep streaming the target visually
        // until the typewriter catches up, then the commit effect persists the
        // bubble.
        finalizeRef.current = {
          id: doneMessageId ?? `local-asst-${Date.now()}`,
          text: buffered,
        };
        setPhase("revealing");
      } else {
        // A `done` with no text and no crisis (shouldn't happen), or a reply
        // whose thread is no longer on screen — just go idle.
        soltarVista();
        onMessageSent();
      }
    } finally {
      setEnVuelo((s) => {
        const sin = new Set(s);
        sin.delete(hilo);
        return sin;
      });
    }
  }, [
    text,
    busy,
    ecoKey,
    threadId,
    apiBase,
    obtenerAcceso,
    onMessageSent,
    scope,
    revisando,
    ponerError,
    ponerTexto,
    entregar,
  ]);

  // ─── Revisar un envío cuyo resultado no pudo confirmarse ──────────────────
  //
  // Lee la conversación de verdad —con el acceso del chat— y busca el sobre
  // cifrado exacto que salió. Las páginas van HACIA ATRÁS: la primera son los
  // mensajes más recientes —donde estará el envío, si se guardó— y cada cursor
  // es el más antiguo ya leído. En cuanto aparece, lo que falta leer no cambia
  // la respuesta. «No aparece» sólo se dice con la conversación leída ENTERA.
  // Cualquier lectura que falle, se quede a medias o traiga páginas que se
  // solapan responde `incompleto`, que no demuestra nada, y la revisión puede
  // repetirse.
  const revisar = useCallback(
    async (envio: EnvioPorRevisar) => {
      const hilo = threadId;
      setEnRevision((s) => new Set(s).add(hilo));
      // El servidor puede seguir escribiendo después de que el navegador se fue:
      // antes del margen, ni la conversación entera dice que no está.
      const falta = envio.terminoEn + margenDeRevisionMs - Date.now();
      if (falta > 0) await new Promise((r) => setTimeout(r, falta));
      // Siempre un tramo CONTIGUO que acaba en el mensaje más reciente: cada
      // página leída va delante de las anteriores.
      const leidos: EcoMessage[] = [];
      const vistos = new Set<string>();
      let completa = false;
      let tope = false;
      let sesionTerminada = false;
      try {
        let cursor: string | undefined;
        for (let pagina = 0; ; pagina++) {
          if (pagina === PAGINAS_DE_REVISION) {
            tope = true;
            break;
          }
          const r = await fetchConAcceso(
            obtenerAcceso,
            `${apiBase}/eco/threads/${hilo}${
              cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""
            }`,
          );
          if ("acceso" in r) {
            sesionTerminada = r.acceso.estado === "sin-sesion";
            break;
          }
          if (!r.res.ok) break;
          const data = (await r.res.json()) as EcoThreadResponse;
          // Una página que repite lo ya leído no viene de donde se pidió —un
          // servidor que pagina en otra dirección, por ejemplo—: lo leído deja
          // de ser un tramo seguido y no acredita nada.
          if (data.messages.some((m) => vistos.has(m.id))) break;
          for (const m of data.messages) vistos.add(m.id);
          leidos.unshift(...data.messages);
          if (!data.hasMore) {
            completa = true;
            break;
          }
          if (
            buscarEnvioEco(data.messages, envio.sobre, false) === "encontrado"
          )
            break;
          const masAntiguo = data.messages[0]?.id;
          if (!masAntiguo) break;
          cursor = masAntiguo;
        }
      } catch {
        completa = false;
      }
      const hallazgo: HallazgoDelEnvioEco = buscarEnvioEco(
        leidos,
        envio.sobre,
        completa,
      );
      // Si en pantalla hay otro hilo, la lista y el botón que se ven son de
      // ése: no se tocan. El resultado va a SU hilo, que lo enseña al volver.
      const enPantalla = hiloMostrado.current === hilo;
      // La lista se sustituye por lo leído cuando es la conversación ENTERA o
      // cuando el envío está en ella —un tramo que acaba en lo más reciente es
      // lo mismo que muestra una recarga—, sin perder el aviso de crisis que se
      // pintó aquí y el servidor aún no devuelve.
      if (enPantalla && (completa || hallazgo === "encontrado")) {
        setMessages((antes) => [
          ...leidos,
          ...antes.filter(
            (m) =>
              m.id.startsWith("crisis-") &&
              !leidos.some(
                (l) =>
                  l.kind === "crisis" && l.assistantText === m.assistantText,
              ),
          ),
        ]);
        // Si quedó algo más antiguo sin leer, el botón de mensajes anteriores
        // sigue desde el más antiguo de lo leído.
        setHasMore(!completa);
      }
      entregar(
        hilo,
        hallazgo === "encontrado"
          ? {
              texto: ECO_REVISION_DEL_ENVIO.encontrado,
              reingresar: false,
              tono: "estado",
            }
          : hallazgo === "ausente"
            ? {
                texto: ECO_REVISION_DEL_ENVIO.ausente,
                reingresar: false,
                tono: "estado",
                revisar: envio,
              }
            : tope
              ? { texto: ECO_REVISION_DEMASIADO_LARGA, reingresar: false }
              : {
                  texto: ECO_REVISION_DEL_ENVIO.incompleto,
                  reingresar: sesionTerminada,
                  revisar: envio,
                },
        // Ya consta: el texto que sigue en la caja de ESE hilo, si nadie lo
        // tocó, es un duplicado esperando un Enter. Cualquier otro texto —uno
        // más reciente, o el de otro hilo— se queda como está.
        (t) => (hallazgo === "encontrado" && t === envio.borrador ? "" : t),
      );
      // Se suelta la de ESTE hilo, esté o no en pantalla; la de otro sigue.
      setEnRevision((s) => {
        const siguiente = new Set(s);
        siguiente.delete(hilo);
        return siguiente;
      });
    },
    [apiBase, threadId, obtenerAcceso, margenDeRevisionMs, entregar],
  );

  const confirmOffer = useCallback(async () => {
    if (!offer) return;
    setOfferState("saving");
    try {
      // With the chat's own access, not the layout's: an offer arrives after a
      // reply, and the page may have been open far longer than fifteen minutes.
      const r = await fetchConAcceso(obtenerAcceso, `${apiBase}/resonances`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...offer, source: "eco" }),
      });
      if ("acceso" in r || !r.res.ok) throw new Error("RESONANCE_NOT_SAVED");
      setOfferState("done");
    } catch {
      setOfferState("error");
    }
  }, [offer, obtenerAcceso, apiBase]);

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <>
      {/* El alto NO se fija aquí: depende de dónde esté montado el chat, y eso
          lo sabe `.eco-chat-caja` (`dashboard-design.css`). En la pantalla de
          Eco toma lo que deja la columna; en el panel del lector, lo de
          siempre. */}
      <section
        className="eco-chat-caja flex flex-col rounded-3xl bg-white"
        style={{ border: "1.5px solid var(--color-warm-200)" }}
      >
        {/* Header with persona */}
        <header
          className="border-b px-5 py-3"
          style={{ borderColor: "var(--color-warm-100)" }}
        >
          <div className="flex items-center gap-3">
            <span aria-hidden className="text-xl">
              🌿
            </span>
            <div>
              {/* El mismo texto que ve una persona mirando la pantalla es el
                  que anuncia un lector de pantalla: no se inventa un título
                  oculto ni se duplica el visible. */}
              <TituloDeEco como={tituloComo}>{caps.name}</TituloDeEco>
              <p
                className="text-[11px]"
                style={{ color: "var(--color-warm-500)" }}
              >
                Companion · no reemplaza a un profesional
              </p>
            </div>
          </div>
        </header>

        {/* Report-sent flash banner */}
        {reportFlash ? (
          <div
            className="mx-5 mt-3 rounded-xl px-3 py-2 text-[12px]"
            role="status"
            style={{
              background: "var(--color-sage-50, #F0F6EE)",
              color: "var(--color-sage-700, #2F5A2A)",
            }}
          >
            {reportFlash}
          </div>
        ) : null}

        {/* Messages */}
        <div
          ref={scrollRef}
          className="flex-1 space-y-3 overflow-y-auto px-5 py-4"
        >
          {hasMore && messages.length > 0 ? (
            <div className="flex justify-center pb-2">
              <button
                type="button"
                onClick={() => void loadOlder()}
                disabled={loadingMore}
                className="rounded-full border-[1.5px] bg-white px-3 py-1 text-[11.5px] font-semibold disabled:opacity-60"
                style={{
                  borderColor: "var(--color-warm-200)",
                  color: "var(--color-warm-600)",
                }}
              >
                {loadingMore ? "Cargando…" : "↑ Mensajes anteriores"}
              </button>
            </div>
          ) : null}
          {loading ? (
            <p
              className="text-center text-[12px]"
              style={{ color: "var(--color-warm-400)" }}
            >
              Cargando…
            </p>
          ) : historyError ? (
            <div className="space-y-2 text-center text-[12px]">
              <p style={{ color: "var(--color-error-text, #B91C1C)" }}>
                {historyError.texto}
                {historyError.reingresar ? (
                  <>
                    {" "}
                    <EnlaceVolverAEntrar />
                  </>
                ) : null}
              </p>
              <button
                type="button"
                onClick={() => setRecarga((n) => n + 1)}
                className="rounded-full border-[1.5px] bg-white px-3 py-1 text-[11.5px] font-semibold"
                style={{
                  borderColor: "var(--color-warm-200)",
                  color: "var(--color-warm-600)",
                }}
              >
                Reintentar
              </button>
            </div>
          ) : messages.length === 0 && !busy ? (
            <Welcome caps={caps} />
          ) : (
            messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                ecoKey={ecoKey}
                onReport={
                  msg.kind === "assistant" && !msg.id.startsWith("local-")
                    ? () => setReportingId(msg.id)
                    : undefined
                }
              />
            ))
          )}
          {/* While Eco is composing we keep a live bubble. Before the first
              token lands (`displayed` empty) it shows an animated three-dot
              "thinking" indicator; once text arrives the typewriter reveals it
              with a soft caret. On finalize the commit effect swaps it for a
              persisted bubble with identical text — no snap. */}
          {busy ? (
            <MessageBubble
              key="streaming"
              message={{
                id: "streaming",
                kind: "assistant",
                textCiphertext: null,
                textNonce: null,
                assistantText: displayed,
                suggestedBookId: null,
                createdAt: new Date(),
              }}
              ecoKey={ecoKey}
              streaming
            />
          ) : null}
        </div>

        {/* Fase H — retrieved sources (deterministic, "contexto consultado") */}
        {lastSources.length > 0 ? (
          <div
            className="mx-5 mb-1 text-[11px]"
            style={{ color: "var(--color-warm-400)" }}
          >
            Contexto consultado:{" "}
            {lastSources
              .map((s) =>
                s.chapterTitle
                  ? `${s.bookTitle} · ${s.chapterTitle}`
                  : s.bookTitle,
              )
              .join(" · ")}
          </div>
        ) : null}

        {/* Fase H — the ARC resonance offer (Eco proposes, the user confirms) */}
        {offer ? (
          <div
            className="mx-5 mb-2 rounded-xl px-3 py-2"
            role="status"
            style={{
              background: "var(--color-lavender-50)",
              border: "1px solid var(--color-lavender-200)",
            }}
          >
            {offerState === "done" ? (
              <p
                className="text-[12.5px]"
                style={{ color: "var(--color-lavender-700)" }}
              >
                🌱 Añadido a tu mapa. Puedes verlo en <b>Mis resonancias</b>.
              </p>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p
                  className="text-[12.5px] leading-snug"
                  style={{ color: "var(--color-warm-700)" }}
                >
                  ¿Te resonó el tema <b>«{offer.conceptLabel}»</b>? Solo entra a
                  tu mapa si tú lo confirmas.
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={offerState === "saving"}
                    onClick={() => void confirmOffer()}
                    className="rounded-lg px-3 py-1.5 text-[12px] font-bold text-white"
                    style={{ background: "var(--bg-brand-strong)" }}
                  >
                    {offerState === "saving" ? "…" : "🌱 Añadir"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOffer(null)}
                    className="rounded-lg px-2 py-1.5 text-[12px]"
                    style={{ color: "var(--color-warm-500)" }}
                  >
                    Ahora no
                  </button>
                </div>
              </div>
            )}
            {offerState === "error" ? (
              <p
                className="mt-1 text-[11px]"
                style={{ color: "var(--color-rose-600, #b25454)" }}
              >
                No pudimos guardarlo. Reintenta.
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Composer */}
        <Composer
          text={text}
          onChange={setText}
          onSend={() => void send()}
          streaming={busy || revisando}
          error={sendError}
          onRevisar={(envio) => void revisar(envio)}
          revisando={revisando}
        />
      </section>

      {crisisData ? (
        <CrisisModal
          text={crisisData.text}
          hotline={crisisData.hotline}
          crisisPath={crisisData.crisisPath}
          country={crisisData.country}
          onClose={() => setCrisisData(null)}
        />
      ) : null}

      {reportingId ? (
        <ReportMessageModal
          messageId={reportingId}
          enviar={async (id, body) => {
            // The chat's own access, like every other call from this screen.
            const r = await fetchConAcceso(
              obtenerAcceso,
              `${apiBase}/eco/messages/${encodeURIComponent(id)}/report`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
              },
            );
            if ("acceso" in r || !r.res.ok) throw new Error("REPORT_NOT_SENT");
          }}
          onClose={(sent) => {
            setReportingId(null);
            if (sent) {
              setReportFlash("Gracias — recibimos tu reporte.");
              setTimeout(() => setReportFlash(null), 4000);
            }
          }}
        />
      ) : null}
    </>
  );
}

// ─── Smooth reveal hook ────────────────────────────────────────────────────

/**
 * Typewriter buffer for streamed text.
 *
 * The LLM streams deltas in bursts, so the raw target text jumps in chunks.
 * This hook animates a `displayed` slice that catches up to `target` a few
 * characters per animation frame: a steady base cadence that accelerates
 * gently when far behind (so long replies don't drag) and is capped so it
 * never dumps a whole chunk at once. Users with `prefers-reduced-motion` get
 * the full text instantly.
 *
 * `active` gates the loop: pass `false` between streams and the buffer resets.
 */
function useSmoothReveal(target: string, active: boolean): string {
  const [displayed, setDisplayed] = useState("");
  const displayedRef = useRef("");
  const targetRef = useRef(target);
  const lastRef = useRef(0);
  targetRef.current = target;

  // Reset the buffer whenever we go idle so the next stream starts clean —
  // and also when the target is no longer a continuation of what is shown.
  // Passing from one thread with a reply in flight to another one also busy
  // never goes idle in between, and without this the second showed the first
  // one's half-written reply.
  useEffect(() => {
    if (!active || !target.startsWith(displayedRef.current)) {
      displayedRef.current = "";
      lastRef.current = 0;
      setDisplayed("");
    }
  }, [active, target]);

  useEffect(() => {
    if (!active) return;
    if (typeof window === "undefined") return;

    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let raf = 0;
    const step = (now: number) => {
      const tgt = targetRef.current;
      const cur = displayedRef.current;
      if (cur.length < tgt.length) {
        if (reduce) {
          displayedRef.current = tgt;
          setDisplayed(tgt);
        } else {
          const gap = tgt.length - cur.length;
          const dt = lastRef.current ? now - lastRef.current : 16;
          // Base ~90 cps, accelerating with the backlog, capped at 300 cps so
          // no single frame reveals a jarring jump.
          const cps = Math.min(300, 90 + gap * 3);
          const reveal = Math.max(1, Math.round((dt / 1000) * cps));
          const next = tgt.slice(0, cur.length + Math.min(gap, reveal));
          displayedRef.current = next;
          setDisplayed(next);
        }
      }
      lastRef.current = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      lastRef.current = 0;
    };
  }, [active]);

  return displayed;
}

// ─── Sub-components ────────────────────────────────────────────────────────

/**
 * El título del chat, con el nivel que le pasa quien lo monta.
 *
 * Las dos formas comparten clase y estilo, así que cambiar de `<p>` a `<h1>`
 * no mueve un píxel: sólo cambia lo que el árbol de accesibilidad anuncia.
 */
function TituloDeEco({
  como,
  children,
}: {
  como: "p" | "h1";
  children: ReactNode;
}) {
  const Tag = como;
  return (
    <Tag
      className="text-[14px] font-bold"
      style={{ color: "var(--color-warm-900)", margin: 0 }}
    >
      {children}
    </Tag>
  );
}

function Welcome({ caps }: { caps: EcoPersona }) {
  return (
    <div className="py-8 text-center">
      <p
        className="text-sm leading-relaxed"
        style={{ color: "var(--color-warm-600)" }}
      >
        Hola. Soy <strong>{caps.name}</strong>. {caps.voice.split(". ")[0]}.
      </p>
      <p
        className="mx-auto mt-3 max-w-md text-xs"
        style={{ color: "var(--color-warm-400)" }}
      >
        Escribe lo que necesites. Si me cuentas algo grave, te conecto con ayuda
        profesional.
      </p>
    </div>
  );
}

/** Soft companion avatar shown beside Eco's (non-user) bubbles. */
function EcoAvatar({ crisis }: { crisis?: boolean }) {
  return (
    <div
      aria-hidden
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px]"
      style={{
        background: crisis
          ? "var(--color-error-bg)"
          : "var(--color-sage-50, #F0F6EE)",
        border: `1px solid ${crisis ? "var(--color-error-border)" : "var(--color-sage-100, #DDEAD8)"}`,
      }}
    >
      🌿
    </div>
  );
}

/** Animated three-dot "Eco is thinking" indicator. */
function TypingDots() {
  return (
    <span
      className="flex items-center gap-1 py-1"
      role="status"
      aria-label="Eco está pensando"
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="inline-block h-1.5 w-1.5 rounded-full"
          style={{
            background: "var(--color-sage-400)",
            animation: "eco-typing 1.2s ease-in-out infinite",
            animationDelay: `${i * 0.18}s`,
          }}
        />
      ))}
    </span>
  );
}

function MessageBubble({
  message,
  ecoKey,
  streaming = false,
  onReport,
}: {
  message: EcoMessage;
  ecoKey: Uint8Array;
  streaming?: boolean;
  /** When provided, renders the "Reportar" affordance under the bubble. */
  onReport?: () => void;
}) {
  const isUser = message.kind === "user";
  const isCrisis = message.kind === "crisis";

  // Decrypt USER ciphertext on render. Memoised so re-renders (e.g. someone
  // else's typing) don't re-run the AEAD verify.
  const body = useMemo(() => {
    if (isUser && message.textCiphertext && message.textNonce) {
      try {
        return decryptString(
          { ciphertext: message.textCiphertext, nonce: message.textNonce },
          ecoKey,
        );
      } catch {
        return "🔒 Mensaje cifrado";
      }
    }
    return message.assistantText ?? "";
  }, [
    isUser,
    message.textCiphertext,
    message.textNonce,
    message.assistantText,
    ecoKey,
  ]);

  // The streaming bubble shows the "thinking" dots until the first token lands.
  const thinking = streaming && body.length === 0;

  return (
    <div
      className={`flex items-end gap-2 ${isUser ? "flex-row-reverse" : "flex-row"}`}
      style={{ animation: "eco-fade-in 0.25s var(--easing-default, ease)" }}
    >
      {!isUser ? <EcoAvatar crisis={isCrisis} /> : null}
      <div
        className={`flex max-w-[82%] flex-col ${isUser ? "items-end" : "items-start"}`}
      >
        <div
          className="rounded-2xl px-4 py-2.5"
          style={
            isCrisis
              ? {
                  background: "var(--color-error-bg)",
                  color: "var(--color-error-text)",
                  border: "1px solid var(--color-error-border)",
                }
              : isUser
                ? {
                    background: "var(--color-lavender-500)",
                    color: "white",
                  }
                : {
                    background: "var(--color-warm-50)",
                    color: "var(--color-warm-800)",
                    border: "1px solid var(--color-warm-100)",
                  }
          }
        >
          {thinking ? (
            <TypingDots />
          ) : (
            <p className="whitespace-pre-wrap text-[14px] leading-relaxed">
              {body}
              {streaming ? (
                <span
                  aria-hidden
                  className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[2px] rounded-full align-middle"
                  style={{
                    background: "var(--color-sage-400)",
                    animation: "eco-caret 1s step-end infinite",
                  }}
                />
              ) : null}
            </p>
          )}
        </div>
        {onReport && !streaming ? (
          <button
            type="button"
            onClick={onReport}
            className="mt-0.5 text-[10.5px] underline-offset-2 hover:underline"
            style={{ color: "var(--color-warm-400)" }}
            aria-label="Reportar esta respuesta"
          >
            Reportar
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The way back in when the session really ended. `/login` and not `/logout`:
 * "session ended" is decided from a redirect, and a redirect can also come from
 * a refresh another tab spent a moment earlier, with the session still alive.
 * `/logout` would end that live session. From `/login` the middleware sends a
 * live session back to the panel, and a dead one through `/logout` to the form.
 */
function EnlaceVolverAEntrar() {
  return (
    <a
      href="/login"
      className="font-semibold underline underline-offset-2"
      style={{ color: "var(--fg-link-strong)" }}
    >
      Volver a iniciar sesión
    </a>
  );
}

function Composer({
  text,
  onChange,
  onSend,
  streaming,
  error,
  onRevisar,
  revisando,
}: {
  text: string;
  onChange: (v: string) => void;
  onSend: () => void;
  streaming: boolean;
  error: FalloDeEnvio | null;
  onRevisar: (envio: EnvioPorRevisar) => void;
  revisando: boolean;
}) {
  return (
    <footer
      className="border-t px-4 py-3"
      style={{ borderColor: "var(--color-warm-100)" }}
    >
      {error ? (
        <div className="mb-2 space-y-1 text-[12px]">
          <p
            role={error.tono === "estado" ? "status" : "alert"}
            style={{
              color:
                error.tono === "estado"
                  ? "var(--color-warm-700)"
                  : "var(--color-error-text, #B91C1C)",
            }}
          >
            {error.texto}
            {error.reingresar ? (
              <>
                {" "}
                <EnlaceVolverAEntrar />
              </>
            ) : null}
          </p>
          {error.revisar ? (
            <button
              type="button"
              onClick={() => error.revisar && onRevisar(error.revisar)}
              disabled={revisando}
              className="rounded-full border-[1.5px] bg-white px-3 py-1 text-[11.5px] font-semibold disabled:opacity-60"
              style={{
                borderColor: "var(--color-warm-200)",
                color: "var(--color-warm-700)",
              }}
            >
              {revisando ? "Revisando…" : "Revisar la conversación"}
            </button>
          ) : null}
          {/* Whenever a message could not go through, the public help stays one
              click away. It says nothing about what the message contained:
              when the request never reached the API, nothing was analysed, and
              the screen must not imply otherwise. Another tab, so the draft and
              the conversation stay where they are. */}
          <p style={{ color: "var(--color-warm-600)" }}>
            Si necesitas hablar con alguien ahora, las líneas de ayuda siguen
            disponibles:{" "}
            <a
              href={hrefAyuda({ desde: "eco" })}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline underline-offset-2"
              style={{ color: "var(--fg-link-strong)" }}
            >
              ver líneas de ayuda
            </a>
            .
          </p>
        </div>
      ) : null}
      <div className="flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          // Las teclas no van aquí: en un teléfono no hay Shift, y la frase
          // larga ocupaba tres líneas en una caja de dos y salía cortada.
          placeholder="Escribe lo que necesites…"
          title="Enter para enviar · Shift+Enter para una línea nueva"
          rows={2}
          disabled={streaming}
          className="flex-1 resize-none rounded-xl border-[1.5px] bg-[var(--color-warm-50)] px-3 py-2 text-[14px] outline-none focus:border-[var(--color-lavender-400)] disabled:opacity-60"
          style={{
            borderColor: "var(--color-warm-200)",
            color: "var(--color-warm-800)",
          }}
        />
        <button
          type="button"
          onClick={onSend}
          disabled={streaming || !text.trim()}
          className="rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          // `--bg-action` en lugar de sage-400: es el token que esta base ya
          // creó para justo esto («AA contrast bump from 400 → 600»). Medido
          // habilitado —que es cuando se puede pulsar—, el blanco sobre
          // sage-400 daba 2.05–3.28:1 en las ocho combinaciones; con este
          // token da 4.88–5.24:1 y no se invierte en Noche. Sólo cambia la
          // pareja de colores: mismo tamaño, mismo peso, misma etiqueta.
          style={{ background: "var(--bg-action)" }}
        >
          {streaming ? "…" : "Enviar"}
        </button>
      </div>
    </footer>
  );
}
