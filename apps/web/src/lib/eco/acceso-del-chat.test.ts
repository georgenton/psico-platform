import { renderHook } from "@testing-library/react";
import {
  type MockInstance,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const panel = vi.hoisted(() => ({ marca: "marca-A" as string | null }));
const turnos = vi.hoisted(() => ({ n: 0 }));
vi.mock("@/lib/crypto/sesion-vigente", () => ({
  useMarcaDelPanel: () => panel.marca,
  porTurno: (pregunta: () => Promise<Response>) => {
    turnos.n += 1;
    return pregunta();
  },
}));

import {
  RUTA_ACCESO_ECO,
  caducaPronto,
  fetchConAcceso,
  pedirAcceso,
  useAccesoDeEco,
} from "./acceso-del-chat";

/** Un JWT con el `exp` dado (segundos). La firma no se lee. */
function jwt(expSegundos: number, sub = "u1"): string {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256" })}.${b64({ sub, exp: expSegundos })}.firma`;
}

const ahora = Date.UTC(2026, 11, 2, 12, 0, 0);
const enSegundos = (s: number) => Math.floor(ahora / 1000) + s;

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json" },
  });
}
const redireccion = {
  type: "opaqueredirect",
  ok: false,
  status: 0,
} as Response;

describe("caducaPronto", () => {
  it("vivo con más de un minuto por delante: no", () => {
    expect(caducaPronto(jwt(enSegundos(120)), ahora)).toBe(false);
  });
  it("a menos de un minuto, o vencido: sí", () => {
    expect(caducaPronto(jwt(enSegundos(30)), ahora)).toBe(true);
    expect(caducaPronto(jwt(enSegundos(-1)), ahora)).toBe(true);
  });
  it("sin token: sí", () => {
    expect(caducaPronto(null, ahora)).toBe(true);
  });
  it("uno que no se entiende se usa tal cual: lo decide la API", () => {
    expect(caducaPronto("tok", ahora)).toBe(false);
    expect(caducaPronto("a.b.c", ahora)).toBe(false);
  });
});

