import { Home } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Brand } from "@/components/brand/Brand";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { LanguageSwitcher } from "./LanguageSwitcher";

/** En-tête simplifié des pages de profil, d'inscription et de connexion. */
export async function AuthHeader() {
  const t = await getTranslations("common");
  return (
    <header className="auth-header">
      <div className="container auth-header__inner">
        <Brand />
        <div className="auth-header__actions">
          <LanguageSwitcher />
          <Link className="icon-btn" href="/" aria-label={t("home")}><Icon as={Home} /></Link>
        </div>
      </div>
    </header>
  );
}
