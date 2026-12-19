"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alerte, BoutonEnvoi, Champ, ErreurFormulaire, type EtatClient } from "@/components/comptes/Formulaire";

type Action = (etat: EtatClient, fd: FormData) => Promise<EtatClient>;
const INITIAL: EtatClient = {};
const TYPES = ["COMMUNIQUE", "ANNONCE", "AFFICHE", "AVIS"] as const;
const CATEGORIES = ["CALENDRIER_ACADEMIQUE", "INSCRIPTIONS", "DIRECTIVE", "PROGRAMME_OFFICIEL", "EXAMENS", "RESULTATS", "ADMINISTRATIF", "AUTRE"] as const;
const PUBLICS = ["TOUS", "ETUDIANTS", "ENSEIGNANTS", "RESPONSABLES"] as const;

export interface ValeursPublication {
  titre: string; contenu: string; type: string; categorie: string; urgente: boolean;
  sectionIds: string[]; promotionIds: string[]; publics: string[];
}

/** Création / modification d'une publication. Secrétariat : choix des sections et programmation ; Section : promotions de la section. */
export function FormPublication({ action, espace, sections, promotions, valeurs, modification = false }: {
  action: Action; espace: "secretariat" | "section";
  sections: { id: string; nom: string }[]; promotions: { id: string; libelle: string }[];
  valeurs?: ValeursPublication; modification?: boolean;
}) {
  const t = useTranslations("publications");
  const te = useTranslations("erreurs");
  const [etat, envoyer] = useActionState(action, INITIAL);
  const v = valeurs ?? { titre: "", contenu: "", type: "COMMUNIQUE", categorie: "AUTRE", urgente: false, sectionIds: [], promotionIds: [], publics: ["TOUS"] };
  const cle = etat.ok && !modification ? String(etat.donnees?.id) : "f";
  return (
    <form action={envoyer} className="form-stack" noValidate key={cle}>
      {etat.ok && etat.info && <Alerte type={etat.info === "resoumission" ? "warning" : "success"}>{t(`fait.${etat.info}`)}</Alerte>}
      <ErreurFormulaire etat={etat} />
      <Champ nom="titre" label={t("champs.titre")} requis etat={etat} defaut={v.titre} />
      <Champ nom="contenu" label={t("champs.contenu")} requis etat={etat}>
        <textarea className="input" id="champ-contenu" name="contenu" rows={8} style={{ height: "auto", paddingTop: 10 }} defaultValue={etat.valeurs?.contenu ?? v.contenu} />
      </Champ>
      <div className="form-grid">
        <Champ nom="type" label={t("champs.type")} etat={etat}>
          <select className="input" id="champ-type" name="type" defaultValue={v.type}>{TYPES.map((x) => <option key={x} value={x}>{t(`types.${x}`)}</option>)}</select>
        </Champ>
        <Champ nom="categorie" label={t("champs.categorie")} etat={etat}>
          <select className="input" id="champ-categorie" name="categorie" defaultValue={v.categorie}>{CATEGORIES.map((x) => <option key={x} value={x}>{t(`categories.${x}`)}</option>)}</select>
        </Champ>
      </div>
      <label className="check"><input type="checkbox" name="urgente" defaultChecked={v.urgente} />{t("champs.urgente")}</label>
      {espace === "secretariat" ? (
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="field" style={{ fontSize: 13.5, fontWeight: 600, color: "var(--navy)", marginBottom: 6 }}>{t("champs.sections")}</legend>
          <div className="chips">{sections.map((s) => <label key={s.id} className="chip"><input type="checkbox" name="sectionIds" value={s.id} defaultChecked={v.sectionIds.includes(s.id)} />{s.nom}</label>)}</div>
          <span className="hint muted" style={{ fontSize: 12.5 }}>{t("champs.sectionsAide")}</span>
        </fieldset>
      ) : (
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontSize: 13.5, fontWeight: 600, color: "var(--navy)", marginBottom: 6 }}>{t("champs.promotions")}</legend>
          <div className="chips">{promotions.map((p) => <label key={p.id} className="chip"><input type="checkbox" name="promotionIds" value={p.id} defaultChecked={v.promotionIds.includes(p.id)} />{p.libelle}</label>)}</div>
          <span className="hint muted" style={{ fontSize: 12.5 }}>{t("champs.promotionsAide")}</span>
        </fieldset>
      )}
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 13.5, fontWeight: 600, color: "var(--navy)", marginBottom: 6 }}>{t("champs.publics")}</legend>
        <div className="chips">{PUBLICS.map((p) => <label key={p} className="chip"><input type="checkbox" name="publics" value={p} defaultChecked={v.publics.includes(p)} />{t(`publics.${p}`)}</label>)}</div>
        {etat.champs?.publics && <span className="field-error">{te(etat.champs.publics)}</span>}
      </fieldset>
      {espace === "secretariat" && !modification && (
        <Champ nom="programmeeLe" label={t("champs.programmerLe")} type="datetime-local" aide={t("champs.programmerAide")} etat={etat} />
      )}
      <BoutonEnvoi>{modification ? t("enregistrerModifs") : espace === "secretariat" ? t("publierDirect") : t("enregistrer")}</BoutonEnvoi>
    </form>
  );
}

