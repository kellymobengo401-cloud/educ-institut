/* =========================================================
   EDUC_INSTITUT — Maquettes L0 — comportements communs
   (simulation front uniquement : aucune donnée n'est enregistrée)
   ========================================================= */
(function () {
  "use strict";

  const EMBLEM = "assets/brand/emblem.png";

  /* ---------- Configuration des espaces ---------- */
  const SPACES = {
    plateforme: {
      label: "Administration plateforme",
      org: "Groupe KEDO",
      user: { name: "Admin plateforme", role: "Groupe KEDO", initials: "GK" },
      nav: [
        { label: "Pilotage" },
        { id: "dashboard", icon: "layout-dashboard", text: "Tableau de bord", href: "plateforme.html" },
        { id: "etab", icon: "building-2", text: "Établissements", soon: "L2" },
        { id: "admins", icon: "user-cog", text: "Administrateurs d'établissement", soon: "L2" },
        { label: "Système" },
        { id: "audit", icon: "scroll-text", text: "Journal plateforme", soon: "L2" },
        { id: "settings", icon: "settings", text: "Paramètres", soon: "L2" },
      ],
      notifs: [
        { t: "L'établissement ISS/KIN est actif.", d: "Il y a 2 jours", unread: false },
      ],
    },
    etablissement: {
      label: "Espace Établissement",
      org: "ISS/KIN",
      user: { name: "Admin d'établissement", role: "ISS/KIN", initials: "AE" },
      nav: [
        { label: "Pilotage" },
        { id: "dashboard", icon: "layout-dashboard", text: "Tableau de bord", href: "etablissement.html" },
        { label: "Organisation" },
        { id: "sections", icon: "network", text: "Sections", href: "etablissement.html#sections" },
        { id: "promo-models", icon: "layers", text: "Modèles de promotions", soon: "L3" },
        { id: "years", icon: "calendar-range", text: "Années académiques", soon: "L3" },
        { id: "fees", icon: "receipt", text: "Types de frais", href: "etablissement.html#frais" },
        { label: "Communication" },
        { id: "posts", icon: "megaphone", text: "Communiqués d'établissement", soon: "L7" },
        { label: "Administration" },
        { id: "audit", icon: "scroll-text", text: "Journal d'établissement", soon: "L2" },
        { id: "settings", icon: "settings", text: "Paramètres", soon: "L2" },
      ],
      notifs: [
        { t: "Le responsable de la section Sciences de transport a activé son compte.", d: "Il y a 1 h", unread: true },
        { t: "Année académique 2026-2027 ouverte.", d: "Il y a 3 jours", unread: false },
      ],
    },
    secretariat: {
      label: "Secrétariat académique",
      org: "ISS/KIN",
      user: { name: "Secrétariat académique", role: "ISS/KIN", initials: "SA" },
      nav: [
        { label: "Pilotage" },
        { id: "dashboard", icon: "layout-dashboard", text: "Tableau de bord", href: "secretariat.html" },
        { id: "sections", icon: "network", text: "Sections", soon: "R1" },
        { label: "Communication" },
        { id: "review", icon: "clipboard-check", text: "Publications à examiner", count: 2, href: "secretariat.html#validations" },
        { id: "posts", icon: "megaphone", text: "Annonces générales", href: "secretariat.html#annonce" },
        { label: "Comptes" },
        { id: "admins", icon: "user-cog", text: "Responsables de section", soon: "R1" },
        { id: "mails", icon: "mail-warning", text: "E-mails non remis", soon: "R1" },
        { label: "Administration" },
        { id: "audit", icon: "scroll-text", text: "Journal d'audit", soon: "R1" },
      ],
      notifs: [
        { t: "Nouvelle publication à examiner : « Calendrier des examens » (Statistique).", d: "Il y a 20 min", unread: true },
      ],
    },
    section: {
      label: "Section Statistique",
      org: "ISS/KIN · code STAT",
      user: { name: "Bonjour, Responsable", role: "Section Statistique · ISS/KIN", initials: "RS" },
      nav: [
        { label: "Pilotage" },
        { id: "dashboard", icon: "layout-dashboard", text: "Tableau de bord", href: "section.html" },
        { label: "Comptes" },
        { id: "requests", icon: "user-check", text: "Demandes d'inscription", count: 5, soon: "L2" },
        { id: "students", icon: "graduation-cap", text: "Étudiants", soon: "L2" },
        { id: "teachers", icon: "presentation", text: "Enseignants", soon: "L2" },
        { id: "delegates", icon: "shield-check", text: "Délégués", soon: "L2" },
        { label: "Académique" },
        { id: "promos", icon: "layers", text: "Promotions", soon: "L3" },
        { id: "subjects", icon: "book-open", text: "Matières et cours", soon: "L3" },
        { id: "grades", icon: "clipboard-check", text: "Validation des notes", count: 3, href: "section-notes.html" },
        { id: "receipts", icon: "receipt", text: "Bordereaux", count: 4, href: "section-bordereaux.html" },
        { label: "Contenus" },
        { id: "materials", icon: "folder-open", text: "Supports", soon: "L4" },
        { id: "posts", icon: "megaphone", text: "Communiqués de section", soon: "L7" },
        { label: "Administration" },
        { id: "audit", icon: "scroll-text", text: "Journal d'audit", soon: "L2" },
        { id: "settings", icon: "settings", text: "Paramètres", soon: "L1" },
      ],
      notifs: [
        { t: "Nouvelle demande d'inscription : étudiant, L2 Statistique.", d: "Il y a 10 min", unread: true },
        { t: "Notes soumises : Probabilités — L2 Statistique.", d: "Il y a 1 h", unread: true },
        { t: "Demande d'affectation enseignant à confirmer.", d: "Hier", unread: false },
      ],
    },
    enseignant: {
      label: "Espace Enseignant",
      org: "ISS/KIN",
      user: { name: "Prof. Mbuyi", role: "Enseignant · 2 sections", initials: "PM" },
      nav: [
        { label: "Pilotage" },
        { id: "dashboard", icon: "layout-dashboard", text: "Tableau de bord", href: "enseignant.html" },
        { label: "Enseignement" },
        { id: "courses", icon: "book-open", text: "Mes cours", soon: "L3" },
        { id: "materials", icon: "folder-open", text: "Supports", soon: "L4" },
        { id: "exercises", icon: "square-pen", text: "Exercices", soon: "L5" },
        { id: "quizzes", icon: "timer", text: "Interrogations", soon: "L5" },
        { id: "corrections", icon: "check-check", text: "Corrections", count: 4, soon: "L5" },
        { id: "grades", icon: "clipboard-list", text: "Notes officielles", soon: "L6" },
        { id: "posts", icon: "megaphone", text: "Communiqués", soon: "L7" },
        { label: "Compte" },
        { id: "profile", icon: "user", text: "Profil", soon: "L2" },
        { id: "settings", icon: "settings", text: "Paramètres", soon: "L1" },
      ],
      notifs: [
        { t: "Feuille « Statistique descriptive — TP1 » renvoyée : à corriger.", d: "Il y a 3 h", unread: true },
        { t: "Affectation confirmée : Probabilités — L2 Statistique.", d: "Hier", unread: false },
      ],
    },
    etudiant: {
      label: "Espace Étudiant",
      org: "ISS/KIN",
      user: { name: "Grâce Lukusa", role: "Statistique · L2", initials: "GL" },
      nav: [
        { label: "Pilotage" },
        { id: "dashboard", icon: "layout-dashboard", text: "Tableau de bord", href: "etudiant.html" },
        { label: "Mes études" },
        { id: "courses", icon: "book-open", text: "Mes cours", soon: "L3" },
        { id: "materials", icon: "folder-open", text: "Supports", soon: "L4" },
        { id: "activities", icon: "square-pen", text: "Exercices et interrogations", count: 2, soon: "L5" },
        { id: "grades", icon: "award", text: "Mes notes", soon: "L6" },
        { id: "progress", icon: "trending-up", text: "Progression", soon: "L8" },
        { id: "posts", icon: "megaphone", text: "Communiqués", soon: "L7" },
        { label: "Compte" },
        { id: "receipts", icon: "receipt", text: "Mes bordereaux", href: "etudiant-bordereaux.html" },
        { id: "profile", icon: "user", text: "Profil", soon: "L2" },
        { id: "settings", icon: "settings", text: "Paramètres", soon: "L2" },
      ],
      notifs: [
        { t: "Bordereau « Frais d'enrôlement » : non conforme (photo illisible).", d: "Il y a 5 min", unread: true },
        { t: "Nouveau support : Probabilités — Chapitre 3 (PDF).", d: "Il y a 20 min", unread: true },
        { t: "Nouvel exercice disponible : Lois discrètes.", d: "Il y a 2 h", unread: true },
        { t: "Notes validées : Algèbre linéaire — Interrogation 1.", d: "Hier", unread: false },
      ],
    },
  };

  /* ---------- Utilitaires ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const icon = (name) => `<i data-lucide="${name}" class="icon"></i>`;
  const refreshIcons = () => window.lucide && window.lucide.createIcons();

  function toast(message, ico = "info") {
    let box = $(".toasts");
    if (!box) { box = document.createElement("div"); box.className = "toasts"; box.setAttribute("role", "status"); document.body.appendChild(box); }
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `${icon(ico)}<span>${message}</span>`;
    box.appendChild(el);
    refreshIcons();
    setTimeout(() => el.remove(), 4200);
  }
  window.EDUC = { toast, refreshIcons };

  /* ---------- Coque applicative (barre latérale + barre supérieure) ---------- */
  function buildShell() {
    const space = document.body.dataset.space;
    if (!space || !SPACES[space]) return;
    const cfg = SPACES[space];
    const current = document.body.dataset.page || "dashboard";

    // Chaque section dispose de son propre espace : la même maquette s'adapte à la section connectée (?s=code interne).
    if (space === "section" && window.REFERENTIEL_TEST) {
      const key = new URLSearchParams(location.search).get("s") || "stat";
      const sec = window.REFERENTIEL_TEST["iss-kin"].sections[key];
      if (sec) {
        cfg.label = "Section " + sec.nom;
        cfg.org = "ISS/KIN · code " + sec.code;
        cfg.user.role = "Section " + sec.nom + " · ISS/KIN";
        cfg.nav.forEach((n) => { if (n.href && !n.href.includes("?")) n.href = n.href.replace(/(#|$)/, `?s=${key}$1`); });
        $$("[data-sec-name]").forEach((el) => { el.textContent = sec.nom; });
        $$("[data-sec-code]").forEach((el) => { el.textContent = sec.code; });
        $$("a[data-sec-link]").forEach((el) => { el.href = el.getAttribute("href").split("?")[0] + "?s=" + key; });
        if (key !== "stat") {
          const content = $(".content");
          if (content) content.insertAdjacentHTML("afterbegin", `<div class="alert alert--info"><i data-lucide="info" class="icon"></i><div><strong class="alert__title">Espace indépendant de la section ${sec.nom}</strong>Même espace et mêmes fonctionnalités que toutes les sections, avec ses propres données. Dans cette maquette, les listes reprennent des exemples fictifs.</div></div>`);
        }
      }
    }
    const unread = cfg.notifs.filter((n) => n.unread).length;

    const navHtml = cfg.nav.map((n) => {
      if (n.label) return `<div class="nav__label">${n.label}</div>`;
      const attrs = n.href ? `href="${n.href}"` : `href="#" data-soon="${n.soon}"`;
      const cur = n.id === current ? ' aria-current="page"' : "";
      const count = n.count ? `<span class="count">${n.count}</span>` : "";
      return `<a ${attrs}${cur}>${icon(n.icon)}<span>${n.text}</span>${count}</a>`;
    }).join("");

    const sidebar = `
      <aside class="sidebar" id="sidebar" aria-label="Navigation principale">
        <div class="sidebar__brand">
          <a class="brand brand--on-dark" href="index.html">
            <span class="brand__tile"><img class="brand__emblem" src="${EMBLEM}" alt="Emblème EDUC_INSTITUT"></span>
            <span class="brand__name">EDUC_INSTITUT</span>
          </a>
          <button class="icon-btn sidebar__close" data-action="close-sidebar" aria-label="Fermer le menu">${icon("x")}</button>
        </div>
        <div class="sidebar__space"><strong>${cfg.label}</strong>${cfg.org}</div>
        <nav class="nav">${navHtml}</nav>
        <div class="sidebar__foot nav">
          <a href="connexion.html">${icon("log-out")}<span>Déconnexion</span></a>
        </div>
      </aside>
      <div class="overlay" data-action="close-sidebar"></div>`;

    const notifHtml = cfg.notifs.map((n) =>
      `<a href="#" class="notif ${n.unread ? "is-unread" : ""}" data-notif>
         <span class="list__ico tint-blue">${icon("bell")}</span>
         <span class="notif__text">${n.t}<small>${n.d}</small></span>
       </a>`).join("");

    const topbar = `
      <header class="topbar">
        <div class="topbar__left">
          <button class="icon-btn" data-action="open-sidebar" aria-label="Ouvrir le menu">${icon("menu")}</button>
          <label class="topbar__search">${icon("search")}<span class="sr-only">Rechercher</span><input type="search" placeholder="Rechercher…" data-soon="L1"></label>
        </div>
        <div class="topbar__right">
          <span class="test-flag" title="Toutes les données affichées sont fictives">${icon("flask-conical")}<span class="test-flag__txt">DONNÉES DE TEST</span></span>
          <div class="lang" data-lang>
            <button aria-pressed="true" data-lang-btn="fr">FR</button><span>|</span><button aria-pressed="false" data-lang-btn="en">EN</button>
          </div>
          <div class="user-menu">
            <button class="icon-btn" data-dropdown="notif-dd" aria-label="Notifications">${icon("bell")}${unread ? '<span class="dot"></span>' : ""}</button>
            <div class="dropdown notif-panel" id="notif-dd">
              <div class="notif-panel__head"><span>Notifications</span><button data-action="mark-read">Tout marquer comme lu</button></div>
              ${notifHtml}
              <a href="#" data-soon="L7" style="justify-content:center;color:var(--blue);font-weight:600">Voir toutes les notifications</a>
            </div>
          </div>
          <div class="user-menu">
            <button class="user-menu__btn" data-dropdown="user-dd" aria-label="Menu du compte">
              <span class="avatar">${cfg.user.initials}</span>
              <span class="user-menu__name">${cfg.user.name}<small>${cfg.user.role}</small></span>
              ${icon("chevron-down")}
            </button>
            <div class="dropdown" id="user-dd">
              <a href="#" data-soon="L2">${icon("user")}Mon profil</a>
              <a href="#" data-soon="L1">${icon("settings")}Paramètres</a>
              <hr><a href="connexion.html">${icon("log-out")}Déconnexion</a>
            </div>
          </div>
        </div>
      </header>`;

    const main = $(".main");
    $(".app").insertAdjacentHTML("afterbegin", sidebar);
    const mockBar = $(".mock-bar", main);
    if (mockBar) mockBar.insertAdjacentHTML("afterend", topbar);
    else main.insertAdjacentHTML("afterbegin", topbar);
  }

  /* ---------- Interactions ---------- */
  function bind() {
    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-action],[data-dropdown],[data-soon],[data-lang-btn],[data-modal],[data-toast],[data-notif]");

      // fermeture des menus déroulants ouverts
      if (!e.target.closest(".dropdown") && !(t && t.dataset.dropdown)) $$(".dropdown.is-open").forEach((d) => d.classList.remove("is-open"));
      if (!t) return;

      if (t.dataset.dropdown) {
        const dd = document.getElementById(t.dataset.dropdown);
        const open = dd.classList.contains("is-open");
        $$(".dropdown.is-open").forEach((d) => d.classList.remove("is-open"));
        if (!open) dd.classList.add("is-open");
        return;
      }
      if (t.dataset.soon && t.tagName !== "INPUT") {
        e.preventDefault();
        toast(`Écran prévu au lot ${t.dataset.soon} : hors du périmètre des maquettes L0.`, "construction");
        return;
      }
      if (t.dataset.langBtn) {
        e.preventDefault();
        if (t.dataset.langBtn === "en") toast("English version: translations are delivered in lot L1 (centralised i18n system).", "languages");
        return;
      }
      if (t.dataset.notif !== undefined) {
        e.preventDefault();
        t.classList.remove("is-unread");
        updateDot();
        return;
      }
      if (t.dataset.modal) { e.preventDefault(); openModal(t.dataset.modal, t); return; }
      if (t.dataset.toast) { e.preventDefault(); toast(t.dataset.toast, t.dataset.toastIcon || "check-circle"); return; }

      switch (t.dataset.action) {
        case "open-sidebar":
          if (window.matchMedia("(max-width: 1024px)").matches) { $("#sidebar").classList.add("is-open"); $(".overlay").classList.add("is-open"); }
          else document.querySelector(".app").classList.toggle("is-collapsed");
          break;
        case "close-sidebar":
          $("#sidebar").classList.remove("is-open"); $(".overlay").classList.remove("is-open");
          break;
        case "mark-read":
          $$(".notif.is-unread").forEach((n) => n.classList.remove("is-unread")); updateDot();
          break;
        case "close-modal":
          t.closest(".modal-backdrop").classList.remove("is-open");
          break;
        case "toggle-site-nav":
          $(".site-nav").classList.toggle("is-open");
          break;
        case "toggle-password": {
          const input = t.parentElement.querySelector("input");
          input.type = input.type === "password" ? "text" : "password";
          t.innerHTML = icon(input.type === "password" ? "eye" : "eye-off"); refreshIcons();
          break;
        }
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        $$(".dropdown.is-open, .modal-backdrop.is-open").forEach((d) => d.classList.remove("is-open"));
        const sb = $("#sidebar"); if (sb) { sb.classList.remove("is-open"); $(".overlay").classList.remove("is-open"); }
      }
    });
  }

  function updateDot() {
    const dot = $(".topbar .dot");
    if (dot && !$(".notif.is-unread")) dot.remove();
  }

  function openModal(id, trigger) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.add("is-open");
    m._trigger = trigger;
    const first = m.querySelector("textarea, input, button.btn");
    if (first) setTimeout(() => first.focus(), 30);
  }

  /* ---------- Démarrage ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    buildShell();
    bind();
    refreshIcons();
  });
})();
