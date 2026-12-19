import type { LucideIcon, LucideProps } from "lucide-react";

/** Icône harmonisée avec le système visuel (classe .icon des maquettes). */
export function Icon({ as: Component, className, ...props }: { as: LucideIcon } & LucideProps) {
  return <Component className={`icon${className ? ` ${className}` : ""}`} aria-hidden="true" {...props} />;
}
