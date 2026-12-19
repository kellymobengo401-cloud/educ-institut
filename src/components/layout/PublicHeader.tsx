"use client";

import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { Icon } from "@/components/ui/Icon";
import { LanguageSwitcher } from "./LanguageSwitcher";

/** En-tête du site public (maquette « Accueil ») ; menu repliable sur mobile. */
export function PublicHeader({ brand, current = "home" }: { brand: ReactNode; current?: "home" | "none" }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/", key: "home" },
    { href: "/#apropos", key: "about" },
    { href: "/#fonctionnalites", key: "features" },
    { href: "/#etablissements", key: "institutions" },
    { href: "/#contact", key: "contact" },
  ] as const;

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        {brand}
        <nav className={`site-nav${open ? " is-open" : ""}`} aria-label={t("publicNav.label")} id="site-nav">
          {links.map((l) => (
            <Link key={l.key} href={l.href} aria-current={current === "home" && l.key === "home" ? "page" : undefined} onClick={() => setOpen(false)}>
              {t(`publicNav.${l.key}`)}
            </Link>
          ))}
        </nav>
        <div className="site-header__actions">
          <LanguageSwitcher />
          <Link className="btn btn--primary btn--sm" href="/connexion">{t("common.login")}</Link>
          <button type="button" className="icon-btn site-menu-btn" aria-label={t("common.menu")} aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen((o) => !o)}>
            <Icon as={Menu} />
          </button>
        </div>
      </div>
    </header>
  );
}
