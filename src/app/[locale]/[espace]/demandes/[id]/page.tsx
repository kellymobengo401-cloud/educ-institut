import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { actionDecision } from "@/app/actions/gestion";
import { Alerte } from "@/components/comptes/Formulaire";
import { FormDecision } from "@/components/comptes/FormulairesGestion";
import { EnTete } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { nomComplet } from "@/lib/comptes/commun";
import { detailDemande } from "@/lib/comptes/vues";
import { dateCourte, dateHeure, tonEnvoi, tonStatut } from "@/lib/format";

/** Message affiché après une décision (la page est rechargée par le serveur). */
const FAIT: Record<string, string> = { APPROUVE: "approuver", CORRECTION_DEMANDEE: "corriger", REJETE: "rejeter" };

export default async function Page({ params }: PageProps<"/[locale]/[espace]/demandes/[id]">) {
  const { id } = await params;
  const { locale, session } = await pageEspace(params, ["section"] as const, "COMPTES");
  const d = await detailDemande(session.gerees, id);
  if (!d) notFound();
  const { r, envoi, acteurs } = d;
  const u = r.utilisateur;
  const [t, tc] = await Promise.all([getTranslations("gestion"), getTranslations("compte.champs")]);
  const decidable = ["EN_ATTENTE", "EN_VERIFICATION", "RENOUVELLEMENT_DEMANDE"].includes(r.statut);
  const ligne = (k: string, v: string | null | undefined) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
      <span className="muted">{k}</span><strong style={{ textAlign: "right" }}>{v || "—"}</strong>
    </div>
  );
  return (
    <>
      <p style={{ marginBottom: 10 }}><Link href="/section/demandes">← {t("demandes.retour")}</Link></p>
      <EnTete titre={nomComplet(u)} sousTitre={`${u.numeroDemande ?? ""} · ${r.section.nom}`} actions={<span className={`badge badge--${tonStatut(r.statut)}`}>{t(`statuts.${r.statut}`)}</span>} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 18 }}>
        <div className="card"><div className="card__head"><div className="card__title">{t("demandes.identite")}</div></div><div className="card__body">
          {ligne(tc("nom"), u.nom)}{ligne(tc("postnom"), u.postnom)}{ligne(tc("prenom"), u.prenom)}{ligne(tc("email"), u.email)}{ligne(tc("telephone"), u.telephone)}
          {ligne(t("colonnes.role"), t(`roles.${u.role}`))}
          {u.profilEtudiant && <>{ligne(tc("promotion"), u.profilEtudiant.promotion.libelle)}{ligne(tc("matricule"), u.profilEtudiant.matricule)}</>}
          {u.profilEnseignant && ligne(tc("fonction"), u.profilEnseignant.fonctionAcademique)}
          {ligne(t("demandes.origine"), t(`origines.${r.origine}`))}
          {ligne(t("colonnes.date"), dateHeure(r.demandeLe, locale))}
          {r.valideJusquau && ligne(t("colonnes.echeance"), dateCourte(r.valideJusquau, locale))}
        </div></div>
        <div style={{ display: "grid", gap: 18, alignContent: "start" }}>
          <div className="card"><div className="card__head"><div className="card__title">{t("demandes.decision")}</div></div><div className="card__body">
            {decidable
              ? <FormDecision action={actionDecision.bind(null, r.id)} peutPrendre={r.statut === "EN_ATTENTE"} renouvellement={r.statut === "RENOUVELLEMENT_DEMANDE"} />
              : r.statut in FAIT ? <Alerte type="success">{t(`demandes.fait.${FAIT[r.statut]}`)}</Alerte> : <Alerte type="info">{t("demandes.cloturee")}</Alerte>}
          </div></div>
          {envoi && (
            <div className="card"><div className="card__head"><div className="card__title">{t("demandes.dernierEnvoi")}</div></div><div className="card__body">
              <span className={`badge badge--${tonEnvoi(envoi.statut)}`}>{t(`envoiStatuts.${envoi.statut}`)}</span>
              <span className="muted" style={{ marginLeft: 10 }}>{dateHeure(envoi.creeLe, locale)}</span>
              {envoi.derniereErreur && <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>{envoi.derniereErreur}</p>}
            </div></div>
          )}
          <div className="card"><div className="card__head"><div className="card__title">{t("demandes.historique")}</div></div><div className="card__body">
            <ul className="timeline">
              <li className="done"><b>{t("origines." + r.origine)}</b><small>{dateHeure(r.demandeLe, locale)}</small></li>
              {r.decisions.map((x) => (
                <li key={x.id} className={x.decision === "REJETE" || x.decision === "EXPIRE" ? "warn" : "done"}>
                  <b>{t(`decisions.${x.decision}`)}</b>
                  <small>{dateHeure(x.creeLe, locale)}{x.acteurId && acteurs[x.acteurId] ? ` · ${acteurs[x.acteurId]}` : ""}</small>
                  {x.motif && <div className="muted" style={{ fontSize: 13 }}>{x.motif}</div>}
                </li>
              ))}
            </ul>
          </div></div>
        </div>
      </div>
    </>
  );
}
