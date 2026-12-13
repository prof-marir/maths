/* Bandeau du site en bas de chaque activité : retour à l'accueil (et, en mode prof, suivi des élèves).
   compte/compte.js y range aussi la pastille de l'élève connecté. */
(function () {
  "use strict";
  if (window.top !== window.self) return;            // pas dans les cadres intégrés
  const H = 46;                                       // hauteur du bandeau : un espace équivalent est ajouté en bas de page
  const css = `
  #site-barre{position:fixed;left:0;right:0;bottom:0;z-index:2147482000;display:flex;gap:8px;align-items:center;flex-wrap:wrap;
    padding:6px 12px calc(6px + env(safe-area-inset-bottom));box-sizing:border-box;min-height:${H}px;
    background:rgba(255,255,255,.96);border-top:1px solid #e6e1f0;box-shadow:0 -2px 10px rgba(0,0,0,.06);
    font:600 .82rem 'Poppins',system-ui,-apple-system,sans-serif}
  #site-espace{height:${H + 8}px}
  #site-barre a.site-lien{display:inline-flex;align-items:center;gap:6px;text-decoration:none;background:#fff;color:#1d1b33;
    border:2px solid #1d1b33;border-radius:99px;padding:6px 12px;box-shadow:0 3px 10px rgba(0,0,0,.10);line-height:1.2}
  #site-barre a.site-lien:hover{background:#1d1b33;color:#fff}
  #site-barre a.site-suivi{border-color:#7048e8;color:#7048e8}
  #site-barre a.site-suivi:hover{background:#7048e8;color:#fff}
  #site-barre .cpt-puce{position:static!important}
  #site-barre .cpt-puce{box-shadow:none!important}
  @media print{#site-barre,#site-espace{display:none!important}}`;
  function monter() {
    if (document.getElementById("site-barre")) return;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    const b = document.createElement("div");
    b.id = "site-barre";
    b.innerHTML = `<a class="site-lien" href="index.html" title="Revenir à la page d'accueil du site">🏠 Accueil</a>`;
    const app = decodeURIComponent(location.pathname.split("/").pop().replace(/\.html$/, ""));
    if (window.ProfSite && ProfSite.actif())
      b.insertAdjacentHTML("beforeend", `<a class="site-lien site-suivi" href="tableau-de-bord.html${app ? "?app=" + app : ""}" title="Suivi de tous les élèves">📊 Suivi des élèves</a>`);
    const e = document.createElement("div"); e.id = "site-espace"; e.setAttribute("aria-hidden", "true");
    document.body.appendChild(e);                     // le bas de la page n'est plus caché par le bandeau
    document.body.appendChild(b);
  }
  if (document.body) monter(); else document.addEventListener("DOMContentLoaded", monter);
})();
