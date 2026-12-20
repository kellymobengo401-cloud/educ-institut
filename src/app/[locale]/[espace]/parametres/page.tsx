import { getTranslations } from "next-intl/server";
import { actionChangerMotDePasse, actionPreferences } from "@/app/actions/pedagogie";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Carte } from "@/components/pedagogie/Vues";
import { EnTete } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { db } from "@/lib/db";
import { CATEGORIES, categoriesDesactivees } from "@/lib/pedagogie/notifications";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/parametres">) {
  const { session } = await pageEspace(params, ["secretariat", "section", "enseignant", "etudiant"] as const);
  const t = await getTranslations("peda");
  const u = await db.utilisateur.findUniqueOrThrow({ where: { id: session.utilisateur.id }, select: { prefsNotifications: true } });
  const off = categoriesDesactivees(u.prefsNotifications);
  return (
    <>
      <EnTete titre={t("parametres.titre")} />
      <Carte titre={t("parametres.motDePasse")} sousTitre={t("parametres.motDePasseAide")}>
        <FormAction action={actionChangerMotDePasse} succes={t("parametres.motDePasseChange")} reinitialiser>
          <div className="field"><label htmlFor="m-a">{t("champs.actuel")}</label><input id="m-a" className="input" type="password" name="actuel" required autoComplete="current-password" /></div>
          <div className="form-grid">
            <div className="field"><label htmlFor="m-n">{t("champs.nouveau")}</label><input id="m-n" className="input" type="password" name="nouveau" required autoComplete="new-password" minLength={10} /></div>
            <div className="field"><label htmlFor="m-c">{t("champs.confirmation")}</label><input id="m-c" className="input" type="password" name="confirmation" required autoComplete="new-password" /></div>
          </div>
          <div><Envoyer>{t("parametres.changer")}</Envoyer></div>
        </FormAction>
      </Carte>
      <Carte titre={t("parametres.notifications")} sousTitre={t("parametres.notificationsAide")}>
        <FormAction action={actionPreferences} succes={t("communs.enregistre")}>
          <div className="stack">{CATEGORIES.map((c) => <label key={c} className="check"><input type="checkbox" name="categories" value={c} defaultChecked={!off.includes(c)} />{t(`parametres.categories.${c}`)}</label>)}</div>
          <div><Envoyer>{t("communs.enregistrer")}</Envoyer></div>
        </FormAction>
      </Carte>
      <Carte titre={t("parametres.langue")} sousTitre={t("parametres.langueAide")}><LanguageSwitcher /></Carte>
    </>
  );
}
