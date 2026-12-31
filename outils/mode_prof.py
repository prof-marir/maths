#!/usr/bin/env python3
"""Branche les applications du site sur le « mode prof » commun (prof.js).

Usage :
  python3 outils/mode_prof.py --src DOSSIER_ORIGINAUX --out DOSSIER_SITE [--mdp NOUVEAU]

DOSSIER_ORIGINAUX contient les fichiers d'origine, déjà renommés comme sur le site
(2nde.html, 1re.html, terminale.html, 3pm.html, appli-3pm.html, cap-brevet.html,
talents-valmont-1.html, talents-valmont-2.html, automatismes-challenge.html,
pourcentages-challenge.html). Un fichier absent est ignoré.
--mdp change le mot de passe : l'empreinte est recalculée dans prof.js et dans les applis.
"""
import argparse, base64, hashlib, os, re, sys

SEL, ITER = "maths-ali59155-v1", 150000
CLE = "profsite-v1"


def pbkdf2(mdp):
    return hashlib.pbkdf2_hmac("sha256", mdp.strip().encode(), SEL.encode(), ITER, 32).hex()


def imul(a, b):
    r = (a * b) & 0xFFFFFFFF
    return r - (1 << 32) if r & 0x80000000 else r


def u32(x):
    return x & 0xFFFFFFFF


def cyrb53(s):  # identique à U.empreinte de l'appli Maths 3PM
    h1, h2 = 0xDEADBEEF ^ 7, 0x41C6CE57 ^ 7
    for ch in s.encode("utf-16-le").decode("utf-16-le"):
        c = ord(ch)
        h1 = imul(h1 ^ c, 2654435761)
        h2 = imul(h2 ^ c, 1597334677)
    h1 = imul(h1 ^ (u32(h1) >> 16), 2246822507) ^ imul(h2 ^ (u32(h2) >> 13), 3266489909)
    h2 = imul(h2 ^ (u32(h2) >> 16), 2246822507) ^ imul(h1 ^ (u32(h1) >> 13), 3266489909)
    n = 4294967296 * (2097151 & h2) + u32(h1)
    chiffres, out = "0123456789abcdefghijklmnopqrstuvwxyz", ""
    while True:
        n, r = divmod(n, 36)
        out = chiffres[r] + out
        if n == 0:
            return out


def remplace(s, ancien, nouveau, fichier, n=1):
    if s.count(ancien) != n:
        sys.exit(f"{fichier} : motif trouvé {s.count(ancien)} fois au lieu de {n} : {ancien[:70]!r}")
    return s.replace(ancien, nouveau)


def actif_js(emp):  # test du jeton, en ligne (utilisable même sans prof.js, ex. iframe)
    return (f"(function(){{try{{const t=JSON.parse(localStorage.getItem('{CLE}')||'null');"
            f"return !!(t&&t.e==='{emp}'&&t.exp>Date.now())}}catch(e){{return false}}}})()")


ACCUEIL = '<script src="accueil.js"></script>\n'  # bouton « Accueil » (et « Suivi des élèves » en mode prof)


def ajoute_tete(s, f):  # premier </head> : celui du document (les suivants sont dans des modèles JS)
    i = s.find("</head>")
    if i < 0:
        sys.exit(f"{f} : pas de </head>")
    return s[:i] + '<script src="prof.js"></script>\n' + ACCUEIL + s[i:]


def ajoute_fin(s, js, f):
    i = s.rfind("</body>")
    if i < 0:
        sys.exit(f"{f} : pas de </body>")
    return s[:i] + "<script>\n" + js + "\n</script>\n" + s[i:]


FICHES = """/* Mode prof du site : sans lui, pas de révélation des réponses ni de fiche corrigée */
(function () {
  if (window.ProfSite && ProfSite.actif()) return;
  const st = document.createElement("style");
  st.textContent = 'button[onclick^="Rev."]{display:none!important}.choix-export.vert{display:none!important}.rev{cursor:default!important}';
  document.head.appendChild(st);
  ["basculer", "bloc", "question", "suivante"].forEach(k => { Rev[k] = () => {}; });
  const lancer = Export.lancer.bind(Export);
  Export.lancer = m => (m === "corrige" ? undefined : lancer(m));
})();"""


