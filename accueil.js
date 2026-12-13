/* Barre du site en bas à gauche de chaque activité : retour à l'accueil (et, en mode prof, suivi des élèves).
   compte/compte.js y range aussi la pastille de l'élève connecté. */
(function () {
  "use strict";
  if (window.top !== window.self) return;            // pas dans les cadres intégrés
  const css = `
  #site-barre{position:fixed;left:10px;bottom:10px;z-index:2147482000;display:flex;gap:8px;align-items:center;flex-wrap:wrap;
    font:600 .82rem 'Poppins',system-ui,-apple-system,sans-serif;pointer-events:none}
  #site-barre > *{pointer-events:auto}
  #site-barre a.site-lien{display:inline-flex;align-items:center;gap:6px;text-decoration:none;background:#fff;color:#1d1b33;
    border:2px solid #1d1b33;border-radius:99px;padding:6px 12px;box-shadow:0 3px 10px rgba(0,0,0,.10);line-height:1.2}
  #site-barre a.site-lien:hover{background:#1d1b33;color:#fff}
  #site-barre a.site-suivi{border-color:#7048e8;color:#7048e8}
  #site-barre a.site-suivi:hover{background:#7048e8;color:#fff}
  #site-barre .cpt-puce{position:static!important}
  @media print{#site-barre{display:none!important}}`;
  function monter() {
    if (document.getElementById("site-barre")) return;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    const b = document.createElement("div");
    b.id = "site-barre";
    b.innerHTML = `<a class="site-lien" href="index.html" title="Revenir à la page d'accueil du site">🏠 Accueil</a>`;
    const app = decodeURIComponent(location.pathname.split("/").pop().replace(/\.html$/, ""));
    if (window.ProfSite && ProfSite.actif())
      b.insertAdjacentHTML("beforeend", `<a class="site-lien site-suivi" href="tableau-de-bord.html${app ? "?app=" + app : ""}" title="Suivi de tous les élèves">📊 Suivi des élèves</a>`);
    document.body.appendChild(b);
  }
  if (document.body) monter(); else document.addEventListener("DOMContentLoaded", monter);
})();
