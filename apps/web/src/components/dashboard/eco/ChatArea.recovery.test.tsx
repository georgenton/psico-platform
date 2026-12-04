import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Guardas auxiliares sobre la ESTRUCTURA del envío de Eco.
 *
 * El comportamiento se prueba ejecutándolo, en `ChatArea.sse-error.test.tsx`.
 * Esto vigila otra cosa: que no vuelva a haber dos versiones de «este intento
 * falló», que es de donde salieron los dos defectos. Antes había un
 * rebobinado en el `catch` y otro, parcial, dentro del `switch`; y el `break`
 * del evento dejaba seguir al envío hasta revelar una respuesta a medias.
 */

const FUENTE = readFileSync(
  join(process.cwd(), "src/components/dashboard/eco/ChatArea.tsx"),
  "utf8",
);

describe("estructura del envío de Eco", () => {
  it("hay UN solo rebobinado, y hace las cuatro cosas", () => {
    const i = FUENTE.indexOf("const rebobinar = (");
    expect(i).toBeGreaterThan(-1);
    const cuerpo = FUENTE.slice(i, FUENTE.indexOf("};", i));
    for (const paso of [
      // El aviso y el texto van a SU hilo, que puede no ser el que se ve.
      "entregar(hilo, motivo",
      "msg.id !== optimisticId",
      // El texto vuelve sólo a una caja vacía: no pisa un borrador más reciente.
      "(t.trim() ? t : plain)",
      "soltarVista()",
    ]) {
      expect(cuerpo).toContain(paso);
    }
    // `soltarVista` es la que deja la fase en reposo.
    const j = FUENTE.indexOf("const soltarVista = (");
    expect(FUENTE.slice(j, FUENTE.indexOf("};", j))).toContain(
      'setPhase("idle")',
    );
    // Y sólo uno: dos definiciones serían dos verdades.
    expect(FUENTE.split("const rebobinar = (")).toHaveLength(2);
  });

  it("el evento de error sólo anota; no rebobina por su cuenta", () => {
    const i = FUENTE.indexOf('case "error":');
    const rama = FUENTE.slice(i, FUENTE.indexOf("break;", i));
    expect(rama).toContain("fallo = ev.data.message");
    expect(rama).not.toContain("setText(");
    expect(rama).not.toContain("setPhase(");
  });

  it("y el intento termina ANTES de poder revelar lo que llegó a medias", () => {
    // La clasificación tras el flujo: sólo un `done` llega a revelar algo.
    const cierre = FUENTE.lastIndexOf("resultadoDelEnvioEco({");
    const revelado = FUENTE.indexOf("if (buffered && enPantalla()) {");
    expect(cierre).toBeGreaterThan(-1);
    expect(revelado).toBeGreaterThan(-1);
    expect(cierre).toBeLessThan(revelado);
    const tramo = FUENTE.slice(cierre, revelado);
    expect(tramo).toContain('if (resultado === "rechazado")');
    expect(tramo).toContain('if (resultado === "incierto")');
    expect(tramo.split("return;").length).toBeGreaterThanOrEqual(3);
  });

  it("el `catch` usa el mismo rebobinado, no una copia", () => {
    const i = FUENTE.indexOf("Eco sendMessage failed");
    const rama = FUENTE.slice(i, FUENTE.indexOf("return;", i));
    expect(rama).toContain("rebobinar(");
    expect(rama).not.toContain("setText(plain)");
  });

  it("nada reintenta solo", () => {
    expect(FUENTE).not.toMatch(/setTimeout\([^)]*send\b/);
    expect(FUENTE).not.toMatch(/\bretryCount\b|\bautoRetry\b/);
  });
});