VERROU = """<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>__TITRE__</title>
<script src="prof.js"></script>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box;
         background: #fdf8f0; color: #1d1b33; font-family: 'Poppins', system-ui, -apple-system, sans-serif; }
  .carte { background: #fff; border: 2px solid #1d1b33; border-radius: 20px; box-shadow: 0 8px 0 #e6e1f0; padding: 30px; width: 100%; max-width: 420px; text-align: center; }
  h1 { font-size: 1.4rem; margin: 0 0 8px; } p { color: #6b6f8a; line-height: 1.5; margin: 0 0 18px; }
  input { width: 100%; box-sizing: border-box; font: inherit; font-size: 1.1rem; padding: 12px 14px; border: 2px solid #e6e1f0; border-radius: 12px; }
  input:focus { outline: none; border-color: #7048e8; }
  button { width: 100%; margin-top: 12px; font: 600 1.05rem system-ui, sans-serif; border: 0; border-radius: 12px; padding: 13px; background: #1d1b33; color: #fff; cursor: pointer; }
  .err { color: #d6336c; min-height: 1.3em; margin-top: 10px; font-size: .92rem; } a { color: #6b6f8a; font-size: .92rem; display: inline-block; margin-top: 16px; }
  .cache { display: none; }
</style>
</head>
<body>
<form class="carte cache" id="verrou">
  <h1>🔒 Réservé à l'enseignant</h1>
  <p>__NOM__ : ce cours est projeté en classe par ton professeur.</p>
  <input type="password" id="mdp" placeholder="Mot de passe enseignant" autocomplete="current-password">
  <button type="submit">Ouvrir</button>
  <div class="err" id="err"></div>
  <a href="index.html">← Retour à l'accueil</a>
</form>
<div class="carte" id="attente"><p style="margin:0">Ouverture du cours…</p></div>
<script id="donnees" type="application/octet-stream">__DONNEES__</script>
<script>
(async function () {
  const $ = id => document.getElementById(id);
  const formulaire = () => { $("attente").classList.add("cache"); $("verrou").classList.remove("cache"); $("mdp").focus(); };
  async function ouvrir(cleHex) {
    const brut = Uint8Array.from(atob($("donnees").textContent.trim()), c => c.charCodeAt(0));
    const cle = await crypto.subtle.importKey("raw", Uint8Array.from(cleHex.match(/../g), h => parseInt(h, 16)), "AES-GCM", false, ["decrypt"]);
    const gz = await crypto.subtle.decrypt({ name: "AES-GCM", iv: brut.slice(0, 12) }, cle, brut.slice(12));
    const html = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    document.open(); document.write(html); document.close();
  }
  $("verrou").onsubmit = async e => {
    e.preventDefault(); $("err").textContent = "";
    if (!(await ProfSite.verifier($("mdp").value))) { $("err").textContent = "Mot de passe incorrect."; return; }
    ProfSite.activer();
    try { await ouvrir(ProfSite.cle()); } catch (x) { $("err").textContent = "Ouverture impossible sur ce navigateur."; }
  };
  const k = window.ProfSite && ProfSite.cle();
  if (!k) return formulaire();
  try { await ouvrir(k); } catch (x) { formulaire(); }
})();
</script>
</body>
</html>
"""
NOMS_COURS = {"2nde.html": "Maths 2nde Bac Pro", "1re.html": "Maths 1re Bac Pro", "terminale.html": "Maths Terminale Bac Pro", "3pm.html": "Maths 3e Prépa-métiers"}


def chiffrer(s, f, mdp):
    import gzip
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    cle = hashlib.pbkdf2_hmac("sha256", mdp.strip().encode(), (SEL + "-cours").encode(), ITER, 32)
    i = s.find("</head>")
    s = s[:i] + ACCUEIL + s[i:]
    iv = os.urandom(12)
    paquet = iv + AESGCM(cle).encrypt(iv, gzip.compress(s.encode("utf-8"), 9), None)
    return (VERROU.replace("__TITRE__", NOMS_COURS[f] + " · enseignant").replace("__NOM__", NOMS_COURS[f])
            .replace("__DONNEES__", base64.b64encode(paquet).decode()))


NW26_COURS = ("2nde.html", "1re.html", "terminale.html")


def numworks26(s, f):
    """2nde, 1re et Terminale : la calculatrice NumWorks récente remplace l'émulateur Epsilon 15.5 intégré.
    Son fichier n'est pas sur le site : compte/numworks.js le prend dans l'espace Firebase privé de l'enseignant."""
    i = s.find('<script type="text/plain" id="nw-epsilon">')
    j = s.find("</script>", i)
    if i < 0 or j < 0:
        sys.exit(f"{f} : émulateur 15.5 introuvable")
    s = s[:i] + s[j + len("</script>"):]
    i = s.find('<div class="nw-fond">')
    j = s.find('<div class="nw-credit">', i)
    if i < 0 or j < 0:
        sys.exit(f"{f} : panneau de la calculatrice introuvable")
    s = s[:i] + '<div class="nw26"></div>\n  ' + s[j:]
    s = re.sub(r'<div class="nw-credit">[^<]*</div>', '<div class="nw-credit">Émulateur NumWorks · © NumWorks · copie privée de l\'enseignant</div>', s, count=1)
    s = s.replace("/* ---- Calculatrice NumWorks (émulateur Epsilon 15.5.0, CC BY-NC-SA 4.0, © NumWorks) ---- */",
                  "/* ---- Calculatrice NumWorks (émulateur chargé depuis l'espace privé de l'enseignant : compte/numworks.js) ---- */")
    i = s.rfind("</body>")
    return s[:i] + '<script src="compte/numworks.js"></script>\n' + s[i:]


def fiches(s, f, emp):
    return ajoute_fin(ajoute_tete(s, f), FICHES, f)


FICHIERS_EN_PLUS = {}  # fichiers annexes produits pendant la reconstruction (nom → contenu)


def appli3pm(s, f, emp, mdp):
    def patch(t, nom):
        t = remplace(t, 'return sessionStorage.getItem("maths3pm-prof-ok") === "1";',
                     f'return sessionStorage.getItem("maths3pm-prof-ok") === "1" || {actif_js(emp)};', nom)
        t = remplace(t, 'sessionStorage.setItem("maths3pm-prof-ok", "1");',
                     f'sessionStorage.setItem("maths3pm-prof-ok", "1"); localStorage.setItem("{CLE}", JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("{CLE}")||"{{}}"),{{e:"{emp}",exp:Date.now()+8*3600e3}})));', nom)
        t = remplace(t, 'sessionStorage.removeItem("maths3pm-prof-ok");',
                     f'sessionStorage.removeItem("maths3pm-prof-ok"); localStorage.removeItem("{CLE}");', nom)
        if mdp:
            sel = re.search(r'sel: "([^"]+)"', t)
            if sel:
                t = re.sub(r'empreinteMdp: "[0-9a-z]+"', f'empreinteMdp: "{cyrb53(mdp + sel.group(1))}"', t)
        return t
    m = re.search(r'(id="page-prof"[^>]*>)(.*?)(</script>)', s, re.S)
    if not m:
        sys.exit(f"{f} : espace prof intégré introuvable")
    page = espace_prof_site(patch(base64.b64decode(m.group(2).strip()).decode("utf-8"), f + " (espace prof)"), f + " (espace prof)")
    # Allègement : l'espace prof (1,7 Mo encodé) devient un fichier à part, chargé seulement quand le prof l'ouvre
    FICHIERS_EN_PLUS["appli-3pm-prof.html"] = page
    s = s[:m.start(2)] + s[m.end(2):]
    s = remplace(s, """    const octets = Uint8Array.from(atob(src.textContent.trim()), c => c.charCodeAt(0));
    f.srcdoc = new TextDecoder().decode(octets);
    document.body.appendChild(f);""", """    document.body.appendChild(f);
    fetch("appli-3pm-prof.html").then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(t => { f.srcdoc = t; })
      .catch(() => { f.remove(); document.documentElement.style.overflow = ""; toast("Espace prof indisponible : vérifie la connexion internet."); });""", f)
    return ajoute_tete(suivi_auto(patch(s, f), f), f)


