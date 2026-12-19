import { AlertTriangle, BookOpen, CheckCheck, ClipboardList, FolderOpen, GraduationCap, Layers, Network, SquarePen, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Alerte } from "@/components/comptes/Formulaire";
import { Badge, Carte, Stat, grille, libelleCours, tonActivite } from "@/components/pedagogie/Vues";
import { EnTete } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import type { SessionLue } from "@/lib/auth/session";
import { nomComplet } from "@/lib/comptes/commun";
import { db } from "@/lib/db";
import { dateCourte, dateHeure, tonStatut } from "@/lib/format";
import { acteurEnseignant, acteurEtudiant } from "@/lib/pedagogie/acces";
import { etatActivite } from "@/lib/pedagogie/activites";
import { activitesEtudiant, coursEtudiant, supportsEtudiant, tableauEnseignant } from "@/lib/pedagogie/lecture";
import { notesOfficielles } from "@/lib/pedagogie/notes";

async function DernieresNotifications({ utilisateurId, espace, locale }: { utilisateurId: string; espace: string; locale: string }) {
  const t = await getTranslations();
  const items = await db.notification.findMany({ where: { utilisateurId }, orderBy: { creeLe: "desc" }, take: 6 });
  return (
    <Carte titre={t("peda.tableau.notifications")} actions={<Link className="btn btn--ghost btn--sm" href={`/${espace}/notifications`}>{t("peda.tableau.historique")}</Link>}>
      {items.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("shell.noNotifications")}</p> : (
        <ul className="list">{items.map((n) => {
          const texte = t.has(n.cleMessage) ? t(n.cleMessage, (n.parametres ?? {}) as Record<string, string>) : n.cleMessage;
          const lien = n.lien?.startsWith("/annonces") ? `/${espace}${n.lien}` : n.lien;
          return <li key={n.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10, fontWeight: n.luLe ? 400 : 600 }}><span>{lien ? <Link href={lien}>{texte}</Link> : texte}</span><span className="muted" style={{ fontSize: 12, whiteSpace: "nowrap" }}>{dateHeure(n.creeLe, locale)}</span></li>;
        })}</ul>
      )}
    </Carte>
  );
}

export async function TableauEnseignant({ session, locale }: { session: SessionLue; locale: string }) {
  const t = await getTranslations("peda");
  const g = await getTranslations("gestion");
  const u = session.utilisateur;
  const a = acteurEnseignant(session);
  const [d, profil] = await Promise.all([tableauEnseignant(a), db.profilEnseignant.findUnique({ where: { utilisateurId: u.id } })]);
  const voir = t("tableau.voir");
  return (
    <>
      <EnTete titre={t("tableau.bonjour", { nom: nomComplet(u) })} sousTitre={[profil?.fonctionAcademique, "ISS/KIN"].filter(Boolean).join(" · ")} />
      {session.acces.renouvelables.length > 0 && <div style={{ marginBottom: 16 }}><Alerte type="warning">{t("tableau.renouvellement")} <Link href="/enseignant/renouvellement">{t("sections.renouveler")}</Link></Alerte></div>}
      <div style={grille}>
        <Stat icone={Network} teinte="tint-blue" label={t("tableau.sections")} valeur={a.sections.length} lien="/enseignant/mes-sections" voir={voir} />
        <Stat icone={Layers} teinte="tint-teal" label={t("tableau.promotions")} valeur={d.promotions} lien="/enseignant/mes-sections" voir={voir} />
        <Stat icone={BookOpen} teinte="tint-green" label={t("tableau.cours")} valeur={d.cours.length} lien="/enseignant/cours" voir={voir} />
        <Stat icone={Users} teinte="tint-blue" label={t("tableau.etudiants")} valeur={d.etudiants} lien="/enseignant/etudiants" voir={voir} />
        <Stat icone={SquarePen} teinte="tint-green" label={t("tableau.evaluationsEnCours")} valeur={d.enCours.length} lien="/enseignant/exercices" voir={voir} />
        <Stat icone={CheckCheck} teinte={d.aCorriger ? "tint-orange" : "tint-green"} label={t("tableau.aCorriger")} valeur={d.aCorriger} lien="/enseignant/corrections" voir={voir} />
        <Stat icone={ClipboardList} teinte="tint-orange" label={t("tableau.notesEnAttente")} valeur={d.notesEnAttente} lien="/enseignant/notes" voir={voir} />
        <Stat icone={AlertTriangle} teinte={d.notesARetravailler ? "tint-red" : "tint-green"} label={t("tableau.notesAFinaliser")} valeur={d.notesARetravailler} lien="/enseignant/notes" voir={voir} />
      </div>
      <div className="grid-2" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 18 }}>
        <div>
          <Carte titre={t("tableau.sectionsRattachement")}>
            <ul className="list">{u.rattachements.filter((r) => r.valideDepuis || r.statut !== "REJETE").map((r) => (
              <li key={r.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span><strong>{r.section.nom}</strong><br /><span className="muted" style={{ fontSize: 12.5 }}>{t("sections.expireLe")} : {dateCourte(r.valideJusquau, locale)}</span></span>
                <Badge ton={session.acces.sections.includes(r.sectionId) ? "success" : tonStatut(r.statut)}>{session.acces.sections.includes(r.sectionId) ? t("sections.accesOuvert") : g(`statuts.${r.statut}`)}</Badge>
              </li>
            ))}</ul>
          </Carte>
          <Carte titre={t("tableau.mesCours")} actions={<Link className="btn btn--ghost btn--sm" href="/enseignant/cours">{voir}</Link>}>
            {d.cours.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("cours.aucunAttribue")}</p> : (
              <ul className="list">{d.cours.slice(0, 8).map((c) => <li key={c.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><Link href={`/enseignant/cours/${c.id}`}>{libelleCours(c)}</Link><span className="muted">{t("tableau.nEtudiants", { n: c.effectif })}</span></li>)}</ul>
            )}
          </Carte>
        </div>
        <div>
          <Carte titre={t("tableau.echeances")} actions={<Link className="btn btn--ghost btn--sm" href="/enseignant/emploi-du-temps">{t("tableau.calendrier")}</Link>}>
            {d.echeances.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("calendrier.aucuneEcheance")}</p> : (
              <ul className="list">{d.echeances.map((x) => (
                <li key={x.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span><Link href={`/enseignant/${x.type === "EXERCICE" ? "exercices" : "interrogations"}/${x.id}`}><strong>{x.titre}</strong></Link><br /><span className="muted" style={{ fontSize: 12.5 }}>{x.cours.matiere.intitule} · {dateHeure(x.fermeLe, locale)}</span></span>
                  <Badge ton={tonActivite(etatActivite(x))}>{t(`activites.etats.${etatActivite(x)}`)}</Badge>
                </li>
              ))}</ul>
            )}
          </Carte>
          <DernieresNotifications utilisateurId={u.id} espace="enseignant" locale={locale} />
        </div>
      </div>
    </>
  );
}

