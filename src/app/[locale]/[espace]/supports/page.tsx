import { getTranslations } from "next-intl/server";
import { actionArchiverSupport, actionDeposerSupport, actionModifierSupport } from "@/app/actions/pedagogie";
import { BoutonAction, Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Carte, Repli, libelleCours, taille } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { pageEspace } from "@/lib/auth/page";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { dateCourte } from "@/lib/format";
import { acteurEnseignant, acteurEtudiant, filtreCoursEnseignant, sectionsPour } from "@/lib/pedagogie/acces";
import { EXTENSIONS_ACCEPTEES } from "@/lib/pedagogie/fichiers";
import { coursEnseignant, supportsEtudiant } from "@/lib/pedagogie/lecture";

const ACCEPT = EXTENSIONS_ACCEPTEES.map((e) => `.${e}`).join(",");

export default async function Page({ params, searchParams }: PageProps<"/[locale]/[espace]/supports">) {
  const { espace, session, locale } = await pageEspace(params, ["section", "enseignant", "etudiant"] as const, "SUPPORTS");
  const t = await getTranslations("peda");
  const sp = await searchParams;
  const max = env().FICHIER_MAX_MO;

  if (espace === "etudiant") {
    const supports = await supportsEtudiant(await acteurEtudiant(session));
    const parCours = [...new Map(supports.map((s) => [s.coursId, s.cours.matiere.intitule])).entries()];
    return (
      <>
        <EnTete titre={t("supports.titre")} sousTitre={t("supports.introEtudiant")} />
        {supports.length === 0 ? <Vide texte={t("supports.aucunEtudiant")} /> : parCours.map(([cid, nom]) => (
          <Carte key={cid} titre={nom}>
            <ul className="list">{supports.filter((s) => s.coursId === cid).map((s) => (
              <li key={s.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div><strong>{s.titre}</strong>{s.chapitre && <span className="muted"> · {s.chapitre.titre}</span>}
                  <div className="muted" style={{ fontSize: 12.5 }}>{s.fichier.nomOriginal} · {taille(s.fichier.taille)} · {dateCourte(s.publieLe, locale)}</div>
                  {s.description && <div style={{ fontSize: 13.5 }}>{s.description}</div>}</div>
                <a className="btn btn--outline btn--sm" href={`/api/fichiers/${s.fichierId}`} target="_blank" rel="noopener">{t("supports.ouvrir")}</a>
              </li>
            ))}</ul>
          </Carte>
        ))}
      </>
    );
  }

  if (espace === "section") {
    const sections = await sectionsPour(session, "SUPPORTS");
    const supports = await db.support.findMany({ where: { sectionId: { in: sections } }, include: { fichier: { select: { nomOriginal: true, taille: true } }, cours: { include: { matiere: true, promotion: true, section: { select: { nom: true } } } } }, orderBy: { publieLe: "desc" }, take: 300 });
    return (
      <>
        <EnTete titre={t("supports.titre")} sousTitre={t("supports.introSection")} />
        {supports.length === 0 ? <Vide texte={t("supports.aucun")} /> : (
          <div className="card table-wrap"><table className="table table--stack">
            <thead><tr><th>{t("colonnes.titre")}</th><th>{t("colonnes.cours")}</th><th>{t("colonnes.date")}</th><th>{t("colonnes.statut")}</th><th /></tr></thead>
            <tbody>{supports.map((s) => (
              <tr key={s.id}><td data-label={t("colonnes.titre")}><strong>{s.titre}</strong><br /><span className="muted">{s.fichier.nomOriginal} · {taille(s.fichier.taille)}</span></td>
                <td data-label={t("colonnes.cours")}>{libelleCours(s.cours)}</td><td data-label={t("colonnes.date")}>{dateCourte(s.publieLe, locale)}</td>
                <td data-label={t("colonnes.statut")}><Badge ton={s.archiveLe ? "neutral" : "success"}>{s.archiveLe ? t("supports.archive") : t("supports.publie")}</Badge></td>
                <td><a className="btn btn--outline btn--sm" href={`/api/fichiers/${s.fichierId}`} target="_blank" rel="noopener">{t("supports.ouvrir")}</a></td></tr>
            ))}</tbody>
          </table></div>
        )}
      </>
    );
  }

  // Enseignant
  const a = acteurEnseignant(session);
  const [cours, supports] = await Promise.all([
    coursEnseignant(a),
    db.support.findMany({ where: { cours: filtreCoursEnseignant(a) }, include: { fichier: { select: { nomOriginal: true, taille: true } }, cours: { include: { matiere: true, promotion: true, section: { select: { nom: true } }, chapitres: { where: { archiveLe: null }, orderBy: { ordre: "asc" } } } }, versions: { orderBy: { version: "desc" }, include: { fichier: { select: { nomOriginal: true } } } } }, orderBy: { publieLe: "desc" } }),
  ]);
  const preselection = String(sp.cours ?? "");
  const chapitres = await db.chapitreCours.findMany({ where: { coursId: { in: cours.map((c) => c.id) }, archiveLe: null }, orderBy: [{ coursId: "asc" }, { ordre: "asc" }] });
  const nomCours = new Map(cours.map((c) => [c.id, c.matiere.intitule]));
  const actifs = supports.filter((s) => !s.archiveLe);
  const archives = supports.filter((s) => s.archiveLe);
  const fiche = (s: (typeof supports)[number]) => (
    <li key={s.id} className="list__item" style={{ display: "block" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div><a href={`/api/fichiers/${s.fichierId}`} target="_blank" rel="noopener"><strong>{s.titre}</strong></a>
          <div className="muted" style={{ fontSize: 12.5 }}>{libelleCours(s.cours)} · {s.fichier.nomOriginal} · {taille(s.fichier.taille)} · {dateCourte(s.publieLe, locale)} · v{s.version}</div></div>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <Badge ton={s.archiveLe ? "neutral" : "success"}>{s.archiveLe ? t("supports.archive") : t("supports.publie")}</Badge>
          <BoutonAction action={actionArchiverSupport.bind(null, s.id, !s.archiveLe)} libelle={s.archiveLe ? t("supports.restaurer") : t("supports.archiver")} variante={s.archiveLe ? "outline" : "danger-outline"} confirmer={s.archiveLe ? undefined : t("supports.confirmerArchivage")} />
        </div>
      </div>
      <details style={{ marginTop: 8 }}><summary className="btn btn--ghost btn--sm">{t("supports.modifierRemplacer")}</summary>
        <FormAction action={actionModifierSupport.bind(null, s.id)} succes={t("communs.enregistre")} multipart>
          <div className="field"><label htmlFor={`t-${s.id}`}>{t("champs.titre")}</label><input id={`t-${s.id}`} className="input" name="titre" defaultValue={s.titre} required maxLength={200} /></div>
          <div className="field"><label htmlFor={`d-${s.id}`}>{t("champs.description")}</label><textarea id={`d-${s.id}`} className="input" name="description" rows={2} defaultValue={s.description ?? ""} style={{ height: "auto", paddingTop: 10 }} /></div>
          <div className="field"><label htmlFor={`c-${s.id}`}>{t("champs.chapitreId")}</label><select id={`c-${s.id}`} className="input" name="chapitreId" defaultValue={s.chapitreId ?? ""}><option value="">{t("supports.sansChapitre")}</option>{s.cours.chapitres.map((ch) => <option key={ch.id} value={ch.id}>{ch.ordre}. {ch.titre}</option>)}</select></div>
          <div className="field"><label htmlFor={`f-${s.id}`}>{t("supports.remplacerFichier")}</label><input id={`f-${s.id}`} className="input" type="file" name="fichier" accept={ACCEPT} /><span className="hint">{t("supports.remplacerAide")}</span></div>
          <div><Envoyer petit>{t("communs.enregistrer")}</Envoyer></div>
        </FormAction>
        {s.versions.length > 1 && <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>{t("supports.historique")} : {s.versions.map((v) => <span key={v.id}> <a href={`/api/fichiers/${v.fichierId}`}>v{v.version}</a> ({v.fichier.nomOriginal})</span>)}</div>}
      </details>
    </li>
  );
  return (
    <>
      <EnTete titre={t("supports.titre")} sousTitre={t("supports.introEnseignant")} />
      {cours.length === 0 ? <Vide texte={t("cours.aucunAttribue")} /> : (
        <Repli titre={t("supports.deposer")} ouvert={!!preselection || supports.length === 0}>
          <FormAction action={actionDeposerSupport} succes={t("supports.depose")} multipart reinitialiser>
            <div className="field"><label htmlFor="s-titre">{t("champs.titre")}</label><input id="s-titre" className="input" name="titre" required maxLength={200} /></div>
            <div className="field"><label htmlFor="s-desc">{t("champs.description")}</label><textarea id="s-desc" className="input" name="description" rows={2} style={{ height: "auto", paddingTop: 10 }} /></div>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>{t("supports.destinataires")}</legend>
              <div className="chips">{cours.map((c) => <label key={c.id} className="chip"><input type="checkbox" name="coursIds" value={c.id} defaultChecked={c.id === preselection || cours.length === 1} />{libelleCours(c)} ({c.effectif})</label>)}</div>
              <span className="hint muted" style={{ fontSize: 12.5 }}>{t("supports.destinatairesAide")}</span>
            </fieldset>
            {chapitres.length > 0 && <div className="field"><label htmlFor="s-ch">{t("champs.chapitreId")}</label><select id="s-ch" className="input" name="chapitreId"><option value="">{t("supports.sansChapitre")}</option>{chapitres.map((ch) => <option key={ch.id} value={ch.id}>{nomCours.get(ch.coursId)} — {ch.ordre}. {ch.titre}</option>)}</select></div>}
            <div className="field"><label htmlFor="s-f">{t("champs.fichier")}</label><input id="s-f" className="input" type="file" name="fichier" required accept={ACCEPT} /><span className="hint">{t("supports.formats", { max })}</span></div>
            <div><Envoyer>{t("supports.publier")}</Envoyer></div>
          </FormAction>
        </Repli>
      )}
      <Carte titre={`${t("supports.publies")} (${actifs.length})`}>{actifs.length ? <ul className="list">{actifs.map(fiche)}</ul> : <p className="muted">{t("supports.aucun")}</p>}</Carte>
      {archives.length > 0 && <Carte titre={`${t("supports.archives")} (${archives.length})`}><ul className="list">{archives.map(fiche)}</ul></Carte>}
    </>
  );
}
