/* Tableau de bord prof : onglet « 📝 Quiz notés ».
   - Importer les quiz (fichiers HTML de l'enseignant) : ils sont rangés dans la base, jamais sur le site public.
   - Ouvrir un quiz pour une classe le jour de l'évaluation, le fermer ensuite (fermé = invisible pour les élèves).
   - Aperçu : le quiz exactement comme le verront les élèves (même présentation pour tous les quiz).
   - Notes : par quiz et par élève (seul ou en groupe), sorties de la page, quiz recommencé ; export tableur ;
     « Repasser » efface la note d'un élève pour qu'il puisse refaire le quiz. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const virgule = n => (n === undefined || n === null || n === "") ? "" : String(n).replace(".", ",");
  const ms = t => (t && t.toMillis ? t.toMillis() : 0);
  const quand = t => { const m = ms(t); if (!m) return "—"; const d = new Date(m);
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); };
  const coul = n => n >= 14 ? "bon" : n >= 10 ? "moyen" : "faible";
  const MAX = 900000;                                   // taille maximale d'un quiz (limite d'un document de la base : 1 Mo)

  let db, quiz = [], notes = [], choisi = "", refus = false;

  const css = `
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
  .qp-apercu-fermer{position:fixed;bottom:16px;right:16px;box-shadow:0 6px 20px rgba(0,0,0,.25);z-index:2147483601;font:700 .95rem 'Poppins',system-ui,sans-serif;border:0;border-radius:12px;padding:10px 16px;background:#1d1b33;color:#fff;cursor:pointer}
  ${window.QuizMoteur ? QuizMoteur.CSS_CADRE : ""}`;

  function demarrer() {
    db = TDB.db;
    const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
    // Onglet
    const nav = document.querySelector(".onglets");
    const b = document.createElement("button");
    b.type = "button"; b.dataset.onglet = "quiz"; b.innerHTML = "📝 Quiz notés";
    nav.insertBefore(b, nav.querySelector('[data-onglet="messagerie"]'));
    const sec = document.createElement("section");
    sec.dataset.vue = "quiz"; sec.className = "cache"; sec.id = "vueQuiz";
    $("vueMessagerie").before(sec);
    b.onclick = () => {
      document.querySelectorAll("[data-onglet]").forEach(x => x.classList.toggle("actif", x === b));
      document.querySelectorAll("[data-vue]").forEach(x => x.classList.toggle("cache", x.dataset.vue !== "quiz"));
    };
    const st = document.createElement("style");
    st.textContent = `.onglets [data-onglet=quiz] { --c: #d6336c; --l: #ffe3ec; }`;
    document.head.appendChild(st);
    sec.innerHTML = `
      <div class="carte cache" id="qpRegles"><h2>Mise à jour des règles de sécurité</h2>
        <p class="sous">Les quiz notés ont besoin de nouvelles règles. Dans la console Firebase : <b>Firestore Database → Règles</b>, remplace tout le texte par celui-ci, puis clique sur <b>Publier</b>. Recharge ensuite cette page.</p>
        <pre class="regles" id="qpTexteRegles"></pre><div class="barre"><button class="btn plein" type="button" id="qpCopier">Copier les règles</button></div></div>
      <div class="carte">
        <h2>📝 Mes quiz</h2>
        <p class="sous">Un quiz <b>fermé est invisible</b> pour les élèves (ni le titre, ni les questions). Ouvre-le pour une classe le jour de l'évaluation, puis ferme-le. Tous les quiz s'affichent avec la même présentation : touche <b>👁 Aperçu</b> pour le voir comme un élève.</p>
        <div class="qp-liste" id="qpListe"><p class="doux">Chargement…</p></div>
      </div>
      <div class="carte" id="qpNotes"></div>
      <div class="carte">
        <h2>➕ Importer des quiz</h2>
        <p class="sous">Choisis un ou plusieurs fichiers de quiz (.html), par exemple tous ceux d'un dossier. Un quiz déjà importé avec le même titre est remplacé (ses notes sont gardées). Les quiz importés sont fermés.</p>
        <label class="qp-depot"><input type="file" id="qpFichiers" accept=".html,.htm,text/html" multiple>
          <span class="btn violet" style="display:inline-block">📂 Choisir les fichiers de quiz</span>
          <div class="doux" style="margin-top:8px">Sur iPad : touche « Parcourir », ouvre le dossier puis « Sélectionner » pour en prendre plusieurs.</div></label>
        <div class="qp-journal" id="qpJournal"></div>
      </div>`;
    $("qpCopier").onclick = () => navigator.clipboard.writeText($("qpTexteRegles").textContent).then(() => ($("qpCopier").textContent = "✓ Copié"));
    $("qpFichiers").onchange = e => importer([...e.target.files]).then(() => { e.target.value = ""; });
    FB.onSnapshot(FB.collection(db, "quiz"), s => {
      quiz = s.docs.map(d => Object.assign({ qid: d.id }, d.data())).sort((a, b) => String(a.titre).localeCompare(String(b.titre), "fr", { numeric: true }));
      if (choisi && !quiz.some(q => q.qid === choisi)) choisi = "";
      dessinerListe(); dessinerNotes();
    }, erreur);
    FB.onSnapshot(FB.collection(db, "notes"), s => {
      notes = s.docs.map(d => Object.assign({ nid: d.id }, d.data()));
      dessinerListe(); dessinerNotes();
    }, erreur);
    document.addEventListener("tdb:eleves", () => { dessinerListe(); dessinerNotes(); });
    if (location.hash === "#quiz") b.click();
  }

  function erreur(e) {
    console.warn("Quiz :", e);
    if (e && e.code === "permission-denied" && !refus) {
      refus = true; $("qpTexteRegles").textContent = TDB.regles(); $("qpRegles").classList.remove("cache");
      $("qpListe").innerHTML = `<p class="doux">En attente des nouvelles règles de sécurité (voir ci-dessus).</p>`;
    }
  }

  const classes = () => [...new Set(TDB.eleves().map(e => e.classe).filter(Boolean))].sort();
  const parQuiz = qid => notes.filter(n => n.quiz === qid);

  function dessinerListe() {
    const l = $("qpListe"); if (!l || refus) return;
    if (!quiz.length) { l.innerHTML = `<p class="doux">Aucun quiz pour le moment : importe tes fichiers ci-dessous.</p>`; return; }
    const cl = classes(), defaut = cl.find(c => /3/.test(c)) || cl[0] || "";
    l.innerHTML = quiz.map(q => {
      const n = parQuiz(q.qid).length;
      return `<div class="qp-quiz ${q.ouvert ? "on" : ""} ${choisi === q.qid ? "choisi" : ""}" data-q="${esc(q.qid)}">
        <h3>📝 ${esc(q.titre)}<small>${q.n ? q.n + " questions · " : ""}${n} note${n > 1 ? "s" : ""}${q.fichier ? " · " + esc(q.fichier) : ""}</small></h3>
        <span class="qp-etat ${q.ouvert ? "on" : "off"}">${q.ouvert ? "🟢 Ouvert · " + esc((q.classes || []).join(", ")) : "🔒 Fermé"}</span>
        ${q.ouvert ? `<button class="btn" type="button" data-a="fermer">🔒 Fermer</button>`
          : `<select data-cl aria-label="Classe">${cl.map(c => `<option ${c === defaut ? "selected" : ""}>${esc(c)}</option>`).join("")}</select><button class="btn violet" type="button" data-a="ouvrir">🟢 Ouvrir</button>`}
        <button class="btn" type="button" data-a="apercu">👁 Aperçu</button>
        <button class="btn" type="button" data-a="notes">📊 Notes</button>
        <button class="btn" type="button" data-a="suppr" title="Supprimer le quiz">🗑</button></div>`;
    }).join("");
    l.querySelectorAll(".qp-quiz").forEach(div => {
      const q = quiz.find(x => x.qid === div.dataset.q);
      div.querySelectorAll("[data-a]").forEach(b => b.onclick = () => action(q, b.dataset.a, div));
    });
  }

  async function action(q, a, div) {
    const ref = FB.doc(db, "quiz", q.qid);
    try {
      if (a === "ouvrir") {
        const c = div.querySelector("[data-cl]").value;
        if (!c) return alert("Crée d'abord les comptes de la classe.");
        await FB.updateDoc(ref, { ouvert: true, classes: [c], ouvertLe: FB.serverTimestamp() });
        choisi = q.qid;
      } else if (a === "fermer") await FB.updateDoc(ref, { ouvert: false });
      else if (a === "apercu") apercu(q);
      else if (a === "notes") { choisi = q.qid; dessinerListe(); dessinerNotes(); $("qpNotes").scrollIntoView({ behavior: "smooth" }); }
      else if (a === "suppr") {
        const n = parQuiz(q.qid);
        if (!confirm(`Supprimer le quiz « ${q.titre} » ?` + (n.length ? `\n\nSes ${n.length} note(s) seront aussi supprimées. Pense à exporter le tableur avant.` : ""))) return;
        for (const x of n) await FB.deleteDoc(FB.doc(db, "notes", x.nid));
        await FB.deleteDoc(FB.doc(db, "quizContenu", q.qid));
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
    const q = quiz.find(x => x.qid === choisi);
    if (!q) { z.innerHTML = `<h2>📊 Notes</h2><p class="doux">Touche « 📊 Notes » sur un quiz pour voir les notes de la classe.</p>`; return; }
    const r = lignes(q), faites = r.filter(x => x.n), vals = faites.map(x => x.n.note);
    const moy = vals.length ? Math.round(10 * vals.reduce((a, b) => a + b, 0) / vals.length) / 10 : null;
    z.innerHTML = `<div class="barre" style="justify-content:space-between"><h2 style="margin:0">📊 ${esc(q.titre)}</h2>
        <button class="btn" type="button" id="qpCSV">⬇ Export tableur (CSV)</button></div>
      <div class="qp-moy"><div><b>${faites.length} / ${r.filter(x => !x.inconnu).length}</b>copies rendues</div>
        <div><b>${moy === null ? "—" : virgule(moy)}</b>moyenne /20</div>
        <div><b>${vals.length ? virgule(Math.min(...vals)) + " – " + virgule(Math.max(...vals)) : "—"}</b>note mini – maxi</div></div>
      <div style="overflow:auto"><table><thead><tr><th>Élève</th><th>Classe</th><th>Note /20</th><th>Détail</th><th>Groupe</th><th>Sorties de la page</th><th>Rendu le</th><th></th></tr></thead><tbody>
      ${r.map(x => {
        const n = x.n;
        if (!n) return `<tr><td>${esc(x.id)}</td><td>${esc(x.classe || "")}</td><td class="doux" colspan="6">pas encore fait</td></tr>`;
        const grp = (n.groupe || []).filter(g => g !== n.id);
        const alerte = [n.sorties ? `<span class="faible">${n.sorties}</span>` : `<span class="bon">0</span>`, n.reprises ? `<span class="faible">· recommencé ${n.reprises} fois</span>` : ""].join(" ");
        return `<tr><td>${esc(x.id)}${x.inconnu ? ` <span class="faible" title="Aucun compte ne porte cet identifiant">⚠️ identifiant inconnu</span>` : ""}</td><td>${esc(x.classe || "")}</td>
          <td><b class="${coul(n.note)}" style="font-size:1.05rem">${virgule(n.note)}</b></td><td class="doux">${esc(n.resultat || "")}</td>
          <td>${grp.length ? "avec " + grp.map(esc).join(", ") + (n.par !== n.id ? ` <span class="doux">(saisi par ${esc(n.par)})</span>` : "") : `<span class="doux">seul(e)</span>`}</td>
          <td>${alerte}</td><td class="doux">${quand(n.le)}</td>
          <td><button class="btn" type="button" data-refaire="${esc(n.nid)}" title="Efface cette note : l'élève pourra refaire le quiz">↺ Repasser</button></td></tr>`;
      }).join("")}</tbody></table></div>
      <p class="doux" style="margin:10px 0 0">« Sorties de la page » : nombre de fois où l'élève a quitté le quiz (autre application, autre onglet). « Recommencé » : le quiz a été rechargé avant d'être rendu.</p>`;
    $("qpCSV").onclick = () => csv(q, r);
    z.querySelectorAll("[data-refaire]").forEach(b => b.onclick = async () => {
      const n = notes.find(x => x.nid === b.dataset.refaire);
      if (!n || !confirm(`Effacer la note de ${n.id} (${virgule(n.note)}/20) pour qu'il ou elle puisse refaire « ${q.titre} » ?`)) return;
      try { await FB.deleteDoc(FB.doc(db, "notes", n.nid)); } catch (e) { alert("Impossible : " + (e.code || e.message)); }
    });
  }

  function csv(q, r) {
    const c = v => { const t = String(v ?? ""); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const l = [["Quiz", "Élève", "Classe", "Note /20", "Détail", "Groupe", "Saisi par", "Sorties de la page", "Recommencé", "Rendu le"]];
    r.forEach(x => {
      const n = x.n;
      l.push(n ? [q.titre, x.id, x.classe || "", virgule(n.note), n.resultat || "", (n.groupe || []).join(" + "), n.par, n.sorties || 0, n.reprises || 0, quand(n.le)]
        : [q.titre, x.id, x.classe || "", "", "pas encore fait", "", "", "", "", ""]);
    });
    const blob = new Blob(["﻿" + l.map(x => x.map(c).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `notes-${QuizMoteur.slug(q.titre)}-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  }

  /* ---------- Aperçu ---------- */
  async function apercu(q) {
    let html;
    try { const s = await FB.getDoc(FB.doc(db, "quizContenu", q.qid)); html = s.exists() ? s.data().html : null; } catch (e) { html = null; }
    if (!html) return alert("Contenu du quiz introuvable : importe-le à nouveau.");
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
    j.innerHTML = "";
    const log = (t, cls) => j.insertAdjacentHTML("beforeend", `<div class="${cls || ""}">${t}</div>`);
    let ok = 0;
    for (const fi of fichiers) {
      try {
        const html = await fi.text();
        if (!/<html|<body|<script/i.test(html)) { log(`❌ ${esc(fi.name)} : ce n'est pas un fichier de quiz.`, "faible"); continue; }
        if (html.length > MAX) { log(`❌ ${esc(fi.name)} : trop lourd (${Math.round(html.length / 1000)} ko, maximum ${MAX / 1000} ko). Allège les images du quiz.`, "faible"); continue; }
        const n = await essayer(html);
        if (!n) { log(`❌ ${esc(fi.name)} : aucune question trouvée. Ce fichier n'a pas le format habituel des quiz.`, "faible"); continue; }
        const titre = QuizMoteur.titreDe(html), qid = QuizMoteur.slug(titre);
        const ancien = quiz.find(q => q.qid === qid);
        await FB.setDoc(FB.doc(db, "quizContenu", qid), { html });
        await FB.setDoc(FB.doc(db, "quiz", qid), ancien
          ? { titre, n, fichier: fi.name, importe: FB.serverTimestamp() }
          : { titre, n, fichier: fi.name, importe: FB.serverTimestamp(), ouvert: false, classes: [] }, { merge: true });
        ok++;
        log(`✅ ${esc(titre)} · ${n} questions${ancien ? " (remplacé)" : ""}`, "bon");
      } catch (e) {
        erreur(e);
        log(`❌ ${esc(fi.name)} : ${esc(e.code === "permission-denied" ? "règles de sécurité à mettre à jour (voir en haut)" : e.code || e.message)}`, "faible");
        if (e.code === "permission-denied") break;
      }
    }
    log(`<b>${ok} quiz importé${ok > 1 ? "s" : ""}.</b>`);
  }

  /* ---------- Fiche bilan de l'élève ---------- */
  window.QuizProf = {
    notesDe: id => notes.filter(n => n.id === id).sort((a, b) => ms(a.le) - ms(b.le)),
    blocFiche(id) {
      const l = this.notesDe(id); if (!l.length) return "";
      return `<div class="fiche-app" style="--c:#d6336c"><h3>📝 Quiz notés</h3><div style="overflow:auto"><table><thead><tr><th>Quiz</th><th>Note /20</th><th>Détail</th><th>Groupe</th><th>Sorties</th><th>Date</th></tr></thead><tbody>
        ${l.map(n => `<tr><td>${esc(n.titre)}</td><td><b class="${coul(n.note)}">${virgule(n.note)}</b></td><td>${esc(n.resultat || "")}</td>
          <td>${(n.groupe || []).length > 1 ? "avec " + esc(n.groupe.filter(g => g !== id).join(", ")) : "seul(e)"}</td><td>${n.sorties || 0}</td><td>${quand(n.le)}</td></tr>`).join("")}
        </tbody></table></div></div>`;
    },
    lignesCSV(id, classe) {
      return this.notesDe(id).map(n => [id, classe, "Quiz notés", n.titre, virgule(n.note) + "/20" + ((n.groupe || []).length > 1 ? " (groupe : " + n.groupe.join(" + ") + ")" : "")]);
    },
  };

  if (window.TDB) demarrer(); else document.addEventListener("tdb:pret", demarrer, { once: true });
})();
