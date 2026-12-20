"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Link } from "@/i18n/navigation";
import { Alerte, BoutonEnvoi, Champ, ErreurFormulaire, type EtatClient } from "./Formulaire";

type Action = (etat: EtatClient, fd: FormData) => Promise<EtatClient>;
const INITIAL: EtatClient = {};

export function FormConnexion({ action }: { action: Action }) {
  const t = useTranslations("compte");
  const [etat, envoyer] = useActionState(action, INITIAL);
  return (
    <form action={envoyer} className="form-stack" noValidate>
      <ErreurFormulaire etat={etat} />
      <Champ nom="email" label={t("champs.email")} type="email" requis autoComplete="email" etat={etat} />
      <Champ nom="motDePasse" label={t("champs.motDePasse")} type="password" requis autoComplete="current-password" etat={etat} />
      <BoutonEnvoi>{t("connexion.bouton")}</BoutonEnvoi>
    </form>
  );
}

export interface SectionChoix { id: string; nom: string; promotions: { id: string; libelle: string }[] }

function Identite({ etat }: { etat: EtatClient }) {
  const t = useTranslations("compte.champs");
  return (
    <div className="form-grid">
      <Champ nom="nom" label={t("nom")} requis autoComplete="family-name" etat={etat} />
      <Champ nom="postnom" label={`${t("postnom")} (${t("facultatif")})`} etat={etat} />
      <Champ nom="prenom" label={t("prenom")} requis autoComplete="given-name" etat={etat} />
      <Champ nom="telephone" label={`${t("telephone")} (${t("facultatif")})`} type="tel" inputMode="tel" autoComplete="tel" etat={etat} />
      <Champ nom="email" label={t("email")} type="email" requis autoComplete="email" etat={etat} className="span-2" />
    </div>
  );
}

function Succes({ etat }: { etat: EtatClient }) {
  const t = useTranslations("compte");
  const tp = useTranslations("pages");
  return (
    <div className="form-stack">
      <Alerte type="success">
        <strong className="alert__title">{t("inscription.succesTitre")}</strong>
        {t("inscription.succesTexte", { numero: String(etat.donnees?.numero) })} {t("inscription.succesEmail")}
      </Alerte>
      <Link className="btn btn--outline" href="/suivre-ma-demande">{tp("track")}</Link>
    </div>
  );
}

