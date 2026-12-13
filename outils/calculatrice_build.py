#!/usr/bin/env python3
"""Fabrique calculatrice.js (calculatrice verte « collège » commune au site) à partir de celle de Cap sur le Brevet.
Usage : python3 outils/calculatrice_build.py <cap-brevet.html source> <calculatrice.js sortie>
La calculatrice vit dans un Shadow DOM : ni son style ni ses identifiants ne touchent l'application qui l'accueille."""
import re, sys
src, out = sys.argv[1], sys.argv[2]
s = open(src, encoding="utf-8").read()

# ---------- CSS : toutes les règles de la calculatrice, dans l'ordre ----------
css = "".join(re.findall(r"<style[^>]*>(.*?)</style>", s, re.S))
def blocs(c):
    res, buf, d = [], "", 0
    for ch in c:
        buf += ch
        if ch == "{": d += 1
        elif ch == "}":
            d -= 1
            if d == 0: res.append(buf.strip()); buf = ""
    return res
cle = re.compile(r"calc|\.ck\b|cat-|\.cgl|\.cfr")
garde = []
for r in blocs(css):
    r = re.sub(r"^/\*.*?\*/\s*", "", r, flags=re.S)
    tete = r.split("{")[0]
    if r.startswith("@media print") or "body" in tete or "#toast" in r or tete.startswith("html"): continue
    if r.startswith("@media(max-width:600px)"): continue
    if cle.search(tete) or (r.startswith("@") and cle.search(r)):
        garde.append(r)
garde.append(re.search(r"@keyframes ccb\{[^}]*\}\}", css).group(0))
CSS = "\n".join(garde) + """
:host{all:initial;font-family:'Poppins',system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.35}
#calc.calc{z-index:2147481000;font-size:16px}
.calc-fab{z-index:2147481000}
.btn{min-height:44px;padding:10px 16px;border-radius:13px;border:0;font:700 1rem inherit;font-family:inherit;cursor:pointer}
.btn.c{background:#ef8d78;color:#fff}
b{font-weight:800}
button{font-family:inherit}
#cs-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147481001;background:#14231d;color:#fff;padding:10px 16px;border-radius:12px;font-size:.9rem;max-width:min(520px,90vw);box-shadow:0 6px 20px rgba(0,0,0,.25)}
#cs-toast[hidden]{display:none}
"""

# ---------- JS : moteur et interface de Cap ----------
i = s.find("/* ===== V2.5.2 : calculatrice scientifique =====")
j = s.find("dnbLoad();", i)
js = s[i:j]
i2 = s.find("/* Calculatrice déplaçable"); j2 = s.find("/* ===== V2.4 : BREVET BLANC", i2)
drag = s[i2:j2]

def rep(t, a, b, n=1):
    if t.count(a) != n: sys.exit(f"motif {a[:60]!r} trouvé {t.count(a)} fois")
    return t.replace(a, b)

# autorisation : décidée par l'application qui accueille (par défaut, toujours)
js = re.sub(r"function calcAllowed\(\)\{.*?\n return false\}", "function calcAllowed(){return typeof API.autorisee==='function'?!!API.autorisee():true}", js, flags=re.S)
js = rep(js, "p.hidden=!(ok&&CALC.open);f.hidden=!(ok&&!CALC.open);document.body.classList.toggle('calc-open',ok&&CALC.open);",
         "p.hidden=!(ok&&CALC.open);f.hidden=!(API.fab&&ok&&!CALC.open);document.body.classList.toggle('calc-site-open',ok&&CALC.open);")
