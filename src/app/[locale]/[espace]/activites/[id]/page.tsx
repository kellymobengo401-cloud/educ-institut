import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { actionDemarrer, actionSoumettreCopie } from "@/app/actions/pedagogie";
import { Alerte } from "@/components/comptes/Formulaire";
import { PassageActivite } from "@/components/pedagogie/Formulaires";
import { Badge, Carte, tonActivite } from "@/components/pedagogie/Vues";
import { EnTete } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { ErreurMetier } from "@/lib/comptes/commun";
import { db } from "@/lib/db";
import { dateHeure } from "@/lib/format";
import { acteurEtudiant, exigerCoursEtudiant } from "@/lib/pedagogie/acces";
import { etatActivite, limiteTentative, noteSurBareme } from "@/lib/pedagogie/activites";
import { choixDe } from "@/lib/pedagogie/correction";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/activites/[id]">) {
  const { session, locale } = await pageEspace(params, ["etudiant"] as const);
  const { id } = await params;
  const t = await getTranslations("peda");
  const e = await acteurEtudiant(session);
  const act = await db.activite.findUnique({ where: { id }, include: { questions: { orderBy: { ordre: "asc" }, include: { choix: true } } } });
  if (!act || act.statut === "BROUILLON") notFound();
  let cours;
  try { cours = await exigerCoursEtudiant(e, act.coursId); } catch (err) { if (err instanceof ErreurMetier) notFound(); throw err; }
  const tent = await db.tentative.findUnique({ where: { activiteId_etudiantId: { activiteId: id, etudiantId: e.id } }, include: { reponses: true } });
  const etat = etatActivite(act);
  const totalPoints = act.questions.reduce((n, q) => n + Number(q.points), 0);
  const bareme = act.baremeMax ? Number(act.baremeMax) : totalPoints;
  const limite = tent && !tent.soumiseLe ? limiteTentative(act, tent.debutLe) : null;
  const visibles = !!act.resultatsPubliesLe && !!tent?.soumiseLe;

  return (
    <>
      <EnTete titre={act.titre} sousTitre={`${t(`activites.types.${act.type}`)} · ${cours.matiere.intitule}`} actions={<Badge ton={tonActivite(etat)}>{t(`activites.etats.${etat}`)}</Badge>} />
      <Carte titre={t("passage.consignes")}>
        {act.description && <p style={{ whiteSpace: "pre-wrap" }}>{act.description}</p>}
        <ul style={{ margin: 0, paddingLeft: 18 }} className="muted">
          <li>{t("passage.nbQuestions", { n: act.questions.length, points: totalPoints })}</li>
          {act.ouvreLe && <li>{t("passage.ouvreLe", { date: dateHeure(act.ouvreLe, locale) })}</li>}
          {act.fermeLe && <li>{t("activites.clotureLe", { date: dateHeure(act.fermeLe, locale) })}</li>}
          {act.dureeMinutes && <li>{t("passage.chrono", { n: act.dureeMinutes })}</li>}
          <li>{t("passage.uneSeuleRemise")}</li>
        </ul>
      </Carte>

      {!tent && etat === "ouverte" && (
        <form action={actionDemarrer.bind(null, locale, id)}><button className="btn btn--primary btn--lg" type="submit">{act.dureeMinutes ? t("passage.commencerChrono", { n: act.dureeMinutes }) : t("passage.commencer")}</button></form>
      )}
      {!tent && etat === "a_venir" && <Alerte type="info">{t("passage.pasEncoreOuverte")}</Alerte>}
      {!tent && etat === "cloturee" && <Alerte type="warning">{t("passage.fermeeSansCopie")}</Alerte>}

      {tent && !tent.soumiseLe && (
        <PassageActivite action={actionSoumettreCopie.bind(null, id)} limite={limite?.toISOString() ?? null} ok={t("passage.remiseOk")}
          questions={act.questions.map((q) => ({ id: q.id, ordre: q.ordre, type: q.type, enonce: q.enonce, points: Number(q.points), choix: q.choix.map((c) => ({ id: c.id, libelle: c.libelle })) }))} />
      )}

      {tent?.soumiseLe && !visibles && <Alerte type="success">{t("passage.remiseLe", { date: dateHeure(tent.soumiseLe, locale) })} {t("passage.resultatAttente")}</Alerte>}

      {visibles && tent && (
        <Carte titre={t("passage.monResultat")} sousTitre={tent.scoreFinal !== null ? `${noteSurBareme(Number(tent.scoreFinal), act.questions, act.baremeMax)} / ${bareme}` : undefined}>
          {tent.observation && <Alerte type="info">{tent.observation}</Alerte>}
          {act.questions.map((q) => {
            const r = tent.reponses.find((x) => x.questionId === q.id);
            const pts = r?.pointsManuels ?? r?.pointsAuto ?? 0;
            const coches = new Set(choixDe(r?.contenu ?? ""));
            return (
              <div key={q.id} className="question-bloc" style={{ margin: "14px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><strong>{t("questions.numero", { n: q.ordre })}</strong><span>{String(pts)} / {Number(q.points)}</span></div>
                <p style={{ whiteSpace: "pre-wrap", margin: "4px 0" }}>{q.enonce}</p>
                {q.choix.length > 0 ? <ul style={{ margin: 0, paddingLeft: 18 }}>{q.choix.map((c) => <li key={c.id} style={{ color: c.correct ? "var(--success)" : coches.has(c.id) ? "var(--danger)" : undefined, fontWeight: coches.has(c.id) ? 700 : 400 }}>{coches.has(c.id) ? "☑ " : "☐ "}{c.libelle}{c.correct ? " ✓" : ""}</li>)}</ul>
                  : <div style={{ background: "var(--surface)", borderRadius: 8, padding: 8, whiteSpace: "pre-wrap" }}>{r?.contenu || "—"}</div>}
                {r?.observation && <div className="muted" style={{ fontSize: 13 }}>{t("corrections.observation")} : {r.observation}</div>}
                {q.explication && q.type !== "DEVELOPPEE" && <div className="muted" style={{ fontSize: 13 }}>{t("questions.explication")} : {q.explication}</div>}
              </div>
            );
          })}
        </Carte>
      )}
    </>
  );
}
