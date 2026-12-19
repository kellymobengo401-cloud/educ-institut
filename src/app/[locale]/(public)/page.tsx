import Image from "next/image";
import { BarChart3, BellRing, Building2, Check, ClipboardCheck, GraduationCap, Landmark, Presentation, ShieldCheck, Sparkles } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Brand } from "@/components/brand/Brand";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";

/** Écran 1 — Accueil (maquette validée « accueil.html »). */
export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const tc = await getTranslations("common");

  const features = [
    { key: "courses", icon: GraduationCap },
    { key: "exercises", icon: ClipboardCheck },
    { key: "grades", icon: BarChart3 },
    { key: "news", icon: BellRing },
  ] as const;
  const spaces = [
    { key: "student", icon: GraduationCap },
    { key: "teacher", icon: Presentation },
    { key: "section", icon: Building2 },
    { key: "secretariat", icon: Landmark },
  ] as const;

  return (
    <>
      <PublicHeader brand={<Brand />} />
      <main>
        <section className="hero">
          <div className="container hero__grid">
            <div>
              <div className="hero__eyebrow"><Icon as={Sparkles} />{t("eyebrow")}</div>
              <h1>EDUC_INSTITUT</h1>
              <p className="hero__lead">{t("lead")}</p>
              <p className="hero__text">{t("text")}</p>
              <div className="hero__cta">
                <Link className="btn btn--primary btn--lg" href="/connexion">{tc("signIn")}</Link>
                <Link className="btn btn--outline btn--lg" href="/profils">{tc("signUp")}</Link>
              </div>
            </div>
            <div className="hero__media">
              <Image className="hero__photo" src="/photos/accueil-etudiante.jpg" alt={t("heroAlt")} width={1400} height={933} priority sizes="(max-width: 1024px) 100vw, 560px" />
              <div className="hero__badge">
                <span className="ico"><Icon as={ShieldCheck} /></span>
                <div><strong>{t("badgeTitle")}</strong><span>{t("badgeText")}</span></div>
              </div>
            </div>
          </div>
        </section>

        <section className="features" id="fonctionnalites" aria-label={t("featuresLabel")}>
          <div className="container features__grid">
            {features.map(({ key, icon }) => (
              <div className="feature" key={key}>
                <div className="feature__ico"><Icon as={icon} /></div>
                <h3>{t(`features.${key}.title`)}</h3>
                <p>{t(`features.${key}.text`)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="section-block" id="apropos">
          <div className="container">
            <div className="section-head">
              <h2>{t("spacesTitle")}</h2>
              <p>{t("spacesText")}</p>
            </div>
            <div className="spaces-grid">
              {spaces.map(({ key, icon }) => (
                <article className="card space-card" key={key}>
                  <div className="ico"><Icon as={icon} /></div>
                  <h3>{t(`spaces.${key}.title`)}</h3>
                  <ul>
                    {(["a", "b", "c"] as const).map((k) => (
                      <li key={k}><Icon as={Check} />{t(`spaces.${key}.${k}`)}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section-block" id="etablissements" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="pilot">
              <div className="ico"><Icon as={Landmark} /></div>
              <div>
                <h3>{t("pilotTitle")}</h3>
                <p>{t("pilotText")}</p>
              </div>
              <Link className="btn btn--blue" href="/profils">{t("pilotCta")}</Link>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
