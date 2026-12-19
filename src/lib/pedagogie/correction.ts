/**
 * Correction automatique (fonctions pures, testées) :
 * - CHOIX_UNIQUE / VRAI_FAUX : tous les points si le choix est le bon, sinon 0 ;
 * - QCM (choix multiples) : tous les points si l'ensemble coché est EXACTEMENT l'ensemble des
 *   bonnes réponses, sinon 0 (règle simple et annoncée aux étudiants) ;
 * - COURTE : tous les points si la réponse correspond à une réponse acceptée (casse et accents
 *   ignorés sauf indication contraire, espaces multiples ignorés) ;
 * - DEVELOPPEE / MANUELLE : correction manuelle par l'enseignant (null = à corriger).
 */
export type TypeQ = "QCM" | "CHOIX_UNIQUE" | "VRAI_FAUX" | "COURTE" | "DEVELOPPEE" | "MANUELLE";

export interface QuestionCorrigeable {
  type: TypeQ;
  points: number;
  choix: { id: string; correct: boolean }[];
  reponsesAcceptees: { valeur: string; sensibleCasse: boolean; sensibleAccents: boolean }[];
}

export function estObjective(t: TypeQ) {
  return t === "QCM" || t === "CHOIX_UNIQUE" || t === "VRAI_FAUX" || t === "COURTE";
}

function normaliser(s: string, casse: boolean, accents: boolean) {
  let x = s.trim().replace(/\s+/g, " ");
  if (!accents) x = x.normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (!casse) x = x.toLowerCase();
  return x;
}

/** Contenu enregistré : identifiants de choix séparés par des virgules, ou texte libre. */
export function choixDe(contenu: string): string[] {
  return contenu.split(",").map((x) => x.trim()).filter(Boolean);
}

/** Points obtenus, ou null quand la question demande une correction manuelle. */
export function corrigerQuestion(q: QuestionCorrigeable, contenu: string): number | null {
  if (!estObjective(q.type)) return null;
  if (q.type === "COURTE") {
    if (!contenu.trim()) return 0;
    const ok = q.reponsesAcceptees.some((r) => normaliser(r.valeur, r.sensibleCasse, r.sensibleAccents) === normaliser(contenu, r.sensibleCasse, r.sensibleAccents));
    return ok ? q.points : 0;
  }
  const coches = new Set(choixDe(contenu));
  const bons = new Set(q.choix.filter((c) => c.correct).map((c) => c.id));
  if (q.type !== "QCM" && coches.size !== 1) return 0;
  if (coches.size !== bons.size) return 0;
  for (const c of coches) if (!bons.has(c)) return 0;
  return q.points;
}

/** Ramène un score sur le barème de l'évaluation (arrondi au centième). */
export function surBareme(score: number, totalPoints: number, baremeMax: number | null): number {
  if (!baremeMax || totalPoints <= 0) return Math.round(score * 100) / 100;
  return Math.round((score / totalPoints) * baremeMax * 100) / 100;
}

/** Contrôle d'une question avant publication : renvoie un code d'erreur ou null. */
export function questionIncomplete(q: { type: TypeQ; enonce: string; points: number; choix: { correct: boolean }[]; reponsesAcceptees: unknown[] }): string | null {
  if (!q.enonce.trim()) return "question_enonce";
  if (!(q.points > 0)) return "question_points";
  if (q.type === "QCM" || q.type === "CHOIX_UNIQUE" || q.type === "VRAI_FAUX") {
    if (q.choix.length < 2) return "question_choix";
    const bons = q.choix.filter((c) => c.correct).length;
    if (bons < 1) return "question_bonne_reponse";
    if (q.type !== "QCM" && bons !== 1) return "question_une_reponse";
  }
  if (q.type === "COURTE" && q.reponsesAcceptees.length < 1) return "question_reponse_acceptee";
  return null;
}
