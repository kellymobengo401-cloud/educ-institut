import { getTranslations, setRequestLocale } from "next-intl/server";
import { actionNouveauCode, actionVerifierCode } from "@/app/actions/public";
import { FormActiver } from "@/components/comptes/FormulairesPublics";
import { PageCompte } from "@/components/comptes/PageCompte";

export async function generateMetadata() {
  const t = await getTranslations("pages");
  return { title: t("activate") };
}

export default async function Page({ params }: PageProps<"/[locale]/activer">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tp] = await Promise.all([getTranslations("compte.activer"), getTranslations("pages")]);
  return (
    <PageCompte titre={tp("activate")} intro={t("intro")}>
      <FormActiver verifier={actionVerifierCode.bind(null, locale)} nouveau={actionNouveauCode} />
    </PageCompte>
  );
}
