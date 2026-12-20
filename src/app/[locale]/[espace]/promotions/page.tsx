import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/pedagogie/Vues";
import { EnTete } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { sectionsPour } from "@/lib/pedagogie/acces";
import { organisationSection } from "@/lib/pedagogie/organisation";

/** Promotions officielles de la section (L1 à M2) : effectifs et nombre de cours. */
export default async function Page({ params }: PageProps<"/[locale]/[espace]/promotions">) {
  const { session } = await pageEspace(params, ["section"] as const, "REFERENTIEL");
  const t = await getTranslations("peda");
  const o = await organisationSection(await sectionsPour(session, "REFERENTIEL"));
  return (
    <>
      <EnTete titre={t("promotions.titre")} sousTitre={t("promotions.intro")} />
      <div className="card table-wrap"><table className="table">
        <thead><tr><th>{t("colonnes.promotion")}</th><th>{t("colonnes.section")}</th><th>{t("colonnes.etudiants")}</th><th>{t("colonnes.cours")}</th><th>{t("colonnes.statut")}</th></tr></thead>
        <tbody>{o.promotions.map((p) => <tr key={p.id}><td><strong>{p.libelle}</strong></td><td>{p.section.nom}</td><td>{p._count.etudiants}</td><td>{p._count.cours}</td><td><Badge ton={p.actif ? "success" : "neutral"}>{p.actif ? t("matieres.active") : t("matieres.inactive")}</Badge></td></tr>)}</tbody>
      </table></div>
    </>
  );
}
