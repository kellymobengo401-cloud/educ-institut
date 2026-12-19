/** File d'e-mails : un envoi illisible échoue proprement sans bloquer les suivants (base de TEST). */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { enfiler, traiterFile } from "@/lib/email/file-envoi";
import { boiteMemoire } from "@/lib/email/transport";

describe("file d'e-mails", () => {
  beforeEach(async () => {
    if (!(await db.$queryRawUnsafe<{ d: string }[]>("select current_database() as d"))[0].d.endsWith("_test")) throw new Error("pas une base de test");
    await db.$executeRawUnsafe(`TRUNCATE "Utilisateur", "TentativeLimitee", "JournalAudit", "EnvoiEmail", "EvenementEmail" CASCADE`);
    boiteMemoire.length = 0;
  });

  it("un contenu indéchiffrable passe en ÉCHEC et la file continue", async () => {
    const maintenant = new Date();
    const bon = await db.$transaction((tx) => enfiler(tx, { parametres: { modele: "RATTACHEMENT_APPROUVE", nom: "Paul", section: "STAT" }, destinataire: "a@exemple.cd", nomDestinataire: "Paul", langue: "fr", utilisateurId: null, sectionId: null, cleUnicite: "t:bon" }));
    const casse = await db.envoiEmail.create({ data: { modele: "RATTACHEMENT_APPROUVE", langue: "fr", destinataire: "b@exemple.cd", nomDestinataire: "B", contenuChiffre: "aaaa.bbbb.cccc", cleUnicite: "t:casse", creeLe: new Date(maintenant.getTime() - 1000) } });
    const bilan = await traiterFile(maintenant);
    expect(bilan.echec).toBe(1);
    expect(bilan.dev).toBe(1);
    const c = await db.envoiEmail.findUniqueOrThrow({ where: { id: casse.id } });
    expect(c.statut).toBe("ECHEC");
    expect(c.contenuChiffre).toBeNull();
    expect((await db.envoiEmail.findUniqueOrThrow({ where: { id: bon } })).statut).toBe("DEV_FICHIER");
    expect(boiteMemoire).toHaveLength(1);
  });
});
