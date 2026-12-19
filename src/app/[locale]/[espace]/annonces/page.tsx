import { getTranslations } from "next-intl/server";
import { actionCreerPublication } from "@/app/actions/publications";
import { FormPublication } from "@/components/publications/FormulairesPublication";
import { ListePublications } from "@/components/publications/ListePublications";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { sectionsOuvertes } from "@/lib/comptes/referentiel";
import { dateHeure } from "@/lib/format";
import { publicationsSecretariat, publicationsVisibles } from "@/lib/publications/lecture";

/** Secrétariat : gestion de ses annonces générales. Autres espaces : annonces en ligne qui les concernent. */
export default async function Page({ params }: PageProps<"/[locale]/[espace]/annonces">) {
  const { locale, espace, session } = await pageEspace(params, ["secretariat", "section", "enseignant", "etudiant"] as const);
  const [t, tn] = await Promise.all([getTranslations("publications"), getTranslations("navItems")]);
  if (espace === "secretariat") {
    const [lignes, sections] = await Promise.all([publicationsSecretariat(), sectionsOuvertes()]);
    return (
      <>
        <EnTete titre={tn("secretariatAnnouncements")} sousTitre={t("secretariatNote")} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 18, alignItems: "start" }}>
          <ListePublications lignes={lignes} base="/secretariat/publications" locale={locale} />
          <div className="card"><div className="card__head"><div className="card__title">{t("nouvelle")}</div></div><div className="card__body">
            <FormPublication action={actionCreerPublication} espace="secretariat" sections={sections.map((s) => ({ id: s.id, nom: s.nom }))} promotions={[]} />
          </div></div>
        </div>
      </>
    );
  }
  const annonces = await publicationsVisibles(session);
  return (
    <>
      <EnTete titre={tn("announcements")} />
      {annonces.length === 0 ? <Vide texte={t("aucuneAnnonce")} /> : (
        <div style={{ display: "grid", gap: 14 }}>
          {annonces.map((p) => (
            <article key={p.id} className="card" style={p.urgente ? { borderColor: "var(--danger)" } : undefined}>
              <div className="card__body" style={{ paddingTop: 16 }}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                  {p.urgente && <span className="badge badge--danger">{t("urgente")}</span>}
                  <span className="badge badge--info badge--plain">{t(`types.${p.type}`)}</span>
                  <span className="muted" style={{ fontSize: 13 }}>{p.section?.nom ?? t("secretariat")} · {dateHeure(p.publieeLe, locale)}</span>
                </div>
                <h2 style={{ fontSize: 18, marginBottom: 6 }}>{p.titre}</h2>
                <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, color: "var(--text-2)" }}>{p.contenu}</div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
