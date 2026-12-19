import { EcranActivites } from "@/components/pedagogie/Activites";
import { pageEspace } from "@/lib/auth/page";

export default async function Page({ params, searchParams }: PageProps<"/[locale]/[espace]/interrogations">) {
  const { session, locale } = await pageEspace(params, ["enseignant"] as const);
  const cours = (await searchParams).cours;
  return <EcranActivites session={session} locale={locale} type="INTERROGATION" coursPreselectionne={typeof cours === "string" ? cours : undefined} />;
}
