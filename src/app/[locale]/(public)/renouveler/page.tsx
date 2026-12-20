import { getTranslations, setRequestLocale } from "next-intl/server";
import { actionDeconnexion } from "@/app/actions/public";
import { BlocRenouvellement } from "@/components/comptes/BlocRenouvellement";
import { Alerte } from "@/components/comptes/Formulaire";
import { PageCompte } from "@/components/comptes/PageCompte";
import { Link } from "@/i18n/navigation";
import { lireSession } from "@/lib/auth/session";

export async function generateMetadata() {
  const t = await getTranslations("pages");
  return { title: t("renew") };
}

/** Accessible même quand l'accès est expiré : le compte reste connecté, sans espace ouvert. */
export default async function Page({ params }: PageProps<"/[locale]/renouveler">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tp, tc] = await Promise.all([getTranslations("compte.renouveler"), getTranslations("pages"), getTranslations("shell")]);
  const s = await lireSession();
  if (!s) {
    return (
      <PageCompte titre={tp("renew")}>
        <Alerte type="info">{t("connexionRequise")}</Alerte>
        <p style={{ marginTop: 16 }}><Link className="btn btn--primary" href="/connexion">{tp("login")}</Link></p>
      </PageCompte>
    );
  }
  // Un délégué dont le responsable a retiré tous les droits n'a rien à « renouveler » : message dédié.
  if (s.utilisateur.role === "SECTION_DELEGUE" && !s.acces.espace) {
    return (
      <PageCompte titre={tp("renew")}>
        <Alerte type="warning">{t("delegueRetire")}</Alerte>
        <form action={actionDeconnexion.bind(null, locale)} style={{ marginTop: 20 }}>
          <button className="btn btn--ghost" type="submit">{tc("logout")}</button>
        </form>
      </PageCompte>
    );
  }
  return (
    <PageCompte titre={tp("renew")} intro={t("intro")} large>
      {!s.acces.espace && <div style={{ marginBottom: 16 }}><Alerte type="warning">{t("aucunEspace")}</Alerte></div>}
      <BlocRenouvellement session={s} locale={locale} />
      <form action={actionDeconnexion.bind(null, locale)} style={{ marginTop: 20 }}>
        <button className="btn btn--ghost" type="submit">{tc("logout")}</button>
      </form>
    </PageCompte>
  );
}
