"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";

/**
 * Cloche de notifications. Lot L1 : état vide uniquement (aucune donnée inventée).
 * Le centre de notifications réel (lu / non lu) est livré au lot L7.
 */
export function NotificationsBell({ labels }: { labels: { title: string; empty: string; soon: string } }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  return (
    <div className="user-menu" ref={ref}>
      <button type="button" className="icon-btn" aria-label={labels.title} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon as={Bell} />
      </button>
      <div className={`dropdown notif-panel${open ? " is-open" : ""}`} role="dialog" aria-label={labels.title}>
        <div className="notif-panel__head"><span>{labels.title}</span></div>
        <div className="empty">
          <Icon as={BellOff} />
          <p>{labels.empty}</p>
          <p className="hint" style={{ marginTop: 6 }}>{labels.soon}</p>
        </div>
      </div>
    </div>
  );
}
