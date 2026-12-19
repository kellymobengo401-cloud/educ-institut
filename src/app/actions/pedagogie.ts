"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lireSession, ouvrirSession } from "@/lib/auth/session";
import * as profil from "@/lib/comptes/profil";
import { ErreurMetier } from "@/lib/comptes/commun";
import { acteurEnseignant, acteurEtudiant, sectionsPour } from "@/lib/pedagogie/acces";
import * as act from "@/lib/pedagogie/activites";
import * as cours from "@/lib/pedagogie/cours";
import { lireFichierFormulaire } from "@/lib/pedagogie/fichiers";
import { proposerQuestions } from "@/lib/pedagogie/ia";
import * as notes from "@/lib/pedagogie/notes";
import * as org from "@/lib/pedagogie/organisation";
import { versEtat, type EtatFormulaire } from "./formulaires";

/**
 * Actions de l'espace pédagogique. AUCUN droit n'est lu depuis le formulaire : la personne et son
 * périmètre (cours attribués, sections actives, sections administrées) sont recalculés depuis la
 * session à chaque appel, puis revérifiés par la couche métier.
 */
const texte = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const tous = (fd: FormData, k: string) => fd.getAll(k).map(String).filter(Boolean);

async function session() {
  const s = await lireSession();
  if (!s) throw new ErreurMetier("non_autorise");
  return s;
}
async function ens() { return acteurEnseignant(await session()); }
async function etu() { return acteurEtudiant(await session()); }
async function sectionRef() { const s = await session(); return { id: s.utilisateur.id, sections: await sectionsPour(s, "REFERENTIEL") }; }
async function sectionNotes() { const s = await session(); return { id: s.utilisateur.id, sections: await sectionsPour(s, "NOTES") }; }

function rafraichir() { revalidatePath("/[locale]/[espace]", "layout"); }

async function executer(fd: FormData | null, f: () => Promise<unknown>, info?: string): Promise<EtatFormulaire> {
  try {
    const r = await f();
    rafraichir();
    return { ok: true, info, donnees: r && typeof r === "object" ? (r as Record<string, unknown>) : { valeur: r } };
  } catch (e) {
    return versEtat(e, fd ?? undefined);
  }
}

// --------------------------------------------------------------------------- Section : organisation

export async function actionCreerMatiere(sectionId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => org.creerMatiere(await sectionRef(), sectionId, org.schemaMatiere.parse({ intitule: texte(fd, "intitule"), code: texte(fd, "code") })));
}
export async function actionModifierMatiere(id: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => org.modifierMatiere(await sectionRef(), id, { ...org.schemaMatiere.parse({ intitule: texte(fd, "intitule"), code: texte(fd, "code") }), actif: fd.get("actif") === "on" }));
}
export async function actionCreerCours(sectionId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => org.creerCours(await sectionRef(), sectionId, org.schemaCours.parse({ matiereId: texte(fd, "matiereId"), promotionId: texte(fd, "promotionId"), semestre: texte(fd, "semestre"), volumeHoraire: texte(fd, "volumeHoraire") })));
}
export async function actionAttribuer(coursId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => org.attribuerCours(await sectionRef(), coursId, texte(fd, "enseignantId")));
}
export async function actionRetirerAttribution(coursId: string, enseignantId: string, _p: EtatFormulaire) {
  return executer(null, async () => org.retirerAttribution(await sectionRef(), coursId, enseignantId));
}
export async function actionAjouterCreneau(coursId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => org.ajouterCreneau(await sectionRef(), coursId, org.schemaCreneau.parse({ jour: texte(fd, "jour"), heureDebut: texte(fd, "heureDebut"), heureFin: texte(fd, "heureFin"), salle: texte(fd, "salle") })));
}
export async function actionRetirerCreneau(creneauId: string, _p: EtatFormulaire) {
  return executer(null, async () => org.retirerCreneau(await sectionRef(), creneauId));
}

// --------------------------------------------------------------------------- Section : notes

export async function actionDecisionNotes(feuilleId: string, _p: EtatFormulaire, fd: FormData) {
  const choix = texte(fd, "decision");
  return executer(fd, async () => {
    const a = await sectionNotes();
    if (choix === "valider") return notes.validerFeuille(a, feuilleId);
    if (choix === "retourner") return notes.retournerFeuille(a, feuilleId, texte(fd, "motif"));
    if (choix === "accepter_rectif") return notes.deciderRectification(a, feuilleId, true, texte(fd, "motif") || null);
    if (choix === "refuser_rectif") return notes.deciderRectification(a, feuilleId, false, texte(fd, "motif"));
    throw new ErreurMetier("non_autorise");
  }, choix);
}

// --------------------------------------------------------------------------- Enseignant : cours

