import { isDevAuth, safeNext } from "@/lib/auth/mode";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("safeNext — evita open redirect após login", () => {
  it.each([
    ["/abc/dashboard", "/abc/dashboard"],
    ["/accept-invite/tok?x=1", "/accept-invite/tok?x=1"],
    [undefined, "/"],
    [null, "/"],
    ["", "/"],
    ["//evil.com", "/"],
    ["/\\evil.com", "/"],
    ["https://evil.com", "/"],
    ["evil.com", "/"],
  ])("%s → %s", (input, esperado) => {
    expect(safeNext(input)).toBe(esperado);
  });
});

describe("isDevAuth — sign-in de dev nunca activo em produção", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("activo com DEV_AUTH_USER fora de produção", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_AUTH_USER", "1");
    expect(isDevAuth()).toBe(true);
  });

  it("inactivo sem DEV_AUTH_USER", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_AUTH_USER", "");
    expect(isDevAuth()).toBe(false);
  });

  it("inactivo em produção mesmo com DEV_AUTH_USER", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEV_AUTH_USER", "1");
    expect(isDevAuth()).toBe(false);
  });
});
