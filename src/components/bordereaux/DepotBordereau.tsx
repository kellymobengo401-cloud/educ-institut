"use client";

import { Camera, FileUp, ScanText } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Alerte, ErreurFormulaire, type EtatClient } from "@/components/comptes/Formulaire";
import { Envoyer, ErreursChamps, restaurerSaisie } from "@/components/pedagogie/Formulaires";

type Action = (etat: EtatClient, fd: FormData) => Promise<EtatClient>;
type Champs = { datePaiement?: string; reference?: string; montant?: string; banque?: string };
type Lecture = (fd: FormData) => Promise<{ champs?: Champs; erreur?: string }>;

/** Réduit une photo (côté navigateur) : 1800 px au plus, JPEG ~82 % → quelques centaines de Ko. */
async function compresser(f: File): Promise<File> {
  const directs = ["image/jpeg", "image/png", "application/pdf"];
  if (f.type === "application/pdf") return f;
  if (directs.includes(f.type) && f.size < 1.2 * 1024 * 1024) return f;
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    const r = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * r);
    c.height = Math.round(img.naturalHeight * r);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    if (!blob) return f;
    return new File([blob], (f.name.replace(/\.[^.]+$/, "") || "bordereau") + ".jpg", { type: "image/jpeg" });
  } catch {
    return f;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Dépôt d'un bordereau : photo prise dans l'application (caméra du téléphone, E5) ou fichier importé.
 * `remplacement` : nouveau justificatif pour un bordereau existant (le type de frais ne change pas).
 */
export function DepotBordereau({ action, lire, types, remplacement, maxDate }: { action: Action; lire: Lecture; types?: { id: string; libelle: string }[]; remplacement?: boolean; maxDate: string }) {
  const t = useTranslations("bordereaux.depot");
  const id = useId();
  // Champs proposés par la lecture automatique (trace D43), envoyés avec le dépôt.
  const [lus, setLus] = useState("");
  const [type, setType] = useState("");
  const [apercu, setApercu] = useState<{ url: string | null; nom: string; taille: number } | null>(null);
  const [source, setSource] = useState("IMPORT");
  const [prep, setPrep] = useState(false);
  const cache = useRef<HTMLInputElement>(null);
  // Fichier choisi, gardé en mémoire : remis dans le formulaire si le serveur refuse l'envoi.
  const choisi = useRef<File | null>(null);
  const formulaire = useRef<HTMLFormElement>(null);
  const [lecture, setLecture] = useState<{ etat: "cours" | "ok" | "vide" | "erreur"; lus?: string } | null>(null);
  const te = useTranslations("erreurs");
  const [etat, envoyer] = useActionState(async (p: EtatClient, fd: FormData) => {
    const r = await action(p, fd);
    if (r.ok) { setLus(""); setApercu(null); setLecture(null); choisi.current = null; }
    return r;
  }, {} as EtatClient);

  // Lecture automatique : propose des valeurs dans les champs ; l'étudiant les vérifie et les corrige.
  async function lireAuto() {
    const f = cache.current?.files?.[0];
    const form = formulaire.current;
    if (!f || !form) return;
    setLecture({ etat: "cours" });
    const fd = new FormData();
    fd.set("fichier", f);
    const r = await lire(fd).catch(() => ({ erreur: "lecture_impossible" }) as { champs?: Champs; erreur?: string });
    if (r.erreur || !r.champs) return setLecture({ etat: "erreur", lus: r.erreur ?? "lecture_impossible" });
    const champs = r.champs;
    const cles = (Object.keys(champs) as (keyof Champs)[]).filter((k) => champs[k] && !(k === "datePaiement" && champs[k]! > maxDate));
    for (const k of cles) {
      const el = form.elements.namedItem(k) as HTMLInputElement | null;
      if (el) el.value = champs[k]!;
    }
    setLus(cles.length ? JSON.stringify(Object.fromEntries(cles.map((k) => [k, champs[k]]))) : "");
    setLecture(cles.length ? { etat: "ok" } : { etat: "vide" });
  }
  const autres = types?.find((x) => x.id === type)?.libelle === "Autres frais";

  useEffect(() => {
    if (etat.ok || (!etat.erreur && !etat.champs)) return;
    restaurerSaisie(formulaire.current, etat);
    if (choisi.current && cache.current) {
      const dt = new DataTransfer();
      dt.items.add(choisi.current);
      cache.current.files = dt.files;
    }
  }, [etat]);

  async function choisir(e: React.ChangeEvent<HTMLInputElement>, src: string) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !cache.current) return;
    setPrep(true);
    const final = await compresser(f);
    const dt = new DataTransfer();
    dt.items.add(final);
    cache.current.files = dt.files;
    choisi.current = final;
    setSource(src);
    setLecture(null);
    setLus("");
    setApercu({ url: final.type.startsWith("image/") ? URL.createObjectURL(final) : null, nom: final.name, taille: final.size });
    setPrep(false);
  }

  return (
    <form ref={formulaire} action={envoyer} className="form-stack">
      {etat.ok && <Alerte type="success">{remplacement ? t("remplace") : t("depose")}</Alerte>}
      <ErreurFormulaire etat={etat} />
      <ErreursChamps etat={etat} />
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="champsLus" value={lus} readOnly />
      <input ref={cache} type="file" name="fichier" hidden tabIndex={-1} aria-hidden aria-label={t("apercu")} />
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <label className="btn btn--primary" style={{ cursor: "pointer" }}>
          <Camera size={18} aria-hidden /> {t("photo")}
          <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => choisir(e, "CAMERA_APPLI")} data-test="camera" />
        </label>
        <label className="btn btn--outline" style={{ cursor: "pointer" }}>
          <FileUp size={18} aria-hidden /> {t("importer")}
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,image/jpeg,image/png,application/pdf,image/*" hidden onChange={(e) => choisir(e, "IMPORT")} data-test="import" />
        </label>
      </div>
      {prep && <p className="muted">{t("preparation")}</p>}
      {apercu && (
        <div style={{ display: "flex", gap: 12, alignItems: "center", padding: 10, border: "1px solid var(--border, #e2e8f0)", borderRadius: 10 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {apercu.url ? <img src={apercu.url} alt={t("apercu")} style={{ width: 90, height: 90, objectFit: "cover", borderRadius: 8 }} /> : <FileUp size={36} aria-hidden />}
          <div style={{ flex: 1 }}><strong>{apercu.nom}</strong><br /><span className="muted" style={{ fontSize: 13 }}>{Math.max(1, Math.round(apercu.taille / 1024))} Ko · {t(source === "CAMERA_APPLI" ? "sourcePhoto" : "sourceImport")}</span></div>
          {apercu.url && <button type="button" className="btn btn--outline btn--sm" onClick={lireAuto} disabled={lecture?.etat === "cours"} aria-busy={lecture?.etat === "cours"}><ScanText size={16} aria-hidden /> {lecture?.etat === "cours" ? t("lectureEnCours") : t("lireAuto")}</button>}
        </div>
      )}
      {lecture?.etat === "ok" && <Alerte type="info">{t("lectureOk")}</Alerte>}
      {lecture?.etat === "vide" && <Alerte type="warning">{t("lectureVide")}</Alerte>}
      {lecture?.etat === "erreur" && <Alerte type="warning">{te.has(lecture.lus!) ? te(lecture.lus!) : t("lectureVide")}</Alerte>}
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>{t("formats")}</p>
      <div className="form-grid">
        {!remplacement && types && (
          <div className="field">
            <label htmlFor={`${id}-type`}>{t("type")}</label>
            <select id={`${id}-type`} className="input" name="typeFraisId" required value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">{t("choisir")}</option>
              {types.map((x) => <option key={x.id} value={x.id}>{x.libelle}</option>)}
            </select>
          </div>
        )}
        {autres && <div className="field"><label htmlFor={`${id}-autre`}>{t("libelleAutre")}</label><input id={`${id}-autre`} className="input" name="libelleAutre" required maxLength={120} /></div>}
        <div className="field"><label htmlFor={`${id}-date`}>{t("date")}</label><input id={`${id}-date`} className="input" type="date" name="datePaiement" required max={maxDate} min="2000-01-01" /></div>
        <div className="field"><label htmlFor={`${id}-ref`}>{t("reference")}</label><input id={`${id}-ref`} className="input" name="reference" maxLength={80} /></div>
        <div className="field"><label htmlFor={`${id}-montant`}>{t("montant")}</label><input id={`${id}-montant`} className="input" name="montant" maxLength={40} placeholder={t("montantExemple")} /></div>
        <div className="field"><label htmlFor={`${id}-banque`}>{t("banque")}</label><input id={`${id}-banque`} className="input" name="banque" maxLength={80} /></div>
      </div>
      <div><Envoyer>{remplacement ? t("boutonRemplacer") : t("bouton")}</Envoyer></div>
    </form>
  );
}
