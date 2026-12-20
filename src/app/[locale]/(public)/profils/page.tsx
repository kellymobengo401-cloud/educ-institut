import Image from "next/image";
import { ArrowRight, GraduationCap, Presentation, Settings } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthHeader } from "@/components/layout/AuthHeader";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";

export async function generateMetadata() {
  const t = await getTranslations("profiles");
  return { title: t("title") };
}

/** Écran 6 — Choix du profil (maquette validée « profils.html »). */
export default async function ProfilesPage({ params }: PageProps<"/[locale]/profils">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("profiles");
  const tc = await getTranslations("common");

  const profiles = [
    { key: "student", icon: GraduationCap, photo: "/photos/profil-etudiant.jpg", href: "/inscription/etudiant" },
    { key: "teacher", icon: Presentation, photo: "/photos/profil-enseignant.jpg", href: "/inscription/enseignant" },
    // Pas d'inscription publique pour la Section : les comptes sont créés par l'établissement.
    { key: "section", icon: Settings, photo: "/photos/profil-section.jpg", href: "/connexion" },
  ] as const;

  return (
    <>
      <AuthHeader />
      <main className="container">
        <div className="page-title">
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
        </div>
        <div className="profiles">
          {profiles.map((p, i) => (
            <article className="card profile-card" key={p.key}>
              <Image className="profile-card__photo" src={p.photo} alt={t(`${p.key}.alt`)} width={900} height={675} sizes="(max-width: 760px) 120px, 380px" loading={i < 4 ? "eager" : "lazy"} />
              <div className="profile-card__body">
                <div className="profile-card__ico"><Icon as={p.icon} /></div>
                <h2>{t(`${p.key}.title`)}</h2>
                <p>{t(`${p.key}.text`)}</p>
                <Link className="btn btn--primary btn--block" href={p.href}>{tc("continue")} <Icon as={ArrowRight} /></Link>
                <span className="profile-card__note">{t(`${p.key}.note`)}</span>
              </div>
            </article>
          ))}
        </div>
      </main>
    </>
  );
}