export async function actionInfosCours(coursId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => cours.modifierInfosCours(await ens(), coursId, cours.schemaInfosCours.parse({ description: texte(fd, "description"), objectifs: texte(fd, "objectifs") })));
}
export async function actionAjouterChapitre(coursId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => cours.ajouterChapitre(await ens(), coursId, cours.schemaChapitre.parse({ titre: texte(fd, "titre"), description: texte(fd, "description") })));
}
export async function actionModifierChapitre(chapitreId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => cours.modifierChapitre(await ens(), chapitreId, cours.schemaChapitre.parse({ titre: texte(fd, "titre"), description: texte(fd, "description") })));
}
export async function actionChapitre(chapitreId: string, _p: EtatFormulaire, fd: FormData) {
  const op = texte(fd, "op");
  return executer(fd, async () => {
    const a = await ens();
    if (op === "haut" || op === "bas") return cours.deplacerChapitre(a, chapitreId, op);
    if (op === "archiver") return cours.archiverChapitre(a, chapitreId);
    throw new ErreurMetier("non_autorise");
  });
}
export async function actionPublierInformation(coursId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => cours.publierInformation(await ens(), coursId, cours.schemaInformation.parse({ titre: texte(fd, "titre"), contenu: texte(fd, "contenu") })));
}
export async function actionRetirerInformation(id: string, _p: EtatFormulaire) {
  return executer(null, async () => cours.retirerInformation(await ens(), id));
}

// --------------------------------------------------------------------------- Enseignant : supports

export async function actionDeposerSupport(_p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => {
    const f = await lireFichierFormulaire(fd.get("fichier"));
    if (!f) throw new ErreurMetier("fichier_requis");
    return { ids: await cours.deposerSupport(await ens(), tous(fd, "coursIds"), cours.schemaSupport.parse({ titre: texte(fd, "titre"), description: texte(fd, "description"), chapitreId: texte(fd, "chapitreId") }), f) };
  });
}
export async function actionModifierSupport(id: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => {
    const a = await ens();
    await cours.modifierSupport(a, id, cours.schemaSupport.parse({ titre: texte(fd, "titre"), description: texte(fd, "description"), chapitreId: texte(fd, "chapitreId") }));
    const f = await lireFichierFormulaire(fd.get("fichier"));
    if (f) await cours.remplacerSupport(a, id, f);
  });
}
export async function actionArchiverSupport(id: string, archiver: boolean, _p: EtatFormulaire) {
  return executer(null, async () => cours.archiverSupport(await ens(), id, archiver), archiver ? "archive" : "restaure");
}

// --------------------------------------------------------------------------- Enseignant : évaluations

function donneesActivite(fd: FormData) {
  return act.schemaActivite.parse({
    type: texte(fd, "type"), coursId: texte(fd, "coursId"), titre: texte(fd, "titre"), description: texte(fd, "description"),
    ouvreLe: texte(fd, "ouvreLe"), fermeLe: texte(fd, "fermeLe"), dureeMinutes: texte(fd, "dureeMinutes"),
    nombreQuestions: texte(fd, "nombreQuestions"), baremeMax: texte(fd, "baremeMax"),
  });
}

export async function actionCreerActivite(locale: string, _p: EtatFormulaire, fd: FormData) {
  let id: string;
  try {
    id = await act.creerActivite(await ens(), donneesActivite(fd));
  } catch (e) {
    return versEtat(e, fd);
  }
  rafraichir();
  redirect(`/${locale}/enseignant/${texte(fd, "type") === "INTERROGATION" ? "interrogations" : "exercices"}/${id}`);
}
export async function actionModifierActivite(id: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => act.modifierActivite(await ens(), id, donneesActivite(fd)));
}

function donneesQuestion(fd: FormData): act.DonneesQuestion {
  const libelles = fd.getAll("choixLibelle").map(String);
  const bons = new Set(fd.getAll("choixCorrect").map(String));
  const type = texte(fd, "qtype");
  return act.schemaQuestion.parse({
    type, enonce: texte(fd, "enonce"), points: texte(fd, "points"), explication: texte(fd, "explication"),
    choix: type === "VRAI_FAUX" ? [{ libelle: "Vrai", correct: texte(fd, "vraiFaux") !== "faux" }] : libelles.map((libelle, i) => ({ libelle, correct: bons.has(String(i)) })),
    acceptees: texte(fd, "acceptees").split(/\r?\n/).map((x) => x.trim()).filter(Boolean),
  });
}

