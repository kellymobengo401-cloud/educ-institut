import { getTranslations } from "next-intl/server";
import { Carte } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { acteurEtudiant } from "@/lib/pedagogie/acces";
import { noteSurBareme } from "@/lib/pedagogie/activites";
import { activitesEtudiant, coursEtudiant } from "@/lib/pedagogie/lecture";
import { notesOfficielles } from "@/lib/pedagogie/notes";

/** Progression : calculée uniquement à partir des notes VALIDÉES et des résultats PUBLIÉS (rien d'estimé). */
export default async function Page({ params }: PageProps<"/[locale]/[espace]/progression">) {
  const { session } = await pageEspace(params, ["etudiant"] as const);
  const t = await getTranslations("peda");
  const e = await acteurEtudiant(session);
  const [cours, notes, acts] = await Promise.all([coursEtudiant(e), notesOfficielles(e), activitesEtudiant(e)]);
  if (!cours.length) return <><EnTete titre={t("progression.titre")} /><Vide texte={t("cours.aucunEtudiant")} /></>;
  return (
    <>
      <EnTete titre={t("progression.titre")} sousTitre={t("progression.intro")} />
      <Carte titre={t("progression.parCours")}>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{t("colonnes.cours")}</th><th>{t("progression.evaluationsRemises")}</th><th>{t("progression.moyenneResultats")}</th><th>{t("progression.moyenneOfficielle")}</th></tr></thead>
          <tbody>{cours.map((c) => {
            const a = acts.filter((x) => x.coursId === c.id);
            const remises = a.filter((x) => x.tentatives[0]?.soumiseLe).length;
            const res = a.filter((x) => x.resultatsPubliesLe && x.tentatives[0]?.scoreFinal !== null && x.tentatives[0]?.scoreFinal !== undefined).map((x) => {
              const b = x.baremeMax ? Number(x.baremeMax) : x.questions.reduce((n, q) => n + Number(q.points), 0);
              return (noteSurBareme(Number(x.tentatives[0].scoreFinal), x.questions, x.baremeMax) / (b || 1)) * 20;
            });
            const off = notes.filter((n) => n.feuille.coursId === c.id && n.valeurValidee !== null).map((n) => (Number(n.valeurValidee) / Number(n.feuille.baremeMax)) * 20);
            const moy = (v: number[]) => (v.length ? `${Math.round((v.reduce((x, y) => x + y, 0) / v.length) * 100) / 100} / 20` : "—");
            return <tr key={c.id}><td><strong>{c.matiere.intitule}</strong> <span className="muted">S{c.semestre}</span></td><td>{remises} / {a.length}</td><td>{moy(res)}</td><td>{moy(off)}</td></tr>;
          })}</tbody>
        </table></div>
        <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>{t("progression.note")}</p>
      </Carte>
    </>
  );
}
