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
  .mp-grille{display:grid;grid-template-columns:1fr 1fr;gap:22px}
  @media (max-width:980px){.mp-grille{grid-template-columns:1fr}}
  .mp-grille .carte{margin-bottom:0;display:flex;flex-direction:column;min-width:0}
  .mp-fil{height:430px;overflow-y:auto;background:#f1f5fb;border:1px solid var(--bord);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:10px;margin:10px 0}
  .mp-b{max-width:88%;background:#fff;border:1px solid #d5dde8;border-radius:12px;padding:6px 10px;font-size:.9rem}
  .mp-b.prof{align-self:flex-end;background:#0f2a44;color:#fff;border-color:#0f2a44}
  .mp-b.retenu{border:2px dashed #f97316;background:#fff4e6}
  .mp-b.rejete,.mp-b.supprime{opacity:.6;background:#f8fafc;border-style:dashed}
  .mp-b .m{font-size:.75rem;color:#64748b;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .mp-b.prof .m{color:#cbd5e1}
  .mp-b .t{white-space:pre-wrap;overflow-wrap:anywhere}
  .mp-b button,.mp-mini{font:600 .75rem 'Poppins',system-ui,sans-serif;border:1px solid #cbd5e1;background:#fff;color:#1d1b33;border-radius:8px;padding:2px 8px;cursor:pointer}
  .mp-tag{font-size:.7rem;font-weight:700;border-radius:6px;padding:0 6px;background:#ffe8cc;color:#a64600}
  .mp-tag.gris{background:#e9ecef;color:#495057}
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
  #mpRegl{width:100%;min-height:260px;font:inherit;font-size:.9rem;padding:10px;border:2px solid var(--bord);border-radius:12px}`;

  let db, F, forum = [], prives = [], fils = {}, sign = [], forums = {}, config = null, refus = false;
  let classe = "", eleveChoisi = "", premier = true, avant = 0;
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
      <div class="mp-grille">
        <div class="carte"><h2>👥 Discussion de classe</h2>
          <div class="barre" style="margin:6px 0 0"><label for="mpClasse" style="margin:0">Classe</label><select id="mpClasse"></select></div>
          <div class="mp-etat" id="mpEtat"></div>
          <div class="mp-fil" id="mpForum"></div>
          <div class="mp-envoi"><textarea id="mpTexteClasse" maxlength="1000" placeholder="Écrire à toute la classe (signé ${PROF})…"></textarea><button class="btn violet" type="button" id="mpEnvoyerClasse">Envoyer ➤</button></div>
        </div>
        <div class="carte"><h2>🗨️ Messages privés</h2>
          <p class="sous" style="margin:0 0 8px">Chaque élève ne peut écrire qu'à toi : ils ne peuvent pas s'écrire entre eux.</p>
          <div class="barre" style="margin:0"><label for="mpEleves" style="margin:0">Élève</label><select id="mpEleves" style="min-width:220px"></select><span class="doux" id="mpNonLus"></span></div>
          <div id="mpEleveInfo" class="doux" style="margin-top:8px;font-size:.88rem"></div>
          <div class="mp-fil" id="mpPrive"></div>
          <div class="mp-envoi"><textarea id="mpTextePrive" maxlength="1000" placeholder="Répondre à l'élève…"></textarea><button class="btn violet" type="button" id="mpEnvoyerPrive">Envoyer ➤</button></div>
        </div>
      </div>
      <div class="carte" style="margin-top:22px"><h2>📜 Règlement de la messagerie</h2><div id="mpSignatures" class="sous"></div>
        <p class="sous">Un article par ligne : <b>Titre | texte</b>. Publier une nouvelle version oblige chaque élève à le relire et à le signer à nouveau.</p>
        <textarea id="mpRegl"></textarea><div class="barre" style="margin-top:10px"><button class="btn violet" type="button" id="mpPublier">Publier cette version (nouvelle signature)</button><span class="doux" id="mpInfoRegl"></span></div></div>`;
    $("mpCopier").onclick = () => navigator.clipboard.writeText($("mpTexteRegles").textContent).then(() => ($("mpCopier").textContent = "✓ Copié"));
    $("mpClasse").onchange = () => { classe = $("mpClasse").value; dessinerForum(); };
    $("mpEnvoyerClasse").onclick = envoyerClasse;
    $("mpEnvoyerPrive").onclick = envoyerPrive;
    $("mpPublier").onclick = publierReglement;
    $("vueMessagerie").addEventListener("click", actions);
    $("mpEleves").onchange = () => { eleveChoisi = $("mpEleves").value; dessinerPrive(true); };

    const erreur = e => {
      console.warn("Messagerie :", e);
      if (e && e.code === "permission-denied" && !refus) { refus = true; $("mpTexteRegles").textContent = TDB.regles(); $("mpRegles").classList.remove("cache"); }
    };
    F.onSnapshot(F.collection(db, "forum"), s => { forum = s.docs.map(d => Object.assign({ _id: d.id }, d.data())); tout(); }, erreur);
    F.onSnapshot(F.collection(db, "prives"), s => { prives = s.docs.map(d => Object.assign({ _id: d.id }, d.data())); dessinerPrive(); dessinerEleves(); }, erreur);
    F.onSnapshot(F.collection(db, "fils"), s => { fils = {}; s.forEach(d => (fils[d.id] = d.data())); dessinerEleves(); compter(); }, erreur);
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
    document.addEventListener("tdb:eleves", () => { majClasses(); dessinerEleves(); dessinerSignatures(); dessinerModo(); });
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
      lignes.push(`<tr><td><b>${esc(m.auteurId)}</b>${e.suspendu ? ` <span class="mp-tag">suspendu</span>` : ""}<div class="doux">${esc(m.classe)}</div></td><td>${quand(m.date)}</td>
        <td><span class="mp-tag">🤖 retenu par le bot</span><div class="t">${esc(m.texte)}</div></td>
        <td><div class="mp-actions"><button class="btn vert" data-act="publier" data-id="${m._id}">✅ Publier quand même</button><button class="btn rouge" data-act="rejeter" data-id="${m._id}">🗑 Supprimer</button>${boutonSusp(m.auteur)}</div></td></tr>`);
    });
    Object.entries(groupesSign()).forEach(([id, l]) => {
      const m = forum.find(x => x._id === id);
      if (!m) return;
      lignes.push(`<tr><td><b>${esc(m.auteurId)}</b><div class="doux">${esc(m.classe)}</div></td><td>${quand(m.date)}</td>
        <td><span class="mp-tag">⚑ signalé par ${l.map(x => esc(x.parId)).join(", ")}</span> <span class="doux">${quand(l[0].date)}</span><div class="t">${esc(m.texte) || `<i class="doux">(déjà supprimé)</i>`}</div></td>
        <td><div class="mp-actions">${m.statut === "visible" ? `<button class="btn rouge" data-act="supprimer" data-id="${id}">🗑 Supprimer le message</button>` : ""}<button class="btn" data-act="ignorer" data-id="${id}">👍 Laisser (ignorer)</button>${m.auteur !== "prof" ? boutonSusp(m.auteur) : ""}</div></td></tr>`);
    });
    const susp = eleves().filter(e => e.suspendu);
    $("mpModo").innerHTML = (lignes.length ? `<div style="overflow:auto"><table class="mp-modo"><thead><tr><th>Élève</th><th>Date et heure</th><th>Message</th><th>Décision</th></tr></thead><tbody>${lignes.join("")}</tbody></table></div>`
      : `<p class="ok" style="margin:0">✔ Rien à modérer pour le moment.</p>`)
      + (susp.length ? `<p style="margin:14px 0 0"><b>Élèves suspendus de la discussion :</b> ${susp.map(e => `${esc(e.id)} <button class="mp-mini" data-act="lever" data-uid="${e.uid}">Lever</button>`).join(" · ")}</p>` : "");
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
    el.innerHTML = l.length ? l.map(m => {
      const tag = { retenu: `<span class="mp-tag">🤖 retenu</span>`, rejete: `<span class="mp-tag gris">refusé</span>`, supprime: `<span class="mp-tag gris">supprimé</span>` }[m.statut] || "";
      const n = sign.filter(x => x.msg === m._id).length;
      return `<div class="mp-b ${m.auteur === "prof" ? "prof" : ""} ${m.statut}"><div class="m"><b>${esc(m.auteur === "prof" ? PROF : m.auteurId)}</b><span>${quand(m.date)}</span>${tag}${n ? `<span class="mp-tag">⚑ ${n}</span>` : ""}
        ${m.statut === "visible" ? `<button data-act="supprimer" data-id="${m._id}" title="Supprimer ce message">🗑</button>` : ""}
        ${m.statut === "retenu" ? `<button data-act="publier" data-id="${m._id}">Publier</button><button data-act="rejeter" data-id="${m._id}">Supprimer</button>` : ""}</div>
        <div class="t">${esc(m.texte) || "<i>Message supprimé.</i>"}</div></div>`;
    }).join("") : `<p class="doux" style="margin:auto">Aucun message dans cette classe.</p>`;
    if (bas) el.scrollTop = el.scrollHeight;
  }
  async function envoyerClasse() {
    const t = $("mpTexteClasse").value.trim(); if (!t || !classe) return;
    $("mpEnvoyerClasse").disabled = true;
    try {
      await F.addDoc(F.collection(db, "forum"), { classe, auteur: "prof", auteurId: PROF, texte: t, date: F.serverTimestamp(), statut: "visible" });
      await F.setDoc(F.doc(db, "forums", classe), { dernier: F.serverTimestamp() }, { merge: true });
      $("mpTexteClasse").value = "";
    } catch (e) { alert("Envoi impossible : " + (e.code || e.message)); }
    $("mpEnvoyerClasse").disabled = false;
  }

  /* ---------- Messages privés ---------- */
  function dessinerEleves() {
    if (!$("mpEleves")) return;
    const l = eleves().filter(e => e.actif !== false).map(e => ({ e, f: fils[e.uid] || {} }))
      .sort((a, b) => Math.max(ms(b.f.dernierEleve), ms(b.f.dernierProf)) - Math.max(ms(a.f.dernierEleve), ms(a.f.dernierProf)) || String(a.e.id).localeCompare(String(b.e.id), "fr", { numeric: true }));
    if ((!eleveChoisi || !l.some(x => x.e.uid === eleveChoisi)) && l.length) eleveChoisi = l[0].e.uid;
    // Menu déroulant : d'abord les élèves qui t'ont écrit (non lu), puis les conversations récentes, puis tous les autres
    const nonLu = x => ms(x.f.dernierEleve) > ms(x.f.luProf), conv = x => ms(x.f.dernierEleve) || ms(x.f.dernierProf);
    const opt = ({ e, f }) => `<option value="${e.uid}">${nonLu({ f }) ? "🔴 " : ""}${esc(e.id)}${e.classe ? ` (${esc(e.classe)})` : ""}${nonLu({ f }) ? " — nouveau message" : ""}</option>`;
    const g1 = l.filter(nonLu), g2 = l.filter(x => !nonLu(x) && conv(x)), g3 = l.filter(x => !nonLu(x) && !conv(x)).sort((a, b) => String(a.e.id).localeCompare(String(b.e.id), "fr", { numeric: true }));
    const groupe = (t, g) => g.length ? `<optgroup label="${t}">${g.map(opt).join("")}</optgroup>` : "";
    const sel = $("mpEleves");
    sel.innerHTML = groupe("Nouveaux messages", g1) + groupe("Conversations", g2) + groupe("Autres élèves", g3) || `<option value="">Aucun élève</option>`;
    sel.value = eleveChoisi;
    $("mpNonLus").textContent = g1.length ? `🔴 ${g1.length} élève${g1.length > 1 ? "s" : ""} t'${g1.length > 1 ? "ont" : "a"} écrit` : "";
  }
  function dessinerPrive(lire) {
    if (!$("mpPrive")) return;
    const e = parUid(eleveChoisi);
    $("mpEleveInfo").innerHTML = e ? `<b>${esc(e.id)}</b> · ${esc(e.classe)} · règlement ${e.reglement && config && e.reglement.v === config.version ? `<span class="ok">signé le ${quand(e.reglement.le)}</span>` : `<span class="faible">non signé</span>`}
      · messages retenus : ${e.retenus || 0} · ${boutonSusp(e.uid)}` : "";
    const l = prives.filter(m => m.eleve === eleveChoisi).sort((a, b) => (ms(a.date) || Infinity) - (ms(b.date) || Infinity));
    const el = $("mpPrive");
    el.innerHTML = l.length ? l.map(m => `<div class="mp-b ${m.de === "prof" ? "prof" : ""}"><div class="m"><b>${esc(m.de === "prof" ? PROF : m.eleveId)}</b><span>${quand(m.date)}</span></div><div class="t">${esc(m.texte)}</div></div>`).join("")
      : `<p class="doux" style="margin:auto">Aucun message avec cet élève.</p>`;
    el.scrollTop = el.scrollHeight;
    dessinerEleves();
    const f = fils[eleveChoisi];
    const vu = !$("vueMessagerie").classList.contains("cache");
    if (eleveChoisi && f && ms(f.dernierEleve) > ms(f.luProf) && (lire || vu))
      F.setDoc(F.doc(db, "fils", eleveChoisi), { luProf: F.serverTimestamp() }, { merge: true }).catch(() => {});
  }
  async function envoyerPrive() {
    const t = $("mpTextePrive").value.trim(), e = parUid(eleveChoisi); if (!t || !e) return;
    $("mpEnvoyerPrive").disabled = true;
    try {
      await F.addDoc(F.collection(db, "prives"), { eleve: e.uid, eleveId: e.id, classe: e.classe || "", de: "prof", texte: t, date: F.serverTimestamp() });
      await F.setDoc(F.doc(db, "fils", e.uid), { dernierProf: F.serverTimestamp(), luProf: F.serverTimestamp() }, { merge: true });
      $("mpTextePrive").value = "";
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
