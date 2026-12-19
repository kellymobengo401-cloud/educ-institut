import { getTranslations, setRequestLocale } from "next-intl/server";
import { actionActiverCompte, actionNouveauLien } from "@/app/actions/public";
import { Alerte } from "@/components/comptes/Formulaire";
import { FormActivation, FormNouveauLien } from "@/components/comptes/FormulairesPublics";
import { PageCompte } from "@/components/comptes/PageCompte";
import { lireLienActivation } from "@/lib/comptes/activation";

export async function generateMetadata() {
  const t = await getTranslations("pages");
  return { title: t("activate") };
}

/**
 * Activation du compte depuis le bouton « ACTIVER MON COMPTE » de l'e-mail (?jeton=…).
 * Sans lien valable : formulaire pour recevoir un nouveau lien à l'adresse de la demande.
 */
export default async function Page({ params, searchParams }: PageProps<"/[locale]/activer">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tp] = await Promise.all([getTranslations("compte.activer"), getTranslations("pages")]);
  const brut = (await searchParams).jeton;
  const jeton = typeof brut === "string" ? brut : "";
  const info = jeton ? await lireLienActivation(jeton) : null;

  if (info) {
    return (
      <PageCompte titre={tp("activate")} intro={t("intro", { prenom: info.prenom })}>
        <FormActivation action={actionActiverCompte.bind(null, locale, jeton)} />
      </PageCompte>
    );
  }
  return (
    <PageCompte titre={tp("activate")} intro={t("introNouveauLien")}>
      {jeton && <div style={{ marginBottom: 16 }}><Alerte type="warning">{t("lienInvalide")}</Alerte></div>}
      <FormNouveauLien action={actionNouveauLien} />
    </PageCompte>
  );
}
