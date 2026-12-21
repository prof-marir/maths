#!/usr/bin/env python3
"""Fabrique ludimaths.html (racine du site) à partir du fichier LUDI'MATHS fourni par l'enseignant.

    python3 outils/ludimaths_build.py /chemin/vers/index.html_de_ludimaths
    node outils/ludimaths_catalogue.js        # liste des activités pour le suivi prof
    python3 outils/versions.py

Ce qui est ajouté au fichier d'origine (rien d'autre n'est modifié) :
  - les scripts communs du site : mode prof, affichage (Aa), compte élève (progression enregistrée
    sous le nom d'application « ludimaths »), messagerie, boutons « Accueil » / « Suivi des élèves » ;
  - le bandeau du haut accueille ces boutons, à droite ;
  - window.LUDI_CATALOGUE() : la liste des activités, lue par outils/ludimaths_catalogue.js."""
import pathlib, re, sys

racine = pathlib.Path(__file__).resolve().parent.parent
src = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")

TETE = """<script src="prof.js"></script>
<script src="affichage.js"></script>
<script src="compte/firebase.js"></script>
<script src="compte/compte.js" data-app="ludimaths"></script>
<script src="compte/moderation.js"></script>
<script src="compte/messagerie.js"></script>
<script src="accueil.js"></script>
<link rel="stylesheet" href="site.css">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icones/icone-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Maths">
<meta name="theme-color" content="#7048e8">
<style>
  /* Intégration au site : boutons du site à droite du bandeau LUDI'MATHS */
  .topbar .in{flex-wrap:wrap}
  .topbar .in > div:not(#site-barre){flex:1;min-width:0}
  .topbar #site-barre{margin-left:auto}
  .topbar #site-barre .msg-btn{display:inline-flex;align-items:center;gap:5px;font:600 .8rem/1.2 'Poppins',system-ui,sans-serif;padding:5px 11px;border:2px solid transparent;border-radius:99px;white-space:nowrap;background:rgba(255,255,255,.16);color:#fff;text-decoration:none;cursor:pointer}
  .topbar #site-barre .msg-btn:hover{background:rgba(255,255,255,.28)}
  .topbar #site-barre a.site-lien{background:#fff;color:#5b3fd6;box-shadow:none}
  .topbar #site-barre a.site-suivi{background:rgba(255,255,255,.16);border-color:transparent;color:#fff}
  .topbar #site-barre .cpt-puce{background:rgba(255,255,255,.16)!important;border:2px solid transparent!important;color:#fff!important}
  .topbar #site-barre .cpt-puce button{background:#fff!important;color:#5b3fd6!important}
</style>
"""

CATALOGUE = r"""
<script>
/* Liste des activités (identifiant, titre, onglet, section) : lue par outils/ludimaths_catalogue.js pour le suivi prof */
window.LUDI_CATALOGUE = function () {
  const titre = sec => { const h = document.getElementById("sec-" + sec); if (!h) return sec;
    const c = h.cloneNode(true); c.querySelectorAll(".count,.hprog").forEach(x => x.remove()); return c.textContent.trim(); };
  const symSimples = SYM_CFG.filter(c => c.f.p === "sym");
  const parSec = sec => {
    const g = GAMES.filter(x => x.sec === sec).map(x => [x.id, x.title]);
    if (["noel", "hallo", "code", "smiley", "disney", "aven"].includes(sec)) return ACTIVITIES.filter(a => a.set === sec).map(a => [a.id, a.title]);
    if (sec === "rep") return REP_CFG.map(c => [c.id, c.title]);
    if (sec === "villes") return [["villes", "Villes de France"]].concat(GAMES.filter(x => x.sec === "cartes").map(x => [x.id, x.title]));
    const s = (typeof SUBSYM !== "undefined" ? SUBSYM : []).find(x => x[0] === sec);
    if (s) return symSimples.slice(s[3], s[4]).map(c => [c.id, c.title]);
    if (sec === "syma") return SYM_CFG.filter(c => c.f.p === "syma").map(c => [c.id, c.title]);
    if (sec === "symb") return SYM_CFG.filter(c => c.f.p === "symb" || c.f.p === "symg").map(c => [c.id, c.title]);
    if (sec === "jeux") return MOTS.map(m => [m.id, m.title]);
    if (sec === "deform") return [["deform", "Glaces déformantes"]];
    return g;
  };
  return { miroirs: MIRRORS.length, onglets: HTABS.map(t => ({ id: t.id, titre: t.t,
    sections: t.secs.map(s => ({ id: s, titre: titre(s), activites: parSec(s) })) })) };
};
</script>
"""

