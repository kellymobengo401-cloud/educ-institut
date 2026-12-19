import { describe, expect, it } from "vitest";
import { ajouterMois, calculerAcces, debutNouvellePeriode, etatSuivi, paliersDus, periodeValide, renouvellementExigeCode, type RattachementLu } from "./regles";

const J = 86_400_000;
const now = new Date("2026-12-19T10:00:00Z");
const r = (o: Partial<RattachementLu>): RattachementLu => ({ id: "r1", sectionId: "s1", statut: "ACTIF", principal: false, valideDepuis: new Date(now.getTime() - 10 * J), valideJusquau: new Date(now.getTime() + 100 * J), ...o });

describe("périodes et accès", () => {
  it("une période échue ou non activée n'est pas valide", () => {
    expect(periodeValide(r({}), now)).toBe(true);
    expect(periodeValide(r({ valideJusquau: now }), now)).toBe(false);
    expect(periodeValide(r({ valideDepuis: null, statut: "APPROUVE" }), now)).toBe(false);
    expect(periodeValide(r({ statut: "SUSPENDU" }), now)).toBe(false);
  });

  it("étudiant : seul le rattachement principal ouvre l'espace", () => {
    expect(calculerAcces({ role: "ETUDIANT", statut: "ACTIF", rattachements: [r({ principal: false })] }, now).espace).toBeNull();
    expect(calculerAcces({ role: "ETUDIANT", statut: "ACTIF", rattachements: [r({ principal: true })] }, now)).toMatchObject({ espace: "etudiant", sections: ["s1"] });
  });

  it("enseignant : ne voit que ses sections valides ; compte suspendu = aucun accès", () => {
    const c = { role: "ENSEIGNANT" as const, statut: "ACTIF" as const, rattachements: [r({}), r({ id: "r2", sectionId: "s2", statut: "EXPIRE", valideJusquau: new Date(now.getTime() - J) })] };
    expect(calculerAcces(c, now)).toEqual({ espace: "enseignant", sections: ["s1"], renouvelables: ["r2"] });
    expect(calculerAcces({ ...c, statut: "SUSPENDU" }, now).espace).toBeNull();
  });

  it("Secrétariat : compte actif suffit", () => {
    expect(calculerAcces({ role: "SECRETARIAT_ACADEMIQUE", statut: "ACTIF", rattachements: [] }, now).espace).toBe("secretariat");
  });

  it("un enseignant actif ailleurs renouvelle sans nouveau code ; l'étudiant toujours avec code", () => {
    const autres = [r({}), r({ id: "r2", sectionId: "s2", statut: "EXPIRE", valideJusquau: new Date(now.getTime() - J) })];
    expect(renouvellementExigeCode({ role: "ENSEIGNANT", statut: "ACTIF", rattachements: autres }, "r2", now)).toBe(false);
    expect(renouvellementExigeCode({ role: "ENSEIGNANT", statut: "ACTIF", rattachements: [autres[1]] }, "r2", now)).toBe(true);
    expect(renouvellementExigeCode({ role: "ETUDIANT", statut: "ACTIF", rattachements: autres }, "r2", now)).toBe(true);
  });
});

describe("dates", () => {
  it("ajoute des mois calendaires sans débordement", () => {
    expect(ajouterMois(new Date("2026-01-31T00:00:00Z"), 1).toISOString()).toBe("2026-02-28T00:00:00.000Z");
    expect(ajouterMois(new Date("2026-12-19T10:00:00Z"), 12).toISOString()).toBe("2027-12-19T10:00:00.000Z");
  });

  it("un renouvellement anticipé ne fait perdre aucun jour", () => {
    const fin = new Date(now.getTime() + 5 * J);
    expect(debutNouvellePeriode(fin, now)).toEqual(fin);
    expect(debutNouvellePeriode(new Date(now.getTime() - J), now)).toEqual(now);
  });

  it("paliers de rappel : on n'envoie que le plus proche", () => {
    expect(paliersDus(new Date(now.getTime() + 40 * J), now, [30, 7, 0])).toEqual({ envoyer: null, marquer: [] });
    expect(paliersDus(new Date(now.getTime() + 20 * J), now, [30, 7, 0])).toEqual({ envoyer: 30, marquer: [30] });
    expect(paliersDus(new Date(now.getTime() + 3 * J), now, [30, 7, 0])).toEqual({ envoyer: 7, marquer: [7, 30] });
    expect(paliersDus(now, now, [30, 7, 0])).toEqual({ envoyer: 0, marquer: [0, 7, 30] });
  });
});

describe("suivi de la demande", () => {
  it("distingue code envoyé, code expiré et compte activé", () => {
    expect(etatSuivi({ statut: "APPROUVE" }, false, { expireLe: new Date(now.getTime() + 60_000) }, now)).toBe("code_envoye");
    expect(etatSuivi({ statut: "APPROUVE" }, false, null, now)).toBe("code_expire");
    expect(etatSuivi({ statut: "ACTIF" }, true, null, now)).toBe("compte_active");
    expect(etatSuivi({ statut: "CORRECTION_DEMANDEE" }, false, null, now)).toBe("correction_demandee");
  });
});
