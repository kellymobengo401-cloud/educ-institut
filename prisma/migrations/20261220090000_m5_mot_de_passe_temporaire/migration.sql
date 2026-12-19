-- M5 : mot de passe temporaire des comptes d'administration installés (ajout seul, aucune donnée modifiée).
ALTER TABLE "Utilisateur" ADD COLUMN "motDePasseTemporaire" BOOLEAN NOT NULL DEFAULT false;
