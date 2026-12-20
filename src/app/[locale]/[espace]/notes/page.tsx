import { getTranslations } from "next-intl/server";
import { actionCreerFeuille } from "@/app/actions/pedagogie";
import { Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Carte, Repli, libelleCours, tonFeuille } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { db } from "@/lib/db";
import { dateCourte } from "@/lib/format";
import { acteurEnseignant, acteurEtudiant, sectionsPour } from "@/lib/pedagogie/acces";
import { activitesEnseignant, coursEnseignant, feuillesEnseignant, noms } from "@/lib/pedagogie/lecture";
import { notesOfficielles } from "@/lib/pedagogie/notes";

export default async function Page({ params, searchParams }: PageProps<"/[locale]/[espace]/notes">) {
  const { espace, session, locale } = await pageEspace(params, ["section", "enseignant", "etudiant"] as const, "NOTES");
  const t = await getTranslations("peda");
  const sp = await searchParams;

  if (espace === "etudiant") {
    const notes = await notesOfficielles(await acteurEtudiant(session));
    const parCours = [...new Map(notes.map((n) => [n.feuille.coursId, `${n.feuille.cours.matiere.intitule} · S${n.feuille.cours.semestre}`])).entries()];
    return (
      <>
        <EnTete titre={t("notes.mesNotes")} sousTitre={t("notes.introEtudiant")} />
        {notes.length === 0 ? <Vide texte={t("notes.aucuneOfficielle")} /> : parCours.map(([cid, nom]) => (
          <Carte key={cid} titre={nom}>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>{t("colonnes.evaluation")}</th><th>{t("colonnes.note")}</th><th>{t("colonnes.sur20")}</th><th>{t("colonnes.observation")}</th><th>{t("colonnes.valideeLe")}</th></tr></thead>
              <tbody>{notes.filter((n) => n.feuille.coursId === cid).map((n) => {
                const b = Number(n.feuille.baremeMax);
                const v = n.valeurValidee === null ? null : Number(n.valeurValidee);
                return (
                  <tr key={n.id}><td>{n.feuille.libelleEvaluation}</td>
                    <td><strong>{v === null ? t("notes.absent") : `${v} / ${b}`}</strong></td>
                    <td>{v === null ? "—" : Math.round((v / b) * 2000) / 100}</td>
                    <td>{n.observationValidee ?? ""}</td><td>{dateCourte(n.valideeLe, locale)}</td></tr>
                );
              })}</tbody>
            </table></div>
          </Carte>
        ))}
      </>
    );
  }

  if (espace === "section") {
    const sections = await sectionsPour(session, "NOTES");
    const feuilles = await db.feuilleNotes.findMany({ where: { sectionId: { in: sections } }, include: { cours: { include: { matiere: true, promotion: true, section: { select: { nom: true } } } }, _count: { select: { notes: true } } }, orderBy: [{ soumiseLe: "desc" }, { creeLe: "desc" }] });
    const n = await noms(feuilles.map((f) => f.enseignantId));
    const aTraiter = feuilles.filter((f) => f.statut === "EN_ATTENTE_VALIDATION" || f.statut === "RECTIFICATION_DEMANDEE");
    const autres = feuilles.filter((f) => !aTraiter.includes(f));
    const tableau = (liste: typeof feuilles) => (
      <div className="table-wrap"><table className="table table--stack">
        <thead><tr><th>{t("colonnes.evaluation")}</th><th>{t("colonnes.cours")}</th><th>{t("colonnes.enseignant")}</th><th>{t("colonnes.notes")}</th><th>{t("colonnes.statut")}</th><th /></tr></thead>
        <tbody>{liste.map((f) => (
          <tr key={f.id}><td data-label={t("colonnes.evaluation")}><strong>{f.libelleEvaluation}</strong><br /><span className="muted">/ {String(f.baremeMax)}</span></td>
            <td data-label={t("colonnes.cours")}>{libelleCours(f.cours)}</td><td data-label={t("colonnes.enseignant")}>{n.get(f.enseignantId)}</td><td data-label={t("colonnes.notes")}>{f._count.notes}</td>
            <td data-label={t("colonnes.statut")}><Badge ton={tonFeuille(f.statut)}>{t(`notes.statuts.${f.statut}`)}</Badge></td>
            <td><Link className="btn btn--outline btn--sm" href={`/section/notes/${f.id}`}>{t("communs.ouvrir")}</Link></td></tr>
        ))}</tbody>
      </table></div>
    );
    return (
      <>
        <EnTete titre={t("notes.validationTitre")} sousTitre={t("notes.introSection")} />
        <Carte titre={`${t("notes.aTraiter")} (${aTraiter.length})`}>{aTraiter.length ? tableau(aTraiter) : <p className="muted">{t("notes.rienATraiter")}</p>}</Carte>
        {autres.length > 0 && <Carte titre={t("notes.autresFeuilles")}>{tableau(autres)}</Carte>}
      </>
    );
  }

  const a = acteurEnseignant(session);
  const [cours, feuilles, activites] = await Promise.all([coursEnseignant(a), feuillesEnseignant(a), activitesEnseignant(a)]);
  const pre = typeof sp.cours === "string" ? sp.cours : "";
  const corrigees = activites.filter((x) => x.resultatsPubliesLe || x.tentatives.length);
  return (
    <>
      <EnTete titre={t("notes.titreEnseignant")} sousTitre={t("notes.introEnseignant")} />
      <div className="alert alert--info" style={{ marginBottom: 16 }}><div>{t("notes.circuit")}</div></div>
      {cours.length === 0 ? <Vide texte={t("cours.aucunAttribue")} /> : (
        <Repli titre={t("notes.nouvelleFeuille")} ouvert={!!pre || feuilles.length === 0}>
          <FormAction action={actionCreerFeuille.bind(null, locale)}>
            <div className="field"><label htmlFor="f-c">{t("champs.coursId")}</label><select id="f-c" className="input" name="coursId" defaultValue={pre}>{cours.map((c) => <option key={c.id} value={c.id}>{libelleCours(c)} ({c.effectif})</option>)}</select></div>
            <div className="form-grid">
              <div className="field"><label htmlFor="f-l">{t("champs.libelleEvaluation")}</label><input id="f-l" className="input" name="libelleEvaluation" required maxLength={150} placeholder={t("notes.exempleLibelle")} /></div>
              <div className="field"><label htmlFor="f-b">{t("champs.baremeMax")}</label><input id="f-b" className="input" name="baremeMax" type="number" min="1" step="0.5" defaultValue="20" required /></div>
            </div>
            {corrigees.length > 0 && <div className="field"><label htmlFor="f-a">{t("champs.activiteId")}</label><select id="f-a" className="input" name="activiteId"><option value="">{t("notes.saisieManuelle")}</option>{corrigees.map((x) => <option key={x.id} value={x.id}>{x.titre} — {x.cours.matiere.intitule} ({x.cours.promotion.libelle})</option>)}</select><span className="hint">{t("notes.aidePrerempli")}</span></div>}
            <div><Envoyer>{t("notes.creerFeuille")}</Envoyer></div>
          </FormAction>
        </Repli>
      )}
      {feuilles.length === 0 ? <Vide texte={t("notes.aucuneFeuille")} /> : (
        <div className="card table-wrap"><table className="table table--stack">
          <thead><tr><th>{t("colonnes.evaluation")}</th><th>{t("colonnes.cours")}</th><th>{t("colonnes.notes")}</th><th>{t("colonnes.statut")}</th><th /></tr></thead>
          <tbody>{feuilles.map((f) => (
            <tr key={f.id}><td data-label={t("colonnes.evaluation")}><strong>{f.libelleEvaluation}</strong><br /><span className="muted">/ {String(f.baremeMax)} · {dateCourte(f.creeLe, locale)}</span></td>
              <td data-label={t("colonnes.cours")}>{libelleCours(f.cours)}</td><td data-label={t("colonnes.notes")}>{f._count.notes}</td>
              <td data-label={t("colonnes.statut")}><Badge ton={tonFeuille(f.statut)}>{t(`notes.statuts.${f.statut}`)}</Badge>{f.motifRetour && <div className="muted" style={{ fontSize: 12.5 }}>{f.motifRetour}</div>}</td>
              <td><Link className="btn btn--outline btn--sm" href={`/enseignant/notes/${f.id}`}>{t("communs.ouvrir")}</Link></td></tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}
