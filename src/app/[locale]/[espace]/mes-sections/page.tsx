import { getTranslations } from "next-intl/server";
import { Badge, Carte } from "@/components/pedagogie/Vues";
import { EnTete } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { dateCourte, tonStatut } from "@/lib/format";
import { acteurEnseignant } from "@/lib/pedagogie/acces";
import { sectionsEnseignant } from "@/lib/pedagogie/lecture";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/mes-sections">) {
  const { session, locale } = await pageEspace(params, ["enseignant"] as const);
  const t = await getTranslations("peda");
  const g = await getTranslations("gestion");
  const sections = await sectionsEnseignant(session.utilisateur.id, acteurEnseignant(session));
  return (
    <>
      <EnTete titre={t("sections.titre")} sousTitre={t("sections.intro")} />
      {sections.map((r) => (
        <Carte key={r.id} titre={r.section.nom} sousTitre={`${t("sections.activeLe")} : ${dateCourte(r.valideDepuis, locale)} · ${t("sections.expireLe")} : ${dateCourte(r.valideJusquau, locale)}`}
          actions={<>{r.actif ? <Badge ton="success">{t("sections.accesOuvert")}</Badge> : <Badge ton={tonStatut(r.statut)}>{g(`statuts.${r.statut}`)}</Badge>}{r.actif && <Link className="btn btn--outline btn--sm" href={`/enseignant/cours?section=${r.sectionId}`}>{t("sections.voirCours")}</Link>}</>}>
          {!r.actif ? (
            <p className="muted" style={{ margin: 0 }}>{r.statut === "EXPIRE" || (r.valideJusquau && r.valideJusquau < new Date()) ? <>{t("sections.expire")} <Link href="/enseignant/renouvellement">{t("sections.renouveler")}</Link></> : t("sections.enAttente")}</p>
          ) : r.promotions.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("sections.aucunCours")}</p> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>{t("colonnes.promotion")}</th><th>{t("colonnes.cours")}</th><th>{t("colonnes.etudiants")}</th></tr></thead>
              <tbody>{r.promotions.map((p) => <tr key={p.id}><td><strong>{p.libelle}</strong></td><td>{p.cours.join(", ")}</td><td>{p.effectif}</td></tr>)}</tbody>
            </table></div>
          )}
        </Carte>
      ))}
    </>
  );
}
