import { getTranslations } from "next-intl/server";
import type { detailPublication } from "@/lib/publications/lecture";
import { dateHeure } from "@/lib/format";

type Detail = NonNullable<Awaited<ReturnType<typeof detailPublication>>>;

export function tonPublication(s: string): "success" | "warning" | "danger" | "info" | "neutral" {
  if (s === "PUBLIEE" || s === "APPROUVEE_A_PUBLIER") return "success";
  if (s === "PROGRAMMEE" || s === "SOUMISE" || s === "EN_EXAMEN") return "info";
  if (s === "CORRECTIONS_DEMANDEES") return "warning";
  if (s === "REJETEE") return "danger";
  return "neutral";
}

/** Contenu, diffusion, versions et historique complet d'une publication. */
export async function VuePublication({ d, locale }: { d: Detail; locale: string }) {
  const t = await getTranslations("publications");
  const { p, noms, sections, promotions } = d;
  const ligne = (k: string, v: string | null) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "7px 0", borderBottom: "1px solid var(--border)" }}><span className="muted">{k}</span><strong style={{ textAlign: "right" }}>{v || "—"}</strong></div>
  );
  const diffusion = [...new Set(p.cibles.map((c) => `${c.sectionId ? sections[c.sectionId] : t("toutesSections")}${c.promotionId ? ` · ${promotions[c.promotionId]}` : ""} — ${t(`publics.${c.public}`)}`))];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 18, alignItems: "start" }}>
      <div className="card"><div className="card__body" style={{ paddingTop: 18 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <span className={`badge badge--${tonPublication(p.statut)}`}>{t(`statuts.${p.statut}`)}</span>
          <span className="badge badge--neutral badge--plain">{t(`types.${p.type}`)}</span>
          <span className="badge badge--neutral badge--plain">{t(`categories.${p.categorie}`)}</span>
          {p.urgente && <span className="badge badge--danger">{t("urgente")}</span>}
        </div>
        <h2 style={{ fontSize: 20, marginBottom: 10 }}>{p.titre}</h2>
        <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, color: "var(--text-2)" }}>{p.contenu}</div>
      </div></div>
      <div style={{ display: "grid", gap: 18 }}>
        <div className="card"><div className="card__body" style={{ paddingTop: 14 }}>
          {ligne(t("origine"), p.section?.nom ?? t("secretariat"))}
          {ligne(t("auteur"), noms[p.auteurId] ?? null)}
          {ligne(t("soumiseLe"), p.soumiseLe ? dateHeure(p.soumiseLe, locale) : null)}
          {ligne(t("approuveeLe"), p.approuveeLe ? dateHeure(p.approuveeLe, locale) : null)}
          {ligne(t("programmeeLe"), p.programmeeLe ? dateHeure(p.programmeeLe, locale) : null)}
          {ligne(t("publieeLe"), p.publieeLe ? dateHeure(p.publieeLe, locale) : null)}
          <div style={{ paddingTop: 10 }}><span className="muted">{t("cibles")}</span><ul style={{ margin: "6px 0 0 18px" }}>{diffusion.map((x) => <li key={x}>{x}</li>)}</ul></div>
        </div></div>
        <div className="card"><div className="card__head"><div className="card__title">{t("historique")}</div></div><div className="card__body">
          <ul className="timeline">
            {p.decisions.map((x) => (
              <li key={x.id} className={x.decision === "REJETEE" || x.decision === "CORRECTIONS_DEMANDEES" ? "warn" : "done"}>
                <b>{t(`decisions.${x.decision}`)}{x.version ? ` · ${t("version", { n: x.version })}` : ""}</b>
                <small>{dateHeure(x.creeLe, locale)} · {noms[x.acteurId] ?? "—"}</small>
                {x.motif && <div className="muted" style={{ fontSize: 13 }}>{x.motif}</div>}
              </li>
            ))}
          </ul>
        </div></div>
        {p.versions.length > 1 && (
          <div className="card"><div className="card__head"><div className="card__title">{t("versions")}</div></div><div className="card__body">
            {p.versions.map((v) => (
              <details key={v.id} style={{ padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
                <summary>{t("version", { n: v.version })}{v.version === p.versionApprouvee ? ` (${t("versionApprouvee")})` : ""} · {dateHeure(v.soumiseLe, locale)}</summary>
                <strong style={{ display: "block", marginTop: 6 }}>{v.titre}</strong>
                <div style={{ whiteSpace: "pre-wrap", fontSize: 13.5 }} className="muted">{v.contenu}</div>
              </details>
            ))}
          </div></div>
        )}
      </div>
    </div>
  );
}
