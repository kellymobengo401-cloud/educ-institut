"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";

export interface NotificationAffichee { id: string; texte: string; date: string; lien: string | null; lue: boolean }

/** Cloche de notifications : notifications réelles du compte (texte traduit côté serveur). */
export function NotificationsBell({ labels, items, nonLues, marquerLues }: {
  labels: { title: string; empty: string; markAllRead: string };
  items: NotificationAffichee[];
  nonLues: number;
  marquerLues: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  return (
    <div className="user-menu" ref={ref}>
      <button type="button" className="icon-btn" aria-label={`${labels.title}${nonLues ? ` (${nonLues})` : ""}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon as={Bell} />
        {nonLues > 0 && <span className="dot" />}
      </button>
      <div className={`dropdown notif-panel${open ? " is-open" : ""}`} role="dialog" aria-label={labels.title}>
        <div className="notif-panel__head">
          <span>{labels.title}</span>
          {nonLues > 0 && <form action={marquerLues}><button type="submit">{labels.markAllRead}</button></form>}
        </div>
        {items.length === 0 ? (
          <div className="empty"><Icon as={BellOff} /><p>{labels.empty}</p></div>
        ) : (
          <div style={{ maxHeight: 420, overflowY: "auto" }}>
            {items.map((n) => {
              const corps = <span className="notif__text">{n.texte}<small>{n.date}</small></span>;
              return n.lien
                ? <Link key={n.id} href={n.lien} className={`notif${n.lue ? "" : " is-unread"}`} onClick={() => setOpen(false)}>{corps}</Link>
                : <div key={n.id} className={`notif${n.lue ? "" : " is-unread"}`}>{corps}</div>;
            })}
          </div>
        )}
      </div>
    </div>
  );
}
