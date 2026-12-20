import { getTranslations, setRequestLocale } from "next-intl/server";
import { actionDemanderReinitialisation, actionReinitialiser } from "@/app/actions/public";
import { Alerte } from "@/components/comptes/Formulaire";
import { FormMotDePasse, FormMotDePasseOublie } from "@/components/comptes/FormulairesPublics";
import { PageCompte } from "@/components/comptes/PageCompte";
import { Link } from "@/i18n/navigation";
import { lireJetonReinitialisation } from "@/lib/comptes/activation";

export async function generateMetadata() {
  const t = await getTranslations("pages");
  return { title: t("forgotten") };
}

/**
 * « Mot de passe oublié » : sans lien, demande d'un lien par e-mail ; avec un lien valable
 * (?jeton=…, 30 minutes, usage unique), choix du nouveau mot de passe.
 */
export default async function Page({ params, searchParams }: PageProps<"/[locale]/mot-de-passe-oublie">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tp] = await Promise.all([getTranslations("compte.oublie"), getTranslations("pages")]);
  const brut = (await searchParams).jeton;
  const jeton = typeof brut === "string" ? brut : "";
  const info = jeton ? await lireJetonReinitialisation(jeton) : null;
  if (info) {
    return (
      <PageCompte titre={tp("forgotten")} intro={t("introNouveau", { prenom: info.prenom })}>
        <FormMotDePasse action={actionReinitialiser.bind(null, locale, jeton)} bouton={t("enregistrer")} />
      </PageCompte>
    );
  }
  return (
    <PageCompte titre={tp("forgotten")} intro={t("intro")}>
      {jeton && <div style={{ marginBottom: 16 }}><Alerte type="warning">{t("lienInvalide")}</Alerte></div>}
      <FormMotDePasseOublie action={actionDemanderReinitialisation} />
      <p style={{ marginTop: 16, fontSize: 14 }}><Link href="/connexion">{tp("login")}</Link></p>
    </PageCompte>
  );
}
