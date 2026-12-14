/* Quiz notés : affichage commun de tous les quiz (même design, même présentation) et lecture de la note.
   Le quiz de l'enseignant (fichier HTML) tourne tel quel dans un cadre isolé (iframe sandbox, sans accès au site
   ni au compte) ; on y ajoute une feuille de style commune et un petit script qui :
   - remplit et masque les cases nom/classe, masque l'en-tête, la capture, le PNG et l'outil de vérification ;
   - remet chaque question dans le même ordre (numéro, consigne, figure, énoncé, réponses) ;
   - affiche un bandeau commun (titre, élèves, progression) ;
   - lit la note sur 20 quand l'élève termine et la transmet à la page (postMessage).
   Utilisé par quiz.html (élèves) et par le tableau de bord (aperçu enseignant). */
(function () {
  "use strict";

  const CSS = `
  html.qz{--qz-fond:#f7f5ff;--qz-carte:#fff;--qz-texte:#1d1b33;--qz-doux:#5d6180;--qz-bord:#e6e1f0;--qz-violet:#7048e8;--qz-sel:#f3efff;--qz-ombre:#ece6ff}
  html.qz.qz-sombre{--qz-fond:#15131f;--qz-carte:#221f33;--qz-texte:#ecebf5;--qz-doux:#b3b0c9;--qz-bord:#3a3550;--qz-violet:#9b7bff;--qz-sel:#2f2752;--qz-ombre:#2a2540}
  html.qz.qz-contraste{--qz-texte:#000;--qz-doux:#222;--qz-bord:#000;--qz-violet:#3b1fb0}
  html.qz.qz-sombre.qz-contraste{--qz-texte:#fff;--qz-doux:#eee;--qz-bord:#fff;--qz-violet:#c9b6ff}
  html.qz,html.qz body{background:var(--qz-fond)!important;color:var(--qz-texte)!important}
  html.qz body{margin:0!important;font-family:'Poppins',system-ui,-apple-system,sans-serif!important;font-size:17px!important;line-height:1.5!important}
  html.qz[data-police-lisible] body,html.qz[data-police-lisible] body *{font-family:"Atkinson Hyperlegible",Verdana,sans-serif!important;letter-spacing:.02em}
  html.qz body::before{content:"@MARIR.A"!important;position:fixed!important;top:50%!important;left:50%!important;transform:translate(-50%,-50%) rotate(-30deg)!important;
    font-size:15vw!important;font-weight:900!important;color:var(--qz-violet)!important;opacity:.05!important;white-space:nowrap!important;pointer-events:none!important;z-index:0!important}
  html.qz :is(.wrap,.container){max-width:860px!important;margin:0 auto!important;padding:18px 18px 90px!important;position:relative;z-index:1}
  html.qz :is(.wrap,.container)>header,html.qz .ident,html.qz .ident-card,html.qz .card.ident,html.qz #result,html.qz .footer-teacher,html.qz #modal,
  html.qz #export-bloc,html.qz .capture,html.qz .qh,html.qz .card>.note{display:none!important}
  html.qz :is(#quiz,#grid){display:block!important}

  /* Bandeau commun */
  .qz-tete{position:sticky;top:0;z-index:50;display:flex;align-items:center;gap:18px;flex-wrap:wrap;padding:14px 26px;color:#fff;
    background:linear-gradient(120deg,#5b3fd6 0%,#7048e8 45%,#3b82f6 100%);box-shadow:0 6px 24px rgba(91,63,214,.25);font-family:'Poppins',system-ui,sans-serif}
  .qz-tete .qz-titre{flex:1;min-width:240px;font-size:1.3rem;font-weight:800;line-height:1.25}
  .qz-tete .qz-titre small{display:block;font-size:.85rem;font-weight:400;opacity:.9;margin-top:2px}
  .qz-tete .qz-prog{display:flex;align-items:center;gap:10px;font-weight:600;font-size:.9rem;white-space:nowrap}
  .qz-tete .qz-prog i{display:block;width:150px;height:10px;border-radius:99px;background:rgba(255,255,255,.3);overflow:hidden}
  .qz-tete .qz-prog b{display:block;height:100%;width:0;background:#fff;border-radius:99px;transition:width .3s}
  .qz-apercu{background:#fff4e6;color:#8a4b00;border:2px solid #ffa94d;border-radius:14px;padding:10px 16px;margin:0 0 16px;font-weight:600;font-size:.95rem}

  /* Questions */
  html.qz .qz-q{display:flex!important;flex-direction:column!important;gap:10px!important;background:var(--qz-carte)!important;color:var(--qz-texte)!important;
    border:2px solid var(--qz-bord)!important;border-radius:18px!important;padding:18px 22px!important;margin:0 0 18px!important;box-shadow:0 4px 0 var(--qz-ombre)!important}
  html.qz .qz-q>.q-num{order:-2;align-self:flex-start!important;display:inline-block!important;margin:0!important;padding:4px 14px!important;border-radius:99px!important;
    background:var(--qz-violet)!important;color:#fff!important;font:800 .85rem/1.4 'Poppins',system-ui,sans-serif!important;letter-spacing:.02em}
  html.qz .qz-q>.q-hint{order:-1;margin:0!important;color:var(--qz-doux)!important;font-size:.92rem!important;font-style:italic;background:none!important;border:0!important;padding:0!important}
  html.qz .qz-q .q-text{margin:2px 0!important;font-weight:600!important;font-size:1.06rem!important;color:var(--qz-texte)!important}
  html.qz .qz-q>:is(svg,img,table,.fig,.fig-box,div:not([class])){align-self:center!important;max-width:100%!important;margin:4px auto!important}
  html.qz .qz-q>:is(svg,img):is(*,.fig){max-width:min(100%,480px)!important;max-height:360px!important}
  html.qz .qz-q :is(img,svg){max-width:100%;height:auto}
  html.qz .qz-q>svg,html.qz .qz-q>:is(.fig,.fig-box,div:not([class]))>svg{width:100%!important;max-width:480px!important;height:auto!important;max-height:360px!important}
  html.qz .qz-q>img,html.qz .qz-q>:is(.fig,.fig-box,div:not([class]))>img,html.qz .qz-q>img.fig{max-width:min(100%,480px)!important;max-height:360px!important;width:auto!important;height:auto!important;object-fit:contain}
  html.qz .qz-q .opts{display:flex!important;flex-direction:column!important;gap:10px!important}
  html.qz .qz-q .opt{display:flex!important;align-items:center!important;gap:12px!important;min-height:50px!important;box-sizing:border-box!important;margin:0!important;
    padding:10px 16px!important;border:2px solid var(--qz-bord)!important;border-radius:14px!important;background:var(--qz-carte)!important;color:var(--qz-texte)!important;
    font-size:1rem!important;font-weight:500!important;cursor:pointer!important;box-shadow:none!important;transition:border-color .15s,background .15s}
  html.qz .qz-q .opt:hover{border-color:var(--qz-violet)!important}
  html.qz .qz-q .opt:is(.sel,:has(input:checked)){border-color:var(--qz-violet)!important;background:var(--qz-sel)!important}
  html.qz .qz-q .opt input{width:22px!important;height:22px!important;margin:0!important;flex-shrink:0!important;accent-color:var(--qz-violet)}
  html.qz .qz-q .opt span{color:inherit!important}
  html.qz.qz-grille .qz-q .opt span>b:first-child{display:none}
  html.qz .qz-q :is(input[type=text],input[type=number],select,textarea){font:inherit!important;font-size:1.05rem!important;min-height:46px!important;box-sizing:border-box!important;
    padding:8px 14px!important;border:2px solid var(--qz-bord)!important;border-radius:12px!important;background:var(--qz-carte)!important;color:var(--qz-texte)!important}
  html.qz .qz-q :is(input[type=text],input[type=number],select,textarea):focus{outline:none!important;border-color:var(--qz-violet)!important}
  html.qz.qz-sombre .qz-q>:is(svg,img,table,.fig,.fig-box,div:not([class])){background:#fff!important;color:#111!important;border-radius:10px;padding:6px}

  /* Évaluations (exercices avec barème) : une colonne, en-tête d'exercice commun */
  html.qz.qz-eval :is(.grid-2col,.grid){display:block!important}
  html.qz.qz-eval .qz-q .ex-badge{display:none!important}
  html.qz.qz-eval .qz-q .ex-header{display:flex!important;align-items:flex-start!important;gap:12px!important;flex-wrap:wrap;margin:0!important;padding:0!important;border:0!important;background:none!important}
  html.qz.qz-eval .qz-q .ex-title{flex:1;min-width:200px;font-weight:700!important;font-size:1.06rem!important;color:var(--qz-texte)!important;background:none!important;padding:0!important}
  html.qz.qz-eval .qz-q .ex-points{flex-shrink:0;padding:3px 12px!important;border-radius:99px!important;background:var(--qz-sel)!important;color:var(--qz-violet)!important;
    font:700 .85rem/1.5 'Poppins',system-ui,sans-serif!important;border:0!important}
  html.qz.qz-eval .qz-q :is(.instruction,p){color:var(--qz-texte)!important}
  html.qz.qz-eval .qz-q .hint{color:var(--qz-doux)!important;font-size:.92rem!important;background:var(--qz-sel)!important;border:0!important;border-radius:12px!important;padding:8px 12px!important}
  html.qz.qz-eval .qz-q .btn-small{font:600 .88rem 'Poppins',system-ui,sans-serif!important;color:var(--qz-doux)!important;background:var(--qz-carte)!important;
    border:2px solid var(--qz-bord)!important;border-radius:12px!important;padding:7px 14px!important;box-shadow:none!important;cursor:pointer}
  html.qz.qz-eval .qz-q :is(table input,.tbl-input,.sel-inline){min-height:40px!important;padding:6px 10px!important}
  html.qz.qz-eval .qz-q .correction-note{display:none!important}
  html.qz.qz-eval.qz-sombre .qz-q :is(table,.svg-container,svg){background:#fff!important;color:#111!important;border-radius:10px}
  html.qz.qz-eval.qz-sombre .qz-q table :is(th,td){color:#111!important}

  /* Bouton de fin, avertissements */
  html.qz #actions{text-align:center!important;margin:26px 0 10px!important}
  html.qz :is(#valider,.btn-valider){font:700 1.1rem 'Poppins',system-ui,sans-serif!important;background:var(--qz-violet)!important;color:#fff!important;border:0!important;
    border-radius:14px!important;padding:15px 36px!important;min-height:52px!important;box-shadow:0 4px 0 #4c2fb8!important;cursor:pointer!important}
  html.qz #warn{color:#d6336c!important;font-weight:600!important;margin-top:12px!important;background:none!important;border:0!important}
  html.qz #alerte{position:fixed!important;top:84px!important;left:50%!important;transform:translateX(-50%)!important;z-index:60!important;max-width:90vw;
    background:#fff4e6!important;color:#8a4b00!important;border:2px solid #ffa94d!important;border-radius:14px!important;padding:10px 18px!important;font:600 .95rem 'Poppins',system-ui,sans-serif!important;box-shadow:0 6px 20px rgba(0,0,0,.12)!important}
  html.qz .modal-overlay:not(#modal) .modal-content,html.qz #confirm-box>div{border-radius:18px!important;font-family:'Poppins',system-ui,sans-serif!important}
  html.qz .qz-fini :is(.wrap,.container){display:none!important}
  .qz-attente{max-width:600px;margin:60px auto;text-align:center;font:600 1.1rem 'Poppins',system-ui,sans-serif;color:var(--qz-doux)}
  `;

  /* Script exécuté DANS le cadre du quiz, après les scripts du quiz */
  function pont(C) {
    const $ = s => document.querySelector(s);
    const h = document.documentElement;
    h.classList.add("qz");
    if (C.sombre) h.classList.add("qz-sombre");
    if (C.contraste) h.classList.add("qz-contraste");
    if (C.police) h.setAttribute("data-police-lisible", "");
    if (C.zoom && C.zoom !== 1) document.body.style.zoom = C.zoom;
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const envoyer = m => { try { parent.postMessage(Object.assign({ qz: 1 }, m), "*"); } catch (e) {} };

    // Identité : remplie pour le quiz (qui l'exige), jamais affichée
    const nom = $("#nom"), cl = $("#classe");
    if (nom) nom.value = C.ids.length ? C.ids.join(", ") : "Aperçu";
    if (cl) cl.value = C.classe || "";

    // Questions : toutes au même format
    let cartes = [...document.querySelectorAll("#quiz > .card")];
    if (!cartes.length) {                       // modèle « grille » (ex. Diagrammes statistiques)
      cartes = [...document.querySelectorAll("#grid > .card")];
      if (cartes.length) h.classList.add("qz-grille");
      cartes.forEach(c => {
        const qh = c.querySelector(".qh"), qt = qh && qh.querySelector(".qt");
        if (qt) { const p = document.createElement("p"); p.className = "q-text"; p.innerHTML = qt.innerHTML; qh.after(p); }
      });
    }
    let evalu = false;
    if (!cartes.length) {                       // évaluation : exercices avec barème (#quiz-area .card)
      const num = c => { const m = (c.id || "").match(/(\d+)/); return m ? +m[1] : 999; };
      cartes = [...document.querySelectorAll("#quiz-area .card")].sort((a, b) => num(a) - num(b));
      if (cartes.length) {
        evalu = true; h.classList.add("qz-eval");
        cartes.forEach(c => c.parentNode.appendChild(c));   // dans l'ordre des exercices (la grille à 2 colonnes les mélangeait)
      }
    }
    const bonus = c => evalu && /bonus/i.test(((c.querySelector(".ex-badge") || {}).textContent || "") + " " + ((c.querySelector(".ex-points") || {}).textContent || ""));
    const N = cartes.filter(c => !bonus(c)).length;
    let k = 0;
    cartes.forEach(c => {
      c.classList.add("qz-q");
      let n = c.querySelector(":scope > .q-num");
      if (!n) { n = document.createElement("span"); n.className = "q-num"; }
      n.textContent = bonus(c) ? "Bonus" : (evalu ? "Exercice " : "Question ") + (++k) + " / " + N;
      c.prepend(n);
    });
    const unite = evalu ? ["exercice", "exercices", "commencés"] : ["question", "questions", "répondues"];

    // Bandeau commun
    const tete = document.createElement("div");
    tete.className = "qz-tete";
    tete.innerHTML = `<div class="qz-titre">${evalu ? "📋" : "📝"} ${esc(C.titre)}<small>${N} ${N > 1 ? unite[1] : unite[0]}${evalu ? " · noté sur 20" : ""} · ${C.ids.length ? (C.ids.length > 1 ? "Groupe : " : "") + esc(C.ids.join(", ")) : "Aperçu enseignant"}</small></div>
      <div class="qz-prog"><span id="qz-nb">0 / ${N} ${unite[2]}</span><i><b id="qz-barre"></b></i></div>`;
    document.body.prepend(tete);
    const zone = $(".wrap") || $(".container");
    if (C.apercu && zone) zone.insertAdjacentHTML("afterbegin", `<div class="qz-apercu">👩‍🏫 Aperçu enseignant : c'est exactement ce que verront les élèves. Aucune note n'est enregistrée.</div>`);

    const repondue = c => c.qzTouche || [...c.querySelectorAll("input,select,textarea")].some(i =>
      i.type === "radio" || i.type === "checkbox" ? i.checked : String(i.value || "").trim() !== "");
    const maj = () => {
      const f = cartes.filter(c => !bonus(c) && repondue(c)).length;
      const t = $("#qz-nb"), b = $("#qz-barre");
      if (t) t.textContent = f + " / " + N + " " + unite[2];
      if (b) b.style.width = (N ? Math.round(100 * f / N) : 0) + "%";
    };
    document.addEventListener("change", maj, true);
    document.addEventListener("input", maj, true);
    // Graphiques à construire (barres, secteurs…) : l'exercice compte comme commencé dès qu'on le touche
    document.addEventListener("pointerup", e => { const c = e.target.closest && e.target.closest(".qz-q"); if (c && e.target.closest("svg,canvas")) { c.qzTouche = true; maj(); } }, true);

    // Fin : la note sur 20 apparaît dans le cadre du résultat (masqué) → on la transmet
    const res = $("#result");
    let fini = false;
    const lire = () => {
      if (fini || !res) return;
      // Textes du résultat séparés par des espaces (sinon « 6 / 20 » + « 3 bonnes » deviendrait « 6 / 203 »)
      const morceaux = [], w = document.createTreeWalker(res, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) morceaux.push(w.currentNode.nodeValue);
      const t = morceaux.join(" ").replace(/\s+/g, " ");
      const m = t.match(/(\d+(?:[.,]\d+)?)\s*\/\s*20(?!\d)/);
      if (!m) return;
      fini = true;
      const note = Math.max(0, Math.min(20, parseFloat(m[1].replace(",", "."))));
      const big = res.querySelector(".big");
      const det = t.match(/\d+(?:[.,]\d+)?\s*(?:bonnes? réponses?|point\(s\)|points?) sur \d+(?: questions)?/);
      const pastilles = [...res.querySelectorAll(".score-pill")].map(x => x.textContent.replace(/\s+/g, " ").replace(/\s*\/\s*/g, "/").trim());   // évaluations : détail par exercice
      const resultat = [big ? big.textContent.replace(/\s+/g, " ").trim() : "", det ? det[0] : "", pastilles.join(" · ")].filter(Boolean).join(" · ").slice(0, 190);
      let sorties = 0;
      try { sorties = Function("return typeof sorties !== 'undefined' ? sorties : 0")(); } catch (e) {}
      document.body.classList.add("qz-fini");
      document.body.insertAdjacentHTML("beforeend", `<div class="qz-attente">Ta copie est rendue…</div>`);
      envoyer({ type: "fin", note: Math.round(note * 10) / 10, resultat, sorties: Math.max(0, parseInt(sorties, 10) || 0), total: N });
    };
    if (res) new MutationObserver(lire).observe(res, { childList: true, subtree: true, characterData: true });
    maj();
    envoyer({ type: "pret", total: N });
  }

  const enJSON = o => JSON.stringify(o).replace(/</g, "\\u003c");

  /* Prépare le document du quiz : feuille commune + pont, insérés à la fin */
  function preparer(html, cfg) {
    const tete = `<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;800&display=swap" rel="stylesheet">` +
      (cfg.police ? `<link href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap" rel="stylesheet">` : "") +
      `<style id="qz-style">${CSS}</style>`;
    const fin = `<script>(${pont.toString()})(${enJSON(cfg)});<\/script>`;
    let s = String(html);
    s = /<\/head>/i.test(s) ? s.replace(/<\/head>/i, tete + "</head>") : tete + s;
    const i = s.search(/<\/body>(?![\s\S]*<\/body>)/i);
    return i >= 0 ? s.slice(0, i) + fin + s.slice(i) : s + fin;
  }

  /* Réglages d'affichage du site (bouton « Aa ») appliqués au quiz */
  function reglages() {
    let R = {};
    try { R = JSON.parse(localStorage.getItem("site-affichage")) || {}; } catch (e) {}
    const h = document.documentElement;
    return { sombre: h.classList.contains("aff-sombre"), contraste: !!R.contraste, police: !!R.police, zoom: { 1: 1, 2: 1.15, 3: 1.3 }[R.taille] || 1 };
  }

  /* Crée le cadre du quiz. cfg : { titre, ids: [identifiants], classe, apercu }. surMessage(m) reçoit {type:'pret'|'fin', ...} */
  function cadre(html, cfg, surMessage) {
    const f = document.createElement("iframe");
    f.className = "qz-cadre";
    f.setAttribute("sandbox", "allow-scripts allow-modals");
    f.setAttribute("title", "Quiz : " + cfg.titre);
    f.srcdoc = preparer(html, Object.assign({}, reglages(), cfg));
    const ecoute = e => { if (e.source === f.contentWindow && e.data && e.data.qz) surMessage(e.data); };
    window.addEventListener("message", ecoute);
    f.arreter = () => window.removeEventListener("message", ecoute);
    f.addEventListener("load", () => { try { f.contentWindow.focus(); } catch (e) {} });
    return f;
  }

  /* Titre lisible d'un fichier de quiz */
  function titreDe(html) {
    const m = String(html).match(/<title>([\s\S]*?)<\/title>/i);
    let t = m ? m[1] : "";
    const d = document.createElement("textarea"); d.innerHTML = t; t = d.value;
    return t.replace(/^\s*Évaluation\s*:\s*/i, "").replace(/\s*[–—-]\s*Évaluation\s*$/i, "").trim().replace(/^./, c => c.toUpperCase()) || "Quiz";
  }
  const slug = t => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "quiz";
  const ident = s => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "");

  /* Contenu d'un quiz dans la base : quizContenu/{qid} = { html, morceaux }.
     Un quiz plus lourd qu'un document (1 Mo, photos…) est découpé : la suite est dans quizContenu/{qid}/morceaux/1, 2… */
  const TAILLE = 450000;                        // caractères par document (moins de 1 Mo même avec des accents)
  async function lireContenu(db, qid) {
    const s = await FB.getDoc(FB.doc(db, "quizContenu", qid));
    if (!s.exists()) return null;
    const d = s.data(), n = d.morceaux || 0;
    if (!n) return d.html || null;
    const suite = await Promise.all([...Array(n)].map((_, i) => FB.getDoc(FB.doc(db, "quizContenu", qid, "morceaux", String(i + 1)))));
    if (suite.some(x => !x.exists())) return null;
    return d.html + suite.map(x => x.data().html).join("");
  }
  async function ecrireContenu(db, qid, html) {
    const parts = [];
    for (let i = 0; i < html.length; i += TAILLE) parts.push(html.slice(i, i + TAILLE));
    for (let i = 1; i < parts.length; i++) await FB.setDoc(FB.doc(db, "quizContenu", qid, "morceaux", String(i)), { html: parts[i] });
    await FB.setDoc(FB.doc(db, "quizContenu", qid), { html: parts[0], morceaux: parts.length - 1 });
    // Anciens morceaux en trop (quiz remplacé par une version plus légère)
    for (let i = parts.length; i < parts.length + 20; i++) {
      const r = FB.doc(db, "quizContenu", qid, "morceaux", String(i));
      const x = await FB.getDoc(r); if (!x.exists()) break; await FB.deleteDoc(r);
    }
  }
  async function effacerContenu(db, qid) {
    const s = await FB.getDoc(FB.doc(db, "quizContenu", qid));
    const n = s.exists() ? s.data().morceaux || 0 : 0;
    for (let i = 1; i <= n; i++) await FB.deleteDoc(FB.doc(db, "quizContenu", qid, "morceaux", String(i)));
    await FB.deleteDoc(FB.doc(db, "quizContenu", qid));
  }

  window.QuizMoteur = { cadre, preparer, titreDe, slug, ident, lireContenu, ecrireContenu, effacerContenu, CSS_CADRE: `.qz-cadre{position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483600;background:#f7f5ff}` };
})();
