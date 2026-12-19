import { getTranslations } from "next-intl/server";
import { Brand } from "@/components/brand/Brand";

export async function PublicFooter() {
  const t = await getTranslations();
  return (
    <footer className="site-footer" id="contact">
      <div className="container site-footer__inner">
        <Brand compact />
        <span>{t("footer.credits")}</span>
      </div>
    </footer>
  );
}
