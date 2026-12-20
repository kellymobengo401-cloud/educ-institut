import { getTranslations } from "next-intl/server";
import { actionDeposerBordereau, actionLireBordereau, actionVerifierBordereau } from "@/app/actions/bordereaux";
import { DepotBordereau } from "@/components/bordereaux/DepotBordereau";
import { Envoyer, FormAction } from "@/components/pedagogie/Formulaires";
import { Badge, Carte, Repli, taille } from "@/components/pedagogie/Vues";
import { EnTete, Vide } from "@/components/ui/EnTete";
import type { StatutBordereau } from "@/generated/prisma/enums";
import { pageEspace } from "@/lib/auth/page";
import { bordereauxEtudiant, bordereauxSection, MOTIFS } from "@/lib/bordereaux";
import { nomComplet } from "@/lib/comptes/commun";
import { db } from "@/lib/db";
import { dateCourte, dateHeure } from "@/lib/format";
import { sectionsPour } from "@/lib/pedagogie/acces";

const TON = { DEPOSE: "warning", VERIFIE: "success", NON_CONFORME: "danger" } as const;
const STATUTS: StatutBordereau[] = ["DEPOSE", "NON_CONFORME", "VERIFIE"];
type Version = Awaited<ReturnType<typeof bordereauxEtudiant>>[number]["versions"][number];

