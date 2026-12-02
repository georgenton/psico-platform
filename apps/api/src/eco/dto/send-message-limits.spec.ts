import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { ECO_MAX_MESSAGE_CHARS, ecoMessageLength } from "@psico/types";
import { SendEcoMessageDto } from "./send-message.dto";

/**
 * The web chat checks a message's length BEFORE sending, because on this
 * `@Sse()` route the DTO's rejection reaches the browser as an HTTP 200
 * text frame the client cannot read (measured against staging, 2026-12-02).
 * That only works if the client counts exactly as this DTO does. These pin
 * the two counts together at the edge, including the characters where
 * `String.length` and validator.js disagree.
 */

function plaintextRejected(text: string): Promise<boolean> {
  const dto = plainToInstance(SendEcoMessageDto, {
    threadId: "t1",
    textPlaintext: text,
    textCiphertext: "YWJj",
    textNonce: "a".repeat(32),
  });
  return validate(dto).then((errs) =>
    errs.some((e) => e.property === "textPlaintext"),
  );
}

const CASES: Array<[string, string]> = [
  ["plain letters", "a"],
  ["accented letters", "á"],
  ["an emoji (one surrogate pair)", "😊"],
  ["an emoji with a variation selector", "❤️"],
  // validator.js discounts a selector only when it follows another character,
  // so the second one here counts. A client that discounted every selector
  // sent messages the DTO refused (found in review).
  ["a doubled variation selector", "❤️️"],
];

describe("SendEcoMessageDto · the client's length count is the server's", () => {
  it.each(CASES)(
    "%s: the client's limit is exactly where the DTO starts refusing",
    async (_name, unit) => {
      const units = (n: number) => unit.repeat(n);
      // Largest message the client still sends, and one unit more.
      let n = 1;
      while (ecoMessageLength(units(n + 1)) <= ECO_MAX_MESSAGE_CHARS) n += 1;
      expect(ecoMessageLength(units(n))).toBeLessThanOrEqual(
        ECO_MAX_MESSAGE_CHARS,
      );
      await expect(plaintextRejected(units(n))).resolves.toBe(false);
      expect(ecoMessageLength(units(n + 1))).toBeGreaterThan(
        ECO_MAX_MESSAGE_CHARS,
      );
      await expect(plaintextRejected(units(n + 1))).resolves.toBe(true);
    },
  );
});
