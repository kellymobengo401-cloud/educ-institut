import { getTranslations } from "next-intl/server";
import { libelleCours } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import type { SessionLue } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { acteurEnseignant } from "@/lib/pedagogie/acces";
import { noteSurBareme } from "@/lib/pedagogie/activites";
import { coursEnseignant, etudiantsDuCours } from "@/lib/pedagogie/lecture";

/**
 * Étudiants des cours de l'enseignant : nom, matricule, section, promotion et résultats aux évaluations
 * de SES cours. Aucune donnée privée ou administrative (e-mail, téléphone, bordereaux…) n'est lue.
 */
export async function ListeEtudiantsEnseignant({ session, cours: choisi }: { session: SessionLue; cours: string }) {
  const t = await getTranslations("peda");
  const cours = await coursEnseignant(acteurEnseignant(session));
  if (!cours.length) return <><EnTete titre={t("etudiants.titre")} /><Vide texte={t("cours.aucunAttribue")} /></>;
  const c = cours.find((x) => x.id === choisi) ?? cours[0];
  const [etudiants, activites, feuilles] = await Promise.all([
    etudiantsDuCours(c),
    db.activite.findMany({ where: { coursId: c.id, statut: { not: "BROUILLON" } }, include: { questions: { select: { points: true } }, tentatives: { where: { soumiseLe: { not: null } } } }, orderBy: { creeLe: "asc" } }),
    db.feuilleNotes.findMany({ where: { coursId: c.id }, include: { notes: true }, orderBy: { creeLe: "asc" } }),
  ]);
  return (
    <>
      <EnTete titre={t("etudiants.titre")} sousTitre={t("etudiants.intro")} />
      <div className="chips" style={{ marginBottom: 16 }}>
        {cours.map((x) => <Link key={x.id} className={`chip${x.id === c.id ? " is-active" : ""}`} href={`/enseignant/etudiants?cours=${x.id}`}>{libelleCours(x)} ({x.effectif})</Link>)}
      </div>
      {etudiants.length === 0 ? <Vide texte={t("etudiants.aucun")} /> : (
        <div className="card table-wrap"><table className="table">
          <thead><tr><th>{t("colonnes.nom")}</th><th>{t("colonnes.matricule")}</th><th>{t("colonnes.section")}</th><th>{t("colonnes.promotion")}</th>
            {activites.map((a) => <th key={a.id} title={a.titre}>{a.titre.slice(0, 18)}</th>)}{feuilles.map((f) => <th key={f.id} title={f.libelleEvaluation}>{f.libelleEvaluation.slice(0, 18)} /{String(f.baremeMax)}</th>)}</tr></thead>
          <tbody>{etudiants.map((e) => (
            <tr key={e.utilisateurId}>
              <td><strong>{e.utilisateur.nom} {e.utilisateur.postnom ?? ""} {e.utilisateur.prenom}</strong></td><td>{e.matricule ?? "—"}</td><td>{c.section.nom}</td><td>{c.promotion.libelle}</td>
              {activites.map((a) => {
                const tt = a.tentatives.find((x) => x.etudiantId === e.utilisateurId);
                return <td key={a.id}>{!tt ? "—" : tt.scoreFinal === null ? t("corrections.aCorrigerBadge") : noteSurBareme(Number(tt.scoreFinal), a.questions, a.baremeMax)}</td>;
              })}
              {feuilles.map((f) => { const n = f.notes.find((x) => x.etudiantId === e.utilisateurId); return <td key={f.id}>{!n ? "—" : n.valeur === null ? t("notes.absent") : String(n.valeur)}</td>; })}
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
