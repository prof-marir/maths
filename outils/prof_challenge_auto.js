/* Automatismes Challenge : mode prof sur le modèle commun (sans « Vérifier une capture ») */
function profHome() {
  T = null;
  show(PROFMODELE.accueil(LV.map((l, i) => ({ e: l.e, n: l.n, s: REG.filter(m => m.lv == i + 1).length + " automatismes", tester: `startFree({lv:${i + 1}})`, apercu: `profList(${i + 1})` })),
    `<button class="navy" onclick="testSetup()">📝 Aperçu du test /20</button><button class="ghost" onclick="startDefi(0)">⚡ Aperçu d’un défi</button>`
    + `<button class="ghost" onclick="memo()">📘 Mémo</button><button class="ghost" onclick="autoTest()">🧪 Autotest des générateurs</button>`));
}
function profList(l) {
  const tx = h => String(h).replace(/<br>/g, " ").replace(/<[^>]+>/g, "");
  const rows = REG.filter(m => m.lv == l).sort((a, b) => a.df - b.df || a.id - b.id).map(m => {
    let x; try { x = mk(m); } catch (e) { return ""; }
    return `<tr><td>${m.id}</td><td>${esc(m.title)}</td><td>${tx(x.q)}</td><td>${x.qcm ? x.ch[x.g.a] : x.ans}${x.unit ? " " + x.unit : ""}</td><td><button class="ghost" style="margin:0" onclick="goEx(${m.id})">Ouvrir</button></td></tr>`;
  }).join("");
  show(`<div class="screen"><h2 class="sec">📋 Niveau ${l} — aperçu des questions</h2><div style="overflow-x:auto"><table class="t5"><tr><th>#</th><th>Automatisme</th><th>Énoncé</th><th>Réponse attendue</th><th></th></tr>${rows}</table></div>`
    + `<button onclick="profHome()">🧭 Retour au choix des niveaux</button><button class="ghost" onclick="profList(${l})">🔁 Nouvel aperçu</button></div>`);
}
function profPanel(x) {
  return PROFMODELE.barre(`Exercice n°${x.id} · niveau ${x.m.lv} · difficulté ${x.m.df}`, x.qcm ? x.ch[x.g.a] : x.ans + (x.unit ? " " + x.unit : ""),
    (P.mode == "ent" ? `<button class="navy" onclick="nav(1)">⏭ Question suivante</button>` : "")
    + `<button class="green" onclick="profCor()">👁 Voir la correction</button><button class="ghost" onclick="play()">🔄 Nouvelle variante</button>`,
    `<b>Indice 1 :</b> ${x.h[0]}<br><b>Indice 2 :</b> ${x.h[1]}${corr(x)}`);
}
