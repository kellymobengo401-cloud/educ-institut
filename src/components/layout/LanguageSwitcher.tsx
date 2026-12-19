"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";

/** Sélecteur FR | EN présent dans tous les en-têtes. Le choix est mémorisé (cookie d'un an). */
export function LanguageSwitcher() {
  const t = useTranslations("common");
  const current = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const change = (locale: AppLocale) => {
    if (locale === current) return;
    const query = typeof window !== "undefined" ? window.location.search : "";
    startTransition(() => router.replace(pathname + query, { locale }));
  };

  return (
    <div className="lang" role="group" aria-label={t("languageSwitch")} aria-busy={pending}>
      {routing.locales.map((locale, i) => (
        <span key={locale} style={{ display: "contents" }}>
          {i > 0 && <span aria-hidden="true">|</span>}
          <button type="button" aria-pressed={locale === current} lang={locale} onClick={() => change(locale)}>
            {locale.toUpperCase()}
          </button>
        </span>
      ))}
    </div>
  );
}
