import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  actionAjouterQuestion, actionCreerActivite, actionEtapeActivite, actionModifierActivite, actionModifierQuestion, actionProposerIA, actionQuestion,
} from "@/app/actions/pedagogie";
import { BoutonAction, EditeurQuestion, Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Carte, Repli, libelleCours, tonActivite } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Alerte } from "@/components/comptes/Formulaire";
import { Link } from "@/i18n/navigation";
import type { SessionLue } from "@/lib/auth/session";
import { ErreurMetier } from "@/lib/comptes/commun";
import { db } from "@/lib/db";
import { dateHeure } from "@/lib/format";
import { acteurEnseignant, exigerCoursEnseignant } from "@/lib/pedagogie/acces";
import { etatActivite, noteSurBareme } from "@/lib/pedagogie/activites";
import { iaConfiguree, TYPES_IA } from "@/lib/pedagogie/ia";
import { activitesEnseignant, coursEnseignant, etudiantsDuCours } from "@/lib/pedagogie/lecture";

type Type = "EXERCICE" | "INTERROGATION";
const segment = (t: Type) => (t === "EXERCICE" ? "exercices" : "interrogations");
/** Valeur pour <input type="datetime-local"> (heure locale de Kinshasa, UTC+1). */
function versLocal(d: Date | null) {
  if (!d) return "";
  const k = new Date(d.getTime() + 60 * 60_000);
  return k.toISOString().slice(0, 16);
}

function ChampsActivite({ t, type, cours, valeurs, verrous }: { t: Awaited<ReturnType<typeof getTranslations>>; type: Type; cours: { id: string; libelle: string }[]; valeurs?: { coursId: string; titre: string; description: string | null; ouvreLe: Date | null; fermeLe: Date | null; dureeMinutes: number | null; nombreQuestions: number | null; baremeMax: unknown }; verrous?: boolean }) {
  return (
    <>
      <input type="hidden" name="type" value={type} />
      <div className="field"><label htmlFor="a-cours">{t("champs.coursId")}</label>
        {valeurs ? <><input type="hidden" name="coursId" value={valeurs.coursId} /><input id="a-cours" className="input" disabled value={cours.find((c) => c.id === valeurs.coursId)?.libelle ?? ""} /></> :
          <select id="a-cours" className="input" name="coursId" required>{cours.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}</select>}
      </div>
      <div className="field"><label htmlFor="a-titre">{t("champs.titre")}</label><input id="a-titre" className="input" name="titre" required maxLength={200} defaultValue={valeurs?.titre} /></div>
      <div className="field"><label htmlFor="a-cons">{t("champs.consignes")}</label><textarea id="a-cons" className="input" name="description" rows={4} style={{ height: "auto", paddingTop: 10 }} defaultValue={valeurs?.description ?? ""} /></div>
      <div className="form-grid">
        <div className="field"><label htmlFor="a-ouv">{t("champs.ouvreLe")}</label><input id="a-ouv" className="input" type="datetime-local" name="ouvreLe" defaultValue={versLocal(valeurs?.ouvreLe ?? null)} readOnly={verrous} /><span className="hint">{t("activites.aideOuverture")}</span></div>
        <div className="field"><label htmlFor="a-fer">{t("champs.fermeLe")}</label><input id="a-fer" className="input" type="datetime-local" name="fermeLe" defaultValue={versLocal(valeurs?.fermeLe ?? null)} /></div>
        <div className="field"><label htmlFor="a-dur">{t("champs.dureeMinutes")}{type === "INTERROGATION" && <span className="req"> *</span>}</label><input id="a-dur" className="input" type="number" min="1" max="600" name="dureeMinutes" defaultValue={valeurs?.dureeMinutes ?? (type === "INTERROGATION" ? 30 : "")} readOnly={verrous} /><span className="hint">{t("activites.aideDuree")}</span></div>
        <div className="field"><label htmlFor="a-nb">{t("champs.nombreQuestions")}</label><input id="a-nb" className="input" type="number" min="1" max="200" name="nombreQuestions" defaultValue={valeurs?.nombreQuestions ?? ""} /></div>
        <div className="field"><label htmlFor="a-bar">{t("champs.baremeMax")}</label><input id="a-bar" className="input" type="number" min="1" step="0.5" name="baremeMax" defaultValue={valeurs?.baremeMax ? String(valeurs.baremeMax) : ""} /><span className="hint">{t("activites.aideBareme")}</span></div>
      </div>
    </>
  );
}

