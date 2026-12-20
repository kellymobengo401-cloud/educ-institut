import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { actionDecisionNotes, actionEtapeFeuille, actionImporterNotes, actionSaisirNotes } from "@/app/actions/pedagogie";
import { Alerte } from "@/components/comptes/Formulaire";
import { BoutonAction, Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Carte, Repli, libelleCours, tonFeuille } from "@/components/pedagogie/Vues";
import { EnTete } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { ErreurMetier } from "@/lib/comptes/commun";
import { db } from "@/lib/db";
import { dateHeure } from "@/lib/format";
import { acteurEnseignant, exigerCoursEnseignant, sectionsPour } from "@/lib/pedagogie/acces";
import { etudiantsDuCours, noms } from "@/lib/pedagogie/lecture";

export default async function Page({ params }: PageProps<"/[locale]/[espace]/notes/[id]">) {
  const { espace, session, locale } = await pageEspace(params, ["section", "enseignant"] as const, "NOTES");
  const { id } = await params;
  const t = await getTranslations("peda");
  const f = await db.feuilleNotes.findUnique({
    where: { id },
    include: { cours: { include: { matiere: true, promotion: true, section: { select: { nom: true } } } }, notes: { include: { versions: { orderBy: { version: "asc" } } } }, historique: { orderBy: { creeLe: "asc" } }, rectifications: { orderBy: { creeLe: "desc" } } },
  });
  if (!f) notFound();
  if (espace === "enseignant") {
    try { await exigerCoursEnseignant(acteurEnseignant(session), f.coursId); } catch (e) { if (e instanceof ErreurMetier) notFound(); throw e; }
  } else if (!(await sectionsPour(session, "NOTES")).includes(f.sectionId)) notFound();

  const etudiants = await etudiantsDuCours(f.cours);
  const parEtudiant = new Map(f.notes.map((n) => [n.etudiantId, n]));
  const anciens = f.notes.filter((n) => !etudiants.some((e) => e.utilisateurId === n.etudiantId));
  const acteurs = await noms([...f.historique.map((h) => h.acteurId), ...f.notes.flatMap((n) => n.versions.map((v) => v.auteurId)), ...anciens.map((n) => n.etudiantId), f.enseignantId]);
  const editable = espace === "enseignant" && ["BROUILLON", "A_CORRIGER", "EN_RECTIFICATION"].includes(f.statut);
  const rectif = f.statut === "EN_RECTIFICATION";
  const bareme = Number(f.baremeMax);
  const saisies = f.notes.filter((n) => n.valeur !== null || n.observation);
  const valeurs = f.notes.filter((n) => n.valeur !== null).map((n) => Number(n.valeur));
  const moyenne = valeurs.length ? Math.round((valeurs.reduce((x, y) => x + y, 0) / valeurs.length) * 100) / 100 : null;
  const manquantes = etudiants.filter((e) => !parEtudiant.has(e.utilisateurId)).length;
  const fmt = (v: unknown) => (v === null || v === undefined ? t("notes.absent") : String(v));

  return (
    <>
      <EnTete titre={f.libelleEvaluation} sousTitre={`${libelleCours(f.cours)} · ${t("notes.surBareme", { bareme })} · ${t("colonnes.enseignant")} : ${acteurs.get(f.enseignantId) ?? ""}`} actions={<Badge ton={tonFeuille(f.statut)}>{t(`notes.statuts.${f.statut}`)}</Badge>} />

      <Carte titre={t("notes.resultats")}>
        <div className="muted" style={{ fontSize: 14 }}>{t("notes.resume", { saisies: saisies.length, total: etudiants.length, manquantes })}{moyenne !== null && ` · ${t("notes.moyenne", { moyenne, bareme })}`}{valeurs.length > 0 && ` · ${t("notes.reussite", { n: valeurs.filter((v) => v >= bareme / 2).length, total: valeurs.length })}`}</div>
        {f.motifRetour && <div style={{ marginTop: 10 }}><Alerte type="warning">{t("notes.motifRetour")} : {f.motifRetour}</Alerte></div>}
        {rectif && <div style={{ marginTop: 10 }}><Alerte type="info">{t("notes.rectificationEnCours")}</Alerte></div>}
        {espace === "enseignant" && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
            {editable && <BoutonAction action={actionEtapeFeuille.bind(null, id)} op="soumettre" libelle={t("notes.soumettre")} variante="primary" confirmer={t("notes.confirmerSoumettre")} succes={t("notes.soumise")} />}
          </div>
        )}
        {espace === "enseignant" && f.statut === "VALIDEE" && (
          <Repli titre={t("notes.demanderRectification")}>
            <FormAction action={actionEtapeFeuille.bind(null, id)} succes={t("notes.rectificationDemandee")}>
              <input type="hidden" name="op" value="rectifier" />
              <div className="field"><label htmlFor="r-m">{t("champs.motif")}</label><textarea id="r-m" className="input" name="motif" rows={3} required minLength={5} style={{ height: "auto", paddingTop: 10 }} /></div>
              <div><Envoyer>{t("notes.envoyerDemande")}</Envoyer></div>
            </FormAction>
          </Repli>
        )}
        {espace === "section" && f.statut === "EN_ATTENTE_VALIDATION" && (
          <FormAction action={actionDecisionNotes.bind(null, id)} succes={t("notes.decisionEnregistree")} style={{ marginTop: 12 }}>
            <div className="field"><label htmlFor="d-m">{t("notes.motifSiRetour")}</label><textarea id="d-m" className="input" name="motif" rows={2} style={{ height: "auto", paddingTop: 10 }} /></div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Envoyer variante="success" nom="decision" valeur="valider">{t("notes.valider")}</Envoyer>
              <Envoyer variante="danger-outline" nom="decision" valeur="retourner">{t("notes.retourner")}</Envoyer>
            </div>
          </FormAction>
        )}
        {espace === "section" && f.statut === "RECTIFICATION_DEMANDEE" && (
          <FormAction action={actionDecisionNotes.bind(null, id)} succes={t("notes.decisionEnregistree")} style={{ marginTop: 12 }}>
            <Alerte type="info">{t("notes.motifDemande")} : {f.rectifications[0]?.motif}</Alerte>
            <div className="field"><label htmlFor="d-r">{t("champs.motif")}</label><textarea id="d-r" className="input" name="motif" rows={2} style={{ height: "auto", paddingTop: 10 }} /></div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Envoyer variante="success" nom="decision" valeur="accepter_rectif">{t("notes.autoriserRectification")}</Envoyer>
              <Envoyer variante="danger-outline" nom="decision" valeur="refuser_rectif">{t("notes.refuserRectification")}</Envoyer>
            </div>
          </FormAction>
        )}
      </Carte>

      <Carte titre={t("notes.saisie")} sousTitre={editable ? t("notes.aideSaisie", { bareme }) : undefined}>
        <FormAction action={actionSaisirNotes.bind(null, id)} succes={t("notes.enregistrees")} className="form-stack notes-saisie">
          {editable && rectif && <div className="field"><label htmlFor="m-r">{t("notes.motifRectification")}</label><input id="m-r" className="input" name="motif" required maxLength={300} /></div>}
          <div className="table-wrap"><table className="table">
            <thead><tr><th>{t("colonnes.nom")}</th><th>{t("colonnes.matricule")}</th><th>{t("colonnes.note")}</th>{f.valideeLe && <th>{t("colonnes.officielle")}</th>}<th>{t("colonnes.observation")}</th><th>{t("colonnes.historique")}</th></tr></thead>
            <tbody>{etudiants.map((e) => {
              const n = parEtudiant.get(e.utilisateurId);
              const courant = n ? (n.valeur === null ? (n.observation ? "ABS" : "") : String(n.valeur)) : "";
              return (
                <tr key={e.utilisateurId}>
                  <td>{e.utilisateur.nom} {e.utilisateur.postnom ?? ""} {e.utilisateur.prenom}</td><td>{e.matricule ?? "—"}</td>
                  <td>{editable ? <input className="input" name={`note:${e.utilisateurId}`} defaultValue={courant} inputMode="decimal" aria-label={t("colonnes.note")} /> : <strong>{n ? fmt(n.valeur) : "—"}</strong>}</td>
                  {f.valideeLe && <td>{n?.valideeLe ? fmt(n.valeurValidee) : "—"}</td>}
                  <td>{editable ? <input className="input" name={`obs:${e.utilisateurId}`} defaultValue={n?.observation ?? ""} maxLength={300} aria-label={t("colonnes.observation")} style={{ maxWidth: 220 }} /> : n?.observation ?? ""}</td>
                  <td style={{ fontSize: 12.5 }} className="muted">{n && n.versions.length > 1 ? n.versions.map((v) => <div key={v.id}>v{v.version} : {fmt(v.valeur)} — {acteurs.get(v.auteurId)}, {dateHeure(v.creeLe, locale)}{v.motif ? ` (${v.motif})` : ""}</div>) : ""}</td>
                </tr>
              );
            })}
            {anciens.map((n) => <tr key={n.id} className="muted"><td>{acteurs.get(n.etudiantId)} ({t("notes.plusInscrit")})</td><td /><td>{fmt(n.valeur)}</td>{f.valideeLe && <td>{n.valideeLe ? fmt(n.valeurValidee) : "—"}</td>}<td>{n.observation}</td><td /></tr>)}
            </tbody>
          </table></div>
          {editable && <div><Envoyer>{t("notes.enregistrer")}</Envoyer></div>}
        </FormAction>
      </Carte>

      {editable && (
        <Repli titre={t("notes.importer")}>
          <FormAction action={actionImporterNotes.bind(null, id)} succes={t("notes.importees")}>
            <p className="muted" style={{ margin: 0 }}>{t("notes.aideImport")}</p>
            {rectif && <div className="field"><label htmlFor="m-i">{t("notes.motifRectification")}</label><input id="m-i" className="input" name="motif" required maxLength={300} /></div>}
            <textarea className="input" name="import" rows={8} required aria-label={t("notes.importer")} placeholder={"ISS-2026-001;14,5\nISS-2026-002;ABS"} style={{ height: "auto", paddingTop: 10, fontFamily: "monospace" }} />
            <div><Envoyer>{t("notes.importerBouton")}</Envoyer></div>
          </FormAction>
        </Repli>
      )}

      <Carte titre={t("notes.historique")}>
        <ul className="list">{f.historique.map((h) => (
          <li key={h.id} className="list__item" style={{ display: "block" }}>
            <strong>{t(`notes.statuts.${h.versStatut}`)}</strong> <span className="muted">— {acteurs.get(h.acteurId)}, {dateHeure(h.creeLe, locale)}</span>
            {h.commentaire && <div style={{ fontSize: 13.5 }}>{h.commentaire}</div>}
          </li>
        ))}</ul>
      </Carte>
    </>
  );
}
