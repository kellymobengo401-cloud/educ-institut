import { EcranActivite } from "@/components/pedagogie/Activites";
import { pageEspace } from "@/lib/auth/page";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/interrogations/[id]">) {
  const { session, locale } = await pageEspace(params, ["enseignant"] as const);
  const { id } = await params;
  return <EcranActivite session={session} locale={locale} id={id} type="INTERROGATION" />;
}
