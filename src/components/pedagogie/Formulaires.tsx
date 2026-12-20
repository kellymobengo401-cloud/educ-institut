"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Alerte, ErreurFormulaire, type EtatClient } from "@/components/comptes/Formulaire";

type Action = (etat: EtatClient, fd: FormData) => Promise<EtatClient>;
const INITIAL: EtatClient = {};

/** Erreurs de champs renvoyées par le serveur (codes traduits). */
export function ErreursChamps({ etat }: { etat: EtatClient }) {
  const t = useTranslations("erreurs");
  const tc = useTranslations("peda.champs");
  if (!etat.champs) return null;
  return (
    <div className="alert alert--warning" role="alert"><div>
      {Object.entries(etat.champs).map(([k, v]) => <div key={k}><strong>{tc.has(k) ? tc(k) : k}</strong> : {t.has(v) ? t(v) : t("requis")}</div>)}
    </div></div>
  );
}

/**
 * Formulaire relié à une action serveur. Les champs (rendus côté serveur) sont passés en enfants ;
 * le message de succès est déjà traduit. `confirmer` : demande de confirmation avant l'envoi.
 */
export function FormAction({ action, succes, children, className = "form-stack", confirmer, multipart, reinitialiser = false, style }: {
  action: Action; succes?: string; children: ReactNode; className?: string; confirmer?: string; multipart?: boolean; reinitialiser?: boolean; style?: React.CSSProperties;
}) {
  const [etat, envoyer] = useActionState(action, INITIAL);
  const ref = useRef<HTMLFormElement>(null);
  // React vide automatiquement le formulaire après l'action (« reinitialiser » documente l'intention).
  // En cas d'ERREUR, les valeurs saisies (renvoyées par le serveur) sont remises : rien n'est à retaper.
  void reinitialiser;
  void multipart;
  useEffect(() => { restaurerSaisie(ref.current, etat); }, [etat]);
  const d = etat.donnees as { erreurs?: number } | undefined;
  return (
    <form ref={ref} action={envoyer} className={className} style={style}
      onSubmit={(e) => { if (confirmer && !window.confirm(confirmer)) e.preventDefault(); }}>
      {etat.ok && succes && !d?.erreurs && <Alerte type="success">{succes}</Alerte>}
      <MessageNotes etat={etat} />
      <ErreurFormulaire etat={etat} />
      <ErreursChamps etat={etat} />
      {children}
    </form>
  );
}

/** Remet dans le formulaire les valeurs renvoyées par le serveur après une erreur (hors fichiers et mots de passe). */
export function restaurerSaisie(f: HTMLFormElement | null, etat: EtatClient) {
  const v = etat.valeurs;
  if (!f || !v || etat.ok || (!etat.erreur && !etat.champs)) return;
  const elements = Array.from(f.elements) as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[];
  const parNom = new Map<string, number>();
  for (const el of elements) if (el.name) parNom.set(el.name, (parNom.get(el.name) ?? 0) + 1);
  for (const el of elements) {
    if (!el.name || "secret" in el.dataset || el.type === "file" || el.type === "hidden" || el.type === "password" || el.type === "submit") continue;
    const val = v[el.name];
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) el.checked = val !== undefined && val.split(",").includes(el.value);
    else if (val !== undefined && parNom.get(el.name) === 1) el.value = val;
  }
}

function MessageNotes({ etat }: { etat: EtatClient }) {
  const t = useTranslations("peda.notes");
  const d = etat.donnees as { erreurs?: number } | undefined;
  if (!etat.ok || !d?.erreurs) return null;
  return <Alerte type="warning">{t("valeursInvalides", { n: d.erreurs })}</Alerte>;
}

export function Envoyer({ children, variante = "primary", petit = false, nom, valeur }: { children: ReactNode; variante?: string; petit?: boolean; nom?: string; valeur?: string }) {
  const { pending } = useFormStatus();
  return <button className={`btn btn--${variante}${petit ? " btn--sm" : ""}`} type="submit" disabled={pending} aria-busy={pending} name={nom} value={valeur}>{children}</button>;
}

