/* Pourcentages Challenge : mode prof sur le modèle commun */
function profHome() {
  clearInterval(T); S.sess = null;
  show(PROFMODELE.accueil(LV.map((l, i) => ({ e: l.e, n: l.n, s: l.m, tester: `profStart(${i + 1})`, apercu: `profList(${i + 1})` })),
    `<button class="navy" onclick="profEval()">📝 Aperçu de l’évaluation (10 questions)</button><button class="ghost" onclick="hm()">📘 Mémo</button>`));
}
function profBar(q) {
  const rep = q.t == "p" ? q.subs.map(b => fr(b.a) + " " + b.u).join(" ; ") : q.o ? q.a : fr(q.a) + (q.u ? " " + q.u : "");
  return PROFMODELE.barre("", rep,
    `<button class="navy" onclick="profNext()">⏭ Question suivante</button><button class="green" onclick="profAns()">👁 Voir la correction</button>`
    + `<button class="ghost" onclick="profRe()">🔄 Recommencer la question</button>${q.t == "p" ? '<button class="ghost" onclick="profStep()">➡ Étape suivante</button>' : ""}`, "");
}
