/* =========================================================
   EDUC_INSTITUT — Maquette L0-bis — Outils « bordereaux »
   - Caméra intégrée à l'application (pas l'appareil photo du téléphone)
   - Lecture automatique des informations du bordereau (OCR)
   - Copie PDF du bordereau
   Simulation front : en production, la lecture et le PDF seront faits
   selon l'architecture validée (voir docs/04, décisions D41 à D43).
   ========================================================= */
(function () {
  "use strict";

  /* ---------- Image → canvas (gère aussi le SVG de démonstration) ---------- */
  function toCanvas(src, maxSide = 1800) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || 900, h = img.naturalHeight || 560;
        const scale = Math.min(2, maxSide / Math.max(w, h));
        const c = document.createElement("canvas");
        c.width = Math.round(w * scale); c.height = Math.round(h * scale);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c);
      };
      img.onerror = reject;
      img.src = src;
    });
  }

  /* ---------- Caméra intégrée ---------- */
  const Camera = {
    stream: null, facing: "environment",
    async start(video) {
      this.stop();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("unsupported");
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: this.facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
      });
      video.srcObject = this.stream;
      await video.play();
    },
    async switch(video) { this.facing = this.facing === "environment" ? "user" : "environment"; return this.start(video); },
    capture(video) {
      const c = document.createElement("canvas");
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext("2d").drawImage(video, 0, 0);
      return new Promise((resolve) => c.toBlob((b) => resolve(new File([b], "bordereau-" + Date.now() + ".jpg", { type: "image/jpeg" })), "image/jpeg", 0.8));
    },
    stop() { if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; } },
  };

  /* ---------- Lecture automatique (OCR) ---------- */
  const MOIS = { janv: 1, févr: 2, fevr: 2, mars: 3, avr: 4, mai: 5, juin: 6, juil: 7, août: 8, aout: 8, sept: 9, oct: 10, nov: 11, déc: 12, dec: 12 };
  function parseText(raw) {
    const text = raw.replace(/\r/g, "");
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    const after = (re) => { const l = lines.find((x) => re.test(x)); return l ? l.replace(re, "").replace(/^[\s:.\-]+/, "").trim() : ""; };
    const out = {};
    // Date de paiement
    let m = text.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})\b/);
    if (m) out.date = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    else if ((m = text.match(/\b(\d{1,2})\s+([a-zéû]{3,5})\.?\s+(\d{4})\b/i)) && MOIS[m[2].toLowerCase()]) out.date = `${m[3]}-${String(MOIS[m[2].toLowerCase()]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    // Référence
    const refLine = after(/^.*r[ée]f[ée]rence|^.*\bref\b\.?|^.*n[°o]\s*(?:de\s+)?bordereau/i);
    m = (refLine || text).match(/\b[A-Z]{1,5}[\-\/]?\d{2,4}[\-\/]?\d{3,}\b/);
    if (m) out.reference = m[0];
    else if (refLine) out.reference = refLine.split(/\s+/)[0];
    // Montant (si lisible)
    const montLine = after(/^.*montant/i);
    m = (montLine || text).match(/(\d[\d\s.,]*\d|\d)\s*(USD|CDF|FC|\$)/i) || (montLine && montLine.match(/(\d[\d\s.,]*\d)/));
    if (m) out.montant = (m[1] + (m[2] ? " " + m[2].toUpperCase() : "")).replace(/\s{2,}/g, " ").trim();
    // Bénéficiaire, déposant, banque
    const benef = after(/^.*b[ée]n[ée]ficiaire/i); if (benef) out.beneficiaire = benef;
    const dep = after(/^.*d[ée]posant|^.*vers[ée]\s+par/i); if (dep) out.deposant = dep;
    const bank = lines.find((l) => /banque|bank|agence/i.test(l)); if (bank) out.banque = bank.replace(/.*?(banque|bank)/i, "$1").trim();
    // Type de frais (déduit du texte)
    const t = text.toLowerCase();
    if (/enr[ôo]lement/.test(t)) out.type = "Frais d'enrôlement";
    else if (/stage/.test(t)) out.type = "Frais de stage";
    else if (/acad|cad[ée]m|ac[ée]miq|minerval/.test(t)) out.type = "Frais académiques";
    return out;
  }

  async function readReceipt(src, onProgress) {
    if (!window.Tesseract) throw new Error("ocr-unavailable");
    const canvas = await toCanvas(src);
    const worker = await window.Tesseract.createWorker("fra", 1, {
      logger: (m) => { if (onProgress && typeof m.progress === "number") onProgress(m.status, m.progress); },
    });
    try {
      const { data } = await worker.recognize(canvas);
      return { fields: parseText(data.text || ""), text: data.text || "" };
    } finally { await worker.terminate(); }
  }

  /* ---------- Copie PDF du bordereau ---------- */
  async function makePdf(item, student) {
    if (!window.jspdf) throw new Error("pdf-unavailable");
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const W = 210, M = 16;
    doc.setFillColor(20, 43, 74); doc.rect(0, 0, W, 24, "F");
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(15);
    doc.text("EDUC_INSTITUT", M, 15);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text("Copie numérique d'un bordereau de paiement", W - M, 15, { align: "right" });
    doc.setTextColor(20, 43, 74); doc.setFontSize(10.5);
    const rows = [
      ["Étudiant", student], ["Type de frais", item.type], ["Année académique", item.year],
      ["Date de paiement", new Date(item.date + "T00:00:00").toLocaleDateString("fr-FR")],
      ["Référence", item.ref || "—"], ["Montant", item.montant || "—"], ["Banque", item.banque || "—"], ["Déposé le", item.deposited], ["État de vérification", item.stateLabel],
    ];
    let y = 36;
    rows.forEach(([k, v]) => { doc.setFont("helvetica", "bold"); doc.text(k, M, y); doc.setFont("helvetica", "normal"); doc.text(String(v), M + 48, y); y += 7; });
    const canvas = await toCanvas(item.url, 2000);
    const imgW = W - 2 * M, imgH = Math.min(150, imgW * canvas.height / canvas.width);
    doc.setDrawColor(203, 213, 227); doc.rect(M - 0.5, y + 3.5, imgW + 1, imgH + 1);
    doc.addImage(canvas.toDataURL("image/jpeg", 0.85), "JPEG", M, y + 4, imgW, imgH);
    doc.setFontSize(8.5); doc.setTextColor(122, 138, 160);
    doc.text("Document conservé dans l'espace personnel de l'étudiant. Cette copie n'atteste pas la validation du paiement.", M, 287);
    doc.text("Données de test : maquette L0-bis", W - M, 287, { align: "right" });
    doc.save((item.type + "-" + item.year).toLowerCase().replace(/[^a-z0-9]+/gi, "-") + ".pdf");
  }

  window.BORDEREAU = { Camera, readReceipt, parseText, makePdf, toCanvas };
})();

/* Bordereau d'exemple FICTIF, intégré pour que la démonstration fonctionne aussi en ouvrant les fichiers localement. */
window.BORDEREAU.SAMPLE_URL = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="560" viewBox="0 0 900 560" font-family="Arial, Helvetica, sans-serif">   <rect width="900" height="560" fill="#F7F4EC"/>   <rect x="24" y="24" width="852" height="512" fill="#FFFFFF" stroke="#B9B2A0" stroke-width="2"/>   <rect x="24" y="24" width="852" height="70" fill="#E9E4D6"/>   <text x="48" y="68" font-size="26" font-weight="bold" fill="#3D3A33">BORDEREAU DE VERSEMENT</text>   <text x="852" y="68" font-size="18" text-anchor="end" fill="#6B6556">Banque fictive · Agence de test</text>   <g font-size="19" fill="#3D3A33">     <text x="48" y="140">Date :</text><text x="260" y="140" font-weight="bold">14/10/2026</text>     <text x="48" y="185">Référence :</text><text x="260" y="185" font-weight="bold">BV-2026-104587</text>     <text x="48" y="230">Bénéficiaire :</text><text x="260" y="230" font-weight="bold">ISS/KIN — Frais académiques</text>     <text x="48" y="275">Déposant :</text><text x="260" y="275" font-weight="bold">LUKUSA Grâce — L2 Statistique</text>     <text x="48" y="320">Montant :</text><text x="260" y="320" font-weight="bold">XXX (montant masqué)</text>   </g>   <line x1="48" y1="360" x2="852" y2="360" stroke="#D5CFBF" stroke-dasharray="6 6"/>   <text x="48" y="400" font-size="16" fill="#6B6556">Cachet et signature de l'agent</text>   <circle cx="720" cy="440" r="58" fill="none" stroke="#7C8DB0" stroke-width="4" opacity=".7"/>   <text x="720" y="446" font-size="16" text-anchor="middle" fill="#7C8DB0" opacity=".8">PAYÉ</text>   <g transform="rotate(-18 450 280)">     <rect x="170" y="235" width="560" height="74" fill="#C83C3C" opacity=".12"/>     <text x="450" y="287" font-size="44" font-weight="bold" text-anchor="middle" fill="#C83C3C" opacity=".65">EXEMPLE FICTIF</text>   </g>   <text x="450" y="520" font-size="14" text-anchor="middle" fill="#8A8372">Document de démonstration · données de test EDUC_INSTITUT</text> </svg> `);
