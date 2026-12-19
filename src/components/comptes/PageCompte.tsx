import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { AuthHeader } from "@/components/layout/AuthHeader";

/** Gabarit des pages de compte (connexion exceptée) : en-tête simplifié, carte centrée. */
export async function PageCompte({ titre, intro, children, etapes = false, large = false }: { titre: string; intro?: string; children: ReactNode; etapes?: boolean; large?: boolean }) {
  const t = await getTranslations("compte.inscription");
  const carte = (
    <div className="card auth-form">
      <div className="auth-form__head"><h1>{titre}</h1>{intro && <p>{intro}</p>}</div>
      {children}
    </div>
  );
  return (
    <>
      <AuthHeader />
      <main className="container">
        {etapes ? (
          <div className="auth-wrap">
            <aside className="card auth-aside">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/photos/accueil-etudiante.jpg" alt="" />
              <div className="auth-aside__body">
                <h2>{t("etapesTitre")}</h2>
                <ol className="steps">
                  {(["a", "b", "c", "d"] as const).map((k, i) => <li key={k}><b>{i + 1}</b><span>{t(`etapes.${k}`)}</span></li>)}
                </ol>
              </div>
            </aside>
            {carte}
          </div>
        ) : (
          <div style={{ maxWidth: large ? 720 : 480, margin: "0 auto", padding: "40px 0 64px" }}>{carte}</div>
        )}
      </main>
    </>
  );
}