/** Bordereaux : dépôt et suivi (étudiant), vérification (Section, groupe BORDEREAUX). */
export default async function Page({ params, searchParams }: PageProps<"/[locale]/[espace]/bordereaux">) {
  const { espace, session, locale } = await pageEspace(params, ["etudiant", "section"] as const, "BORDEREAUX");
  const [t, tn] = await Promise.all([getTranslations("bordereaux"), getTranslations("navItems")]);
  const aujourdhui = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Kinshasa" });
  const motif = (m: string | null) => {
    if (!m) return "";
    const [code, precision] = m.split("|");
    const lib = (MOTIFS as readonly string[]).includes(code) ? t(`motifs.${code}`) : code;
    return precision ? `${lib} — ${precision}` : lib;
  };
  const detailsVersion = (b: { id: string }, v: Version, courante: boolean) => (
    <div key={v.id} style={{ display: "grid", gap: 6, fontSize: 14, padding: courante ? 0 : "10px 0", borderTop: courante ? undefined : "1px solid var(--border, #e2e8f0)" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <strong>{t("version", { n: v.version })}</strong>
        <Badge ton={TON[v.statut]}>{t(`statuts.${v.statut}`)}</Badge>
        <span className="muted">{t("deposeLe", { date: dateHeure(v.deposeLe, locale) })} · {t(v.source === "CAMERA_APPLI" ? "depot.sourcePhoto" : "depot.sourceImport")}</span>
      </div>
      <div>
        {t("champ.date")} : <strong>{dateCourte(v.datePaiement, locale)}</strong>
        {v.reference && <> · {t("champ.reference")} : <strong>{v.reference}</strong></>}
        {v.montant && <> · {t("champ.montant")} : <strong>{v.montant}</strong></>}
        {v.banque && <> · {t("champ.banque")} : <strong>{v.banque}</strong></>}
      </div>
      {espace === "section" && v.champsLus && (() => {
        const modifies = Array.isArray(v.champsModifies) ? (v.champsModifies as string[]) : [];
        return <div className="muted" style={{ fontSize: 13 }}>{modifies.length ? t("traceCorrigee", { champs: modifies.map((k) => t(`champ.${k}`)).join(", ") }) : t("traceIdentique")}</div>;
      })()}
      {v.statut === "NON_CONFORME" && v.motif && <div className="alert alert--warning" style={{ margin: 0 }}><div><strong>{t("motif")} :</strong> {motif(v.motif)}</div></div>}
      {v.verifieLe && <div className="muted">{t("verifieLe", { date: dateHeure(v.verifieLe, locale) })}</div>}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <a className="btn btn--outline btn--sm" href={`/api/fichiers/${v.fichier.id}`} target="_blank" rel="noopener">{t("voir")} ({taille(v.fichier.taille)})</a>
        <a className="btn btn--outline btn--sm" href={`/api/bordereaux/${b.id}/copie?v=${v.version}`}>{t("copiePdf")}</a>
      </div>
    </div>
  );

  if (espace === "etudiant") {
    const [liste, types] = await Promise.all([
      bordereauxEtudiant(session.utilisateur.id),
      db.typeFrais.findMany({ where: { actif: true }, orderBy: { libelle: "asc" } }),
    ]);
    const ordre = (l: string) => (l === "Autres frais" ? "zz" : l);
    types.sort((a, b) => ordre(a.libelle).localeCompare(ordre(b.libelle), "fr"));
    return (
      <>
        <EnTete titre={tn("myReceipts")} sousTitre={t("introEtudiant")} />
        <div className="alert alert--info" style={{ marginBottom: 16 }}><div>{t("acces")}</div></div>
        <Repli titre={t("nouveau")} ouvert={liste.length === 0}>
          <DepotBordereau action={actionDeposerBordereau.bind(null, null)} lire={actionLireBordereau} types={types.map((x) => ({ id: x.id, libelle: x.libelle }))} maxDate={aujourdhui} />
        </Repli>
        {liste.length === 0 ? <Vide texte={t("aucunEtudiant")} /> : liste.map((b) => {
          const [courante, ...anciennes] = b.versions;
          return (
            <Carte key={b.id} titre={b.libelleAutre ? `${b.typeFrais.libelle} — ${b.libelleAutre}` : b.typeFrais.libelle} sousTitre={b.annee.libelle} actions={<Badge ton={TON[b.statut]}>{t(`statuts.${b.statut}`)}</Badge>}>
              {courante && detailsVersion(b, courante, true)}
              {b.statut !== "VERIFIE" && (
                <div style={{ marginTop: 12 }}><Repli titre={b.statut === "NON_CONFORME" ? t("remplacerNonConforme") : t("remplacer")} ouvert={b.statut === "NON_CONFORME"}>
                  <DepotBordereau action={actionDeposerBordereau.bind(null, b.id)} lire={actionLireBordereau} remplacement maxDate={aujourdhui} />
                </Repli></div>
              )}
              {anciennes.length > 0 && <div style={{ marginTop: 12 }}><Repli titre={t("historique", { n: anciennes.length })}>{anciennes.map((v) => detailsVersion(b, v, false))}</Repli></div>}
            </Carte>
          );
        })}
      </>
    );
  }

  // ---------------------------------------------------------------- Section : vérification
  const sections = await sectionsPour(session, "BORDEREAUX");
  const sp = await searchParams;
  const lire = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const statut = STATUTS.includes(lire("statut") as StatutBordereau) ? (lire("statut") as StatutBordereau) : undefined;
  const filtres = { promotionId: lire("promotion") || undefined, typeFraisId: lire("type") || undefined, statut, recherche: lire("q").trim().slice(0, 80) || undefined };
  const [liste, promotions, types, compte] = await Promise.all([
    bordereauxSection(sections, filtres),
    db.promotion.findMany({ where: { sectionId: { in: sections }, actif: true }, include: { section: { select: { nom: true } } }, orderBy: [{ section: { nom: "asc" } }, { ordre: "asc" }] }),
    db.typeFrais.findMany({ orderBy: { libelle: "asc" } }),
    db.bordereau.groupBy({ by: ["statut"], where: { sectionId: { in: sections } }, _count: true }),
  ]);
  const nb = (s: StatutBordereau) => compte.find((c) => c.statut === s)?._count ?? 0;
  const plusieurs = sections.length > 1;
  return (
    <>
      <EnTete titre={tn("receipts")} sousTitre={t("introSection")} />
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
        {STATUTS.map((s) => <a key={s} className={`btn btn--sm ${statut === s ? "btn--primary" : "btn--outline"}`} href={`?statut=${s}`}>{t(`statuts.${s}`)} ({nb(s)})</a>)}
        <a className={`btn btn--sm ${!statut ? "btn--primary" : "btn--outline"}`} href="?">{t("tous")}</a>
      </div>
      <form method="get" className="card" style={{ padding: 16, marginBottom: 18, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div className="field" style={{ minWidth: 180 }}><label htmlFor="f-promo">{t("filtres.promotion")}</label>
          <select id="f-promo" className="input" name="promotion" defaultValue={filtres.promotionId ?? ""}><option value="">{t("tous")}</option>{promotions.map((p) => <option key={p.id} value={p.id}>{plusieurs ? `${p.section.nom} — ` : ""}{p.libelle}</option>)}</select></div>
        <div className="field" style={{ minWidth: 180 }}><label htmlFor="f-type">{t("depot.type")}</label>
          <select id="f-type" className="input" name="type" defaultValue={filtres.typeFraisId ?? ""}><option value="">{t("tous")}</option>{types.map((x) => <option key={x.id} value={x.id}>{x.libelle}</option>)}</select></div>
        <div className="field" style={{ minWidth: 160 }}><label htmlFor="f-statut">{t("filtres.etat")}</label>
          <select id="f-statut" className="input" name="statut" defaultValue={statut ?? ""}><option value="">{t("tous")}</option>{STATUTS.map((s) => <option key={s} value={s}>{t(`statuts.${s}`)}</option>)}</select></div>
        <div className="field" style={{ minWidth: 200, flex: 1 }}><label htmlFor="f-q">{t("filtres.recherche")}</label><input id="f-q" className="input" name="q" defaultValue={filtres.recherche ?? ""} placeholder={t("filtres.rechercheAide")} /></div>
        <button className="btn btn--primary" type="submit">{t("filtres.appliquer")}</button>
      </form>
      {liste.length === 0 ? <Vide texte={t("aucunSection")} /> : liste.map((b) => {
        const [courante, ...anciennes] = b.versions;
        const e = b.etudiant;
        return (
          <Carte key={b.id} titre={`${nomComplet(e.utilisateur)}${e.matricule ? ` · ${e.matricule}` : ""}`}
            sousTitre={`${e.promotion.libelle} · ${b.libelleAutre ? `${b.typeFrais.libelle} — ${b.libelleAutre}` : b.typeFrais.libelle} · ${b.annee.libelle}`}
            actions={<Badge ton={TON[b.statut]}>{t(`statuts.${b.statut}`)}</Badge>}>
            {courante && detailsVersion(b, courante, true)}
            {b.statut === "DEPOSE" && (
              <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
                <FormAction action={actionVerifierBordereau.bind(null, b.id)} succes={t("verifieOk")}>
                  <input type="hidden" name="decision" value="VERIFIE" />
                  <div><Envoyer variante="primary">{t("marquerVerifie")}</Envoyer></div>
                </FormAction>
                <Repli titre={t("declarerNonConforme")}>
                  <FormAction action={actionVerifierBordereau.bind(null, b.id)} succes={t("nonConformeOk")}>
                    <input type="hidden" name="decision" value="NON_CONFORME" />
                    <div className="field"><label htmlFor={`m-${b.id}`}>{t("motif")}</label>
                      <select id={`m-${b.id}`} className="input" name="motif" required defaultValue=""><option value="">{t("depot.choisir")}</option>{MOTIFS.map((m) => <option key={m} value={m}>{t(`motifs.${m}`)}</option>)}</select></div>
                    <div className="field"><label htmlFor={`p-${b.id}`}>{t("precision")}</label><input id={`p-${b.id}`} className="input" name="precision" maxLength={240} /></div>
                    <p className="muted" style={{ fontSize: 13, margin: 0 }}>{t("nonConformeAide")}</p>
                    <div><Envoyer variante="danger-outline">{t("confirmerNonConforme")}</Envoyer></div>
                  </FormAction>
                </Repli>
              </div>
            )}
            {anciennes.length > 0 && <div style={{ marginTop: 12 }}><Repli titre={t("historique", { n: anciennes.length })}>{anciennes.map((v) => detailsVersion(b, v, false))}</Repli></div>}
          </Carte>
        );
      })}
    </>
  );
}
