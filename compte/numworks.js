/* Calculatrice NumWorks récente des cours projetés (2nde, 1re et Terminale).
   Le fichier de l'émulateur n'est PAS sur le site public : l'enseignant l'importe depuis le tableau de bord
   (onglet « Quiz notés »). Il est rangé dans sa base Firebase (quizContenu/_numworks, lisible par son seul compte),
   puis gardé sur l'appareil (IndexedDB) pour s'ouvrir vite et sans réseau.
   - Dans un cours : remplace le chargement de la calculatrice (objet CalcNW du cours).
   - Dans le tableau de bord : ajoute la carte d'import. */
(function () {
  "use strict";
  if (window.NW26) return;
  const ID = "_numworks";                       // document de quizContenu : jamais un quiz (un identifiant de quiz ne commence pas par _)
  const CONFIG = {
    apiKey: "AIzaSyA2VWZu-okzMXoxUrABe4LNBlxErARBc0w",
    authDomain: "maths-lp.firebaseapp.com",
    projectId: "maths-lp",
    storageBucket: "maths-lp.firebasestorage.app",
    messagingSenderId: "537435382853",
    appId: "1:537435382853:web:8bf902d84ff7bd0b032f2c",
  };
  const DOMAINE = "eleves.maths-lp.fr";

  /* ---------- Copie sur l'appareil (IndexedDB) ---------- */
  function base() {
    return new Promise((ok, ko) => {
      const r = indexedDB.open("prof-numworks", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("f");
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    });
  }
  async function op(mode, f) {
    const b = await base();
    return new Promise((ok, ko) => {
      const t = b.transaction("f", mode), r = f(t.objectStore("f"));
      t.oncomplete = () => { ok(r && r.result); b.close(); }; t.onerror = () => { ko(t.error); b.close(); };
    });
  }
  const lireCopie = () => op("readonly", s => s.get("calc")).catch(() => null);
  const ecrireCopie = c => op("readwrite", s => s.put(c, "calc")).catch(() => {});
  const effacerCopie = () => op("readwrite", s => s.delete("calc")).catch(() => {});

  /* ---------- Firebase ---------- */
  function charger(src) {
    return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ko(new Error("reseau")); document.head.appendChild(s); });
  }
  let fb = null;
  function firebase() {                          // { db, auth } : la session du compte prof est gardée par Firebase sur l'appareil
    return fb || (fb = ouvrirFirebase().catch(e => { fb = null; throw e; }));
  }
  async function ouvrirFirebase() {
    if (!window.FB) await charger("compte/firebase.js");
    const app = FB.initializeApp(CONFIG);           // seule appli Firebase de la page du cours
    const auth = FB.getAuth(app), db = FB.getFirestore(app);
    return { db, auth };
  }
  async function lireFichier(db) {               // le fichier, découpé en morceaux comme les gros quiz
    const s = await FB.getDoc(FB.doc(db, "quizContenu", ID));
    if (!s.exists()) return null;
    const d = s.data(), n = d.morceaux || 0;
    const suite = await Promise.all([...Array(n)].map((_, i) => FB.getDoc(FB.doc(db, "quizContenu", ID, "morceaux", String(i + 1)))));
    if (suite.some(x => !x.exists())) return null;
    return d.html + suite.map(x => x.data().html).join("");
  }

  /* L'émulateur tel que NumWorks le fournit, en français, sans ses boutons (plein écran, capture, partage) */
  function preparer(html) {
    return html.replace(/<html(?=[\s>])/i, '<html lang="fr"').replace(/<\/head>/i,
      "<style>html,body{background:transparent!important;overflow:hidden}body #calculator{margin-top:1vh!important;--calculator-height:97vh!important}" +
      "body .actions,body .errors{display:none!important}</style></head>");
  }

  /* Dernière version (config/numworks) ; télécharge seulement si elle diffère de la copie */
  async function aJour(copie) {
    const { db, auth } = await firebase();
    const user = await new Promise(ok => { let fin = null, fait = false; fin = FB.onAuthStateChanged(auth, u => { if (fait) return; fait = true; ok(u); if (fin) fin(); }); if (fait && fin) fin(); });
    if (!user || (user.email || "").endsWith("@" + DOMAINE)) throw new Error("connexion");
    const m = await FB.getDoc(FB.doc(db, "config", "numworks"));
    if (!m.exists()) { if (copie) await effacerCopie(); throw new Error("absent"); }
    const meta = m.data();
    if (copie && copie.jeton === meta.jeton) return null;
    const html = await lireFichier(db);
    if (!html) throw new Error("absent");
    const c = { html, jeton: meta.jeton, version: meta.version || "" };
    await ecrireCopie(c);
    return c;
  }

  window.NW26 = { ID, lireCopie, ecrireCopie, effacerCopie, preparer };

  /* ---------- Dans un cours ---------- */
  function cours() {
    const panneau = document.getElementById("panneauCalc");
    if (!panneau || typeof CalcNW === "undefined") return;
    const st = document.createElement("style");
    st.textContent = `
      .panneau-calc .nw26 { position: absolute; inset: 0; }
      .panneau-calc .nw26 iframe { width: 100%; height: 100%; border: 0; display: block; background: transparent; }
      .panneau-calc .nw26-msg { position: absolute; inset: 12% 4% auto; background: var(--carte); color: var(--texte); border-radius: 18px; padding: 20px 18px;
        box-shadow: 0 6px 20px var(--ombre), inset 0 0 0 1px var(--bord); font-size: .95rem; line-height: 1.5; text-align: center; }
      .panneau-calc .nw26-msg b { display: block; font-size: 1.05rem; margin-bottom: 6px; }
      .panneau-calc .nw26-msg a { color: var(--violet); font-weight: 600; }
      .panneau-calc .nw26-msg button { margin-top: 12px; font: 600 .95rem system-ui, sans-serif; border: 0; border-radius: 12px; padding: 10px 16px; background: var(--violet); color: #fff; }`;
    document.head.appendChild(st);
    const zone = panneau.querySelector(".nw26") || panneau.appendChild(Object.assign(document.createElement("div"), { className: "nw26" }));
    let affiche = null;
    function afficher(c) {
      if (affiche === c.jeton) return;
      affiche = c.jeton;
      const f = document.createElement("iframe");
      f.title = "Calculatrice NumWorks";
      f.setAttribute("sandbox", "allow-scripts");   // isolée : l'émulateur n'a accès à rien du site
      f.srcdoc = preparer(c.html);
      zone.replaceChildren(f);
      f.onload = () => { try { f.focus(); } catch (e) {} };
    }
    function message(titre, texte, reessayer) {
      zone.innerHTML = `<div class="nw26-msg"><b>${titre}</b>${texte}${reessayer ? '<br><button type="button">Réessayer</button>' : ""}</div>`;
      const b = zone.querySelector("button"); if (b) b.onclick = () => CalcNW.charger();
    }
    const MSG = {
      connexion: ["🔒 Connexion nécessaire", `La calculatrice est rangée dans ton espace privé. Connecte-toi une fois au <a href="tableau-de-bord.html" target="_blank">tableau de bord</a> sur cet appareil, puis touche Réessayer.`, true],
      absent: ["🧮 Calculatrice pas encore importée", `Dans le <a href="tableau-de-bord.html#quiz" target="_blank">tableau de bord</a>, onglet « 📝 Quiz notés », carte « 🧮 Calculatrice NumWorks » : importe le fichier de l'émulateur.`, true],
      reseau: ["📶 Pas de connexion", "La calculatrice se charge par internet la première fois, puis elle reste sur cet appareil.", true],
    };
    CalcNW.charger = async function () {
      if (!affiche) message("⏳ Chargement…", "Calculatrice NumWorks", false);
      const copie = await lireCopie();
      if (copie) afficher(copie);
      if (copie && !navigator.onLine) return;
      try {
        const c = await aJour(copie);
        if (c && !affiche) afficher(c);                     // sinon : nouvelle version prête pour la prochaine ouverture du cours
      } catch (e) {
        if (affiche) return;
        CalcNW.charge = false;                              // on pourra réessayer en rouvrant le panneau
        const k = e && e.code === "permission-denied" ? "connexion" : e && MSG[e.message] ? e.message : "reseau";
        console.warn("NumWorks :", e);
        message(...MSG[k]);
      }
    };
  }

  /* ---------- Dans le tableau de bord : carte d'import ---------- */
  function tableau() {
    let db;
    const $ = id => document.getElementById(id);
    function poser() {
      const vue = $("vueQuiz");
      if (!vue) return setTimeout(poser, 300);
      db = TDB.db;
      const c = document.createElement("div");
      c.className = "carte"; c.id = "nwCarte";
      c.innerHTML = `<h2>🧮 Calculatrice NumWorks des cours de 2nde, de 1re et de Terminale</h2>
        <p class="sous">Le fichier de l'émulateur reste <b>privé</b> : il est rangé dans ta base Firebase, lisible par ton seul compte, jamais sur le site public.
        Les cours de 2nde, de 1re et de Terminale l'affichent quand tu touches le bouton calculatrice, sur un appareil où tu es connecté(e) à ce tableau de bord (ensuite il reste sur l'appareil).</p>
        <p id="nwEtat" class="doux">Chargement…</p>
        <div class="barre"><label class="btn violet" style="cursor:pointer">📂 Importer le fichier de l'émulateur (.html)<input type="file" id="nwFichier" accept=".html,.htm,text/html" hidden></label>
          <button class="btn cache" type="button" id="nwRetirer">🗑 Retirer</button></div>`;
      vue.appendChild(c);
      $("nwFichier").onchange = e => importer(e.target.files[0]).finally(() => { e.target.value = ""; });
      $("nwRetirer").onclick = retirer;
      FB.onSnapshot(FB.doc(db, "config", "numworks"), s => {
        const d = s.exists() ? s.data() : null;
        $("nwRetirer").classList.toggle("cache", !d);
        $("nwEtat").innerHTML = d ? `✅ NumWorks <b>${esc(d.version || "")}</b> importée${d.importe && d.importe.toDate ? " le " + d.importe.toDate().toLocaleDateString("fr-FR") : ""} (${(d.taille / 1e6).toFixed(1).replace(".", ",")} Mo).`
          : "Pas encore importée : les cours affichent un message à la place de la calculatrice.";
      }, e => console.warn("NumWorks :", e));
    }
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    async function importer(f) {
      if (!f) return;
      const etat = $("nwEtat");
      if (f.size > 15e6) { etat.textContent = "❌ Fichier trop lourd (plus de 15 Mo)."; return; }
      const html = await f.text();
      if (!/NumWorks/i.test(html) || !/Epsilon/.test(html)) { etat.textContent = "❌ Ce fichier n'est pas l'émulateur NumWorks (.html)."; return; }
      const version = (f.name.match(/(\d+\.\d+(?:\.\d+)?)/) || [])[1] || "";
      etat.textContent = "⏳ Import en cours…";
      try {
        await QuizMoteur.ecrireContenu(db, ID, html);
        const jeton = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        await FB.setDoc(FB.doc(db, "config", "numworks"), { version, taille: html.length, jeton, importe: FB.serverTimestamp() });
        await ecrireCopie({ html, jeton, version });
      } catch (e) { console.warn(e); etat.textContent = "❌ Import impossible : " + (e.code === "permission-denied" ? "règles de sécurité à mettre à jour (voir en haut de l'onglet)." : "vérifie la connexion."); }
    }
    async function retirer() {
      if (!confirm("Retirer la calculatrice NumWorks de ton espace ? Les cours n'afficheront plus que le message d'import.")) return;
      try { await QuizMoteur.effacerContenu(db, ID); await FB.deleteDoc(FB.doc(db, "config", "numworks")); await effacerCopie(); }
      catch (e) { console.warn(e); $("nwEtat").textContent = "❌ Impossible de retirer : vérifie la connexion."; }
    }
    if (window.TDB) poser(); else document.addEventListener("tdb:pret", poser, { once: true });
  }

  if (document.getElementById("panneauCalc")) cours();
  else if (document.querySelector(".onglets")) tableau();
})();
