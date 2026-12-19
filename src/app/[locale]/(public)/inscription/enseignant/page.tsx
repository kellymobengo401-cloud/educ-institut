import { getTranslations, setRequestLocale } from "next-intl/server";
import { actionInscription } from "@/app/actions/public";
import { FormInscriptionEnseignant } from "@/components/comptes/FormulairesPublics";
import { PageCompte } from "@/components/comptes/PageCompte";
import { sectionsOuvertes } from "@/lib/comptes/referentiel";

export async function generateMetadata() {
  const t = await getTranslations("pages");
  return { title: t("signupTeacher") };
}

export default async function Page({ params }: PageProps<"/[locale]/inscription/enseignant">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tp, sections] = await Promise.all([getTranslations("compte.inscription"), getTranslations("pages"), sectionsOuvertes()]);
  return (
    <PageCompte titre={tp("signupTeacher")} intro={t("introEnseignant")} etapes>
      <FormInscriptionEnseignant action={actionInscription.bind(null, locale)} sections={sections} />
    </PageCompte>
  );
}
