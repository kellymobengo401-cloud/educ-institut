import { getTranslations } from "next-intl/server";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { journal } from "@/lib/comptes/vues";
import { dateHeure } from "@/lib/format";

/** Journal d'audit : celui des sections administrées (Section) ou l'ensemble (Secrétariat). */
export default async function Page({ params }: PageProps<"/[locale]/[espace]/journal">) {
  const { locale, espace, session } = await pageEspace(params, ["section", "secretariat"] as const, "responsable");
  const [t, tn, { lignes, acteurs }] = await Promise.all([getTranslations("gestion"), getTranslations("navItems"), journal(espace === "section" ? session.gerees : null)]);
  return (
    <>
      <EnTete titre={tn("auditLog")} sousTitre={t("journal.intro")} />
      {lignes.length === 0 ? <Vide texte={t("listes.aucunJournal")} /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>{t("colonnes.date")}</th><th>{t("colonnes.action")}</th><th>{t("colonnes.detail")}</th><th>{t("colonnes.acteur")}</th></tr></thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.id}><td>{dateHeure(l.creeLe, locale)}</td><td><code>{l.action}</code></td><td className="muted">{l.entite}</td><td>{l.acteurId ? acteurs[l.acteurId] ?? "—" : "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
