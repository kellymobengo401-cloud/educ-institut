import { describe, expect, it } from "vitest";
import { CODES_RESERVES, SECTIONS_OFFICIELLES } from "@/config/sections-officielles";
import { sectionCode, sectionInitials } from "./section-code";

describe("code de section (P1)", () => {
  it("prend les initiales des mots significatifs, sans accents", () => {
    expect(sectionInitials("Gestion des entreprises et organisation du travail")).toBe("GEOT");
    expect(sectionInitials("Hygiène et sécurité au travail et environnement")).toBe("HSTE");
    expect(sectionInitials("Statistique")).toBe("STAT");
  });

  it("retrouve exactement les 8 codes officiels validés à partir des intitulés officiels", () => {
    const generes = SECTIONS_OFFICIELLES.map((s) => sectionCode("", s.nom, []));
    expect(generes).toEqual(SECTIONS_OFFICIELLES.map((s) => s.code));
    expect(generes).toEqual(["IAGE", "GEOT", "SCF", "HSTE", "RTM", "STAT", "ST", "STD"]);
  });

  it("n'a que des intitulés et des codes uniques, sans code réservé", () => {
    const codes = SECTIONS_OFFICIELLES.map((s) => s.code);
    expect(SECTIONS_OFFICIELLES).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    expect(new Set(SECTIONS_OFFICIELLES.map((s) => s.nom)).size).toBe(8);
    for (const c of CODES_RESERVES) expect(codes).not.toContain(c);
  });

  it("sans préfixe : ajoute un numéro si le code existe déjà, sans jamais réutiliser un code", () => {
    expect(sectionCode("", "Statistique", ["STAT"])).toBe("STAT2");
    expect(sectionCode("", "Statistique", ["stat", "STAT2"])).toBe("STAT3");
  });

  it("ne réattribue jamais un code réservé ou désactivé", () => {
    expect(sectionCode("ISSKIN", "Gestion commerciale et administrative", CODES_RESERVES)).toBe("ISSKIN-GCA2");
  });

  it("garde le préfixe s'il est fourni", () => {
    expect(sectionCode("isskin", "Sciences commerciales et financières", [])).toBe("ISSKIN-SCF");
  });

  it("refuse un nom vide", () => {
    expect(() => sectionCode("", " — ", [])).toThrow();
  });
});
