import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { actionConnexion } from "@/app/actions/public";
import { FormConnexion } from "@/components/comptes/FormulairesPublics";
import { AuthHeader } from "@/components/layout/AuthHeader";
import { Link } from "@/i18n/navigation";
import { destination, lireSession } from "@/lib/auth/session";

export async function generateMetadata() {
  const t = await getTranslations("pages");
  return { title: t("login") };
}

export default async function Page({ params }: PageProps<"/[locale]/connexion">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const s = await lireSession();
  if (s?.acces.espace) redirect(`/${locale}${destination(s)}`);
  const t = await getTranslations("compte.connexion");
  return (
    <>
      <AuthHeader />
      <main className="login-wrap">
        <div className="login-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/accueil-etudiante.jpg" alt="" />
          <div className="login-media__text"><h2>{t("mediaTitre")}</h2><p>{t("mediaTexte")}</p></div>
        </div>
        <div className="login-panel">
          <div className="login-box">
            <h1>{t("titre")}</h1>
            <p>{t("intro")}</p>
            <FormConnexion action={actionConnexion.bind(null, locale)} />
            <div style={{ marginTop: 20, display: "grid", gap: 8, fontSize: 14, color: "var(--text-2)", textAlign: "center" }}>
              <span><Link href="/mot-de-passe-oublie">{t("oublie")}</Link></span>
              <span>{t("pasDeCompte")} <Link href="/profils">{t("creer")}</Link></span>
              <span>{t("codeRecu")} <Link href="/activer">{t("activer")}</Link></span>
              <span><Link href="/suivre-ma-demande">{t("suivre")}</Link></span>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
