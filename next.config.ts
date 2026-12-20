import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

/**
 * Configuration Next.js — EDUC_INSTITUT
 *
 * `cacheComponents` est volontairement désactivé : presque toutes les pages
 * dépendent de la session et de données confidentielles cloisonnées par
 * établissement. Le rendu à chaque requête évite tout risque de cache partagé
 * entre utilisateurs (voir docs/03-LOT-L1.md).
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Caméra autorisée pour EDUC_INSTITUT uniquement : photo des bordereaux dans l'application (E5).
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

/**
 * Développement uniquement : autorise l'ouverture du site depuis un autre appareil du réseau
 * local (téléphone), à l'adresse donnée par APP_URL (ex. http://10.56.10.130:3000).
 */
const hoteDev = (() => {
  try {
    const h = new URL(process.env.APP_URL ?? "").hostname;
    return h && h !== "localhost" ? [h] : [];
  } catch {
    return [];
  }
})();

const nextConfig: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: hoteDev,
  serverExternalPackages: ["@node-rs/argon2", "tesseract.js"],
  // Lecture automatique des bordereaux (OCR) : modèle français et moteur WebAssembly livrés avec la fonction.
  outputFileTracingIncludes: {
    "/**/bordereaux": ["./ressources/ocr/**", "./node_modules/tesseract.js/src/**/*", "./node_modules/tesseract.js-core/*.{js,wasm,json}"],
  },
  // Dépôt des supports de cours (4 Mo par défaut, FICHIER_MAX_MO) : Vercel plafonne une requête à 4,5 Mo.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
