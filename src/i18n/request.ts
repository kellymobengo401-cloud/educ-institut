import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { locale as rootLocale } from "next/root-params";
import { routing } from "./routing";

/**
 * Configuration des traductions pour chaque requête.
 * Système centralisé : tous les textes proviennent de messages/fr.json et messages/en.json.
 */
export default getRequestConfig(async ({ locale }) => {
  let requested = locale;
  if (!requested) {
    try {
      requested = await rootLocale();
    } catch {
      // Hors d'un composant serveur (ex. action serveur) : la langue doit être passée explicitement.
      requested = undefined;
    }
  }
  const resolved = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return {
    locale: resolved,
    messages: (await import(`../../messages/${resolved}.json`)).default,
  };
});
