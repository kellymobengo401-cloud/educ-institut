import { Info } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ComingSoon } from "@/components/ui/ComingSoon";
import { Icon } from "@/components/ui/Icon";
import { findNavItem, isSpace } from "@/config/navigation";

/**
 * Écrans des espaces encore non livrés : affiche le lot qui les livrera.
 * Les écrans réels remplaceront ces pages lot après lot (une route statique est prioritaire).
 */
export default async function SpacePage({ params }: PageProps<"/[locale]/[espace]/[[...segments]]">) {
  const { locale, espace, segments } = await params;
  if (!isSpace(espace)) notFound();
  setRequestLocale(locale);
  const segment = (segments ?? []).join("/");
  const item = findNavItem(espace, segment);
  if (!item) notFound();

  const t = await getTranslations();
  const title = item.key === "dashboard" ? t(`spaces.${espace}.dashboardTitle`) : t(`navItems.${item.key}`);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{title}</h1>
          <p>{t(`spaces.${espace}.label`)}</p>
        </div>
      </div>
      <div className="alert alert--info">
        <Icon as={Info} />
        <div>{t("placeholder.authNotice")}</div>
      </div>
      <ComingSoon title={t("placeholder.title")} lot={item.lot} />
    </>
  );
}
