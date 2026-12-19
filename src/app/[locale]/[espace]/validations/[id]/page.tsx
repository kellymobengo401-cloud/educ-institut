import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { actionDeciderPublication } from "@/app/actions/publications";
import { DecisionPublication } from "@/components/publications/FormulairesPublication";
import { VuePublication } from "@/components/publications/VuePublication";
import { EnTete } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { detailPublication } from "@/lib/publications/lecture";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/validations/[id]">) {
  const { id } = await params;
  const { locale } = await pageEspace(params, ["secretariat"] as const);
  const d = await detailPublication(id);
  if (!d || d.p.origine !== "SECTION") notFound();
  const t = await getTranslations("publications");
  const enCours = d.p.statut === "SOUMISE" || d.p.statut === "EN_EXAMEN";
  return (
    <>
      <p style={{ marginBottom: 10 }}><Link href="/secretariat/validations">← {t("retour")}</Link></p>
      <EnTete titre={d.p.titre} sousTitre={d.p.section?.nom} />
      {enCours && (
        <div className="card" style={{ marginBottom: 18 }}><div className="card__body" style={{ paddingTop: 16 }}>
          <DecisionPublication action={actionDeciderPublication.bind(null, d.p.id)} enExamen={d.p.statut === "EN_EXAMEN"} />
        </div></div>
      )}
      <VuePublication d={d} locale={locale} />
    </>
  );
}
