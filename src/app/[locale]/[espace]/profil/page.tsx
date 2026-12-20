import { getTranslations } from "next-intl/server";
import { actionProfil } from "@/app/actions/pedagogie";
import { Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Carte, libelleCours } from "@/components/pedagogie/Vues";
import { EnTete } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { nomComplet } from "@/lib/comptes/commun";
import { db } from "@/lib/db";
import { dateCourte, tonStatut } from "@/lib/format";
import { acteurEnseignant } from "@/lib/pedagogie/acces";
import { coursEnseignant } from "@/lib/pedagogie/lecture";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/profil">) {
  const { espace, session, locale } = await pageEspace(params, ["secretariat", "section", "enseignant", "etudiant"] as const);
  const t = await getTranslations("peda");
  const g = await getTranslations("gestion");
  const u = await db.utilisateur.findUniqueOrThrow({ where: { id: session.utilisateur.id }, include: { profilEnseignant: true, profilEtudiant: { include: { promotion: true, section: true } }, rattachements: { include: { section: true }, orderBy: { section: { nom: "asc" } } } } });
  const cours = espace === "enseignant" ? await coursEnseignant(acteurEnseignant(session)) : [];
  return (
    <>
      <EnTete titre={t("profil.titre")} sousTitre={t("profil.intro")} />
      <Carte titre={nomComplet(u)} sousTitre={u.email}>
        <dl style={{ display: "grid", gridTemplateColumns: "minmax(140px, max-content) 1fr", gap: "6px 16px", margin: 0 }}>
          {u.profilEnseignant && <><dt className="muted">{t("profil.fonction")}</dt><dd style={{ margin: 0 }}>{u.profilEnseignant.fonctionAcademique}</dd></>}
          {u.profilEtudiant && <><dt className="muted">{t("colonnes.matricule")}</dt><dd style={{ margin: 0 }}>{u.profilEtudiant.matricule ?? "—"}</dd><dt className="muted">{t("colonnes.section")}</dt><dd style={{ margin: 0 }}>{u.profilEtudiant.section.nom}</dd><dt className="muted">{t("colonnes.promotion")}</dt><dd style={{ margin: 0 }}>{u.profilEtudiant.promotion.libelle}</dd></>}
          <dt className="muted">{t("profil.compteActif")}</dt><dd style={{ margin: 0 }}>{dateCourte(u.activeLe, locale)}</dd>
        </dl>
        <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>{t("profil.identiteGeree")}</p>
      </Carte>
      {u.rattachements.length > 0 && <Carte titre={t("profil.rattachements")}>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{t("colonnes.section")}</th><th>{t("colonnes.statut")}</th><th>{t("sections.activeLe")}</th><th>{t("sections.expireLe")}</th></tr></thead>
          <tbody>{u.rattachements.map((r) => <tr key={r.id}><td>{r.section.nom}</td><td><Badge ton={tonStatut(r.statut)}>{g(`statuts.${r.statut}`)}</Badge></td><td>{dateCourte(r.valideDepuis, locale)}</td><td>{dateCourte(r.valideJusquau, locale)}</td></tr>)}</tbody>
        </table></div>
      </Carte>}
      {espace === "enseignant" && (
        <Carte titre={t("profil.matieres")}>
          {cours.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("cours.aucunAttribue")}</p> : <ul style={{ margin: 0, paddingLeft: 18 }}>{cours.map((c) => <li key={c.id}>{libelleCours(c)}</li>)}</ul>}
        </Carte>
      )}
      <Carte titre={t("profil.coordonnees")}>
        <FormAction action={actionProfil} succes={t("communs.enregistre")}>
          <div className="form-grid">
            <div className="field"><label htmlFor="p-tel">{t("champs.telephone")}</label><input id="p-tel" className="input" name="telephone" type="tel" defaultValue={u.telephone ?? ""} maxLength={30} /></div>
            <div className="field"><label htmlFor="p-lang">{t("champs.langue")}</label><select id="p-lang" className="input" name="langue" defaultValue={u.langue}><option value="fr">Français</option><option value="en">English</option></select><span className="hint">{t("profil.aideLangue")}</span></div>
          </div>
          <div><Envoyer>{t("communs.enregistrer")}</Envoyer></div>
        </FormAction>
      </Carte>
    </>
  );
}