ACCUEIL = r"""
<style>
  /* Accueil en grandes cartes par thème (même style que l'accueil du site) */
  #ludi-themes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px;max-width:1040px;margin:8px auto 10px}
  @media (max-width:820px){#ludi-themes{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media (max-width:520px){#ludi-themes{grid-template-columns:1fr}}
  .ludi-theme{--c:#7048e8;--l:#ece6ff;display:flex;flex-direction:column;align-items:flex-start;text-align:left;font:inherit;color:var(--ink);cursor:pointer;
    background:#fff;border:2px solid var(--c);border-radius:18px;padding:22px 22px 18px;box-shadow:0 6px 0 var(--l);transition:transform .15s,box-shadow .15s;min-height:190px}
  .ludi-theme:hover,.ludi-theme:focus-visible{transform:translateY(-3px);box-shadow:0 9px 0 var(--l);outline:none}
  .ludi-theme .ic{font-size:34px;line-height:1;margin-bottom:10px}
  .ludi-theme h2{display:inline-block;margin:0 0 10px;font-size:1.25rem;line-height:1.3;background:var(--l);color:var(--c);padding:6px 16px;border-radius:18px}
  .ludi-theme p{margin:0 0 14px;color:var(--muted);font-size:.92rem;line-height:1.45;flex:1}
  .ludi-theme .pied{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px}
  .ludi-theme .ouvrir{font-weight:700;color:var(--c)}
  .ludi-theme .prog{font-size:.85rem;font-weight:700;color:var(--c);background:var(--l);border-radius:99px;padding:4px 11px}
  .ludi-theme .prog.fini{color:#087443;background:#e6f7ea}
  #ludi-titre{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:center;margin:0 0 4px}
  #ludi-titre h2{margin:0;font-size:1.5rem}
  #ludi-retour{font:inherit;font-weight:700;cursor:pointer;background:#fff;color:#5b3fd6;border:2px solid #7048e8;border-radius:99px;padding:7px 14px}
  #ludi-retour:hover{background:#7048e8;color:#fff}
  /* 3 niveaux : thèmes → sous-catégories (Pixel arts, Symétrie) → activités */
  #home:is([data-ludi=themes],[data-ludi=sous]) > :not(#ludi-themes):not(#ludi-intro):not(#ludi-titre):not(.hrecent):not(footer):not(dialog){display:none!important}
  #home[data-ludi=themes] #ludi-titre,#home[data-ludi=sous] #ludi-intro,#home[data-ludi=sous] .hrecent{display:none!important}
  #home[data-ludi=liste] #ludi-themes,#home[data-ludi=liste] #ludi-intro,#home[data-ludi=liste] #htabs{display:none}
  #home[data-ludi=liste].ludi-sous #hsub{display:none!important}
  #home[data-ludi=sous] #ludi-titre{margin-bottom:18px}
  /* Une couleur différente pour chaque carte d'une même liste (palette de 10 couleurs qui tourne) */
  #home .cards > .card:nth-child(10n+1){--c:#e64980}
  #home .cards > .card:nth-child(10n+2){--c:#2f9e44}
  #home .cards > .card:nth-child(10n+3){--c:#0c9fb5}
  #home .cards > .card:nth-child(10n+4){--c:#f76707}
  #home .cards > .card:nth-child(10n+5){--c:#7048e8}
  #home .cards > .card:nth-child(10n+6){--c:#1c7ed6}
  #home .cards > .card:nth-child(10n+7){--c:#e03131}
  #home .cards > .card:nth-child(10n+8){--c:#d9a400}
  #home .cards > .card:nth-child(10n+9){--c:#0ca678}
  #home .cards > .card:nth-child(10n+10){--c:#ae3ec9}
  #ludi-intro{text-align:center;color:var(--muted);margin:4px 0 18px}
</style>
<script>
(function () {
  const COUL = { pix: ["#e64980", "#ffe3ec"], rep: ["#2f9e44", "#e3f6e6"], sym: ["#0c9fb5", "#d9f6fa"], compas: ["#f76707", "#fff0de"],
    nb: ["#495057", "#eceef1"], log: ["#e03131", "#ffe3e3"], esc: ["#7048e8", "#ece6ff"], enq: ["#1c7ed6", "#e4eeff"], mots: ["#d9a400", "#fff6d6"] };
  const home = document.getElementById("home"), nav = home.querySelector("nav.menu");
  const intro = document.createElement("p"); intro.id = "ludi-intro"; intro.textContent = "Choisis un thème, puis une activité. Ta progression est enregistrée.";
  const grille = document.createElement("div"); grille.id = "ludi-themes";
  const titre = document.createElement("div"); titre.id = "ludi-titre";
  titre.innerHTML = `<button type="button" id="ludi-retour">← Tous les thèmes</button><h2></h2>`;
  nav.before(intro, titre, grille);
  const sansEmoji = t => t.replace(/^[^A-Za-zÀ-ÿ0-9]+/u, "").trim();
  const PAL = ["#e64980", "#2f9e44", "#0c9fb5", "#f76707", "#7048e8", "#1c7ed6", "#e03131", "#d9a400", "#0ca678", "#ae3ec9"];
  const pal = i => [PAL[i % PAL.length], `color-mix(in srgb, ${PAL[i % PAL.length]} 14%, #fff)`];
  let niveau = "themes";                       // themes | sous | liste
  const SOUS = typeof SUBTABS !== "undefined" ? SUBTABS : [];
  const coul = id => COUL[id] || ["#7048e8", "#ece6ff"];
  const coupe = t => t.match(/^(\S+)\s+(.*)$/) || [0, "🎲", t];
  function carte(col, ic, nom, texte, cnt, clic) {
    const [f, t] = String(cnt).replace("✓", "").split("/").map(x => +x.trim());
    const c = document.createElement("button"); c.type = "button"; c.className = "ludi-theme";
    c.style.setProperty("--c", col[0]); c.style.setProperty("--l", col[1]);
    c.innerHTML = `<span class="ic" aria-hidden="true">${ic}</span><h2>${nom}</h2><p>${texte}</p>
      <span class="pied"><span class="ouvrir">Ouvrir →</span><span class="prog${t && f === t ? " fini" : ""}">${cnt ? `${f} / ${t} ✓` : ""}</span></span>`;
    c.addEventListener("click", clic); grille.appendChild(c);
  }
  function maj() {
    const c = window.LUDI_CATALOGUE(), tabs = [...document.querySelectorAll("#htabs .htab")];
    const o = c.onglets.find(x => x.id === HUI.tab) || c.onglets[0];
    grille.innerHTML = "";
    if (niveau === "themes") c.onglets.forEach(x => {
      const b = tabs.find(y => y.dataset.tab === x.id), m = coupe(x.titre);
      carte(coul(x.id), m[1], m[2], [...new Set(x.sections.map(s => (typeof SUBNAMES !== "undefined" && SUBNAMES[s.id] ? sansEmoji(SUBNAMES[s.id]).replace(/\s*\d+$/, "") : sansEmoji(s.titre))))].join(" · "),
        b ? b.querySelector(".hcnt").textContent : "", () => { if (b) b.click(); niveau = SOUS.includes(x.id) ? "sous" : "liste"; maj(); window.scrollTo(0, 0); });
    });
    if (niveau === "sous") o.sections.forEach((s, i) => {
      const h = document.getElementById("sec-" + s.id), m = coupe(s.titre);
      const sous = h && h.querySelector(".count") ? h.querySelector(".count").textContent : `${s.activites.length} activités`;
      carte(pal(i), m[1], m[2], sous, h && h.querySelector(".hprog") ? h.querySelector(".hprog").textContent : "",
        () => { HUI.subs[o.id] = s.id; hSave(); homeUIApply(); niveau = "liste"; maj(); window.scrollTo(0, 0); });
    });
    const sec = SOUS.includes(o.id) && o.sections.find(s => s.id === HUI.subs[o.id]);
    titre.querySelector("h2").textContent = niveau === "liste" && sec ? sec.titre : o.titre;
    titre.querySelector("#ludi-retour").textContent = niveau === "liste" && sec ? "← " + sansEmoji(o.titre) : "← Tous les thèmes";
    home.dataset.ludi = niveau;
    home.classList.toggle("ludi-sous", !!sec);
  }
  document.getElementById("ludi-retour").addEventListener("click", () => {
    const o = window.LUDI_CATALOGUE().onglets.find(x => x.id === HUI.tab);
    niveau = niveau === "liste" && o && SOUS.includes(o.id) ? "sous" : "themes"; maj(); window.scrollTo(0, 0); });
  const avant = renderHome; renderHome = function () { avant(); maj(); };
  maj();
})();
</script>
"""

assert src.count("</title>") == 1 and src.count("</body>") == 1
t = src.replace("</title>", "</title>\n" + TETE, 1)
# Bandeau : les boutons du site (accueil.js) s'y rangent, à droite
t = t.replace('<header class="topbar"><div class="in">', '<header class="topbar"><div class="in" id="ludi-bandeau">', 1)
assert 'id="ludi-bandeau"' in t
t = t.replace("</body>", CATALOGUE + ACCUEIL + "</body>", 1)
(racine / "ludimaths.html").write_text(t, encoding="utf-8")
print("ludimaths.html écrit :", len(t), "caractères")
