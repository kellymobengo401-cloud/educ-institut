import { getTranslations } from "next-intl/server";
import { actionCreerDemande } from "@/app/actions/gestion";
import { FormNouveauCompte } from "@/components/comptes/FormulairesGestion";
import { EnTete } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { sectionsOuvertes } from "@/lib/comptes/referentiel";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/nouveau-compte">) {
  const { session } = await pageEspace(params, ["section"] as const, "COMPTES");
  const [t, tn, toutes] = await Promise.all([getTranslations("gestion.nouveauCompte"), getTranslations("navItems"), sectionsOuvertes()]);
  const sections = toutes.filter((s) => session.gerees.includes(s.id));
  return (
    <>
      <EnTete titre={tn("newAccount")} sousTitre={t("intro")} />
      <div className="card" style={{ maxWidth: 820 }}><div className="card__body" style={{ paddingTop: 20 }}>
        <FormNouveauCompte action={actionCreerDemande} sections={sections} />
      </div></div>
    </>
  );
}
