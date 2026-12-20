import { getTranslations } from "next-intl/server";
import { actionRenvoyer } from "@/app/actions/gestion";
import { FormRenvoi } from "@/components/comptes/FormulairesGestion";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { envoisEnEchec } from "@/lib/comptes/vues";
import { dateHeure } from "@/lib/format";

/** E-mails non remis : ceux des sections administrées (Section) ou des comptes de gestion (Secrétariat). */
export default async function Page({ params }: PageProps<"/[locale]/[espace]/envois">) {
  const { locale, espace, session } = await pageEspace(params, ["section", "secretariat"] as const, "COMPTES");
  const [t, tn, lignes] = await Promise.all([getTranslations("gestion"), getTranslations("navItems"), envoisEnEchec(espace === "section" ? session.gerees : "gestion")]);
  return (
    <>
      <EnTete titre={tn("emailFailures")} sousTitre={t("envois.intro")} />
      {lignes.length === 0 ? <Vide texte={t("listes.aucunEnvoi")} /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>{t("colonnes.nom")}</th><th>{t("colonnes.modele")}</th><th>{t("colonnes.erreur")}</th><th>{t("colonnes.date")}</th><th>{t("colonnes.action")}</th></tr></thead>
            <tbody>
              {lignes.map((e) => (
                <tr key={e.id}>
                  <td><strong>{e.nomDestinataire}</strong><br /><span className="muted" style={{ fontSize: 12.5 }}>{e.destinataire}</span></td>
                  <td>{e.modele}</td>
                  <td className="muted" style={{ fontSize: 13 }}>{e.derniereErreur ?? "—"}</td>
                  <td>{dateHeure(e.echecLe ?? e.creeLe, locale)}</td>
                  <td>{e.modele === "ACTIVATION" ? <FormRenvoi action={actionRenvoyer.bind(null, e.id)} /> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
