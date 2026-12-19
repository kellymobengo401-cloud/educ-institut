import { z } from "zod";

/** Validation des formulaires, faite CÔTÉ SERVEUR (le navigateur ne fait qu'aider la saisie). */
const texte = (max: number) => z.string().trim().min(1, "requis").max(max, "trop_long");
const optionnel = (max: number) => z.string().trim().max(max, "trop_long").optional().transform((v) => (v ? v : undefined));

export const identite = z.object({
  nom: texte(80),
  postnom: optionnel(80),
  prenom: texte(80),
  email: z.string().trim().toLowerCase().max(160).pipe(z.email("email_invalide")),
  telephone: optionnel(30).refine((v) => !v || /^[+0-9 ()-]{6,30}$/.test(v), "telephone_invalide"),
  langue: z.enum(["fr", "en"]).default("fr"),
});

export const demandeEtudiant = identite.extend({
  role: z.literal("ETUDIANT"),
  sectionId: z.uuid("section_requise"),
  promotionId: z.uuid("promotion_requise"),
  matricule: optionnel(40),
});

export const demandeEnseignant = identite.extend({
  role: z.literal("ENSEIGNANT"),
  sectionIds: z.array(z.uuid()).min(1, "sections_requises").max(8).transform((v) => [...new Set(v)]),
  fonctionAcademique: texte(80),
});

export const demande = z.discriminatedUnion("role", [demandeEtudiant, demandeEnseignant]);
export type DonneesDemande = z.infer<typeof demande>;

export const correction = z.object({
  nom: texte(80),
  postnom: optionnel(80),
  prenom: texte(80),
  telephone: optionnel(30),
  promotionId: z.uuid().optional(),
  matricule: optionnel(40),
  fonctionAcademique: optionnel(80),
});
export type DonneesCorrection = z.infer<typeof correction>;

export const compteGestion = identite.extend({
  role: z.enum(["SECTION_RESPONSABLE", "SECRETARIAT_ACADEMIQUE"]),
  sectionId: z.uuid().optional(),
});

export const motif = z.string().trim().min(3, "motif_requis").max(1000, "trop_long");
export const codeSaisi = z.string().trim().regex(/^[0-9]{6}$/, "code_format");
