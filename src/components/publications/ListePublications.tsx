import { getTranslations } from "next-intl/server";
import { Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { dateHeure } from "@/lib/format";
import { tonPublication } from "./VuePublication";

export async function ListePublications({ lignes, base, locale }: { lignes: { id: string; titre: string; statut: string; urgente: boolean; majLe: Date; section?: { nom: string } | null }[]; base: string; locale: string }) {
  const t = await getTranslations("publications");
  if (!lignes.length) return <Vide texte={t("aucune")} />;
  return (
    <div className="card table-wrap">
      <table className="table">
        <thead><tr><th>{t("colonnes.titre")}</th><th>{t("colonnes.section")}</th><th>{t("colonnes.date")}</th><th>{t("colonnes.statut")}</th><th /></tr></thead>
        <tbody>
          {lignes.map((p) => (
            <tr key={p.id}>
              <td><strong>{p.titre}</strong>{p.urgente && <> <span className="badge badge--danger">{t("urgente")}</span></>}</td>
              <td>{p.section?.nom ?? t("secretariat")}</td>
              <td>{dateHeure(p.majLe, locale)}</td>
              <td><span className={`badge badge--${tonPublication(p.statut)}`}>{t(`statuts.${p.statut}`)}</span></td>
              <td><Link className="btn btn--outline btn--sm" href={`${base}/${p.id}`}>{t("ouvrir")}</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
