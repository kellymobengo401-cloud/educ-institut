import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";

/** Petits éléments d'affichage communs aux écrans pédagogiques (rendus côté serveur). */
export function Stat({ icone, teinte, label, valeur, lien, voir }: { icone: LucideIcon; teinte: string; label: string; valeur: number | string; lien?: string; voir?: string }) {
  return (
    <div className="card stat">
      <span className={`stat__ico ${teinte}`}><Icon as={icone} /></span>
      <div style={{ flex: 1 }}>
        <div className="stat__label">{label}</div>
        <div className="stat__value">{valeur}</div>
        {lien && voir && <div className="stat__meta"><Link href={lien}>{voir} →</Link></div>}
      </div>
    </div>
  );
}

export const grille = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, marginBottom: 22 } as const;

export function Badge({ ton, children }: { ton: "success" | "warning" | "danger" | "info" | "neutral"; children: ReactNode }) {
  return <span className={`badge badge--${ton}`}>{children}</span>;
}

export function Carte({ titre, sousTitre, actions, children }: { titre: ReactNode; sousTitre?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="card" style={{ marginBottom: 18 }}>
      <div className="card__head" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div><h2 className="card__title" style={{ margin: 0 }}>{titre}</h2>{sousTitre && <div className="card__sub">{sousTitre}</div>}</div>
        {actions && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{actions}</div>}
      </div>
      <div className="card__body">{children}</div>
    </section>
  );
}

/** Formulaire repliable (détails natifs : accessible au clavier, sans JavaScript). */
export function Repli({ titre, ouvert = false, children }: { titre: ReactNode; ouvert?: boolean; children: ReactNode }) {
  return (
    <details open={ouvert} className="card" style={{ marginBottom: 18 }}>
      <summary className="card__head" style={{ cursor: "pointer", fontWeight: 600 }}>{titre}</summary>
      <div className="card__body">{children}</div>
    </details>
  );
}

export function tonFeuille(s: string): "success" | "warning" | "danger" | "info" | "neutral" {
  if (s === "VALIDEE") return "success";
  if (s === "EN_ATTENTE_VALIDATION" || s === "RECTIFICATION_DEMANDEE") return "info";
  if (s === "A_CORRIGER" || s === "EN_RECTIFICATION") return "warning";
  return "neutral";
}
export function tonActivite(s: string): "success" | "warning" | "danger" | "info" | "neutral" {
  return s === "ouverte" ? "success" : s === "a_venir" ? "info" : s === "cloturee" ? "neutral" : "warning";
}

export function taille(octets: number) {
  return octets > 1024 * 1024 ? `${(octets / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(octets / 1024))} Ko`;
}

export function libelleCours(c: { matiere: { intitule: string }; promotion: { libelle: string }; semestre: number; section?: { nom: string } }, avecSection = true) {
  return `${c.matiere.intitule} — ${c.promotion.libelle}, S${c.semestre}${avecSection && c.section ? ` · ${c.section.nom}` : ""}`;
}
