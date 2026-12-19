import { defineRouting } from "next-intl/routing";

/**
 * Langues de la plateforme. Le français est la langue initiale (cahier des charges, partie XI).
 * Le choix de langue est conservé dans un cookie d'un an ; à partir du lot L2 il sera aussi
 * enregistré dans le profil de l'utilisateur pour suivre ses connexions sur tout appareil.
 */
export const routing = defineRouting({
  locales: ["fr", "en"],
  defaultLocale: "fr",
  localePrefix: "always",
  localeCookie: { name: "EDUC_LANGUE", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" },
});

export type AppLocale = (typeof routing.locales)[number];
