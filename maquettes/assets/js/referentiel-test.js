/* Référentiel académique FICTIF (données de test) utilisé par les formulaires d'inscription.
   En production, ces listes proviendront de la base de données de chaque établissement. */
/* Sections de l'ISS/KIN : les 8 sections OFFICIELLES et leurs codes (décision du 19/12/2026, docs/07).
   Les clés (iage, ge, sc…) sont des identifiants internes de la maquette : elles ne changent pas.
   Les matières sont des EXEMPLES FICTIFS. */
const PROMOS_LMD = ["L1", "L2", "L3", "M1", "M2"];
window.REFERENTIEL_TEST = {
  "iss-kin": {
    nom: "ISS/KIN — Institut Supérieur de Statistique de Kinshasa",
    sections: {
      iage: { nom: "Informatique appliquée à la gestion d'entreprise", code: "IAGE", promotions: PROMOS_LMD, matieres: ["Algorithmique", "Bases de données", "Programmation web", "Systèmes d'information"] },
      ge:   { nom: "Gestion des entreprises et organisation du travail", code: "GEOT", promotions: PROMOS_LMD, matieres: ["Management", "Comptabilité générale", "Statistique appliquée", "Gestion des ressources humaines"] },
      sc:   { nom: "Sciences commerciales et financières", code: "SCF", promotions: PROMOS_LMD, matieres: ["Marketing", "Droit commercial", "Mathématiques financières"] },
      hse:  { nom: "Hygiène et sécurité au travail et environnement", code: "HSTE", promotions: PROMOS_LMD, matieres: ["Prévention des risques", "Droit de l'environnement", "Ergonomie"] },
      rtm:  { nom: "Réseau et techniques de maintenance", code: "RTM", promotions: PROMOS_LMD, matieres: ["Électronique", "Réseaux informatiques", "Maintenance industrielle"] },
      stat: { nom: "Statistique", code: "STAT", promotions: PROMOS_LMD, matieres: ["Statistique descriptive", "Probabilités", "Algèbre linéaire", "Échantillonnage", "Économétrie"] },
      st:   { nom: "Sciences de transport", code: "ST", promotions: PROMOS_LMD, matieres: ["Logistique", "Économie des transports", "Géographie des transports"] },
      std:  { nom: "Sciences techniques documentaires", code: "STD", promotions: PROMOS_LMD, matieres: ["Archivistique", "Bibliothéconomie", "Documentation numérique"] },
    },
    /* Section désactivée (doublon) : jamais proposée dans les formulaires ni les espaces, conservée pour l'historique. */
    sectionsDesactivees: {
      gca:  { nom: "Gestion commerciale et administrative", code: "ISSKIN-GCA", actif: false, promotions: PROMOS_LMD, matieres: ["Gestion administrative", "Techniques commerciales", "Comptabilité"] },
    },
  },
  "demo-b": {
    nom: "Institut de démonstration B (TEST)",
    sections: {
      gen: { nom: "Section générale (TEST)", code: "DEMOB-GEN", promotions: ["L1", "L2"], matieres: ["Matière de test"] },
    },
  },
};

/* Remplit une liste déroulante */
window.fillSelect = function (select, items, placeholder) {
  select.innerHTML = `<option value="">${placeholder}</option>` +
    items.map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
  select.disabled = items.length === 0;
};

/* Validation générique d'un formulaire (champs [required], e-mail, confirmation, mot de passe) */
window.validateForm = function (form) {
  let ok = true;
  form.querySelectorAll(".field").forEach((f) => f.classList.remove("is-invalid"));
  const fail = (input, msg) => {
    const field = input.closest(".field");
    if (!field) return;
    field.classList.add("is-invalid");
    const err = field.querySelector(".error");
    if (err && msg) err.textContent = msg;
    if (ok) input.focus();
    ok = false;
  };
  form.querySelectorAll("[required]").forEach((el) => {
    if (el.type === "checkbox" ? !el.checked : !String(el.value).trim()) fail(el, "Ce champ est obligatoire.");
  });
  const email = form.querySelector('input[type="email"]');
  if (email && email.value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value)) fail(email, "Adresse e-mail invalide.");
  if (email && email.value.trim().toLowerCase() === "deja.inscrit@exemple.cd") fail(email, "Cette adresse e-mail est déjà utilisée.");
  const pw = form.querySelector('[name="password"]'), pw2 = form.querySelector('[name="password2"]');
  if (pw && pw.value && pw.value.length < 10) fail(pw, "10 caractères minimum, avec lettres et chiffres.");
  if (pw && pw2 && pw2.value && pw.value !== pw2.value) fail(pw2, "Les mots de passe ne correspondent pas.");
  form.querySelectorAll("[data-min-checked]").forEach((group) => {
    const n = group.querySelectorAll("input:checked").length;
    if (n < Number(group.dataset.minChecked)) {
      const field = group.closest(".field"); field.classList.add("is-invalid"); ok = false;
    }
  });
  return ok;
};

/* Jauge de robustesse du mot de passe */
window.bindPasswordMeter = function (input, meter) {
  input.addEventListener("input", () => {
    const v = input.value; let s = 0;
    if (v.length >= 10) s++; if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++; if (/\d/.test(v)) s++; if (/[^\w]/.test(v)) s++;
    const colors = ["var(--danger)", "var(--danger)", "var(--warning)", "var(--blue)", "var(--success)"];
    meter.style.width = (s * 25) + "%"; meter.style.background = colors[s];
  });
};
