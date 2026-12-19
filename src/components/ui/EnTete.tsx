import type { ReactNode } from "react";

export function EnTete({ titre, sousTitre, actions }: { titre: string; sousTitre?: string; actions?: ReactNode }) {
  return (
    <div className="page-head" style={{ marginBottom: 20 }}>
      <div><h1>{titre}</h1>{sousTitre && <p>{sousTitre}</p>}</div>
      {actions && <div className="page-head__actions">{actions}</div>}
    </div>
  );
}

export function Vide({ texte }: { texte: string }) {
  return <div className="card"><div className="card__body"><p className="muted" style={{ padding: "18px 0", textAlign: "center" }}>{texte}</p></div></div>;
}