/** Liste des exercices ou des interrogations de l'enseignant, avec création. */
export async function EcranActivites({ session, locale, type, coursPreselectionne }: { session: SessionLue; locale: string; type: Type; coursPreselectionne?: string }) {
  const t = await getTranslations("peda");
  const a = acteurEnseignant(session);
  const [cours, activites] = await Promise.all([coursEnseignant(a), activitesEnseignant(a, type)]);
  const options = cours.map((c) => ({ id: c.id, libelle: libelleCours(c) })).sort((x, y) => (x.id === coursPreselectionne ? -1 : y.id === coursPreselectionne ? 1 : 0));
  return (
    <>
      <EnTete titre={t(type === "EXERCICE" ? "activites.titreExercices" : "activites.titreInterrogations")} sousTitre={t(type === "EXERCICE" ? "activites.introExercices" : "activites.introInterrogations")} />
      {cours.length === 0 ? <Vide texte={t("cours.aucunAttribue")} /> : (
        <Repli titre={t(type === "EXERCICE" ? "activites.creerExercice" : "activites.creerInterrogation")} ouvert={!!coursPreselectionne || activites.length === 0}>
          <FormAction action={actionCreerActivite.bind(null, locale)}>
            <ChampsActivite t={t} type={type} cours={options} />
            <div><Envoyer>{t("activites.creerBrouillon")}</Envoyer></div>
          </FormAction>
        </Repli>
      )}
      {activites.length === 0 ? <Vide texte={t("activites.aucune")} /> : (
        <div className="card table-wrap"><table className="table table--stack">
          <thead><tr><th>{t("colonnes.titre")}</th><th>{t("colonnes.cours")}</th><th>{t("colonnes.periode")}</th><th>{t("colonnes.questions")}</th><th>{t("colonnes.copies")}</th><th>{t("colonnes.statut")}</th><th /></tr></thead>
          <tbody>{activites.map((x) => {
            const etat = etatActivite(x);
            const aCorriger = x.tentatives.filter((y) => y.statutCorrection === "A_CORRIGER").length;
            return (
              <tr key={x.id}>
                <td data-label={t("colonnes.titre")}><strong>{x.titre}</strong>{x.resultatsPubliesLe && <><br /><Badge ton="success">{t("activites.resultatsPublies")}</Badge></>}</td>
                <td data-label={t("colonnes.cours")}>{libelleCours(x.cours)}</td>
                <td data-label={t("colonnes.periode")}>{x.ouvreLe ? dateHeure(x.ouvreLe, locale) : "—"}<br />{x.fermeLe ? `→ ${dateHeure(x.fermeLe, locale)}` : ""}</td>
                <td data-label={t("colonnes.questions")}>{x._count.questions}{x.nombreQuestions ? ` / ${x.nombreQuestions}` : ""}</td>
                <td data-label={t("colonnes.copies")}>{x.tentatives.length}{aCorriger ? <> · <Badge ton="warning">{t("corrections.aCorrigerN", { n: aCorriger })}</Badge></> : null}</td>
                <td data-label={t("colonnes.statut")}><Badge ton={tonActivite(etat)}>{t(`activites.etats.${etat}`)}</Badge></td>
                <td><Link className="btn btn--outline btn--sm" href={`/enseignant/${segment(type)}/${x.id}`}>{t("communs.ouvrir")}</Link></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </>
  );
}

/** Détail d'une évaluation : paramètres, questions (y compris propositions de l'IA), circuit et résultats. */
export async function EcranActivite({ session, locale, id, type }: { session: SessionLue; locale: string; id: string; type: Type }) {
  const t = await getTranslations("peda");
  const a = acteurEnseignant(session);
  const act = await db.activite.findUnique({
    where: { id },
    include: { questions: { orderBy: { ordre: "asc" }, include: { choix: true, reponsesAcceptees: true } }, tentatives: { where: { soumiseLe: { not: null } } } },
  });
  if (!act || act.type !== type) notFound();
  let cours;
  try { cours = await exigerCoursEnseignant(a, act.coursId); } catch (e) { if (e instanceof ErreurMetier) notFound(); throw e; }
  const etat = etatActivite(act);
  const modifiables = act.statut !== "CLOTUREE" && act.tentatives.length === 0;
  const totalPoints = act.questions.reduce((n, q) => n + Number(q.points), 0);
  const iaEnAttente = act.questions.filter((q) => !q.valideeLe).length;
  const effectif = (await etudiantsDuCours(cours)).length;
  const aCorriger = act.tentatives.filter((x) => x.statutCorrection === "A_CORRIGER").length;
  const scores = act.tentatives.filter((x) => x.scoreFinal !== null).map((x) => noteSurBareme(Number(x.scoreFinal), act.questions, act.baremeMax));
  const bareme = act.baremeMax ? Number(act.baremeMax) : totalPoints;
  const moyenne = scores.length ? Math.round((scores.reduce((n, x) => n + x, 0) / scores.length) * 100) / 100 : null;
  const libelle = libelleCours(cours);
  return (
    <>
      <EnTete titre={act.titre} sousTitre={`${t(`activites.types.${act.type}`)} · ${libelle}`} actions={<Badge ton={tonActivite(etat)}>{t(`activites.etats.${etat}`)}</Badge>} />

      <Carte titre={t("activites.circuit")} sousTitre={t("activites.circuitAide")}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
          {act.statut === "BROUILLON" && <BoutonAction action={actionEtapeActivite.bind(null, id)} op="publier" libelle={t("activites.publier")} variante="primary" confirmer={t("activites.confirmerPublier", { n: effectif })} succes={t("activites.publiee")} />}
          {act.statut === "PUBLIEE" && <BoutonAction action={actionEtapeActivite.bind(null, id)} op="cloturer" libelle={t("activites.cloturer")} variante="danger-outline" confirmer={t("activites.confirmerCloturer")} succes={t("activites.cloturee")} />}
          {act.statut !== "BROUILLON" && !act.resultatsPubliesLe && <BoutonAction action={actionEtapeActivite.bind(null, id)} op="resultats" libelle={t("activites.publierResultats")} variante="success" confirmer={t("activites.confirmerResultats")} succes={t("activites.resultatsPublies")} />}
          {act.tentatives.length > 0 && <Link className="btn btn--outline btn--sm" href={`/enseignant/corrections?activite=${id}`}>{t("corrections.voirCopies")}</Link>}
        </div>
        {iaEnAttente > 0 && <div style={{ marginTop: 12 }}><Alerte type="warning">{t("ia.aValider", { n: iaEnAttente })}</Alerte></div>}
        <div className="muted" style={{ marginTop: 12, fontSize: 13.5 }}>
          {t("activites.resume", { questions: act.questions.length, points: totalPoints, bareme, copies: act.tentatives.length, effectif })}
          {aCorriger > 0 && ` · ${t("corrections.aCorrigerN", { n: aCorriger })}`}
          {moyenne !== null && ` · ${t("activites.moyenne", { moyenne, bareme })}`}
          {act.resultatsPubliesLe && ` · ${t("activites.resultatsPubliesLe", { date: dateHeure(act.resultatsPubliesLe, locale) })}`}
        </div>
      </Carte>

      {act.statut !== "CLOTUREE" && (
        <Repli titre={t("activites.parametres")}>
          {act.statut === "PUBLIEE" && <Alerte type="info">{t("activites.modifPubliee")}</Alerte>}
          <FormAction action={actionModifierActivite.bind(null, id)} succes={t("communs.enregistre")}>
            <ChampsActivite t={t} type={type} cours={[{ id: cours.id, libelle }]} valeurs={act} verrous={act.statut === "PUBLIEE" && act.tentatives.length > 0} />
            <div><Envoyer>{t("communs.enregistrer")}</Envoyer></div>
          </FormAction>
        </Repli>
      )}

      {modifiables && (
        <>
          <Repli titre={t("questions.ajouter")} ouvert={act.questions.length === 0}>
            <EditeurQuestion action={actionAjouterQuestion.bind(null, id)} succes={t("questions.ajoutee")} bouton={t("questions.ajouter")} />
          </Repli>
          {act.statut === "BROUILLON" && (
            <Repli titre={t("ia.titre")}>
              {!iaConfiguree() ? <Alerte type="info">{t("ia.nonConfiguree")}</Alerte> : (
                <FormAction action={actionProposerIA.bind(null, id)} succes={t("ia.proposees")} multipart>
                  <p className="muted" style={{ margin: 0 }}>{t("ia.intro")}</p>
                  <div className="field"><label htmlFor="ia-pdf">{t("ia.pdf")}</label><input id="ia-pdf" className="input" type="file" name="pdf" accept=".pdf,application/pdf" required /></div>
                  <div className="form-grid">
                    <div className="field"><label htmlFor="ia-n">{t("ia.nombre")}</label><input id="ia-n" className="input" type="number" name="nombre" min="1" max="20" defaultValue={act.nombreQuestions ? Math.min(20, Math.max(1, act.nombreQuestions - act.questions.length)) : 5} /></div>
                  </div>
                  <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>{t("ia.types")}</legend>
                    <div className="chips">{TYPES_IA.map((x) => <label key={x} className="chip"><input type="checkbox" name="types" value={x} defaultChecked={x !== "DEVELOPPEE"} />{t(`questions.types.${x}`)}</label>)}</div></fieldset>
                  <div className="field"><label htmlFor="ia-c">{t("ia.consigne")}</label><input id="ia-c" className="input" name="consigne" maxLength={500} placeholder={t("ia.consigneExemple")} /></div>
                  <div><Envoyer>{t("ia.proposer")}</Envoyer></div>
                  <span className="hint muted">{t("ia.controle")}</span>
                </FormAction>
              )}
            </Repli>
          )}
        </>
      )}

      <Carte titre={`${t("questions.titre")} (${act.questions.length}${act.nombreQuestions ? ` / ${act.nombreQuestions}` : ""})`}>
        {act.questions.length === 0 ? <p className="muted">{t("questions.aucune")}</p> : act.questions.map((q) => (
          <div key={q.id} className={`question-bloc${q.origineIA && !q.valideeLe ? " question-bloc--ia" : ""}`} style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <strong>{t("questions.numero", { n: q.ordre })} · {t(`questions.types.${q.type}`)} · {t("questions.pointsN", { n: Number(q.points) })}</strong>
              <span>{q.origineIA && <Badge ton={q.valideeLe ? "success" : "warning"}>{q.valideeLe ? t("ia.validee") : t("ia.aValiderBadge")}</Badge>}</span>
            </div>
            <p style={{ whiteSpace: "pre-wrap", margin: "6px 0" }}>{q.enonce}</p>
            {q.choix.length > 0 && <ul style={{ margin: "0 0 6px", paddingLeft: 18 }}>{q.choix.map((c) => <li key={c.id} style={{ color: c.correct ? "var(--success)" : undefined, fontWeight: c.correct ? 600 : undefined }}>{c.libelle}{c.correct ? " ✓" : ""}</li>)}</ul>}
            {q.reponsesAcceptees.length > 0 && <div className="muted" style={{ fontSize: 13 }}>{t("questions.acceptees")} : {q.reponsesAcceptees.map((r) => r.valeur).join(" · ")}</div>}
            {q.explication && <div className="muted" style={{ fontSize: 13 }}>{t("questions.explication")} : {q.explication}</div>}
            {modifiables && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
                {q.origineIA && !q.valideeLe && <BoutonAction action={actionQuestion.bind(null, q.id)} op="valider" libelle={t("ia.valider")} variante="success" />}
                <details><summary className="btn btn--ghost btn--sm">{t("communs.modifier")}</summary>
                  <EditeurQuestion action={actionModifierQuestion.bind(null, q.id)} succes={t("communs.enregistre")} bouton={q.origineIA && !q.valideeLe ? t("ia.modifierValider") : t("communs.enregistrer")}
                    question={{ type: q.type, enonce: q.enonce, points: Number(q.points), explication: q.explication, choix: q.choix.map((c) => ({ libelle: c.libelle, correct: c.correct })), acceptees: q.reponsesAcceptees.map((r) => r.valeur) }} />
                </details>
                <BoutonAction action={actionQuestion.bind(null, q.id)} op="supprimer" libelle={t("communs.supprimer")} variante="danger-outline" confirmer={t("questions.confirmerSuppression")} />
              </div>
            )}
          </div>
        ))}
        {!modifiables && act.tentatives.length > 0 && <p className="muted">{t("questions.verrouillees")}</p>}
      </Carte>
    </>
  );
}
