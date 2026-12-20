import { Home, LogOut } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { actionDeconnexion } from "@/app/actions/public";
import { actionNotificationsLues } from "@/app/actions/publications";
import { Brand } from "@/components/brand/Brand";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { AppShell } from "@/components/shell/AppShell";
import { NavLink } from "@/components/shell/NavLink";
import { NotificationsBell } from "@/components/shell/NotificationsBell";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { NAVIGATION, isSpace } from "@/config/navigation";
import { groupesDelegue } from "@/lib/comptes/delegues";
import { exigerEspace } from "@/lib/auth/session";
import { nomComplet } from "@/lib/comptes/commun";
import { dateHeure } from "@/lib/format";
import { notificationsDe } from "@/lib/publications/lecture";

/**
 * Mise en page commune aux quatre espaces (Secrétariat, Section, Enseignant, Étudiant).
 * Garde côté serveur : connexion obligatoire et espace correspondant au rôle et aux rattachements
 * valides (recalculés à chaque requête). Chaque page et chaque action revérifient l'accès.
 */
export default async function SpaceLayout({ children, params }: LayoutProps<"/[locale]/[espace]">) {
  const { locale, espace } = await params;
  if (!isSpace(espace)) notFound();
  setRequestLocale(locale);
  const session = await exigerEspace(espace, locale);
  const t = await getTranslations();
  const base = `/${espace}`;
  const u = session.utilisateur;
  const sections = u.rattachements.filter((r) => session.acces.sections.includes(r.sectionId)).map((r) => r.section.nom);
  const sousTitre = espace === "secretariat" ? "ISS/KIN" : sections.join(" · ") || "ISS/KIN";
  const { items, nonLues } = await notificationsDe(u.id);
  const notifs = items.map((n) => ({
    id: n.id, lue: !!n.luLe, date: dateHeure(n.creeLe, locale),
    texte: t.has(n.cleMessage) ? t(n.cleMessage, (n.parametres ?? {}) as Record<string, string>) : n.cleMessage,
    lien: n.lien?.startsWith("/annonces") ? `/${espace}${n.lien}` : n.lien,
  }));

  // Délégué de section : seulement les rubriques des groupes accordés (jamais celles du responsable).
  const groupes = u.role === "SECTION_DELEGUE" ? await groupesDelegue(u.id, session.acces.sections) : null;
  const menu = NAVIGATION[espace]
    .map((g) => ({ ...g, items: g.items.filter((i) => !groupes || (!i.responsable && (!i.groupe || groupes.includes(i.groupe)))) }))
    .filter((g) => g.items.length);

  const sidebar = (
    <>
      <div className="sidebar__space"><strong>{t(`spaces.${espace}.label`)}</strong>{sousTitre}</div>
      <nav className="nav">
        {menu.map((group) => (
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
      <span className="muted" style={{ fontSize: 13.5 }}>{t("shell.signedInAs", { nom: nomComplet(u) })}</span>
      <LanguageSwitcher />
      <NotificationsBell labels={{ title: t("shell.notifications"), empty: t("shell.noNotifications"), markAllRead: t("shell.markAllRead") }} items={notifs} nonLues={nonLues} marquerLues={actionNotificationsLues} />
      <form action={actionDeconnexion.bind(null, locale)}>
        <button type="submit" className="icon-btn" aria-label={t("shell.logout")} title={t("shell.logout")}><Icon as={LogOut} /></button>
      </form>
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