def espace_prof_site(t, f):
    """Espace prof intégré : sur le site, les suivis et les notes arrivent tout seuls dans le tableau de bord.
    On retire l'import de fichiers, le collage et la saisie des codes d'évaluation ; on garde les codes de déblocage."""
    for a, b, n in [
        ('\n  <button class="btn-profil seulement-prof" data-act="coller" aria-label="Coller un suivi">📋 <span class="txt">Coller un suivi</span></button>'
         '\n  <label class="btn-envoi-mini seulement-prof" for="f-import" role="button" tabindex="0">📥 <span class="txt">Importer des suivis</span></label>', "", 1),
        ("    if (!tous.length) {\n      app.innerHTML = h + vueVide() + `<h2 class=\"sous-titre\">📝 Évaluations</h2>` + vueEvals() + `<h2 class=\"sous-titre\">🔑 Codes de déblocage des chapitres</h2>` + vueCodes([]);",
         "    if (true) {\n      app.innerHTML = h + vueVide() + `<h2 class=\"sous-titre\">🔑 Codes de déblocage des chapitres</h2>` + vueCodes([]);", 1),
        ("""      <h2>Aucun suivi importé pour l'instant</h2>
      <ol>
        <li>Les élèves appuient sur <b>« Envoyer mon suivi »</b> dans leur app, puis choisissent <b>AirDrop</b> et votre iPad.</li>
        <li>Sur votre iPad, enregistrez les fichiers reçus dans un dossier de l'app <b>Fichiers</b> (par exemple « Suivis 3PM »).</li>
        <li>Ici, appuyez sur <b>« Importer des suivis »</b> et sélectionnez tous les fichiers d'un coup.</li>
      </ol>
      <label class="gros-btn" for="f-import" style="max-width:360px;cursor:pointer">📥 Importer des suivis</label>
      <p class="note">Pour passer de l'iPad au PC : « Sauvegarder la classe » crée un seul fichier à importer de la même façon sur l'autre appareil.</p>""",
         """      <h2>Le suivi des élèves est automatique</h2>
      <p>Les élèves n'ont plus rien à envoyer : leurs exercices, leurs traces écrites et leurs notes d'évaluation arrivent tout seuls dans le tableau de bord, dès qu'ils sont connectés.</p>
      <a class="gros-btn" href="tableau-de-bord.html?app=appli-3pm" target="_top" style="max-width:360px;text-decoration:none;text-align:center">📊 Ouvrir le suivi des élèves</a>""", 1),
        ('\n        <br><small class="note">La colonne « Débloqué par » se met à jour avec les suivis reçus.</small>', "", 1),
        ("<th>Code évaluation</th><th>Débloqué par</th>", "<th>Code évaluation</th>", 1),
        ('\n        <td>${ouvert ? "tous" : liste.length ? `<span class="pastille-etat ${n === liste.length ? "ok" : n ? "moyen" : "gris"}">${n}/${liste.length} élève${liste.length > 1 ? "s" : ""}</span>` : "—"}</td>', "", 1),
    ]:
        t = remplace(t, a, b, f, n)
    return t


