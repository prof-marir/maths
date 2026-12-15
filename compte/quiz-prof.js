/* Tableau de bord prof : onglets « 📝 Quiz notés » et « 📋 Évaluations » (même fonctionnement, même code).
   - Importer les quiz (fichiers HTML de l'enseignant) : ils sont rangés dans la base, jamais sur le site public.
   - Ouvrir un quiz pour une classe le jour de l'évaluation, le fermer ensuite (fermé = invisible pour les élèves).
   - Aperçu : le quiz exactement comme le verront les élèves (même présentation pour tous les quiz).
   - Notes : par quiz et par élève (seul ou en groupe), sorties de la page, quiz recommencé ; export tableur ;
     « Repasser » efface la note d'un élève pour qu'il puisse refaire le quiz.
   - Cartes (« Maths 3PM », « Sciences 3PM »…) : les quiz sont rangés par carte ; l'enseignant en ajoute, renomme, supprime.
     Liste des cartes : config/quiz { dossiers: [{ id, nom }] }. Chaque quiz porte l'id de sa carte (champ dossier).
   - Évaluations : rangées avec les quiz (mêmes collections, mêmes règles de sécurité), repérées par genre: "eval"
     et un identifiant qui commence par « eval-- » ; leurs cartes sont dans config/evaluations. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const virgule = n => (n === undefined || n === null || n === "") ? "" : String(n).replace(".", ",");
  const ms = t => (t && t.toMillis ? t.toMillis() : 0);
  const quand = t => { const m = ms(t); if (!m) return "—"; const d = new Date(m);
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
  const coul = n => n >= 14 ? "bon" : n >= 10 ? "moyen" : "faible";
  const MAX = 15000000;                                 // garde-fou : un quiz de plus de 15 Mo est refusé (les gros quiz sont découpés)

  const COULEURS = ["#1c7ed6", "#2f9e44", "#e8590c", "#7048e8", "#d6336c", "#0c8599", "#f08c00", "#5c7cfa"];
  let cssPose = false;
  const instances = [];

  function onglet(G) {
  const P = G.p;                                        // préfixe des identifiants de la page (qp, ev)
  const $ = id => document.getElementById(id.replace(/^qp/, P));
  const M = G.mots;
  let db, quiz = [], notes = [], encours = [], choisi = "", refus = false, cartes = null, migre = false, classeRecap = localStorage.getItem(P + "-recap") || "";
  let carte = localStorage.getItem(P + "-carte") || "";
  const CARTES_DEPART = G.cartes;
  const aMoi = qid => G.genre === "eval" ? String(qid).startsWith("eval--") : !String(qid).startsWith("eval--");
  const carteDe = q => q.dossier || (cartes && cartes[0] ? cartes[0].id : "");
  const nomCarte = id => { const c = (cartes || []).find(x => x.id === id); return c ? c.nom : ""; };

  const css = cssPose ? "" : `
  .qp-liste{display:flex;flex-direction:column;gap:10px}
  .qp-quiz{display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:#fff;border:2px solid var(--bord);border-radius:16px;padding:12px 16px}
  .qp-quiz.on{border-color:#2f9e44;background:#f4fcf5}
  .qp-quiz.choisi{box-shadow:0 0 0 3px #ece6ff;border-color:var(--violet)}
  .qp-quiz h3{flex:1;min-width:220px;margin:0;font-size:1rem}
  .qp-quiz h3 small{display:block;font-weight:400;color:var(--doux);font-size:.85rem}
  .qp-quiz .btn{padding:7px 12px;font-size:.88rem}
  .qp-quiz select{padding:7px 10px;font-size:.88rem}
  .qp-etat{font-size:.85rem;font-weight:600;padding:4px 10px;border-radius:99px;white-space:nowrap}
  .qp-etat.on{background:#d3f9d8;color:#2b8a3e}.qp-etat.off{background:#f1f3f5;color:#868e96}
  .qp-depot{border:2px dashed var(--violet);border-radius:16px;padding:18px;text-align:center;background:#faf8ff}
  .qp-depot input{display:none}
  .qp-journal{font-size:.88rem;margin-top:10px;line-height:1.6}
  #qpNotes table td{vertical-align:middle}
  .qp-moy{display:flex;gap:14px;flex-wrap:wrap;margin:10px 0 14px}
  .qp-moy div{background:#fff;border:1px solid var(--bord);border-radius:14px;padding:10px 16px;min-width:130px}
  .qp-moy b{display:block;font-size:1.4rem}
  .qp-cartes{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px}
  .qp-tuile{--c:#7048e8;position:relative;text-align:left;font:inherit;cursor:pointer;background:#fff;border:2px solid var(--bord);border-radius:18px;padding:16px 18px 14px;
    box-shadow:0 4px 0 color-mix(in srgb,var(--c) 18%,#fff);min-height:104px;display:flex;flex-direction:column;gap:4px;color:var(--texte)}
  .qp-tuile::before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:6px;border-radius:0 6px 6px 0;background:var(--c)}
  .qp-tuile b{font-size:1.12rem;color:var(--c)}
  .qp-tuile span{font-size:.86rem;color:var(--doux)}
  .qp-tuile .ouv{color:#2b8a3e;font-weight:600}
  .qp-tuile.actif{border-color:var(--c);background:color-mix(in srgb,var(--c) 8%,#fff);box-shadow:0 0 0 3px color-mix(in srgb,var(--c) 25%,transparent)}
  .qp-tuile.ajout{border-style:dashed;align-items:center;justify-content:center;color:var(--doux);font-weight:600;box-shadow:none}
  .qp-tuile.ajout::before{display:none}
  .qp-quiz input[type=time]{padding:6px 8px;font:inherit;font-size:.88rem;border:2px solid var(--bord);border-radius:10px}
  .qp-quiz .qp-heure{font-size:.82rem;color:var(--doux);display:inline-flex;align-items:center;gap:6px}
  .qp-etat.corr{background:#fff3bf;color:#8a5a00}
  .qp-direct{display:inline-block;font-size:.85rem;font-weight:600;padding:3px 10px;border-radius:99px}
  .qp-direct.en{background:#fff4e6;color:#d9480f}.qp-direct.pause{background:#f1f3f5;color:#868e96}
  .qp-barre{display:inline-block;width:70px;height:8px;border-radius:99px;background:#f1f3f5;vertical-align:middle;margin-left:6px;overflow:hidden}
  .qp-barre i{display:block;height:100%;background:#f08c00}
  .qp-recap td,.qp-recap th{text-align:center;white-space:nowrap}
  .qp-recap td:first-child,.qp-recap th:first-child{text-align:left;position:sticky;left:0;background:#fff}
  .qp-apercu-fermer{position:fixed;bottom:16px;right:16px;box-shadow:0 6px 20px rgba(0,0,0,.25);z-index:2147483601;font:700 .95rem 'Poppins',system-ui,sans-serif;border:0;border-radius:12px;padding:10px 16px;background:#1d1b33;color:#fff;cursor:pointer}
  ${window.QuizMoteur ? QuizMoteur.CSS_CADRE : ""}`;

  function demarrer() {
    db = TDB.db;
    if (css) { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); cssPose = true; }
    // Onglet
    const nav = document.querySelector(".onglets");
    const b = document.createElement("button");
    b.type = "button"; b.dataset.onglet = G.onglet; b.innerHTML = G.nom;
    nav.insertBefore(b, nav.querySelector('[data-onglet="messagerie"]'));
    const sec = document.createElement("section");
    sec.dataset.vue = G.onglet; sec.className = "cache"; sec.id = G.vue;
    $("vueMessagerie").before(sec);
    b.onclick = () => {
      document.querySelectorAll("[data-onglet]").forEach(x => x.classList.toggle("actif", x === b));
      document.querySelectorAll("[data-vue]").forEach(x => x.classList.toggle("cache", x.dataset.vue !== G.onglet));
    };
    const st = document.createElement("style");
    st.textContent = `.onglets [data-onglet=${G.onglet}] { --c: ${G.c}; --l: ${G.l}; }`;
    document.head.appendChild(st);
    sec.innerHTML = `
      <div class="carte cache" id="qpRegles"><h2>Mise à jour des règles de sécurité</h2>
        <p class="sous">Les quiz notés ont besoin de nouvelles règles. Dans la console Firebase : <b>Firestore Database → Règles</b>, remplace tout le texte par celui-ci, puis clique sur <b>Publier</b>. Recharge ensuite cette page.</p>
        <pre class="regles" id="qpTexteRegles"></pre><div class="barre"><button class="btn plein" type="button" id="qpCopier">Copier les règles</button></div></div>
      <div class="carte">
        <h2>${G.icone} Mes ${M.des}</h2>
        <p class="sous">${M.Un} <b>${M.fermee} est invisible</b> pour les élèves (ni le titre, ni les ${M.questions}). Ouvre-l${M.e === "e" ? "a" : "e"} pour une classe le jour de l'évaluation, puis ferme-l${M.e === "e" ? "a" : "e"}. Tou${M.e === "e" ? "tes" : "s"} les ${M.des} s'affichent avec la même présentation : touche <b>👁 Aperçu</b> pour l${M.e === "e" ? "a" : "e"} voir comme un élève.</p>
        <div class="qp-cartes" id="qpCartes"><p class="doux">Chargement…</p></div>
      </div>
      <div class="carte" id="qpDossier">
        <div class="barre" style="justify-content:space-between"><h2 style="margin:0" id="qpTitreCarte"></h2>
          <div class="barre" style="margin:0"><button class="btn" type="button" id="qpRenommer">✏️ Renommer la carte</button><button class="btn" type="button" id="qpSupprCarte">🗑 Supprimer la carte</button></div></div>
        <div class="qp-liste" id="qpListe"></div>
      </div>
      <div class="carte" id="qpNotes"></div>
      <div class="carte" id="qpRecap"></div>
      <div class="carte">
        <h2>➕ Importer des ${M.des} dans « <span id="qpNomImport"></span> »</h2>
        <p class="sous">Choisis un ou plusieurs fichiers ${M.de} (.html), par exemple tous ceux d'un dossier. Ils sont rangés dans la carte choisie ci-dessus. ${M.Un} déjà importé${M.e} avec le même titre est remplacé${M.e} (ses notes sont gardées). Les ${M.des} importé${M.e}s sont fermé${M.e}s.</p>
        <label class="qp-depot"><input type="file" id="qpFichiers" accept=".html,.htm,text/html" multiple>
          <span class="btn violet" style="display:inline-block">📂 Choisir les fichiers ${M.de}</span>
          <div class="doux" style="margin-top:8px">Sur iPad : touche « Parcourir », ouvre le dossier puis « Sélectionner » pour en prendre plusieurs.</div></label>
        <div class="qp-journal" id="qpJournal"></div>
      </div>`.replace(/id="qp/g, 'id="' + P);
    if (G.genre === "eval") sec.querySelector("#" + P + "Regles").remove();   // la mise à jour des règles est proposée dans l'onglet Quiz
    if ($("qpCopier")) $("qpCopier").onclick = () => navigator.clipboard.writeText($("qpTexteRegles").textContent).then(() => ($("qpCopier").textContent = "✓ Copié"));
    $("qpFichiers").onchange = e => importer([...e.target.files]).then(() => { e.target.value = ""; });
    // Règles d'une version antérieure (sans les morceaux des gros quiz) : on propose tout de suite la mise à jour
    if (G.genre !== "eval") FB.getDoc(FB.doc(db, "quizContenu", "_sonde", "morceaux", "1")).catch(erreur);
    // Règles sans le suivi en direct ni les copies corrigées : on propose la mise à jour, sans bloquer le reste
    if (G.genre !== "eval") FB.getDoc(FB.doc(db, "encours", "_sonde")).catch(e => { if (e && e.code === "permission-denied" && $("qpRegles")) { $("qpTexteRegles").textContent = TDB.regles(); $("qpRegles").classList.remove("cache"); } });
    $("qpRenommer").onclick = renommerCarte;
    $("qpSupprCarte").onclick = supprimerCarte;
    FB.onSnapshot(FB.doc(db, "config", G.config), s => {
      if (!s.exists()) { FB.setDoc(FB.doc(db, "config", G.config), { dossiers: CARTES_DEPART }).catch(erreur); return; }
      cartes = (s.data().dossiers || []).filter(c => c && c.id);
      if (!cartes.some(c => c.id === carte)) carte = cartes[0] ? cartes[0].id : "";
      migrer(); tout();
    }, erreur);
    FB.onSnapshot(FB.collection(db, "quiz"), s => {
      quiz = s.docs.filter(d => aMoi(d.id)).map(d => Object.assign({ qid: d.id }, d.data())).sort((a, b) => String(a.titre).localeCompare(String(b.titre), "fr", { numeric: true }));
      if (choisi && !quiz.some(q => q.qid === choisi)) choisi = "";
      migrer(); tout();
    }, erreur);
    FB.onSnapshot(FB.collection(db, "notes"), s => {
      notes = s.docs.map(d => Object.assign({ nid: d.id }, d.data())).filter(n => aMoi(n.quiz));
      tout();
    }, erreur);
    // Suivi en direct (élèves en train de faire le quiz)
    FB.onSnapshot(FB.collection(db, "encours"), s => {
      encours = s.docs.map(d => Object.assign({ eid: d.id }, d.data())).filter(x => aMoi(x.quiz));
      dessinerListe(); dessinerNotes();
    }, e => console.warn("encours", e && e.code));
    // Fermeture automatique à l'heure choisie (+ 15 min pour les copies rendues juste à temps)
    setInterval(fermerExpires, 30000);
    setInterval(() => { if (encours.length) dessinerNotes(); }, 20000);
    document.addEventListener("tdb:eleves", tout);
    if (location.hash === "#" + G.onglet) b.click();
  }

  function erreur(e) {
    console.warn(G.nom, e);
    if (e && e.code === "permission-denied" && !refus) {
      refus = true;
      if ($("qpRegles")) { $("qpTexteRegles").textContent = TDB.regles(); $("qpRegles").classList.remove("cache"); }
      $("qpListe").innerHTML = `<p class="doux">En attente des nouvelles règles de sécurité (voir ci-dessus).</p>`;
    }
  }

  const tout = () => { fermerExpires(); dessinerCartes(); dessinerListe(); dessinerNotes(); dessinerRecap(); };
  const MARGE = 15 * 60000;
  const heure = t => { const d = new Date(ms(t)); return d.getHours() + "h" + String(d.getMinutes()).padStart(2, "0"); };
  let enFermeture = false;
  async function fermerExpires() {
    if (enFermeture || !db) return;
    const l = quiz.filter(q => q.ouvert && ms(q.fermeLe) && ms(q.fermeLe) + MARGE <= Date.now());
    if (!l.length) return;
    enFermeture = true;
    try { for (const q of l) { await FB.updateDoc(FB.doc(db, "quiz", q.qid), { ouvert: false, fermeLe: FB.deleteField() }); await effacerEncours(q.qid); } }
    catch (e) { console.warn(e); } finally { enFermeture = false; }
  }
  const effacerEncours = async qid => { for (const x of encours.filter(x => x.quiz === qid)) await FB.deleteDoc(FB.doc(db, "encours", x.eid)).catch(() => {}); };

  /* Les quiz importés avant les cartes vont dans la première carte (« Maths 3PM ») */
  async function migrer() {
    if (migre || !cartes || !cartes.length || !quiz.length) return;
    migre = true;
    for (const q of quiz.filter(x => !x.dossier)) { try { await FB.updateDoc(FB.doc(db, "quiz", q.qid), { dossier: cartes[0].id }); } catch (e) { erreur(e); break; } }
  }

  function dessinerCartes() {
    const z = $("qpCartes"); if (!z || refus || !cartes) return;
    z.innerHTML = cartes.map((c, i) => {
      const l = quiz.filter(q => carteDe(q) === c.id), o = l.filter(q => q.ouvert).length;
      return `<button type="button" class="qp-tuile ${c.id === carte ? "actif" : ""}" data-carte="${esc(c.id)}" style="--c:${COULEURS[i % COULEURS.length]}">
        <b>${esc(c.nom)}</b><span>${l.length} ${l.length > 1 ? M.des : M.un}</span>${o ? `<span class="ouv">🟢 ${o} ouvert${o > 1 ? "s" : ""}</span>` : `<span>tous fermés</span>`}</button>`;
    }).join("") + `<button type="button" class="qp-tuile ajout" id="${P}AjoutCarte">➕ Nouvelle carte<span>ex. Maths 1re, Sciences Tle…</span></button>`;
    z.querySelectorAll("[data-carte]").forEach(b => b.onclick = () => {
      carte = b.dataset.carte; localStorage.setItem(P + "-carte", carte);
      if (choisi && carteDe(quiz.find(q => q.qid === choisi) || {}) !== carte) choisi = "";
      tout();
    });
    $("qpAjoutCarte").onclick = ajouterCarte;
    const i = cartes.findIndex(c => c.id === carte), nom = nomCarte(carte);
    $("qpTitreCarte").innerHTML = nom ? `<span style="color:${COULEURS[i % COULEURS.length]}">●</span> ${esc(nom)}` : "";
    $("qpNomImport").textContent = nom;
  }

  const enregistrerCartes = l => FB.setDoc(FB.doc(db, "config", G.config), { dossiers: l }).catch(e => { erreur(e); alert("Impossible : " + (e.code || e.message)); });
  function ajouterCarte() {
    const nom = (prompt("Nom de la nouvelle carte (par exemple « Maths 1re » ou « Sciences Tle ») :") || "").trim().slice(0, 40);
    if (!nom) return;
    if (cartes.some(c => c.nom.toLowerCase() === nom.toLowerCase())) return alert("Une carte porte déjà ce nom.");
    let id = QuizMoteur.slug(nom), k = 2; while (cartes.some(c => c.id === id)) id = QuizMoteur.slug(nom) + "-" + k++;
    carte = id; localStorage.setItem(P + "-carte", id);
    enregistrerCartes(cartes.concat([{ id, nom }]));
  }
  function renommerCarte() {
    const c = cartes.find(x => x.id === carte); if (!c) return;
    const nom = (prompt("Nouveau nom de la carte :", c.nom) || "").trim().slice(0, 40);
    if (!nom || nom === c.nom) return;
    enregistrerCartes(cartes.map(x => x.id === c.id ? { id: x.id, nom } : x));
  }
  function supprimerCarte() {
    const c = cartes.find(x => x.id === carte); if (!c) return;
    const n = quiz.filter(q => carteDe(q) === c.id).length;
    if (n) return alert(`La carte « ${c.nom} » contient encore ${n} ${n > 1 ? M.des : M.un} : déplace-les vers une autre carte (menu 📁 de chaque ${M.un}) ou supprime-les d'abord.`);
    if (cartes.length < 2) return alert("Il faut garder au moins une carte.");
    if (!confirm(`Supprimer la carte « ${c.nom} » ?`)) return;
    enregistrerCartes(cartes.filter(x => x.id !== c.id));
  }

  const classes = () => [...new Set(TDB.eleves().map(e => e.classe).filter(Boolean))].sort();
  const parQuiz = qid => notes.filter(n => n.quiz === qid);

  function dessinerListe() {
    const l = $("qpListe"); if (!l || refus || !cartes) return;
    const liste = quiz.filter(q => carteDe(q) === carte);
    if (!liste.length) { l.innerHTML = `<p class="doux">Aucun${M.e} ${M.un} dans cette carte : importe tes fichiers ci-dessous.</p>`; return; }
    const nom = nomCarte(carte).toLowerCase();
    const cl = classes(), defaut = cl.find(c => nom.includes(c.toLowerCase())) || cl.find(c => /3/.test(c)) || cl[0] || "";
    const autres = cartes.filter(c => c.id !== carte);
    l.innerHTML = liste.map(q => {
      const n = parQuiz(q.qid).length, enc = encours.filter(x => x.quiz === q.qid).length, f = ms(q.fermeLe);
      const fin = !f ? "" : f > Date.now() ? " · ⏰ fermeture à " + heure(q.fermeLe) : " · ⏰ fermé aux élèves à " + heure(q.fermeLe) + " (dernières copies jusqu'à " + heure({ toMillis: () => f + MARGE }) + ")";
      return `<div class="qp-quiz ${q.ouvert ? "on" : ""} ${choisi === q.qid ? "choisi" : ""}" data-q="${esc(q.qid)}">
        <h3>${G.icone} ${esc(q.titre)}<small>${q.n ? q.n + " " + M.questions + " · " : ""}${n} note${n > 1 ? "s" : ""}${q.ouvert && enc ? ` · <b style="color:#d9480f">${enc} en cours</b>` : ""}${q.fichier ? " · " + esc(q.fichier) : ""}</small></h3>
        <span class="qp-etat ${q.ouvert ? "on" : q.correction ? "corr" : "off"}">${q.ouvert ? "🟢 Ouvert · " + esc((q.classes || []).join(", ")) + fin : q.correction ? "📖 Copies rendues · " + esc((q.classes || []).join(", ")) : "🔒 Fermé"}</span>
        ${q.ouvert ? `<button class="btn" type="button" data-a="fermer">🔒 Fermer</button>`
          : `<select data-cl aria-label="Classe">${cl.map(c => `<option ${c === defaut ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
             <label class="qp-heure" title="Facultatif : ${M.le} se ferme tout seul à cette heure, aujourd'hui">⏰ fermeture <input type="time" data-fin></label>
             <button class="btn violet" type="button" data-a="ouvrir">🟢 Ouvrir</button>
             ${n ? (q.correction ? `<button class="btn" type="button" data-a="cacher" title="Les élèves ne voient plus leur copie corrigée">🙈 Reprendre les copies</button>`
               : `<button class="btn" type="button" data-a="corriger" title="Chaque élève noté peut revoir sa copie avec la correction">📖 Rendre les copies</button>`) : ""}`}
        <button class="btn" type="button" data-a="apercu">👁 Aperçu</button>
        <button class="btn" type="button" data-a="notes">📊 Notes</button>
        ${autres.length ? `<select data-dep aria-label="Déplacer vers une autre carte" title="Déplacer vers une autre carte"><option value="">📁 Déplacer…</option>${autres.map(c => `<option value="${esc(c.id)}">→ ${esc(c.nom)}</option>`).join("")}</select>` : ""}
        <button class="btn" type="button" data-a="suppr" title="Supprimer ${M.le}">🗑</button></div>`;
    }).join("");
    l.querySelectorAll(".qp-quiz").forEach(div => {
      const q = quiz.find(x => x.qid === div.dataset.q);
      div.querySelectorAll("[data-a]").forEach(b => b.onclick = () => action(q, b.dataset.a, div));
      const dep = div.querySelector("[data-dep]");
      if (dep) dep.onchange = () => { if (dep.value) FB.updateDoc(FB.doc(db, "quiz", q.qid), { dossier: dep.value }).catch(e => alert("Impossible : " + (e.code || e.message))); };
    });
  }

  async function action(q, a, div) {
    const ref = FB.doc(db, "quiz", q.qid);
    try {
      if (a === "ouvrir") {
        const c = div.querySelector("[data-cl]").value;
        if (!c) return alert("Crée d'abord les comptes de la classe.");
        const h = (div.querySelector("[data-fin]") || {}).value || "";
        let fermeLe = FB.deleteField();
        if (h) {
          const [hh, mm] = h.split(":").map(Number), d = new Date(); d.setHours(hh, mm, 0, 0);
          if (d.getTime() <= Date.now() + 60000) return alert(`L'heure de fermeture (${h}) est déjà passée : choisis une heure plus tard aujourd'hui, ou laisse la case vide.`);
          fermeLe = FB.Timestamp.fromMillis(d.getTime());
        }
        // Rouvrir reprend les copies corrigées (les élèves ne doivent pas voir la correction pendant le quiz)
        await FB.updateDoc(ref, { ouvert: true, classes: [c], ouvertLe: FB.serverTimestamp(), fermeLe, correction: false });
        choisi = q.qid;
      } else if (a === "fermer") { await FB.updateDoc(ref, { ouvert: false, fermeLe: FB.deleteField() }); await effacerEncours(q.qid); }
      else if (a === "corriger") {
        if (!confirm(`Rendre les copies de « ${q.titre} » ?\n\nChaque élève qui a une note pourra revoir sa copie avec la correction (bonnes réponses en vert, erreurs en rouge). Tu pourras les reprendre à tout moment.`)) return;
        await FB.updateDoc(ref, { correction: true });
      } else if (a === "cacher") await FB.updateDoc(ref, { correction: false });
      else if (a === "apercu") apercu(q);
      else if (a === "notes") { choisi = q.qid; dessinerListe(); dessinerNotes(); $("qpNotes").scrollIntoView({ behavior: "smooth" }); }
      else if (a === "suppr") {
        const n = parQuiz(q.qid);
        if (!confirm(`Supprimer ${M.le} « ${q.titre} » ?` + (n.length ? `\n\nSes ${n.length} note(s) seront aussi supprimées. Pense à exporter le tableur avant.` : ""))) return;
        for (const x of n) await FB.deleteDoc(FB.doc(db, "notes", x.nid));
        await effacerEncours(q.qid);
        await QuizMoteur.effacerContenu(db, q.qid);
        await FB.deleteDoc(ref);
      }
    } catch (e) { erreur(e); if (!refus) alert("Action impossible : " + (e.code || e.message)); }
  }

  /* ---------- Notes d'un quiz ---------- */
  function lignes(q) {
    const cl = q.ouvert ? (q.classes || [])[0] : null;
    const ns = parQuiz(q.qid);
    const comptes = TDB.eleves();
    const classeDe = id => { const e = comptes.find(x => x.id === id); return e ? e.classe || "" : null; };
    const classesNotes = [...new Set(ns.map(n => classeDe(n.id)).filter(Boolean))];
    const visees = [...new Set([...(q.classes || []), ...classesNotes, ...(cl ? [cl] : [])])];
    const rangs = comptes.filter(e => visees.includes(e.classe)).map(e => ({ id: e.id, classe: e.classe, n: ns.find(n => n.id === e.id) }));
    ns.filter(n => !rangs.some(r => r.id === n.id)).forEach(n => rangs.push({ id: n.id, classe: classeDe(n.id), n, inconnu: classeDe(n.id) === null }));
    return rangs.sort((a, b) => String(a.classe).localeCompare(String(b.classe)) || String(a.id).localeCompare(String(b.id), "fr", { numeric: true }));
  }

  function dessinerNotes() {
    const z = $("qpNotes"); if (!z || refus) return;
    const q = quiz.find(x => x.qid === choisi && carteDe(x) === carte);
    if (!q) { z.innerHTML = `<h2>📊 Notes</h2><p class="doux">Touche « 📊 Notes » sur ${M.un_} pour voir les notes de la classe.</p>`; return; }
    const r = lignes(q), faites = r.filter(x => x.n), vals = faites.map(x => x.n.note);
    // En direct : la fiche « encours » est écrite par l'élève qui tient l'iPad (ses coéquipiers y sont listés)
    const enc = encours.filter(x => x.quiz === q.qid);
    const direct = id => enc.find(x => x.id === id) || enc.find(x => (x.groupe || []).includes(id));
    const ilya = t => { const m = Math.max(0, Math.round((Date.now() - ms(t)) / 60000)); return m < 1 ? "à l'instant" : "il y a " + m + " min"; };
    const etatDirect = id => {
      const d = direct(id); if (!d) return q.ouvert ? `<span class="doux">pas commencé</span>` : `<span class="doux">pas fait</span>`;
      const pause = ms(d.maj) && Date.now() - ms(d.maj) > 3 * 60000;
      return `<span class="qp-direct ${pause ? "pause" : "en"}">${pause ? "⏸ plus d'activité" : "✏️ en cours"}</span>
        ${d.avance || 0} / ${d.total || "?"} <span class="qp-barre"><i style="width:${d.total ? Math.round(100 * (d.avance || 0) / d.total) : 0}%"></i></span>
        ${d.sorties ? ` · <span class="faible">${d.sorties} sortie${d.sorties > 1 ? "s" : ""}</span>` : ""}
        ${(d.groupe || []).length > 1 ? ` · <span class="doux">groupe ${esc(d.groupe.join(", "))}</span>` : ""} · <span class="doux">${ilya(d.maj)}</span>`;
    };
    const nEnCours = r.filter(x => !x.n && direct(x.id)).length;
    const moy = vals.length ? Math.round(10 * vals.reduce((a, b) => a + b, 0) / vals.length) / 10 : null;
    z.innerHTML = `<div class="barre" style="justify-content:space-between"><h2 style="margin:0">📊 ${esc(q.titre)}</h2>
        <button class="btn" type="button" id="${P}CSV">⬇ Export tableur (CSV)</button></div>
      <div class="qp-moy"><div><b>${faites.length} / ${r.filter(x => !x.inconnu).length}</b>copies rendues</div>
        ${q.ouvert || nEnCours ? `<div><b style="color:#d9480f">${nEnCours}</b>en cours</div>` : ""}
        <div><b>${moy === null ? "—" : virgule(moy)}</b>moyenne /20</div>
        <div><b>${vals.length ? virgule(Math.min(...vals)) + " – " + virgule(Math.max(...vals)) : "—"}</b>note mini – maxi</div></div>
      <div style="overflow:auto"><table><thead><tr><th>Élève</th><th>Classe</th><th>Note /20</th><th>Détail</th><th>Groupe</th><th>Sorties de la page</th><th>Rendu le</th><th></th></tr></thead><tbody>
      ${r.map(x => {
        const n = x.n;
        if (!n) return `<tr><td>${esc(x.id)}</td><td>${esc(x.classe || "")}</td><td colspan="6">${etatDirect(x.id)}</td></tr>`;
        const grp = (n.groupe || []).filter(g => g !== n.id);
        const alerte = [n.sorties ? `<span class="faible">${n.sorties}</span>` : `<span class="bon">0</span>`, n.reprises ? `<span class="faible">· recommencé ${n.reprises} fois</span>` : ""].join(" ");
        return `<tr><td>${esc(x.id)}${x.inconnu ? ` <span class="faible" title="Aucun compte ne porte cet identifiant">⚠️ identifiant inconnu</span>` : ""}</td><td>${esc(x.classe || "")}</td>
          <td><b class="${coul(n.note)}" style="font-size:1.05rem">${virgule(n.note)}</b></td><td class="doux">${esc(n.resultat || "")}</td>
          <td>${grp.length ? "avec " + grp.map(esc).join(", ") + (n.par !== n.id ? ` <span class="doux">(saisi par ${esc(n.par)})</span>` : "") : `<span class="doux">seul(e)</span>`}</td>
          <td>${alerte}</td><td class="doux">${quand(n.le)}</td>
          <td><button class="btn" type="button" data-refaire="${esc(n.nid)}" title="Efface cette note : l'élève pourra refaire ${M.le}">↺ Repasser</button></td></tr>`;
      }).join("")}</tbody></table></div>
      <p class="doux" style="margin:10px 0 0">« Sorties de la page » : nombre de fois où l'élève a quitté ${M.le} (autre application, autre onglet). « Recommencé » : ${M.le} a été rechargé${M.e} avant d'être rendu${M.e}.</p>`;
    $("qpCSV").onclick = () => csv(q, r);
    z.querySelectorAll("[data-refaire]").forEach(b => b.onclick = async () => {
      const n = notes.find(x => x.nid === b.dataset.refaire);
      if (!n || !confirm(`Effacer la note de ${n.id} (${virgule(n.note)}/20) pour qu'il ou elle puisse refaire « ${q.titre} » ?`)) return;
      try { await FB.deleteDoc(FB.doc(db, "notes", n.nid)); } catch (e) { return alert("Impossible : " + (e.code || e.message)); }
      for (const x of encours.filter(x => x.quiz === n.quiz && (x.id === n.id || x.id === n.par))) await FB.deleteDoc(FB.doc(db, "encours", x.eid)).catch(() => {});
    });
  }

  /* ---------- Récapitulatif d'une classe : élèves × quiz de la carte, moyennes, export ---------- */
  function dessinerRecap() {
    const z = $("qpRecap"); if (!z || refus || !cartes) return;
    const liste = quiz.filter(q => carteDe(q) === carte && parQuiz(q.qid).length);
    const comptes = TDB.eleves(), cl = classes();
    if (!liste.length || !cl.length) { z.innerHTML = `<h2>📈 Récapitulatif de la classe</h2><p class="doux">Les notes de la carte « ${esc(nomCarte(carte))} » apparaîtront ici, élève par élève.</p>`; return; }
    const classeDe = id => { const e = comptes.find(x => x.id === id); return e ? e.classe : ""; };
    const avec = [...new Set(liste.flatMap(q => parQuiz(q.qid).map(n => classeDe(n.id))).filter(Boolean))];
    if (!cl.includes(classeRecap)) classeRecap = avec[0] || cl[0];
    const eleves = comptes.filter(e => e.classe === classeRecap).sort((a, b) => String(a.id).localeCompare(String(b.id), "fr", { numeric: true }));
    const note = (q, id) => { const n = notes.find(x => x.quiz === q.qid && x.id === id); return n ? n.note : null; };
    const moyenne = v => { const l = v.filter(x => x !== null); return l.length ? Math.round(10 * l.reduce((a, b) => a + b, 0) / l.length) / 10 : null; };
    const lignes = eleves.map(e => { const v = liste.map(q => note(q, e.id)); return { id: e.id, v, m: moyenne(v) }; });
    const parCol = liste.map((q, k) => moyenne(lignes.map(l => l.v[k])));
    const cellule = x => x === null ? `<td class="doux">—</td>` : `<td><b class="${coul(x)}">${virgule(x)}</b></td>`;
    z.innerHTML = `<div class="barre" style="justify-content:space-between"><h2 style="margin:0">📈 Récapitulatif · ${esc(nomCarte(carte))}</h2>
        <div class="barre" style="margin:0"><select id="${P}RecapCl" aria-label="Classe">${cl.map(c => `<option ${c === classeRecap ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
        <button class="btn" type="button" id="${P}RecapCSV">⬇ Export tableur (CSV)</button></div></div>
      <p class="sous">Toutes les notes de la classe pour ${M.des} de cette carte. La moyenne de chaque élève ne compte que ${M.des} qu'il ou elle a fait${M.e}s.</p>
      <div style="overflow:auto"><table class="qp-recap"><thead><tr><th>Élève</th>${liste.map(q => `<th title="${esc(q.titre)}">${esc(String(q.titre).length > 22 ? String(q.titre).slice(0, 21) + "…" : q.titre)}</th>`).join("")}<th>Moyenne</th></tr></thead><tbody>
      ${lignes.map(l => `<tr><td>${esc(l.id)}</td>${l.v.map(cellule).join("")}${cellule(l.m)}</tr>`).join("") || `<tr><td colspan="${liste.length + 2}" class="doux">Aucun élève dans cette classe.</td></tr>`}
      </tbody><tfoot><tr><th>Moyenne de la classe</th>${parCol.map(cellule).join("")}${cellule(moyenne(lignes.map(l => l.m)))}</tr></tfoot></table></div>`;
    $(P + "RecapCl").onchange = e => { classeRecap = e.target.value; localStorage.setItem(P + "-recap", classeRecap); dessinerRecap(); };
    $(P + "RecapCSV").onclick = () => {
      const c = v => { const t = String(v ?? ""); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
      const t = [["Élève", ...liste.map(q => q.titre), "Moyenne"], ...lignes.map(l => [l.id, ...l.v.map(virgule), virgule(l.m)]), ["Moyenne de la classe", ...parCol.map(virgule), virgule(moyenne(lignes.map(l => l.m)))]];
      const blob = new Blob(["\ufeff" + t.map(x => x.map(c).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = `recap-${G.genre}-${String(nomCarte(carte)).replace(/[^a-z0-9]+/gi, "-")}-${classeRecap}.csv`.toLowerCase(); a.click();
    };
  }

  function csv(q, r) {
    const c = v => { const t = String(v ?? ""); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const l = [["Carte", M.Titre, "Élève", "Classe", "Note /20", "Détail", "Groupe", "Saisi par", "Sorties de la page", "Recommencé", "Rendu le"]];
    r.forEach(x => {
      const n = x.n;
      l.push(n ? [nomCarte(carteDe(q)), q.titre, x.id, x.classe || "", virgule(n.note), n.resultat || "", (n.groupe || []).join(" + "), n.par, n.sorties || 0, n.reprises || 0, quand(n.le)]
        : [nomCarte(carteDe(q)), q.titre, x.id, x.classe || "", "", "pas encore fait", "", "", "", "", ""]);
    });
    const blob = new Blob(["﻿" + l.map(x => x.map(c).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `notes-${QuizMoteur.slug(q.titre)}-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  }

  /* ---------- Aperçu ---------- */
  async function apercu(q) {
    let html;
    try { html = await QuizMoteur.lireContenu(db, q.qid); } catch (e) { html = null; }
    if (!html) return alert(`Contenu ${M.du} introuvable : importe-l${M.e === "e" ? "a" : "e"} à nouveau.`);
    const fermer = document.createElement("button");
    fermer.className = "qp-apercu-fermer"; fermer.type = "button"; fermer.textContent = "✕ Fermer l'aperçu";
    const f = QuizMoteur.cadre(html, { titre: q.titre, ids: [], classe: "", apercu: true }, m => {
      if (m.type === "fin") { alert(`Aperçu : note obtenue ${virgule(m.note)} / 20 (${m.resultat}).\nRien n'est enregistré.`); fin(); }
    });
    const fin = () => { f.arreter(); f.remove(); fermer.remove(); document.documentElement.style.overflow = ""; };
    fermer.onclick = fin;
    document.documentElement.style.overflow = "hidden";
    document.body.append(f, fermer);
  }

  /* ---------- Import ---------- */
  // Le quiz est lancé une fois, caché, pour vérifier qu'il fonctionne et compter ses questions
  const essayer = html => new Promise(ok => {
    const f = QuizMoteur.cadre(html, { titre: "essai", ids: [], classe: "", apercu: true }, m => { if (m.type === "pret") fin(m.total); });
    f.style.cssText = "position:fixed;left:-3000px;top:0;width:1000px;height:700px;visibility:hidden";
    const t = setTimeout(() => fin(0), 10000);
    function fin(n) { clearTimeout(t); f.arreter(); f.remove(); ok(n); }
    document.body.appendChild(f);
  });

  async function importer(fichiers) {
    const j = $("qpJournal");
    if (!fichiers.length) return;
    if (!carte) return alert("Choisis d'abord une carte.");
    const pas = G.genre === "eval" ? "aucun exercice trouvé. Ce fichier n'a pas le format habituel des évaluations." : "aucune question trouvée. Ce fichier n'a pas le format habituel des quiz.";
    j.innerHTML = "";
    const log = (t, cls) => j.insertAdjacentHTML("beforeend", `<div class="${cls || ""}">${t}</div>`);
    let ok = 0;
    for (const fi of fichiers) {
      try {
        const html = await fi.text();
        if (!/<html|<body|<script/i.test(html)) { log(`❌ ${esc(fi.name)} : ce n'est pas un fichier ${M.de}.`, "faible"); continue; }
        if (html.length > MAX) { log(`❌ ${esc(fi.name)} : trop lourd (${Math.round(html.length / 1e6)} Mo, maximum ${MAX / 1e6} Mo). Allège ses images.`, "faible"); continue; }
        const n = await essayer(html);
        if (!n) { log(`❌ ${esc(fi.name)} : ${pas}`, "faible"); continue; }
        const titre = QuizMoteur.titreDe(html);
        let qid = G.prefixe + QuizMoteur.slug(titre);
        // Même titre dans une autre carte (ex. « Statistiques » en maths et en sciences) : quiz distinct
        if (quiz.some(q => q.qid === qid && carteDe(q) !== carte)) qid = G.prefixe + QuizMoteur.slug(carte + "-" + titre);
        const ancien = quiz.find(q => q.qid === qid);
        await QuizMoteur.ecrireContenu(db, qid, html);
        await FB.setDoc(FB.doc(db, "quiz", qid), ancien
          ? { titre, n, fichier: fi.name, importe: FB.serverTimestamp(), dossier: carte, genre: G.genre }
          : { titre, n, fichier: fi.name, importe: FB.serverTimestamp(), ouvert: false, classes: [], dossier: carte, genre: G.genre }, { merge: true });
        ok++;
        log(`✅ ${esc(titre)} · ${n} ${M.questions}${ancien ? ` (remplacé${M.e})` : ""}`, "bon");
      } catch (e) {
        erreur(e);
        log(`❌ ${esc(fi.name)} : ${esc(e.code === "permission-denied" ? "règles de sécurité à mettre à jour (voir en haut)" : e.code || e.message)}`, "faible");
        if (e.code === "permission-denied") break;
      }
    }
    log(`<b>${ok} ${ok > 1 ? M.des : M.un} importé${M.e}${ok > 1 ? "s" : ""}.</b>`);
  }

  /* ---------- Fiche bilan de l'élève ---------- */
  const api = {
    notesDe: id => notes.filter(n => n.id === id).sort((a, b) => ms(a.le) - ms(b.le)),
    blocFiche(id) {
      const l = this.notesDe(id); if (!l.length) return "";
      return `<div class="fiche-app" style="--c:${G.c}"><h3>${G.nom}</h3><div style="overflow:auto"><table><thead><tr><th>Carte</th><th>${M.Titre}</th><th>Note /20</th><th>Détail</th><th>Groupe</th><th>Sorties</th><th>Date</th></tr></thead><tbody>
        ${l.map(n => `<tr><td>${esc(this.carteNote(n))}</td><td>${esc(n.titre)}</td><td><b class="${coul(n.note)}">${virgule(n.note)}</b></td><td>${esc(n.resultat || "")}</td>
          <td>${(n.groupe || []).length > 1 ? "avec " + esc(n.groupe.filter(g => g !== id).join(", ")) : "seul(e)"}</td><td>${n.sorties || 0}</td><td>${quand(n.le)}</td></tr>`).join("")}
        </tbody></table></div></div>`;
    },
    carteNote(n) { const q = quiz.find(x => x.qid === n.quiz); return q ? nomCarte(carteDe(q)) : ""; },
    lignesCSV(id, classe) {
      return this.notesDe(id).map(n => [id, classe, G.nomCourt + (this.carteNote(n) ? " · " + this.carteNote(n) : ""), n.titre, virgule(n.note) + "/20" + ((n.groupe || []).length > 1 ? " (groupe : " + n.groupe.join(" + ") + ")" : "")]);
    },
  };

  if (window.TDB) demarrer(); else document.addEventListener("tdb:pret", demarrer, { once: true });
  return api;
  }

  const MOTS_QUIZ = { un: "quiz", un_: "un quiz", des: "quiz", le: "le quiz", du: "du quiz", de: "de quiz", Un: "Un quiz", Titre: "Quiz", e: "", fermee: "fermé", questions: "questions" };
  const MOTS_EVAL = { un: "évaluation", un_: "une évaluation", des: "évaluations", le: "l'évaluation", du: "de l'évaluation", de: "d'évaluation", Un: "Une évaluation", Titre: "Évaluation", e: "e", fermee: "fermée", questions: "exercices" };
  instances.push(onglet({ genre: "quiz", onglet: "quiz", vue: "vueQuiz", p: "qp", nom: "📝 Quiz notés", nomCourt: "Quiz notés", icone: "📝", c: "#d6336c", l: "#ffe3ec",
    config: "quiz", prefixe: "", mots: MOTS_QUIZ, cartes: [{ id: "maths-3pm", nom: "Maths 3PM" }, { id: "sciences-3pm", nom: "Sciences 3PM" }] }));
  instances.push(onglet({ genre: "eval", onglet: "eval", vue: "vueEval", p: "ev", nom: "📋 Évaluations", nomCourt: "Évaluations", icone: "📋", c: "#0c8599", l: "#e3fafc",
    config: "evaluations", prefixe: "eval--", mots: MOTS_EVAL, cartes: [{ id: "maths-3pm", nom: "Maths 3PM" }] }));

  /* Fiche bilan de l'élève (tableau de bord) : quiz puis évaluations */
  window.QuizProf = {
    notesDe: id => instances.flatMap(i => i.notesDe(id)),
    blocFiche: id => instances.map(i => i.blocFiche(id)).join(""),
    lignesCSV: (id, classe) => instances.flatMap(i => i.lignesCSV(id, classe)),
  };
})();
