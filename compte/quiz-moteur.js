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
  .qz-avert{position:fixed;inset:0;z-index:100;background:rgba(20,16,40,.45);display:flex;align-items:center;justify-content:center;padding:20px}
  .qz-avert>div{background:var(--qz-carte);color:var(--qz-texte);border-radius:20px;padding:24px 26px;max-width:480px;box-shadow:0 20px 50px rgba(0,0,0,.3);font-family:'Poppins',system-ui,sans-serif}
  .qz-avert b{font-size:1.15rem}.qz-avert p{margin:10px 0;color:var(--qz-doux)}
  .qz-avert-b{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
  .qz-avert-b button{flex:1;min-height:48px;border-radius:14px;font:700 1rem 'Poppins',system-ui,sans-serif;cursor:pointer;border:2px solid var(--qz-violet)}
  .qz-revenir{background:var(--qz-violet);color:#fff}.qz-rendre{background:var(--qz-carte);color:var(--qz-violet)}
  .qz-repris{background:#e6fcf5!important;color:#087f5b!important;border-color:#63e6be!important}
  /* Correction : la copie de l'élève, corrigée par le quiz lui-même */
  html.qz.qz-revoir.qz-revoir :is(.qz-q .correction-note,.qz-q.card>.note,.qz-q .feedback,.qz-q .fb,.qz-q .explication,.qz-q .explanation){display:block!important}
  html.qz.qz-revoir :is(#actions,#warn,#alerte){display:none!important}
  html.qz.qz-revoir :is(#confirm-box,.modal-overlay:has(#conf-oui)){opacity:0!important;pointer-events:none!important}
  html.qz .qz-q label.qz-bon{border-color:#16a34a!important;background:#dcfce7!important;color:#14532d!important}
  html.qz .qz-q label.qz-faux{border-color:#dc2626!important;background:#fee2e2!important;color:#7f1d1d!important}
  html.qz .qz-q label.qz-bon::after{content:" ✓";font-weight:700;color:#16a34a}
  html.qz .qz-q label.qz-faux::after{content:" ✗";font-weight:700;color:#dc2626}
  html.qz .qz-q input.qz-bon{border-color:#16a34a!important;background:#dcfce7!important}
  html.qz .qz-q input.qz-faux{border-color:#dc2626!important;background:#fee2e2!important}
  .qz-verdict{display:inline-block;width:fit-content;align-self:flex-start;margin:0 0 8px 8px;padding:3px 12px;border-radius:99px;font:700 .85rem 'Poppins',system-ui,sans-serif}
  .qz-verdict.ok{background:#dcfce7;color:#166534}.qz-verdict.ko{background:#fee2e2;color:#991b1b}.qz-verdict.vide{background:#f3f4f6;color:#4b5563}.qz-verdict.mi{background:#fef3c7;color:#92400e}
  html.qz .qz-q.qz-manque{border-color:#dc2626!important;box-shadow:0 0 0 4px rgba(220,38,38,.35)!important}
  html.qz .qz-q .qz-vide{border-color:#dc2626!important;background:#fee2e2!important;box-shadow:0 0 0 2px #dc2626!important;color:#7f1d1d!important}
  html.qz.qz-revoir .qz-manque,html.qz.qz-revoir .qz-vide{box-shadow:none!important}
  .qz-rappel{position:fixed;left:50%;top:84px;transform:translateX(-50%);z-index:99;background:#b45309;color:#fff;padding:12px 22px;border-radius:14px;font:700 1rem 'Poppins',system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25);max-width:92%}
  .qz-corr{margin-top:8px;font-weight:600;color:#166534}
  html.qz.qz-revoir .qz-fini :is(.wrap,.container){display:block!important}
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
    const avance = () => cartes.filter(c => !bonus(c) && repondue(c)).length;

    /* Copie de l'élève. Certains quiz mélangent les questions et les réponses à chaque ouverture :
       chaque question est donc reconnue par son texte, chaque case à cocher par son étiquette (empreintes courtes) */
    const empreinte = t => { let a = 0x811c9dc5; for (const ch of String(t)) { a ^= ch.codePointAt(0); a = Math.imul(a, 16777619); } return (a >>> 0).toString(36); };
    const texte = el => (el.textContent || "").replace(/\s+/g, " ").trim();
    // Empreinte de toute la question (énoncé, figure, tableau, image), sans le numéro ni les réponses : calculée une fois
    const contenu = (el, sauf) => { const k = el.cloneNode(true);
      k.querySelectorAll((sauf ? sauf + "," : "") + "input,select,textarea,[class^=qz-],[class*=' qz-']").forEach(x => x.remove());
      return k.innerHTML.replace(/\s+/g, " ").replace(/ (class|style)="[^"]*"/g, "").trim(); };
    const cleCarte = c => contenu(c, ".q-num,label");
    let kcMemo = null;
    const clesCartes = () => { if (kcMemo) return kcMemo; const vu = {}; return (kcMemo = cartes.map(c => { const k = empreinte(cleCarte(c)); vu[k] = (vu[k] || 0) + 1; return k + (vu[k] > 1 ? "." + vu[k] : ""); })); };
    const champsDe = c => [...c.querySelectorAll("input,select,textarea")].filter(i => !["hidden", "file", "button", "submit"].includes(i.type));
    const clesChamps = c => { const vu = {}; return champsDe(c).map((i, n) => {
      const coche = i.type === "radio" || i.type === "checkbox";
      const lab = coche && (i.closest("label,.opt") || i.parentNode);
      const base = coche ? "o" + empreinte(contenu(lab)) : i.tagName[0] + n;
      vu[base] = (vu[base] || 0) + 1; return base + (vu[base] > 1 ? "." + vu[base] : ""); }); };
    const lireEtat = () => {
      const kc = clesCartes(), e = { c: {} };
      cartes.forEach((c, n) => {
        const kf = clesChamps(c), f = {};
        champsDe(c).forEach((i, m) => {
          if (i.type === "radio" || i.type === "checkbox") { if (i.checked) f[kf[m]] = 1; }
          else if (String(i.value || "") !== "") f[kf[m]] = String(i.value).slice(0, 200);
        });
        if (Object.keys(f).length || c.qzTouche) e.c[kc[n]] = c.qzTouche ? Object.assign({ "!": 1 }, f) : f;
      });
      return e;
    };
    function remettre(e) {
      if (!e || !e.c) return false;
      const kc = clesCartes(); let n = 0;
      cartes.forEach((c, k) => {
        const f = e.c[kc[k]]; if (!f) return;
        if (f["!"]) c.qzTouche = true;
        const kf = clesChamps(c);
        champsDe(c).forEach((i, m) => {
          const v = f[kf[m]];
          if (i.type === "radio" || i.type === "checkbox") { if (!!v !== i.checked) i.click(); }
          else if (v !== undefined) { i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); }
        });
        n++;
      });
      return n > 0;
    }

    let fini = false, attente = 0, demarre = false, remarque = 0;
    const maj = () => {
      const f = avance();
      const t = $("#qz-nb"), b = $("#qz-barre");
      if (t) t.textContent = f + " / " + N + " " + unite[2];
      if (b) b.style.width = (N ? Math.round(100 * f / N) : 0) + "%";
      if (marque && !fini && !C.revoir) { clearTimeout(remarque); remarque = setTimeout(effacerMarques, 150); }
      // Sauvegarde au fil de l'eau (la page de l'élève la garde sur l'iPad) et avancement pour le suivi en direct
      if (demarre && !C.revoir && !fini) { clearTimeout(attente); attente = setTimeout(() => envoyer({ type: "etat", etat: lireEtat(), avance: avance(), total: N }), 400); }
    };
    document.addEventListener("change", maj, true);
    document.addEventListener("input", maj, true);
    // Graphiques à construire (barres, secteurs…) : l'exercice compte comme commencé dès qu'on le touche
    document.addEventListener("pointerup", e => { const c = e.target.closest && e.target.closest(".qz-q"); if (c && e.target.closest("svg,canvas")) { c.qzTouche = true; maj(); } }, true);

    // Pavé numérique de l'iPad dans les cases de réponse (sauf si on attend un mot)
    cartes.forEach(c => {
      if (/\bmot\b|\bphrase\b/i.test(c.textContent)) return;
      c.querySelectorAll('input[type=text]:not([inputmode]),input:not([type]):not([inputmode])').forEach(i => i.setAttribute("inputmode", "decimal"));
    });

    /* Questions sans réponse (cadre rouge) et cases vides dans les questions commencées (case rouge).
       Les marques s'effacent dès que l'élève complète (voir maj) */
    let marque = false;
    const visible = i => !i.disabled && i.offsetParent !== null && !["hidden", "button", "submit", "file"].includes(i.type);
    function marquerVides() {
      marque = true;
      const manque = [], vides = [];
      cartes.forEach(c => {
        const sans = !bonus(c) && !repondue(c);
        c.classList.toggle("qz-manque", sans);
        if (sans) manque.push(c);
        const groupes = {};
        champsDe(c).filter(visible).forEach(i => {
          let vide = false, cible = i;
          if (i.type === "checkbox") vide = false;
          else if (i.type === "radio") {
            if (groupes[i.name]) return; groupes[i.name] = 1;
            const g = [...c.querySelectorAll('input[type=radio]')].filter(x => x.name === i.name);
            vide = !g.some(x => x.checked);
            g.forEach(x => { const l = x.closest("label"); if (l) l.classList.toggle("qz-vide", vide && !sans && !bonus(c)); });
            if (vide && !sans && !bonus(c)) vides.push(i.closest("label") || i);
            return;
          } else vide = String(i.value || "").trim() === "";
          const v = vide && !bonus(c);
          cible.classList.toggle("qz-vide", v);
          if (v) vides.push(cible);
        });
      });
      return { manque, vides };
    }
    const effacerMarques = () => { if (marque) marquerVides(); };

    // Avant de rendre la copie : prévenir s'il reste des questions sans réponse
    let forcer = false;
    document.addEventListener("click", e => {
      const b = e.target.closest && e.target.closest("#valider,.btn-valider");
      if (!b || forcer || fini || C.revoir) return;
      const { manque, vides } = marquerVides();
      if (!manque.length && !vides.length) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const d = document.createElement("div");
      d.className = "qz-avert";
      d.innerHTML = `<div><b>⚠️ Ta copie n'est pas complète</b>
        <p>${manque.length ? `Il te reste ${manque.length} ${manque.length > 1 ? unite[1] : unite[0]} sans réponse. ` : ""}Ce qui n'est pas rempli est entouré <b style="color:#dc2626">en rouge</b>.</p><p>Tu peux encore compléter avant de rendre ta copie.</p>
        <div class="qz-avert-b"><button type="button" class="qz-revenir">Revenir à ma copie</button><button type="button" class="qz-rendre">Rendre quand même</button></div></div>`;
      document.body.appendChild(d);
      d.querySelector(".qz-revenir").onclick = () => { d.remove(); const p = manque[0] || vides[0]; p.scrollIntoView({ behavior: "smooth", block: "center" }); };
      d.querySelector(".qz-rendre").onclick = () => { d.remove(); forcer = true; const c0 = window.confirm; window.confirm = () => true; try { b.click(); } finally { window.confirm = c0; forcer = false; } };
    }, true);

    // Fin : la note sur 20 apparaît dans le cadre du résultat (masqué) → on la transmet
    const res = $("#result");
    const lire = () => {
      if (fini || !res || C.revoir) return;
      // Textes du résultat séparés par des espaces (sinon « 6 / 20 » + « 3 bonnes » deviendrait « 6 / 203 »)
      const morceaux = [], w = document.createTreeWalker(res, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) morceaux.push(w.currentNode.nodeValue);
      const t = morceaux.join(" ").replace(/\s+/g, " ");
      const m = t.match(/(\d+(?:[.,]\d+)?)\s*\/\s*20(?!\d)/);
      if (!m) return;
      fini = true; clearTimeout(attente);
      const note = Math.max(0, Math.min(20, parseFloat(m[1].replace(",", "."))));
      const big = res.querySelector(".big");
      const det = t.match(/\d+(?:[.,]\d+)?\s*(?:bonnes? réponses?|point\(s\)|points?) sur \d+(?: questions)?/);
      const pastilles = [...res.querySelectorAll(".score-pill")].map(x => x.textContent.replace(/\s+/g, " ").replace(/\s*\/\s*/g, "/").trim());   // évaluations : détail par exercice
      const resultat = [big ? big.textContent.replace(/\s+/g, " ").trim() : "", det ? det[0] : "", pastilles.join(" · ")].filter(Boolean).join(" · ").slice(0, 190);
      document.body.classList.add("qz-fini");
      document.body.insertAdjacentHTML("beforeend", `<div class="qz-attente">Ta copie est rendue…</div>`);
      envoyer({ type: "fin", note: Math.round(note * 10) / 10, resultat, total: N, etat: lireEtat() });
    };
    if (res) new MutationObserver(lire).observe(res, { childList: true, subtree: true, characterData: true });

    // Fermeture automatique choisie par le prof : rappel 5 minutes avant, puis la copie est rendue telle quelle
    const rendreAuto = () => {
      if (fini) return;
      document.querySelectorAll(".qz-avert").forEach(x => x.remove());
      forcer = true; window.confirm = () => true; window.alert = () => {};
      const b = $("#valider") || $(".btn-valider"); if (b) b.click();
      setTimeout(() => { const o = $("#conf-oui") || $("#confirm-box button"); if (o && o.offsetParent) o.click(); }, 150);
    };
    if (C.fermeLe && !C.revoir && !C.apercu) {
      const h0 = new Date(C.fermeLe), heure = h0.getHours() + "h" + String(h0.getMinutes()).padStart(2, "0");
      const pt = tete.querySelector(".qz-titre small"); if (pt) pt.insertAdjacentText("beforeend", " · ⏰ à rendre avant " + heure);
      let prevenu = false;
      const tic = setInterval(() => {
        const r = C.fermeLe - Date.now();
        if (fini) clearInterval(tic);
        else if (r <= 0) { clearInterval(tic); rendreAuto(); }
        else if (r <= 5 * 60000 && !prevenu) {
          prevenu = true;
          const d = document.createElement("div"); d.className = "qz-rappel";
          d.textContent = `⏰ Plus que ${Math.max(1, Math.round(r / 60000))} min : ta copie sera rendue automatiquement à ${heure}.`;
          document.body.appendChild(d); setTimeout(() => d.remove(), 15000);
        }
      }, 2000);
    }

    // Reprise (page rechargée) ou correction : les réponses sont remises une fois le quiz entièrement chargé
    // Correction des quiz qui n'affichent que la note : on lit leur corrigé (order[n].q.ok) pour colorer chaque réponse
    const marquer = () => {
      let od = null; try { od = Function("return typeof order!=='undefined'?order:null")(); } catch (e) {}
      if (!Array.isArray(od)) return;
      // Certains quiz donnent des points partiels aux questions à plusieurs réponses
      const partiel = [...document.scripts].some(x => /justes\s*\/\s*q\.ok\.length/.test(x.textContent));
      const sansAccent = v => String(v).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      od.forEach((it, n) => {
        const q = it && it.q; if (!q) return;
        const fn = nom => { try { return Function("return typeof " + nom + "==='function'?" + nom + ":null")(); } catch (e) { return null; } };
        const virg = x => String(x).replace(".", ",");
        const fraction = p => { for (let d = 2; d <= 100; d++) { const k = Math.round(p * d); if (Math.abs(k / d - p) < 1e-9) return k + "/" + d; } return virg(Math.round(p * 1000) / 1000); };
        let champs = [...document.querySelectorAll('input[name="q' + n + '"]')];
        if (!champs.length && document.getElementById("qtext" + n)) champs = [document.getElementById("qtext" + n)];
        if (!champs.length) return;
        const carte = champs[0].closest(".qz-q"); let bon = false, vide = false, mi = false;
        if (q.type === "text") {
          const i = champs[0], brut = String(i.value || ""), unite = q.unit ? " " + q.unit : ""; let attendu = null;
          vide = !brut.trim();
          if (Array.isArray(q.okText)) { bon = q.okText.includes(sansAccent(brut)); attendu = q.okText[0]; }
          else if (q.numAns !== undefined && fn("verifierReponseNumerique")) { bon = !!fn("verifierReponseNumerique")(brut, q.numAns, q.unit); attendu = virg(q.numAns) + unite; }
          else if (q.targetProb !== undefined && fn("verifierProbabiliteLibre")) { const vp = fn("verifierProbabiliteLibre"); bon = !!vp(brut, /cibles/.test(String(vp).slice(0, 80)) ? q.altProbs || [q.targetProb] : q.targetProb); const t = [].concat(q.targetProb)[0]; attendu = typeof t === "number" ? fraction(t) : String(t); }
          else if (Array.isArray(q.accept)) { const v = brut.replace(",", ".").replace(/[a-zA-Zµ²³]+/g, "").replace(/\s/g, ""); bon = v !== "" && q.accept.includes(parseFloat(v)); attendu = virg(q.accept[0]) + unite; }
          else return;
          if (!vide) i.classList.add(bon ? "qz-bon" : "qz-faux");
          if (!bon && attendu !== null) (i.closest(".txt-ans") || i).insertAdjacentHTML("afterend", `<div class="qz-corr">Bonne réponse : ${esc(attendu)}</div>`);
        } else if (Array.isArray(q.ok)) {
          const pris = champs.filter(i => i.checked).map(i => +i.value); vide = !pris.length;
          bon = q.any || q.anyOrMulti ? pris.length > 0 && pris.every(k => q.ok.includes(k))
            : q.type === "multi" ? pris.length === q.ok.length && q.ok.every(k => pris.includes(k))
            : pris.length === 1 && q.ok.includes(pris[0]);
          if (q.type === "multi" && partiel && !bon && pris.length && pris.every(k => q.ok.includes(k))) mi = true;
          champs.forEach(i => { const l = i.closest("label"); if (!l) return; l.classList.toggle("sel", i.checked);
            if (q.ok.includes(+i.value)) l.classList.add("qz-bon"); else if (i.checked) l.classList.add("qz-faux"); });
        } else return;
        if (carte) { const num = carte.querySelector(".q-num"), v = document.createElement("span");
          v.className = "qz-verdict " + (bon ? "ok" : mi ? "mi" : vide ? "vide" : "ko"); v.textContent = bon ? "✓ Juste" : mi ? "◐ En partie juste" : vide ? "– Sans réponse" : "✗ Faux";
          if (num) num.after(v); else carte.prepend(v); }
      });
    };

    const demarrer = () => {
      clesCartes(); demarre = true;
      const remis = C.etat ? remettre(C.etat) : false;
      if (C.revoir) {
        h.classList.add("qz-revoir");
        window.confirm = () => true; window.alert = () => {};
        tete.querySelector(".qz-prog").innerHTML = `<span>📖 Correction · ta note : <b>${esc(String(C.note).replace(".", ","))} / 20</b></span>`;
        if (!remis) tete.querySelector(".qz-prog").insertAdjacentHTML("beforeend", " · ta copie n'a pas pu être retrouvée");
        forcer = true;
        const b = $("#valider") || $(".btn-valider"); if (b) b.click();
        setTimeout(() => { const o = $("#conf-oui") || $("#confirm-box button"); if (o && o.offsetParent) o.click(); setTimeout(() => window.scrollTo(0, 0), 50); }, 150);
        document.querySelectorAll("input,select,textarea,button").forEach(x => { if (x.closest(".qz-q")) x.disabled = true; });
        setTimeout(marquer, 250);
      } else if (remis) {
        maj();
        if (zone) zone.insertAdjacentHTML("afterbegin", `<div class="qz-apercu qz-repris">💾 Tes réponses ont été retrouvées : tu reprends là où tu t'étais arrêté(e).</div>`);
      }
      envoyer({ type: "pret", total: N, repris: remis });
    };
    maj();
    if (document.readyState === "complete") setTimeout(demarrer, 0); else window.addEventListener("load", () => setTimeout(demarrer, 0));
  }

  const enJSON = o => JSON.stringify(o).replace(/</g, "\\u003c");

  /* Prépare le document du quiz : feuille commune + pont, insérés à la fin */
  function preparer(html, cfg) {
    const tete = `<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;800&display=swap" rel="stylesheet">` +
      (cfg.police ? `<link href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap" rel="stylesheet">` : "") +
      `<style id="qz-style">${CSS}</style>`;
    const fin = `<script>(${pont.toString()})(${enJSON(cfg)});<\/script>`;
    // Placé avant les scripts du quiz : ils ne peuvent plus surveiller les sorties de la page (plus de compteur ni d'alerte)
    const sansSorties = `<script>(function(){var B={blur:1,visibilitychange:1,pagehide:1};[window,document].forEach(function(o){var a=o.addEventListener;o.addEventListener=function(t){if(B[t])return;return a.apply(this,arguments);};});})();<\/script>`;
    let s = String(html);
    s = /<head(\s[^>]*)?>/i.test(s) ? s.replace(/<head(\s[^>]*)?>/i, m => m + sansSorties) : sansSorties + s;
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
