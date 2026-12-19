import { getTranslations } from "next-intl/server";
import { actionCreerPublication } from "@/app/actions/publications";
import { FormPublication } from "@/components/publications/FormulairesPublication";
import { ListePublications } from "@/components/publications/ListePublications";
import { EnTete } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { db } from "@/lib/db";
import { publicationsDeSection } from "@/lib/publications/lecture";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/publications">) {
  const { locale, session } = await pageEspace(params, ["section"] as const);
  const [t, tn, lignes, promotions] = await Promise.all([
    getTranslations("publications"), getTranslations("navItems"), publicationsDeSection(session.gerees),
    db.promotion.findMany({ where: { sectionId: { in: session.gerees }, actif: true }, orderBy: { ordre: "asc" }, select: { id: true, libelle: true } }),
  ]);
  return (
    <>
      <EnTete titre={tn("sectionAnnouncements")} sousTitre={t("sectionNote")} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 18, alignItems: "start" }}>
        <ListePublications lignes={lignes} base="/section/publications" locale={locale} />
        <div className="card"><div className="card__head"><div className="card__title">{t("nouvelle")}</div></div><div className="card__body">
          <FormPublication action={actionCreerPublication} espace="section" sections={[]} promotions={promotions} />
        </div></div>
      </div>
    </>
  );
}
