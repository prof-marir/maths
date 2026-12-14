/* Tableau de bord prof : création des comptes à partir de la liste de la classe, et suppression de comptes.
   - Identifiant : prénom.initiale du nom (lucas.m), en minuscules sans accent ; si deux élèves ont le même, une 2e lettre du nom (lucas.ma / lucas.mo).
   - Mot de passe : CLASSE-ANNÉE-XXXX (3PM-2026-K7QZ), année de création, 4 caractères au hasard.
   - Les noms de famille ne sont JAMAIS enregistrés en ligne : ils restent sur cette page (étiquettes imprimées, liste CSV téléchargée).
   La liste peut être collée (depuis Excel, Word, un PDF, Pronote) ou chargée (.xlsx, .csv, .txt). */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";            // sans O/0, I/1/L : pas de confusion à la lecture
  const sansAccent = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/æ/g, "ae").replace(/Æ/g, "AE");
  const normPrenom = p => sansAccent(p).toLowerCase().replace(/['’\s_]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
  const lettresNom = n => sansAccent(n).toLowerCase().replace(/[^a-z]/g, "");
  const codeClasse = c => sansAccent(c).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const hasard = n => { const a = new Uint32Array(n); crypto.getRandomValues(a); return [...a].map(x => ALPHA[x % ALPHA.length]).join(""); };
  const MAJ = /^[A-ZÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸÆŒ][A-ZÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸÆŒ'’\-]+$/;     // mot tout en majuscules (NOM)

  let lignes = [];                                    // [{ nom, prenom, id, mdp, etat }]

  /* ---------- Lecture de la liste ---------- */
  function decouper(texte) {
    const brut = texte.replace(/\r/g, "").split("\n").map(l => l.trim()).filter(Boolean);
    if (!brut.length) return [];
    const sep = brut.some(l => l.includes("\t")) ? "\t" : brut.filter(l => l.includes(";")).length >= brut.length / 2 ? ";" : brut.filter(l => l.includes(",")).length >= brut.length / 2 ? "," : null;
    let rangs = brut.map(l => (sep ? l.split(sep) : [l]).map(c => c.trim().replace(/^"|"$/g, "")));
    // En-tête : colonnes « Nom » et « Prénom » (ou « Élève »)
    const norm = c => sansAccent(c).toLowerCase().trim();
    let iNom = -1, iPre = -1, iEl = -1;
    const t = rangs[0].map(norm);
    if (t.some(c => /^(nom|nom de famille|prenom|eleve|eleves|nom prenom|nom et prenom|nom - prenom)$/.test(c))) {
      iNom = t.findIndex(c => c === "nom" || c === "nom de famille");
      iPre = t.findIndex(c => c === "prenom" || c === "prenoms");
      iEl = t.findIndex(c => /^(eleve|eleves|nom prenom|nom et prenom|nom - prenom)$/.test(c));
      rangs = rangs.slice(1);
    }
    return rangs.map(r => {
      if (iNom >= 0 && iPre >= 0) return { nom: r[iNom] || "", prenom: r[iPre] || "" };
      const cel = iEl >= 0 ? [r[iEl] || ""] : r.filter(c => c && !/^\d+[.)]?$/.test(c) && !/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(c));
      if (cel.length >= 2) {                         // deux colonnes : la colonne en MAJUSCULES est le nom ; sinon NOM puis Prénom
        const [a, b] = cel;
        return MAJ.test(b.split(/\s+/)[0]) && !MAJ.test(a.split(/\s+/)[0]) ? { nom: b, prenom: a } : { nom: a, prenom: b };
      }
      return unSeul((cel[0] || "").replace(/^\d+[.)\-\s]+/, ""));
    }).filter(x => (x.nom + x.prenom).trim());
  }
  function unSeul(s) {                                // « MARTIN Lucas », « Lucas MARTIN », « DE LA FONTAINE Jean-Pierre »…
    const m = s.split(/\s+/).filter(Boolean);
    let d = 0; while (d < m.length - 1 && MAJ.test(m[d])) d++;
    if (d > 0) return { nom: m.slice(0, d).join(" "), prenom: m.slice(d).join(" ") };
    let f = m.length; while (f > 1 && MAJ.test(m[f - 1])) f--;
    if (f < m.length) return { nom: m.slice(f).join(" "), prenom: m.slice(0, f).join(" ") };
    return { nom: m[0] || "", prenom: m.slice(1).join(" ") };     // pas de majuscules : on suppose « Nom Prénom » (bouton ⇄ pour inverser)
  }

  /* ---------- Identifiants et mots de passe ---------- */
  function calculer() {
    const existants = new Set((window.TDB ? TDB.eleves() : []).map(e => String(e.id)));
    const an = new Date().getFullYear(), cc = codeClasse($("impClasse").value) || "CLASSE";
    const k = lignes.map(() => 1);
    const base = (l, i) => { const p = normPrenom(l.prenom), n = lettresNom(l.nom); if (!p) return ""; return n ? p + "." + n.slice(0, k[i]) : p; };
    for (let tour = 0; tour < 30; tour++) {           // tant que deux identifiants se ressemblent : une lettre du nom de plus
      const ids = lignes.map(base), compte = {};
      ids.forEach(id => (compte[id] = (compte[id] || 0) + 1));
      let change = false;
      ids.forEach((id, i) => {
        if (id && (compte[id] > 1 || existants.has(id)) && k[i] < lettresNom(lignes[i].nom).length) { k[i]++; change = true; }
      });
      if (!change) break;
    }
    const vus = new Set();
    lignes.forEach((l, i) => {
      if (l.etat === "créé") return;
      let id = base(l, i), n = 2;
      if (id) { const b = id; while (vus.has(id) || existants.has(id)) id = b + n++; }   // homonymes complets : lucas.martin2
      vus.add(id);
      l.id = id;
      if (!l.mdp || l.cc !== cc || l.an !== an) { l.mdp = `${cc}-${an}-${hasard(4)}`; l.cc = cc; l.an = an; }
    });
  }

  function afficher() {
    calculer();
    const aCreer = lignes.filter(l => l.id && l.etat !== "créé").length;
    $("impApercu").innerHTML = lignes.length ? `<div style="overflow:auto;margin-top:14px"><table><thead><tr><th>#</th><th>Nom</th><th>Prénom</th><th>Identifiant</th><th>Mot de passe</th><th></th></tr></thead><tbody>
      ${lignes.map((l, i) => `<tr><td class="doux">${i + 1}</td>
        <td><input data-i="${i}" data-f="nom" value="${esc(l.nom)}" size="16" ${l.etat === "créé" ? "disabled" : ""}></td>
        <td><input data-i="${i}" data-f="prenom" value="${esc(l.prenom)}" size="14" ${l.etat === "créé" ? "disabled" : ""}></td>
        <td>${l.id && window.Avatars ? Avatars.avatar({ id: l.id }, { sansPoint: true }) : ""}<b>${esc(l.id) || `<span class="err">prénom manquant</span>`}</b></td><td><span class="mdp">${esc(l.mdp)}</span></td>
        <td>${l.etat === "créé" ? `<span class="ok">✓ créé</span>` : l.etat ? `<span class="err">${esc(l.etat)}</span>` : `<button class="btn" type="button" data-suppr="${i}" title="Retirer de la liste" style="padding:3px 9px">✕</button>`}</td></tr>`).join("")}
      </tbody></table></div><p class="doux" style="margin:8px 0 0">Vérifie les noms et prénoms (tu peux les corriger dans le tableau). Les noms de famille ne seront pas enregistrés en ligne.</p>` : "";
    $("impCreer").textContent = `Créer ${aCreer} compte${aCreer > 1 ? "s" : ""}`;
    $("impCreer").disabled = !aCreer;
    ["impImprimer", "impCSV", "impInverser"].forEach(x => ($(x).disabled = !lignes.length));
  }

  async function analyser() {
    const nouv = decouper($("impTexte").value);
    if (!nouv.length) { $("impErr").textContent = "Colle la liste des élèves ou choisis un fichier."; return; }
    $("impErr").textContent = "";
    lignes = nouv.map(x => ({ nom: x.nom.trim(), prenom: x.prenom.trim() }));
    afficher();
  }

  /* ---------- Fichiers : .xlsx (lu sans bibliothèque), .csv, .txt ---------- */
  async function lireFichier(f) {
    const nom = f.name.toLowerCase();
    if (nom.endsWith(".xlsx")) return xlsxEnTexte(await f.arrayBuffer());
    if (/\.(xls|ods|docx?|pdf|png|jpe?g|heic)$/.test(nom)) throw new Error("Ce format ne peut pas être lu ici : ouvre le fichier, copie la liste et colle-la dans la case (ou enregistre-le en .xlsx ou .csv).");
    const buf = await f.arrayBuffer();
    let t = new TextDecoder("utf-8").decode(buf);
    if (t.includes("�")) t = new TextDecoder("windows-1252").decode(buf);   // CSV enregistré par Excel sous Windows
    return t.replace(/^﻿/, "");
  }
  async function dezip(buf) {                         // lecteur ZIP minimal (répertoire central + inflate du navigateur)
    const v = new DataView(buf), u8 = new Uint8Array(buf), fichiers = {};
    let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("Fichier Excel illisible.");
    let p = v.getUint32(e + 16, true);
    const n = v.getUint16(e + 10, true);
    for (let i = 0; i < n; i++) {
      const meth = v.getUint16(p + 10, true), taille = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), loc = v.getUint32(p + 42, true);
      const nomF = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + ln));
      const deb = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true);
      fichiers[nomF] = { meth, data: u8.subarray(deb, deb + taille) };
      p += 46 + ln + lx + lc;
    }
    return async nomF => {
      const x = fichiers[nomF]; if (!x) return null;
      if (x.meth === 0) return new TextDecoder().decode(x.data);
      const s = new Blob([x.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return await new Response(s).text();
    };
  }
  async function xlsxEnTexte(buf) {
    const lire = await dezip(buf);
    const xml = t => new DOMParser().parseFromString(t, "application/xml");
    const ss = await lire("xl/sharedStrings.xml");
    const chaines = ss ? [...xml(ss).getElementsByTagName("si")].map(si => [...si.getElementsByTagName("t")].map(t => t.textContent).join("")) : [];
    const feuille = await lire("xl/worksheets/sheet1.xml");
    if (!feuille) throw new Error("Première feuille du classeur introuvable.");
    const col = r => { let n = 0; for (const c of r.replace(/\d+/g, "")) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
    return [...xml(feuille).getElementsByTagName("row")].map(row => {
      const cases = [];
      [...row.getElementsByTagName("c")].forEach(c => {
        const t = c.getAttribute("t"), vEl = c.getElementsByTagName("v")[0];
        let val = t === "s" ? chaines[+(vEl && vEl.textContent)] : t === "inlineStr" ? [...c.getElementsByTagName("t")].map(x => x.textContent).join("") : vEl ? vEl.textContent : "";
        cases[col(c.getAttribute("r") || "A")] = String(val ?? "").replace(/[\t\n]/g, " ");
      });
      return [...cases].map(x => x || "").join("\t");
    }).filter(l => l.replace(/\t/g, "").trim()).join("\n");
  }

  /* ---------- Création ---------- */
  async function creer() {
    const classe = $("impClasse").value.trim();
    if (!classe) { $("impErr").textContent = "Indique le nom de la classe (ex. 3PM)."; return; }
    calculer();
    const l = lignes.filter(x => x.id && x.etat !== "créé");
    if (!l.length || !confirm(`Créer ${l.length} comptes pour la classe « ${classe} » ?\n\nPense ensuite à imprimer les étiquettes ou à télécharger la liste : les noms de famille ne sont gardés que sur cette page.`)) return;
    $("impCreer").disabled = true; $("impJournal").innerHTML = "";
    const { CONFIG, DOMAINE, db } = TDB;
    const app2 = FB.initializeApp(CONFIG, "import-" + Date.now()), auth2 = FB.getAuth(app2);
    await FB.setPersistence(auth2, FB.inMemoryPersistence);
    let ok = 0;
    for (const x of l) {
      try {
        const c = await FB.createUserWithEmailAndPassword(auth2, `${x.id}@${DOMAINE}`, x.mdp);
        await FB.setDoc(FB.doc(db, "eleves", c.user.uid), { id: x.id, classe, actif: true, cree: FB.serverTimestamp(), apps: {} });
        await FB.setDoc(FB.doc(db, "secrets", c.user.uid), { id: x.id, mdp: x.mdp });
        TDB.secretAjoute(c.user.uid, x.mdp);
        x.etat = "créé"; ok++;
        await FB.signOut(auth2);
      } catch (e) {
        x.etat = e.code === "auth/email-already-in-use" ? "identifiant déjà pris" : e.code === "auth/too-many-requests" ? "trop de créations : réessaie dans une heure" : (e.code || e.message);
        if (e.code === "auth/too-many-requests") break;
      }
      afficher();
    }
    await FB.deleteApp(app2);
    afficher();
    $("impJournal").innerHTML = `<p><b>${ok} compte${ok > 1 ? "s" : ""} créé${ok > 1 ? "s" : ""}.</b> Imprime les étiquettes ou télécharge la liste maintenant : les noms de famille ne sont pas enregistrés en ligne.</p>`;
  }

  /* ---------- Étiquettes (avec le nom, imprimées seulement) et liste CSV ---------- */
  function imprimer() {
    calculer();
    $("zoneImpression").innerHTML = lignes.filter(x => x.id).map(x => `<div class="ticket"><b style="font-family:inherit">${esc(sansAccent(x.nom).toUpperCase())} ${esc(x.prenom)}</b> · ${esc($("impClasse").value)}<br>Maths : Cours et activités<br>prof-marir.github.io/maths<br><br>Identifiant : <b>${esc(x.id)}</b><br>Mot de passe : <b>${esc(x.mdp)}</b></div>`).join("");
    window.print();
  }
  function csv() {
    calculer();
    const q = v => { const t = String(v ?? ""); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const t = [["Nom", "Prénom", "Classe", "Identifiant", "Mot de passe", "État"]].concat(lignes.map(x => [x.nom, x.prenom, $("impClasse").value, x.id, x.mdp, x.etat || "non créé"])).map(r => r.map(q).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + t], { type: "text/csv;charset=utf-8" }));
    a.download = `comptes-${codeClasse($("impClasse").value) || "classe"}-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  }

  /* ---------- Suppression de comptes (onglet « Comptes et mots de passe ») ---------- */
  async function supprimer(uids, journal) {
    const { CONFIG, DOMAINE, db } = TDB, F = FB;
    const app2 = F.initializeApp(CONFIG, "suppr-" + Date.now()), auth2 = F.getAuth(app2);
    await F.setPersistence(auth2, F.inMemoryPersistence);
    let ok = 0;
    for (const uid of uids) {
      const e = TDB.eleves().find(x => x.uid === uid) || { id: uid }, mdp = TDB.secrets()[uid];
      let connexion = "";
      try {                                           // 1. le compte de connexion (il faut son mot de passe)
        if (!mdp) throw new Error("mot de passe inconnu");
        const c = await F.signInWithEmailAndPassword(auth2, `${e.id}@${DOMAINE}`, mdp);
        await F.deleteUser(c.user);
      } catch (x) { connexion = x.code === "auth/user-not-found" ? "" : ` (identifiant de connexion non effacé : ${mdp ? x.code || x.message : "mot de passe inconnu"} ; le compte ne peut plus servir)`; }
      try {                                           // 2. toutes ses données
        const del = async q => { const s = await F.getDocs(q); await Promise.all(s.docs.map(d => F.deleteDoc(d.ref))); };
        await del(F.collection(db, "eleves", uid, "apps"));
        await del(F.query(F.collection(db, "prives"), F.where("eleve", "==", uid))).catch(() => {});
        await del(F.query(F.collection(db, "forum"), F.where("auteur", "==", uid))).catch(() => {});
        await del(F.query(F.collection(db, "signalements"), F.where("par", "==", uid))).catch(() => {});
        await F.deleteDoc(F.doc(db, "fils", uid)).catch(() => {});
        await F.deleteDoc(F.doc(db, "secrets", uid));
        await F.deleteDoc(F.doc(db, "eleves", uid));
        ok++; journal(`✓ ${e.id} supprimé${connexion}`);
      } catch (x) { journal(`✗ ${e.id} : ${x.code || x.message}`); }
    }
    await F.deleteApp(app2);
    return ok;
  }

  function monter() {
    const st = document.createElement("style");
    st.textContent = `#impTexte{width:100%;font:inherit;font-size:.92rem;padding:10px 12px;border:2px solid var(--bord);border-radius:12px;min-height:150px}
      #impApercu input{font-size:.9rem;padding:5px 8px;border-radius:8px}#impApercu td{vertical-align:middle}
      .cpt-sel{width:20px;height:20px}#barreSuppr{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 12px}`;
    document.head.appendChild(st);
    const sec = document.querySelector('[data-vue="creer"]');
    sec.insertAdjacentHTML("afterbegin", `<div class="carte">
      <h2>📋 Créer les comptes à partir de la liste de la classe</h2>
      <p class="sous">Identifiant : <b>prénom.initiale du nom</b> (ex. <b>lucas.m</b> ; si deux élèves ont le même, une 2e lettre du nom : lucas.ma / lucas.mo).
        Mot de passe : <b>CLASSE-ANNÉE-XXXX</b> (ex. <b>3PM-${new Date().getFullYear()}-K7QZ</b>, 4 caractères au hasard).<br>
        Seuls l'identifiant et la classe sont enregistrés en ligne : <b>les noms de famille restent sur cette page</b> (étiquettes et liste à télécharger).</p>
      <div class="ligne-form"><div><label for="impClasse">Nom de la classe</label><input id="impClasse" placeholder="3PM" size="10"></div>
        <div><label for="impFichier">Fichier Excel (.xlsx), .csv ou .txt</label><input id="impFichier" type="file" accept=".xlsx,.csv,.txt,.tsv"></div></div>
      <label for="impTexte">… ou colle la liste ici (copiée depuis Excel, Word, un PDF, Pronote…) : une ligne par élève, « NOM Prénom » ou deux colonnes Nom / Prénom</label>
      <textarea id="impTexte" placeholder="MARTIN Lucas&#10;DUPONT Inès&#10;N'DIAYE Awa"></textarea>
      <p class="doux" style="margin:6px 0 0;font-size:.85rem">Liste scannée ou en photo (PDF image, JPG, PNG) : envoie-la à Claude, qui la transcrira en liste à coller ici.</p>
      <div class="err" id="impErr"></div>
      <div class="barre"><button class="btn plein" type="button" id="impAnalyser">Analyser la liste</button><button class="btn" type="button" id="impInverser" disabled>⇄ Inverser nom / prénom</button></div>
      <div id="impApercu"></div>
      <div class="barre" style="margin-top:14px"><button class="btn violet" type="button" id="impCreer" disabled>Créer les comptes</button>
        <button class="btn" type="button" id="impImprimer" disabled>🖨 Imprimer les étiquettes (avec les noms)</button><button class="btn" type="button" id="impCSV" disabled>⬇ Télécharger la liste (tableur)</button></div>
      <div id="impJournal" class="doux"></div></div>
      <details class="carte"><summary style="cursor:pointer;font-weight:600">Autre méthode : identifiants anonymes numérotés (3pma-01, 3pma-02…)</summary><div id="ancienneMethode" style="margin-top:14px"></div></details>`);
    // l'ancienne carte (identifiants numérotés) passe dans le volet « Autre méthode »
    const ancienne = $("btnCreer") && $("btnCreer").closest(".carte");
    if (ancienne) { $("ancienneMethode").appendChild(ancienne); ancienne.classList.remove("carte"); }
    $("impAnalyser").onclick = analyser;
    $("impInverser").onclick = () => { lignes.forEach(l => { if (l.etat !== "créé") [l.nom, l.prenom] = [l.prenom, l.nom]; l.mdp = l.etat === "créé" ? l.mdp : ""; }); afficher(); };
    $("impClasse").oninput = () => { if (lignes.length) afficher(); };
    $("impApercu").addEventListener("change", e => { const i = e.target.dataset.i; if (i == null) return; lignes[i][e.target.dataset.f] = e.target.value.trim(); afficher(); });
    $("impApercu").addEventListener("click", e => { const b = e.target.closest("[data-suppr]"); if (b) { lignes.splice(+b.dataset.suppr, 1); afficher(); } });
    $("impFichier").onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { $("impTexte").value = await lireFichier(f); $("impErr").textContent = ""; analyser(); }
      catch (x) { $("impErr").textContent = x.message; }
    };
    $("impCreer").onclick = creer; $("impImprimer").onclick = imprimer; $("impCSV").onclick = csv;
    window.addEventListener("beforeunload", e => { if (lignes.some(l => l.etat === "créé") && !telecharge) { e.preventDefault(); e.returnValue = ""; } });
    let telecharge = false;
    $("impCSV").addEventListener("click", () => (telecharge = true)); $("impImprimer").addEventListener("click", () => (telecharge = true));

    // Suppression : cases à cocher dans l'onglet « Comptes et mots de passe »
    const vueComptes = document.querySelector('[data-vue="comptes"]');
    vueComptes.insertAdjacentHTML("afterbegin", `<div id="barreSuppr"><label style="margin:0;display:flex;gap:6px;align-items:center"><input type="checkbox" class="cpt-sel" id="selTout"> Tout sélectionner (classe affichée)</label>
      <button class="btn" type="button" id="btnSuppr" style="border-color:#e03131;color:#e03131" disabled>🗑 Supprimer les comptes sélectionnés</button><span class="doux" id="infoSuppr"></span></div><div id="journalSuppr" class="doux" style="margin-bottom:10px"></div>`);
    const coches = () => [...document.querySelectorAll("#corpsComptes .cpt-sel:checked")].map(c => c.dataset.uid);
    const majBouton = () => { const n = coches().length; $("btnSuppr").disabled = !n; $("btnSuppr").textContent = n ? `🗑 Supprimer ${n} compte${n > 1 ? "s" : ""}` : "🗑 Supprimer les comptes sélectionnés"; };
    const cocher = () => {                            // une case devant chaque compte (le tableau est redessiné en direct)
      const tete = document.querySelector('[data-vue="comptes"] thead tr');
      if (tete && !tete.querySelector(".th-sel")) tete.insertAdjacentHTML("afterbegin", `<th class="th-sel"></th>`);
      document.querySelectorAll("#corpsComptes tr").forEach(tr => {
        if (tr.querySelector(".cpt-sel") || tr.children.length < 2) return;
        const b = tr.querySelector("[data-bascule]"); if (!b) return;
        tr.insertAdjacentHTML("afterbegin", `<td><input type="checkbox" class="cpt-sel" data-uid="${b.dataset.bascule}"></td>`);
      });
      majBouton();
    };
    new MutationObserver(cocher).observe($("corpsComptes"), { childList: true });
    cocher();
    $("corpsComptes").addEventListener("change", majBouton);
    $("selTout").onchange = () => { document.querySelectorAll("#corpsComptes .cpt-sel").forEach(c => (c.checked = $("selTout").checked)); majBouton(); };
    $("btnSuppr").onclick = async () => {
      const l = coches(); if (!l.length) return;
      const noms = l.map(u => (TDB.eleves().find(e => e.uid === u) || {}).id).join(", ");
      if (!confirm(`Supprimer définitivement ${l.length} compte${l.length > 1 ? "s" : ""} ?\n\n${noms}\n\nLeur progression et leurs messages seront effacés. C'est irréversible.`)) return;
      $("btnSuppr").disabled = true; $("journalSuppr").innerHTML = "";
      const n = await supprimer(l, t => ($("journalSuppr").innerHTML += `<div>${esc(t)}</div>`));
      $("selTout").checked = false;
      $("journalSuppr").innerHTML += `<p><b>${n} compte${n > 1 ? "s" : ""} supprimé${n > 1 ? "s" : ""}.</b></p>`;
    };
  }
  window.ComptesImport = { decouper, unSeul, normPrenom, lettresNom, codeClasse, xlsxEnTexte };   // pour les tests
  if (window.TDB) monter(); else document.addEventListener("tdb:pret", monter, { once: true });
})();