def suivi_auto(s, f):
    """Sur le site, le suivi part tout seul (compte élève) : plus de bouton « Envoyer mon suivi »,
    et l'évaluation se termine sans export obligatoire (la note arrive dans le tableau de bord)."""
    env = '<button class="gros-btn" data-action="envoyer">📤 Envoyer mon suivi</button>'
    for a, b, n in [
        ('\n      <button class="btn-envoi-mini" data-action="envoyer" aria-label="Envoyer mon suivi">📤 <span class="txt">Envoyer mon suivi</span></button></div>`;', '</div>`;', 1),
        ("Tes réponses restent sur ta tablette. Tu les enverras à ton prof avec le bouton « Envoyer mon suivi ».",
         "Ton travail est enregistré automatiquement avec ton compte : ton prof le voit en direct.", 1),
        ('          <h2>📤 Mon suivi</h2>\n          <p>${txtEnvoi} Envoie ton travail à ton prof quand il te le demande.</p>\n'
         '          <button class="gros-btn" data-action="envoyer">Envoyer mon suivi</button>\n',
         "          <h2>📊 Mon suivi</h2>\n          <p>Ton travail est enregistré automatiquement : ton prof le voit en direct, tu n'as rien à envoyer.</p>\n", 1),
        ("En attendant, termine le chapitre en cours et envoie ton suivi.", "En attendant, termine le chapitre en cours.", 1),
        ('<button class="gros-btn second" data-action="envoyer">📤 Envoyer mon suivi</button><button class="gros-btn" data-code="${chId}">',
         '<button class="gros-btn" data-code="${chId}">', 1),
        (" Pense à envoyer ton suivi !", "", 1),
        (env, "", 2),
        ("Ces informations apparaissent dans le suivi envoyé à ton prof.", "Ces informations apparaissent dans ton suivi.", 1),
        ('\n      <div class="carte"><h2 class="sous-titre">Mes derniers envois</h2><ul>${envois}</ul></div>`;', '`;', 1),
        ("<h3>📤 Envoie ton résultat à ton prof</h3>", "<h3>✓ Résultat transmis à ton prof</h3>", 1),
        ('${ev.exporte ? "✓ Résultat envoyé. Tu peux le renvoyer si besoin." : "Pour terminer l\'évaluation, envoie ton résultat (image ou PDF) à ton prof par AirDrop."}',
         "Ta note est enregistrée automatiquement : ton prof la voit dans son suivi. Tu peux aussi garder ton résultat en image ou en PDF.", 1),
        ('<button class="gros-btn ${ev.exporte ? "" : "desactive"}" data-eval-terminer="${chId}" ${ev.exporte ? "" : "disabled"}>',
         '<button class="gros-btn" data-eval-terminer="${chId}">', 1),
        ("if (!progCh(id).eval.exporte) return; S.evalEnCours = null;", "S.evalEnCours = null;", 1),
        ("<li>📤 À la fin, tu envoies ton résultat (image PNG ou PDF) à ton prof par AirDrop.</li>",
         "<li>📊 À la fin, ta note arrive automatiquement dans le suivi de ton prof.</li>", 1),
        ("avant d'avoir rendu ta copie et envoyé ton résultat à ton prof.", "avant d'avoir rendu ta copie.", 1),
        ('<div class="carte eval-code">', '<div class="carte eval-code" style="display:none">', 1),
    ]:
        s = remplace(s, a, b, f, n)
    return s


def cap(s, f, emp):
    s = remplace(s, "function bilanForm(){", "function bilanForm(){return'';", f)   # plus de bilan image à envoyer (suivi automatique)
    s = re.sub(r"PROF_PW='[^']*'", "PROF_PW=''", s)
    # Plus de carte « Mon espace enseignant » : le suivi est dans le tableau de bord. La validation des points de méthode
    # du brevet blanc se fait sur l'écran de résultat de l'élève, en mode prof.
    s, n = re.subn(r",\s*\{n:'08',t:'MON ESPACE ENSEIGNANT',[^\n]*?'\}(?=\s*\])", "", s)
    if n != 1:
        sys.exit(f"{f} : carte espace enseignant introuvable ({n})")
    s = remplace(s, '<span class="section-note">8 espaces pour progresser', '<span class="section-note">7 espaces pour progresser', f)
    s = remplace(s, "function dnbCorrect(){if(!TS){go('prof');return}", "function dnbCorrect(){if(window.ProfSite&&ProfSite.actif())TS=1;if(!TS){go('prof');return}", f)
    s = remplace(s, "Points de méthode à valider par l’enseignant : ${pf(c.pend)} pt</b> (la note finale peut donc augmenter).`:''}</p>",
                 "Points de méthode à valider par l’enseignant : ${pf(c.pend)} pt</b> (la note finale peut donc augmenter).`:''}</p>"
                 "${c.pend&&window.ProfSite&&ProfSite.actif()?'<button class=\"btn\" style=\"margin-top:10px\" onclick=\"dnbCorrect()\">👩‍🏫 Corriger la copie et valider les points de méthode</button>':''}", f)
    # Plus de codes de séance, ni d'impression ou de téléchargement des fiches de synthèse
    s = remplace(s, "'10 questions'}</em></button></div>${codeCard()}`}", "'10 questions'}</em></button></div>`}", f)
    s = remplace(s, "chapters=function(a){_chapF(a);a.insertAdjacentHTML('beforeend',codeCard())};", "chapters=function(a){_chapF(a)};", f)
    s = remplace(s, """h.insertAdjacentHTML('beforeend','<button class="btn g" onclick="window.print()">📄 Enregistrer cette fiche en PDF</button>'+""", """h.insertAdjacentHTML('beforeend',''+""", f)
    s = remplace(s, """else a.insertAdjacentHTML('afterbegin','<div class="row syh"><button class="btn g" onclick="synPrintAll()">📄 Toutes les fiches en PDF</button><small>Dans la fenêtre d’impression, choisis « Enregistrer au format PDF ».</small></div>')};""", "};", f)
    # Plus de « Ma mission du jour » (panneau masqué dans site.css) : on retire aussi son badge et son objectif
    s = remplace(s, ",['Mission du jour',()=>(S.mc||0)>=1,'☀️','Terminer une mission du jour.']", "", f)
    s = remplace(s, '<div class="progress-item"><div><span>Missions du jour terminées</span><b>${S.mc||0}</b></div><div class="bar"><i style="width:${Math.min(100,(S.mc||0)*20)}%"></i></div></div>', "", f)
    s = remplace(s, "function profLogin(){const i=$('#pw');if(i&&i.value.trim()===PROF_PW){V.ok=TS=1;render()}else toast('Mot de passe incorrect')}",
                 "async function profLogin(){const i=$('#pw');if(i&&await ProfSite.verifier(i.value)){ProfSite.activer();V.ok=TS=1;render()}else toast('Mot de passe incorrect')}", f)
    s = remplace(s, "function prof(a){V.ok=TS?1:0;", "function prof(a){if(window.ProfSite&&ProfSite.actif())TS=1;V.ok=TS?1:0;", f)
    s = remplace(s, "function quitProf(){lockProf();", "function quitProf(){if(window.ProfSite)ProfSite.quitter();lockProf();", f)
    # Sur le site, la progression part toute seule dans le tableau de bord : plus de sauvegarde à rappeler ni de bilan à transmettre
    s = remplace(s, "function bkRemind(){", "function bkRemind(){return'';", f)
    s = remplace(s, "<h2>Mes badges et ma sauvegarde</h2>", "<h2>Mes badges</h2>", f)
    i = s.find('\n <div class="panel"><div class="panel-title"><span class="panel-icon">⇩</span><div><h3>Sauvegarde et restauration</h3>')
    j = s.find('<div id="bkm"></div></div>', i)
    if i < 0 or j < 0:
        sys.exit(f"{f} : bloc « Sauvegarde et restauration » introuvable")
    s = s[:i] + s[j + len('<div id="bkm"></div></div>'):]  # sauvegarde inutile : la progression est enregistrée en ligne
    s = remplace(s, "${k('Enseignant','prof','',c=='prof')}", "", f)  # onglet devenu inutile (suivi dans le tableau de bord)
    i = s.find('<h3 class="subheading">Mon bilan pour mon enseignant</h3>')
    j = s.find('<div id="cbm"></div>', i)
    if i < 0 or j < 0 or s.count('<h3 class="subheading">Mon bilan pour mon enseignant</h3>') != 1:
        sys.exit(f"{f} : bloc « Mon bilan pour mon enseignant » introuvable")
    s = s[:i] + ('<h3 class="subheading">📊 Mon suivi</h3><p><small>Ta progression est enregistrée automatiquement avec ton compte : '
                 'ton enseignant la voit en direct, tu n’as rien à lui envoyer.</small></p>') + s[j + len('<div id="cbm"></div>'):]
    s = remplace(s, "function classPanel(){",
                 "function classPanel(){return`<div class=\"card\"><h3>📊 Suivi de la classe</h3><p>Le suivi est automatique : la progression de chaque élève connecté "
                 "(exercices, niveaux, brevets blancs, automatismes, temps) arrive toute seule dans le tableau de bord. Plus besoin d’importer de bilans.</p>"
                 "<div class=\"row\"><a class=\"btn\" href=\"tableau-de-bord.html?app=cap-brevet\" style=\"text-decoration:none\">Ouvrir le suivi des élèves</a></div></div>`;", f)
    return ajoute_tete(s, f)


