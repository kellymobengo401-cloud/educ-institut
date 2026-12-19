import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { TableauDeBord } from "@/components/espaces/TableauDeBord";
import { ComingSoon } from "@/components/ui/ComingSoon";
import { findNavItem, isSpace } from "@/config/navigation";
import { exigerEspace } from "@/lib/auth/session";

/**
 * Tableau de bord (segment vide) et écrans des espaces encore non livrés (lot indiqué).
 * Les écrans livrés ont leur propre route statique, prioritaire sur celle-ci.
 */
export default async function SpacePage({ params }: PageProps<"/[locale]/[espace]/[[...segments]]">) {
  const { locale, espace, segments } = await params;
  if (!isSpace(espace)) notFound();
  setRequestLocale(locale);
  const session = await exigerEspace(espace, locale);
  const segment = (segments ?? []).join("/");
  const item = findNavItem(espace, segment);
  if (!item) notFound();
  if (item.key === "dashboard") return <TableauDeBord espace={espace} session={session} locale={locale} />;

  const t = await getTranslations();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t(`navItems.${item.key}`)}</h1>
          <p>{t(`spaces.${espace}.label`)}</p>
        </div>
      </div>
      <ComingSoon title={t("placeholder.title")} lot={item.lot} />
    </>
  );
}
