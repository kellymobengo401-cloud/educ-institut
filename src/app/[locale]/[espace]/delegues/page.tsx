import { getTranslations } from "next-intl/server";
import { actionCreerDelegue, actionDroitsDelegue } from "@/app/actions/sections";
import { BoutonAction, Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Carte, Repli } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { nomComplet } from "@/lib/comptes/commun";
import { deleguesDe, GROUPES } from "@/lib/comptes/delegues";
import { db } from "@/lib/db";
import { tonStatut } from "@/lib/format";

/** Délégués de section : création, droits par groupe, retrait (responsable de section uniquement). */
export default async function Page({ params }: PageProps<"/[locale]/[espace]/delegues">) {
  const { session } = await pageEspace(params, ["section"] as const, "responsable");
  const [t, g, tn] = await Promise.all([getTranslations("gestion.delegues"), getTranslations("gestion"), getTranslations("navItems")]);
  const sections = await db.section.findMany({ where: { id: { in: session.acces.sections } }, select: { id: true, nom: true }, orderBy: { nom: "asc" } });
  const delegues = await deleguesDe(sections.map((s) => s.id));
  const casesGroupes = (coches: string[]) => (
    <div className="chips" style={{ display: "grid", gap: 8 }}>
      {GROUPES.map((x) => (
        <label key={x} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 14 }}>
          <input type="checkbox" name="groupes" value={x} defaultChecked={coches.includes(x)} style={{ marginTop: 3 }} />
          <span><strong>{t(`groupes.${x}`)}</strong><br /><span className="muted" style={{ fontSize: 13 }}>{t(`aides.${x}`)}</span></span>
        </label>
      ))}
    </div>
  );
  return (
    <>
      <EnTete titre={tn("delegates")} sousTitre={t("intro")} />
      <Repli titre={t("nouveau")}>
        <FormAction action={actionCreerDelegue} succes={t("cree")}>
          <div className="form-grid">
            <div className="field"><label htmlFor="d-nom">{t("champs.nom")}</label><input id="d-nom" className="input" name="nom" required maxLength={80} /></div>
            <div className="field"><label htmlFor="d-postnom">{t("champs.postnom")}</label><input id="d-postnom" className="input" name="postnom" maxLength={80} /></div>
            <div className="field"><label htmlFor="d-prenom">{t("champs.prenom")}</label><input id="d-prenom" className="input" name="prenom" required maxLength={80} /></div>
            <div className="field"><label htmlFor="d-email">{t("champs.email")}</label><input id="d-email" className="input" name="email" type="email" required maxLength={160} /></div>
            <div className="field"><label htmlFor="d-tel">{t("champs.telephone")}</label><input id="d-tel" className="input" name="telephone" type="tel" maxLength={30} /></div>
            <div className="field"><label htmlFor="d-langue">{t("champs.langue")}</label><select id="d-langue" className="input" name="langue" defaultValue="fr"><option value="fr">Français</option><option value="en">English</option></select></div>
            <div className="field"><label htmlFor="d-section">{t("champs.section")}</label><select id="d-section" className="input" name="sectionId" defaultValue={sections[0]?.id}>{sections.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}</select></div>
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>{t("droits")}</legend>{casesGroupes([])}</fieldset>
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>{t("activationNote")}</p>
          <div><Envoyer>{t("creer")}</Envoyer></div>
        </FormAction>
      </Repli>
      {delegues.length === 0 ? <Vide texte={t("aucun")} /> : delegues.map((d) => (
        <Carte key={d.id} titre={nomComplet(d.utilisateur)} sousTitre={`${d.utilisateur.email} · ${d.section.nom}`}
          actions={<Badge ton={d.utilisateur.statut === "ACTIF" ? tonStatut(d.statut) : "warning"}>{d.utilisateur.statut === "ACTIF" ? g(`statuts.${d.statut}`) : t("activationAttente")}</Badge>}>
          <FormAction key={d.groupes.length ? "avec-droits" : "sans-droit"} action={actionDroitsDelegue.bind(null, d.utilisateur.id, d.sectionId)} succes={t("droitsEnregistres")}>
            {casesGroupes(d.groupes)}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><Envoyer>{t("enregistrerDroits")}</Envoyer></div>
          </FormAction>
          {d.groupes.length > 0 && <div style={{ marginTop: 10 }}><BoutonAction action={actionDroitsDelegue.bind(null, d.utilisateur.id, d.sectionId)} op="retirer" libelle={t("retirer")} variante="danger-outline" confirmer={t("confirmerRetrait")} succes={t("retire")} /></div>}
        </Carte>
      ))}
    </>
  );
}