def valmont(s, f, emp):
    s = remplace(s, "function profIn(){if(($('#ppw').value||'')==='prof2026'){PROF=true;render()}else toast('Mot de passe incorrect.')}",
                 "async function profIn(){if(await ProfSite.verifier($('#ppw').value||'')){ProfSite.activer();PROF=true;render()}else toast('Mot de passe incorrect.')}", f)
    s = remplace(s, "function prof(a){if(!PROF){", "function prof(a){if(!PROF&&window.ProfSite&&ProfSite.actif())PROF=true;if(!PROF){", f)
    s = remplace(s, "onclick=\"PROF=false;go('set')\"", "onclick=\"PROF=false;if(window.ProfSite)ProfSite.quitter();go('set')\"", f)
    # Sur le site, la progression part toute seule dans le tableau de bord : plus de bilan à envoyer ni de sauvegarde
    def retire_section(t, debut):
        i = t.find(debut)
        if i < 0 or t.count(debut) != 1:
            sys.exit(f"{f} : section introuvable : {debut[:60]!r}")
        j = t.find("</section>", i) + len("</section>")
        return t[:i] + t[j:]
    s = retire_section(s, '<section class="card"><h2>📤 Envoyer mon bilan à mon enseignant·e</h2>')
    s = retire_section(s, '<section class="card"><h2>💾 Sauvegarde</h2>')
    i = s.find('<section class="card"><h2>📊 Tableau de classe</h2>')
    j = s.find("</section>", i) + len("</section>")
    if i < 0:
        sys.exit(f"{f} : tableau de classe introuvable")
    s = s[:i] + ('<section class="card"><h2>📊 Suivi de la classe</h2><p>Le suivi est automatique : la progression de chaque élève connecté '
                 '(missions, étoiles, réussite, temps, défis brevet, notions à retravailler) arrive toute seule dans le tableau de bord. '
                 'Plus besoin d’importer de sauvegardes.</p><a class="btn" href="tableau-de-bord.html?app=' + f[:-5] + '" style="text-decoration:none">'
                 'Ouvrir le suivi des élèves</a></section>') + s[j:]
    # Espace enseignant retiré des réglages (le suivi est dans le tableau de bord du site)
    s = retire_section(s, '<section class="card"><h2>👩\u200d🏫 Espace enseignant</h2>')
    # L'écran Espace enseignant n'existe plus : s'il est demandé, on affiche les réglages
    s = remplace(s, "function prof(a){if(!PROF&&window.ProfSite", "function prof(a){V={v:'set'};return set(a);if(!PROF&&window.ProfSite", f)
    # Codes de séance retirés (côté élève dans « Défis » et côté enseignant)
    s = retire_section(s, '<section class="card"><h2>🎟️ Code de séance</h2><p>Ton enseignant·e')
    s = retire_section(s, '<section class="card"><h2>🎟️ Code de séance</h2><p>Les élèves tapent')
    s = s.replace("Ta progression reste sur cet appareil. À la fin, tu envoies ton bilan (PDF ou image) à ton enseignant·e.", "Ta progression est enregistrée avec ton compte.")
    s = remplace(s, "personnages fictifs · la progression reste sur cet appareil.", "personnages fictifs · la progression est enregistrée avec ton compte.", f)
    s = remplace(s, "if(S.intro&&S.xp>=60&&", "if(false&&", f)
    s = re.sub(r" Pense à envoyer ton bilan à ton enseignant·e : [^']*", "", s)
    s = remplace(s, "d’imprimer des fiches d’exercices, de suivre la classe à partir des sauvegardes des élèves et de créer des codes de séance.", "d’imprimer des fiches d’exercices et d’ouvrir le suivi de la classe.", f)
    # Sur le site, la saison 2 récupère toute seule le profil de la saison 1 (compte/compte.js) : plus de fichier à transférer
    if f == "talents-valmont-1.html":
        s = remplace(s, '<p>Ton aventure continue dans l’application <b>Talents de Valmont – Saison 2</b> ! Télécharge ton profil, puis charge-le dans la saison 2 : '
                        'ton personnage, tes pièces, tes compagnons, tes cadres et tes tenues te suivront.</p><div class="row"><button class="btn c" onclick="profilS2()">'
                        '🚀 Télécharger mon profil pour la saison 2</button></div>',
                     "<p>${S.fin?'Bravo, tu as terminé la saison 1 ! Les Olympiades t’attendent dans <b>Talents de Valmont – Saison 2</b>.':"
                     "'La saison 2 s’ouvrira quand tu auras terminé la saison 1 : gagne au moins '+NEED+' tampons, puis réussis la grande finale du Défi brevet (10/20 ou plus).'}"
                     " Ton personnage, tes pièces, tes compagnons, tes cadres et tes tenues te suivront automatiquement.</p>"
                     "${S.fin?'<div class=\"row\"><a class=\"btn c\" href=\"talents-valmont-2.html\" style=\"text-decoration:none\">🚀 Ouvrir la saison 2</a></div>':''}", f)
        s = retire_section(s, '<section class="card s2go"><h2>🚀 Saison 2</h2>')
    if f == "talents-valmont-2.html":
        s = remplace(s, "Tu as joué à la saison 1 ? À l’étape suivante, charge ton profil Valmont : ton personnage, tes pièces et tes objets te suivent.",
                     "Ton profil de la saison 1 est récupéré automatiquement : ton personnage, tes pièces et tes objets te suivent.", f)
        fichier = '<label class="btn c">📂 Charger mon profil Valmont<input type="file" accept=".json,application/json" hidden onchange="importS1(this)"></label>'
        s = remplace(s, '<h2>🚀 Tu viens de la saison 1 ?</h2><p>Dans la saison 1, va dans <b>🛂 Passeport</b> (ou ⚙️ Réglages) et clique sur '
                        '<b>« Télécharger mon profil pour la saison 2 »</b>. Charge ensuite ce fichier ici : ton personnage, tes pièces, tes compagnons, '
                        'tes cadres et tes tenues arrivent avec toi, et Nora se souviendra de tes exploits !</p>\n <div class="row">' + fichier + '</div>',
                     "<h2>🚀 Ton profil de la saison 1</h2><p>${S.s1?'Ton profil de la saison 1 a été récupéré automatiquement':'Ton profil de la saison 1 est récupéré automatiquement dès que tu es connecté·e'} : "
                     "ton personnage, tes pièces, tes compagnons, tes cadres et tes tenues arrivent avec toi, et Nora se souviendra de tes exploits !</p>\n", f)
        s = remplace(s, "Tu peux (re)charger le fichier « profil Valmont » téléchargé dans la saison 1 : ton personnage, tes pièces et tes objets seront ajoutés "
                        "(ta progression de la saison 2 est conservée).</p>" + fichier.replace("btn c", "btn g"),
                     "Il est récupéré automatiquement avec ton compte.</p>", f)
    return ajoute_tete(s, f)


