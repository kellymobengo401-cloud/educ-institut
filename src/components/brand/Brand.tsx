import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

interface BrandProps {
  /** "onDark" : emblème posé sur une pastille blanche (barre latérale bleu marine), fidèle aux maquettes. */
  variant?: "default" | "onDark";
  href?: string;
  compact?: boolean;
}

/**
 * Marque EDUC_INSTITUT.
 * Règle absolue du cahier des charges : l'emblème officiel et le nom restent deux éléments séparés,
 * l'emblème garde ses proportions d'origine (1209 × 811).
 */
export async function Brand({ variant = "default", href = "/", compact = false }: BrandProps) {
  const t = await getTranslations("brand");
  const height = variant === "onDark" ? 26 : compact ? 28 : 40;
  const width = Math.round((height * 1209) / 811);
  const emblem = (
    <Image className="brand__emblem" src="/brand/emblem.png" alt={t("emblemAlt")} width={width} height={height} priority />
  );
  return (
    <Link href={href} className={`brand${variant === "onDark" ? " brand--on-dark" : ""}`}>
      {variant === "onDark" ? <span className="brand__tile">{emblem}</span> : emblem}
      <span className="brand__name" style={compact ? { fontSize: 15 } : undefined}>{t("name")}</span>
    </Link>
  );
}
