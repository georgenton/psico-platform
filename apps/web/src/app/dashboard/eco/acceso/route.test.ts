import { beforeEach, describe, expect, it, vi } from "vitest";

const sesion = vi.hoisted(() => ({
  userId: null as string | null,
  token: null as string | null,
}));
vi.mock("@/lib/api.server", () => ({
  getSessionUser: () => (sesion.userId ? { userId: sesion.userId } : null),
  getAccessToken: () => sesion.token,
}));
vi.mock("server-only", () => ({}));

import { marcaDeCuenta } from "@/lib/marca-de-cuenta.server";
import { NextRequest } from "next/server";
import { GET } from "./route";

const pedir = (marca?: string) =>
  GET(
    new NextRequest(
      `https://staging.test/dashboard/eco/acceso${marca === undefined ? "" : `?marca=${encodeURIComponent(marca)}`}`,
    ),
  );

describe("GET /dashboard/eco/acceso", () => {
  beforeEach(() => {
    sesion.userId = null;
    sesion.token = null;
  });

  it("da el token que dejó el middleware a quien pide con la marca de su cuenta", async () => {
    sesion.userId = "usuario-1";
    sesion.token = "token-renovado";
    const res = pedir(marcaDeCuenta("usuario-1")!);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      marca: marcaDeCuenta("usuario-1"),
      token: "token-renovado",
    });
  });

  it("si la sesión es de otra cuenta, contesta su marca y NO el token", async () => {
    sesion.userId = "usuario-2";
    sesion.token = "token-de-otra";
    const cuerpo = await pedir(marcaDeCuenta("usuario-1")!).json();
    expect(cuerpo).toEqual({ marca: marcaDeCuenta("usuario-2"), token: null });
    expect(JSON.stringify(cuerpo)).not.toContain("token-de-otra");
  });

  it("sin marca en la petición tampoco hay token", async () => {
    sesion.userId = "usuario-1";
    sesion.token = "token-renovado";
    expect(await pedir().json()).toEqual({
      marca: marcaDeCuenta("usuario-1"),
      token: null,
    });
  });

  it("sin sesión no da token, y la marca es null", async () => {
    expect(await pedir("x").json()).toEqual({ marca: null, token: null });
  });

  it("con usuario pero sin token tampoco da nada", async () => {
    sesion.userId = "usuario-1";
    expect(await pedir("x").json()).toEqual({ marca: null, token: null });
  });

  it("no la guarda nadie por el camino", () => {
    const { headers } = pedir("x");
    expect(headers.get("cache-control")).toBe("no-store, private");
    expect(headers.get("vary")).toBe("Cookie");
  });
});
