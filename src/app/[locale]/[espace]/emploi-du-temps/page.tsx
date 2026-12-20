import { getTranslations } from "next-intl/server";
import { Badge, Carte, libelleCours } from "@/components/pedagogie/Vues";
import { EnTete } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { db } from "@/lib/db";
import { dateHeure } from "@/lib/format";
import { acteurEnseignant, acteurEtudiant, filtreCoursEnseignant, filtreCoursEtudiant, sectionsPour } from "@/lib/pedagogie/acces";
import { etatActivite } from "@/lib/pedagogie/activites";
import { calendrier } from "@/lib/pedagogie/lecture";
import { publicationsVisibles } from "@/lib/publications/lecture";

/**
 * Emploi du temps et calendrier pédagogique : créneaux saisis par la Section, échéances réelles des
 * évaluations publiées et annonces officielles « examens » / « calendrier académique ».
 * Rien n'est inventé : sans créneau saisi, l'écran le dit.
 */
export default async function Page({ params }: PageProps<"/[locale]/[espace]/emploi-du-temps">) {
  const { espace, session, locale } = await pageEspace(params, ["section", "enseignant", "etudiant"] as const, "REFERENTIEL");
  const t = await getTranslations("peda");
  const tj = await getTranslations("peda.jours");
  const filtre = espace === "enseignant" ? filtreCoursEnseignant(acteurEnseignant(session)) : espace === "etudiant" ? filtreCoursEtudiant(await acteurEtudiant(session)) : { sectionId: { in: await sectionsPour(session, "REFERENTIEL") } };
  const ids = (await db.cours.findMany({ where: filtre, select: { id: true } })).map((c) => c.id);
  const { creneaux, activites } = await calendrier(ids);
  const annonces = (await publicationsVisibles(session, 100)).filter((p) => p.categorie === "EXAMENS" || p.categorie === "CALENDRIER_ACADEMIQUE");
  const base = `/${espace}`;
  return (
    <>
      <EnTete titre={t("calendrier.titre")} sousTitre={t(`calendrier.intro_${espace}`)} />
      <Carte titre={t("calendrier.semaine")}>
        {creneaux.length === 0 ? <p className="muted" style={{ margin: 0 }}>{espace === "section" ? t("calendrier.aucunCreneauSection") : t("calendrier.aucunCreneauPersonne")}</p> : (
          <div className="cal-grille">{[1, 2, 3, 4, 5, 6, 7].filter((j) => j <= 6 || creneaux.some((c) => c.jour === 7)).map((j) => (
            <div key={j} className="cal-jour"><h3>{tj(String(j))}</h3>
              {creneaux.filter((c) => c.jour === j).map((c) => (
                <div key={c.id} className="cal-creneau"><strong>{c.heureDebut} – {c.heureFin}</strong><br />{c.cours.matiere.intitule}<br /><span className="muted">{c.cours.promotion.libelle}{espace !== "etudiant" ? ` · ${c.cours.section.nom}` : ""}{c.salle ? ` · ${c.salle}` : ""}</span></div>
              ))}
              {!creneaux.some((c) => c.jour === j) && <span className="muted" style={{ fontSize: 12.5 }}>—</span>}
            </div>
          ))}</div>
        )}
      </Carte>
      <Carte titre={t("calendrier.echeances")}>
        {activites.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("calendrier.aucuneEcheance")}</p> : (
          <ul className="list">{activites.map((a) => {
            const etat = etatActivite(a);
            const lien = espace === "etudiant" ? `${base}/activites/${a.id}` : espace === "enseignant" ? `${base}/${a.type === "EXERCICE" ? "exercices" : "interrogations"}/${a.id}` : null;
            return (
              <li key={a.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div>{lien ? <Link href={lien}><strong>{a.titre}</strong></Link> : <strong>{a.titre}</strong>} <span className="muted">· {t(`activites.types.${a.type}`)} · {libelleCours(a.cours, false)}</span>
                  <div className="muted" style={{ fontSize: 12.5 }}>{a.ouvreLe ? `${dateHeure(a.ouvreLe, locale)} → ` : ""}{a.fermeLe ? dateHeure(a.fermeLe, locale) : t("activites.sansCloture")}</div></div>
                <Badge ton={etat === "ouverte" ? "success" : etat === "a_venir" ? "info" : "neutral"}>{t(`activites.etats.${etat}`)}</Badge>
              </li>
            );
          })}</ul>
        )}
      </Carte>
      <Carte titre={t("calendrier.examensEvenements")}>
        {annonces.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("calendrier.aucuneAnnonce")}</p> : (
          <ul className="list">{annonces.map((p) => <li key={p.id} className="list__item"><Link href={`${base}/annonces`}><strong>{p.titre}</strong></Link> <span className="muted">· {p.section?.nom ?? "ISS/KIN"} · {dateHeure(p.publieeLe, locale)}</span></li>)}</ul>
        )}
      </Carte>
    </>
  );
}
