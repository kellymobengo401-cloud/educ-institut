import { getTranslations } from "next-intl/server";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { nomComplet } from "@/lib/comptes/commun";
import { FILTRES_DEMANDES, listeDemandes, type FiltreDemandes } from "@/lib/comptes/vues";
import { dateCourte, tonStatut } from "@/lib/format";

export default async function Page({ params, searchParams }: PageProps<"/[locale]/[espace]/demandes">) {
  const { locale, session } = await pageEspace(params, ["section"] as const, "COMPTES");
  const f = String((await searchParams).filtre ?? "a_traiter");
  const filtre: FiltreDemandes = f in FILTRES_DEMANDES ? (f as FiltreDemandes) : "a_traiter";
  const [t, tn, lignes] = await Promise.all([getTranslations("gestion"), getTranslations("navItems"), listeDemandes(session.gerees, filtre)]);
  return (
    <>
      <EnTete titre={tn("requests")} />
      <div className="chips" style={{ marginBottom: 16 }}>
        {(Object.keys(FILTRES_DEMANDES) as FiltreDemandes[]).map((k) => (
          <Link key={k} href={{ pathname: "/section/demandes", query: { filtre: k } }} className="chip" style={k === filtre ? { background: "var(--blue-50)", borderColor: "var(--blue)", color: "var(--blue)", fontWeight: 600 } : undefined}>
            {t(`demandes.filtres.${k}`)}
          </Link>
        ))}
      </div>
      {lignes.length === 0 ? <Vide texte={t("demandes.aucune")} /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>{t("colonnes.numero")}</th><th>{t("colonnes.nom")}</th><th>{t("colonnes.role")}</th><th>{t("colonnes.section")}</th><th>{t("colonnes.date")}</th><th>{t("colonnes.statut")}</th><th /></tr></thead>
            <tbody>
              {lignes.map((r) => (
                <tr key={r.id}>
                  <td>{r.utilisateur.numeroDemande ?? "—"}</td>
                  <td><strong>{nomComplet(r.utilisateur)}</strong><br /><span className="muted" style={{ fontSize: 12.5 }}>{r.utilisateur.email}</span></td>
                  <td>{t(`roles.${r.utilisateur.role}`)}</td>
                  <td>{r.section.nom}</td>
                  <td>{dateCourte(r.demandeLe, locale)}</td>
                  <td><span className={`badge badge--${tonStatut(r.statut)}`}>{t(`statuts.${r.statut}`)}</span></td>
                  <td><Link className="btn btn--outline btn--sm" href={`/section/demandes/${r.id}`}>{t("demandes.ouvrir")}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
