import { getTranslations } from "next-intl/server";
import { ListePublications } from "@/components/publications/ListePublications";
import { EnTete } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { fileExamen } from "@/lib/publications/lecture";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/validations">) {
  const { locale } = await pageEspace(params, ["secretariat"] as const);
  const [t, tn, { aExaminer, traitees }] = await Promise.all([getTranslations("publications"), getTranslations("navItems"), fileExamen()]);
  return (
    <>
      <EnTete titre={tn("publicationsReview")} sousTitre={t("approbationNote")} />
      <h2 style={{ fontSize: 17, margin: "4px 0 10px" }}>{t("aExaminer")}</h2>
      <ListePublications lignes={aExaminer} base="/secretariat/validations" locale={locale} />
      <h2 style={{ fontSize: 17, margin: "24px 0 10px" }}>{t("traitees")}</h2>
      <ListePublications lignes={traitees} base="/secretariat/validations" locale={locale} />
    </>
  );
}
