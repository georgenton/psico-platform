"use client";

import { useCallback, useEffect, useRef } from "react";

import { porTurno, useMarcaDelPanel } from "@/lib/crypto/sesion-vigente";

/**
 * El acceso con el que el chat de Eco habla con la API, renovado cuando hace
 * falta y sólo si sigue siendo de la misma cuenta.
 *
 * EL FALLO QUE ESTO IMPIDE. El chat usaba el token que la página le dio al
 * pintarse. Dura quince minutos y nada lo renovaba mientras la persona seguía
 * en la pantalla, así que pasado ese rato todo envío respondía 401: también el
 * de quien escribía pidiendo ayuda, rechazado antes de poder analizarse.
 *
 * CÓMO. No hay un protocolo nuevo de identidad. Cuando el token está por vencer
 * —o la API acaba de rechazarlo— se pide a `/dashboard/eco/acceso`, donde el
 * middleware renueva el par con el refresco de siempre, igual que en una
 * navegación. Se pregunta POR TURNO, con el mismo cerrojo que
 * `cuenta-vigente`: dos renovaciones a la vez gastarían el mismo refresco.
 *
 * QUÉ NO HACE. No usa un token de otra cuenta. La respuesta trae la marca de la
 * sesión y se compara con la del panel; si es otra, el chat no envía nada con
 * él. Sin panel con el que comparar no se renueva: falla cerrado.
 */

export const RUTA_ACCESO_ECO = "/dashboard/eco/acceso";

/**
 * Cuánto antes de vencer se renueva. La API comprueba el token al recibir la
 * petición, no durante el flujo, así que basta con que llegue vivo.
 */
const MARGEN_MS = 60_000;

export type Acceso =
  /** Un token de esta cuenta, vivo. */
  | { estado: "vigente"; token: string }
  /** No hay sesión: hay que volver a identificarse. */
  | { estado: "sin-sesion" }
  /** La sesión del navegador es ahora de otra cuenta. */
  | { estado: "otra-cuenta" }
  /** No se pudo preguntar (red, o la renovación falló por un rato). */
  | { estado: "no-disponible" };

/**
 * ¿Vence pronto? Lee `exp` sin verificar la firma: sólo decide si conviene
 * renovar. Un token que no se entiende se usa tal cual —si la API lo rechaza, el
 * rechazo pide la renovación—; uno ausente, no.
 */
export function caducaPronto(
  token: string | null,
  ahora: number = Date.now(),
): boolean {
  if (!token) return true;
  const partes = token.split(".");
  if (partes.length !== 3) return false;
  try {
    const seg = partes[1]!;
    const b64 = seg
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(seg.length / 4) * 4, "=");
    const exp = (JSON.parse(atob(b64)) as { exp?: unknown }).exp;
    if (typeof exp !== "number") return false;
    return exp * 1000 <= ahora + MARGEN_MS;
  } catch {
    return false;
  }
}

/**
 * Cuánto se espera antes de volver a preguntar tras una redirección. Una
 * navegación de otra pestaña no pide turno: si renovó el mismo refresco a la
 * vez, el nuestro llega gastado y el middleware redirige, aunque la sesión
 * sigue viva con las cookies que la otra acaba de dejar. La API no revoca nada
 * por reusar un refresco gastado (sólo responde 401), así que una segunda
 * pregunta encuentra el acceso nuevo.
 */
const RESPIRO_MS = 1_500;

/**
 * Pregunta al servidor por el acceso vigente y lo contrasta con la cuenta.
 *
 * La marca esperada viaja en la petición y la ruta sólo entrega el token si la
 * sesión es de esa cuenta: el de otra no llega a la memoria de esta pestaña.
 */
