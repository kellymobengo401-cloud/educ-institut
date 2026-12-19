import "server-only";
import { notifier } from "@/lib/pedagogie/notifications";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { enfiler } from "@/lib/email/file-envoi";
import { ErreurMetier, formaterDate, journal, nomComplet } from "./commun";
import { paliersDus } from "./regles";

/**
 * Demande de renouvellement faite par l'utilisateur (étudiant ou enseignant), rattachement par
 * rattachement. La période en cours n'est pas raccourcie ; la Section décide ensuite.
 */
export async function demanderRenouvellement(utilisateurId: string, rattachementIds: string[], maintenant = new Date()) {
  const e = env();
  const u = await db.utilisateur.findUnique({ where: { id: utilisateurId }, include: { rattachements: true } });
  if (!u || (u.role !== "ETUDIANT" && u.role !== "ENSEIGNANT") || u.statut !== "ACTIF") throw new ErreurMetier("non_autorise");
  const seuil = new Date(maintenant.getTime() + Math.max(...e.RENEWAL_REMINDER_DAYS, 0) * 86_400_000);
  const cibles = u.rattachements.filter((r) => rattachementIds.includes(r.id) && r.valideDepuis && (r.statut === "EXPIRE" || (r.statut === "ACTIF" && r.valideJusquau && r.valideJusquau <= seuil)));
  if (!cibles.length) throw new ErreurMetier("rien_a_renouveler");

  return db.$transaction(async (tx) => {
    for (const r of cibles) {
      const pris = await tx.rattachementSection.updateMany({ where: { id: r.id, statut: r.statut }, data: { statut: "RENOUVELLEMENT_DEMANDE", demandeLe: maintenant, motif: null } });
      if (pris.count !== 1) continue;
      await journal(tx, { acteurId: u.id, sectionId: r.sectionId, action: "RENOUVELLEMENT_DEMANDE", entite: "RattachementSection", entiteId: r.id, avant: { statut: r.statut } });
    }
    return cibles.map((r) => r.id);
  });
}

/**
 * Tâche planifiée (quotidienne) : rappels J-30 / J-7 / J-0 et expiration des accès échus.
 * L'expiration suspend l'accès au rattachement concerné, sans rien supprimer.
 * Un rattachement en RENOUVELLEMENT_DEMANDE ou APPROUVE garde son statut (la demande reste à traiter
 * ou le code reste valable) ; l'accès est de toute façon refusé dès que la date est passée.
 */
export async function executerEcheances(maintenant = new Date()) {
  const e = env();
  const paliers = e.RENEWAL_REMINDER_DAYS;
  const horizon = new Date(maintenant.getTime() + Math.max(...paliers, 0) * 86_400_000);
  const bilan = { rappels: 0, expires: 0, envois: [] as string[] };

  const proches = await db.rattachementSection.findMany({
    where: { statut: "ACTIF", valideJusquau: { not: null, lte: horizon }, utilisateur: { statut: "ACTIF", role: { in: ["ETUDIANT", "ENSEIGNANT"] } } },
    include: { utilisateur: true, section: { select: { nom: true } }, rappels: true },
  });
  for (const r of proches) {
    const echeance = r.valideJusquau!;
    const { envoyer, marquer } = paliersDus(echeance, maintenant, paliers);
    const deja = new Set(r.rappels.filter((x) => x.echeance.getTime() === echeance.getTime()).map((x) => x.palierJours));
    const nouveaux = marquer.filter((p) => !deja.has(p));
    if (!nouveaux.length) continue;
    await db.$transaction(async (tx) => {
      const crees = await tx.rappelEnvoye.createMany({ data: nouveaux.map((p) => ({ rattachementId: r.id, echeance, palierJours: p, envoyeLe: maintenant })), skipDuplicates: true });
      if (!crees.count || envoyer === null || deja.has(envoyer)) return;
      const u = r.utilisateur;
      const jours = Math.max(0, Math.ceil((echeance.getTime() - maintenant.getTime()) / 86_400_000));
      bilan.envois.push(await enfiler(tx, {
        parametres: { modele: "RAPPEL_RENOUVELLEMENT", nom: u.prenom, section: r.section.nom, echeance: formaterDate(echeance, u.langue), jours },
        destinataire: u.email, nomDestinataire: nomComplet(u), langue: u.langue, utilisateurId: u.id, sectionId: r.sectionId,
        cleUnicite: `rappel:${r.id}:${echeance.getTime()}:${envoyer}`,
      }));
      await notifier(tx, [u.id], "renouvellement_proche", { section: r.section.nom, echeance: formaterDate(echeance, u.langue), jours: String(jours) }, null, maintenant);
      bilan.rappels++;
    });
  }

  const echus = await db.rattachementSection.findMany({ where: { statut: "ACTIF", valideJusquau: { not: null, lte: maintenant } } });
  for (const r of echus) {
    await db.$transaction(async (tx) => {
      const pris = await tx.rattachementSection.updateMany({ where: { id: r.id, statut: "ACTIF" }, data: { statut: "EXPIRE" } });
      if (pris.count !== 1) return;
      await tx.decisionRattachement.create({ data: { rattachementId: r.id, type: "RENOUVELLEMENT", decision: "EXPIRE", acteurId: null, periodeDebut: r.valideDepuis, periodeFin: r.valideJusquau, creeLe: maintenant } });
      await journal(tx, { acteurId: null, sectionId: r.sectionId, action: "RATTACHEMENT_EXPIRE", entite: "RattachementSection", entiteId: r.id, avant: { statut: "ACTIF", valideJusquau: r.valideJusquau } });
      bilan.expires++;
    });
  }
  return bilan;
}
