import { getTranslations } from "next-intl/server";
import { actionCreerResponsable } from "@/app/actions/gestion";
import { FormResponsable } from "@/components/comptes/FormulairesGestion";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { nomComplet } from "@/lib/comptes/commun";
import { sectionsOuvertes } from "@/lib/comptes/referentiel";
import { listeResponsables } from "@/lib/comptes/vues";
import { dateCourte, tonStatut } from "@/lib/format";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/responsables">) {
  const { locale } = await pageEspace(params, ["secretariat"] as const);
  const [t, tn, lignes, sections] = await Promise.all([getTranslations("gestion"), getTranslations("navItems"), listeResponsables(), sectionsOuvertes()]);
  return (
    <>
      <EnTete titre={tn("sectionAdmins")} sousTitre={t("responsables.intro")} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 18, alignItems: "start" }}>
        {lignes.length === 0 ? <Vide texte={t("responsables.aucun")} /> : (
          <div className="card table-wrap">
            <table className="table">
              <thead><tr><th>{t("colonnes.nom")}</th><th>{t("colonnes.section")}</th><th>{t("colonnes.activeLe")}</th><th>{t("colonnes.statut")}</th></tr></thead>
              <tbody>
                {lignes.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{nomComplet(r.utilisateur)}</strong><br /><span className="muted" style={{ fontSize: 12.5 }}>{r.utilisateur.email}</span></td>
                    <td>{r.section.nom}</td><td>{dateCourte(r.utilisateur.activeLe, locale)}</td>
                    <td><span className={`badge badge--${tonStatut(r.statut)}`}>{t(`statuts.${r.statut}`)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="card"><div className="card__head"><div className="card__title">{t("responsables.nouveau")}</div></div><div className="card__body">
          <FormResponsable action={actionCreerResponsable} sections={sections.map((s) => ({ id: s.id, nom: s.nom }))} />
        </div></div>
      </div>
    </>
  );
}
