import { getTranslations } from "next-intl/server";
import { actionAttribuer, actionCreerCours } from "@/app/actions/pedagogie";
import { Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Repli, libelleCours } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { acteurEnseignant, acteurEtudiant, sectionsPour } from "@/lib/pedagogie/acces";
import { coursEnseignant, coursEtudiant, noms } from "@/lib/pedagogie/lecture";
import { enseignantsAttribuables, organisationSection } from "@/lib/pedagogie/organisation";

export default async function Page({ params, searchParams }: PageProps<"/[locale]/[espace]/cours">) {
  const { espace, session } = await pageEspace(params, ["section", "enseignant", "etudiant"] as const, "REFERENTIEL");
  const t = await getTranslations("peda");
  const filtre = String((await searchParams).section ?? "");

  if (espace === "enseignant") {
    const cours = await coursEnseignant(acteurEnseignant(session));
    const sections = [...new Map(cours.map((c) => [c.section.id, c.section.nom])).entries()];
    const vus = filtre ? cours.filter((c) => c.sectionId === filtre) : cours;
    return (
      <>
        <EnTete titre={t("cours.mesCours")} sousTitre={t("cours.introEnseignant")} />
        {sections.length > 1 && (
          <div className="chips" style={{ marginBottom: 16 }}>
            <Link className={`chip${!filtre ? " is-active" : ""}`} href="/enseignant/cours">{t("communs.toutesSections")}</Link>
            {sections.map(([id, nom]) => <Link key={id} className={`chip${filtre === id ? " is-active" : ""}`} href={`/enseignant/cours?section=${id}`}>{nom}</Link>)}
          </div>
        )}
        {vus.length === 0 ? <Vide texte={t("cours.aucunAttribue")} /> : (
          <div className="card table-wrap"><table className="table table--stack">
            <thead><tr><th>{t("colonnes.cours")}</th><th>{t("colonnes.section")}</th><th>{t("colonnes.promotion")}</th><th>{t("colonnes.etudiants")}</th><th>{t("colonnes.supports")}</th><th>{t("colonnes.evaluations")}</th><th /></tr></thead>
            <tbody>{vus.map((c) => (
              <tr key={c.id}>
                <td data-label={t("colonnes.cours")}><strong>{c.matiere.intitule}</strong><br /><span className="muted">S{c.semestre} · {c.annee.libelle}</span></td>
                <td data-label={t("colonnes.section")}>{c.section.nom}</td><td data-label={t("colonnes.promotion")}>{c.promotion.libelle}</td>
                <td data-label={t("colonnes.etudiants")}>{c.effectif}</td><td data-label={t("colonnes.supports")}>{c._count.supports}</td><td data-label={t("colonnes.evaluations")}>{c._count.activites}</td>
                <td><Link className="btn btn--outline btn--sm" href={`/enseignant/cours/${c.id}`}>{t("communs.ouvrir")}</Link></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </>
    );
  }

  if (espace === "etudiant") {
    const cours = await coursEtudiant(await acteurEtudiant(session));
    const n = await noms(cours.flatMap((c) => c.affectations.map((a) => a.enseignantId)));
    return (
      <>
        <EnTete titre={t("cours.mesCours")} />
        {cours.length === 0 ? <Vide texte={t("cours.aucunEtudiant")} /> : (
          <div className="card table-wrap"><table className="table table--stack">
            <thead><tr><th>{t("colonnes.cours")}</th><th>{t("colonnes.semestre")}</th><th>{t("colonnes.enseignants")}</th><th>{t("colonnes.supports")}</th><th /></tr></thead>
            <tbody>{cours.map((c) => (
              <tr key={c.id}>
                <td data-label={t("colonnes.cours")}><strong>{c.matiere.intitule}</strong></td><td data-label={t("colonnes.semestre")}>S{c.semestre}</td>
                <td data-label={t("colonnes.enseignants")}>{c.affectations.map((a) => n.get(a.enseignantId)).join(", ") || "—"}</td>
                <td data-label={t("colonnes.supports")}>{c._count.supports}</td>
                <td><Link className="btn btn--outline btn--sm" href={`/etudiant/cours/${c.id}`}>{t("communs.ouvrir")}</Link></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </>
    );
  }

  // Section : création des cours et attribution aux enseignants.
  const sections = await sectionsPour(session, "REFERENTIEL");
  const o = await organisationSection(sections);
  const n = await noms(o.cours.flatMap((c) => c.affectations.map((a) => a.enseignantId)));
  const attribuables = new Map(await Promise.all(sections.map(async (s) => [s, await enseignantsAttribuables(s)] as const)));
  const nomsSections = new Map(session.utilisateur.rattachements.map((r) => [r.sectionId, r.section.nom]));
  return (
    <>
      <EnTete titre={t("cours.titreSection")} sousTitre={o.annee ? t("cours.annee", { annee: o.annee.libelle }) : t("cours.sansAnnee")} />
      {sections.map((sid) => {
        const matieres = o.matieres.filter((m) => m.sectionId === sid && m.actif);
        const promotions = o.promotions.filter((p) => p.sectionId === sid && p.actif);
        return (
          <Repli key={sid} titre={`${t("cours.nouveau")} — ${nomsSections.get(sid) ?? ""}`} ouvert={o.cours.length === 0}>
            {matieres.length === 0 ? <p className="muted">{t("cours.creerMatiereDabord")} <Link href="/section/matieres">{t("cours.versMatieres")}</Link></p> : (
              <FormAction action={actionCreerCours.bind(null, sid)} succes={t("cours.cree")} reinitialiser>
                <div className="form-grid">
                  <div className="field"><label htmlFor={`m-${sid}`}>{t("champs.matiereId")}</label><select id={`m-${sid}`} className="input" name="matiereId" required>{matieres.map((m) => <option key={m.id} value={m.id}>{m.intitule}</option>)}</select></div>
                  <div className="field"><label htmlFor={`p-${sid}`}>{t("champs.promotionId")}</label><select id={`p-${sid}`} className="input" name="promotionId" required>{promotions.map((p) => <option key={p.id} value={p.id}>{p.libelle}</option>)}</select></div>
                  <div className="field"><label htmlFor={`s-${sid}`}>{t("champs.semestre")}</label><select id={`s-${sid}`} className="input" name="semestre"><option value="1">S1</option><option value="2">S2</option></select></div>
                  <div className="field"><label htmlFor={`v-${sid}`}>{t("champs.volumeHoraire")}</label><input id={`v-${sid}`} className="input" name="volumeHoraire" type="number" min="1" /></div>
                </div>
                <div><Envoyer>{t("cours.creer")}</Envoyer></div>
              </FormAction>
            )}
          </Repli>
        );
      })}
      {o.cours.length === 0 ? <Vide texte={t("cours.aucunSection")} /> : (
        <div className="card table-wrap"><table className="table table--stack">
          <thead><tr><th>{t("colonnes.cours")}</th><th>{t("colonnes.section")}</th><th>{t("colonnes.enseignants")}</th><th>{t("colonnes.attribuer")}</th><th /></tr></thead>
          <tbody>{o.cours.map((c) => {
            const libres = (attribuables.get(c.sectionId) ?? []).filter((e) => !c.affectations.some((a) => a.enseignantId === e.id));
            return (
              <tr key={c.id}>
                <td data-label={t("colonnes.cours")}><strong>{libelleCours(c, false)}</strong><br /><span className="muted">{c.annee.libelle}</span></td>
                <td data-label={t("colonnes.section")}>{c.section.nom}</td>
                <td data-label={t("colonnes.enseignants")}>{c.affectations.length ? c.affectations.map((a) => <div key={a.id}>{n.get(a.enseignantId)}</div>) : <Badge ton="warning">{t("cours.sansEnseignant")}</Badge>}</td>
                <td data-label={t("colonnes.attribuer")}>{libres.length ? (
                  <FormAction action={actionAttribuer.bind(null, c.id)} succes={t("cours.attribue")} className="" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <select className="input" name="enseignantId" aria-label={t("colonnes.attribuer")} style={{ minWidth: 180 }}>{libres.map((e) => <option key={e.id} value={e.id}>{e.prenom} {e.nom}</option>)}</select>
                    <Envoyer petit>{t("cours.attribuer")}</Envoyer>
                  </FormAction>
                ) : <span className="muted">{t("cours.aucunEnseignantDispo")}</span>}</td>
                <td><Link className="btn btn--outline btn--sm" href={`/section/cours/${c.id}`}>{t("communs.ouvrir")}</Link></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </>
  );
}
