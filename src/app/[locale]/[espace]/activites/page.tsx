import { getTranslations } from "next-intl/server";
import { Badge, tonActivite } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { dateHeure } from "@/lib/format";
import { acteurEtudiant } from "@/lib/pedagogie/acces";
import { etatActivite, noteSurBareme } from "@/lib/pedagogie/activites";
import { activitesEtudiant } from "@/lib/pedagogie/lecture";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/activites">) {
  const { session, locale } = await pageEspace(params, ["etudiant"] as const);
  const t = await getTranslations("peda");
  const acts = await activitesEtudiant(await acteurEtudiant(session));
  return (
    <>
      <EnTete titre={t("passage.titre")} sousTitre={t("passage.intro")} />
      {acts.length === 0 ? <Vide texte={t("passage.aucune")} /> : (
        <div className="card table-wrap"><table className="table table--stack">
          <thead><tr><th>{t("colonnes.evaluation")}</th><th>{t("colonnes.cours")}</th><th>{t("colonnes.periode")}</th><th>{t("colonnes.maCopie")}</th><th>{t("colonnes.resultat")}</th><th /></tr></thead>
          <tbody>{acts.map((a) => {
            const etat = etatActivite(a);
            const tent = a.tentatives[0];
            const bareme = a.baremeMax ? Number(a.baremeMax) : a.questions.reduce((n, q) => n + Number(q.points), 0);
            const resultat = a.resultatsPubliesLe && tent?.scoreFinal !== null && tent?.scoreFinal !== undefined ? `${noteSurBareme(Number(tent.scoreFinal), a.questions, a.baremeMax)} / ${bareme}` : null;
            return (
              <tr key={a.id}>
                <td data-label={t("colonnes.evaluation")}><strong>{a.titre}</strong><br /><span className="muted">{t(`activites.types.${a.type}`)}{a.dureeMinutes ? ` · ${t("passage.duree", { n: a.dureeMinutes })}` : ""}</span></td>
                <td data-label={t("colonnes.cours")}>{a.cours.matiere.intitule}</td>
                <td data-label={t("colonnes.periode")}>{a.fermeLe ? t("activites.clotureLe", { date: dateHeure(a.fermeLe, locale) }) : t("activites.sansCloture")}<br /><Badge ton={tonActivite(etat)}>{t(`activites.etats.${etat}`)}</Badge></td>
                <td data-label={t("colonnes.maCopie")}>{tent?.soumiseLe ? <Badge ton="success">{t("passage.remise")}</Badge> : tent ? <Badge ton="warning">{t("passage.enCours")}</Badge> : <span className="muted">—</span>}</td>
                <td data-label={t("colonnes.resultat")}>{resultat ?? (tent?.soumiseLe ? <span className="muted">{t("passage.resultatAttente")}</span> : "—")}</td>
                <td><Link className="btn btn--outline btn--sm" href={`/etudiant/activites/${a.id}`}>{t("communs.ouvrir")}</Link></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </>
  );
}
