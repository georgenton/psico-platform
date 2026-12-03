/**
 * Lo que se puede afirmar de un envío a Eco cuando termina.
 *
 * EL CASO QUE ESTO CIERRA. El servidor guarda el mensaje de la persona ANTES de
 * pedir embeddings y modelo (`EcoService.runSendMessageInner`, paso 4), y el
 * primer marco del flujo —el primer `delta`— sale DESPUÉS. Si la conexión se
 * pierde o se cierra en ese hueco, el navegador no recibe nada legible y el
 * mensaje ya está en la base. El chat lo leía como «No pudimos enviar tu
 * mensaje. Inténtalo de nuevo» y devolvía el texto a la caja: un reenvío manual
 * creaba OTRO mensaje y gastaba otra unidad de cuota.
 *
 * Parte de esa frase ya existía para una caída de red; #905 la extendió al
 * cierre sin marcos. No es una regresión del detector de crisis ni del cifrado:
 * es un resultado presentado como más seguro de lo que era.
 *
 * Las tres respuestas posibles, y sólo tres:
 *
 *   - `confirmado` — llegó `done`, que el servidor sólo emite con el mensaje
 *     guardado y nombrado.
 *   - `rechazado`  — consta que se negó ANTES de guardar: un estado 4xx (la
 *     puerta, el límite de frecuencia y la validación corren antes del
 *     controlador) o un marco `error` con un código de la lista de abajo.
 *   - `incierto`   — todo lo demás. Sin `done` no hay confirmación, y un marco
 *     `error` con otro código puede llegar después de guardar (el modelo o los
 *     embeddings que se caen).
 */

/**
 * El código con el que el cliente nombra un marco `error` de TEXTO plano. Ese
 * marco no lo escribe `EcoService` —que sólo emite JSON—: lo escribe Nest cuando
 * algo falla antes de que el controlador empiece (la validación, por ejemplo),
 * y entonces no se ha guardado nada. Llega con estado 200 porque las cabeceras
 * del flujo ya salieron.
 */
export const ECO_PETICION_RECHAZADA = "ECO_REQUEST_REJECTED";

/**
 * Negativas que constan como anteriores a guardar el mensaje: la cuota se
 * comprueba en el paso 2, la pertenencia del hilo en el 3 y el mensaje se guarda
 * en el 4; la validación, antes del controlador. Un código que no esté aquí no
 * acredita nada.
 */
export const ECO_RECHAZOS_ANTES_DE_GUARDAR: readonly string[] = [
  "ECO_QUOTA_EXCEEDED",
  "ECO_THREAD_NOT_FOUND",
  ECO_PETICION_RECHAZADA,
];

/**
 * Cuánto se espera, desde que terminó el intento, antes de que una revisión
 * pueda decir que el mensaje no aparece. El servidor sigue trabajando aunque el
 * navegador se haya ido: en el camino de crisis espera hasta 1 s al país y
 * hasta 3 s a guardar. Antes de este margen, leer la conversación entera aún no
 * dice nada.
 */
export const ECO_MARGEN_DE_REVISION_MS = 5_000;

export type ResultadoDelEnvioEco = "confirmado" | "rechazado" | "incierto";

/** Lo que el navegador llegó a recibir de un envío, y nada más. */
export interface LoQueLlegoDelEnvioEco {
  /** `messageId` del marco `done`, si llegó. */
  readonly confirmado: string | null;
  /**
   * Estado HTTP de una respuesta que NO abrió el flujo (no 2xx). `null` si la
   * respuesta abrió el flujo o si no llegó ninguna.
   */
  readonly estadoHttp: number | null;
  /** `code` del marco `error`, si llegó uno. */
  readonly codigoDeError: string | null;
}

export function resultadoDelEnvioEco(
  llego: LoQueLlegoDelEnvioEco,
): ResultadoDelEnvioEco {
  if (llego.confirmado !== null) return "confirmado";
  if (
    llego.estadoHttp !== null &&
    llego.estadoHttp >= 400 &&
    llego.estadoHttp < 500
  ) {
    return "rechazado";
  }
  if (
    llego.estadoHttp === null &&
    llego.codigoDeError !== null &&
    ECO_RECHAZOS_ANTES_DE_GUARDAR.includes(llego.codigoDeError)
  ) {
    return "rechazado";
  }
  return "incierto";
}

/** Lo que se dice cuando el resultado no pudo confirmarse. */
export const ECO_ENVIO_INCIERTO =
  "No pudimos confirmar el resultado. Conservamos tu texto; revisa la conversación antes de volver a enviarlo.";

/**
 * Lo que se busca: el sobre cifrado exacto que salió. El nonce es aleatorio de
 * 24 bytes, así que una coincidencia de cifrado Y nonce es ESTE envío y no otro
 * con el mismo texto. No hace falta descifrar nada para saberlo.
 */
export interface EnvioEcoPorConfirmar {
  readonly ciphertext: string;
  readonly nonce: string;
}

export type HallazgoDelEnvioEco = "encontrado" | "ausente" | "incompleto";

/**
 * Busca el envío en lo que se leyó de la conversación.
 *
 * `ausente` exige haber leído la conversación ENTERA: una lectura que falló o
 * que se quedó a medias no demuestra que el mensaje no exista, y entonces la
 * respuesta es `incompleto`.
 */
export function buscarEnvioEco(
  mensajes: ReadonlyArray<{
    readonly textCiphertext: string | null;
    readonly textNonce: string | null;
  }>,
  enviado: EnvioEcoPorConfirmar,
  lecturaCompleta: boolean,
): HallazgoDelEnvioEco {
  const esta = mensajes.some(
    (m) =>
      m.textCiphertext === enviado.ciphertext && m.textNonce === enviado.nonce,
  );
  if (esta) return "encontrado";
  return lecturaCompleta ? "ausente" : "incompleto";
}

/**
 * Lo que se dice cuando la conversación es más larga de lo que una revisión lee
 * de una vez. Repetirla no ayudaría, así que no se ofrece.
 */
export const ECO_REVISION_DEMASIADO_LARGA =
  "Esta conversación es demasiado larga para revisarla desde aquí, y eso no confirma que tu mensaje no esté. Recarga la página antes de volver a enviarlo.";

/** Lo que se dice después de revisar la conversación. */
export const ECO_REVISION_DEL_ENVIO: Readonly<
  Record<HallazgoDelEnvioEco, string>
> = {
  encontrado:
    "Tu mensaje sí llegó: ya está en la conversación. No hace falta volver a enviarlo.",
  ausente:
    "Tu mensaje todavía no aparece en la conversación. Puedes revisarla otra vez en un momento, o volver a enviarlo.",
  incompleto:
    "No pudimos revisar toda la conversación ahora, y eso no confirma que tu mensaje no esté. Inténtalo de nuevo en unos segundos antes de reenviarlo.",
};
