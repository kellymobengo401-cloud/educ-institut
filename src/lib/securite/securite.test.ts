import { describe, expect, it } from "vitest";
import { chiffrer, dechiffrer, egaliteSure, empreinteCode, empreinteJeton, genererCode, jetonAleatoire } from "./crypto";
import { hacherMotDePasse, verifierMotDePasse, verifierPolitique } from "./mot-de-passe";

describe("codes et jetons", () => {
  it("le code fait toujours 6 chiffres", () => {
    for (let i = 0; i < 200; i++) expect(genererCode()).toMatch(/^[0-9]{6}$/);
  });

  it("l'empreinte du code dépend du compte et ne contient pas le code", () => {
    const a = empreinteCode("u1", "123456");
    expect(a).toBe(empreinteCode("u1", "123456"));
    expect(a).not.toBe(empreinteCode("u2", "123456"));
    expect(a).not.toContain("123456");
    expect(egaliteSure(a, empreinteCode("u1", "123456"))).toBe(true);
    expect(egaliteSure(a, empreinteCode("u1", "123457"))).toBe(false);
    expect(egaliteSure(a, "court")).toBe(false);
  });

  it("jetons aléatoires distincts ; seule l'empreinte est stockée", () => {
    const j = jetonAleatoire();
    expect(j).not.toBe(jetonAleatoire());
    expect(empreinteJeton(j)).toHaveLength(64);
  });

  it("chiffrement AES-GCM : aller-retour, et toute altération est détectée", () => {
    const t = chiffrer({ code: "654321" });
    expect(t).not.toContain("654321");
    expect(dechiffrer<{ code: string }>(t).code).toBe("654321");
    const [iv, tag, c] = t.split(".");
    const altere = [iv, tag, c.slice(0, -2) + (c.endsWith("AA") ? "BB" : "AA")].join(".");
    expect(() => dechiffrer(altere)).toThrow();
  });
});

describe("mots de passe", () => {
  const id = { email: "jean.mukendi@exemple.cd", nom: "Mukendi", prenom: "Jean" };
  it("applique la politique", () => {
    expect(verifierPolitique("court1", id)).toBe("trop_court");
    expect(verifierPolitique("seulementdeslettres", id)).toBe("lettres_chiffres");
    expect(verifierPolitique("Mukendi2026!", id)).toBe("contient_identite");
    expect(verifierPolitique("password123", id)).toBe("trop_courant");
    expect(verifierPolitique("Baobab-Fleuve-42", id)).toBeNull();
  });

  it("argon2id : vérifie le bon mot de passe, refuse le mauvais", async () => {
    const h = await hacherMotDePasse("Baobab-Fleuve-42");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verifierMotDePasse(h, "Baobab-Fleuve-42")).toBe(true);
    expect(await verifierMotDePasse(h, "Baobab-Fleuve-43")).toBe(false);
    expect(await verifierMotDePasse(null, "x")).toBe(false);
  });
});
