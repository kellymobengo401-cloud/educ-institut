import "server-only";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import type { Space } from "@/config/navigation";
import { exigerEspace } from "./session";

/** Ouvre une page réservée à un ou plusieurs espaces : 404 ailleurs, garde de session sinon. */
export async function pageEspace<E extends Space>(params: Promise<{ locale: string; espace: string }>, attendus: readonly E[]) {
  const { locale, espace } = await params;
  if (!(attendus as readonly string[]).includes(espace)) notFound();
  setRequestLocale(locale);
  const session = await exigerEspace(espace as E, locale);
  return { locale, espace: espace as E, session };
}
