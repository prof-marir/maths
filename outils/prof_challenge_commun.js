/* Mode prof commun aux challenges (Automatismes et Pourcentages) : même accueil prof, même barre de commandes */
(function () {
  const st = document.createElement("style");
  st.textContent = ".lvls.prof5{grid-template-columns:repeat(5,1fr)}@media(max-width:1000px){.lvls.prof5{grid-template-columns:1fr 1fr 1fr}}@media(max-width:640px){.lvls.prof5{grid-template-columns:1fr}}"
    + ".pbar .prep{margin:6px 0 8px;font-size:1.05rem}.pbar .pcmd{display:flex;flex-wrap:wrap;gap:6px}.pbar .pcmd button{margin:0}.pbar .pcor{margin-top:8px}"
    + ".profoutils{display:flex;flex-wrap:wrap;gap:6px}.profoutils button{margin:0}";
  document.head.appendChild(st);
})();
window.PROFMODELE = {
  accueil(cartes, outils) {
    return `<div class="screen"><h2 class="sec">🛠️ MODE PROF — choix du niveau</h2><p>Tous les niveaux sont ouverts. La réponse attendue est affichée sous chaque question, la correction à la demande. Rien n’est enregistré.</p>`
      + `<div class="lvls prof5">${cartes.map((c, i) => `<div class="lc"><div class="hd" style="background:${CL[i]}"><span>Niveau ${i + 1}</span><i>${c.e}</i></div><div class="bd2"><b>${c.n}</b><em class="rtn">${c.s}</em>`
        + `<button style="background:${CL[i]};color:#fff" onclick="${c.tester}">Tester ➜</button><button class="ghost" onclick="${c.apercu}">📋 Aperçu des questions</button></div></div>`).join("")}</div>`
      + `<div class="panel profoutils">${outils}<button class="red" onclick="profQuit()">🚪 Quitter le mode PROF</button></div></div>`;
  },
  barre(info, reponse, boutons, correction) {
    return `<div class="pbar"><b>🛠️ Commandes PROF</b>${info ? ` <small>${info}</small>` : ""}<div class="prep"><b>Réponse attendue :</b> ${reponse}</div>`
      + `<div class="pcmd">${boutons}<button class="ghost" onclick="profHome()">🧭 Choix des niveaux</button><button class="red" onclick="profQuit()">🚪 Quitter le mode PROF</button></div>`
      + (correction ? `<div class="pcor" id="pcor" hidden>${correction}</div>` : "") + `</div>`;
  }
};
function profCor() { const e = document.getElementById("pcor"); if (e) e.hidden = !e.hidden; }
