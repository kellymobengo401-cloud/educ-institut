"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { lireSession, type SessionLue } from "@/lib/auth/session";
import { ErreurMetier } from "@/lib/comptes/commun";
import { db } from "@/lib/db";
import { sectionsPour } from "@/lib/pedagogie/acces";
import { ciblage, contenuPublication, creerPublication, deciderPublication, modifierPublication, programmer, publier, retirer, soumettre, type ActeurPublication, type DecisionSecretariat } from "@/lib/publications/circuit";
import { versEtat, type EtatFormulaire } from "./formulaires";

const texte = (fd: FormData, k: string) => String(fd.get(k) ?? "");

async function acteur(): Promise<{ s: SessionLue; a: ActeurPublication }> {
  const s = await lireSession();
  if (!s || (s.acces.espace !== "section" && s.acces.espace !== "secretariat")) throw new ErreurMetier("non_autorise");
  const sectionsGerees = s.acces.espace === "section" ? await sectionsPour(s, "PUBLICATIONS") : s.gerees;
  return { s, a: { id: s.utilisateur.id, espace: s.acces.espace, sectionsGerees } };
}

/** Heure saisie à Kinshasa (UTC+1, sans heure d'été) → instant UTC. */
function dateKinshasa(v: string): Date | null {
  if (!v) return null;
  const d = new Date(`${v.length === 16 ? `${v}:00` : v}+01:00`);
  if (Number.isNaN(d.getTime())) throw new ErreurMetier("date_passee");
  return d;
}

function lireFormulaire(fd: FormData) {
  return {
    d: contenuPublication.parse({ titre: texte(fd, "titre"), contenu: texte(fd, "contenu"), type: texte(fd, "type"), categorie: texte(fd, "categorie"), urgente: fd.get("urgente") === "on" }),
    c: ciblage.parse({ sectionIds: fd.getAll("sectionIds").map(String), promotionIds: fd.getAll("promotionIds").map(String), publics: fd.getAll("publics").map(String) }),
  };
}

const rafraichir = () => revalidatePath("/[locale]/[espace]", "layout");

export async function actionCreerPublication(_p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const { a } = await acteur();
    const { d, c } = lireFormulaire(fd);
    const id = await creerPublication(a, d, c, { programmeeLe: a.espace === "secretariat" ? dateKinshasa(texte(fd, "programmeeLe")) : null });
    rafraichir();
    return { ok: true, info: "creee", donnees: { id } };
  } catch (e) {
    return versEtat(e, fd);
  }
}

export async function actionModifierPublication(id: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const { a } = await acteur();
    const { d, c } = lireFormulaire(fd);
    const r = await modifierPublication(a, id, d, c);
    rafraichir();
    return { ok: true, info: r.resoumissionRequise ? "resoumission" : "modifiee" };
  } catch (e) {
    return versEtat(e, fd);
  }
}

/** Étapes de l'organisme auteur : soumettre, publier, programmer, annuler la programmation, retirer. */
export async function actionEtapePublication(id: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const { a } = await acteur();
    const etape = texte(fd, "etape");
    if (etape === "soumettre") await soumettre(a, id);
    else if (etape === "publier") await publier(a, id);
    else if (etape === "programmer") {
      const quand = dateKinshasa(texte(fd, "programmeeLe"));
      if (!quand) return { champs: { programmeeLe: "requis" } };
      await programmer(a, id, quand);
    } else if (etape === "annuler") await programmer(a, id, null);
    else if (etape === "retirer") await retirer(a, id, texte(fd, "motif") || null);
    else throw new ErreurMetier("non_autorise");
    rafraichir();
    return { ok: true, info: etape };
  } catch (e) {
    return versEtat(e, fd);
  }
}

/** Décision du Secrétariat académique sur une publication de section. */
export async function actionDeciderPublication(id: string, _p: EtatFormulaire, fd: FormData): Promise<EtatFormulaire> {
  try {
    const s = await lireSession();
    if (!s || s.acces.espace !== "secretariat") throw new ErreurMetier("non_autorise");
    const decision = z.enum(["examiner", "approuver", "corriger", "rejeter"]).parse(texte(fd, "decision")) as DecisionSecretariat;
    const motif = texte(fd, "motif").trim() || null;
    try {
      await deciderPublication(s.utilisateur.id, id, decision, motif);
    } catch (e) {
      if (e instanceof ErreurMetier && e.code === "motif_requis") return { champs: { motif: "motif_requis" } };
      throw e;
    }
    rafraichir();
    return { ok: true, info: decision };
  } catch (e) {
    return versEtat(e, fd);
  }
}

export async function actionNotificationsLues() {
  const s = await lireSession();
  if (!s) return;
  await db.notification.updateMany({ where: { utilisateurId: s.utilisateur.id, luLe: null }, data: { luLe: new Date() } });
  rafraichir();
}
