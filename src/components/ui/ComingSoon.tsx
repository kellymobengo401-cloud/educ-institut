import { Construction } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Icon } from "./Icon";

/** État explicite pour un écran prévu dans un lot ultérieur (aucun bouton décoratif). */
export async function ComingSoon({ title, lot, notice }: { title: string; lot: string; notice?: string }) {
  const t = await getTranslations("placeholder");
  return (
    <section className="card empty" style={{ padding: "40px 20px" }}>
      <Icon as={Construction} style={{ width: 36, height: 36, margin: "0 auto 10px", color: "var(--blue)" }} />
      <h2 style={{ fontSize: 20 }}>{title}</h2>
      <p style={{ marginTop: 8, color: "var(--text-2)" }}>{t("text", { lot })}</p>
      {notice && <p className="hint" style={{ marginTop: 10 }}>{notice}</p>}
    </section>
  );
}