export async function pedirAcceso(
  marca: string | null,
  { respiroMs = RESPIRO_MS }: { respiroMs?: number } = {},
): Promise<Acceso> {
  if (marca === null) return { estado: "no-disponible" };
  const preguntar = () =>
    porTurno(() =>
      fetch(`${RUTA_ACCESO_ECO}?marca=${encodeURIComponent(marca)}`, {
        cache: "no-store",
        credentials: "same-origin",
        // Sin sesión, el middleware contesta con una redirección.
        redirect: "manual",
      }),
    );
  try {
    let res = await preguntar();
    if (res.type === "opaqueredirect") {
      await new Promise((r) => setTimeout(r, respiroMs));
      res = await preguntar();
    }
    if (res.type === "opaqueredirect") return { estado: "sin-sesion" };
    if (!res.ok) return { estado: "no-disponible" };
    const cuerpo = (await res.json()) as { marca?: unknown; token?: unknown };
    if (cuerpo.marca === null) return { estado: "sin-sesion" };
    if (typeof cuerpo.marca !== "string") return { estado: "no-disponible" };
    // Compared here too, not only on the server: a token is used only when
    // both sides agree it belongs to this account.
    if (cuerpo.marca !== marca) return { estado: "otra-cuenta" };
    if (typeof cuerpo.token !== "string") return { estado: "no-disponible" };
    return { estado: "vigente", token: cuerpo.token };
  } catch {
    return { estado: "no-disponible" };
  }
}

/** Por qué una petición no llegó a hacerse con un acceso de esta cuenta. */
export type AccesoFallido = Exclude<Acceso, { estado: "vigente" }>;

export type ObtenerAcceso = (opciones?: {
  forzar?: boolean;
}) => Promise<Acceso>;

/**
 * Una petición a la API con el acceso vigente. Si la API rechaza el token, se
 * renueva UNA vez y se repite: el rechazo del guardia ocurre antes de procesar
 * nada, así que repetir no duplica. Si la renovación devuelve el mismo token, la
 * sesión fue revocada y no hay nada que repetir.
 */
export async function fetchConAcceso(
  obtener: ObtenerAcceso,
  url: string,
  init: RequestInit = {},
): Promise<{ res: Response } | { acceso: AccesoFallido }> {
  const conToken = (token: string): RequestInit => ({
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
  });
  const primero = await obtener();
  if (primero.estado !== "vigente") return { acceso: primero };
  const res = await fetch(url, conToken(primero.token));
  if (res.status !== 401) return { res };
  const segundo = await obtener({ forzar: true });
  if (segundo.estado !== "vigente") return { acceso: segundo };
  if (segundo.token === primero.token)
    return { acceso: { estado: "sin-sesion" } };
  return { res: await fetch(url, conToken(segundo.token)) };
}

/** Una lectura o escritura JSON de Eco con el acceso vigente. */
export async function ecoJson<T>(
  obtener: ObtenerAcceso,
  apiBase: string,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const r = await fetchConAcceso(obtener, `${apiBase}${path}`, init);
  if ("acceso" in r) throw new Error(`ECO_ACCESS_${r.acceso.estado}`);
  if (!r.res.ok) throw new Error(`ECO_HTTP_${r.res.status}`);
  return r.res.json() as Promise<T>;
}

/**
 * Devuelve una función que da el acceso para la próxima petición del chat.
 * `forzar` pide la renovación aunque el token parezca vivo: es lo que se hace
 * cuando la API acaba de rechazarlo.
 */
export function useAccesoDeEco(tokenInicial: string | null): ObtenerAcceso {
  const marca = useMarcaDelPanel();
  const actual = useRef(tokenInicial);
  const enCurso = useRef<Promise<Acceso> | null>(null);

  // Un token nuevo por prop viene de un render del servidor, que es más
  // reciente que cualquier cosa que tengamos.
  useEffect(() => {
    actual.current = tokenInicial;
  }, [tokenInicial]);

  return useCallback(
    async (opciones) => {
      const token = actual.current;
      if (!opciones?.forzar && token && !caducaPronto(token)) {
        return { estado: "vigente", token };
      }
      // Varias peticiones del chat a la vez comparten una sola pregunta.
      if (!enCurso.current) {
        enCurso.current = pedirAcceso(marca)
          .then((acceso) => {
            if (acceso.estado === "vigente") actual.current = acceso.token;
            return acceso;
          })
          .finally(() => {
            enCurso.current = null;
          });
      }
      return enCurso.current;
    },
    [marca],
  );
}
