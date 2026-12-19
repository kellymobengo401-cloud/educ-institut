"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";
import { Icon } from "@/components/ui/Icon";

interface AppShellProps {
  brand: ReactNode;
  sidebar: ReactNode;
  topbarRight: ReactNode;
  labels: { mainNav: string; openMenu: string; closeMenu: string };
  children: ReactNode;
}

/**
 * Coque des espaces connectés (maquettes Section / Enseignant / Étudiant / Établissement / Plateforme).
 * Ordinateur : barre latérale fixe à gauche. Tablette et mobile : tiroir coulissant avec voile.
 */
export function AppShell({ brand, sidebar, topbarRight, labels, children }: AppShellProps) {
  // Le tiroir mémorise la page où il a été ouvert : il se ferme de lui-même après une navigation.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const open = openedAt === pathname;
  const setOpen = (value: boolean) => setOpenedAt(value ? pathname : null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenedAt(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggle = () => {
    if (window.matchMedia("(max-width: 1024px)").matches) setOpen(true);
    else setCollapsed((c) => !c);
  };

  return (
    <div className={`app${collapsed ? " is-collapsed" : ""}`}>
      <aside className={`sidebar${open ? " is-open" : ""}`} id="sidebar" aria-label={labels.mainNav}>
        <div className="sidebar__brand">
          {brand}
          <button type="button" className="icon-btn sidebar__close" aria-label={labels.closeMenu} onClick={() => setOpen(false)}>
            <Icon as={X} />
          </button>
        </div>
        {sidebar}
      </aside>
      <div className={`overlay${open ? " is-open" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <div className="main">
        <header className="topbar">
          <div className="topbar__left">
            <button type="button" className="icon-btn" aria-label={labels.openMenu} aria-controls="sidebar" aria-expanded={open} onClick={toggle}>
              <Icon as={Menu} />
            </button>
          </div>
          <div className="topbar__right">{topbarRight}</div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
