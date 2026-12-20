import { getTranslations } from "next-intl/server";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { ListeEtudiantsEnseignant } from "@/components/pedagogie/Etudiants";
import { nomComplet } from "@/lib/comptes/commun";
import { listeMembres } from "@/lib/comptes/vues";
import { dateCourte, tonStatut } from "@/lib/format";

export default async function Page({ params, searchParams }: PageProps<"/[locale]/[espace]/etudiants">) {
  const { locale, session, espace } = await pageEspace(params, ["section", "enseignant"] as const, "COMPTES");
  if (espace === "enseignant") return <ListeEtudiantsEnseignant session={session} cours={String((await searchParams).cours ?? "")} />;
  const [t, tn, lignes] = await Promise.all([getTranslations("gestion"), getTranslations("navItems"), listeMembres(session.gerees, "ETUDIANT")]);
  return (
    <>
      <EnTete titre={tn("students")} />
      {lignes.length === 0 ? <Vide texte={t("listes.aucunEtudiant")} /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>{t("colonnes.nom")}</th><th>{t("colonnes.section")}</th><th>{t("colonnes.promotion")}</th><th>{t("colonnes.activeLe")}</th><th>{t("colonnes.echeance")}</th><th>{t("colonnes.statut")}</th><th /></tr></thead>
            <tbody>
              {lignes.map((r) => (
                <tr key={r.id}>
                  <td><strong>{nomComplet(r.utilisateur)}</strong><br /><span className="muted" style={{ fontSize: 12.5 }}>{r.utilisateur.email}</span></td>
                  <td>{r.section.nom}</td>
                  <td>{r.utilisateur.profilEtudiant?.promotion.libelle ?? "—"}</td>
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
