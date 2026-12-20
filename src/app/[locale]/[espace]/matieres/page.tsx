import { getTranslations } from "next-intl/server";
import { actionCreerMatiere, actionModifierMatiere } from "@/app/actions/pedagogie";
import { Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Repli } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { sectionsPour } from "@/lib/pedagogie/acces";
import { organisationSection } from "@/lib/pedagogie/organisation";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/matieres">) {
  const { session } = await pageEspace(params, ["section"] as const, "REFERENTIEL");
  const t = await getTranslations("peda");
  const sections = await sectionsPour(session, "REFERENTIEL");
  const o = await organisationSection(sections);
  const noms = new Map(session.utilisateur.rattachements.map((r) => [r.sectionId, r.section.nom]));
  return (
    <>
      <EnTete titre={t("matieres.titre")} sousTitre={t("matieres.intro")} />
      {sections.map((sid) => (
        <Repli key={sid} titre={`${t("matieres.nouvelle")} — ${noms.get(sid) ?? ""}`} ouvert={o.matieres.length === 0}>
          <FormAction action={actionCreerMatiere.bind(null, sid)} succes={t("matieres.creee")} reinitialiser>
            <div className="form-grid">
              <div className="field"><label htmlFor={`i-${sid}`}>{t("champs.intitule")}</label><input id={`i-${sid}`} className="input" name="intitule" required maxLength={150} /></div>
              <div className="field"><label htmlFor={`c-${sid}`}>{t("champs.code")}</label><input id={`c-${sid}`} className="input" name="code" maxLength={30} /></div>
            </div>
            <div><Envoyer>{t("communs.ajouter")}</Envoyer></div>
          </FormAction>
        </Repli>
      ))}
      {o.matieres.length === 0 ? <Vide texte={t("matieres.aucune")} /> : (
        <div className="card table-wrap"><table className="table table--stack">
          <thead><tr><th>{t("champs.intitule")}</th><th>{t("colonnes.section")}</th><th>{t("colonnes.cours")}</th><th>{t("colonnes.statut")}</th><th>{t("communs.modifier")}</th></tr></thead>
          <tbody>{o.matieres.map((m) => (
            <tr key={m.id}>
              <td data-label={t("champs.intitule")}><strong>{m.intitule}</strong>{m.code && <span className="muted"> · {m.code}</span>}</td>
              <td data-label={t("colonnes.section")}>{m.section.nom}</td><td data-label={t("colonnes.cours")}>{m._count.cours}</td>
              <td data-label={t("colonnes.statut")}><Badge ton={m.actif ? "success" : "neutral"}>{m.actif ? t("matieres.active") : t("matieres.inactive")}</Badge></td>
              <td><details><summary className="btn btn--ghost btn--sm">{t("communs.modifier")}</summary>
                <FormAction action={actionModifierMatiere.bind(null, m.id)} succes={t("communs.enregistre")}>
                  <input className="input" name="intitule" defaultValue={m.intitule} required aria-label={t("champs.intitule")} />
                  <input className="input" name="code" defaultValue={m.code ?? ""} aria-label={t("champs.code")} />
                  <label className="check"><input type="checkbox" name="actif" defaultChecked={m.actif} />{t("matieres.active")}</label>
                  <div><Envoyer petit>{t("communs.enregistrer")}</Envoyer></div>
                </FormAction></details></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
