/**
 * Navigation des quatre espaces.
 *
 * Source unique pour la barre latérale : chaque espace ne voit que ses propres
 * entrées. L'affichage d'un menu n'accorde aucun droit : chaque écran vérifie
 * les permissions côté serveur (lot L2).
 */
import type { LucideIcon } from "lucide-react";
import {
  Award, BookOpen, Building2, CalendarRange, CheckCheck, ClipboardCheck, ClipboardList, FolderOpen,
  GraduationCap, LayoutDashboard, Layers, Megaphone, Network, Presentation, Receipt, ScrollText,
  Settings, ShieldCheck, SquarePen, Timer, TrendingUp, User, UserCheck, UserCog,
} from "lucide-react";

export const SPACES = ["plateforme", "etablissement", "section", "enseignant", "etudiant"] as const;
export type Space = (typeof SPACES)[number];

export function isSpace(value: string): value is Space {
  return (SPACES as readonly string[]).includes(value);
}

export type NavGroupKey =
  | "pilotage" | "system" | "organisation" | "communication" | "accounts" | "academic"
  | "content" | "administration" | "teaching" | "studies" | "account";

export type NavItemKey =
  | "dashboard" | "institutions" | "institutionAdmins" | "platformLog" | "settings"
  | "sections" | "promotionModels" | "academicYears" | "feeTypes" | "institutionAnnouncements"
  | "institutionLog" | "requests" | "students" | "teachers" | "delegates" | "promotions"
  | "subjects" | "gradeValidation" | "receipts" | "materials" | "sectionAnnouncements"
  | "auditLog" | "myCourses" | "exercises" | "quizzes" | "corrections" | "officialGrades"
  | "announcements" | "profile" | "activities" | "myGrades" | "progress" | "myReceipts";

export interface NavItem {
  key: NavItemKey;
  icon: LucideIcon;
  /** Segment d'URL sous /[locale]/[espace]/ ("" pour le tableau de bord). */
  segment: string;
  /** Lot du plan de développement qui livre cet écran. */
  lot: string;
}

export interface NavGroup {
  group: NavGroupKey;
  items: NavItem[];
}

export const NAVIGATION: Record<Space, NavGroup[]> = {
  plateforme: [
    { group: "pilotage", items: [
      { key: "dashboard", icon: LayoutDashboard, segment: "", lot: "L2" },
      { key: "institutions", icon: Building2, segment: "etablissements", lot: "L2" },
      { key: "institutionAdmins", icon: UserCog, segment: "administrateurs", lot: "L2" },
    ] },
    { group: "system", items: [
      { key: "platformLog", icon: ScrollText, segment: "journal", lot: "L2" },
      { key: "settings", icon: Settings, segment: "parametres", lot: "L2" },
    ] },
  ],
  etablissement: [
    { group: "pilotage", items: [
      { key: "dashboard", icon: LayoutDashboard, segment: "", lot: "L3" },
    ] },
    { group: "organisation", items: [
      { key: "sections", icon: Network, segment: "sections", lot: "L3" },
      { key: "promotionModels", icon: Layers, segment: "modeles-promotions", lot: "L3" },
      { key: "academicYears", icon: CalendarRange, segment: "annees", lot: "L3" },
      { key: "feeTypes", icon: Receipt, segment: "types-frais", lot: "L4-bis" },
    ] },
    { group: "communication", items: [
      { key: "institutionAnnouncements", icon: Megaphone, segment: "communiques", lot: "L7" },
    ] },
    { group: "administration", items: [
      { key: "institutionLog", icon: ScrollText, segment: "journal", lot: "L2" },
      { key: "settings", icon: Settings, segment: "parametres", lot: "L2" },
    ] },
  ],
  section: [
    { group: "pilotage", items: [
      { key: "dashboard", icon: LayoutDashboard, segment: "", lot: "L8" },
    ] },
    { group: "accounts", items: [
      { key: "requests", icon: UserCheck, segment: "demandes", lot: "L2" },
      { key: "students", icon: GraduationCap, segment: "etudiants", lot: "L2" },
      { key: "teachers", icon: Presentation, segment: "enseignants", lot: "L2" },
      { key: "delegates", icon: ShieldCheck, segment: "delegues", lot: "L2" },
    ] },
    { group: "academic", items: [
      { key: "promotions", icon: Layers, segment: "promotions", lot: "L3" },
      { key: "subjects", icon: BookOpen, segment: "matieres", lot: "L3" },
      { key: "gradeValidation", icon: ClipboardCheck, segment: "notes", lot: "L6" },
      { key: "receipts", icon: Receipt, segment: "bordereaux", lot: "L4-bis" },
    ] },
    { group: "content", items: [
      { key: "materials", icon: FolderOpen, segment: "supports", lot: "L4" },
      { key: "sectionAnnouncements", icon: Megaphone, segment: "communiques", lot: "L7" },
    ] },
    { group: "administration", items: [
      { key: "auditLog", icon: ScrollText, segment: "journal", lot: "L2" },
      { key: "settings", icon: Settings, segment: "parametres", lot: "L2" },
    ] },
  ],
  enseignant: [
    { group: "pilotage", items: [
      { key: "dashboard", icon: LayoutDashboard, segment: "", lot: "L8" },
    ] },
    { group: "teaching", items: [
      { key: "myCourses", icon: BookOpen, segment: "cours", lot: "L3" },
      { key: "materials", icon: FolderOpen, segment: "supports", lot: "L4" },
      { key: "exercises", icon: SquarePen, segment: "exercices", lot: "L5" },
      { key: "quizzes", icon: Timer, segment: "interrogations", lot: "L5" },
      { key: "corrections", icon: CheckCheck, segment: "corrections", lot: "L5" },
      { key: "officialGrades", icon: ClipboardList, segment: "notes", lot: "L6" },
      { key: "announcements", icon: Megaphone, segment: "communiques", lot: "L7" },
    ] },
    { group: "account", items: [
      { key: "profile", icon: User, segment: "profil", lot: "L2" },
      { key: "settings", icon: Settings, segment: "parametres", lot: "L2" },
    ] },
  ],
  etudiant: [
    { group: "pilotage", items: [
      { key: "dashboard", icon: LayoutDashboard, segment: "", lot: "L8" },
    ] },
    { group: "studies", items: [
      { key: "myCourses", icon: BookOpen, segment: "cours", lot: "L3" },
      { key: "materials", icon: FolderOpen, segment: "supports", lot: "L4" },
      { key: "activities", icon: SquarePen, segment: "activites", lot: "L5" },
      { key: "myGrades", icon: Award, segment: "notes", lot: "L6" },
      { key: "progress", icon: TrendingUp, segment: "progression", lot: "L8" },
      { key: "announcements", icon: Megaphone, segment: "communiques", lot: "L7" },
    ] },
    { group: "account", items: [
      { key: "myReceipts", icon: Receipt, segment: "bordereaux", lot: "L4-bis" },
      { key: "profile", icon: User, segment: "profil", lot: "L2" },
      { key: "settings", icon: Settings, segment: "parametres", lot: "L2" },
    ] },
  ],
};

/** Retrouve l'entrée de navigation correspondant à un segment d'URL. */
export function findNavItem(space: Space, segment: string): NavItem | undefined {
  for (const group of NAVIGATION[space]) {
    const item = group.items.find((i) => i.segment === segment);
    if (item) return item;
  }
  return undefined;
}