export function FormInscriptionEtudiant({ action, sections }: { action: Action; sections: SectionChoix[] }) {
  const t = useTranslations("compte");
  const [etat, envoyer] = useActionState(action, INITIAL);
  const [sectionId, setSectionId] = useState(etat.valeurs?.sectionId ?? "");
  if (etat.ok) return <Succes etat={etat} />;
  const promotions = sections.find((s) => s.id === sectionId)?.promotions ?? [];
  return (
    <form action={envoyer} noValidate>
      <input type="hidden" name="role" value="ETUDIANT" />
      <ErreurFormulaire etat={etat} />
      <div className="form-section">
        <div className="form-section__title"><span className="form-section__num">1</span>{t("inscription.identite")}</div>
        <Identite etat={etat} />
      </div>
      <div className="form-section">
        <div className="form-section__title"><span className="form-section__num">2</span>{t("inscription.etudes")}</div>
        <div className="form-grid">
          <Champ nom="sectionId" label={t("champs.section")} requis etat={etat}>
            <select className="input" id="champ-sectionId" name="sectionId" required value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
              <option value="">{t("champs.choisir")}</option>
              {sections.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
            </select>
          </Champ>
          <Champ nom="promotionId" label={t("champs.promotion")} requis etat={etat}>
            <select className="input" id="champ-promotionId" name="promotionId" required defaultValue={etat.valeurs?.promotionId ?? ""} disabled={!sectionId} key={sectionId}>
              <option value="">{t("champs.choisir")}</option>
              {promotions.map((p) => <option key={p.id} value={p.id}>{p.libelle}</option>)}
            </select>
          </Champ>
          <Champ nom="matricule" label={`${t("champs.matricule")} (${t("champs.facultatif")})`} aide={t("inscription.matriculeAide")} etat={etat} />
        </div>
      </div>
      <BoutonEnvoi>{t("inscription.envoyer")}</BoutonEnvoi>
    </form>
  );
}

export function FormInscriptionEnseignant({ action, sections }: { action: Action; sections: SectionChoix[] }) {
  const t = useTranslations("compte");
  const te = useTranslations("erreurs");
  const [etat, envoyer] = useActionState(action, INITIAL);
  if (etat.ok) return <Succes etat={etat} />;
  const choisies = new Set((etat.valeurs?.sectionIds ?? "").split(","));
  return (
    <form action={envoyer} noValidate>
      <input type="hidden" name="role" value="ENSEIGNANT" />
      <ErreurFormulaire etat={etat} />
      <div className="form-section">
        <div className="form-section__title"><span className="form-section__num">1</span>{t("inscription.identite")}</div>
        <Identite etat={etat} />
      </div>
      <div className="form-section">
        <div className="form-section__title"><span className="form-section__num">2</span>{t("inscription.enseignement")}</div>
        <fieldset className={`field${etat.champs?.sectionIds ? " is-invalid" : ""}`} style={{ border: 0, padding: 0, margin: "0 0 16px" }}>
          <legend style={{ fontSize: 13.5, fontWeight: 600, color: "var(--navy)", marginBottom: 6 }}>{t("champs.sections")}<span className="req"> *</span></legend>
          <div className="chips">
            {sections.map((s) => (
              <label key={s.id} className="chip"><input type="checkbox" name="sectionIds" value={s.id} defaultChecked={choisies.has(s.id)} />{s.nom}</label>
            ))}
          </div>
          <span className="hint">{t("inscription.sectionsAide")}</span>
          {etat.champs?.sectionIds && <span className="field-error" role="alert">{te("sections_requises")}</span>}
        </fieldset>
        <Champ nom="fonctionAcademique" label={t("champs.fonction")} requis aide={t("inscription.fonctionAide")} etat={etat} />
      </div>
      <BoutonEnvoi>{t("inscription.envoyer")}</BoutonEnvoi>
    </form>
  );
}

interface SectionSuivie { section: string; etat: string; motif: string | null }

export function FormSuivi({ action, locale }: { action: Action; locale: string }) {
  const t = useTranslations("compte");
  const [etat, envoyer] = useActionState(action, INITIAL);
  const sections = (etat.donnees?.sections as SectionSuivie[] | undefined) ?? [];
  const badge = (e: string) => (["rejetee", "expire", "suspendu"].includes(e) ? "danger" : ["compte_active", "approuvee", "lien_envoye"].includes(e) ? "success" : e === "correction_demandee" || e === "lien_expire" ? "warning" : "info");
  return (
    <div className="form-stack">
      <form action={envoyer} className="form-stack" noValidate>
        <ErreurFormulaire etat={etat} />
        <Champ nom="numero" label={t("champs.numero")} requis etat={etat} aide="DEM-2026-000000" />
        <Champ nom="email" label={t("champs.email")} type="email" requis autoComplete="email" etat={etat} />
        <BoutonEnvoi>{t("suivi.bouton")}</BoutonEnvoi>
      </form>
      {etat.ok && (
        <div className="card"><div className="card__body">
          <p className="muted" style={{ marginBottom: 10 }}>{t("suivi.deposeeLe", { date: new Date(String(etat.donnees?.deposeeLe)).toLocaleDateString(locale, { timeZone: "Africa/Kinshasa" }) })}</p>
          <ul className="result-list">
            {sections.map((s) => (
              <li key={s.section}>
                <div><strong>{s.section}</strong>{s.motif && <div className="muted" style={{ fontSize: 13 }}>{t("suivi.motif", { motif: s.motif })}</div>}</div>
                <span className={`badge badge--${badge(s.etat)}`}>{t(`suivi.etats.${s.etat}`)}</span>
              </li>
            ))}
          </ul>
          {sections.some((s) => s.etat === "lien_envoye") && <p className="muted" style={{ marginTop: 14 }}>{t("suivi.lienDansEmail")}</p>}
          {sections.some((s) => s.etat === "lien_expire") && (
            <p style={{ marginTop: 14 }}><Link href="/activer">{t("activer.nouveauLien")}</Link></p>
          )}
        </div></div>
      )}
    </div>
  );
}

/** Page ouverte depuis l'e-mail : deux champs seulement, puis accès direct à l'espace. */
export function FormActivation({ action }: { action: Action }) {
  const t = useTranslations("compte");
  const [etat, envoyer] = useActionState(action, INITIAL);
  return (
    <form action={envoyer} className="form-stack" noValidate>
      <ErreurFormulaire etat={etat} />
      <Champ nom="nouveau" label={t("motDePasse.nouveau")} type="password" requis autoComplete="new-password" aide={t("motDePasse.regles")} etat={etat} />
      <Champ nom="confirmation" label={t("motDePasse.confirmation")} type="password" requis autoComplete="new-password" etat={etat} />
      <BoutonEnvoi>{t("activer.bouton")}</BoutonEnvoi>
    </form>
  );
}

/** Lien expiré, déjà utilisé ou perdu : nouveau lien envoyé à l'adresse de la demande. */
export function FormNouveauLien({ action }: { action: Action }) {
  const t = useTranslations("compte");
  const [etat, envoyer] = useActionState(action, INITIAL);
  return (
    <form action={envoyer} className="form-stack" noValidate>
      <ErreurFormulaire etat={etat} />
      {etat.info && <Alerte type="info">{t("activer.nouveauEnvoye")}</Alerte>}
      <Champ nom="email" label={t("champs.email")} type="email" requis autoComplete="email" etat={etat} />
      <BoutonEnvoi variante="outline">{t("activer.nouveauLien")}</BoutonEnvoi>
    </form>
  );
}

/** « Mot de passe oublié » : demande du lien. */
export function FormMotDePasseOublie({ action }: { action: Action }) {
  const t = useTranslations("compte");
  const [etat, envoyer] = useActionState(action, INITIAL);
  return (
    <form action={envoyer} className="form-stack" noValidate>
      <ErreurFormulaire etat={etat} />
      {etat.info && <Alerte type="info">{t("oublie.envoye")}</Alerte>}
      <Champ nom="email" label={t("champs.email")} type="email" requis autoComplete="email" etat={etat} />
      <BoutonEnvoi>{t("oublie.bouton")}</BoutonEnvoi>
    </form>
  );
}

/** Changement obligatoire du mot de passe temporaire (comptes d'administration). */
export function FormMotDePasse({ action, bouton }: { action: Action; bouton?: string }) {
  const t = useTranslations("compte.motDePasse");
  const [etat, envoyer] = useActionState(action, INITIAL);
  return (
    <form action={envoyer} className="form-stack" noValidate>
      <ErreurFormulaire etat={etat} />
      <Champ nom="nouveau" label={t("nouveau")} type="password" requis autoComplete="new-password" aide={t("regles")} etat={etat} />
      <Champ nom="confirmation" label={t("confirmation")} type="password" requis autoComplete="new-password" etat={etat} />
      <BoutonEnvoi>{bouton ?? t("bouton")}</BoutonEnvoi>
    </form>
  );
}

export function FormCorrection({ action, valeurs, promotions }: { action: Action; valeurs: Record<string, string>; promotions: { id: string; libelle: string }[] | null }) {
  const t = useTranslations("compte");
  const [etat, envoyer] = useActionState(action, { valeurs } as EtatClient);
  if (etat.ok) return <Alerte type="success">{t("correction.succes")}</Alerte>;
  return (
    <form action={envoyer} noValidate className="form-stack">
      <ErreurFormulaire etat={etat} />
      <div className="form-grid">
        <Champ nom="nom" label={t("champs.nom")} requis etat={etat} />
        <Champ nom="postnom" label={`${t("champs.postnom")} (${t("champs.facultatif")})`} etat={etat} />
        <Champ nom="prenom" label={t("champs.prenom")} requis etat={etat} />
        <Champ nom="telephone" label={`${t("champs.telephone")} (${t("champs.facultatif")})`} type="tel" etat={etat} />
        {promotions ? (
          <>
            <Champ nom="promotionId" label={t("champs.promotion")} etat={etat}>
              <select className="input" id="champ-promotionId" name="promotionId" defaultValue={etat.valeurs?.promotionId}>
                {promotions.map((p) => <option key={p.id} value={p.id}>{p.libelle}</option>)}
              </select>
            </Champ>
            <Champ nom="matricule" label={`${t("champs.matricule")} (${t("champs.facultatif")})`} etat={etat} />
          </>
        ) : (
          <Champ nom="fonctionAcademique" label={t("champs.fonction")} etat={etat} className="span-2" />
        )}
      </div>
      <BoutonEnvoi>{t("correction.bouton")}</BoutonEnvoi>
    </form>
  );
}

export function FormRenouveler({ action, choix }: { action: Action; choix: { id: string; libelle: string; detail: string }[] }) {
  const t = useTranslations("compte.renouveler");
  const [etat, envoyer] = useActionState(action, INITIAL);
  if (etat.ok) return <Alerte type="success">{t("envoye")}</Alerte>;
  return (
    <form action={envoyer} className="form-stack">
      <ErreurFormulaire etat={etat} />
      <ul className="result-list">
        {choix.map((c) => (
          <li key={c.id}>
            <label className="check" style={{ flex: 1 }}><input type="checkbox" name="rattachementIds" value={c.id} defaultChecked /><span><strong>{c.libelle}</strong><br /><span className="muted">{c.detail}</span></span></label>
          </li>
        ))}
      </ul>
      <BoutonEnvoi>{t("bouton")}</BoutonEnvoi>
    </form>
  );
}
