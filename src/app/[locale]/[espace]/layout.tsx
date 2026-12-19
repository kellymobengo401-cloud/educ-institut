import { FlaskConical, Home } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Brand } from "@/components/brand/Brand";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { AppShell } from "@/components/shell/AppShell";
import { NavLink } from "@/components/shell/NavLink";
import { NotificationsBell } from "@/components/shell/NotificationsBell";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { NAVIGATION, isSpace } from "@/config/navigation";

/**
 * Mise en page commune aux cinq espaces (plateforme, établissement, section, enseignant, étudiant).
 * Lot L1 : structure et navigation uniquement. Le lot L2 ajoute l'authentification ; chaque
 * utilisateur ne pourra alors ouvrir que l'espace de son rôle, vérifié côté serveur.
 */
export default async function SpaceLayout({ children, params }: LayoutProps<"/[locale]/[espace]">) {
  const { locale, espace } = await params;
  if (!isSpace(espace)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations();
  const base = `/${espace}`;

  const sidebar = (
    <>
      <div className="sidebar__space"><strong>{t(`spaces.${espace}.label`)}</strong>{espace === "plateforme" ? t("spaces.plateforme.org") : t("brand.name")}</div>
      <nav className="nav">
        {NAVIGATION[espace].map((group) => (
          <div key={group.group} style={{ display: "contents" }}>
            <div className="nav__label">{t(`navGroups.${group.group}`)}</div>
            {group.items.map((item) => (
              <NavLink key={item.key} href={item.segment ? `${base}/${item.segment}` : base} exact={!item.segment}>
                <Icon as={item.icon} />
                <span>{t(`navItems.${item.key}`)}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar__foot nav">
        <Link href="/"><Icon as={Home} /><span>{t("shell.publicSite")}</span></Link>
      </div>
    </>
  );

  const topbarRight = (
    <>
      <span className="test-flag" title={t("common.testDataHint")}>
        <Icon as={FlaskConical} /><span className="test-flag__txt">{t("common.testData")}</span>
      </span>
      <LanguageSwitcher />
      <NotificationsBell labels={{ title: t("shell.notifications"), empty: t("shell.noNotifications"), soon: t("shell.notifSoon") }} />
    </>
  );

  return (
    <AppShell
      brand={<Brand variant="onDark" />}
      sidebar={sidebar}
      topbarRight={topbarRight}
      labels={{ mainNav: t("shell.mainNav"), openMenu: t("common.openMenu"), closeMenu: t("common.closeMenu") }}
    >
      {children}
    </AppShell>
  );
}
