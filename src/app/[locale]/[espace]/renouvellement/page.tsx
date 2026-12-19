import { getTranslations } from "next-intl/server";
import { BlocRenouvellement } from "@/components/comptes/BlocRenouvellement";
import { EnTete } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/renouvellement">) {
  const { locale, session } = await pageEspace(params, ["etudiant", "enseignant"] as const);
  const [t, tn] = await Promise.all([getTranslations("compte.renouveler"), getTranslations("navItems")]);
  return (
    <>
      <EnTete titre={tn("renewal")} sousTitre={t("intro")} />
      <div className="card" style={{ maxWidth: 720 }}><div className="card__body" style={{ paddingTop: 18 }}><BlocRenouvellement session={session} locale={locale} /></div></div>
    </>
  );
}
