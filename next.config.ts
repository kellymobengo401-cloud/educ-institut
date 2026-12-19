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

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@node-rs/argon2"],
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
