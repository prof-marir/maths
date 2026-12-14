/* Messagerie du site : « Mon enseignant » (fil privé élève ↔ M. Marir) et « Discussion de classe » (forum de la classe).
   - Les élèves ne peuvent pas s'écrire en privé entre eux.
   - Règlement à lire et signer avant d'écrire ou de lire la discussion (nouvelle signature à chaque nouvelle version).
   - Bot modérateur (compte/moderation.js, inscrit aussi dans les règles Firestore) : un message interdit est « retenu »,
     la classe ne le voit pas, l'auteur voit « Message en cours de modération », le prof décide dans le tableau de bord.
     1er message retenu : avertissement ; à partir du 2e : pause de 10 minutes ; ensuite suspension décidée par le prof.
   Chargé après compte/compte.js (et compte/moderation.js) dans toutes les pages élèves. */
(function () {
  "use strict";
  if (window.top !== window.self || window.Messagerie) return;
  const PROF = "M. Marir", MAX_CLASSE = 300, MAX_PROF = 1000, PAUSE_MS = 10 * 60e3, JOURS = 90;
  const ms = t => (t && t.toMillis ? t.toMillis() : t instanceof Date ? +t : 0);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const heure = t => { const m = ms(t) || Date.now(), d = new Date(m);
    return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
  const enProf = () => !!(window.ProfSite && ProfSite.actif());
  const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

  /* ---------- Bouton « 💬 Messages » dans le bandeau du site ---------- */
  const cssBouton = `
  .msg-btn{display:inline-flex;align-items:center;gap:5px;font:600 .8rem 'Poppins',system-ui,-apple-system,sans-serif;line-height:1.2;
    background:#fff;color:#c2410c;border:2px solid #f97316;border-radius:99px;padding:5px 11px;white-space:nowrap;cursor:pointer;text-decoration:none;position:relative}
  .msg-btn:hover{background:#f97316;color:#fff}
  .msg-btn .msg-pastille{min-width:16px;height:16px;padding:0 4px;border-radius:99px;background:#e03131;color:#fff;font-size:.68rem;line-height:1;display:inline-grid;place-items:center;margin:-2px 0}
  .msg-btn .msg-pastille[hidden]{display:none}
  header.top:has(.hbtn) .msg-btn .msg-txt{display:none}
  #msg-flottant{position:fixed;top:16px;left:16px;z-index:2147481000}
  #msg-flottant .msg-btn{font-size:.95rem;padding:8px 14px}
  @media print{.msg-btn,#msg-flottant,#msg-hote{display:none!important}}`;
  let bouton = null, pastille = null;
  function monterBouton(prof) {
    if (bouton) return;
    const st = document.createElement("style"); st.textContent = cssBouton; document.head.appendChild(st);
    bouton = document.createElement(prof ? "a" : "button");
    bouton.className = "msg-btn";
    if (prof) { bouton.href = "tableau-de-bord.html?onglet=messagerie"; bouton.title = "Messagerie et modération"; }
    else { bouton.type = "button"; bouton.title = "Écrire à ton professeur ou à ta classe"; bouton.onclick = () => ouvrir(); }
    bouton.innerHTML = `💬<span class="msg-txt"> ${prof ? "Messagerie" : "Messages"}</span><span class="msg-pastille" hidden></span>`;
    pastille = bouton.querySelector(".msg-pastille");
    placerBouton();
    new MutationObserver(placerBouton).observe(document.body, { childList: true, subtree: true });
  }
  function placerBouton() {
    const barre = document.getElementById("site-barre");
    if (barre) {
      if (bouton.parentNode !== barre) { const p = barre.querySelector(".cpt-puce"); barre.insertBefore(bouton, p || null); }
      const f = document.getElementById("msg-flottant"); if (f) f.remove();
      return;
    }
    if (bouton.isConnected) return;
    const f = document.createElement("div"); f.id = "msg-flottant"; f.appendChild(bouton); document.body.appendChild(f);
  }
  function majPastille(n, alerte) {
    if (!pastille) return;
    pastille.hidden = !n && !alerte;
    pastille.textContent = n ? (n > 9 ? "9+" : String(n)) : "!";
  }

  /* ---------- État de l'élève (écouté en direct) ---------- */
  let db = null, uid = null, moi = null, config = null, forum = { etat: "ouvert" }, fil = {}, arrets = [];
  const FB_ = () => window.FB;
  function demarrer(detail) {
    db = Compte.db; uid = detail.uid; moi = Object.assign({}, detail.eleve);
    monterBouton(false);
    const F = FB_();
    arrets.push(F.onSnapshot(F.doc(db, "eleves", uid), s => { if (s.exists()) { moi = Object.assign({ id: moi.id }, s.data()); maj(); } }, () => {}));
    arrets.push(F.onSnapshot(F.doc(db, "config", "messagerie"), s => { config = s.exists() ? s.data() : null; maj(); }, () => { config = null; maj(); }));
    if (moi.classe) arrets.push(F.onSnapshot(F.doc(db, "forums", moi.classe), s => { forum = s.exists() ? s.data() : { etat: "ouvert" }; maj(); }, () => {}));
    arrets.push(F.onSnapshot(F.doc(db, "fils", uid), s => { fil = s.exists() ? s.data() : {}; maj(); }, () => {}));
  }
  const signe = () => !!(config && moi && moi.reglement && moi.reglement.v === config.version);
  const etatForum = () => (forum && forum.etat) || "ouvert";
  const finPause = () => (moi && moi.pause ? ms(moi.pause) + PAUSE_MS : 0);
  const nonLuProf = () => ms(fil.dernierProf) > Math.max(ms(fil.luEleve), +(LS("msg-lu-prof-" + uid) || 0));
  const nonLuClasse = () => etatForum() !== "ferme" && ms(forum.dernier) > +(LS("msg-lu-classe-" + uid) || 0);
  function maj() {
    majPastille((nonLuProf() ? 1 : 0) + (nonLuClasse() ? 1 : 0), config && !signe());
    if (ouvert) { if (signe() && (!arretFil.length || abonneForum !== (etatForum() !== "ferme"))) abonner(); dessiner(); }
  }

  /* ---------- Fenêtre de la messagerie (Shadow DOM : à l'abri des styles des applications) ---------- */
  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box}
  .voile{position:fixed;inset:0;z-index:2147482500;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:14px;
    font-family:'Poppins',system-ui,-apple-system,'Segoe UI',sans-serif;color:#111b21;font-size:15px}
  .fen{position:relative;background:#fff;border-radius:20px;width:100%;max-width:1100px;height:min(92vh,900px);height:min(92dvh,900px);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.3)}
  .tete{display:flex;align-items:center;gap:12px;padding:12px 18px;background:linear-gradient(120deg,#008069,#00a884 60%,#25d366);color:#fff}
  .tete h1{margin:0;font-size:1.35rem;font-weight:800;flex:1}
  .x{border:0;background:rgba(255,255,255,.2);border-radius:50%;width:38px;height:38px;font-size:1.1rem;cursor:pointer;color:#fff}
  .x:hover{background:rgba(255,255,255,.35)}
  .corps{flex:1;min-height:0;padding:14px 18px;display:flex;flex-direction:column;gap:10px;background:#f0f2f5}
  /* Colonnes façon WhatsApp : conversations à gauche, fil à droite */
  .wa{flex:1;min-height:0;display:grid;grid-template-columns:300px 1fr}
  .liste{border-right:1px solid #e9edef;overflow-y:auto;background:#fff}
  .conv-el{display:flex;gap:12px;align-items:center;padding:12px 14px;cursor:pointer;border-bottom:1px solid #f0f2f5;border-left:4px solid transparent}
  .conv-el:hover{background:#f5f6f6}
  .conv-el.actif{background:#f0f2f5;border-left-color:#00a884}
  .conv-el .t2{flex:1;min-width:0}
  .conv-el .l1,.conv-el .l2{display:flex;align-items:center;gap:8px}
  .conv-el .nom{flex:1;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .conv-el .qd{font-size:.72rem;color:#667781}
  .conv-el.nl .qd{color:#25d366;font-weight:700}
  .conv-el .ap{flex:1;font-size:.84rem;color:#667781;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .conv-el.nl .ap{color:#111b21;font-weight:600}
  .bdg{background:#25d366;color:#fff;font-size:.72rem;font-weight:800;min-width:20px;height:20px;border-radius:10px;display:inline-grid;place-items:center;padding:0 6px}
  .av{flex:none;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:.9rem;color:#fff}
  .av.p{width:28px;height:28px;font-size:.62rem}
  .av.prof{background:linear-gradient(135deg,#7048e8,#3b82f6)}
  .av.groupe{background:linear-gradient(135deg,#00a884,#25d366);font-size:1.3rem}
  .conv{display:flex;flex-direction:column;min-width:0;min-height:0}
  .ctete{display:flex;align-items:center;gap:12px;padding:9px 16px;background:#f0f2f5;border-bottom:1px solid #e9edef}
  .ctete .t2{flex:1;min-width:0}
  .ctete b{display:block;font-size:1rem}
  .ctete span{font-size:.8rem;color:#667781}
  .fil{flex:1;min-height:0;overflow-y:auto;padding:12px 6%;display:flex;flex-direction:column;gap:3px;
    background-color:#efeae2;background-image:radial-gradient(rgba(120,100,70,.07) 1.2px,transparent 1.3px),radial-gradient(rgba(120,100,70,.05) 1.2px,transparent 1.3px);background-size:22px 22px;background-position:0 0,11px 11px}
  .vide,.info{margin:auto;background:#fff9c4;color:#54656f;font-size:.88rem;padding:8px 16px;border-radius:10px;text-align:center;box-shadow:0 1px .5px rgba(11,20,26,.13);max-width:85%;line-height:1.45}
  .info{margin:8px auto}
  .jour{align-self:center;background:#fff;color:#54656f;font-size:.75rem;font-weight:600;padding:4px 12px;border-radius:8px;box-shadow:0 1px .5px rgba(11,20,26,.13);margin:10px 0 4px;text-transform:capitalize}
  .ligne{display:flex;gap:6px;align-items:flex-end;max-width:80%}
  .ligne:not(.suite){margin-top:8px}
  .ligne.moi{align-self:flex-end}
  .ligne.suite .av{visibility:hidden}
  .bulle{position:relative;background:#fff;border-radius:10px;padding:6px 9px 4px;min-width:80px;box-shadow:0 1px .5px rgba(11,20,26,.13)}
  .moi .bulle{background:#d9fdd3}
  .ligne:not(.moi):not(.suite) .bulle{border-top-left-radius:0}
  .ligne.moi:not(.suite) .bulle{border-top-right-radius:0}
  .ligne:not(.moi):not(.suite) .bulle::before{content:"";position:absolute;left:-7px;top:0;border-style:solid;border-color:#fff #fff transparent transparent;border-width:0 8px 10px 0}
  .ligne.moi:not(.suite) .bulle::before{content:"";position:absolute;right:-7px;top:0;border-style:solid;border-color:#d9fdd3 transparent transparent #d9fdd3;border-width:0 0 10px 8px}
  .bot .bulle{background:#fff9c4}.bot .bulle::before{border-color:#fff9c4 #fff9c4 transparent transparent!important}
  .att .bulle{background:#fff4e6;outline:2px dashed #f59f00}.att.moi .bulle::before{display:none}
  .meta{font-size:.78rem;font-weight:700;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:1px}
  .badge{background:linear-gradient(135deg,#7048e8,#3b82f6);color:#fff;border-radius:6px;padding:0 6px;font-weight:700;font-size:.68rem}
  .txt{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.38}
  .h{float:right;font-size:.68rem;color:#667781;margin:6px 0 -2px 12px;white-space:nowrap}
  .h .vu{color:#53bdeb}
  .modo{font-weight:700;color:#b45309;font-style:normal;display:block;margin-bottom:2px;font-size:.85rem}
  .flag{border:0;background:none;cursor:pointer;color:#8696a0;font-size:.8rem;padding:0 2px}
  .flag:hover{color:#e03131}
  .supp{align-self:center;background:#fff;border-radius:8px;color:#667781;font-size:.8rem;padding:4px 12px;margin-top:6px;font-style:italic;box-shadow:0 1px .5px rgba(11,20,26,.13)}
  .bandeau{padding:10px 16px;font-size:.9rem;line-height:1.45;text-align:center}
  .bandeau.att{background:#fff4e6;color:#a64600}.bandeau.stop{background:#ffe3e3;color:#a61e1e}
  .barre{display:flex;align-items:flex-end;gap:10px;padding:10px 14px;background:#f0f2f5}
  .barre .zone{flex:1;display:flex;flex-direction:column;gap:2px}
  textarea{width:100%;resize:none;min-height:44px;max-height:140px;font:inherit;font-size:16px;padding:10px 14px;border:0;border-radius:22px;background:#fff;color:#111b21;outline:none}
  .cpt{color:#8696a0;font-size:.72rem;padding-left:14px}
  .go{flex:none;width:48px;height:48px;border-radius:50%;border:0;background:#00a884;color:#fff;font-size:1.2rem;cursor:pointer;box-shadow:0 2px 6px rgba(0,168,132,.35)}
  .go:hover{background:#008069}
  .go[disabled]{opacity:.5;cursor:default}
  .pied{font-size:.8rem;color:#54656f;padding:8px 18px;background:#fff;border-top:1px solid #e9edef}
  .pied a{color:#008069;cursor:pointer;text-decoration:underline;font-weight:600}
  .regl{flex:1;min-height:0;overflow-y:auto;background:#fff;border-radius:14px;padding:18px 22px;box-shadow:0 1px 3px rgba(11,20,26,.1)}
  .regl h2{margin:0 0 4px;font-size:1.25rem}.regl .sous{color:#667781;margin:0 0 10px;font-size:.92rem}
  .regl ol{padding-left:22px;margin:0}.regl li{margin:0 0 10px;line-height:1.45}
  .signer{display:flex;flex-direction:column;gap:10px;margin-top:10px;align-items:flex-start}
  .signer label{display:flex;gap:10px;align-items:flex-start;font-weight:600;cursor:pointer}
  .signer input{width:22px;height:22px;flex:none;margin-top:1px;accent-color:#00a884}
  .signer .go{width:auto;height:auto;border-radius:12px;padding:11px 20px;font:700 1rem inherit;font-family:inherit}
  .signer .cpt{padding:0;font-size:.85rem}
  .ok{color:#2b8a3e;font-weight:600}
  .modal{position:absolute;inset:0;background:rgba(15,23,42,.35);display:flex;align-items:center;justify-content:center;padding:14px}
  .modal .regl{max-width:640px;max-height:90%;box-shadow:0 10px 40px rgba(0,0,0,.25)}
  .fermer{align-self:flex-end;font:600 1rem inherit;font-family:inherit;border:2px solid #00a884;color:#008069;background:#fff;border-radius:12px;padding:9px 18px;cursor:pointer;margin-top:8px}
  .toast{position:absolute;left:50%;bottom:60px;transform:translateX(-50%);background:#008069;color:#fff;border-radius:12px;padding:10px 16px;font-size:.9rem;max-width:90%;box-shadow:0 6px 20px rgba(0,0,0,.2)}
  @media (max-width:760px){.voile{padding:0}.fen{border-radius:0;height:100vh;height:100dvh;max-width:none}.wa{grid-template-columns:1fr;grid-template-rows:auto 1fr}
    .liste{display:flex;border-right:0;border-bottom:1px solid #e9edef;overflow-x:auto}.conv-el{flex:1;min-width:200px;border-left:0;border-bottom:4px solid transparent;padding:8px 10px}
    .conv-el.actif{border-bottom-color:#00a884}.conv-el .av{width:38px;height:38px}.ctete{display:none}.fil{padding:10px 3%}.ligne{max-width:92%}}`;
  let hote = null, racine = null, ouvert = false, onglet = "prof", arretFil = [], msgsClasse = new Map(), msgsMiens = new Map(), msgsPrives = [], brouillon = { prof: "", classe: "" };
  let botMsg = null, toastT = 0, chargeClasse = false, chargePrive = false;
  const COUL = ["#4263eb", "#2b8a3e", "#c2255c", "#e8590c", "#0c8599", "#7048e8", "#5c940d", "#d6336c", "#1971c2", "#9c36b5"];
  const couleur = id => COUL[[...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % COUL.length];
  const initiales = id => esc(String(id).replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?");

  function ouvrir(o) {
    if (!db) return;
    if (o) onglet = o;
    if (!hote) {
      hote = document.createElement("div"); hote.id = "msg-hote";
      racine = hote.attachShadow({ mode: "open" });
      racine.addEventListener("click", clic);
      document.body.appendChild(hote);
    }
    ouvert = true; hote.style.display = "";
    abonner(); dessiner();
  }
  function fermer() { ouvert = false; if (hote) hote.style.display = "none"; desabonner(); botMsg = null; }
  document.addEventListener("keydown", e => { if (ouvert && e.key === "Escape") fermer(); });

  function desabonner() { arretFil.forEach(f => f()); arretFil = []; chargeClasse = chargePrive = false; }
  let abonneForum = false;
  function abonner() {
    desabonner();
    if (!signe()) return;
    const F = FB_(), C = F.collection;
    arretFil.push(F.onSnapshot(F.query(C(db, "prives"), F.where("eleve", "==", uid)), s => {
      msgsPrives = s.docs.map(d => Object.assign({ _id: d.id }, d.data())).sort((a, b) => (ms(a.date) || Infinity) - (ms(b.date) || Infinity));
      chargePrive = true; marquerLu(); dessiner();
    }, e => console.warn("Messagerie :", e)));
    abonneForum = etatForum() !== "ferme";
    if (abonneForum) {
      arretFil.push(F.onSnapshot(F.query(C(db, "forum"), F.where("classe", "==", moi.classe), F.where("statut", "in", ["visible", "supprime"])), s => {
        msgsClasse = new Map(s.docs.map(d => [d.id, Object.assign({ _id: d.id }, d.data())])); chargeClasse = true; marquerLu(); dessiner();
      }, e => console.warn("Messagerie :", e)));
      arretFil.push(F.onSnapshot(F.query(C(db, "forum"), F.where("auteur", "==", uid)), s => {
        msgsMiens = new Map(s.docs.map(d => [d.id, Object.assign({ _id: d.id }, d.data())])); dessiner();
      }, e => console.warn("Messagerie :", e)));
    }
  }
  function marquerLu() {
    if (!ouvert) return;
    if (onglet === "prof") {
      LS("msg-lu-prof-" + uid, String(Date.now()));
      if (nonLuProf() || !fil.luEleve) FB_().setDoc(FB_().doc(db, "fils", uid), { luEleve: FB_().serverTimestamp() }, { merge: true }).catch(() => {});
    } else LS("msg-lu-classe-" + uid, String(Math.max(Date.now(), ms(forum.dernier))));
    maj();
  }

  let etatDessine = "";
  function dessiner() {
    if (!ouvert || !racine) return;
    // On garde le texte en cours de frappe et la position dans le fil
    const ta = racine.querySelector("textarea"); if (ta) brouillon[onglet] = ta.value;
    const filEl = racine.querySelector(".fil"), enBas = !filEl || filEl.scrollHeight - filEl.scrollTop - filEl.clientHeight < 60, haut = filEl ? filEl.scrollTop : 0;
    const focus = ta && racine.activeElement === ta;
    const html = `<style>${CSS}</style><div class="voile"><div class="fen" role="dialog" aria-label="Messagerie">
      <div class="tete"><h1>💬 Messages</h1><button class="x" data-a="fermer" aria-label="Fermer">✕</button></div>
      ${!config ? `<div class="corps"><div class="vide">La messagerie n'est pas encore ouverte par ton professeur.</div></div>`
        : !signe() ? `<div class="corps">${reglement(true)}</div>`
        : `<div class="wa">${liste()}<div class="conv">${onglet === "prof" ? vueProf() : vueClasse()}</div></div>`}
      <div class="pied">📜 <a data-a="regl">Voir le règlement</a> · <a href="confidentialite.html" target="_blank">🔒 Données</a> · Les messages sont supprimés automatiquement après ${JOURS} jours. En cas de danger : <b>3114</b> · <b>112</b> · harcèlement : <b>3018</b>.</div>
      ${voirRegl ? `<div class="modal" data-a="fermerRegl">${reglement(false)}</div>` : ""}
      ${toastTexte ? `<div class="toast">${esc(toastTexte)}</div>` : ""}
    </div></div>`;
    if (html === etatDessine) return;
    etatDessine = html;
    racine.innerHTML = html;
    const t2 = racine.querySelector("textarea");
    if (t2) {
      t2.value = brouillon[onglet] || ""; compter(t2); if (focus) t2.focus();
      t2.oninput = () => { brouillon[onglet] = t2.value; compter(t2); };
      // Entrée envoie (clavier physique) ; Maj + Entrée = nouvelle ligne. Sur tablette/téléphone, Entrée va à la ligne.
      t2.onkeydown = ev => { if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && matchMedia("(pointer:fine)").matches) { ev.preventDefault(); envoyer(); } };
    }
    const f2 = racine.querySelector(".fil");
    if (f2) f2.scrollTop = enBas ? f2.scrollHeight : haut;
    const r = racine.querySelector(".regl[data-signe]");
    if (r) { const fin = () => { if (r.scrollHeight - r.scrollTop - r.clientHeight < 30) { const c = racine.querySelector("#lu"); if (c && c.disabled) { c.disabled = false; racine.querySelector(".lirefin").hidden = true; } } }; r.onscroll = fin; fin(); }
  }
  // Dates façon WhatsApp
  const hm = t => (ms(t) ? new Date(ms(t)) : new Date()).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const jourDe = t => { const d = new Date(ms(t) || Date.now()), a = new Date(); a.setHours(0, 0, 0, 0);
    const n = Math.round((a - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    return n === 0 ? "aujourd'hui" : n === 1 ? "hier" : n < 7 ? d.toLocaleDateString("fr-FR", { weekday: "long" }) : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" }); };
  const court = t => { const j = jourDe(t); return j === "aujourd'hui" ? hm(t) : j === "hier" ? "Hier" : Date.now() - (ms(t) || Date.now()) < 7 * 864e5 ? j.slice(0, 3) + "." : new Date(ms(t)).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }); };
  const coches = t => { const lu = ms(fil.luProf) && ms(fil.luProf) >= (ms(t) || Infinity); return `<span class="${lu ? "vu" : ""}" title="${lu ? "Lu par " + PROF : "Envoyé"}">✓✓</span>`; };
  const messagesClasse = () => { const tous = new Map(msgsClasse); msgsMiens.forEach((m, k) => tous.set(k, m)); return [...tous.values()].sort((a, b) => (ms(a.date) || Infinity) - (ms(b.date) || Infinity)); };
  const avProf = (p) => `<div class="av prof ${p ? "p" : ""}">MM</div>`;
  const avEleve = (id, p) => `<div class="av ${p ? "p" : ""}" style="background:${couleur(id)}">${initiales(id)}</div>`;
  function liste() {
    const p = onglet !== "prof" && nonLuProf(), c = onglet !== "classe" && nonLuClasse(), dp = msgsPrives[msgsPrives.length - 1];
    const lc = messagesClasse().filter(m => m.statut === "visible"), dc = lc[lc.length - 1];
    const nP = p ? Math.max(1, msgsPrives.filter(m => m.de === "prof" && (ms(m.date) || Infinity) > Math.max(ms(fil.luEleve), +(LS("msg-lu-prof-" + uid) || 0))).length) : 0;
    const apP = dp ? (dp.de === "eleve" ? coches(dp.date) + " " : "") + esc(dp.texte) : "Pose ta question à ton enseignant";
    const apC = etatForum() === "ferme" ? "🔒 Discussion fermée" : dc ? `${dc.auteur === uid ? "Toi" : esc(dc.auteur === "prof" ? PROF : dc.auteurId)} : ${esc(dc.texte)}` : "Entraide entre élèves";
    const el = (o, av, nom, ap, qd, n) => `<div class="conv-el ${onglet === o ? "actif" : ""} ${n ? "nl" : ""}" data-o="${o}" role="button" tabindex="0">${av}
      <div class="t2"><div class="l1"><span class="nom">${nom}</span><span class="qd">${qd}</span></div><div class="l2"><span class="ap">${ap}</span>${n ? `<span class="bdg">${n === true ? "●" : n}</span>` : ""}</div></div></div>`;
    return `<div class="liste">${el("prof", avProf(), PROF, apP, dp ? court(dp.date) : "", nP)}${el("classe", `<div class="av groupe">👥</div>`, `Classe ${esc(moi.classe || "")}`, apC, dc ? court(dc.date) : "", c ? true : 0)}</div>`;
  }
  // Fil de bulles : séparateurs de jour, bulles regroupées quand le même auteur enchaîne
  function fil_(l, rendu) {
    let jour = "", qui = "";
    return l.map(m => { const j = jourDe(m.date), sep = j !== jour ? `<div class="jour">${j}</div>` : ""; if (sep) qui = ""; jour = j;
      const r = rendu(m); if (!r.cle) { qui = ""; return sep + r.html; } const suite = r.cle === qui; qui = r.cle; return sep + r.html.replace("{suite}", suite ? "suite" : ""); }).join("");
  }
  let voirRegl = false, toastTexte = "";
  function reglement(aSigner) {
    const a = (config && config.articles) || Moderation.REGLEMENT.map(([t, x]) => ({ t, x }));
    const deja = moi && moi.reglement && config && moi.reglement.v !== config.version;
    return `<div class="regl" ${aSigner ? "data-signe" : ""}><h2>📜 Règlement de la messagerie</h2>
      <p class="sous">${aSigner ? (deja ? "<b>Le règlement a changé.</b> Lis-le jusqu’au bout et signe-le à nouveau pour continuer à utiliser la messagerie." : "Avant d’utiliser la messagerie, lis le règlement jusqu’au bout puis signe-le.") : "Il s’applique à tous les messages. Lis-le jusqu’au bout."}</p>
      <ol>${a.map(r => `<li><b>${esc(r.t)}.</b> ${esc(r.x)}</li>`).join("")}</ol>
      <p class="sous">🔒 Ce que deviennent tes messages et tes données : <a href="confidentialite.html" target="_blank">Données et confidentialité</a>.</p>
      ${aSigner ? `<div class="signer"><span class="cpt lirefin">⬇ Fais défiler jusqu’en bas pour pouvoir signer.</span>
        <label><input type="checkbox" id="lu" disabled> J’ai lu le règlement de la messagerie et je m’engage à le respecter.</label>
        <button class="go" data-a="signer">✍️ Je signe le règlement (${esc(moi.id)})</button><span class="cpt" id="errSigne"></span></div>`
        : `${moi && moi.reglement ? `<p class="ok">✔ Signé le ${heure(moi.reglement.le)}</p>` : ""}<div style="display:flex"><button class="fermer" data-a="fermerRegl">Fermer</button></div>`}</div>`;
  }
  function vueProf() {
    const l = msgsPrives;
    return `<div class="ctete">${avProf()}<div class="t2"><b>${PROF}</b><span>Ton enseignant · lui seul lit ce fil (un cours, ton compte, un souci…)</span></div></div>
      <div class="fil">${!chargePrive ? `<div class="vide">Chargement…</div>` : l.length ? fil_(l, m => ({ cle: m.de, html: bulle(m.de === "prof" ? { id: PROF, date: m.date, texte: m.texte } : { moi: true, id: moi.id, date: m.date, texte: m.texte, coches: true }) }))
        : `<div class="vide">Aucun message pour l’instant.<br>Pose ta question à ${PROF} : il te répondra ici.</div>`}</div>
      ${moi.actif === false ? "" : composer("Écris ton message à ton enseignant…", MAX_PROF)}`;
  }
  function vueClasse() {
    const e = etatForum();
    const tete = `<div class="ctete"><div class="av groupe">👥</div><div class="t2"><b>Discussion de classe ${esc(moi.classe || "")}</b><span>Entraide entre élèves · un bot modérateur veille et ${PROF} peut tout lire</span></div></div>`;
    if (e === "ferme") return tete + `<div class="fil"><div class="vide">🔒 <b>La discussion de classe est fermée</b> par ${PROF} (par exemple pendant une évaluation). Tu peux toujours écrire à ton enseignant.</div></div>`;
    const l = messagesClasse();
    let bas = "";
    if (moi.suspendu) bas = `<div class="bandeau stop">⛔ <b>Tu es suspendu(e) de la discussion de classe</b> par ${PROF}. Tu peux toujours lui écrire dans « ${PROF} ».</div>`;
    else if (e === "suspendu") bas = `<div class="bandeau att">⏸ <b>Discussion suspendue</b> par ${PROF} : tu peux lire les messages mais pas en écrire pour le moment.</div>`;
    else if (finPause() > Date.now()) { bas = `<div class="bandeau att">⏸ <b>Pause de 10 minutes</b> décidée par le bot modérateur : tu pourras écrire à nouveau à ${new Date(finPause()).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.</div>`; planifier(finPause() - Date.now() + 500); }
    else bas = composer("Écris à la classe (" + MAX_CLASSE + " caractères max.)…", MAX_CLASSE);
    return tete + `<div class="fil">${!chargeClasse ? `<div class="vide">Chargement…</div>` : l.length || botMsg ? fil_(l, m => {
        if (m.statut === "supprime") return { html: `<div class="supp">🗑 Message supprimé.</div>` };
        if (m.auteur === "prof") return { cle: "prof", html: bulle({ prof: true, groupe: true, id: PROF, date: m.date, texte: m.texte }) };
        if (m.auteur === uid) return { cle: uid, html: bulle({ moi: true, id: moi.id, date: m.date, texte: m.texte, att: m.statut === "retenu", refus: m.statut === "rejete" }) };
        return { cle: m.auteur, html: bulle({ groupe: true, id: m.auteurId, date: m.date, texte: m.texte, flag: m._id }) };
      }) + (botMsg ? bulle({ bot: true, groupe: true, id: "Bot modérateur", date: botMsg.date, texte: botMsg.texte }).replace("{suite}", "") : "")
      : `<div class="vide">Aucun message pour l’instant. Pose une question à la classe !</div>`}</div>` + bas;
  }
  function bulle(m) {
    // Dans la discussion de classe, les autres ont leur pastille et leur nom en couleur (comme un groupe WhatsApp)
    const av = !m.groupe || m.moi ? "" : m.prof ? avProf(true) : m.bot ? `<div class="av p" style="background:#fcc419">🤖</div>` : avEleve(m.id, true);
    const signale = m.flag && LS("msg-sig-" + m.flag);
    const nom = m.groupe && !m.moi ? `<b style="color:${m.prof ? "#5b3fd6" : m.bot ? "#a37400" : couleur(m.id)}">${esc(m.id)}</b>${m.prof ? `<span class="badge">Enseignant</span>` : ""}` : "";
    const drap = m.flag ? (signale ? `<span title="Message signalé" style="color:#e03131">⚑ signalé</span>` : `<button class="flag" data-sig="${esc(m.flag)}" title="Signaler ce message à ${PROF}">⚑</button>`) : "";
    return `<div class="ligne {suite} ${m.moi ? "moi" : ""} ${m.prof ? "prof" : ""} ${m.bot ? "bot" : ""} ${m.att || m.refus ? "att" : ""}">${av}<div class="bulle">
      ${nom || drap ? `<div class="meta">${nom}${drap}</div>` : ""}
      ${m.att ? `<span class="modo">⏳ Message en cours de modération</span>` : m.refus ? `<span class="modo">🗑 Message refusé par ${PROF}</span>` : ""}<div class="txt">${esc(m.texte)}<span class="h">${hm(m.date)}${m.coches ? " " + coches(m.date) : ""}</span></div></div></div>`;
  }
  function composer(ph, max) {
    return `<div class="barre"><div class="zone"><textarea rows="1" maxlength="${max}" placeholder="${esc(ph)}" aria-label="Ton message"></textarea><span class="cpt" data-max="${max}">0/${max}</span></div>
      <button class="go" data-a="envoyer" title="Envoyer" aria-label="Envoyer">➤</button></div>`;
  }
  function compter(ta) { const c = racine.querySelector(".cpt[data-max]"); if (c) c.textContent = ta.value.length + "/" + c.dataset.max;
    ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; }
  let minuteur = 0;
  function planifier(d) { clearTimeout(minuteur); minuteur = setTimeout(() => { etatDessine = ""; dessiner(); }, Math.min(d, 2 ** 31 - 1)); }
  function toast(t) { toastTexte = t; etatDessine = ""; dessiner(); clearTimeout(toastT); toastT = setTimeout(() => { toastTexte = ""; etatDessine = ""; dessiner(); }, 4000); }

  async function clic(e) {
    const o = e.target.closest("[data-o]");
    if (o) { onglet = o.dataset.o; botMsg = null; etatDessine = ""; marquerLu(); dessiner(); return; }
    const s = e.target.closest("[data-sig]");
    if (s) return signaler(s.dataset.sig);
    const a = e.target.closest("[data-a]");
    if (!a) return;
    if (a.dataset.a === "fermerRegl" && e.target !== a && a.classList.contains("modal")) return;   // clic dans la fenêtre du règlement
    switch (a.dataset.a) {
      case "fermer": return fermer();
      case "regl": voirRegl = true; etatDessine = ""; return dessiner();
      case "fermerRegl": voirRegl = false; etatDessine = ""; return dessiner();
      case "signer": return signer();
      case "envoyer": return envoyer();
    }
  }
  async function signer() {
    const c = racine.querySelector("#lu"), err = racine.querySelector("#errSigne");
    if (!c || !c.checked) { if (err) err.textContent = c && c.disabled ? "Lis d’abord le règlement jusqu’en bas." : "Coche la case pour signer."; return; }
    try {
      await FB_().updateDoc(FB_().doc(db, "eleves", uid), { reglement: { v: config.version, le: FB_().serverTimestamp() } });
      moi.reglement = { v: config.version, le: new Date() };
      etatDessine = ""; abonner(); dessiner(); toast("✔ Règlement signé : bienvenue dans la messagerie !");
    } catch (x) { console.warn(x); if (err) err.textContent = "Signature impossible pour le moment (connexion ?). Réessaie."; }
  }
  async function signaler(id) {
    if (!confirm(`Signaler ce message à ${PROF} ? Il pourra le vérifier et le supprimer.`)) return;
    const F = FB_();
    try {
      await F.setDoc(F.doc(db, "signalements", id + "_" + uid), { msg: id, par: uid, parId: moi.id, classe: moi.classe, date: F.serverTimestamp() });
      LS("msg-sig-" + id, "1"); etatDessine = ""; dessiner(); toast(`⚑ Message signalé à ${PROF}. Merci !`);
    } catch (x) { console.warn(x); toast("Signalement impossible pour le moment."); }
  }
  let envoiEnCours = false;
  async function envoyer() {
    const ta = racine.querySelector("textarea"); if (!ta || envoiEnCours) return;
    const texte = ta.value.trim(); if (!texte) return;
    const F = FB_(); envoiEnCours = true; racine.querySelector("[data-a=envoyer]").disabled = true;
    try {
      if (onglet === "prof") {
        await F.addDoc(F.collection(db, "prives"), { eleve: uid, eleveId: moi.id, classe: moi.classe || "", de: "eleve", texte: texte.slice(0, MAX_PROF), date: F.serverTimestamp() });
        F.setDoc(F.doc(db, "fils", uid), { dernierEleve: F.serverTimestamp() }, { merge: true }).catch(() => {});
      } else {
        const t = texte.slice(0, MAX_CLASSE);
        let retenu = Moderation.verifier(t).interdit;
        if (!retenu) {
          try {
            await F.setDoc(F.doc(F.collection(db, "forum")), { classe: moi.classe, auteur: uid, auteurId: moi.id, texte: t, date: F.serverTimestamp(), statut: "visible" });
            LS("msg-lu-classe-" + uid, String(Date.now() + 5000));
            F.setDoc(F.doc(db, "forums", moi.classe), { dernier: F.serverTimestamp() }, { merge: true }).catch(() => {});
          } catch (x) {
            if (x && x.code === "permission-denied" && etatForum() === "ouvert" && !moi.suspendu && !(finPause() > Date.now())) retenu = true;   // refusé par le bot des règles
            else throw x;
          }
        }
        if (retenu) {
          const n = (moi.retenus || 0) + 1, b = F.writeBatch(db);
          b.set(F.doc(F.collection(db, "forum")), { classe: moi.classe, auteur: uid, auteurId: moi.id, texte: t, date: F.serverTimestamp(), statut: "retenu" });
          b.update(F.doc(db, "eleves", uid), n >= 2 ? { retenus: F.increment(1), pause: F.serverTimestamp() } : { retenus: F.increment(1) });
          await b.commit();
          botMsg = { date: new Date(), texte: n >= 2
            ? `Ton message a été retenu : il ne respecte peut-être pas le règlement. ${PROF} va le vérifier. C’est au moins le 2e : pause de 10 minutes avant de pouvoir écrire à nouveau.`
            : `Avertissement : ton message a été retenu, il ne respecte peut-être pas le règlement. ${PROF} va le vérifier. Au prochain message retenu, ce sera une pause de 10 minutes.` };
        }
      }
      const ta2 = racine.querySelector("textarea"); if (ta2) ta2.value = "";
      brouillon[onglet] = ""; etatDessine = ""; dessiner();
    } catch (x) {
      console.warn("Messagerie :", x);
      toast(x && x.code === "permission-denied" ? "Message refusé : la discussion est peut-être suspendue ou fermée." : "Envoi impossible pour le moment (connexion ?).");
    } finally { envoiEnCours = false; const b = racine.querySelector("[data-a=envoyer]"); if (b) b.disabled = false; }
  }

  /* ---------- Prof (mode prof du site) : lien vers la messagerie du tableau de bord, avec le nombre de choses à traiter ---------- */
  function demarrerProf() {
    monterBouton(true);
    const F = FB_(), db2 = Compte.db;
    let a = 0, b = 0, c = 0;
    const m = () => majPastille(a + b + c, false);
    F.onSnapshot(F.query(F.collection(db2, "forum"), F.where("statut", "==", "retenu")), s => { a = s.size; m(); }, () => {});
    F.onSnapshot(F.collection(db2, "signalements"), s => { b = s.size; m(); }, () => {});
    F.onSnapshot(F.collection(db2, "fils"), s => { c = s.docs.filter(d => ms(d.data().dernierEleve) > ms(d.data().luProf)).length; m(); }, () => {});
  }

  function lancer() {
    if (!window.Compte || !window.FB || !window.Moderation) return;
    document.addEventListener("compte:pret", e => { if (!enProf()) demarrer(e.detail); });
    let profFait = false;
    const prof = () => { if (!profFait) { profFait = true; demarrerProf(); } };
    document.addEventListener("compte:prof", prof);
    if (enProf()) { const go = () => monterBouton(true); if (document.body) go(); else document.addEventListener("DOMContentLoaded", go); }
  }
  lancer();
  window.Messagerie = { ouvrir: o => ouvrir(o), fermer };
})();
