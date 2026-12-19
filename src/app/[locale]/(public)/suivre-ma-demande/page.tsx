import { getTranslations, setRequestLocale } from "next-intl/server";
import { actionSuivi } from "@/app/actions/public";
import { FormSuivi } from "@/components/comptes/FormulairesPublics";
import { PageCompte } from "@/components/comptes/PageCompte";

export async function generateMetadata() {
  const t = await getTranslations("pages");
  return { title: t("track") };
}

export default async function Page({ params }: PageProps<"/[locale]/suivre-ma-demande">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tp] = await Promise.all([getTranslations("compte.suivi"), getTranslations("pages")]);
  return (
    <PageCompte titre={tp("track")} intro={t("intro")}>
      <FormSuivi action={actionSuivi} locale={locale} />
    </PageCompte>
  );
}
