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
  .msg-btn .msg-pastille{min-width:18px;height:18px;padding:0 5px;border-radius:99px;background:#e03131;color:#fff;font-size:.72rem;display:inline-grid;place-items:center}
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
    if (ouvert) dessiner();
  }

  /* ---------- Fenêtre de la messagerie (Shadow DOM : à l'abri des styles des applications) ---------- */
  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box}
  .voile{position:fixed;inset:0;z-index:2147482500;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:14px;
    font-family:'Poppins',system-ui,-apple-system,'Segoe UI',sans-serif;color:#1e293b;font-size:15px}
  .fen{background:#eef2f7;border-radius:20px;width:100%;max-width:1100px;height:min(92vh,900px);height:min(92dvh,900px);display:flex;flex-direction:column;padding:16px 20px;box-shadow:0 20px 60px rgba(0,0,0,.3)}
  .tete{display:flex;align-items:center;gap:12px;margin-bottom:10px}
  .tete h1{margin:0;font-size:1.7rem;font-weight:800;color:#0f2a44;flex:1}
  .x{border:0;background:#fff;border-radius:12px;width:40px;height:40px;font-size:1.2rem;cursor:pointer;color:#334155}
  .onglets{display:flex;gap:6px}
  .onglets button{font:600 .98rem inherit;font-family:inherit;border:1px solid #d5dde8;border-bottom:0;border-radius:12px 12px 0 0;padding:10px 16px;cursor:pointer;background:#dbe7f5;color:#0f2a44;position:relative}
  .onglets button.actif{background:#fff}
  .onglets .pt{display:inline-block;width:9px;height:9px;border-radius:50%;background:#e03131;margin-left:6px;vertical-align:middle}
  .corps{flex:1;min-height:0;background:#fff;border-radius:0 14px 14px 14px;padding:12px 14px;display:flex;flex-direction:column;gap:10px}
  .intro{color:#475569;font-size:.92rem;line-height:1.4}
  .fil{flex:1;min-height:0;overflow-y:auto;background:#f1f5fb;border:1px solid #d5dde8;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:12px}
  .vide{margin:auto;color:#64748b;text-align:center}
  .ligne{display:flex;gap:10px;align-items:flex-end;max-width:85%}
  .ligne.moi{align-self:flex-end;flex-direction:row-reverse}
  .av{flex:none;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:.8rem;color:#fff;border:2px solid #fff;box-shadow:0 0 0 1px #cbd5e1}
  .bulle{background:#fff;border:1px solid #d5dde8;border-radius:14px;padding:7px 12px;min-width:0}
  .moi .bulle{background:#fff4e0;border-color:#f6d9a8}
  .prof .bulle{background:#0f2a44;color:#fff;border-color:#0f2a44}
  .bot .bulle{background:#e8f0fb;border:1px dashed #a9bfdc}
  .att .bulle{background:#f8fafc;border:1px dashed #94a3b8;color:#64748b}
  .meta{font-size:.75rem;color:#64748b;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:2px}
  .prof .meta{color:#cbd5e1}
  .meta b{color:#334155;font-weight:700}.prof .meta b{color:#fff}
  .badge{background:#fcc419;color:#0f2a44;border-radius:6px;padding:0 6px;font-weight:700;font-size:.7rem}
  .txt{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.4}
  .att .txt{font-style:italic}
  .modo{font-weight:700;color:#b45309;font-style:normal;display:block;margin-bottom:2px}
  .flag{border:0;background:none;cursor:pointer;color:#64748b;font-size:.8rem;padding:0 2px}
  .flag:hover{color:#e03131}
  .supp{align-self:center;border:1px dashed #cbd5e1;border-radius:8px;background:#f8fafc;color:#64748b;font-size:.82rem;padding:4px 12px}
  .bandeau{border-radius:12px;padding:10px 14px;font-size:.92rem;line-height:1.45}
  .bandeau.info{background:#e7f5ff;color:#1864ab}.bandeau.att{background:#fff4e6;color:#a64600}.bandeau.stop{background:#ffe3e3;color:#a61e1e}
  textarea{width:100%;resize:vertical;min-height:62px;max-height:180px;font:inherit;font-size:16px;padding:10px 12px;border:2px solid #cbd5e1;border-radius:12px;background:#fff;color:#1e293b}
  textarea:focus{outline:none;border-color:#f97316}
  .envoi{display:flex;align-items:center;justify-content:space-between;gap:10px}
  .cpt{color:#64748b;font-size:.85rem}
  .go{font:700 1rem inherit;font-family:inherit;border:0;border-radius:12px;padding:11px 20px;background:#f97316;color:#1e293b;cursor:pointer;box-shadow:0 3px 0 #c2410c}
  .go[disabled]{opacity:.5;cursor:default}
  .pied{font-size:.85rem;color:#475569;margin-top:10px}
  .pied a{color:#1c4ed8;cursor:pointer;text-decoration:underline}
  .regl{flex:1;min-height:0;overflow-y:auto;background:#fff;border:1px solid #d5dde8;border-radius:12px;padding:16px 20px}
  .regl h2{margin:0 0 4px;font-size:1.25rem}.regl .sous{color:#64748b;margin:0 0 10px;font-size:.92rem}
  .regl ol{padding-left:22px;margin:0}.regl li{margin:0 0 10px;line-height:1.45}
  .signer{display:flex;flex-direction:column;gap:10px;margin-top:10px}
  .signer label{display:flex;gap:10px;align-items:flex-start;font-weight:600;cursor:pointer}
  .signer input{width:22px;height:22px;flex:none;margin-top:1px}
  .ok{color:#2b8a3e;font-weight:600}
  .modal{position:absolute;inset:0;background:rgba(15,23,42,.35);display:flex;align-items:center;justify-content:center;padding:14px;border-radius:20px}
  .modal .regl{max-width:640px;max-height:90%;box-shadow:0 10px 40px rgba(0,0,0,.25)}
  .fermer{align-self:flex-end;font:600 1rem inherit;font-family:inherit;border:1px solid #cbd5e1;background:#fff;border-radius:12px;padding:9px 18px;cursor:pointer;margin-top:8px}
  .toast{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);background:#0f2a44;color:#fff;border-radius:12px;padding:10px 16px;font-size:.9rem;max-width:90%}
  @media (max-width:700px){.fen{padding:10px}.tete h1{font-size:1.3rem}.ligne{max-width:95%}}`;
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
  function abonner() {
    desabonner();
    if (!signe()) return;
    const F = FB_(), C = F.collection;
    if (onglet === "prof") {
      arretFil.push(F.onSnapshot(F.query(C(db, "prives"), F.where("eleve", "==", uid)), s => {
        msgsPrives = s.docs.map(d => Object.assign({ _id: d.id }, d.data())).sort((a, b) => (ms(a.date) || Infinity) - (ms(b.date) || Infinity));
        chargePrive = true; marquerLu(); dessiner();
      }, e => console.warn("Messagerie :", e)));
    } else if (etatForum() !== "ferme") {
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
      <div class="tete"><h1>Messages</h1><button class="x" data-a="fermer" aria-label="Fermer">✕</button></div>
      ${signe() ? onglets() : ""}
      <div class="corps">${!config ? `<div class="vide">La messagerie n'est pas encore ouverte par ton professeur.</div>` : !signe() ? reglement(true) : onglet === "prof" ? vueProf() : vueClasse()}</div>
      <div class="pied">📜 <a data-a="regl">Voir le règlement</a> · Les messages sont supprimés automatiquement après ${JOURS} jours. En cas de danger : <b>3114</b> · <b>112</b> · harcèlement : <b>3018</b>.</div>
      ${voirRegl ? `<div class="modal" data-a="fermerRegl">${reglement(false)}</div>` : ""}
      ${toastTexte ? `<div class="toast">${esc(toastTexte)}</div>` : ""}
    </div></div>`;
    if (html === etatDessine) return;
    etatDessine = html;
    racine.innerHTML = html;
    const t2 = racine.querySelector("textarea");
    if (t2) { t2.value = brouillon[onglet] || ""; compter(t2); if (focus) t2.focus(); t2.oninput = () => { brouillon[onglet] = t2.value; compter(t2); }; }
    const f2 = racine.querySelector(".fil");
    if (f2) f2.scrollTop = enBas ? f2.scrollHeight : haut;
    const r = racine.querySelector(".regl[data-signe]");
    if (r) { const fin = () => { if (r.scrollHeight - r.scrollTop - r.clientHeight < 30) { const c = racine.querySelector("#lu"); if (c && c.disabled) { c.disabled = false; racine.querySelector(".lirefin").hidden = true; } } }; r.onscroll = fin; fin(); }
  }
  function onglets() {
    const p = nonLuProf(), c = nonLuClasse();
    return `<div class="onglets"><button data-o="prof" class="${onglet === "prof" ? "actif" : ""}">🗨️ Mon enseignant${p && onglet !== "prof" ? `<span class="pt"></span>` : ""}</button>
      <button data-o="classe" class="${onglet === "classe" ? "actif" : ""}">👥 Discussion de classe${c && onglet !== "classe" ? `<span class="pt"></span>` : ""}</button></div>`;
  }
  let voirRegl = false, toastTexte = "";
  function reglement(aSigner) {
    const a = (config && config.articles) || Moderation.REGLEMENT.map(([t, x]) => ({ t, x }));
    const deja = moi && moi.reglement && config && moi.reglement.v !== config.version;
    return `<div class="regl" ${aSigner ? "data-signe" : ""}><h2>📜 Règlement de la messagerie</h2>
      <p class="sous">${aSigner ? (deja ? "<b>Le règlement a changé.</b> Lis-le jusqu’au bout et signe-le à nouveau pour continuer à utiliser la messagerie." : "Avant d’utiliser la messagerie, lis le règlement jusqu’au bout puis signe-le.") : "Il s’applique à tous les messages. Lis-le jusqu’au bout."}</p>
      <ol>${a.map(r => `<li><b>${esc(r.t)}.</b> ${esc(r.x)}</li>`).join("")}</ol>
      ${aSigner ? `<div class="signer"><span class="cpt lirefin">⬇ Fais défiler jusqu’en bas pour pouvoir signer.</span>
        <label><input type="checkbox" id="lu" disabled> J’ai lu le règlement de la messagerie et je m’engage à le respecter.</label>
        <button class="go" data-a="signer">✍️ Je signe le règlement (${esc(moi.id)})</button><span class="cpt" id="errSigne"></span></div>`
        : `${moi && moi.reglement ? `<p class="ok">✔ Signé le ${heure(moi.reglement.le)}</p>` : ""}<div style="display:flex"><button class="fermer" data-a="fermerRegl">Fermer</button></div>`}</div>`;
  }
  function vueProf() {
    const l = msgsPrives;
    return `<div class="intro"><b>Un souci ?</b> Un cours, ton compte, un camarade… Écris ici : seul ${PROF} lit ce fil.</div>
      <div class="fil">${!chargePrive ? `<div class="vide">Chargement…</div>` : l.length ? l.map(m => bulle(m.de === "prof" ? { prof: true, id: PROF, date: m.date, texte: m.texte } : { moi: true, id: moi.id, date: m.date, texte: m.texte })).join("")
        : `<div class="vide">Aucun message pour l’instant.<br>Pose ta question à ${PROF} : il te répondra ici.</div>`}</div>
      ${moi.actif === false ? "" : composer("Écris ton message à ton enseignant…", MAX_PROF)}`;
  }
  function vueClasse() {
    const e = etatForum();
    const intro = `<div class="intro"><b>Entraide entre élèves.</b> Un <b>bot modérateur</b> retient les messages interdits et prévient ${PROF}, qui peut tout lire. Classe ${esc(moi.classe || "")}.</div>`;
    if (e === "ferme") return intro + `<div class="bandeau stop">🔒 <b>La discussion de classe est fermée</b> par ${PROF} (par exemple pendant une évaluation). Tu peux toujours écrire à ton enseignant.</div><div class="fil"><div class="vide">Discussion fermée.</div></div>`;
    const tous = new Map(msgsClasse); msgsMiens.forEach((m, k) => tous.set(k, m));
    const l = [...tous.values()].sort((a, b) => (ms(a.date) || Infinity) - (ms(b.date) || Infinity));
    let bas = "";
    if (moi.suspendu) bas = `<div class="bandeau stop">⛔ <b>Tu es suspendu(e) de la discussion de classe</b> par ${PROF}. Tu peux toujours lui écrire dans « Mon enseignant ».</div>`;
    else if (e === "suspendu") bas = `<div class="bandeau att">⏸ <b>Discussion suspendue</b> par ${PROF} : tu peux lire les messages mais pas en écrire pour le moment.</div>`;
    else if (finPause() > Date.now()) { bas = `<div class="bandeau att">⏸ <b>Pause de 10 minutes</b> décidée par le bot modérateur : tu pourras écrire à nouveau à ${new Date(finPause()).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.</div>`; planifier(finPause() - Date.now() + 500); }
    else bas = composer("Écris à la classe (" + MAX_CLASSE + " caractères max.)…", MAX_CLASSE);
    return intro + `<div class="fil">${!chargeClasse ? `<div class="vide">Chargement…</div>` : l.length || botMsg ? l.map(m => {
        if (m.statut === "supprime") return `<div class="supp">🗑 Message supprimé.</div>`;
        if (m.auteur === "prof") return bulle({ prof: true, id: PROF, date: m.date, texte: m.texte });
        if (m.auteur === uid) return bulle({ moi: true, id: moi.id, date: m.date, texte: m.texte, att: m.statut === "retenu", refus: m.statut === "rejete" });
        return bulle({ id: m.auteurId, date: m.date, texte: m.texte, flag: m._id });
      }).join("") + (botMsg ? bulle({ bot: true, id: "Bot modérateur", date: botMsg.date, texte: botMsg.texte }) : "")
      : `<div class="vide">Aucun message pour l’instant. Pose une question à la classe !</div>`}</div>` + bas;
  }
  function bulle(m) {
    const av = m.prof ? `<div class="av" style="background:#0f2a44;box-shadow:0 0 0 2px #fcc419">MM</div>` : m.bot ? `<div class="av" style="background:#e8f0fb">🤖</div>` : `<div class="av" style="background:${couleur(m.id)}">${initiales(m.id)}</div>`;
    const signale = m.flag && LS("msg-sig-" + m.flag);
    return `<div class="ligne ${m.moi ? "moi" : ""} ${m.prof ? "prof" : ""} ${m.bot ? "bot" : ""} ${m.att || m.refus ? "att" : ""}">${av}<div class="bulle">
      <div class="meta"><b>${esc(m.id)}</b>${m.prof ? `<span class="badge">Enseignant</span>` : ""}<span>${heure(m.date)}</span>
      ${m.flag ? (signale ? `<span title="Message signalé">⚑ signalé</span>` : `<button class="flag" data-sig="${esc(m.flag)}" title="Signaler ce message à ${PROF}">⚑</button>`) : ""}</div>
      ${m.att ? `<span class="modo">⏳ Message en cours de modération</span>` : m.refus ? `<span class="modo">🗑 Message refusé par ${PROF}</span>` : ""}<div class="txt">${esc(m.texte)}</div></div></div>`;
  }
  function composer(ph, max) {
    return `<textarea maxlength="${max}" placeholder="${esc(ph)}" aria-label="Ton message"></textarea>
      <div class="envoi"><span class="cpt" data-max="${max}">0/${max}</span><button class="go" data-a="envoyer">Envoyer ➤</button></div>`;
  }
  function compter(ta) { const c = racine.querySelector(".cpt[data-max]"); if (c) c.textContent = ta.value.length + "/" + c.dataset.max; }
  let minuteur = 0;
  function planifier(d) { clearTimeout(minuteur); minuteur = setTimeout(() => { etatDessine = ""; dessiner(); }, Math.min(d, 2 ** 31 - 1)); }
  function toast(t) { toastTexte = t; etatDessine = ""; dessiner(); clearTimeout(toastT); toastT = setTimeout(() => { toastTexte = ""; etatDessine = ""; dessiner(); }, 4000); }

  async function clic(e) {
    const o = e.target.closest("[data-o]");
    if (o) { onglet = o.dataset.o; botMsg = null; etatDessine = ""; abonner(); dessiner(); return; }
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