/** Bouton d'action isolé (op envoyée en champ caché), avec confirmation facultative. */
export function BoutonAction({ action, libelle, op, variante = "outline", confirmer, succes }: { action: Action; libelle: string; op?: string; variante?: string; confirmer?: string; succes?: string }) {
  return (
    <FormAction action={action} confirmer={confirmer} succes={succes} className="" style={{ display: "inline-flex", flexDirection: "column", gap: 6 }}>
      {op && <input type="hidden" name="op" value={op} />}
      <Envoyer variante={variante} petit>{libelle}</Envoyer>
    </FormAction>
  );
}

// ---------------------------------------------------------------------------
// Éditeur de question (5 types)
// ---------------------------------------------------------------------------

export interface QuestionEditable {
  type: string; enonce: string; points: number; explication: string | null;
  choix: { libelle: string; correct: boolean }[]; acceptees: string[];
}

export function EditeurQuestion({ action, question, succes, bouton }: { action: Action; question?: QuestionEditable; succes: string; bouton: string }) {
  const t = useTranslations("peda.questions");
  const uid = useId();
  const [type, setType] = useState(question?.type === "MANUELLE" ? "DEVELOPPEE" : question?.type ?? "CHOIX_UNIQUE");
  const base = question?.choix.length ? question.choix : [{ libelle: "", correct: false }, { libelle: "", correct: false }, { libelle: "", correct: false }, { libelle: "", correct: false }];
  const [choix, setChoix] = useState(base);
  const vraiCorrect = question?.type === "VRAI_FAUX" ? (question.choix.find((c) => c.libelle === "Vrai")?.correct ?? true) : true;
  const avecChoix = type === "CHOIX_UNIQUE" || type === "QCM";
  return (
    <FormAction action={action} succes={succes} reinitialiser={!question}>
      <div className="form-grid">
        <div className="field"><label htmlFor={`q-type${uid}`}>{t("type")}</label>
          <select id={`q-type${uid}`} className="input" name="qtype" value={type} onChange={(e) => setType(e.target.value)}>
            {["CHOIX_UNIQUE", "QCM", "VRAI_FAUX", "COURTE", "DEVELOPPEE"].map((x) => <option key={x} value={x}>{t(`types.${x}`)}</option>)}
          </select>
          <span className="hint">{t(`aides.${type}`)}</span>
        </div>
        <div className="field"><label htmlFor={`q-points${uid}`}>{t("points")}</label>
          <input id={`q-points${uid}`} className="input" name="points" type="number" step="0.25" min="0.25" required defaultValue={question?.points ?? 1} />
        </div>
      </div>
      <div className="field"><label htmlFor={`q-enonce${uid}`}>{t("enonce")}</label>
        <textarea id={`q-enonce${uid}`} className="input" name="enonce" rows={3} required style={{ height: "auto", paddingTop: 10 }} defaultValue={question?.enonce} />
      </div>
      {avecChoix && (
        <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
          <legend style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>{t("choix")}</legend>
          {choix.map((c, i) => (
            <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" name="choixCorrect" value={String(i)} defaultChecked={c.correct} aria-label={t("bonneReponse")} title={t("bonneReponse")} />
              <input className="input" name="choixLibelle" defaultValue={c.libelle} placeholder={t("choixN", { n: i + 1 })} />
            </div>
          ))}
          <div style={{ display: "flex", gap: 8 }}>
            {choix.length < 8 && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setChoix([...choix, { libelle: "", correct: false }])}>{t("ajouterChoix")}</button>}
            {choix.length > 2 && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setChoix(choix.slice(0, -1))}>{t("retirerChoix")}</button>}
          </div>
          <span className="hint muted">{type === "QCM" ? t("aideQcm") : t("aideUnique")}</span>
        </fieldset>
      )}
      {type === "VRAI_FAUX" && (
        <div className="field"><span style={{ fontWeight: 600, fontSize: 13.5 }}>{t("bonneReponse")}</span>
          <div className="chips">
            <label className="chip"><input type="radio" name="vraiFaux" value="vrai" defaultChecked={vraiCorrect} />{t("vrai")}</label>
            <label className="chip"><input type="radio" name="vraiFaux" value="faux" defaultChecked={!vraiCorrect} />{t("faux")}</label>
          </div>
        </div>
      )}
      {type === "COURTE" && (
        <div className="field"><label htmlFor={`q-acc${uid}`}>{t("acceptees")}</label>
          <textarea id={`q-acc${uid}`} className="input" name="acceptees" rows={3} style={{ height: "auto", paddingTop: 10 }} defaultValue={question?.acceptees.join("\n")} />
          <span className="hint">{t("aideAcceptees")}</span>
        </div>
      )}
      <div className="field"><label htmlFor={`q-expl${uid}`}>{type === "DEVELOPPEE" ? t("elementsAttendus") : t("explication")}</label>
        <textarea id={`q-expl${uid}`} className="input" name="explication" rows={2} style={{ height: "auto", paddingTop: 10 }} defaultValue={question?.explication ?? ""} />
      </div>
      <div><Envoyer>{bouton}</Envoyer></div>
    </FormAction>
  );
}

