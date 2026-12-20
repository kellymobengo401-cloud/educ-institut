import { getTranslations } from "next-intl/server";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { nomComplet } from "@/lib/comptes/commun";
import { listeMembres } from "@/lib/comptes/vues";
import { dateCourte, tonStatut } from "@/lib/format";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/enseignants">) {
  const { locale, session } = await pageEspace(params, ["section"] as const, "COMPTES");
  const [t, tn, lignes] = await Promise.all([getTranslations("gestion"), getTranslations("navItems"), listeMembres(session.gerees, "ENSEIGNANT")]);
  return (
    <>
      <EnTete titre={tn("teachers")} />
      {lignes.length === 0 ? <Vide texte={t("listes.aucunEnseignant")} /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>{t("colonnes.nom")}</th><th>{t("colonnes.section")}</th><th>{t("colonnes.fonction")}</th><th>{t("colonnes.activeLe")}</th><th>{t("colonnes.echeance")}</th><th>{t("colonnes.statut")}</th><th /></tr></thead>
            <tbody>
              {lignes.map((r) => (
                <tr key={r.id}>
                  <td><strong>{nomComplet(r.utilisateur)}</strong><br /><span className="muted" style={{ fontSize: 12.5 }}>{r.utilisateur.email}</span></td>
                  <td>{r.section.nom}</td>
                  <td>{r.utilisateur.profilEnseignant?.fonctionAcademique ?? "—"}</td>
                  <td>{dateCourte(r.utilisateur.activeLe, locale)}</td>
                  <td>{dateCourte(r.valideJusquau, locale)}</td>
                  <td><span className={`badge badge--${tonStatut(r.statut)}`}>{t(`statuts.${r.statut}`)}</span></td>
                  <td><Link className="btn btn--outline btn--sm" href={`/section/demandes/${r.id}`}>{t("tableau.voir")}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
