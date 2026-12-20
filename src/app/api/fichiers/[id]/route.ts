import { db } from "@/lib/db";
import { lireSession } from "@/lib/auth/session";
import { sectionsPour } from "@/lib/pedagogie/acces";
import { bordereauDuFichier } from "@/lib/bordereaux";

/**
 * Téléchargement d'un fichier pédagogique, APRÈS contrôle des droits :
 * - étudiant : support NON archivé d'un cours de sa promotion (année active, rattachement actif) ;
 * - enseignant : support d'un cours qui lui est attribué dans une section active ;
 * - section : support d'une section administrée (groupe SUPPORTS) ;
 * - bordereau : l'étudiant qui l'a déposé, ou la Section (groupe BORDEREAUX), quel que soit l'état (D35, P2).
 * Réponse 404 dans tous les autres cas (aucune information sur l'existence du fichier).
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/fichiers/[id]">) {
  const { id } = await ctx.params;
  const s = await lireSession();
  const refus = new Response("Introuvable", { status: 404 });
  if (!s || !/^[0-9a-f-]{36}$/.test(id)) return refus;
  const u = s.utilisateur;
  const supports = await db.support.findMany({ where: { OR: [{ fichierId: id }, { versions: { some: { fichierId: id } } }] }, include: { cours: { include: { affectations: true, annee: true } } } });
  let autorise = false;
  for (const sp of supports) {
    const c = sp.cours;
    if (s.acces.espace === "etudiant") {
      const p = await db.profilEtudiant.findUnique({ where: { utilisateurId: u.id } });
      autorise ||= !!p && sp.fichierId === id && !sp.archiveLe && c.annee.active && p.sectionId === c.sectionId && p.promotionId === c.promotionId && s.acces.sections.includes(c.sectionId);
    } else if (s.acces.espace === "enseignant") {
      autorise ||= s.acces.sections.includes(c.sectionId) && c.affectations.some((x) => x.enseignantId === u.id && !x.retireLe);
    } else if (s.acces.espace === "section") {
      autorise ||= (await sectionsPour(s, "SUPPORTS")).includes(c.sectionId);
    }
  }
  if (!autorise && !supports.length) {
    const b = (await bordereauDuFichier(id))?.bordereau;
    if (b && s.acces.espace === "etudiant") autorise = b.etudiantId === u.id;
    else if (b && s.acces.espace === "section") autorise = (await sectionsPour(s, "BORDEREAUX")).includes(b.sectionId);
  }
  if (!autorise) return refus;
  const f = await db.fichier.findUnique({ where: { id }, include: { contenu: true } });
  if (!f?.contenu) return refus;
  const nom = encodeURIComponent(f.nomOriginal);
  const enLigne = f.typeMime === "application/pdf" || f.typeMime.startsWith("image/");
  return new Response(new Uint8Array(f.contenu.donnees), {
    headers: {
      "Content-Type": f.typeMime,
      "Content-Length": String(f.taille),
      "Content-Disposition": `${enLigne ? "inline" : "attachment"}; filename*=UTF-8''${nom}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