CHALLENGE = """/* Mode prof du site : un seul mot de passe, et entrée directe si le mode prof est déjà actif */
(function () {
  const entrer = profGo, connexion = profLogin;
  window.profGo = async function () {
    const c = document.getElementById("pw");
    ProfSite.ok = await ProfSite.verifier(c ? c.value : "");
    if (ProfSite.ok) ProfSite.activer();
    try { entrer(); } finally { ProfSite.ok = false; }
  };
  window.profLogin = function (m) {
    let enTest = false; try { enTest = !!T && !PROF; } catch (e) {}
    if (!PROF && !enTest && ProfSite.actif()) { ProfSite.ok = true; try { entrer(); } finally { ProfSite.ok = false; } return; }
    return connexion(m);
  };
  const quitter = profQuit;
  window.profQuit = function () { ProfSite.quitter(); return quitter.apply(this, arguments); };
})();"""


def challenge(s, f, emp):
    s, n = re.subn(r"const PU='[^']*',PW='[^']*';", "const PU='',PW='';", s)
    if n != 1:
        sys.exit(f"{f} : identifiants introuvables")
    s = remplace(s, "$('pu').value.trim()===PU&&$('pw').value===PW", "ProfSite.ok", f)
    s, n = re.subn(r'<label class="f">Identifiant<input[^>]*id="pu"[^>]*></label>', "", s)
    if n != 1:
        sys.exit(f"{f} : champ identifiant introuvable ({n})")
    # Même mode prof pour les deux challenges (accueil par niveaux, barre de commandes) ; plus de « Vérifier une capture »
    ici = os.path.dirname(os.path.abspath(__file__))
    lire = lambda n: open(os.path.join(ici, n), encoding="utf-8").read()
    if f == "automatismes-challenge.html":
        s = remplace(s, "Nom verrouillé, bilan avec empreinte à envoyer au professeur.", "Ta note arrive automatiquement dans le suivi de ton professeur.", f)
        s = remplace(s, "<li>Ton nom sera <b>verrouillé</b> et figurera sur le bilan avec ton empreinte numérique.</li>", "", f)
        s = remplace(s, '<p>Trame : <code>${r.tr}</code></p><p>🔐 Empreinte numérique :<br><b style="font-size:1.4rem;letter-spacing:2px">${r.fp}</b></p>', "", f)
        s = remplace(s, "📸 <b>Consigne :</b> fais une <b>capture d’écran</b> de l’encadré ci-dessus (nom, note, code de session, empreinte et détail) et envoie-la à ton professeur via l’ENT.<br>",
                     "✅ Ta note est enregistrée automatiquement : ton professeur la voit dans son suivi.<br>", f)
        s = remplace(s, "' · Empreinte '+r.fp", "''", f)
        s = remplace(s, '<button class="ghost" onclick="profQuit()">Quitter le mode prof</button></div>\'',
                     '<button class="ghost" onclick="profHome()">🧭 Choix des niveaux</button><button class="red" onclick="profQuit()">🚪 Quitter le mode PROF</button></div>\'', f)
        propre = "prof_challenge_auto.js"
    else:
        s = remplace(s, '<button class="ghost" onclick="profHome()">Choix des niveaux</button><button class="red" onclick="profQuit()">Quitter le mode PROF</button>',
                     '<button class="ghost" onclick="profHome()">🧭 Choix des niveaux</button><button class="red" onclick="profQuit()">🚪 Quitter le mode PROF</button>', f)
        s = remplace(s, "<br><small>Empreinte : ${q.e}</small>", "", f)
        propre = "prof_challenge_pourc.js"
    return ajoute_fin(ajoute_tete(s, f), CHALLENGE + "\n" + lire("prof_challenge_commun.js") + "\n" + lire(propre), f)