/** Étapes de l'organisme auteur selon le statut (les droits sont revérifiés côté serveur). */
export function EtapesPublication({ action, etapes }: { action: Action; etapes: ("soumettre" | "publier" | "programmer" | "annuler" | "retirer")[] }) {
  const t = useTranslations("publications");
  const [etat, envoyer] = useActionState(action, INITIAL);
  if (!etapes.length) return null;
  return (
    <form action={envoyer} className="form-stack">
      {etat.ok && etat.info && <Alerte type="success">{t(`fait.${etat.info}`)}</Alerte>}
      <ErreurFormulaire etat={etat} />
      {etapes.includes("programmer") && <Champ nom="programmeeLe" label={t("champs.programmerLe")} type="datetime-local" etat={etat} />}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {etapes.map((e) => (
          <BoutonEnvoi key={e} bloc={false} nom="etape" valeur={e} variante={e === "publier" || e === "soumettre" ? "primary" : e === "retirer" ? "danger-outline" : "outline"}>{t(`actions.${e}`)}</BoutonEnvoi>
        ))}
      </div>
    </form>
  );
}

/** Décision du Secrétariat : examen, approbation, corrections, rejet (motif obligatoire pour les deux derniers). */
export function DecisionPublication({ action, enExamen }: { action: Action; enExamen: boolean }) {
  const t = useTranslations("publications");
  const [etat, envoyer] = useActionState(action, INITIAL);
  if (etat.ok && etat.info && etat.info !== "examiner") return <Alerte type="success">{t(`fait.${etat.info}`)}</Alerte>;
  return (
    <form action={envoyer} className="form-stack">
      {etat.ok && etat.info === "examiner" && <Alerte type="success">{t("fait.examiner")}</Alerte>}
      <ErreurFormulaire etat={etat} />
      <Champ nom="motif" label={t("champs.motif")} etat={etat}>
        <textarea className="input" id="champ-motif" name="motif" rows={3} style={{ height: "auto", paddingTop: 10 }} />
      </Champ>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <BoutonEnvoi variante="success" bloc={false} nom="decision" valeur="approuver">{t("actions.approuver")}</BoutonEnvoi>
        <BoutonEnvoi variante="outline" bloc={false} nom="decision" valeur="corriger">{t("actions.corriger")}</BoutonEnvoi>
        <BoutonEnvoi variante="danger-outline" bloc={false} nom="decision" valeur="rejeter">{t("actions.rejeter")}</BoutonEnvoi>
        {!enExamen && <BoutonEnvoi variante="outline" bloc={false} nom="decision" valeur="examiner">{t("actions.examiner")}</BoutonEnvoi>}
      </div>
      <p className="muted" style={{ fontSize: 13 }}>{t("approbationNote")}</p>
    </form>
  );
}
