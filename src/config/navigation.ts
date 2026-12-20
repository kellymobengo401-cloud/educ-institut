/**
 * Navigation des quatre espaces ISS/KIN (réorientation du 19/12/2026, docs/07) :
 * Secrétariat académique, Section, Enseignant, Étudiant.
 *
 * Source unique pour la barre latérale : chaque espace ne voit que ses propres entrées.
 * L'affichage d'un menu n'accorde aucun droit : chaque écran vérifie l'accès côté serveur.
 */
import type { LucideIcon } from "lucide-react";
import {
  Award, BookOpen, CheckCheck, ClipboardCheck, ClipboardList, FolderOpen, GraduationCap, LayoutDashboard,
  Layers, MailWarning, Megaphone, Network, Presentation, Receipt, RefreshCw, ScrollText, Send, Settings,
  ShieldCheck, SquarePen, Timer, TrendingUp, User, UserCheck, UserCog, UserPlus, Bell, CalendarDays, Users, Library,
} from "lucide-react";

export const SPACES = ["secretariat", "section", "enseignant", "etudiant"] as const;
export type Space = (typeof SPACES)[number];

export function isSpace(value: string): value is Space {
  return (SPACES as readonly string[]).includes(value);
}

export type NavGroupKey =
  | "pilotage" | "organisation" | "communication" | "accounts" | "academic"
  | "content" | "administration" | "teaching" | "studies" | "account";

export type NavItemKey =
  | "dashboard" | "sections" | "sectionAdmins" | "publicationsReview" | "secretariatAnnouncements"
  | "settings" | "requests" | "students" | "teachers" | "delegates" | "newAccount" | "emailFailures"
  | "promotions" | "subjects" | "gradeValidation" | "receipts" | "materials" | "sectionAnnouncements"
  | "auditLog" | "myCourses" | "exercises" | "quizzes" | "corrections" | "officialGrades"
  | "announcements" | "profile" | "activities" | "myGrades" | "progress" | "myReceipts" | "renewal"
  | "mySections" | "myStudents" | "timetable" | "notifications" | "courses";

export interface NavItem {
  key: NavItemKey;
  icon: LucideIcon;
  /** Segment d'URL sous /[locale]/[espace]/ ("" pour le tableau de bord). */
  segment: string;
  /** Lot du plan de développement qui livre cet écran. */
  lot: string;
  /** Section : groupe de droits nécessaire à un délégué (absent = visible de tous). */
  groupe?: "COMPTES" | "REFERENTIEL" | "NOTES" | "SUPPORTS" | "PUBLICATIONS" | "BORDEREAUX";
  /** Section : réservé au responsable de section (jamais aux délégués). */
  responsable?: true;
}

export interface NavGroup {
  group: NavGroupKey;
  items: NavItem[];
}

