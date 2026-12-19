import { describe, expect, it } from "vitest";
import { sectionCode, sectionInitials } from "./section-code";

describe("code de section (P1)", () => {
  it("prend les initiales des mots significatifs, sans accents", () => {
    expect(sectionInitials("Gestion des entreprises")).toBe("GE");
    expect(sectionInitials("Hygiène, sécurité au travail et environnement")).toBe("HSTE");
    expect(sectionInitials("Statistique")).toBe("STAT");
  });

  it("préfixe avec le code de l'établissement", () => {
    expect(sectionCode("isskin", "Sciences commerciales", [])).toBe("ISSKIN-SC");
  });

  it("ajoute un numéro si le code existe déjà, sans jamais réutiliser un code", () => {
    expect(sectionCode("ISSKIN", "Sciences commerciales", ["ISSKIN-SC"])).toBe("ISSKIN-SC2");
    expect(sectionCode("ISSKIN", "Sciences commerciales", ["isskin-sc", "ISSKIN-SC2"])).toBe("ISSKIN-SC3");
  });

  it("refuse un nom vide", () => {
    expect(() => sectionCode("ISSKIN", " — ", [])).toThrow();
  });
});
