import { getTranslations } from "next-intl/server";
import { actionRenouveler } from "@/app/actions/public";
import type { SessionLue } from "@/lib/auth/session";
import { Alerte } from "./Formulaire";
import { FormRenouveler } from "./FormulairesPublics";

/** Liste des accès renouvelables (échéance proche ou dépassée) et demande de renouvellement. */
export async function BlocRenouvellement({ session, locale }: { session: SessionLue; locale: string }) {
  const t = await getTranslations("compte.renouveler");
  const date = (d: Date) => d.toLocaleDateString(locale, { timeZone: "Africa/Kinshasa", day: "2-digit", month: "long", year: "numeric" });
  const r = session.utilisateur.rattachements.filter((x) => x.valideDepuis && x.valideJusquau);
  const demandes = r.filter((x) => x.statut === "RENOUVELLEMENT_DEMANDE");
  const choix = r
    .filter((x) => session.acces.renouvelables.includes(x.id) && (x.statut === "EXPIRE" || x.statut === "ACTIF"))
    .map((x) => ({ id: x.id, libelle: x.section.nom, detail: x.statut === "EXPIRE" ? t("expire", { date: date(x.valideJusquau!) }) : t("echeance", { date: date(x.valideJusquau!) }) }));
  return (
    <div className="form-stack">
      {demandes.map((x) => <Alerte key={x.id} type="info"><strong>{x.section.nom}</strong> · {t("demande", { date: date(x.demandeLe) })}</Alerte>)}
      {choix.length ? <FormRenouveler action={actionRenouveler} choix={choix} /> : !demandes.length && <p className="muted">{t("aucun")}</p>}
    </div>
  );
}