export async function TableauEtudiant({ session, locale }: { session: SessionLue; locale: string }) {
  const t = await getTranslations("peda");
  const u = session.utilisateur;
  const e = await acteurEtudiant(session);
  const [cours, supports, acts, notes, profil] = await Promise.all([coursEtudiant(e), supportsEtudiant(e), activitesEtudiant(e), notesOfficielles(e), db.profilEtudiant.findUnique({ where: { utilisateurId: u.id }, include: { section: true, promotion: true } })]);
  const ouvertes = acts.filter((a) => etatActivite(a) === "ouverte" && !a.tentatives[0]?.soumiseLe);
  const voir = t("tableau.voir");
  return (
    <>
      <EnTete titre={t("tableau.bonjour", { nom: nomComplet(u) })} sousTitre={profil ? `${profil.section.nom} · ${profil.promotion.libelle}${profil.matricule ? ` · ${profil.matricule}` : ""}` : undefined} />
      {session.acces.renouvelables.length > 0 && <div style={{ marginBottom: 16 }}><Alerte type="warning">{t("tableau.renouvellement")} <Link href="/etudiant/renouvellement">{t("sections.renouveler")}</Link></Alerte></div>}
      <div style={grille}>
        <Stat icone={BookOpen} teinte="tint-blue" label={t("tableau.cours")} valeur={cours.length} lien="/etudiant/cours" voir={voir} />
        <Stat icone={FolderOpen} teinte="tint-teal" label={t("tableau.supports")} valeur={supports.length} lien="/etudiant/supports" voir={voir} />
        <Stat icone={SquarePen} teinte={ouvertes.length ? "tint-orange" : "tint-green"} label={t("tableau.aFaire")} valeur={ouvertes.length} lien="/etudiant/activites" voir={voir} />
        <Stat icone={GraduationCap} teinte="tint-green" label={t("tableau.notesOfficielles")} valeur={notes.length} lien="/etudiant/notes" voir={voir} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 18 }}>
        <div>
          <Carte titre={t("tableau.aFaire")}>
            {ouvertes.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("tableau.rienAFaire")}</p> : <ul className="list">{ouvertes.map((a) => <li key={a.id} className="list__item"><Link href={`/etudiant/activites/${a.id}`}><strong>{a.titre}</strong></Link> <span className="muted">· {a.cours.matiere.intitule}{a.fermeLe ? ` · ${dateHeure(a.fermeLe, locale)}` : ""}</span></li>)}</ul>}
          </Carte>
          <Carte titre={t("tableau.derniersSupports")}>
            {supports.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("supports.aucunEtudiant")}</p> : <ul className="list">{supports.slice(0, 5).map((s) => <li key={s.id} className="list__item"><a href={`/api/fichiers/${s.fichierId}`} target="_blank" rel="noopener">{s.titre}</a> <span className="muted">· {s.cours.matiere.intitule} · {dateCourte(s.publieLe, locale)}</span></li>)}</ul>}
          </Carte>
        </div>
        <div>
          <Carte titre={t("tableau.dernieresNotes")}>
            {notes.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("notes.aucuneOfficielle")}</p> : <ul className="list">{notes.slice(0, 5).map((n) => <li key={n.id} className="list__item" style={{ display: "flex", justifyContent: "space-between" }}><span>{n.feuille.cours.matiere.intitule} — {n.feuille.libelleEvaluation}</span><strong>{n.valeurValidee === null ? t("notes.absent") : `${String(n.valeurValidee)} / ${String(n.feuille.baremeMax)}`}</strong></li>)}</ul>}
          </Carte>
          <DernieresNotifications utilisateurId={u.id} espace="etudiant" locale={locale} />
        </div>
      </div>
    </>
  );
}