js = rep(js, "localStorage.getItem('csb_cg')", "localStorage.getItem('calc_site_guide')")
js = rep(js, "localStorage.setItem('csb_cg','1')", "localStorage.setItem('calc_site_guide','1')")
# recopie : dernier champ de saisie touché dans l'application, sinon le seul champ visible
js = re.sub(r"function calcCopy\(\)\{.*?toast\('Résultat recopié : vérifie, puis valide toi-même ta réponse\.'\)\}",
 """function calcCopy(){if(!(CALC.done&&CALC.res!==null&&!CALC.err))return;
 let el=CALC.target;if(!el||!document.body.contains(el)||el.disabled||el.readOnly||!el.offsetParent)el=null;
 const c=[...document.querySelectorAll(CHAMPS)].filter(x=>!x.disabled&&!x.readOnly&&x.offsetParent);
 if(!el){if(c.length===1)el=c[0];else if(!c.length){toast('Il n’y a pas de champ de réponse à remplir pour le moment.');return}else{toast('Touche d’abord le champ de réponse, puis recopie le résultat.');return}}
 const v=String(CALC.res).replace('.',',');const set=Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set;set.call(el,v);
 el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));el.focus();toast('Résultat recopié : vérifie, puis valide toi-même ta réponse.')}""", js, flags=re.S)
js = rep(js, "document.addEventListener('focusin',e=>{const t=e.target;if(t&&t.matches&&t.matches('[data-ans]'))CALC.target=t});",
         "document.addEventListener('focusin',e=>{const t=e.target;if(t&&t.matches&&t.matches(CHAMPS))CALC.target=t});")
k = js.find("document.body.insertAdjacentHTML('beforeend',`")
html = js[k + len("document.body.insertAdjacentHTML('beforeend',`"): js.rfind("`);")]
js = js[:k]
# les gestionnaires onclick des touches appellent l'objet global CalcSite
js = re.sub(r'onclick="(calc\w+)\(', r'onclick="CalcSite.\1(', js)
html = re.sub(r'onclick="(calc\w+)\(', r'onclick="CalcSite.\1(', html)
drag = drag.replace("document.addEventListener('pointerdown'", "R.addEventListener('pointerdown'").replace("document.getElementById('calc')", "R.getElementById('calc')")

module = """/* Calculatrice verte « collège » commune aux activités du site (reprise de Cap sur le Brevet).
   Fichier fabriqué par outils/calculatrice_build.py : ne pas modifier à la main.
   Utilisation : Calculatrice.ouvrir(), Calculatrice.fermer(), Calculatrice.basculer(), Calculatrice.sync() ;
   Calculatrice.autorisee = () => booléen (où elle est permise) ; Calculatrice.fab = true pour afficher son bouton flottant. */
(function () {
  "use strict";
  if (window.Calculatrice) return;
  const API = window.Calculatrice = { autorisee: null, fab: false };
  const hote = document.createElement("div");
  hote.id = "calc-site";
  const R = hote.attachShadow({ mode: "open" });
  const $ = q => R.querySelector(q);
  const CHAMPS = 'input:not([type]),input[type=text],input[type=number],input[type=search],input[inputmode],textarea';
  let minuteur = 0;
  function toast(m) { const t = $("#cs-toast"); if (!t) return; t.textContent = m; t.hidden = false; clearTimeout(minuteur); minuteur = setTimeout(() => { t.hidden = true; }, 3200); }
""" + js + "\n" + drag + """
  R.innerHTML = `<style>${CSS}</style>""" + html + """<div id="cs-toast" role="status" aria-live="polite" hidden></div>`;
  const pose = () => { if (!hote.isConnected) document.body.appendChild(hote); calcSync(); };
  if (document.body) pose(); else document.addEventListener("DOMContentLoaded", pose);
  const st = document.createElement("style");
  st.textContent = "@media(min-width:700px){body.calc-site-open{padding-right:340px!important}}@media print{#calc-site{display:none!important}}";
  (document.head || document.documentElement).appendChild(st);
  window.CalcSite = { calcKey, calcToggle, calcReset, calcGuide, calcCatToggle, calcCatPick, calcCopy };
  Object.assign(API, {
    ouvrir() { calcToggle(true); },
    fermer() { CALC.open = false; CALC.cat = false; CALC.guide = false; calcSync(); },
    basculer() { calcToggle(!CALC.open); },
    sync: calcSync,
    estOuverte: () => !!CALC.open,
  });
})();
"""
module = module.replace("const CSS_PLACE = 0;", "")
module = module.replace("`<style>${CSS}</style>", "`<style>" + CSS.replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${") + "</style>")
open(out, "w", encoding="utf-8").write(module)
print("écrit", out, len(module), "octets")
