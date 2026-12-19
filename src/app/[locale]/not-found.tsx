import { SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Brand } from "@/components/brand/Brand";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations();
  return (
    <main className="container" style={{ padding: "48px 0" }}>
      <Brand />
      <section className="card empty" style={{ marginTop: 32, padding: "48px 20px" }}>
        <Icon as={SearchX} style={{ width: 40, height: 40, margin: "0 auto 10px" }} />
        <h1 style={{ fontSize: 24 }}>{t("errors.notFoundTitle")}</h1>
        <p style={{ margin: "8px 0 20px", color: "var(--text-2)" }}>{t("errors.notFoundText")}</p>
        <Link className="btn btn--primary" href="/">{t("common.home")}</Link>
      </section>
    </main>
  );
}
