"use client";

import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";

/** Erreur inattendue : message clair, sans détail technique exposé à l'utilisateur. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors");
  return (
    <main className="container" style={{ padding: "48px 0" }}>
      <section className="card empty" style={{ padding: "48px 20px" }}>
        <Icon as={AlertTriangle} style={{ width: 40, height: 40, margin: "0 auto 10px", color: "var(--warning)" }} />
        <h1 style={{ fontSize: 24 }}>{t("genericTitle")}</h1>
        <p style={{ margin: "8px 0 20px", color: "var(--text-2)" }}>{t("genericText")}</p>
        <button type="button" className="btn btn--primary" onClick={reset}>{t("retry")}</button>
      </section>
    </main>
  );
}
