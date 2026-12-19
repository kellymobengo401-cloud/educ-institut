import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/**
 * Proxy (anciennement « middleware ») : choix et préfixe de la langue (/fr, /en).
 * Le contrôle d'accès aux espaces sera ajouté au lot L2 ; il sera de toute façon
 * revérifié côté serveur dans chaque page et action (le proxy n'est qu'une première barrière).
 */
export default createMiddleware(routing);

export const config = {
  // Toutes les routes, sauf API, fichiers internes de Next.js et fichiers statiques.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
