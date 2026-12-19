import "server-only";
import { randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { SECTIONS_OFFICIELLES } from "@/config/sections-officielles";
import { hacherMotDePasse, verifierPolitique } from "@/lib/securite/mot-de-passe";
import { journal } from "./commun";

/**
 * Installation des comptes d'ADMINISTRATION (Secrétariat académique + un responsable par section
 * officielle). Seule exception au circuit « code par e-mail » : ces comptes reçoivent un mot de passe
 * temporaire unique, qui n'ouvre aucun espace tant que la personne n'a pas choisi le sien
 * (motDePasseTemporaire). Les comptes étudiants et enseignants ne passent JAMAIS par ici.
 */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

/** Mot de passe temporaire aléatoire : 4 groupes de 4 caractères, au moins une lettre et un chiffre. */
export function motDePasseTemporaire(): string {
  for (;;) {
    const brut = Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    const mdp = brut.match(/.{4}/g)!.join("-");
    if (/[A-Za-z]/.test(mdp) && /[0-9]/.test(mdp)) return mdp;
  }
}

/** Adresse dérivée d'une boîte de base : base+suffixe@domaine (même boîte de réception). */
export function adresseDerivee(base: string, suffixe: string): string {
  const [local, domaine] = base.trim().toLowerCase().split("@");
  if (!local || !domaine) throw new Error("adresse de base invalide");
  return `${local.split("+")[0]}+${suffixe}@${domaine}`;
}

export interface CompteInstalle {
  espace: "Secrétariat académique" | "Section";
  section: string | null;
  email: string;
  motDePasse: string | null; // null : compte déjà existant, non modifié
  etat: "cree" | "existant";
  detail?: string;
}

async function creer(d: { role: "SECRETARIAT_ACADEMIQUE" | "SECTION_RESPONSABLE"; email: string; nom: string; prenom: string; sectionId?: string }, maintenant: Date) {
  const mdp = motDePasseTemporaire();
  const err = verifierPolitique(mdp, d);
  if (err) throw new Error(`mot de passe généré refusé (${err})`);
  const empreinte = await hacherMotDePasse(mdp);
  await db.$transaction(async (tx) => {
    const u = await tx.utilisateur.create({
      data: { role: d.role, statut: "ACTIF", email: d.email, nom: d.nom, prenom: d.prenom, langue: "fr", origine: "CREEE_PAR_SECRETARIAT", motDePasseHash: empreinte, motDePasseTemporaire: true, activeLe: maintenant, creeLe: maintenant },
    });
    if (d.sectionId) {
      const r = await tx.rattachementSection.create({ data: { utilisateurId: u.id, sectionId: d.sectionId, statut: "ACTIF", origine: "CREEE_PAR_SECRETARIAT", decideLe: maintenant, demandeLe: maintenant, valideDepuis: maintenant, valideJusquau: null } });
      await tx.decisionRattachement.create({ data: { rattachementId: r.id, type: "INSCRIPTION", decision: "ACTIVE", acteurId: null, periodeDebut: maintenant, periodeFin: null, creeLe: maintenant } });
    }
    await journal(tx, { acteurId: null, sectionId: d.sectionId ?? null, action: "COMPTE_ADMINISTRATION_INSTALLE", entite: "Utilisateur", entiteId: u.id, apres: { role: d.role, email: d.email, sectionId: d.sectionId ?? null, motDePasseTemporaire: true } });
  });
  return mdp;
}

/**
 * Crée les comptes manquants, sans jamais modifier ni dupliquer un compte existant :
 * une adresse déjà utilisée, un Secrétariat déjà présent ou une section ayant déjà un
 * responsable actif sont laissés tels quels et signalés.
 */
export async function installerComptesAdministration(base: string, maintenant = new Date()): Promise<CompteInstalle[]> {
  const res: CompteInstalle[] = [];

  const emailSec = adresseDerivee(base, "secretariat");
  const secExistant = await db.utilisateur.findFirst({ where: { role: "SECRETARIAT_ACADEMIQUE", archiveLe: null }, select: { email: true } });
  if (secExistant || (await db.utilisateur.findUnique({ where: { email: emailSec }, select: { id: true } }))) {
    res.push({ espace: "Secrétariat académique", section: null, email: secExistant?.email ?? emailSec, motDePasse: null, etat: "existant", detail: "compte du Secrétariat déjà présent" });
  } else {
    res.push({ espace: "Secrétariat académique", section: null, email: emailSec, motDePasse: await creer({ role: "SECRETARIAT_ACADEMIQUE", email: emailSec, nom: "Académique", prenom: "Secrétariat" }, maintenant), etat: "cree" });
  }

  for (const o of SECTIONS_OFFICIELLES) {
    const s = await db.section.findUnique({ where: { code: o.code }, select: { id: true, nom: true, actif: true } });
    if (!s || !s.actif) throw new Error(`section officielle ${o.code} absente ou inactive : lancer d'abord le remplissage (prisma db seed)`);
    const email = adresseDerivee(base, `section-${o.code.toLowerCase()}`);
    const resp = await db.rattachementSection.findFirst({
      where: { sectionId: s.id, statut: { in: ["ACTIF", "APPROUVE"] }, utilisateur: { role: "SECTION_RESPONSABLE", archiveLe: null } },
      select: { utilisateur: { select: { email: true } } },
    });
    if (resp || (await db.utilisateur.findUnique({ where: { email }, select: { id: true } }))) {
      res.push({ espace: "Section", section: s.nom, email: resp?.utilisateur.email ?? email, motDePasse: null, etat: "existant", detail: "la section a déjà un responsable" });
      continue;
    }
    res.push({ espace: "Section", section: s.nom, email, motDePasse: await creer({ role: "SECTION_RESPONSABLE", email, nom: o.code, prenom: "Responsable", sectionId: s.id }, maintenant), etat: "cree" });
  }
  return res;
}