AUTO3PM = """/* Site : plus d'outil enseignant « Vérifier » ; les notes des tests sont gardées pour le suivi */
(function () {
  { // plus d'outil « Vérifier une capture » : le suivi des tests est automatique
    const st = document.createElement("style"); st.textContent = "#btnOpenVerify,#teacherTool,#verifyModal{display:none!important}"; document.head.appendChild(st);
  }
  const noter = gameOnTest;
  window.gameOnTest = function (score) {
    try { G.hist = (Array.isArray(G.hist) ? G.hist : []).concat({ d: Date.now(), s: score }).slice(-30); } catch (e) {}
    return noter.apply(this, arguments);
  };
})();"""


def auto3pm(s, f, emp):
    # Plus d'empreinte ni de capture d'écran à envoyer : la note arrive toute seule dans le suivi
    s, n1 = re.subn(r'<div class="ta-right">(\s*<div[^>]*>🔐 Empreinte numérique anti-triche)', r'<div class="ta-right" style="display:none">\1', s)
    s, n2 = re.subn(r"(<!-- Consigne Capture d'écran ENT[^>]*-->\s*<div) ", r'\1 style="display:none" ', s)
    s, n3 = re.subn(r"\s*<li>• <strong>(Nom et prénom verrouillés|Ton nom et ton prénom seront verrouillés)</strong>[^\n]*?</li>", "", s)
    s, n4 = re.subn(r"<li>• (Capture d'écran obligatoire à la fin|À la fin, tu feras une <strong>capture d'écran)[^\n]*?</li>",
                    "<li>• Ta note arrive <strong>automatiquement</strong> dans le suivi de ton professeur.</li>", s)
    if (n1, n2, n3, n4) != (1, 1, 1, 1):
        sys.exit(f"{f} : consignes capture/empreinte introuvables {(n1, n2, n3, n4)}")
    return ajoute_fin(ajoute_tete(s, f), AUTO3PM, f)


def ajoute_comptes(s, f, app):  # connexion élève (compte/compte.js), juste après prof.js
    tag = '<script src="prof.js"></script>\n'
    if tag not in s:
        sys.exit(f"{f} : prof.js absent")
    return s.replace(tag, tag + f'<script src="compte/firebase.js"></script>\n<script src="compte/compte.js" data-app="{app}"></script>\n'
                     '<script src="compte/moderation.js"></script>\n<script src="compte/messagerie.js"></script>\n', 1)


CALC_JS = '<script src="calculatrice.js"></script>\n'
CALC_BRANCHE = {  # chaque bouton « calculatrice » existant ouvre la calculatrice verte commune (celle de Cap vers le brevet)
    "appli-3pm": (".calc-btn", ".calc.cache,.calc{display:none!important}"),
    "pythagore": ("#btnOpenCalc,#btnOpenCalc2", "#calcPanel{display:none!important}"),
    "thales": ("#btnOpenCalc,#btnOpenCalc2", "#calcPanel{display:none!important}"),
    "pourcentages-challenge": (None, "#cal{display:none!important}"),
    "talents-valmont-1": (None, "#calc,#calcFab{display:none!important}"),
    "talents-valmont-2": (None, "#calc,#calcFab{display:none!important}"),
}


def ajoute_calc(s, f, app):
    i = s.find("</head>")
    s = s[:i] + CALC_JS + s[i:]
    sel, css = CALC_BRANCHE[app]
    js = "(function () {\n  const st = document.createElement('style'); st.textContent = " + repr(css) + "; document.head.appendChild(st);\n"
    if sel:
        js += ("  document.addEventListener('click', e => { if (!e.target.closest || !e.target.closest(" + repr(sel) + ")) return;\n"
               "    e.preventDefault(); e.stopImmediatePropagation(); Calculatrice.basculer(); }, true);\n")
    if app.startswith("talents-valmont"):
        js += ("  Calculatrice.fab = true; Calculatrice.autorisee = () => calcAllowed();\n"
               "  const avant = window.calcSync; window.calcSync = function () { const r = avant.apply(this, arguments); Calculatrice.sync(); return r; };\n"
               "  Calculatrice.sync();\n")
    js += "})();"
    if app == "pourcentages-challenge":
        s = remplace(s, "onclick=\"tg('cal')\"", "onclick=\"Calculatrice.basculer()\"", f)
    return ajoute_fin(s, js, f)


