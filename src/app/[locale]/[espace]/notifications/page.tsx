import { getTranslations } from "next-intl/server";
import { actionNotificationsLues } from "@/app/actions/publications";
import { EnTete, Vide } from "@/components/ui/EnTete";
import { Link } from "@/i18n/navigation";
import { pageEspace } from "@/lib/auth/page";
import { db } from "@/lib/db";
import { dateHeure } from "@/lib/format";

/** Historique complet des notifications (la cloche n'affiche que les plus récentes). */
export default async function Page({ params, searchParams }: PageProps<"/[locale]/[espace]/notifications">) {
  const { espace, session, locale } = await pageEspace(params, ["secretariat", "section", "enseignant", "etudiant"] as const);
  const t = await getTranslations();
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const parPage = 50;
  const [items, total, nonLues] = await Promise.all([
    db.notification.findMany({ where: { utilisateurId: session.utilisateur.id }, orderBy: { creeLe: "desc" }, skip: (page - 1) * parPage, take: parPage }),
    db.notification.count({ where: { utilisateurId: session.utilisateur.id } }),
    db.notification.count({ where: { utilisateurId: session.utilisateur.id, luLe: null } }),
  ]);
  return (
    <>
      <EnTete titre={t("navItems.notifications")} sousTitre={t("peda.notifs.intro", { total, nonLues })}
        actions={nonLues > 0 ? <form action={actionNotificationsLues}><button className="btn btn--outline btn--sm" type="submit">{t("shell.markAllRead")}</button></form> : undefined} />
      {items.length === 0 ? <Vide texte={t("shell.noNotifications")} /> : (
        <div className="card"><ul className="list">{items.map((n) => {
          const texte = t.has(n.cleMessage) ? t(n.cleMessage, (n.parametres ?? {}) as Record<string, string>) : n.cleMessage;
          const lien = n.lien?.startsWith("/annonces") ? `/${espace}${n.lien}` : n.lien;
          return (
            <li key={n.id} className="list__item" style={{ display: "flex", justifyContent: "space-between", gap: 10, fontWeight: n.luLe ? 400 : 600 }}>
              <span>{lien ? <Link href={lien}>{texte}</Link> : texte}</span>
              <span className="muted" style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>{dateHeure(n.creeLe, locale)}</span>
            </li>
          );
        })}</ul></div>
      )}
      {total > parPage && (
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          {page > 1 && <Link className="btn btn--outline btn--sm" href={`/${espace}/notifications?page=${page - 1}`}>←</Link>}
          {page * parPage < total && <Link className="btn btn--outline btn--sm" href={`/${espace}/notifications?page=${page + 1}`}>→</Link>}
        </div>
      )}
    </>
  );
}
