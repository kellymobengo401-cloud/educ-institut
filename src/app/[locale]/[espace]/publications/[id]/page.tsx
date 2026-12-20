import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { actionEtapePublication, actionModifierPublication } from "@/app/actions/publications";
import { EtapesPublication, FormPublication } from "@/components/publications/FormulairesPublication";
import { VuePublication } from "@/components/publications/VuePublication";
import { EnTete } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { sectionsPour } from "@/lib/pedagogie/acces";
import { db } from "@/lib/db";
import { etapesPossibles, modifiable } from "@/lib/publications/etapes";
import { detailPublication } from "@/lib/publications/lecture";
import { sectionsOuvertes } from "@/lib/comptes/referentiel";

/** Publication de l'organisme connecté : Section (les siennes) ou Secrétariat (ses annonces). */
export default async function Page({ params }: PageProps<"/[locale]/[espace]/publications/[id]">) {
  const { id } = await params;
  const { locale, espace, session } = await pageEspace(params, ["section", "secretariat"] as const, "PUBLICATIONS");
  const d = await detailPublication(id);
  if (!d) notFound();
  const { p } = d;
  const autorise = espace === "section" ? p.origine === "SECTION" && !!p.sectionId && (await sectionsPour(session, "PUBLICATIONS")).includes(p.sectionId) : p.origine === "SECRETARIAT";
  if (!autorise) notFound();
  const t = await getTranslations("publications");
  const [sections, promotions] = await Promise.all([
    espace === "secretariat" ? sectionsOuvertes() : Promise.resolve([]),
    espace === "section" ? db.promotion.findMany({ where: { sectionId: p.sectionId!, actif: true }, orderBy: { ordre: "asc" }, select: { id: true, libelle: true } }) : Promise.resolve([]),
  ]);
  const valeurs = {
    titre: p.titre, contenu: p.contenu, type: p.type, categorie: p.categorie, urgente: p.urgente,
    sectionIds: [...new Set(p.cibles.map((c) => c.sectionId).filter((x): x is string => !!x))],
    promotionIds: [...new Set(p.cibles.map((c) => c.promotionId).filter((x): x is string => !!x))],
    publics: [...new Set(p.cibles.map((c) => c.public))],
  };
  const retour = espace === "section" ? "/section/publications" : "/secretariat/annonces";
  return (
    <>
      <p style={{ marginBottom: 10 }}><Link href={retour}>← {t("retour")}</Link></p>
      <EnTete titre={p.titre} />
      <div className="card" style={{ marginBottom: 18 }}><div className="card__body" style={{ paddingTop: 16 }}>
        <EtapesPublication action={actionEtapePublication.bind(null, p.id)} etapes={etapesPossibles(p)} />
        {modifiable(p) && (
          <details style={{ marginTop: 14 }}>
            <summary className="btn btn--outline btn--sm" style={{ display: "inline-flex" }}>{t("modifier")}</summary>
            <div style={{ marginTop: 14 }}>
              <FormPublication action={actionModifierPublication.bind(null, p.id)} espace={espace} sections={sections.map((s) => ({ id: s.id, nom: s.nom }))} promotions={promotions} valeurs={valeurs} modification />
            </div>
          </details>
        )}
      </div></div>
      <VuePublication d={d} locale={locale} />
    </>
  );
}
