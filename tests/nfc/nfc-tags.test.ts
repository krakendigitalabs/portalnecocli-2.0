import { describe, expect, it } from "vitest";
import { applyNfcPreset, resolveNfcDestination } from "@/lib/nfc/resolve";
import { createNfcTagSchema, isSafeNfcTargetUrl, nfcCodeSchema } from "@/lib/validations/nfc.schema";
import type { NfcTag } from "@/types/nfc";

const ORIGIN = "https://tours.portalnecocli.com";

const baseTag: Pick<NfcTag, "code" | "format" | "mode" | "targetUrl" | "active"> = {
  code: "k001",
  format: "keychain",
  mode: "redirect",
  targetUrl: "/turistas",
  active: true,
};

describe("validación NFC", () => {
  it("acepta y normaliza códigos válidos", () => {
    expect(nfcCodeSchema.parse(" K001 ")).toBe("k001");
    expect(nfcCodeSchema.parse("t-01_a")).toBe("t-01_a");
  });

  it("rechaza códigos inválidos", () => {
    for (const code of ["ab", "a".repeat(25), "k 001", "k/001", "ñandú"]) {
      expect(nfcCodeSchema.safeParse(code).success).toBe(false);
    }
  });

  it("bloquea esquemas y URLs peligrosas", () => {
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,hi",
      "http://insegura.com",
      "//evil.com",
      "/\\evil.com",
      "evil.com",
    ]) {
      expect(isSafeNfcTargetUrl(url)).toBe(false);
    }

    expect(isSafeNfcTargetUrl("/turistas")).toBe(true);
    expect(isSafeNfcTargetUrl("https://wa.me/573217511866?text=Hola")).toBe(true);
  });

  it("rechaza un tag con targetUrl peligrosa", () => {
    const result = createNfcTagSchema.safeParse({
      code: "k001",
      label: "Llavero",
      format: "keychain",
      ownerName: "Interno",
      mode: "redirect",
      preset: "custom",
      targetUrl: "javascript:alert(1)",
    });

    expect(result.success).toBe(false);
  });
});

describe("resolución de destino NFC", () => {
  it("manda a /tap si no existe o está inactivo", () => {
    expect(resolveNfcDestination(null, ORIGIN)).toBe(`${ORIGIN}/tap`);
    expect(resolveNfcDestination({ ...baseTag, active: false }, ORIGIN)).toBe(`${ORIGIN}/tap`);
  });

  it("manda al hub con el tag en modo hub", () => {
    expect(resolveNfcDestination({ ...baseTag, mode: "hub" }, ORIGIN)).toBe(
      `${ORIGIN}/tap?tag=k001`,
    );
  });

  it("agrega UTM a rutas internas en modo redirect", () => {
    const url = new URL(resolveNfcDestination(baseTag, ORIGIN));

    expect(url.pathname).toBe("/turistas");
    expect(url.searchParams.get("utm_source")).toBe("nfc_qr");
    expect(url.searchParams.get("utm_medium")).toBe("keychain");
    expect(url.searchParams.get("utm_campaign")).toBe("k001");
  });

  it("mantiene URLs https externas sin tocar", () => {
    const target = "https://wa.me/573217511866?text=Hola";

    expect(resolveNfcDestination({ ...baseTag, targetUrl: target }, ORIGIN)).toBe(target);
  });

  it("no permite open redirect con rutas protocol-relative", () => {
    expect(resolveNfcDestination({ ...baseTag, targetUrl: "//evil.com" }, ORIGIN)).toBe(
      `${ORIGIN}/tap`,
    );
  });
});

describe("presets NFC", () => {
  it("deriva destino desde el preset", () => {
    expect(applyNfcPreset({ preset: "cuatrimoto", mode: "hub", targetUrl: "/x" })).toEqual({
      mode: "redirect",
      targetUrl: "/tours/cuatrimoto",
    });
    expect(applyNfcPreset({ preset: "hub_completo", mode: "redirect", targetUrl: "/x" })).toEqual({
      mode: "hub",
      targetUrl: "/tap",
    });
    expect(applyNfcPreset({ preset: "custom", mode: "hub", targetUrl: "/hoteles" })).toEqual({
      mode: "redirect",
      targetUrl: "/hoteles",
    });
  });
});
