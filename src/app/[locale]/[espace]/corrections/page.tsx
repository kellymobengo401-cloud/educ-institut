import { getTranslations } from "next-intl/server";
import { Badge, libelleCours } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { dateHeure } from "@/lib/format";
import { acteurEnseignant } from "@/lib/pedagogie/acces";
import { copiesACorriger, noms } from "@/lib/pedagogie/lecture";

export default async function Page({ params, searchParams }: PageProps<"/[locale]/[espace]/corrections">) {
  const { session, locale } = await pageEspace(params, ["enseignant"] as const);
  const t = await getTranslations("peda");
  const sp = await searchParams;
  const filtre = typeof sp.activite === "string" ? sp.activite : "";
  const vue = sp.vue === "corrigees" ? "corrigees" : "a_corriger";
  const toutes = await copiesACorriger(acteurEnseignant(session));
  const copies = toutes.filter((c) => (!filtre || c.activiteId === filtre) && (vue === "corrigees" ? c.statutCorrection !== "A_CORRIGER" : c.statutCorrection === "A_CORRIGER"));
  const n = await noms(copies.map((c) => c.etudiantId));
  const q = (v: string) => `/enseignant/corrections?vue=${v}${filtre ? `&activite=${filtre}` : ""}`;
  return (
    <>
      <EnTete titre={t("corrections.titre")} sousTitre={t("corrections.intro")} />
      <div className="chips" style={{ marginBottom: 16 }}>
        <Link className={`chip${vue === "a_corriger" ? " is-active" : ""}`} href={q("a_corriger")}>{t("corrections.aCorriger")} ({toutes.filter((c) => (!filtre || c.activiteId === filtre) && c.statutCorrection === "A_CORRIGER").length})</Link>
        <Link className={`chip${vue === "corrigees" ? " is-active" : ""}`} href={q("corrigees")}>{t("corrections.corrigees")}</Link>
        {filtre && <Link className="chip" href={`/enseignant/corrections?vue=${vue}`}>{t("corrections.toutesEvaluations")} ✕</Link>}
      </div>
      {copies.length === 0 ? <Vide texte={vue === "a_corriger" ? t("corrections.rienACorriger") : t("corrections.aucuneCorrigee")} /> : (
        <div className="card table-wrap"><table className="table table--stack">
          <thead><tr><th>{t("colonnes.etudiant")}</th><th>{t("colonnes.evaluation")}</th><th>{t("colonnes.cours")}</th><th>{t("colonnes.remiseLe")}</th><th>{t("colonnes.score")}</th><th /></tr></thead>
          <tbody>{copies.map((c) => (
            <tr key={c.id}>
              <td data-label={t("colonnes.etudiant")}><strong>{n.get(c.etudiantId)}</strong></td>
              <td data-label={t("colonnes.evaluation")}>{c.activite.titre}<br /><span className="muted">{t(`activites.types.${c.activite.type}`)}</span></td>
              <td data-label={t("colonnes.cours")}>{libelleCours(c.activite.cours)}</td>
              <td data-label={t("colonnes.remiseLe")}>{dateHeure(c.soumiseLe, locale)}</td>
              <td data-label={t("colonnes.score")}>{c.scoreFinal !== null ? String(c.scoreFinal) : <Badge ton="warning">{t("corrections.aCorrigerBadge")}</Badge>}</td>
              <td><Link className="btn btn--outline btn--sm" href={`/enseignant/corrections/${c.id}`}>{c.statutCorrection === "A_CORRIGER" ? t("corrections.corriger") : t("communs.ouvrir")}</Link></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
