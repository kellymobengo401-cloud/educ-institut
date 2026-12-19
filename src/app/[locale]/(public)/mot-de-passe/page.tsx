import { cookies } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { actionMotDePasse } from "@/app/actions/public";
import { Alerte } from "@/components/comptes/Formulaire";
import { FormMotDePasse } from "@/components/comptes/FormulairesPublics";
import { PageCompte } from "@/components/comptes/PageCompte";
import { Link } from "@/i18n/navigation";
import { lireJetonMotDePasse } from "@/lib/comptes/activation";

export async function generateMetadata() {
  const t = await getTranslations("pages");
  return { title: t("password") };
}

export default async function Page({ params }: PageProps<"/[locale]/mot-de-passe">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tp] = await Promise.all([getTranslations("compte"), getTranslations("pages")]);
  const jeton = (await cookies()).get("educ_mdp")?.value;
  const info = jeton ? await lireJetonMotDePasse(jeton) : null;
  if (!info) {
    return (
      <PageCompte titre={tp("password")}>
        <Alerte type="warning">{t("motDePasse.lienInvalide")}</Alerte>
        <p style={{ marginTop: 16 }}><Link className="btn btn--outline" href="/activer">{tp("activate")}</Link></p>
      </PageCompte>
    );
  }
  return (
    <PageCompte titre={tp("password")} intro={t(info.temporaire ? "motDePasse.introTemporaire" : info.aDejaUnMotDePasse ? "motDePasse.introRenouvellement" : "motDePasse.intro", { prenom: info.prenom })}>
      <FormMotDePasse action={actionMotDePasse.bind(null, locale)} renouvellement={info.aDejaUnMotDePasse} />
    </PageCompte>
  );
}
