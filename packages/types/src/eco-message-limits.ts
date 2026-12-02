/**
 * The size limits of a message to Eco, in one place for the API and the clients.
 *
 * Why the clients need them. The API rejects an over-long message in its
 * `ValidationPipe`, and on an `@Sse()` route that rejection does not come back
 * as an HTTP 400: it arrives as HTTP 200 with a single `event: error` frame
 * whose `data` is plain text. Measured against staging on 2026-12-02 with a
 * 2034-character message. The web chat's parser reads only JSON frames, so the
 * attempt ended with no event at all: the message stayed on screen as if it had
 * been sent, and nothing was analysed — including a request for help written at
 * its start. Checking the length before sending keeps that from happening and
 * lets the screen say what is wrong.
 *
 * The API imports these same numbers, so the two sides cannot drift.
 */

/** Characters accepted in `textPlaintext`. */
export const ECO_MAX_MESSAGE_CHARS = 2000;

/** Base64url characters accepted in `textCiphertext`. */
export const ECO_MAX_CIPHERTEXT_B64 = 4096;

/**
 * The length the API measures, so the client never sends what the server would
 * refuse. `class-validator`'s `MaxLength` delegates to validator.js `isLength`,
 * which counts a surrogate pair once and does not count a variation selector
 * (U+FE0E, U+FE0F) that follows another character. Its two regexes are copied
 * as they are: a selector after another selector still counts, and getting that
 * wrong lets through a message the server then refuses. Plain `String.length`
 * would over-count emoji and stop a message the server accepts.
 */
export function ecoMessageLength(text: string): number {
  const selectors = text.match(/[^️︎][️︎]/g)?.length ?? 0;
  const pairs = text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0;
  return text.length - selectors - pairs;
}
