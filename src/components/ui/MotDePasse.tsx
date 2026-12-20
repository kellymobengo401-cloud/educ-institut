"use client";

import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type InputHTMLAttributes } from "react";

/**
 * Champ mot de passe avec un bouton « œil » pour afficher ou masquer la saisie.
 * Le champ reste un mot de passe pour le navigateur (autocomplete, gestionnaires) ; seul l'affichage change.
 */
export function MotDePasse(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const t = useTranslations("common");
  const [visible, setVisible] = useState(false);
  return (
    <div className="input-mdp">
      <input {...props} type={visible ? "text" : "password"} data-secret="" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`input${props.className ? ` ${props.className.replace(/\binput\b/, "").trim()}` : ""}`} />
      <button type="button" className="input-mdp__oeil" onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t("masquerMotDePasse") : t("afficherMotDePasse")} aria-pressed={visible} aria-controls={props.id} title={visible ? t("masquerMotDePasse") : t("afficherMotDePasse")}>
        {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
      </button>
    </div>
  );
}