// ---------------------------------------------------------------------------
// Passage d'une évaluation par l'étudiant (minuteur, remise automatique)
// ---------------------------------------------------------------------------

export interface QuestionPassage { id: string; ordre: number; type: string; enonce: string; points: number; choix: { id: string; libelle: string }[] }

export function PassageActivite({ action, questions, limite, ok }: { action: Action; questions: QuestionPassage[]; limite: string | null; ok: string }) {
  const t = useTranslations("peda.passage");
  const [etat, envoyer] = useActionState(action, INITIAL);
  const ref = useRef<HTMLFormElement>(null);
  const [reste, setReste] = useState<number | null>(() => (limite ? Math.max(0, new Date(limite).getTime() - Date.now()) : null));
  const envoye = useRef(false);
  useEffect(() => {
    if (!limite) return;
    const id = setInterval(() => {
      const r = Math.max(0, new Date(limite).getTime() - Date.now());
      setReste(r);
      if (r === 0 && !envoye.current) { envoye.current = true; ref.current?.requestSubmit(); }
    }, 1000);
    return () => clearInterval(id);
  }, [limite]);
  if (etat.ok) return <Alerte type="success">{ok}</Alerte>;
  const mm = reste === null ? null : `${Math.floor(reste / 60000)}:${String(Math.floor((reste % 60000) / 1000)).padStart(2, "0")}`;
  return (
    <form ref={ref} action={envoyer} className="form-stack" onSubmit={(e) => { if (!envoye.current && !window.confirm(t("confirmer"))) e.preventDefault(); else envoye.current = true; }}>
      {mm && <div className={`alert alert--${(reste ?? 0) < 120_000 ? "warning" : "info"}`} role="timer" aria-live="polite" style={{ position: "sticky", top: 8, zIndex: 5 }}><div><strong>{t("tempsRestant")} : {mm}</strong></div></div>}
      <ErreurFormulaire etat={etat} />
      {questions.map((q) => (
        <div key={q.id} className="card"><div className="card__body stack">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><strong>{t("question", { n: q.ordre })}</strong><span className="badge badge--neutral">{t("points", { n: q.points })}</span></div>
          <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{q.enonce}</p>
          {(q.type === "CHOIX_UNIQUE" || q.type === "VRAI_FAUX") && <div className="stack">{q.choix.map((c) => <label key={c.id} className="check"><input type="radio" name={`q:${q.id}`} value={c.id} />{c.libelle}</label>)}</div>}
          {q.type === "QCM" && <><span className="hint muted">{t("plusieurs")}</span><div className="stack">{q.choix.map((c) => <label key={c.id} className="check"><input type="checkbox" name={`q:${q.id}`} value={c.id} />{c.libelle}</label>)}</div></>}
          {q.type === "COURTE" && <input className="input" name={`q:${q.id}`} maxLength={300} aria-label={t("reponse")} />}
          {(q.type === "DEVELOPPEE" || q.type === "MANUELLE") && <textarea className="input" name={`q:${q.id}`} rows={6} style={{ height: "auto", paddingTop: 10 }} aria-label={t("reponse")} />}
        </div></div>
      ))}
      <div><Envoyer>{t("remettre")}</Envoyer></div>
    </form>
  );
}
