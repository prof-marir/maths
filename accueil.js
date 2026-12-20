/* Boutons du site dans le bandeau du haut de chaque activité : retour à l'accueil (et, en mode prof, suivi des élèves).
   compte/compte.js y range aussi la pastille de l'élève connecté. Rien n'est fixé en bas de l'écran (clavier de l'iPad). */
(function () {
  "use strict";
  if (window.top !== window.self) return;            // pas dans les cadres intégrés
  // Où placer les boutons : [bandeau, élément avant lequel les insérer]
  const PLACES = [
    ["#barre .barre-in", ".btn-profil"],              // Maths 3PM
    ["#nav.navbar", null],                            // Cap sur le Brevet : au bout de la ligne des onglets
    ["header.top", "#me"],                            // Talents de Valmont
    ["header.top", ".hbtn"],                          // Automatismes / Pourcentages Challenge
    [".app-container > header", "#teacherTool"],      // Pythagore, Thalès, Proportionnalité, Automatismes brevet
    ["#ludi-bandeau", null],                          // Ludi'Maths : au bout du bandeau
  ];
  const css = `
  #site-barre{display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap;margin-left:auto;
    font:600 .8rem 'Poppins',system-ui,-apple-system,sans-serif;line-height:1.2}
  #nav #site-barre{margin-left:14px;flex-wrap:nowrap}
  #site-barre .cpt-puce{white-space:nowrap}
  #site-barre.site-seul{display:flex;justify-content:flex-end;margin:6px 10px}
  #site-barre a.site-lien{display:inline-flex;align-items:center;gap:5px;text-decoration:none;color:#fff;
    background:linear-gradient(120deg,#7048e8,#3b82f6);border:2px solid transparent;border-radius:99px;padding:5px 11px;white-space:nowrap;
    box-shadow:0 2px 8px rgba(91,63,214,.25)}
  #site-barre a.site-lien:hover{filter:brightness(1.1)}
  #site-barre a.site-suivi{background:#fff;border-color:#7048e8;color:#7048e8;box-shadow:none}
  #site-barre a.site-suivi:hover{background:#7048e8;color:#fff;filter:none}
  #site-barre .cpt-puce{position:static!important;box-shadow:none!important;padding:3px 3px 3px 10px!important;font-size:.8rem!important;line-height:1.2!important}
  #site-barre .cpt-puce button{padding:2px 9px!important;line-height:1.2!important;font-size:.8rem!important}
  @media print{#site-barre{display:none!important}}`;
  let barre = null;
  function placer() {
    for (const [cont, ref] of PLACES) {
      const c = document.querySelector(cont);
      if (!c) continue;
      const r = ref ? c.querySelector(":scope > " + ref) : null;
      if (barre.parentNode === c && (!r || barre.nextElementSibling === r)) return;
      barre.classList.remove("site-seul");
      c.insertBefore(barre, r || null);
      return;
    }
    if (!barre.isConnected) { barre.classList.add("site-seul"); document.body.insertBefore(barre, document.body.firstChild); }
  }
  function monter() {
    if (document.getElementById("site-barre")) return;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    barre = document.createElement("div");
    barre.id = "site-barre";
    barre.innerHTML = `<a class="site-lien" href="index.html" title="Revenir à la page d'accueil du site">🏠 Accueil</a>`;
    const app = decodeURIComponent(location.pathname.split("/").pop().replace(/\.html$/, ""));
    if (window.ProfSite && ProfSite.actif())
      barre.insertAdjacentHTML("beforeend", `<a class="site-lien site-suivi" href="tableau-de-bord.html${app ? "?app=" + app : ""}" title="Suivi de tous les élèves">📊 Suivi des élèves</a>`);
    placer();
    let attente = 0;                                   // les applis redessinent parfois leur bandeau : on y remet les boutons
    new MutationObserver(() => { if (!attente) attente = requestAnimationFrame(() => { attente = 0; placer(); }); })
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) monter(); else document.addEventListener("DOMContentLoaded", monter);
})();
