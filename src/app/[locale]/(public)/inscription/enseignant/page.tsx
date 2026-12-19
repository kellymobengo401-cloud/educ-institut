import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthHeader } from "@/components/layout/AuthHeader";
import { ComingSoon } from "@/components/ui/ComingSoon";

export async function generateMetadata() {
  const t = await getTranslations("pages");
  return { title: t("signupTeacher") };
}

/** Écran livré au lot L2 (authentification et comptes). */
export default async function Page({ params }: PageProps<"/[locale]/inscription/enseignant">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("pages");
  return (
    <>
      <AuthHeader />
      <main className="container" style={{ padding: "40px 0 64px" }}>
        <ComingSoon title={t("signupTeacher")} lot="L2" />
      </main>
    </>
  );
}