export const NAVIGATION: Record<Space, NavGroup[]> = {
  secretariat: [
    { group: "pilotage", items: [
      { key: "dashboard", icon: LayoutDashboard, segment: "", lot: "L2" },
      { key: "sections", icon: Network, segment: "sections", lot: "L2" },
    ] },
    { group: "communication", items: [
      { key: "publicationsReview", icon: ClipboardCheck, segment: "validations", lot: "L2" },
      { key: "secretariatAnnouncements", icon: Megaphone, segment: "annonces", lot: "L2" },
    ] },
    { group: "accounts", items: [
      { key: "sectionAdmins", icon: UserCog, segment: "responsables", lot: "L2" },
      { key: "emailFailures", icon: MailWarning, segment: "envois", lot: "L2" },
    ] },
    { group: "administration", items: [
      { key: "auditLog", icon: ScrollText, segment: "journal", lot: "L2" },
    ] },
    { group: "account", items: [
      { key: "notifications", icon: Bell, segment: "notifications", lot: "L3" },
      { key: "profile", icon: User, segment: "profil", lot: "L3" },
      { key: "settings", icon: Settings, segment: "parametres", lot: "L3" },
    ] },
  ],
  section: [
    { group: "pilotage", items: [
      { key: "dashboard", icon: LayoutDashboard, segment: "", lot: "L2" },
    ] },
    { group: "accounts", items: [
      { key: "requests", icon: UserCheck, segment: "demandes", lot: "L2", groupe: "COMPTES" },
      { key: "newAccount", icon: UserPlus, segment: "nouveau-compte", lot: "L2", groupe: "COMPTES" },
      { key: "students", icon: GraduationCap, segment: "etudiants", lot: "L2", groupe: "COMPTES" },
      { key: "teachers", icon: Presentation, segment: "enseignants", lot: "L2", groupe: "COMPTES" },
      { key: "emailFailures", icon: MailWarning, segment: "envois", lot: "L2", groupe: "COMPTES" },
      { key: "delegates", icon: ShieldCheck, segment: "delegues", lot: "L3", responsable: true },
    ] },
    { group: "academic", items: [
      { key: "promotions", icon: Layers, segment: "promotions", lot: "L3", groupe: "REFERENTIEL" },
      { key: "subjects", icon: BookOpen, segment: "matieres", lot: "L3", groupe: "REFERENTIEL" },
      { key: "courses", icon: Library, segment: "cours", lot: "L3", groupe: "REFERENTIEL" },
      { key: "timetable", icon: CalendarDays, segment: "emploi-du-temps", lot: "L3", groupe: "REFERENTIEL" },
      { key: "gradeValidation", icon: ClipboardCheck, segment: "notes", lot: "L6", groupe: "NOTES" },
      { key: "receipts", icon: Receipt, segment: "bordereaux", lot: "L4-bis", groupe: "BORDEREAUX" },
    ] },
    { group: "content", items: [
      { key: "sectionAnnouncements", icon: Send, segment: "publications", lot: "L2", groupe: "PUBLICATIONS" },
      { key: "announcements", icon: Megaphone, segment: "annonces", lot: "L2" },
      { key: "materials", icon: FolderOpen, segment: "supports", lot: "L4", groupe: "SUPPORTS" },
    ] },
    { group: "administration", items: [
      { key: "auditLog", icon: ScrollText, segment: "journal", lot: "L2", responsable: true },
    ] },
    { group: "account", items: [
      { key: "notifications", icon: Bell, segment: "notifications", lot: "L3" },
      { key: "profile", icon: User, segment: "profil", lot: "L3" },
      { key: "settings", icon: Settings, segment: "parametres", lot: "L3" },
    ] },
  ],
  enseignant: [
    { group: "pilotage", items: [
      { key: "dashboard", icon: LayoutDashboard, segment: "", lot: "L2" },
      { key: "mySections", icon: Network, segment: "mes-sections", lot: "L3" },
    ] },
    { group: "teaching", items: [
      { key: "myCourses", icon: BookOpen, segment: "cours", lot: "L3" },
      { key: "materials", icon: FolderOpen, segment: "supports", lot: "L4" },
      { key: "exercises", icon: SquarePen, segment: "exercices", lot: "L5" },
      { key: "quizzes", icon: Timer, segment: "interrogations", lot: "L5" },
      { key: "corrections", icon: CheckCheck, segment: "corrections", lot: "L5" },
      { key: "officialGrades", icon: ClipboardList, segment: "notes", lot: "L6" },
      { key: "myStudents", icon: Users, segment: "etudiants", lot: "L3" },
      { key: "timetable", icon: CalendarDays, segment: "emploi-du-temps", lot: "L3" },
    ] },
    { group: "communication", items: [
      { key: "announcements", icon: Megaphone, segment: "annonces", lot: "L2" },
      { key: "notifications", icon: Bell, segment: "notifications", lot: "L3" },
    ] },
    { group: "account", items: [
      { key: "renewal", icon: RefreshCw, segment: "renouvellement", lot: "L2" },
      { key: "profile", icon: User, segment: "profil", lot: "L3" },
      { key: "settings", icon: Settings, segment: "parametres", lot: "L3" },
    ] },
  ],
  etudiant: [
    { group: "pilotage", items: [
      { key: "dashboard", icon: LayoutDashboard, segment: "", lot: "L2" },
    ] },
    { group: "studies", items: [
      { key: "myCourses", icon: BookOpen, segment: "cours", lot: "L3" },
      { key: "materials", icon: FolderOpen, segment: "supports", lot: "L4" },
      { key: "activities", icon: SquarePen, segment: "activites", lot: "L5" },
      { key: "myGrades", icon: Award, segment: "notes", lot: "L6" },
      { key: "progress", icon: TrendingUp, segment: "progression", lot: "L8" },
      { key: "timetable", icon: CalendarDays, segment: "emploi-du-temps", lot: "L3" },
    ] },
    { group: "communication", items: [
      { key: "announcements", icon: Megaphone, segment: "annonces", lot: "L2" },
      { key: "notifications", icon: Bell, segment: "notifications", lot: "L3" },
    ] },
    { group: "account", items: [
      { key: "renewal", icon: RefreshCw, segment: "renouvellement", lot: "L2" },
      { key: "myReceipts", icon: Receipt, segment: "bordereaux", lot: "L4-bis" },
      { key: "profile", icon: User, segment: "profil", lot: "L3" },
      { key: "settings", icon: Settings, segment: "parametres", lot: "L3" },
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