export async function actionAjouterQuestion(activiteId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => act.ajouterQuestion(await ens(), activiteId, donneesQuestion(fd)));
}
export async function actionModifierQuestion(questionId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => act.modifierQuestion(await ens(), questionId, donneesQuestion(fd)));
}
export async function actionQuestion(questionId: string, _p: EtatFormulaire, fd: FormData) {
  const op = texte(fd, "op");
  return executer(fd, async () => {
    const a = await ens();
    if (op === "valider") return act.validerQuestion(a, questionId);
    if (op === "supprimer") return act.supprimerQuestion(a, questionId);
    throw new ErreurMetier("non_autorise");
  }, op);
}
export async function actionEtapeActivite(activiteId: string, _p: EtatFormulaire, fd: FormData) {
  const op = texte(fd, "op");
  return executer(fd, async () => {
    const a = await ens();
    if (op === "publier") return act.publierActivite(a, activiteId);
    if (op === "cloturer") return act.cloturerActivite(a, activiteId);
    if (op === "resultats") return act.publierResultats(a, activiteId);
    throw new ErreurMetier("non_autorise");
  }, op);
}
export async function actionProposerIA(activiteId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => {
    const f = await lireFichierFormulaire(fd.get("pdf"));
    if (!f) throw new ErreurMetier("fichier_requis");
    return { nombre: await proposerQuestions(await ens(), activiteId, f, { nombre: Number(texte(fd, "nombre")), types: tous(fd, "types"), consigne: texte(fd, "consigne").slice(0, 500) || null }) };
  });
}

export async function actionCorriger(tentativeId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => {
    const points: Record<string, string> = {};
    const observations: Record<string, string> = {};
    for (const [k, v] of fd.entries()) {
      if (k.startsWith("pts:")) points[k.slice(4)] = String(v).replace(",", ".").trim();
      if (k.startsWith("obs:")) observations[k.slice(4)] = String(v);
    }
    return act.corrigerTentative(await ens(), tentativeId, act.schemaCorrection.parse({ points, observations, observation: texte(fd, "observation") }));
  });
}

// --------------------------------------------------------------------------- Enseignant : notes

export async function actionCreerFeuille(locale: string, _p: EtatFormulaire, fd: FormData) {
  let id: string;
  try {
    id = await notes.creerFeuille(await ens(), notes.schemaFeuille.parse({ coursId: texte(fd, "coursId"), libelleEvaluation: texte(fd, "libelleEvaluation"), baremeMax: texte(fd, "baremeMax").replace(",", "."), activiteId: texte(fd, "activiteId") }));
  } catch (e) {
    return versEtat(e, fd);
  }
  rafraichir();
  redirect(`/${locale}/enseignant/notes/${id}`);
}
export async function actionSaisirNotes(feuilleId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => {
    const saisies: { etudiantId: string; brut: string; observation?: string }[] = [];
    for (const [k, v] of fd.entries()) if (k.startsWith("note:")) saisies.push({ etudiantId: k.slice(5), brut: String(v), observation: texte(fd, `obs:${k.slice(5)}`) });
    const r = await notes.saisirNotes(await ens(), feuilleId, saisies, texte(fd, "motif") || null);
    if (r.erreurs.length) return { erreurs: r.erreurs.length, lignes: r.erreurs.join(",") };
    return { enregistrees: r.enregistrees };
  });
}
export async function actionImporterNotes(feuilleId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => notes.importerNotes(await ens(), feuilleId, texte(fd, "import"), texte(fd, "motif") || null));
}
export async function actionEtapeFeuille(feuilleId: string, _p: EtatFormulaire, fd: FormData) {
  const op = texte(fd, "op");
  return executer(fd, async () => {
    const a = await ens();
    if (op === "soumettre") return notes.soumettreFeuille(a, feuilleId);
    if (op === "rectifier") return notes.demanderRectification(a, feuilleId, texte(fd, "motif"));
    throw new ErreurMetier("non_autorise");
  }, op);
}

// --------------------------------------------------------------------------- Étudiant

export async function actionDemarrer(locale: string, activiteId: string) {
  await act.demarrerTentative(await etu(), activiteId);
  redirect(`/${locale}/etudiant/activites/${activiteId}?passer=1`);
}
export async function actionSoumettreCopie(activiteId: string, _p: EtatFormulaire, fd: FormData) {
  return executer(null, async () => {
    const reponses: Record<string, string> = {};
    for (const [k, v] of fd.entries()) {
      if (!k.startsWith("q:")) continue;
      const id = k.slice(2);
      reponses[id] = reponses[id] ? `${reponses[id]},${String(v)}` : String(v);
    }
    return act.soumettreTentative(await etu(), activiteId, reponses);
  });
}

// --------------------------------------------------------------------------- Profil et paramètres

export async function actionProfil(_p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => {
    const s = await session();
    await profil.modifierProfil(s.utilisateur.id, profil.schemaProfil.parse({ telephone: texte(fd, "telephone"), langue: texte(fd, "langue") }));
  });
}
export async function actionPreferences(_p: EtatFormulaire, fd: FormData) {
  return executer(fd, async () => profil.modifierPreferences((await session()).utilisateur.id, tous(fd, "categories")));
}
/** Changement du mot de passe : les autres sessions sont fermées, la session courante est rouverte. */
export async function actionChangerMotDePasse(_p: EtatFormulaire, fd: FormData) {
  try {
    const s = await session();
    await profil.changerMotDePasse(s.utilisateur.id, texte(fd, "actuel"), texte(fd, "nouveau"), texte(fd, "confirmation"));
    await ouvrirSession(s.utilisateur.id);
    return { ok: true };
  } catch (e) {
    return versEtat(e);
  }
}
