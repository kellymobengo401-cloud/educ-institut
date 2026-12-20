import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  actionAjouterChapitre, actionAjouterCreneau, actionChapitre, actionInfosCours, actionModifierChapitre,
  actionPublierInformation, actionRetirerAttribution, actionRetirerCreneau, actionRetirerInformation,
} from "@/app/actions/pedagogie";
import { BoutonAction, Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Carte, Repli, taille } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { ErreurMetier } from "@/lib/comptes/commun";
import { db } from "@/lib/db";
import { dateCourte, dateHeure } from "@/lib/format";
import { acteurEnseignant, acteurEtudiant, exigerCoursEnseignant, exigerCoursEtudiant, sectionsPour } from "@/lib/pedagogie/acces";
import { etatActivite } from "@/lib/pedagogie/activites";
import { etudiantsDuCours, noms } from "@/lib/pedagogie/lecture";

const JOURS = [1, 2, 3, 4, 5, 6, 7];

export default async function Page({ params }: PageProps<"/[locale]/[espace]/cours/[id]">) {
  const { espace, session, locale } = await pageEspace(params, ["section", "enseignant", "etudiant"] as const, "REFERENTIEL");
  const { id } = await params;
  const t = await getTranslations("peda");
  const tj = await getTranslations("peda.jours");

  let base;
  try {
    if (espace === "enseignant") base = await exigerCoursEnseignant(acteurEnseignant(session), id);
    else if (espace === "etudiant") base = await exigerCoursEtudiant(await acteurEtudiant(session), id);
    else {
      base = await db.cours.findUnique({ where: { id }, include: { matiere: true, promotion: true, section: { select: { id: true, nom: true } } } });
      if (!base || !(await sectionsPour(session, "REFERENTIEL")).includes(base.sectionId)) notFound();
    }
  } catch (e) {
    if (e instanceof ErreurMetier) notFound();
    throw e;
  }
  const c = await db.cours.findUniqueOrThrow({
    where: { id },
    include: {
      chapitres: { where: { archiveLe: null }, orderBy: { ordre: "asc" } },
      informations: { where: { archiveLe: null }, orderBy: { publieLe: "desc" } },
      supports: { where: espace === "etudiant" ? { archiveLe: null } : {}, include: { fichier: { select: { nomOriginal: true, taille: true } } }, orderBy: { publieLe: "desc" } },
      activites: { where: espace === "etudiant" ? { statut: { not: "BROUILLON" } } : {}, orderBy: { creeLe: "desc" } },
      affectations: { where: { retireLe: null } },
      creneaux: { where: { archiveLe: null }, orderBy: [{ jour: "asc" }, { heureDebut: "asc" }] },
      annee: true,
    },
  });
  const enseignants = await noms(c.affectations.map((a) => a.enseignantId));
  const etudiants = espace === "etudiant" ? [] : await etudiantsDuCours(c);
  const estEns = espace === "enseignant";

  const sansChapitre = c.supports.filter((s) => !s.chapitreId || !c.chapitres.some((ch) => ch.id === s.chapitreId));
  const ligneSupport = (s: (typeof c.supports)[number]) => (
    <li key={s.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
      <div><a href={`/api/fichiers/${s.fichierId}`} target="_blank" rel="noopener"><strong>{s.titre}</strong></a>{s.archiveLe && <> <Badge ton="neutral">{t("supports.archive")}</Badge></>}
        <div className="muted" style={{ fontSize: 12.5 }}>{s.fichier.nomOriginal} · {taille(s.fichier.taille)} · {dateCourte(s.publieLe, locale)}{s.version > 1 ? ` · v${s.version}` : ""}</div>
        {s.description && <div style={{ fontSize: 13.5 }}>{s.description}</div>}
      </div>
    </li>
  );

  return (
    <>
      <EnTete titre={base.matiere.intitule} sousTitre={`${base.section.nom} · ${base.promotion.libelle} · S${c.semestre} · ${c.annee.libelle}${c.volumeHoraire ? ` · ${c.volumeHoraire} h` : ""}`}
        actions={estEns ? <><Link className="btn btn--outline btn--sm" href={`/enseignant/supports?cours=${c.id}`}>{t("supports.deposer")}</Link><Link className="btn btn--outline btn--sm" href={`/enseignant/exercices?cours=${c.id}`}>{t("activites.creerExercice")}</Link><Link className="btn btn--outline btn--sm" href={`/enseignant/notes?cours=${c.id}`}>{t("notes.nouvelleFeuille")}</Link></> : undefined} />

      <Carte titre={t("cours.presentation")} sousTitre={`${t("colonnes.enseignants")} : ${[...enseignants.values()].join(", ") || "—"}`}>
        {estEns ? (
          <FormAction action={actionInfosCours.bind(null, c.id)} succes={t("communs.enregistre")}>
            <div className="field"><label htmlFor="desc">{t("champs.description")}</label><textarea id="desc" className="input" name="description" rows={4} style={{ height: "auto", paddingTop: 10 }} defaultValue={c.description ?? ""} /></div>
            <div className="field"><label htmlFor="obj">{t("champs.objectifs")}</label><textarea id="obj" className="input" name="objectifs" rows={3} style={{ height: "auto", paddingTop: 10 }} defaultValue={c.objectifs ?? ""} /></div>
            <div><Envoyer>{t("communs.enregistrer")}</Envoyer></div>
          </FormAction>
        ) : (
          <>
            <p style={{ whiteSpace: "pre-wrap" }}>{c.description || <span className="muted">{t("cours.sansDescription")}</span>}</p>
            {c.objectifs && <><h3 style={{ fontSize: 15 }}>{t("champs.objectifs")}</h3><p style={{ whiteSpace: "pre-wrap" }}>{c.objectifs}</p></>}
          </>
        )}
      </Carte>

      {(estEns || c.informations.length > 0) && (
        <Carte titre={t("cours.informations")} sousTitre={estEns ? t("cours.informationsAide") : undefined}>
          {estEns && (
            <Repli titre={t("cours.publierInformation")}>
              <FormAction action={actionPublierInformation.bind(null, c.id)} succes={t("cours.informationPubliee")} reinitialiser>
                <div className="field"><label htmlFor="it">{t("champs.titre")}</label><input id="it" className="input" name="titre" required maxLength={200} /></div>
                <div className="field"><label htmlFor="ic">{t("champs.contenu")}</label><textarea id="ic" className="input" name="contenu" rows={4} required style={{ height: "auto", paddingTop: 10 }} /></div>
                <div><Envoyer>{t("cours.publier")}</Envoyer></div>
              </FormAction>
            </Repli>
          )}
          {c.informations.length === 0 ? <p className="muted">{t("cours.aucuneInformation")}</p> : (
            <ul className="list">{c.informations.map((i) => (
              <li key={i.id} className="list__item" style={{ display: "block" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><strong>{i.titre}</strong><span className="muted" style={{ fontSize: 12.5 }}>{dateHeure(i.publieLe, locale)}</span></div>
                <p style={{ whiteSpace: "pre-wrap", margin: "6px 0" }}>{i.contenu}</p>
                {estEns && <BoutonAction action={actionRetirerInformation.bind(null, i.id)} libelle={t("communs.retirer")} variante="danger-outline" confirmer={t("communs.confirmerRetrait")} />}
              </li>
            ))}</ul>
          )}
        </Carte>
      )}

      <Carte titre={t("cours.chapitres")}>
        {estEns && (
          <Repli titre={t("cours.ajouterChapitre")}>
            <FormAction action={actionAjouterChapitre.bind(null, c.id)} succes={t("cours.chapitreAjoute")} reinitialiser>
              <div className="field"><label htmlFor="ct">{t("champs.titre")}</label><input id="ct" className="input" name="titre" required maxLength={200} /></div>
              <div className="field"><label htmlFor="cd">{t("champs.description")}</label><textarea id="cd" className="input" name="description" rows={2} style={{ height: "auto", paddingTop: 10 }} /></div>
              <div><Envoyer>{t("communs.ajouter")}</Envoyer></div>
            </FormAction>
          </Repli>
        )}
        {c.chapitres.length === 0 && <p className="muted">{t("cours.aucunChapitre")}</p>}
        {c.chapitres.map((ch, k) => (
          <div key={ch.id} style={{ borderTop: k ? "1px solid var(--border)" : 0, padding: "12px 0" }}>
            <h3 style={{ fontSize: 15.5, margin: "0 0 4px" }}>{ch.ordre}. {ch.titre}</h3>
            {ch.description && <p className="muted" style={{ margin: "0 0 6px", whiteSpace: "pre-wrap" }}>{ch.description}</p>}
            <ul className="list">{c.supports.filter((s) => s.chapitreId === ch.id).map(ligneSupport)}</ul>
            {estEns && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
                <details><summary className="btn btn--ghost btn--sm">{t("communs.modifier")}</summary>
                  <FormAction action={actionModifierChapitre.bind(null, ch.id)} succes={t("communs.enregistre")}>
                    <input className="input" name="titre" defaultValue={ch.titre} aria-label={t("champs.titre")} required />
                    <textarea className="input" name="description" rows={2} defaultValue={ch.description ?? ""} aria-label={t("champs.description")} style={{ height: "auto", paddingTop: 10 }} />
                    <div><Envoyer petit>{t("communs.enregistrer")}</Envoyer></div>
                  </FormAction>
                </details>
                {k > 0 && <BoutonAction action={actionChapitre.bind(null, ch.id)} op="haut" libelle="↑" variante="ghost" />}
                {k < c.chapitres.length - 1 && <BoutonAction action={actionChapitre.bind(null, ch.id)} op="bas" libelle="↓" variante="ghost" />}
                <BoutonAction action={actionChapitre.bind(null, ch.id)} op="archiver" libelle={t("communs.retirer")} variante="danger-outline" confirmer={t("cours.confirmerChapitre")} />
              </div>
            )}
          </div>
        ))}
        {sansChapitre.length > 0 && <><h3 style={{ fontSize: 15.5 }}>{t("cours.autresSupports")}</h3><ul className="list">{sansChapitre.map(ligneSupport)}</ul></>}
      </Carte>

      <Carte titre={t("cours.evaluations")}>
        {c.activites.length === 0 ? <p className="muted">{t("activites.aucune")}</p> : (
          <ul className="list">{c.activites.map((a) => {
            const etat = etatActivite(a);
            const lien = espace === "etudiant" ? `/etudiant/activites/${a.id}` : espace === "enseignant" ? `/enseignant/${a.type === "EXERCICE" ? "exercices" : "interrogations"}/${a.id}` : null;
            return (
              <li key={a.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div>{lien ? <Link href={lien}><strong>{a.titre}</strong></Link> : <strong>{a.titre}</strong>} <span className="muted">· {t(`activites.types.${a.type}`)}</span>
                  <div className="muted" style={{ fontSize: 12.5 }}>{a.fermeLe ? t("activites.clotureLe", { date: dateHeure(a.fermeLe, locale) }) : t("activites.sansCloture")}</div></div>
                <Badge ton={etat === "ouverte" ? "success" : etat === "a_venir" ? "info" : "neutral"}>{t(`activites.etats.${etat}`)}</Badge>
              </li>
            );
          })}</ul>
        )}
      </Carte>

      <Carte titre={t("cours.emploiDuTemps")}>
        {c.creneaux.length === 0 ? <p className="muted">{t("calendrier.aucunCreneau")}</p> : (
          <ul className="list">{c.creneaux.map((cr) => (
            <li key={cr.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <span><strong>{tj(String(cr.jour))}</strong> · {cr.heureDebut} – {cr.heureFin}{cr.salle ? ` · ${cr.salle}` : ""}</span>
              {espace === "section" && <BoutonAction action={actionRetirerCreneau.bind(null, cr.id)} libelle={t("communs.retirer")} variante="danger-outline" />}
            </li>
          ))}</ul>
        )}
        {espace === "section" && (
          <FormAction action={actionAjouterCreneau.bind(null, c.id)} succes={t("calendrier.creneauAjoute")} reinitialiser className="form-grid" style={{ marginTop: 12, alignItems: "end" }}>
            <div className="field"><label htmlFor="j">{t("champs.jour")}</label><select id="j" className="input" name="jour">{JOURS.map((j) => <option key={j} value={j}>{tj(String(j))}</option>)}</select></div>
            <div className="field"><label htmlFor="hd">{t("champs.heureDebut")}</label><input id="hd" className="input" type="time" name="heureDebut" required /></div>
            <div className="field"><label htmlFor="hf">{t("champs.heureFin")}</label><input id="hf" className="input" type="time" name="heureFin" required /></div>
            <div className="field"><label htmlFor="sa">{t("champs.salle")}</label><input id="sa" className="input" name="salle" maxLength={60} /></div>
            <div><Envoyer>{t("communs.ajouter")}</Envoyer></div>
          </FormAction>
        )}
      </Carte>

      {espace === "section" && (
        <Carte titre={t("colonnes.enseignants")}>
          {c.affectations.length === 0 ? <p className="muted">{t("cours.sansEnseignant")}</p> : (
            <ul className="list">{c.affectations.map((a) => (
              <li key={a.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span>{enseignants.get(a.enseignantId)} <span className="muted">· {t("cours.depuis", { date: dateCourte(a.confirmeLe, locale) })}</span></span>
                <BoutonAction action={actionRetirerAttribution.bind(null, c.id, a.enseignantId)} libelle={t("cours.retirerAttribution")} variante="danger-outline" confirmer={t("cours.confirmerRetraitAttribution")} />
              </li>
            ))}</ul>
          )}
        </Carte>
      )}

      {espace !== "etudiant" && (
        <Carte titre={`${t("cours.etudiantsInscrits")} (${etudiants.length})`}>
          {etudiants.length === 0 ? <Vide texte={t("etudiants.aucun")} /> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>{t("colonnes.nom")}</th><th>{t("colonnes.matricule")}</th></tr></thead>
              <tbody>{etudiants.map((e) => <tr key={e.utilisateurId}><td>{e.utilisateur.nom} {e.utilisateur.postnom ?? ""} {e.utilisateur.prenom}</td><td>{e.matricule ?? "—"}</td></tr>)}</tbody>
            </table></div>
          )}
        </Carte>
      )}
    </>
  );
}
