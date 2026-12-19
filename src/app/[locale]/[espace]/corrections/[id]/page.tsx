import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { actionCorriger } from "@/app/actions/pedagogie";
import { Alerte } from "@/components/comptes/Formulaire";
import { Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Carte, libelleCours } from "@/components/pedagogie/Vues";
import { EnTete } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { ErreurMetier } from "@/lib/comptes/commun";
import { db } from "@/lib/db";
import { dateHeure } from "@/lib/format";
import { acteurEnseignant, exigerCoursEnseignant } from "@/lib/pedagogie/acces";
import { noteSurBareme } from "@/lib/pedagogie/activites";
import { choixDe, estObjective, type TypeQ } from "@/lib/pedagogie/correction";
import { noms } from "@/lib/pedagogie/lecture";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/corrections/[id]">) {
  const { session, locale } = await pageEspace(params, ["enseignant"] as const);
  const { id } = await params;
  const t = await getTranslations("peda");
  const tent = await db.tentative.findUnique({ where: { id }, include: { activite: { include: { questions: { orderBy: { ordre: "asc" }, include: { choix: true, reponsesAcceptees: true } } } }, reponses: true } });
  if (!tent || !tent.soumiseLe) notFound();
  let cours;
  try { cours = await exigerCoursEnseignant(acteurEnseignant(session), tent.activite.coursId); } catch (e) { if (e instanceof ErreurMetier) notFound(); throw e; }
  const nom = (await noms([tent.etudiantId])).get(tent.etudiantId);
  const matricule = (await db.profilEtudiant.findUnique({ where: { utilisateurId: tent.etudiantId }, select: { matricule: true } }))?.matricule;
  const verrou = !!tent.activite.resultatsPubliesLe;
  const qs = tent.activite.questions;
  const bareme = tent.activite.baremeMax ? Number(tent.activite.baremeMax) : qs.reduce((n, q) => n + Number(q.points), 0);
  return (
    <>
      <EnTete titre={`${nom} — ${tent.activite.titre}`} sousTitre={`${libelleCours(cours)}${matricule ? ` · ${matricule}` : ""} · ${t("corrections.remiseLe", { date: dateHeure(tent.soumiseLe, locale) })}`}
        actions={<Link className="btn btn--outline btn--sm" href={`/enseignant/corrections?activite=${tent.activiteId}`}>{t("corrections.retourListe")}</Link>} />
      <Carte titre={t("corrections.resultat")}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <Badge ton={tent.statutCorrection === "A_CORRIGER" ? "warning" : "success"}>{t(`corrections.statuts.${tent.statutCorrection}`)}</Badge>
          <span>{t("corrections.scoreAuto")} : <strong>{String(tent.scoreAuto ?? 0)}</strong></span>
          {tent.scoreFinal !== null && <span>{t("corrections.scoreFinal")} : <strong>{String(tent.scoreFinal)}</strong> → <strong>{noteSurBareme(Number(tent.scoreFinal), qs, tent.activite.baremeMax)} / {bareme}</strong></span>}
        </div>
        {verrou && <div style={{ marginTop: 10 }}><Alerte type="info">{t("corrections.verrouillee")}</Alerte></div>}
      </Carte>
      <FormAction action={actionCorriger.bind(null, id)} succes={t("corrections.enregistree")}>
        {qs.map((q) => {
          const r = tent.reponses.find((x) => x.questionId === q.id);
          const objective = estObjective(q.type as TypeQ);
          const coches = new Set(choixDe(r?.contenu ?? ""));
          return (
            <div key={q.id} className="card"><div className="card__body stack">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><strong>{t("questions.numero", { n: q.ordre })} · {t(`questions.types.${q.type}`)}</strong><span className="muted">{t("questions.pointsN", { n: Number(q.points) })}</span></div>
              <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{q.enonce}</p>
              {q.choix.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: 18 }}>{q.choix.map((c) => <li key={c.id} style={{ fontWeight: coches.has(c.id) ? 700 : 400, color: c.correct ? "var(--success)" : coches.has(c.id) ? "var(--danger)" : undefined }}>{coches.has(c.id) ? "☑ " : "☐ "}{c.libelle}{c.correct ? ` (${t("corrections.bonne")})` : ""}</li>)}</ul>
              ) : (
                <div style={{ background: "var(--surface)", borderRadius: 8, padding: 10, whiteSpace: "pre-wrap" }}>{r?.contenu?.trim() || <span className="muted">{t("corrections.sansReponse")}</span>}</div>
              )}
              {q.reponsesAcceptees.length > 0 && <div className="muted" style={{ fontSize: 13 }}>{t("questions.acceptees")} : {q.reponsesAcceptees.map((x) => x.valeur).join(" · ")}</div>}
              {q.explication && <div className="muted" style={{ fontSize: 13 }}>{q.type === "DEVELOPPEE" ? t("questions.elementsAttendus") : t("questions.explication")} : {q.explication}</div>}
              <div className="form-grid">
                <div className="field"><label htmlFor={`p-${q.id}`}>{objective ? t("corrections.pointsAjustes", { auto: String(r?.pointsAuto ?? 0) }) : t("corrections.points")}</label>
                  <input id={`p-${q.id}`} className="input" name={`pts:${q.id}`} inputMode="decimal" disabled={verrou} defaultValue={r?.pointsManuels !== null && r?.pointsManuels !== undefined ? String(r.pointsManuels) : ""} placeholder={objective ? String(r?.pointsAuto ?? 0) : `0 – ${Number(q.points)}`} /></div>
                <div className="field"><label htmlFor={`o-${q.id}`}>{t("corrections.observation")}</label><input id={`o-${q.id}`} className="input" name={`obs:${q.id}`} disabled={verrou} maxLength={2000} defaultValue={r?.observation ?? ""} /></div>
              </div>
            </div></div>
          );
        })}
        <div className="field"><label htmlFor="obs-g">{t("corrections.observationGenerale")}</label><textarea id="obs-g" className="input" name="observation" rows={3} disabled={verrou} style={{ height: "auto", paddingTop: 10 }} defaultValue={tent.observation ?? ""} /></div>
        {!verrou && <div><Envoyer>{t("corrections.enregistrer")}</Envoyer></div>}
      </FormAction>
    </>
  );
}
