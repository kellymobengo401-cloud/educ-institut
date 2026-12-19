/**
 * Jeu de comptes de DÉMONSTRATION, sur la base de TEST uniquement (educ_institut_test).
 *   npm run demo:comptes
 * Crée un compte actif par espace (Secrétariat, Section IAGE, Enseignant, Étudiant) en suivant
 * le vrai circuit : création ou demande → approbation → code → mot de passe. Les comptes de la
 * base de test sont d'abord vidés. La base réelle n'est jamais touchée.
 */
import "./demo-env";
import { db } from "@/lib/db";
import { boiteMemoire } from "@/lib/email/transport";
import { envoyerMaintenant } from "@/lib/email/file-envoi";
import { definirMotDePasse, verifierCode } from "@/lib/comptes/activation";
import { sectionsGerees } from "@/lib/comptes/commun";
import { approuver } from "@/lib/comptes/decisions";
import { creerCompteGestion, deposerDemande } from "@/lib/comptes/demandes";
import { demande } from "@/lib/comptes/schemas";

const MDP = "Baobab-Fleuve-2026";
const IP = "127.0.0.1";

function dernierCode(email: string): string {
  const m = [...boiteMemoire].reverse().find((x) => x.a === email && /\n {4}\d{6}\n/.test(x.texte));
  if (!m) throw new Error(`aucun code reçu par ${email}`);
  return m.texte.match(/\n {4}(\d{6})\n/)![1];
}

async function activer(email: string) {
  const v = await verifierCode(email, dernierCode(email), IP, new Date());
  if (!v.ok) throw new Error(`code refusé pour ${email} : ${v.raison}`);
  await definirMotDePasse(v.jeton, { nouveau: MDP }, new Date());
}

async function principal() {
  const base = (await db.$queryRawUnsafe<{ d: string }[]>("select current_database() as d"))[0].d;
  if (!base.endsWith("_test")) throw new Error(`refus : la base ${base} n'est pas une base de test`);
  await db.$executeRawUnsafe(`TRUNCATE "Utilisateur", "TentativeLimitee", "JournalAudit", "EnvoiEmail", "EvenementEmail" CASCADE`);

  const iage = await db.section.findUniqueOrThrow({ where: { code: "IAGE" }, include: { promotions: { where: { actif: true }, orderBy: { ordre: "asc" } } } });

  const sec = await creerCompteGestion({ role: "SECRETARIAT_ACADEMIQUE", nom: "Secretariat", prenom: "Demo", email: "secretariat@exemple.cd", langue: "fr" }, null);
  await envoyerMaintenant(sec.envois);
  await activer("secretariat@exemple.cd");

  const resp = await creerCompteGestion({ role: "SECTION_RESPONSABLE", nom: "Section", prenom: "Demo", email: "section.iage@exemple.cd", langue: "fr", sectionId: iage.id }, null);
  await envoyerMaintenant(resp.envois);
  await activer("section.iage@exemple.cd");
  const acteur = { id: resp.utilisateurId, role: "SECTION_RESPONSABLE" as const, sectionsGerees: await sectionsGerees(resp.utilisateurId, "SECTION_RESPONSABLE", new Date()) };

  const demandes = [
    demande.parse({ role: "ENSEIGNANT", nom: "Enseignant", prenom: "Demo", email: "enseignant@exemple.cd", langue: "fr", sectionIds: [iage.id], fonctionAcademique: "Chef de travaux" }),
    demande.parse({ role: "ETUDIANT", nom: "Etudiant", prenom: "Demo", email: "etudiant@exemple.cd", langue: "fr", sectionId: iage.id, promotionId: iage.promotions[0].id }),
  ];
  for (const d of demandes) {
    const r = await deposerDemande(d, null);
    await envoyerMaintenant(r.envois);
    const ratt = await db.rattachementSection.findFirstOrThrow({ where: { utilisateurId: r.utilisateurId } });
    await envoyerMaintenant(await approuver(acteur, ratt.id));
    await activer(d.email);
  }

  // Une demande laissée en attente, pour voir le circuit de validation côté Section.
  const attente = await deposerDemande(demande.parse({ role: "ETUDIANT", nom: "Attente", prenom: "Demande", email: "nouvel.etudiant@exemple.cd", langue: "fr", sectionId: iage.id, promotionId: iage.promotions[0].id }), null);
  await envoyerMaintenant(attente.envois);

  console.log(`Base : ${base}. Comptes de démonstration prêts (mot de passe commun : ${MDP}) :`);
  for (const e of ["secretariat@exemple.cd", "section.iage@exemple.cd", "enseignant@exemple.cd", "etudiant@exemple.cd"]) console.log(`  - ${e}`);
  console.log("Une demande étudiante reste en attente dans la section IAGE.");
}

principal()
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
