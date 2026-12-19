import { getTranslations } from "next-intl/server";
import { EnTete } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { db } from "@/lib/db";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/sections">) {
  await pageEspace(params, ["secretariat"] as const);
  const [t, tn, sections] = await Promise.all([
    getTranslations("gestion"), getTranslations("navItems"),
    db.section.findMany({ orderBy: [{ actif: "desc" }, { nom: "asc" }], select: { id: true, nom: true, code: true, actif: true, promotions: { where: { actif: true }, orderBy: { ordre: "asc" }, select: { libelle: true } } } }),
  ]);
  return (
    <>
      <EnTete titre={tn("sections")} sousTitre={t("sections.intro")} />
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th>{t("sections.code")}</th><th>{t("colonnes.section")}</th><th>{t("sections.promotions")}</th><th>{t("colonnes.statut")}</th></tr></thead>
          <tbody>
            {sections.map((s) => (
              <tr key={s.id} style={s.actif ? undefined : { opacity: 0.6 }}>
                <td><code>{s.code}</code></td><td><strong>{s.nom}</strong></td><td>{s.promotions.map((p) => p.libelle).join(" · ") || "—"}</td>
                <td><span className={`badge badge--${s.actif ? "success" : "neutral"}`}>{s.actif ? t("sections.active") : t("sections.desactivee")}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
