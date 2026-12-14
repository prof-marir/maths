/* Tableau de bord prof : onglet « 💬 Messagerie ».
   Modération à gérer (messages retenus par le bot, signalements des élèves), discussion de chaque classe
   (ouvrir / suspendre / fermer), messages privés avec chaque élève, suspension, règlement (nouvelle version = nouvelle signature).
   Les messages de plus de 90 jours sont supprimés à l'ouverture du tableau de bord. */
(function () {
  "use strict";
  const PROF = "M. Marir", JOURS = 90;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ms = t => (t && t.toMillis ? t.toMillis() : 0);
  const quand = t => { const m = ms(t); if (!m) return "à l'instant"; const d = new Date(m);
    return d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) + " à " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
  const ETATS = { ouvert: "🟢 Ouverte", suspendu: "⏸ Suspendue (lecture seule)", ferme: "🔒 Fermée (invisible)" };

  const css = `
  /* Fond « papier peint » et bulles façon WhatsApp */
  .mp-papier{background-color:#efeae2;background-image:radial-gradient(rgba(120,100,70,.07) 1.2px,transparent 1.3px),radial-gradient(rgba(120,100,70,.05) 1.2px,transparent 1.3px);background-size:22px 22px;background-position:0 0,11px 11px}
  .mp-fil{height:430px;overflow-y:auto;border-radius:12px;padding:14px 18px;display:flex;flex-direction:column;gap:4px;margin:10px 0}
  .mp-ligne{display:flex;align-items:flex-end;gap:6px;max-width:78%}
  .mp-ligne.prof{align-self:flex-end}
  .mp-ligne .av{width:26px;height:26px;font-size:.6rem;margin:0}
  .mp-b{position:relative;background:#fff;border-radius:10px;padding:6px 9px 4px;font-size:.92rem;box-shadow:0 1px .5px rgba(11,20,26,.13);min-width:90px;color:#111b21}
  .mp-b.prof{background:#d9fdd3}
  .mp-ligne:not(.prof) .mp-b{border-top-left-radius:0}
  .mp-ligne.prof .mp-b{border-top-right-radius:0}
  .mp-ligne:not(.prof) .mp-b::before{content:"";position:absolute;left:-7px;top:0;border:8px solid transparent;border-top-color:#fff;border-right-color:#fff;border-width:0 8px 10px 0}
  .mp-ligne.prof .mp-b::before{content:"";position:absolute;right:-7px;top:0;border-style:solid;border-color:#d9fdd3 transparent transparent #d9fdd3;border-width:0 0 10px 8px}
  .mp-ligne.suite .mp-b::before{display:none}
  .mp-ligne.suite .mp-b{border-radius:10px}
  .mp-ligne.suite .av{visibility:hidden}
  .mp-ligne:not(.suite){margin-top:8px}
  .mp-b.retenu{outline:2px dashed #f97316;background:#fff4e6}
  .mp-b.rejete,.mp-b.supprime{opacity:.6}
  .mp-b .m{font-size:.78rem;font-weight:700;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:1px}
  .mp-b .t{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.35}
  .mp-b .h{float:right;font-size:.68rem;color:#667781;margin:6px 0 -2px 12px;white-space:nowrap}
  .mp-b .h .vu{color:#53bdeb}
  .mp-jour{align-self:center;background:#fff;color:#54656f;font-size:.75rem;font-weight:600;padding:4px 12px;border-radius:8px;box-shadow:0 1px .5px rgba(11,20,26,.13);margin:10px 0 4px;text-transform:capitalize}
  .mp-vide{margin:auto;background:#fff9c4;color:#54656f;font-size:.85rem;padding:6px 14px;border-radius:8px;box-shadow:0 1px .5px rgba(11,20,26,.13)}
  /* Messages privés : liste des élèves à gauche, conversation à droite */
  .wa{display:grid;grid-template-columns:340px 1fr;height:600px;border:1px solid #e9edef;border-radius:14px;overflow:hidden;margin-top:10px;background:#fff}
  @media (max-width:900px){.wa{grid-template-columns:260px 1fr}}
  .wa-gauche{display:flex;flex-direction:column;border-right:1px solid #e9edef;min-height:0}
  .wa-cherche{padding:10px 12px 6px}
  .wa-cherche input{width:100%;box-sizing:border-box;border:none;background:#f0f2f5;border-radius:10px;padding:9px 14px;font:inherit;font-size:.9rem;outline:none}
  .wa-filtres{display:flex;gap:6px;padding:4px 12px 8px}
  .wa-filtres button{font:600 .8rem 'Poppins',system-ui,sans-serif;border:none;background:#f0f2f5;color:#54656f;border-radius:99px;padding:5px 12px;cursor:pointer}
  .wa-filtres button.choisi{background:#d9fdd3;color:#008069}
  .wa-liste{overflow-y:auto;flex:1}
  .wa-el{display:flex;gap:12px;align-items:center;padding:9px 14px;cursor:pointer;border-bottom:1px solid #f0f2f5}
  .wa-el:hover{background:#f5f6f6}
  .wa-el.choisi{background:#f0f2f5}
  .wa-el .txt{flex:1;min-width:0}
  .wa-el .l1,.wa-el .l2{display:flex;align-items:center;gap:8px}
  .wa-el .nom{flex:1;font-weight:700;color:#111b21;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .wa-el .nom small{font-weight:500;color:#8696a0;margin-left:4px}
  .wa-el .qd{font-size:.72rem;color:#667781}
  .wa-el.nl .qd{color:#25d366;font-weight:700}
  .wa-el .apercu{flex:1;font-size:.84rem;color:#667781;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .wa-el.nl .apercu{color:#111b21;font-weight:600}
  .wa-el .apercu .vu{color:#53bdeb}
  .wa-badge{background:#25d366;color:#fff;font-size:.72rem;font-weight:800;min-width:20px;height:20px;border-radius:10px;display:inline-grid;place-items:center;padding:0 6px;box-sizing:border-box}
  .wa-droite{display:flex;flex-direction:column;min-width:0;min-height:0}
  .wa-tete{display:flex;align-items:center;gap:12px;padding:8px 16px;background:#f0f2f5;border-bottom:1px solid #e9edef;min-height:46px}
  .wa-tete .txt{flex:1;min-width:0}
  .wa-tete .nom{font-weight:700;color:#111b21}
  .wa-tete .sous2{font-size:.78rem;color:#667781}
  .wa-tete .btn{padding:5px 10px;font-size:.8rem}
  .wa-droite .mp-fil{flex:1;height:auto;margin:0;border-radius:0}
  .wa-envoi{display:flex;gap:10px;align-items:flex-end;padding:10px 14px;background:#f0f2f5}
  .wa-envoi textarea{flex:1;font:inherit;font-size:.95rem;padding:10px 14px;border:none;border-radius:10px;min-height:22px;max-height:120px;resize:none;outline:none;background:#fff}
  .wa-go{width:44px;height:44px;border-radius:50%;border:none;background:#00a884;color:#fff;font-size:1.1rem;cursor:pointer;flex:none}
  .wa-go:disabled{opacity:.5}
  .wa-nonlus{font-size:.78rem;font-weight:700;color:#fff;background:#25d366;border-radius:99px;padding:2px 10px;margin-left:8px;vertical-align:middle}
  .wa-nonlus:empty{display:none}
  .mp-b button,.mp-mini{font:600 .75rem 'Poppins',system-ui,sans-serif;border:1px solid #cbd5e1;background:#fff;color:#1d1b33;border-radius:8px;padding:2px 8px;cursor:pointer}
  .mp-tag{font-size:.7rem;font-weight:700;border-radius:6px;padding:0 6px;background:#ffe8cc;color:#a64600}
  .mp-tag.gris{background:#e9ecef;color:#495057}
  #mpForum{margin-bottom:0;border-radius:12px 12px 0 0}
  .mp-envoi-classe{border-radius:0 0 12px 12px}
  .mp-envoi{display:flex;gap:10px;align-items:flex-end}
  .mp-envoi textarea{flex:1;font:inherit;font-size:.95rem;padding:9px 11px;border:2px solid var(--bord);border-radius:12px;min-height:56px;resize:vertical}
  .mp-etat{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .mp-etat .btn.choisi{background:var(--texte);color:#fff}
  .mp-liste{display:flex;gap:6px;flex-wrap:wrap;max-height:110px;overflow:auto}
  .mp-liste button{font:600 .82rem 'Poppins',system-ui,sans-serif;border:1px solid var(--bord);background:#fff;border-radius:99px;padding:4px 10px;cursor:pointer}
  .mp-liste button.choisi{background:var(--violet-l);border-color:var(--violet);color:var(--violet)}
  .mp-liste button .pt{display:inline-block;width:8px;height:8px;border-radius:50%;background:#e03131;margin-left:5px}
  .mp-modo td{vertical-align:top}
  .mp-modo .t{white-space:pre-wrap;overflow-wrap:anywhere;max-width:380px}
  .mp-actions{display:flex;gap:6px;flex-wrap:wrap}
  .mp-actions .btn{padding:5px 10px;font-size:.82rem}
  .btn.rouge{border-color:#e03131;color:#e03131}.btn.vert{border-color:#2f9e44;color:#2f9e44}
  .mp-regl>summary{display:flex;align-items:center;gap:12px;flex-wrap:wrap;cursor:pointer;list-style:none;user-select:none}
  .mp-regl>summary::-webkit-details-marker{display:none}
  .mp-regl>summary h2{margin:0;flex:1}
  .mp-regl>summary h2::before{content:"▸";display:inline-block;margin-right:8px;color:#7048e8;transition:transform .15s}
  .mp-regl[open]>summary h2::before{transform:rotate(90deg)}
  .mp-regl[open]>summary{margin-bottom:10px}
  .mp-regl-resume{font-size:.85rem;color:var(--doux)}
  .mp-regl-voir{display:inline-flex;align-items:center;min-height:32px;padding:4px 14px;border-radius:99px;border:2px solid #7048e8;color:#5b3fd6;font-weight:600;font-size:.8rem}
  .mp-regl .mp-regl-voir .ouvert,.mp-regl[open] .mp-regl-voir .ferme{display:none}.mp-regl[open] .mp-regl-voir .ouvert{display:inline}
  #mpRegl{width:100%;min-height:260px;font:inherit;font-size:.9rem;padding:10px;border:2px solid var(--bord);border-radius:12px}`;

  let db, F, forum = [], prives = [], fils = {}, sign = [], forums = {}, config = null, refus = false;
  const dejaLu = {};
  let classe = "", eleveChoisi = "", premier = true, avant = 0, filtreWa = "tous";
  // Pastilles rondes (2 lettres du prénom) fournies par le tableau de bord
  const av = (e, o) => (window.Avatars ? Avatars.avatar(e, o) : "");
  const couleur = id => (window.Avatars ? Avatars.teinte(id) : "#555");
  const heure = t => { const m = ms(t); return (m ? new Date(m) : new Date()).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
  const jourDe = t => { const m = ms(t) || Date.now(), d = new Date(m), a = new Date(); a.setHours(0, 0, 0, 0);
    const n = Math.round((a - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    return n === 0 ? "aujourd'hui" : n === 1 ? "hier" : n < 7 ? d.toLocaleDateString("fr-FR", { weekday: "long" }) : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: n > 300 ? "numeric" : undefined }); };
  const court = t => { const m = ms(t) || Date.now(), d = new Date(m), j = jourDe(t);
    return j === "aujourd'hui" ? heure(t) : j === "hier" ? "Hier" : Date.now() - m < 7 * 864e5 ? d.toLocaleDateString("fr-FR", { weekday: "short" }) : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }); };
  const coches = (t, uid) => { const f = fils[uid] || {}; const lu = ms(f.luEleve) && ms(f.luEleve) >= (ms(t) || Infinity);
    return `<span class="${lu ? "vu" : ""}" title="${lu ? "Lu par l'élève" : "Envoyé"}">✓✓</span>`; };
  // Fil de bulles : séparateurs de jour, bulles groupées quand le même auteur enchaîne
  function bulles(l, o) {
    let jour = "", qui = "";
    return l.map(m => {
      const j = jourDe(m.date), sep = j !== jour ? `<div class="mp-jour">${j}</div>` : "";
      if (sep) qui = ""; jour = j;
      const k = o.auteur(m), suite = k === qui; qui = k;
      return sep + `<div class="mp-ligne ${o.prof(m) ? "prof" : ""} ${suite ? "suite" : ""}">${o.avatar ? o.avatar(m) : ""}<div class="mp-b ${o.prof(m) ? "prof" : ""} ${m.statut || ""}">${o.tete ? o.tete(m, suite) : ""}<div class="t">${o.texte(m)}<span class="h">${heure(m.date)}${o.prof(m) && o.coches ? " " + o.coches(m) : ""}</span></div></div></div>`;
    }).join("");
  }
  const eleves = () => (window.TDB ? TDB.eleves() : []);
  const parUid = uid => eleves().find(e => e.uid === uid);

  function demarrer() {
    db = TDB.db; F = window.FB;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    $("vueMessagerie").innerHTML = `
      <div class="carte cache" id="mpRegles"><h2>⚙️ Une étape pour activer la messagerie</h2>
        <p class="sous">Les règles de sécurité de la base doivent être mises à jour (elles contiennent le bot modérateur). Dans la console Firebase : <b>Firestore Database → Règles</b>, remplace tout le texte par celui-ci, puis clique sur <b>Publier</b>. Recharge ensuite cette page.</p>
        <pre class="regles" id="mpTexteRegles"></pre><div class="barre"><button class="btn plein" type="button" id="mpCopier">Copier les règles</button></div></div>
      <div class="carte"><h2>⚠️ Modération à gérer</h2><p class="sous">Messages retenus par le bot (la classe ne les voit pas) et messages signalés par les élèves.</p><div id="mpModo"></div></div>
      <div class="carte"><h2>🗨️ Messages privés <span class="wa-nonlus" id="mpNonLus"></span></h2>
        <p class="sous" style="margin:0">Chaque élève ne peut écrire qu'à toi : ils ne peuvent pas s'écrire entre eux.</p>
        <div class="wa">
          <div class="wa-gauche">
            <div class="wa-cherche"><input type="search" id="mpCherche" placeholder="🔍 Rechercher un élève" autocomplete="off"></div>
            <div class="wa-filtres" id="mpFiltres"><button type="button" data-filtre="tous" class="choisi">Tous</button><button type="button" data-filtre="nonlus">Non lus</button><button type="button" data-filtre="conv">Conversations</button></div>
            <div class="wa-liste" id="mpEleves"></div>
          </div>
          <div class="wa-droite">
            <div class="wa-tete" id="mpEleveInfo"></div>
            <div class="mp-fil mp-papier" id="mpPrive"></div>
            <div class="wa-envoi"><textarea id="mpTextePrive" rows="1" maxlength="1000" placeholder="Écrire un message (Entrée pour envoyer)"></textarea><button class="wa-go" type="button" id="mpEnvoyerPrive" title="Envoyer">➤</button></div>
          </div>
        </div>
      </div>
      <div class="carte"><h2>👥 Discussion de classe</h2>
          <div class="barre" style="margin:6px 0 0"><label for="mpClasse" style="margin:0">Classe</label><select id="mpClasse"></select></div>
          <div class="mp-etat" id="mpEtat"></div>
          <div class="mp-fil mp-papier" id="mpForum"></div>
          <div class="wa-envoi mp-envoi-classe"><textarea id="mpTexteClasse" rows="1" maxlength="1000" placeholder="Écrire à toute la classe, signé ${PROF} (Entrée pour envoyer)"></textarea><button class="wa-go" type="button" id="mpEnvoyerClasse" title="Envoyer à la classe">➤</button></div>
      </div>
      <details class="carte mp-regl" id="mpReglBloc"><summary><h2>📜 Règlement de la messagerie</h2><span class="mp-regl-resume" id="mpReglResume"></span><span class="mp-regl-voir"><span class="ferme">Afficher</span><span class="ouvert">Masquer</span></span></summary><div id="mpSignatures" class="sous"></div>
        <p class="sous">Un article par ligne : <b>Titre | texte</b>. Publier une nouvelle version oblige chaque élève à le relire et à le signer à nouveau.</p>
        <textarea id="mpRegl"></textarea><div class="barre" style="margin-top:10px"><button class="btn violet" type="button" id="mpPublier">Publier cette version (nouvelle signature)</button><span class="doux" id="mpInfoRegl"></span></div></details>`;
    // Règlement replié ou déplié, comme le prof l'a laissé la dernière fois
    $("mpReglBloc").open = localStorage.getItem("mp-regl-ouvert") === "1";
    $("mpReglBloc").ontoggle = () => localStorage.setItem("mp-regl-ouvert", $("mpReglBloc").open ? "1" : "0");
    $("mpCopier").onclick = () => navigator.clipboard.writeText($("mpTexteRegles").textContent).then(() => ($("mpCopier").textContent = "✓ Copié"));
    $("mpClasse").onchange = () => { classe = $("mpClasse").value; dessinerForum(); };
    $("mpEnvoyerClasse").onclick = envoyerClasse;
    $("mpEnvoyerPrive").onclick = envoyerPrive;
    $("mpPublier").onclick = publierReglement;
    $("vueMessagerie").addEventListener("click", actions);
    $("mpEleves").addEventListener("click", ev => { const b = ev.target.closest("[data-uid]"); if (!b) return; eleveChoisi = b.dataset.uid; dessinerPrive(true); $("mpTextePrive").focus(); });
    $("mpCherche").addEventListener("input", dessinerEleves);
    $("mpFiltres").addEventListener("click", ev => { const b = ev.target.closest("[data-filtre]"); if (!b) return; filtreWa = b.dataset.filtre;
      $("mpFiltres").querySelectorAll("button").forEach(x => x.classList.toggle("choisi", x === b)); dessinerEleves(); });
    // Même zone d'écriture (style WhatsApp) pour les messages privés et la discussion de classe
    [["mpTextePrive", envoyerPrive], ["mpTexteClasse", envoyerClasse]].forEach(([id, envoi]) => {
      const ta = $(id);
      ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 120) + "px"; });
      ta.addEventListener("keydown", ev => { if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); envoi(); } });
    });

    const erreur = e => {
      console.warn("Messagerie :", e);
      if (e && e.code === "permission-denied" && !refus) { refus = true; $("mpTexteRegles").textContent = TDB.regles(); $("mpRegles").classList.remove("cache"); }
    };
    F.onSnapshot(F.collection(db, "forum"), s => { forum = s.docs.map(d => Object.assign({ _id: d.id }, d.data())); tout(); }, erreur);
    F.onSnapshot(F.collection(db, "prives"), s => { prives = s.docs.map(d => Object.assign({ _id: d.id }, d.data())); dessinerPrive(); dessinerEleves(); }, erreur);
    F.onSnapshot(F.collection(db, "fils"), s => { fils = {}; s.forEach(d => (fils[d.id] = d.data({ serverTimestamps: "estimate" }))); dessinerPrive(); compter(); }, erreur);
    F.onSnapshot(F.collection(db, "signalements"), s => { sign = s.docs.map(d => Object.assign({ _id: d.id }, d.data())); tout(); }, erreur);
    F.onSnapshot(F.collection(db, "forums"), s => { forums = {}; s.forEach(d => (forums[d.id] = d.data())); dessinerForum(); }, erreur);
    F.onSnapshot(F.doc(db, "config", "messagerie"), async s => {
      if (!s.exists()) {                                // premier lancement : règlement par défaut, version 1
        try { await F.setDoc(F.doc(db, "config", "messagerie"), { version: 1, articles: Moderation.REGLEMENT.map(([t, x]) => ({ t, x })), maj: F.serverTimestamp() }); } catch (e) { erreur(e); }
        return;
      }
      const neuf = !config; config = s.data();
      if (neuf || !$("mpRegl").dataset.modifie) $("mpRegl").value = (config.articles || []).map(a => a.t + " | " + a.x).join("\n");
      dessinerSignatures();
    }, erreur);
    $("mpRegl").oninput = () => ($("mpRegl").dataset.modifie = "1");
    document.addEventListener("tdb:eleves", () => { majClasses(); dessinerPrive(); dessinerSignatures(); dessinerModo(); });
    majClasses(); nettoyer();
    if (new URLSearchParams(location.search).get("onglet") === "messagerie") document.querySelector('[data-onglet="messagerie"]').click();
  }

  /* ---------- Compteur, alerte dans « Suivi des élèves », son ---------- */
  const retenus = () => forum.filter(m => m.statut === "retenu");
  const groupesSign = () => { const g = {}; sign.forEach(x => (g[x.msg] = g[x.msg] || []).push(x)); return g; };
  const nonLus = () => Object.entries(fils).filter(([, f]) => ms(f.dernierEleve) > ms(f.luProf));
  function compter() {
    const a = retenus().length, b = Object.keys(groupesSign()).length, c = nonLus().length, n = a + b + c;
    $("msgCompteur").textContent = n; $("msgCompteur").classList.toggle("cache", !n);
    document.title = (n ? `(${n}) ` : "") + "Tableau de bord prof";
    const al = $("alerteModo");
    if (al) {
      al.classList.toggle("cache", !n);
      al.innerHTML = n ? `<b>💬 Messagerie :</b> ${[a && `${a} message${a > 1 ? "s" : ""} retenu${a > 1 ? "s" : ""} par le bot`, b && `${b} message${b > 1 ? "s" : ""} signalé${b > 1 ? "s" : ""}`, c && `${c} élève${c > 1 ? "s" : ""} t'${c > 1 ? "ont" : "a"} écrit`].filter(Boolean).join(" · ")}
        <button class="btn" type="button" onclick="document.querySelector('[data-onglet=messagerie]').click()">Voir ➜</button>` : "";
    }
    if (!premier && n > avant) bip();
    premier = false; avant = n;
  }
  function bip() {
    try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain();
      o.frequency.value = 880; g.gain.value = .08; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + .18); } catch (e) {}
  }
  function tout() { dessinerModo(); dessinerForum(); compter(); }

  /* ---------- Modération ---------- */
  function dessinerModo() {
    if (!$("mpModo")) return;
    const lignes = [];
    retenus().sort((a, b) => ms(a.date) - ms(b.date)).forEach(m => {
      const e = parUid(m.auteur) || {};
      lignes.push(`<tr><td>${av(e.id ? e : { id: m.auteurId })}<b>${esc(m.auteurId)}</b>${e.suspendu ? ` <span class="mp-tag">suspendu</span>` : ""}<div class="doux">${esc(m.classe)}</div></td><td>${quand(m.date)}</td>
        <td><span class="mp-tag">🤖 retenu par le bot</span><div class="t">${esc(m.texte)}</div></td>
        <td><div class="mp-actions"><button class="btn vert" data-act="publier" data-id="${m._id}">✅ Publier quand même</button><button class="btn rouge" data-act="rejeter" data-id="${m._id}">🗑 Supprimer</button>${boutonSusp(m.auteur)}</div></td></tr>`);
    });
    Object.entries(groupesSign()).forEach(([id, l]) => {
      const m = forum.find(x => x._id === id);
      if (!m) return;
      lignes.push(`<tr><td>${m.auteur !== "prof" ? av(parUid(m.auteur) || { id: m.auteurId }) : ""}<b>${esc(m.auteurId)}</b><div class="doux">${esc(m.classe)}</div></td><td>${quand(m.date)}</td>
        <td><span class="mp-tag">⚑ signalé par ${l.map(x => esc(x.parId)).join(", ")}</span> <span class="doux">${quand(l[0].date)}</span><div class="t">${esc(m.texte) || `<i class="doux">(déjà supprimé)</i>`}</div></td>
        <td><div class="mp-actions">${m.statut === "visible" ? `<button class="btn rouge" data-act="supprimer" data-id="${id}">🗑 Supprimer le message</button>` : ""}<button class="btn" data-act="ignorer" data-id="${id}">👍 Laisser (ignorer)</button>${m.auteur !== "prof" ? boutonSusp(m.auteur) : ""}</div></td></tr>`);
    });
    const susp = eleves().filter(e => e.suspendu);
    $("mpModo").innerHTML = (lignes.length ? `<div style="overflow:auto"><table class="mp-modo"><thead><tr><th>Élève</th><th>Date et heure</th><th>Message</th><th>Décision</th></tr></thead><tbody>${lignes.join("")}</tbody></table></div>`
      : `<p class="ok" style="margin:0">✔ Rien à modérer pour le moment.</p>`)
      + (susp.length ? `<p style="margin:14px 0 0"><b>Élèves suspendus de la discussion :</b> ${susp.map(e => `${av(e, { sansPoint: true })}${esc(e.id)} <button class="mp-mini" data-act="lever" data-uid="${e.uid}">Lever</button>`).join(" · ")}</p>` : "");
  }
  const boutonSusp = uid => { const e = parUid(uid); if (!e) return "";
    return e.suspendu ? `<button class="btn" data-act="lever" data-uid="${uid}">Lever la suspension</button>` : `<button class="btn" data-act="suspendre" data-uid="${uid}">⛔ Suspendre l'élève</button>`; };

  async function actions(ev) {
    const b = ev.target.closest("[data-act]"); if (!b) return;
    const id = b.dataset.id, uid = b.dataset.uid, m = forum.find(x => x._id === id);
    b.disabled = true;
    try {
      switch (b.dataset.act) {
        case "publier":
          await F.updateDoc(F.doc(db, "forum", id), { statut: "visible" });
          await F.setDoc(F.doc(db, "forums", m.classe), { dernier: F.serverTimestamp() }, { merge: true }); break;
        case "rejeter": await F.updateDoc(F.doc(db, "forum", id), { statut: "rejete" }); break;   // l'auteur voit « refusé », la classe ne voit rien
        case "supprimer":
          if (!confirm("Supprimer ce message ? La classe verra « Message supprimé. »")) break;
          await F.updateDoc(F.doc(db, "forum", id), { statut: "supprime", texte: "" });
          await Promise.all(sign.filter(x => x.msg === id).map(x => F.deleteDoc(F.doc(db, "signalements", x._id)))); break;
        case "ignorer": await Promise.all(sign.filter(x => x.msg === id).map(x => F.deleteDoc(F.doc(db, "signalements", x._id)))); break;
        case "suspendre":
          if (!confirm(`Suspendre ${parUid(uid).id} de la discussion de classe ? Il ou elle pourra encore t'écrire en privé.`)) break;
          await F.updateDoc(F.doc(db, "eleves", uid), { suspendu: true }); break;
        case "lever": await F.updateDoc(F.doc(db, "eleves", uid), { suspendu: false }); break;
        case "etat": await F.setDoc(F.doc(db, "forums", classe), { etat: b.dataset.etat, majEtat: F.serverTimestamp() }, { merge: true }); break;
      }
    } catch (e) { console.warn(e); alert("Action impossible : " + (e.code || e.message)); }
    b.disabled = false;
  }

  /* ---------- Discussion de classe ---------- */
  function majClasses() {
    const cl = [...new Set(eleves().map(e => e.classe).filter(Boolean))].sort();
    const s = $("mpClasse"); if (!s) return;
    s.innerHTML = cl.map(c => `<option>${esc(c)}</option>`).join("");
    if (!cl.includes(classe)) classe = cl[0] || "";
    s.value = classe; dessinerForum();
  }
  function dessinerForum() {
    if (!$("mpForum")) return;
    const etat = (forums[classe] && forums[classe].etat) || "ouvert";
    $("mpEtat").innerHTML = classe ? `<span>État : <b>${ETATS[etat]}</b></span>
      <button class="btn ${etat === "ouvert" ? "choisi" : ""}" data-act="etat" data-etat="ouvert">🟢 Ouvrir</button>
      <button class="btn ${etat === "suspendu" ? "choisi" : ""}" data-act="etat" data-etat="suspendu" title="Les élèves lisent mais ne peuvent plus écrire">⏸ Suspendre</button>
      <button class="btn ${etat === "ferme" ? "choisi" : ""}" data-act="etat" data-etat="ferme" title="Discussion invisible pour les élèves (évaluation)">🔒 Fermer</button>` : `<span class="doux">Aucune classe.</span>`;
    const l = forum.filter(m => m.classe === classe).sort((a, b) => (ms(a.date) || Infinity) - (ms(b.date) || Infinity));
    const el = $("mpForum"), bas = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    const prof = m => m.auteur === "prof";
    el.innerHTML = l.length ? bulles(l, {
      prof, auteur: m => m.auteur,
      avatar: m => prof(m) ? "" : av(parUid(m.auteur) || { id: m.auteurId }, { sansPoint: true }),
      tete: (m, suite) => {
        const tag = { retenu: `<span class="mp-tag">🤖 retenu</span>`, rejete: `<span class="mp-tag gris">refusé</span>`, supprime: `<span class="mp-tag gris">supprimé</span>` }[m.statut] || "";
        const n = sign.filter(x => x.msg === m._id).length;
        const boutons = (m.statut === "visible" ? `<button data-act="supprimer" data-id="${m._id}" title="Supprimer ce message">🗑</button>` : "")
          + (m.statut === "retenu" ? `<button data-act="publier" data-id="${m._id}">Publier</button><button data-act="rejeter" data-id="${m._id}">Supprimer</button>` : "");
        return `<div class="m">${suite ? "" : `<b style="color:${prof(m) ? "#008069" : couleur(m.auteurId)}">${esc(prof(m) ? PROF : m.auteurId)}</b>`}${tag}${n ? `<span class="mp-tag">⚑ ${n}</span>` : ""}${boutons}</div>`;
      },
      texte: m => esc(m.texte) || "<i>Message supprimé.</i>"
    }) : `<p class="mp-vide">Aucun message dans cette classe.</p>`;
    if (bas) el.scrollTop = el.scrollHeight;
  }
  async function envoyerClasse() {
    const t = $("mpTexteClasse").value.trim(); if (!t || !classe) return;
    $("mpEnvoyerClasse").disabled = true;
    try {
      await F.addDoc(F.collection(db, "forum"), { classe, auteur: "prof", auteurId: PROF, texte: t, date: F.serverTimestamp(), statut: "visible" });
      await F.setDoc(F.doc(db, "forums", classe), { dernier: F.serverTimestamp() }, { merge: true });
      $("mpTexteClasse").value = ""; $("mpTexteClasse").style.height = "auto";
    } catch (e) { alert("Envoi impossible : " + (e.code || e.message)); }
    $("mpEnvoyerClasse").disabled = false;
  }

  /* ---------- Messages privés ---------- */
  function dessinerEleves() {
    if (!$("mpEleves")) return;
    const dernier = {}, nonLusDe = {};
    prives.forEach(m => { if (!dernier[m.eleve] || (ms(m.date) || Infinity) >= (ms(dernier[m.eleve].date) || Infinity)) dernier[m.eleve] = m; });
    prives.forEach(m => { if (m.de === "eleve" && (ms(m.date) || Infinity) > ms((fils[m.eleve] || {}).luProf)) nonLusDe[m.eleve] = (nonLusDe[m.eleve] || 0) + 1; });
    const tous = eleves().filter(e => e.actif !== false).map(e => ({ e, f: fils[e.uid] || {}, d: dernier[e.uid] }))
      .sort((a, b) => (a.d ? ms(a.d.date) || Infinity : 0) < (b.d ? ms(b.d.date) || Infinity : 0) ? 1 : (a.d ? ms(a.d.date) || Infinity : 0) > (b.d ? ms(b.d.date) || Infinity : 0) ? -1
        : String(a.e.id).localeCompare(String(b.e.id), "fr", { numeric: true }));
    const nonLu = x => ms(x.f.dernierEleve) > ms(x.f.luProf);
    if (eleveChoisi && !tous.some(x => x.e.uid === eleveChoisi)) eleveChoisi = "";
    const q = ($("mpCherche").value || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const l = tous.filter(x => (!q || String(x.e.id).toLowerCase().includes(q) || String(x.e.classe || "").toLowerCase().includes(q))
      && (filtreWa !== "nonlus" || nonLu(x)) && (filtreWa !== "conv" || x.d));
    const liste = $("mpEleves"), haut = liste.scrollTop;
    liste.innerHTML = l.map(x => {
      const { e, d } = x, n = nonLu(x) ? nonLusDe[e.uid] || 1 : 0;
      const apercu = d ? (d.de === "prof" ? coches(d.date, e.uid) + " " : "") + esc(String(d.texte || "").replace(/\s+/g, " ")) : `<i>Pas encore de message</i>`;
      return `<div class="wa-el ${e.uid === eleveChoisi ? "choisi" : ""} ${n ? "nl" : ""}" data-uid="${e.uid}" role="button" tabindex="0">${av(e, { grand: true })}
        <div class="txt"><div class="l1"><span class="nom">${esc(e.id)}<small>${esc(e.classe || "")}</small></span><span class="qd">${d ? court(d.date) : ""}</span></div>
        <div class="l2"><span class="apercu">${apercu}</span>${n ? `<span class="wa-badge">${n}</span>` : ""}${e.suspendu ? `<span title="Suspendu de la discussion de classe">⛔</span>` : ""}</div></div></div>`;
    }).join("") || `<p class="doux" style="padding:14px;margin:0">${q ? "Aucun élève trouvé." : filtreWa === "nonlus" ? "Aucun message non lu 🎉" : "Aucun élève."}</p>`;
    liste.scrollTop = haut;
    const k = tous.filter(nonLu).length;
    $("mpNonLus").textContent = k ? `${k} non lu${k > 1 ? "s" : ""}` : "";
  }
  function dessinerPrive(lire) {
    if (!$("mpPrive")) return;
    const e = parUid(eleveChoisi);
    const signe = e && e.reglement && config && e.reglement.v === config.version;
    const enL = e && window.Avatars && Avatars.enLigne(e);
    $("mpEleveInfo").innerHTML = e ? `${av(e, { grand: true })}<div class="txt"><div class="nom">${esc(e.id)} <span class="doux" style="font-weight:500">· ${esc(e.classe)}</span></div>
      <div class="sous2">${enL ? `<b style="color:#25d366">en ligne</b>` : ms(e.vu) ? `vu ${quand(e.vu)}` : "jamais connecté"} · règlement ${signe ? `<span class="ok">signé le ${quand(e.reglement.le)}</span>` : `<span class="faible">non signé</span>`}${e.retenus ? ` · messages retenus : ${e.retenus}` : ""}</div></div>
      ${boutonSusp(e.uid)}` : `<span class="doux">Messages privés</span>`;
    $("mpTextePrive").disabled = $("mpEnvoyerPrive").disabled = !e;
    const l = prives.filter(m => m.eleve === eleveChoisi).sort((a, b) => (ms(a.date) || Infinity) - (ms(b.date) || Infinity));
    const el = $("mpPrive");
    el.innerHTML = l.length ? bulles(l, { prof: m => m.de === "prof", auteur: m => m.de, coches: m => coches(m.date, eleveChoisi), texte: m => esc(m.texte) })
      : `<p class="mp-vide">${e ? `Aucun message avec ${esc(e.id)}. Écris-lui le premier !` : "💬 Choisis un élève dans la liste pour lire ses messages ou lui écrire."}</p>`;
    el.scrollTop = el.scrollHeight;
    dessinerEleves();
    const f = fils[eleveChoisi];
    const vu = !$("vueMessagerie").classList.contains("cache");
    if (eleveChoisi && f && ms(f.dernierEleve) > ms(f.luProf) && (lire || vu) && Date.now() - (dejaLu[eleveChoisi] || 0) > 3000 && (dejaLu[eleveChoisi] = Date.now()))
      F.setDoc(F.doc(db, "fils", eleveChoisi), { luProf: F.serverTimestamp() }, { merge: true }).catch(() => {});
  }
  async function envoyerPrive() {
    const t = $("mpTextePrive").value.trim(), e = parUid(eleveChoisi); if (!t || !e) return;
    $("mpEnvoyerPrive").disabled = true;
    try {
      await F.addDoc(F.collection(db, "prives"), { eleve: e.uid, eleveId: e.id, classe: e.classe || "", de: "prof", texte: t, date: F.serverTimestamp() });
      await F.setDoc(F.doc(db, "fils", e.uid), { dernierProf: F.serverTimestamp(), luProf: F.serverTimestamp() }, { merge: true });
      $("mpTextePrive").value = ""; $("mpTextePrive").style.height = "auto";
    } catch (x) { alert("Envoi impossible : " + (x.code || x.message)); }
    $("mpEnvoyerPrive").disabled = false;
  }

  /* ---------- Règlement ---------- */
  function dessinerSignatures() {
    if (!$("mpSignatures") || !config) return;
    const l = eleves().filter(e => e.actif !== false), ok = l.filter(e => e.reglement && e.reglement.v === config.version);
    const pas = l.filter(e => !ok.includes(e));
    $("mpSignatures").innerHTML = `Version <b>${config.version}</b>${config.maj ? ` publiée le ${quand(config.maj)}` : ""} · signée par <b>${ok.length}/${l.length}</b> élève${l.length > 1 ? "s" : ""}`
      + (pas.length ? `<br>Pas encore signé : ${pas.map(e => esc(e.id)).join(", ")}` : "");
    if ($("mpReglResume")) $("mpReglResume").innerHTML = `Version ${config.version} · signée par <b>${ok.length}/${l.length}</b>`;
  }
  async function publierReglement() {
    const articles = $("mpRegl").value.split("\n").map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf("|"); return i < 0 ? { t: l, x: "" } : { t: l.slice(0, i).trim(), x: l.slice(i + 1).trim() }; });
    if (!articles.length) return;
    if (!confirm("Publier cette version ? Tous les élèves devront relire et signer le règlement avant d'utiliser la messagerie.")) return;
    try {
      await F.setDoc(F.doc(db, "config", "messagerie"), { version: (config ? config.version : 0) + 1, articles, maj: F.serverTimestamp() });
      delete $("mpRegl").dataset.modifie; $("mpInfoRegl").textContent = "✔ Nouvelle version publiée.";
    } catch (e) { alert("Publication impossible : " + (e.code || e.message)); }
  }

  /* ---------- Suppression automatique après 90 jours (une fois par jour, à l'ouverture du tableau de bord) ---------- */
  async function nettoyer() {
    const cle = "messagerie-nettoyage", jour = new Date().toDateString();
    if (localStorage.getItem(cle) === jour) return;
    const limite = F.Timestamp.fromMillis(Date.now() - JOURS * 86400e3);
    try {
      for (const c of ["forum", "prives", "signalements"]) {
        const s = await F.getDocs(F.query(F.collection(db, c), F.where("date", "<", limite)));
        await Promise.all(s.docs.map(d => F.deleteDoc(d.ref)));
      }
      localStorage.setItem(cle, jour);
    } catch (e) { console.warn("Messagerie : nettoyage impossible", e); }
  }

  if (window.TDB) demarrer(); else document.addEventListener("tdb:pret", demarrer, { once: true });
})();
