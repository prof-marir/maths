/* Comptes élèves du site (Firebase) : connexion, progression sauvegardée en ligne, présence.
   Chaque page l'inclut ainsi :
     <script src="compte/firebase.js"></script>
     <script src="compte/compte.js" data-app="appli-3pm"></script>
   En mode prof (prof.js), rien n'est demandé ni enregistré. */
(function () {
  "use strict";
  const CONFIG = {
    apiKey: "AIzaSyA2VWZu-okzMXoxUrABe4LNBlxErARBc0w",
    authDomain: "maths-lp.firebaseapp.com",
    projectId: "maths-lp",
    storageBucket: "maths-lp.firebasestorage.app",
    messagingSenderId: "537435382853",
    appId: "1:537435382853:web:8bf902d84ff7bd0b032f2c",
  };
  const DOMAINE = "eleves.maths-lp.fr";           // identifiant 3pm-07 → 3pm-07@eleves.maths-lp.fr
  const PRESENCE_S = 120;                          // présence et temps passé : toutes les 2 min
  const SYNC_S = 30;                               // progression : envoyée au plus toutes les 30 s si elle a changé

  /* Résumé commun des 4 applis d'automatismes 3PM (60 exercices, XP, tests sur 20) */
  function auto3pm(cp, cg) {
    return d => { const p = lireJSON(d[cp]) || {}, g = lireJSON(d[cg]); if (!g && !Object.keys(p).length) return "";
      const ok = Object.keys(p).length, h = (g && g.hist) || [];
      return `${(g && g.xp) || 0} XP · ${ok}/60 exercices réussis` + (h.length ? ` · dernier test ${h[h.length - 1].s}/20` : g && g.tests ? ` · meilleur test ${g.bestTest}/20` : ""); };
  }

  /* Données de chaque application dans le navigateur (clés localStorage) et leur résumé pour le prof */
  const APPS = {
    "appli-3pm": { nom: "Maths 3PM avec Algo", cles: ["maths3pm-eleve", "maths3pm-brouillon", "maths3pm-brouillon-pos"],
      resume: d => { const s = lireJSON(d["maths3pm-eleve"]); if (!s) return "";
        const prog = s.prog || {}, ch = Object.keys(prog).length;
        const ex = Object.values(prog).reduce((n, p) => n + Object.keys((p && p.items) || {}).length, 0);
        return `${ch} chapitre${ch > 1 ? "s" : ""} commencé${ch > 1 ? "s" : ""} · ${ex} exercice${ex > 1 ? "s" : ""} tenté${ex > 1 ? "s" : ""}`; } },
    "cap-brevet": { nom: "Cap sur le Brevet", prefixes: ["csb_"],
      resume: d => { const s = lireJSON(d.csb_v1); return s ? `${s.xp || 0} XP · ${Object.keys(s.st || {}).length} chapitres travaillés` : ""; } },
    "talents-valmont-1": { nom: "Talents de Valmont 1", cles: ["tdv_v1"],
      resume: d => { const s = lireJSON(d.tdv_v1); return s ? `${s.xp || 0} XP · ${Object.keys(s.ms || {}).length} missions` : ""; } },
    "talents-valmont-2": { nom: "Talents de Valmont 2", cles: ["tdv_s2"],
      resume: d => { const s = lireJSON(d.tdv_s2); return s ? `${s.xp || 0} XP · ${Object.keys(s.ms || {}).length} missions` : ""; } },
    "automatismes-challenge": { nom: "Automatismes Challenge", cles: ["automatismes_challenge_v1"],
      resume: d => { const s = lireJSON(d.automatismes_challenge_v1); return s ? `${s.xp || 0} XP · niveau ${s.un || 1} · ${s.ok || 0}/${s.tot || 0} réussies` : ""; } },
    "pourcentages-challenge": { nom: "Pourcentages Challenge", cles: ["pcc_v1"],
      resume: d => { const s = lireJSON(d.pcc_v1); return s ? `${s.xp || 0} XP · niveau ${s.un || 1}` : ""; } },
    "automatismes-brevet": { nom: "Automatismes du Brevet", cles: ["automatismes_3pm_progress_v1", "automatismes_3pm_game_v1"], resume: auto3pm("automatismes_3pm_progress_v1", "automatismes_3pm_game_v1") },
    "proportionnalite": { nom: "Proportionnalité et pourcentage", cles: ["automatismes_3pm_prop_progress_v1", "automatismes_3pm_prop_game_v1"], resume: auto3pm("automatismes_3pm_prop_progress_v1", "automatismes_3pm_prop_game_v1") },
    "pythagore": { nom: "Théorème de Pythagore", cles: ["automatismes_3pm_pythagore_progress_v1", "automatismes_3pm_pythagore_game_v1"], resume: auto3pm("automatismes_3pm_pythagore_progress_v1", "automatismes_3pm_pythagore_game_v1") },
    "thales": { nom: "Théorème de Thalès", cles: ["automatismes_3pm_thales_progress_v1", "automatismes_3pm_thales_game_v1"], resume: auto3pm("automatismes_3pm_thales_progress_v1", "automatismes_3pm_thales_game_v1") },
    "ludimaths": { nom: "Ludi'Maths", cles: ["pixelart-v1"],
      resume: d => { const s = lireJSON(d["pixelart-v1"]); if (!s) return "";
        const v = Object.entries(s), ok = v.filter(([k, x]) => x && (k === "deform" ? Object.keys(x.done || {}).length : x.done)).length;
        return `${ok} activité${ok > 1 ? "s" : ""} réussie${ok > 1 ? "s" : ""} · ${v.length - ok} commencée${v.length - ok > 1 ? "s" : ""}`; } },
    "3pm": { nom: "Fiches 3e" }, "1re": { nom: "Fiches 1re" }, "terminale": { nom: "Fiches Terminale" },
    "quiz": { nom: "Quiz notés" },
    "accueil": { nom: "Accueil" },
  };

  const balise = document.currentScript;
  const APP = (balise && balise.dataset.app) || "accueil";
  const DEF = APPS[APP] || { nom: APP };
  const LS = window.localStorage;
  const lireJSON = t => { try { return JSON.parse(t); } catch (e) { return null; } };
  const enProf = () => !!(window.ProfSite && ProfSite.actif());
  const clesDe = def => {
    if (!def.cles && !def.prefixes) return [];
    const out = new Set(def.cles || []);
    for (let i = 0; i < LS.length; i++) { const k = LS.key(i); if ((def.prefixes || []).some(p => k.startsWith(p))) out.add(k); }
    return [...out];
  };
  const instantane = def => { const d = {}; clesDe(def).forEach(k => { const v = LS.getItem(k); if (v != null) d[k] = v; }); return d; };
  const effacerLocal = def => clesDe(def).forEach(k => LS.removeItem(k));
  const META = "compte:local";                     // { proprio: uid, maj: { app: horodatage } }
  const meta = () => lireJSON(LS.getItem(META)) || { proprio: null, maj: {} };
  const ecrireMeta = m => LS.setItem(META, JSON.stringify(m));
  const versMail = id => String(id).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "") + "@" + DOMAINE;

  const app = FB.initializeApp(CONFIG);
  const auth = FB.getAuth(app);
  const db = FB.getFirestore(app);
  let eleve = null, uid = null, pret = false, dernierEnvoi = null, minuteurs = [];

  /* ---------- Interface ---------- */
  const css = `
  .cpt-voile{position:fixed;inset:0;z-index:2147483000;background:rgba(253,248,240,.97);display:flex;align-items:center;justify-content:center;padding:20px;font-family:'Poppins',system-ui,-apple-system,sans-serif;color:#1d1b33}
  .cpt-carte{background:#fff;border:2px solid #7048e8;border-radius:20px;box-shadow:0 8px 0 #ece6ff;padding:28px;width:100%;max-width:400px}
  .cpt-carte h2{margin:0 0 4px;font-size:1.45rem}.cpt-carte p{margin:0 0 18px;color:#6b6f8a;font-size:.95rem;line-height:1.45}
  .cpt-carte label{display:block;font-weight:600;font-size:.9rem;margin:12px 0 6px}
  .cpt-carte input{width:100%;box-sizing:border-box;font:inherit;font-size:1.1rem;padding:12px 14px;border:2px solid #e6e1f0;border-radius:12px}
  .cpt-carte input:focus{outline:none;border-color:#7048e8}
  .cpt-err{color:#d6336c;font-size:.9rem;min-height:1.3em;margin:10px 0 4px}
  .cpt-btn{width:100%;font:600 1.05rem 'Poppins',system-ui,sans-serif;border:0;border-radius:12px;padding:13px;background:#7048e8;color:#fff;cursor:pointer}
  .cpt-btn[disabled]{opacity:.6}
  .cpt-prof{display:block;text-align:center;margin-top:16px;font-size:.88rem;color:#6b6f8a;background:none;border:0;cursor:pointer;text-decoration:underline;font-family:inherit}
  .cpt-puce{position:fixed;left:12px;bottom:12px;z-index:2147482000;font:600 .82rem 'Poppins',system-ui,sans-serif;background:#fff;color:#1d1b33;border:2px solid #7048e8;border-radius:99px;padding:6px 6px 6px 12px;display:flex;gap:8px;align-items:center;box-shadow:0 3px 10px rgba(0,0,0,.08)}
  .cpt-puce button{font:inherit;border:0;border-radius:99px;background:#ece6ff;color:#7048e8;padding:4px 10px;cursor:pointer}
  @media print{.cpt-puce,.cpt-voile{display:none!important}}`;
  function quandPret(f) { if (document.body) f(); else document.addEventListener("DOMContentLoaded", f); }
  quandPret(() => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); });

  function ecranConnexion(message) {
    quandPret(() => {
      if (document.querySelector(".cpt-voile")) return;
      const v = document.createElement("div");
      v.className = "cpt-voile";
      v.innerHTML = `<form class="cpt-carte" autocomplete="on">
        <h2>👋 Connexion</h2><p>Entre l'identifiant et le mot de passe donnés par ton professeur. Ta progression sera enregistrée.</p>
        <label for="cpt-id">Identifiant</label><input id="cpt-id" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="ex. lucas.m">
        <label for="cpt-mdp">Mot de passe</label><input id="cpt-mdp" type="password" autocomplete="current-password">
        <div class="cpt-err" id="cpt-err">${message || ""}</div>
        <button class="cpt-btn" type="submit">Se connecter</button>
        <button class="cpt-prof" type="button" id="cpt-prof">Je suis l'enseignant</button>
        ${APP === "accueil" ? "" : `<a class="cpt-prof" href="index.html">🏠 Retour à l'accueil</a>`}
        <a class="cpt-prof" href="confidentialite.html">🔒 Données et confidentialité</a></form>`;
      document.body.appendChild(v);
      const f = v.querySelector("form"), err = v.querySelector("#cpt-err"), b = v.querySelector(".cpt-btn");
      v.querySelector("#cpt-id").focus();
      v.querySelector("#cpt-prof").onclick = () => {
        if (APP === "accueil" && document.getElementById("btnProf")) { v.remove(); document.getElementById("btnProf").click(); }
        else location.href = "index.html";
      };
      f.onsubmit = async e => {
        e.preventDefault();
        const id = v.querySelector("#cpt-id").value, mdp = v.querySelector("#cpt-mdp").value;
        if (!id.trim() || !mdp) { err.textContent = "Remplis les deux cases."; return; }
        b.disabled = true; err.textContent = "";
        try { await FB.signInWithEmailAndPassword(auth, versMail(id), mdp); }
        catch (x) {
          b.disabled = false;
          err.textContent = /network/i.test(x.code || "") ? "Pas de connexion internet." :
            /too-many/i.test(x.code || "") ? "Trop d'essais : attends quelques minutes." : "Identifiant ou mot de passe incorrect.";
        }
      };
    });
  }
  const fermerConnexion = () => document.querySelectorAll(".cpt-voile").forEach(x => x.remove());

  function puce() {
    quandPret(() => {
      document.querySelectorAll(".cpt-puce").forEach(x => x.remove());
      const p = document.createElement("div");
      p.className = "cpt-puce";
      p.innerHTML = `<span>👤 ${esc(eleve.id)}</span><button type="button">Se déconnecter</button>`;
      p.querySelector("button").onclick = deconnecter;
      (document.getElementById("site-barre") || document.body).appendChild(p);
    });
  }
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Identité préremplie dans les applications ----------
     id = identifiant du compte (ex. 3pma-07), cl = classe. Les cases sont remplies et verrouillées. */
  const NOM = "Élève";
  const IDENTITE = {
    "appli-3pm": { champs: (id, cl) => [["#f-prenom", id], ["#f-nom", NOM], ["#f-classe", cl]],
      cacher: ["#form-profil", '[data-aller="profil"]'],
      apres: () => {                                  // premier lancement : le profil est créé tout seul avec le compte
        const f = document.querySelector(".bienvenue #form-profil");
        if (f && !f.dataset.compte) { f.dataset.compte = "1"; f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event("submit", { cancelable: true })); }
      } },
    "cap-brevet": { etat: (S, id, cl) => { S.who = { n: NOM, p: id, c: cl }; },
      champs: (id, cl) => [["#bn", NOM], ["#cbn", NOM], ["#bp", id], ["#cbp", id], ["#bc", cl], ["#cbc", cl]] },
    "talents-valmont-1": { etat: (S, id, cl) => { S.name = id; S.ln = NOM; S.cls = cl; },
      champs: (id, cl) => [["#fn", id], ["#fc", cl], ["#bp", id], ["#bn", NOM], ["#bc", cl],
        ['input[onchange*="S.name="]', id], ['input[oninput*="S.name="]', id], ['input[onchange*="S.cls="]', cl], ['input[oninput*="S.cls="]', cl]] },
    "automatismes-challenge": { etat: (S, id, cl) => { S.nom = id; S.cl = cl; },
      champs: (id, cl) => [['input[onchange*="S.nom="]', id], ['input[onchange*="S.cl="]', cl], ["#tn", NOM], ["#tp", id], ["#tc", cl]] },
    "pourcentages-challenge": { etat: (S, id, cl) => { S.nom = id; S.cl = cl; },
      champs: (id, cl) => [['input[onchange*="S.nom="]', id], ['input[onchange*="S.cl="]', cl], ['input[onchange*="S.gr="]', ""], ["#tn", NOM], ["#tp", id], ["#tc", cl]] },
  };
  // Valmont : le prénom vient du compte ; l'élève personnalise toujours son personnage
  IDENTITE["talents-valmont-1"].apres = () => {
    document.querySelectorAll("#app p, #app h2").forEach(e => {
      if (e.tagName === "H2" && e.textContent.trim() === "Ou crée ton personnage") e.textContent = "Crée ton personnage";
      else if (e.tagName === "P" && e.textContent.includes("Comment t’appelles-tu ?")) {
        const t = e.textContent.replace("Comment t’appelles-tu ?", "").trim();
        if (!t) e.style.display = "none"; else if (e.children.length === 0) e.textContent = t;
      }
    });
  };
  IDENTITE["talents-valmont-2"] = IDENTITE["talents-valmont-1"];
  ["automatismes-brevet", "proportionnalite", "pythagore", "thales"].forEach(k => {
    IDENTITE[k] = { champs: (id, cl) => [["#inputStudentLastName", NOM], ["#inputStudentFirstName", id]] };
  });
  const global = nom => { try { return Function(`return typeof ${nom} !== "undefined" ? ${nom} : null`)(); } catch (e) { return null; } };
  function identite(qui = eleve) {
    const def = IDENTITE[APP]; if (!def || !qui) return;
    const id = String(qui.id), cl = String(qui.classe || "");
    if (def.etat) {
      const S = global("S"), save = global("save");
      if (S && typeof S === "object") {
        const avant = JSON.stringify(S);
        try { def.etat(S, id, cl); if (JSON.stringify(S) !== avant && typeof save === "function") save(); } catch (e) {}
      }
    }
    const regles = def.champs(id, cl);
    // Les cases d'identité sont remplies avec le compte puis masquées : l'élève n'a plus rien à saisir
    const cacher = el => { if (el && el.style.display !== "none") el.style.display = "none"; };
    const remplir = () => {
      regles.forEach(([sel, v]) => document.querySelectorAll(sel).forEach(i => {
        if (i.tagName !== "INPUT" || i.closest(".cpt-voile")) return;
        if (v && i.value !== v) {
          i.value = v;
          i.dispatchEvent(new Event("input", { bubbles: true }));
          i.dispatchEvent(new Event("change", { bubbles: true }));
        }
        if (!i.readOnly) i.readOnly = true;
        cacher(i.closest("label, .champ-form, .vt-field") || i);
        if (i.id) document.querySelectorAll(`label[for="${i.id}"]`).forEach(cacher);
      }));
      (def.cacher || []).forEach(sel => document.querySelectorAll(sel).forEach(cacher));
      if (def.apres) try { def.apres(); } catch (e) {}
    };
    remplir();
    let attente = 0;
    new MutationObserver(() => { if (!attente) attente = requestAnimationFrame(() => { attente = 0; remplir(); }); })
      .observe(document.body, { childList: true, subtree: true });
  }

  /* ---------- Talents de Valmont : la saison 2 suit la saison 1 ---------- */
  // Saison 2 verrouillée tant que la saison 1 n'est pas terminée (S.fin), puis profil de la saison 1 importé tout seul.
  // Rien de tout cela en mode prof : compte.js ne fait rien quand le mode prof est actif.
  async function saison1() {
    let d1 = null;
    try {
      const snap = await FB.getDoc(FB.doc(db, "eleves", uid, "apps", "talents-valmont-1"));
      if (snap.exists()) d1 = lireJSON(((snap.data() || {}).data || {}).tdv_v1);
    } catch (e) { console.warn("Compte : saison 1 illisible", e); }
    const local = lireJSON(LS.getItem("tdv_v1"));
    if (local && typeof local === "object" && (!d1 || (local.fin && !d1.fin) || (local.xp || 0) > (d1.xp || 0))) d1 = local;
    if (!d1 || typeof d1 !== "object" || !d1.fin) { verrouSaison2(d1); return; }
    const S = global("S"), importS1 = global("importS1");
    if (!S || S.s1 || typeof importS1 !== "function") return;
    const fichier = new File([JSON.stringify({ app: "TALENTS_VALMONT_PROFIL", data: d1 })], "profil-saison-1.json", { type: "application/json" });
    try { importS1({ files: [fichier], value: "" }); } catch (e) { console.warn("Compte : import saison 1 impossible", e); }
  }
  function verrouSaison2(d1) {
    const tp = d1 && d1.bs ? Object.values(d1.bs).filter(x => x && x.ok).length : 0;
    quandPret(() => {
      const v = document.createElement("div");
      v.className = "cpt-voile cpt-verrou";
      v.innerHTML = `<div class="cpt-carte" style="text-align:center">
        <div style="font-size:3rem;line-height:1">🔒</div>
        <h2>La saison 2 est verrouillée</h2>
        <p>Les Olympiades s'ouvriront quand tu auras terminé la <b>saison 1</b> : gagne au moins 6 tampons, puis réussis la grande finale du Défi brevet (10/20 ou plus).<br>Ton personnage, tes pièces et tes objets te suivront automatiquement.</p>
        <p style="font-weight:600;color:#1d1b33">${d1 ? `Tes tampons : ${Math.min(tp, 12)} / 12` : "Tu n'as pas encore commencé la saison 1."}</p>
        <a class="cpt-btn" style="display:block;text-decoration:none;box-sizing:border-box" href="talents-valmont-1.html">▶ Aller à la saison 1</a>
        <a class="cpt-prof" href="index.html">🏠 Retour à l'accueil</a></div>`;
      document.body.appendChild(v);
    });
  }

  /* ---------- Progression : récupération puis envoi ---------- */
  async function recuperer() {
    const m = meta();
    const autreEleve = m.proprio && m.proprio !== uid;
    if (autreEleve) { Object.values(APPS).forEach(effacerLocal); m.maj = {}; }
    m.proprio = uid;
    if (!DEF.cles && !DEF.prefixes) { ecrireMeta(m); return false; }
    const snap = await FB.getDoc(FB.doc(db, "eleves", uid, "apps", APP));
    if (snap.exists()) {
      const c = snap.data(), majCloud = c.majLocal || 0;
      if (autreEleve || majCloud > (m.maj[APP] || 0)) {
        effacerLocal(DEF);
        Object.entries(c.data || {}).forEach(([k, v]) => LS.setItem(k, v));
        m.maj[APP] = majCloud; ecrireMeta(m);
        dernierEnvoi = JSON.stringify(c.data || {});
        return true;                                   // la page doit se recharger pour lire ces données
      }
    } else if (autreEleve) { ecrireMeta(m); return true; }
    ecrireMeta(m);
    return autreEleve;
  }

  let envoiEnCours = false;
  async function envoyer() {
    if (!uid || !pret || enProf() || (!DEF.cles && !DEF.prefixes)) return;
    if (envoiEnCours || !navigator.onLine) return;        // hors ligne : le travail reste sur l'iPad et partira au retour du réseau
    const d = instantane(DEF), j = JSON.stringify(d);
    if (j === dernierEnvoi) return;
    envoiEnCours = true;
    const maintenant = Date.now();
    let res = ""; try { res = DEF.resume ? DEF.resume(d) : ""; } catch (e) {}
    try {
      await FB.setDoc(FB.doc(db, "eleves", uid, "apps", APP), { data: d, majLocal: maintenant, maj: FB.serverTimestamp() });
      await FB.updateDoc(FB.doc(db, "eleves", uid), { [`apps.${APP}.maj`]: FB.serverTimestamp(), [`apps.${APP}.resume`]: res });
      dernierEnvoi = j;
      const m = meta(); m.maj[APP] = maintenant; ecrireMeta(m);
    } catch (e) { console.warn("Compte : envoi impossible", e); }
    finally { envoiEnCours = false; }
  }

  async function presence(ajouterTemps) {
    if (!uid || enProf() || !navigator.onLine) return;
    const maj = { vu: FB.serverTimestamp(), app: APP, page: document.title.slice(0, 80) };
    if (ajouterTemps && APP !== "accueil") maj[`apps.${APP}.temps`] = FB.increment(PRESENCE_S);
    try { await FB.updateDoc(FB.doc(db, "eleves", uid), maj); } catch (e) { console.warn("Compte : présence impossible", e); }
  }

  async function deconnecter() {
    await envoyer();
    try { await FB.updateDoc(FB.doc(db, "eleves", uid), { vu: FB.serverTimestamp(), app: "", page: "" }); } catch (e) {}
    Object.values(APPS).forEach(effacerLocal);
    LS.removeItem(META);
    await FB.signOut(auth);
    location.reload();
  }

  /* ---------- Démarrage ---------- */
  // En mode prof non plus, pas de cases d'identité : elles sont remplies avec « Prof » et masquées
  if (enProf()) quandPret(() => identite({ id: "Prof", classe: "Prof" }));

  FB.onAuthStateChanged(auth, async u => {
    minuteurs.forEach(clearInterval); minuteurs = [];
    if (!u) { uid = eleve = null; if (!enProf()) ecranConnexion(); return; }
    if (u.email && !u.email.endsWith("@" + DOMAINE)) {          // compte enseignant (tableau de bord)
      // Sans mode prof actif (quitté ou expiré), le compte enseignant n'ouvre rien : on le déconnecte
      // et on demande un compte élève, comme pour n'importe qui.
      if (!enProf()) { await FB.signOut(auth); return; }
      document.dispatchEvent(new CustomEvent("compte:prof", { detail: { uid: u.uid } })); return;
    }
    uid = u.uid;
    let fiche, horsLigne = false;
    try { fiche = await FB.getDoc(FB.doc(db, "eleves", uid)); }
    catch (e) {
      // Pas de réseau : l'élève déjà connecté sur cet iPad continue avec son travail enregistré dessus
      const m = meta();
      console.warn("Compte : lecture impossible", e);
      if (m.proprio !== uid || !m.eleve) { fermerConnexion(); return; }
      horsLigne = true;
      fiche = { exists: () => true, data: () => m.eleve };
    }
    if (!fiche.exists() || fiche.data().actif === false) {
      await FB.signOut(auth);
      ecranConnexion(fiche.exists() ? "Ce compte est désactivé : vois avec ton professeur." : "Ce compte n'est pas encore prêt : vois avec ton professeur.");
      return;
    }
    eleve = Object.assign({ id: u.email.split("@")[0] }, fiche.data());
    if (enProf()) return;
    try {
      if (!horsLigne && await recuperer() && !sessionStorage.getItem("cpt-recharge")) {
        sessionStorage.setItem("cpt-recharge", "1"); location.reload(); return;
      }
    } catch (e) { console.warn("Compte : récupération impossible", e); }
    sessionStorage.removeItem("cpt-recharge");
    if (!horsLigne) { const m = meta(); if (m.proprio === uid) { m.eleve = { id: eleve.id, classe: eleve.classe || "" }; ecrireMeta(m); } }
    if (dernierEnvoi === null) dernierEnvoi = "";
    pret = true;
    fermerConnexion(); puce(); identite();
    document.dispatchEvent(new CustomEvent("compte:pret", { detail: { uid, eleve } }));
    if (APP === "talents-valmont-2") await saison1();
    presence(false); envoyer();
    minuteurs.push(setInterval(() => { if (document.visibilityState === "visible") presence(true); }, PRESENCE_S * 1000));
    minuteurs.push(setInterval(envoyer, SYNC_S * 1000));
  });
  // Mode prof quitté sur cette page : plus d'accès libre, il faut un compte élève
  window.addEventListener("profsite:quitte", () => {
    if (uid && eleve) return;                                    // un élève est déjà connecté
    if (auth.currentUser) FB.signOut(auth); else ecranConnexion();
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") envoyer(); });
  window.addEventListener("online", () => { presence(false); envoyer(); });   // retour du réseau : la progression part tout de suite
  window.addEventListener("pagehide", envoyer);

  window.Compte = { eleve: () => eleve, uid: () => uid, pret: () => pret, db, auth, deconnecter, envoyer, APPS, APP };
})();