describe("pedirAcceso", () => {
  let fetchSpy: MockInstance<typeof fetch>;
  beforeEach(() => {
    turnos.n = 0;
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => vi.restoreAllMocks());

  it("pregunta por turno, sin caché y sin seguir redirecciones", async () => {
    fetchSpy.mockResolvedValue(respuesta({ marca: "marca-A", token: "nuevo" }));
    expect(await pedirAcceso("marca-A")).toEqual({
      estado: "vigente",
      token: "nuevo",
    });
    expect(turnos.n).toBe(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    // The expected account travels with the question, so the route can keep
    // another account's token to itself.
    expect(url).toBe(`${RUTA_ACCESO_ECO}?marca=marca-A`);
    expect(init).toMatchObject({
      cache: "no-store",
      credentials: "same-origin",
      redirect: "manual",
    });
  });

  it("si la sesión es de otra cuenta, el token no se entrega", async () => {
    fetchSpy.mockResolvedValue(respuesta({ marca: "marca-B", token: "de-B" }));
    const acceso = await pedirAcceso("marca-A");
    expect(acceso).toEqual({ estado: "otra-cuenta" });
    expect(JSON.stringify(acceso)).not.toContain("de-B");
  });

  it("dos redirecciones seguidas son «sin sesión»", async () => {
    fetchSpy.mockResolvedValue(redireccion);
    expect(await pedirAcceso("marca-A", { respiroMs: 0 })).toEqual({
      estado: "sin-sesion",
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("una redirección y después el acceso: otra pestaña gastó el refresco a la vez, la sesión sigue", async () => {
    fetchSpy
      .mockResolvedValueOnce(redireccion)
      .mockResolvedValueOnce(respuesta({ marca: "marca-A", token: "nuevo" }));
    expect(await pedirAcceso("marca-A", { respiroMs: 0 })).toEqual({
      estado: "vigente",
      token: "nuevo",
    });
    expect(turnos.n).toBe(2);
  });

  it("marca null también", async () => {
    fetchSpy.mockResolvedValue(respuesta({ marca: null, token: null }));
    expect(await pedirAcceso("marca-A")).toEqual({ estado: "sin-sesion" });
  });

  it("un 503 del middleware, una respuesta rara o la red caída: no disponible", async () => {
    fetchSpy.mockResolvedValueOnce(respuesta("", 503));
    expect(await pedirAcceso("marca-A")).toEqual({ estado: "no-disponible" });
    fetchSpy.mockResolvedValueOnce(respuesta({ marca: "marca-A" }));
    expect(await pedirAcceso("marca-A")).toEqual({ estado: "no-disponible" });
    fetchSpy.mockResolvedValueOnce(respuesta({ token: "t" }));
    expect(await pedirAcceso("marca-A")).toEqual({ estado: "no-disponible" });
    fetchSpy.mockRejectedValueOnce(new TypeError("network"));
    expect(await pedirAcceso("marca-A")).toEqual({ estado: "no-disponible" });
  });

  it("sin marca del panel no hay con qué comparar: no pregunta y falla cerrado", async () => {
    expect(await pedirAcceso(null)).toEqual({ estado: "no-disponible" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("useAccesoDeEco", () => {
  let fetchSpy: MockInstance<typeof fetch>;
  beforeEach(() => {
    panel.marca = "marca-A";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(ahora);
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("con el token vivo no pregunta a nadie", async () => {
    const vivo = jwt(enSegundos(600));
    const { result } = renderHook(() => useAccesoDeEco(vivo));
    expect(await result.current()).toEqual({ estado: "vigente", token: vivo });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("vencido: renueva una vez y después usa el nuevo", async () => {
    const nuevo = jwt(enSegundos(900));
    fetchSpy.mockResolvedValue(respuesta({ marca: "marca-A", token: nuevo }));
    const { result } = renderHook(() => useAccesoDeEco(jwt(enSegundos(-60))));
    expect(await result.current()).toEqual({ estado: "vigente", token: nuevo });
    expect(await result.current()).toEqual({ estado: "vigente", token: nuevo });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("peticiones a la vez comparten una sola renovación", async () => {
    fetchSpy.mockResolvedValue(
      respuesta({ marca: "marca-A", token: jwt(enSegundos(900)) }),
    );
    const { result } = renderHook(() => useAccesoDeEco(null));
    await Promise.all([result.current(), result.current(), result.current()]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("forzar pregunta aunque el token parezca vivo", async () => {
    fetchSpy.mockResolvedValue(respuesta({ marca: "marca-A", token: "otro" }));
    const { result } = renderHook(() => useAccesoDeEco(jwt(enSegundos(600))));
    expect(await result.current({ forzar: true })).toEqual({
      estado: "vigente",
      token: "otro",
    });
  });
});

describe("fetchConAcceso", () => {
  let fetchSpy: MockInstance<typeof fetch>;
  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => vi.restoreAllMocks());

  it("un 401 renueva y repite UNA vez con el token nuevo", async () => {
    fetchSpy
      .mockResolvedValueOnce(respuesta({}, 401))
      .mockResolvedValueOnce(respuesta({ ok: true }));
    const obtener = vi
      .fn()
      .mockResolvedValueOnce({ estado: "vigente", token: "viejo" })
      .mockResolvedValueOnce({ estado: "vigente", token: "nuevo" });
    const r = await fetchConAcceso(obtener, "https://api.test/eco/threads");
    expect("res" in r && r.res.status).toBe(200);
    expect(obtener).toHaveBeenLastCalledWith({ forzar: true });
    const auth = fetchSpy.mock.calls.map(
      ([, init]) => (init?.headers as Record<string, string>).Authorization,
    );
    expect(auth).toEqual(["Bearer viejo", "Bearer nuevo"]);
  });

  it("si la renovación devuelve el mismo token, la sesión terminó: no repite", async () => {
    fetchSpy.mockResolvedValue(respuesta({}, 401));
    const obtener = vi
      .fn()
      .mockResolvedValue({ estado: "vigente", token: "t" });
    expect(await fetchConAcceso(obtener, "https://api.test/x")).toEqual({
      acceso: { estado: "sin-sesion" },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("sin acceso de esta cuenta no se hace la petición", async () => {
    const obtener = vi.fn().mockResolvedValue({ estado: "otra-cuenta" });
    expect(await fetchConAcceso(obtener, "https://api.test/x")).toEqual({
      acceso: { estado: "otra-cuenta" },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
