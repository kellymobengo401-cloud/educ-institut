"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Alerte, BoutonEnvoi, Champ, ErreurFormulaire, type EtatClient } from "./Formulaire";
import type { SectionChoix } from "./FormulairesPublics";

type Action = (etat: EtatClient, fd: FormData) => Promise<EtatClient>;
const INITIAL: EtatClient = {};

/** Décision sur une demande. Le motif est obligatoire pour une correction ou un refus (vérifié côté serveur). */
export function FormDecision({ action, peutPrendre, renouvellement }: { action: Action; peutPrendre: boolean; renouvellement: boolean }) {
  const t = useTranslations("gestion.demandes");
  const [etat, envoyer] = useActionState(action, INITIAL);
  if (etat.ok && etat.info && etat.info !== "prendre") return <Alerte type="success">{t(`fait.${etat.info}`)}</Alerte>;
  return (
    <form action={envoyer} className="form-stack">
      {etat.ok && etat.info === "prendre" && <Alerte type="success">{t("fait.prendre")}</Alerte>}
      <ErreurFormulaire etat={etat} />
      <Champ nom="motif" label={t("motif")} etat={etat}>
        <textarea className="input" id="champ-motif" name="motif" rows={3} style={{ height: "auto", paddingTop: 10 }} defaultValue={etat.valeurs?.motif} />
      </Champ>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <BoutonEnvoi variante="success" bloc={false} nom="decision" valeur="approuver">{renouvellement ? t("approuverRenouvellement") : t("approuver")}</BoutonEnvoi>
        {!renouvellement && <BoutonEnvoi variante="outline" bloc={false} nom="decision" valeur="corriger">{t("corriger")}</BoutonEnvoi>}
        <BoutonEnvoi variante="danger-outline" bloc={false} nom="decision" valeur="rejeter">{t("rejeter")}</BoutonEnvoi>
        {peutPrendre && <BoutonEnvoi variante="outline" bloc={false} nom="decision" valeur="prendre">{t("prendre")}</BoutonEnvoi>}
      </div>
      <p className="muted" style={{ fontSize: 13 }}>{t("codeNote")}</p>
    </form>
  );
}

function Identite({ etat }: { etat: EtatClient }) {
  const t = useTranslations("compte.champs");
  const tg = useTranslations("gestion.nouveauCompte");
  return (
    <div className="form-grid">
      <Champ nom="nom" label={t("nom")} requis etat={etat} />
      <Champ nom="postnom" label={`${t("postnom")} (${t("facultatif")})`} etat={etat} />
      <Champ nom="prenom" label={t("prenom")} requis etat={etat} />
      <Champ nom="telephone" label={`${t("telephone")} (${t("facultatif")})`} type="tel" etat={etat} />
      <Champ nom="email" label={t("email")} type="email" requis etat={etat} />
      <Champ nom="langue" label={tg("langue")} etat={etat}>
        <select className="input" id="champ-langue" name="langue" defaultValue={etat.valeurs?.langue ?? "fr"}>
          <option value="fr">Français</option><option value="en">English</option>
        </select>
      </Champ>
    </div>
  );
}

/** Création, par la Section, de la demande d'une personne de son périmètre. */
export function FormNouveauCompte({ action, sections }: { action: Action; sections: SectionChoix[] }) {
  const t = useTranslations("compte");
  const tg = useTranslations("gestion");
  const [etat, envoyer] = useActionState(action, INITIAL);
  const [role, setRole] = useState(etat.valeurs?.role ?? "ETUDIANT");
  const [sectionId, setSectionId] = useState(etat.valeurs?.sectionId ?? sections[0]?.id ?? "");
  const promotions = sections.find((s) => s.id === sectionId)?.promotions ?? [];
  return (
    <form action={envoyer} className="form-stack" noValidate key={etat.ok ? String(etat.donnees?.numero) : "f"}>
      {etat.ok && <Alerte type="success">{tg("nouveauCompte.succes", { numero: String(etat.donnees?.numero) })}</Alerte>}
      <ErreurFormulaire etat={etat} />
      <div className="form-grid">
        <Champ nom="role" label={tg("nouveauCompte.profil")} etat={etat}>
          <select className="input" id="champ-role" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="ETUDIANT">{tg("roles.ETUDIANT")}</option>
            <option value="ENSEIGNANT">{tg("roles.ENSEIGNANT")}</option>
          </select>
        </Champ>
        <Champ nom="sectionId" label={t("champs.section")} etat={etat}>
          <select className="input" id="champ-sectionId" name="sectionId" value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
          </select>
        </Champ>
      </div>
      <Identite etat={etat} />
      <div className="form-grid">
        {role === "ETUDIANT" ? (
          <>
            <Champ nom="promotionId" label={t("champs.promotion")} requis etat={etat}>
              <select className="input" id="champ-promotionId" name="promotionId" defaultValue={etat.valeurs?.promotionId ?? ""} key={sectionId}>
                <option value="">{t("champs.choisir")}</option>
                {promotions.map((p) => <option key={p.id} value={p.id}>{p.libelle}</option>)}
              </select>
            </Champ>
            <Champ nom="matricule" label={`${t("champs.matricule")} (${t("champs.facultatif")})`} etat={etat} />
          </>
        ) : (
          <Champ nom="fonctionAcademique" label={t("champs.fonction")} requis etat={etat} aide={tg("nouveauCompte.enseignantNote")} className="span-2" />
        )}
      </div>
      <BoutonEnvoi>{tg("nouveauCompte.creer")}</BoutonEnvoi>
    </form>
  );
}

/** Renvoi d'un e-mail de code en échec, avec correction facultative de l'adresse. */
export function FormRenvoi({ action }: { action: Action }) {
  const t = useTranslations("gestion.envois");
  const te = useTranslations("erreurs");
  const [etat, envoyer] = useActionState(action, INITIAL);
  if (etat.ok) return <span className="badge badge--success">{t("renvoye")}</span>;
  return (
    <form action={envoyer} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <input className="input" name="email" type="email" placeholder={t("nouvelleAdresse")} aria-label={t("nouvelleAdresse")} defaultValue={etat.valeurs?.email} style={{ height: 34, minWidth: 220 }} />
      <BoutonEnvoi variante="outline" bloc={false}>{t("renvoyer")}</BoutonEnvoi>
      {(etat.erreur || etat.champs?.email) && <span className="field-error">{te(etat.erreur ?? etat.champs!.email)}</span>}
    </form>
  );
}

/** Création d'un responsable de section (Secrétariat académique). */
export function FormResponsable({ action, sections }: { action: Action; sections: { id: string; nom: string }[] }) {
  const t = useTranslations("compte.champs");
  const tg = useTranslations("gestion.responsables");
  const [etat, envoyer] = useActionState(action, INITIAL);
  return (
    <form action={envoyer} className="form-stack" noValidate key={etat.ok ? String(etat.donnees?.id) : "f"}>
      {etat.ok && <Alerte type="success">{tg("succes")}</Alerte>}
      <ErreurFormulaire etat={etat} />
      <Champ nom="sectionId" label={t("section")} requis etat={etat}>
        <select className="input" id="champ-sectionId" name="sectionId" defaultValue={etat.valeurs?.sectionId ?? ""}>
          <option value="">{t("choisir")}</option>
          {sections.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
        </select>
      </Champ>
      <Identite etat={etat} />
      <BoutonEnvoi>{tg("creer")}</BoutonEnvoi>
    </form>
  );
}
