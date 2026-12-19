import { AlertTriangle, CalendarClock, ClipboardCheck, GraduationCap, MailWarning, Presentation, UserCheck, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Alerte } from "@/components/comptes/Formulaire";
import { EnTete } from "@/components/ui/EnTete";
import { Icon } from "@/components/ui/Icon";
import type { Space } from "@/config/navigation";
import { Link } from "@/i18n/navigation";
import type { SessionLue } from "@/lib/auth/session";
import { statsSecretariat, statsSection } from "@/lib/comptes/vues";
import { env } from "@/lib/env";
import { dateCourte, tonStatut } from "@/lib/format";

function Stat({ icone, teinte, label, valeur, lien, voir }: { icone: LucideIcon; teinte: string; label: string; valeur: number; lien?: string; voir: string }) {
  return (
    <div className="card stat">
      <span className={`stat__ico ${teinte}`}><Icon as={icone} /></span>
      <div style={{ flex: 1 }}>
        <div className="stat__label">{label}</div>
        <div className="stat__value">{valeur}</div>
        {lien && <div className="stat__meta"><Link href={lien}>{voir} →</Link></div>}
      </div>
    </div>
  );
}

const grille = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 16, marginBottom: 22 } as const;

/** Tableau de bord de chaque espace, à partir des données réelles (aucun chiffre inventé). */
export async function TableauDeBord({ espace, session, locale }: { espace: Space; session: SessionLue; locale: string }) {
  const t = await getTranslations();
  const g = await getTranslations("gestion");
  const modeDev = env().EMAIL_TRANSPORT !== "brevo";
  const bandeau = modeDev ? <div style={{ marginBottom: 18 }}><Alerte type="warning">{g("tableau.modeEmail")}</Alerte></div> : null;

  if (espace === "section") {
    const s = await statsSection(session.gerees);
    return (
      <>
        <EnTete titre={t("spaces.section.dashboardTitle")} />
        {bandeau}
        <div style={grille}>
          <Stat icone={UserCheck} teinte="tint-blue" label={g("tableau.demandes")} valeur={s.demandes} lien="/section/demandes" voir={g("tableau.voir")} />
          <Stat icone={ClipboardCheck} teinte="tint-orange" label={g("tableau.enAttenteActivation")} valeur={s.enAttenteActivation} lien="/section/demandes?filtre=approuvees" voir={g("tableau.voir")} />
          <Stat icone={GraduationCap} teinte="tint-green" label={g("tableau.etudiants")} valeur={s.etudiants} lien="/section/etudiants" voir={g("tableau.voir")} />
          <Stat icone={Presentation} teinte="tint-green" label={g("tableau.enseignants")} valeur={s.enseignants} lien="/section/enseignants" voir={g("tableau.voir")} />
          <Stat icone={MailWarning} teinte="tint-red" label={g("tableau.echecs")} valeur={s.echecs} lien="/section/envois" voir={g("tableau.voir")} />
          <Stat icone={CalendarClock} teinte="tint-orange" label={g("tableau.echeances")} valeur={s.echeances} voir={g("tableau.voir")} />
        </div>
      </>
    );
  }

  if (espace === "secretariat") {
    const s = await statsSecretariat();
    const demandes = s.parSection.reduce((n, x) => n + x.demandes, 0);
    return (
      <>
        <EnTete titre={t("spaces.secretariat.dashboardTitle")} />
        {bandeau}
        <div style={grille}>
          <Stat icone={Users} teinte="tint-blue" label={g("tableau.sections")} valeur={s.parSection.length} lien="/secretariat/sections" voir={g("tableau.voir")} />
          <Stat icone={ClipboardCheck} teinte="tint-orange" label={t("navItems.publicationsReview")} valeur={s.enAttenteValidation} lien="/secretariat/validations" voir={g("tableau.voir")} />
          <Stat icone={UserCheck} teinte="tint-blue" label={g("tableau.demandes")} valeur={demandes} voir={g("tableau.voir")} />
          <Stat icone={MailWarning} teinte="tint-red" label={g("tableau.echecs")} valeur={s.echecsGestion} lien="/secretariat/envois" voir={g("tableau.voir")} />
        </div>
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>{g("colonnes.section")}</th><th>{g("tableau.demandes")}</th><th>{g("tableau.etudiants")}</th><th>{g("tableau.enseignants")}</th><th>{g("tableau.responsables")}</th></tr></thead>
            <tbody>
              {s.parSection.map((x) => (
                <tr key={x.id}>
                  <td><strong>{x.nom}</strong> <code className="muted">{x.code}</code></td><td>{x.demandes}</td><td>{x.etudiants}</td><td>{x.enseignants}</td>
                  <td>{x.responsables === 0 ? <span className="badge badge--warning badge--plain"><Icon as={AlertTriangle} />0</span> : x.responsables}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  // Enseignant et Étudiant : sections ouvertes et échéances.
  const r = session.utilisateur.rattachements.filter((x) => x.valideDepuis);
  return (
    <>
      <EnTete titre={t(`spaces.${espace}.dashboardTitle`)} />
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th>{g("colonnes.section")}</th><th>{g("colonnes.statut")}</th><th>{g("colonnes.echeance")}</th></tr></thead>
          <tbody>
            {r.map((x) => (
              <tr key={x.id}><td><strong>{x.section.nom}</strong></td><td><span className={`badge badge--${tonStatut(x.statut)}`}>{g(`statuts.${x.statut}`)}</span></td><td>{dateCourte(x.valideJusquau, locale)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {session.acces.renouvelables.length > 0 && (
        <div style={{ marginTop: 16 }}><Alerte type="warning">{t("compte.renouveler.intro")} <Link href={`/${espace}/renouvellement`}>{t("navItems.renewal")}</Link></Alerte></div>
      )}
    </>
  );
}
