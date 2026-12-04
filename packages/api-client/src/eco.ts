import type {
  EcoPersona,
  EcoReportMessageRequest,
  EcoSendMessageRequest,
  EcoSseEvent,
  EcoSuggestionsResponse,
  EcoThreadCreatedResponse,
  EcoThreadListResponse,
  EcoThreadResponse,
} from "@psico/types";
import { ECO_PETICION_RECHAZADA, ecoErrorCopy } from "@psico/types";
import { apiClient } from "./client";
import { ApiError } from "./error";

/**
 * ecoApi — Sprint S10 client surface for the Eco companion.
 *
 * The `sendMessage` method is special: the server streams back Server-Sent
 * Events. Because `apiClient.post` returns parsed JSON (which would buffer
 * the whole response), we expose a separate streaming helper that uses the
 * Fetch reader API directly.
 *
 * The caller provides an `onEvent` callback that fires once per parsed SSE
 * event. The Promise resolves when the stream closes; rejects on transport
 * error.
 */
export const ecoApi = {
  // ─── Persona ─────────────────────────────────────────────────────────────

  getCaps: () => apiClient.get<EcoPersona>("/eco/caps"),

  // ─── Adaptive suggestions ──────────────────────────────────────────────────

  /** Rule-based conversation openers adapted to recent activity + mood. */
  getSuggestions: () =>
    apiClient.get<EcoSuggestionsResponse>("/eco/suggestions"),

  // ─── Threads ─────────────────────────────────────────────────────────────

  listThreads: () => apiClient.get<EcoThreadListResponse>("/eco/threads"),

  createThread: () =>
    apiClient.post<EcoThreadCreatedResponse>("/eco/threads", {}),

  /**
   * One page of a thread, oldest first. Without `cursor` it is the LATEST
   * page; pass the id of the oldest message you already hold to get the page
   * before it. `hasMore` means there are older messages.
   */
  getThread: (id: string, cursor?: string) => {
    const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    return apiClient.get<EcoThreadResponse>(`/eco/threads/${id}${qs}`);
  },

  deleteThread: (id: string) => apiClient.delete<void>(`/eco/threads/${id}`),

  // ─── Messages ────────────────────────────────────────────────────────────

  /**
   * Send a user message and consume the SSE stream.
   *
   * `baseUrl` + `accessToken` are passed in explicitly because this helper
   * bypasses the apiClient JSON pipeline (which buffers responses). The
   * caller (mobile auth context, web fetch wrapper) is responsible for
   * resolving the right base URL and the current token.
   */
  sendMessage: async (
    body: EcoSendMessageRequest,
    options: {
      baseUrl: string;
      accessToken: string | null;
      onEvent: (event: EcoSseEvent) => void;
      signal?: AbortSignal;
    },
  ): Promise<void> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    };
    if (options.accessToken) {
      headers.Authorization = `Bearer ${options.accessToken}`;
    }
    const res = await fetch(`${options.baseUrl}/api/eco/messages`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: options.signal,
    });
    if (!res.ok || !res.body) {
      // El cuerpo de la respuesta NO entra en el error.
      //
      // Aquí se concatenaba: `ECO_STREAM_HTTP_${status}: ${await res.text()}`.
      // Quien lo recogía pintaba `err.message`, así que la burbuja del chat
      // acababa mostrando el sobre JSON entero del API —código interno
      // incluido— a la persona que sólo quería escribir (#741). Ahora viaja el
      // estado, que es lo único que hace falta para elegir una frase humana, y
      // el detalle técnico se queda donde sirve: en el log del servidor.
      throw new ApiError(res.status, `ECO_STREAM_HTTP_${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffered = "";

    try {
      // Read chunks until the server closes the stream.
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffered += decoder.decode(value, { stream: true });

        // SSE event framing: events separated by blank lines.
        let sep = buffered.indexOf("\n\n");
        while (sep !== -1) {
          const raw = buffered.slice(0, sep);
          buffered = buffered.slice(sep + 2);
          const parsed = parseSseChunk(raw);
          if (parsed) options.onEvent(parsed);
          else if (esErrorDeTexto(raw)) {
            // Un marco de error de TEXTO lo escribe Nest cuando algo falla antes
            // del controlador (la validación): el servidor no guardó nada. Se
            // nombra para que el cliente lo lea como el rechazo que es.
            options.onEvent({
              event: "error",
              data: {
                code: ECO_PETICION_RECHAZADA,
                message: ecoErrorCopy(400).message,
              },
            });
          }
          sep = buffered.indexOf("\n\n");
        }
      }
    } finally {
      reader.releaseLock();
    }
  },

  reportMessage: (id: string, body: EcoReportMessageRequest) =>
    apiClient.post<{ ok: true }>(`/eco/messages/${id}/report`, body),
};

// ─── SSE parser ──────────────────────────────────────────────────────────────

/**
 * Parse a single SSE event chunk (everything before the blank-line
 * delimiter).
 *
 * NestJS' `@Sse()` serialises an observable of `{ data: {...} }` as:
 *
 *   id: 1
 *   data: {"event":"delta","data":{"text":"..."}}
 *
 * i.e. there is NO SSE `event:` field — the event type lives INSIDE the JSON
 * payload (`{ event, data }`). We therefore read the discriminant from the
 * parsed JSON, not from an `event:` line. (An earlier version required an
 * `event:` line that the server never emits, so every frame was silently
 * dropped and Eco appeared to never reply.)
 *
 * Returns `null` if the chunk is incomplete or unparseable — we let the
 * stream continue rather than throwing, because a single malformed frame
 * shouldn't terminate the conversation.
 */
/**
 * @internal Exported for regression tests only — not part of the public API.
 *
 * ¿Es un marco `event: error` cuyo `data` no es JSON? `EcoService` nunca escribe
 * una línea `event:`; Nest sí, cuando la petición falla antes del controlador.
 */
export function esErrorDeTexto(raw: string): boolean {
  const lineas = raw.split("\n");
  if (!lineas.some((l) => l.trim() === "event: error")) return false;
  const data = lineas
    .filter((l) => l.startsWith("data:"))
    .map((l) => l.slice(5).trim())
    .join("");
  try {
    JSON.parse(data);
    return false;
  } catch {
    return true;
  }
}

/** @internal Exported for regression tests only — not part of the public API. */
export function parseSseChunk(raw: string): EcoSseEvent | null {
  const lines = raw.split("\n");
  let dataLine: string | undefined;
  for (const line of lines) {
    // Concatenate multi-line `data:` fields per the SSE spec.
    if (line.startsWith("data:")) {
      dataLine = (dataLine ?? "") + line.slice(5).trim();
    }
  }
  if (!dataLine) return null;
  try {
    const parsed = JSON.parse(dataLine) as { event?: string; data?: unknown };
    if (typeof parsed.event !== "string") return null;
    return parsed as EcoSseEvent;
  } catch {
    return null;
  }
}
