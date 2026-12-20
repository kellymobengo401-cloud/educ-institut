"use client";

import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/ui/Icon";
import { MotDePasse } from "@/components/ui/MotDePasse";

export interface EtatClient {
  erreur?: string;
  champs?: Record<string, string>;
  valeurs?: Record<string, string>;
  ok?: boolean;
  info?: string;
  donnees?: Record<string, unknown>;
}

/** Champ de formulaire au style de la maquette ; l'erreur vient du serveur (code traduit). */
export function Champ({ nom, label, etat, type = "text", requis, aide, autoComplete, defaut, children, inputMode, maxLength, className }: {
  nom: string; label: string; etat: EtatClient; type?: string; requis?: boolean; aide?: string; autoComplete?: string;
  defaut?: string; children?: ReactNode; inputMode?: "numeric" | "email" | "tel" | "text"; maxLength?: number; className?: string;
}) {
  const t = useTranslations("erreurs");
  const erreur = etat.champs?.[nom];
  const id = `champ-${nom}`;
  return (
    <div className={`field${erreur ? " is-invalid" : ""}${className ? ` ${className}` : ""}`}>
      <label htmlFor={id}>{label}{requis && <span className="req"> *</span>}</label>
      {children ?? (type === "password" ? (
        <MotDePasse id={id} name={nom} required={requis} autoComplete={autoComplete} maxLength={maxLength} aria-invalid={!!erreur} aria-describedby={erreur ? `${id}-err` : undefined} />
      ) : (
        <input className={`input${nom === "code" ? " code-input" : ""}`} id={id} name={nom} type={type} required={requis} autoComplete={autoComplete}
          defaultValue={etat.valeurs?.[nom] ?? defaut} inputMode={inputMode} maxLength={maxLength} aria-invalid={!!erreur} aria-describedby={erreur ? `${id}-err` : undefined} />
      ))}
      {aide && <span className="hint">{aide}</span>}
      {erreur && <span className="field-error" id={`${id}-err`} role="alert">{t.has(erreur) ? t(erreur) : t("requis")}</span>}
    </div>
  );
}

/** Message d'erreur général (code métier traduit). */
export function ErreurFormulaire({ etat }: { etat: EtatClient }) {
  const t = useTranslations("erreurs");
  if (!etat.erreur) return null;
  return (
    <div className="alert alert--warning" role="alert">
      <Icon as={AlertTriangle} />
      <div>{t.has(etat.erreur) ? t(etat.erreur) : t("erreur_interne")}</div>
    </div>
  );
}

export function Alerte({ type, children }: { type: "info" | "success" | "warning"; children: ReactNode }) {
  const icone = type === "success" ? CheckCircle2 : type === "warning" ? AlertTriangle : Info;
  return <div className={`alert alert--${type}`} role="status"><Icon as={icone} /><div>{children}</div></div>;
}

export function BoutonEnvoi({ children, variante = "primary", bloc = true, nom, valeur }: { children: ReactNode; variante?: "primary" | "blue" | "outline" | "success" | "danger-outline"; bloc?: boolean; nom?: string; valeur?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={`btn btn--${variante}${bloc ? " btn--lg btn--block" : ""}`} type="submit" disabled={pending} aria-busy={pending} name={nom} value={valeur}>
      {children}
    </button>
  );
}
