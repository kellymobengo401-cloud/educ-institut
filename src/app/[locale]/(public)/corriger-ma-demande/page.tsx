import { getTranslations, setRequestLocale } from "next-intl/server";
import { actionCorrection } from "@/app/actions/public";
import { Alerte } from "@/components/comptes/Formulaire";
import { FormCorrection } from "@/components/comptes/FormulairesPublics";
import { PageCompte } from "@/components/comptes/PageCompte";
import { db } from "@/lib/db";
import { lireDemandeACorriger } from "@/lib/comptes/demandes";

export async function generateMetadata() {
  const t = await getTranslations("pages");
  return { title: t("correct") };
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/corriger-ma-demande">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const jeton = String((await searchParams).jeton ?? "");
  const [t, tp] = await Promise.all([getTranslations("compte"), getTranslations("pages")]);
  const d = jeton ? await lireDemandeACorriger(jeton) : null;
  if (!d) return <PageCompte titre={tp("correct")}><Alerte type="warning">{t("correction.lienInvalide")}</Alerte></PageCompte>;
  const u = d.utilisateur;
  const promotions = u.profilEtudiant
    ? await db.promotion.findMany({ where: { sectionId: u.profilEtudiant.sectionId, actif: true }, orderBy: { ordre: "asc" }, select: { id: true, libelle: true } })
    : null;
  const valeurs = {
    nom: u.nom, postnom: u.postnom ?? "", prenom: u.prenom, telephone: u.telephone ?? "",
    promotionId: u.profilEtudiant?.promotionId ?? "", matricule: u.profilEtudiant?.matricule ?? "", fonctionAcademique: u.profilEnseignant?.fonctionAcademique ?? "",
  };
  return (
    <PageCompte titre={tp("correct")} intro={t("correction.intro")} large>
      <div style={{ marginBottom: 16 }}>
        <Alerte type="warning">{d.motifs.map((m) => <div key={m.section}><strong>{m.section}</strong> : {m.motif}</div>)}</Alerte>
      </div>
      <FormCorrection action={actionCorrection.bind(null, jeton)} valeurs={valeurs} promotions={promotions} />
    </PageCompte>
  );
}