AFF_JS = '<script src="affichage.js"></script>\n'
SITE_CSS = '<link rel="stylesheet" href="site.css">\n'
PWA = '''<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icones/icone-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Maths">
'''  # application installable sur l'iPad (manifeste, icône)
VALMONT_AFF = ("<p>Taille du texte : ${o('fs',0,'Normale')} ${o('fs',1,'Grande')} ${o('fs',2,'Très grande')}</p>"
               "<p>Thème : ${o('theme','auto','Automatique')} ${o('theme','light','Clair')} ${o('theme','dark','Sombre')}</p>")


def ajoute_site(s, f, app):  # réglages d'affichage communs (affichage.js) et retouches visuelles du site (site.css)
    tag = '<script src="prof.js"></script>\n'
    if tag not in s:
        sys.exit(f"{f} : prof.js absent")
    s = s.replace(tag, tag + AFF_JS, 1)
    i = s.find("</head>")
    s = s[:i] + SITE_CSS + PWA + ('' if 'name="theme-color"' in s[:i] else '<meta name="theme-color" content="#7048e8">\n') + s[i:]
    if app == "appli-3pm":  # même clé que le reste du site : un seul réglage pour tout l'appareil
        s = remplace(s, 'const CLE = "maths3pm-affichage";', 'const CLE = "site-affichage";', f)
    if app.endswith("-challenge"):  # bandeau sur une ligne : Mémo, Tableau de bord, Mode prof réduits à leur icône
        i = s.find('<header class="top">'); j = s.find("</header>", i)
        if i < 0 or j < 0:
            sys.exit(f"{f} : bandeau introuvable")
        tete, n = re.subn(r'<button class="hbtn"([^>]*)>(\S+) ([^<]+)</button>',
                          lambda m: f'<button class="hbtn"{m.group(1)} title="{m.group(3).capitalize()}" aria-label="{m.group(3).capitalize()}">{m.group(2)}</button>', s[i:j])
        if n != 3:
            sys.exit(f"{f} : boutons du bandeau ({n})")
        s = s[:i] + tete + s[j:]
    if app.startswith("talents-valmont"):  # taille et thème : panneau commun « Aa »
        s = remplace(s, VALMONT_AFF, "<p><button class=\"btn sm\" onclick=\"Affichage.ouvrir()\">Aa · Taille du texte, thème, contraste, police</button></p>", f)
        s = remplace(s, "function uiApply(){const r=document.documentElement;r.style.fontSize=[100,112,125][S.pref.fs||0]+'%';"
                        "if(S.pref.theme==='auto')r.removeAttribute('data-theme');else r.setAttribute('data-theme',S.pref.theme);",
                     "function uiApply(){const r=document.documentElement;if(window.Affichage)Affichage.appliquer();", f)
    return s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--mdp")
    ap.add_argument("--comptes", action="store_true", help="ajoute la connexion des élèves (Firebase)")
    a = ap.parse_args()
    pj = os.path.join(a.out, "prof.js")
    js = open(pj, encoding="utf-8").read()
    if a.mdp:
        js = re.sub(r'const EMPREINTE = "[0-9a-f]+"', f'const EMPREINTE = "{pbkdf2(a.mdp)}"', js)
        open(pj, "w", encoding="utf-8").write(js)
    emp = re.search(r'const EMPREINTE = "([0-9a-f]+)"', js).group(1)
    regles = {
        "2nde.html": "cours", "1re.html": "cours", "terminale.html": "cours", "3pm.html": "cours",
        "appli-3pm.html": lambda s, f, e: appli3pm(s, f, e, a.mdp),
        "cap-brevet.html": cap,
        "talents-valmont-1.html": valmont, "talents-valmont-2.html": valmont,
        "automatismes-challenge.html": challenge, "pourcentages-challenge.html": challenge,
        "automatismes-brevet.html": auto3pm, "proportionnalite.html": auto3pm,
        "pythagore.html": auto3pm, "thales.html": auto3pm,
    }
    for nom, fn in regles.items():
        src = os.path.join(a.src, nom)
        if not os.path.exists(src):
            continue
        if fn == "cours":  # cours projetés par le prof : chiffrés, sans compte élève
            if not a.mdp:
                print("ignoré (il faut --mdp pour chiffrer)", nom)
                continue
            s = open(src, encoding="utf-8").read()
            if nom in NW26_COURS:
                s = numworks26(s, nom)
            s = chiffrer(s, nom, a.mdp)
            open(os.path.join(a.out, nom), "w", encoding="utf-8").write(s)
            print("ok (chiffré)", nom)
            continue
        s = fn(open(src, encoding="utf-8").read(), nom, emp)
        if nom[:-5] in CALC_BRANCHE:
            s = ajoute_calc(s, nom, nom[:-5])
        if a.comptes:
            s = ajoute_comptes(s, nom, nom[:-5])
        s = ajoute_site(s, nom, nom[:-5])
        open(os.path.join(a.out, nom), "w", encoding="utf-8").write(s)
        print("ok", nom)
    for nom, s in FICHIERS_EN_PLUS.items():
        open(os.path.join(a.out, nom), "w", encoding="utf-8").write(s)
        print("ok (annexe)", nom)


if __name__ == "__main__":
    main()
