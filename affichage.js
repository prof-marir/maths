/* Réglages d'affichage communs à tout le site : taille du texte, thème clair/sombre/auto,
   contraste élevé, police lisible et espacée. Bouton « Aa » dans le bandeau de chaque page.
   Les réglages sont gardés sur l'appareil (localStorage « site-affichage ») et valent pour toutes les pages.
   Même format que Maths 3PM, qui garde son propre panneau (identique) et lit la même clé. */
(function () {
  "use strict";
  if (window.Affichage) return;
  const CLE = "site-affichage";
  const DEFAUT = { taille: 1, theme: "auto", contraste: false, police: false };
  const PAGE = (decodeURIComponent(location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "")) || "index";
  const h = document.documentElement;
  h.setAttribute("data-page", PAGE);          // pour les retouches propres à chaque page (site.css)
  const lire = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // Reprise des anciens réglages de Maths 3PM ou de Cap sur le Brevet la première fois
  let R = lire(CLE);
  if (!R) {
    const m = lire("maths3pm-affichage"), c = lire("csb_ui");
    R = m ? m : c ? { taille: c.fs >= 130 ? 3 : c.fs >= 115 ? 2 : 1, contraste: !!+c.hc, police: !!+c.dys, theme: "auto" } : {};
    R = Object.assign({}, DEFAUT, R);
    if (m || c) ecrire(CLE, R);
  }
  R = Object.assign({}, DEFAUT, R);

  /* ---------- Thème : on force (ou non) toutes les règles « prefers-color-scheme: dark » des pages ---------- */
  const origine = new WeakMap();
  function regles(liste, f) {
    for (const r of liste) {
      if (r.media && r.cssRules && /prefers-color-scheme\s*:\s*dark/i.test(origine.get(r) || r.media.mediaText)) f(r);
      if (r.cssRules) regles(r.cssRules, f);
    }
  }
  function forcerTheme() {
    for (const s of document.styleSheets) {
      let l; try { l = s.cssRules; } catch (e) { continue; }   // feuilles d'un autre site (polices)
      regles(l, r => {
        if (!origine.has(r)) origine.set(r, r.media.mediaText);
        const t = R.theme === "dark" ? "all" : R.theme === "light" ? "not all" : origine.get(r);
        if (r.media.mediaText !== t) r.media.mediaText = t;
      });
    }
  }
  const sombre = () => R.theme === "dark" || (R.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);


  /* ---------- Couleurs générées : thème sombre et contraste élevé des pages qui n'en ont pas ----------
     On relit les règles CSS de la page et on recopie, dans une feuille ajoutée à la fin, chaque déclaration de couleur
     transformée selon son rôle (fond, texte, bordure). Même chose pour les styles écrits dans les éléments et les SVG. */
  const SOMBRE_NATIF = ["appli-3pm", "talents-valmont-1", "talents-valmont-2"];   // ont déjà un vrai thème sombre
  const CONTRASTE_NATIF = ["appli-3pm", "cap-brevet"];                             // ont déjà un mode contraste
  const genSombre = () => sombre() && !SOMBRE_NATIF.includes(PAGE);
  const genContraste = () => R.contraste && !CONTRASTE_NATIF.includes(PAGE);
  const actifGen = () => genSombre() || genContraste();

  // --- couleurs ---
  const NOMS = { white: [255, 255, 255], black: [0, 0, 0] };
  function enRvb(t) {
    t = t.trim().toLowerCase();
    if (NOMS[t]) return NOMS[t].concat(1);
    let m = t.match(/^#([0-9a-f]{3,8})$/);
    if (m) {
      let x = m[1]; if (x.length === 3 || x.length === 4) x = [...x].map(c => c + c).join("");
      if (x.length !== 6 && x.length !== 8) return null;
      return [0, 2, 4].map(i => parseInt(x.substr(i, 2), 16)).concat(x.length === 8 ? parseInt(x.substr(6, 2), 16) / 255 : 1);
    }
    m = t.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[\s,\/]+/).filter(Boolean); if (p.length < 3) return null;
      const v = p.slice(0, 3).map(x => (x.endsWith("%") ? parseFloat(x) * 2.55 : parseFloat(x)));
      let a = p[3] === undefined ? 1 : p[3].endsWith("%") ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
      return v.some(isNaN) ? null : v.concat(isNaN(a) ? 1 : a);
    }
    m = t.match(/^hsla?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[\s,\/]+/).filter(Boolean); if (p.length < 3) return null;
      const [r, g, b] = deTsl(parseFloat(p[0]) / 360, parseFloat(p[1]) / 100, parseFloat(p[2]) / 100);
      const a = p[3] === undefined ? 1 : p[3].endsWith("%") ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
      return [r, g, b, isNaN(a) ? 1 : a];
    }
    return null;
  }
  function enTsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, s, l];
  }
  function deTsl(h, s, l) {
    if (!s) return [l * 255, l * 255, l * 255];
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { t = (t + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
  }
  const texte = (rvb, a) => { const [r, g, b] = rvb.map(x => Math.round(Math.max(0, Math.min(255, x)))); return a < 1 ? `rgba(${r}, ${g}, ${b}, ${+a.toFixed(3)})` : `rgb(${r}, ${g}, ${b})`; };
  const vif = (s, l) => s > .55 && l > .33 && l < .66;   // couleur d'accent (bouton orange, bleu…) : on la garde
  function transformer(c, role, sombreOn, contrasteOn) {
    let [h, s, l] = enTsl(c);
    const a = c[3];
    if (sombreOn) {
      if (role === "auto") role = l > .5 ? "fond" : "texte";
      if (role === "fond") {
        if (!vif(s, l) && l > .5) { s *= l > .9 ? .25 : .6; l = .1 + (1 - l) * .45; }
      } else if (role === "texte") {
        if (vif(s, l)) l = Math.max(l, .64);
        else if (l < .6) l = .93 - l * .45;
      } else if (role === "bord") {
        if (l > .5 && !vif(s, l)) { l = .2 + (1 - l) * .45; s *= .7; } else if (l < .4) l = .42 + l * .4;
      } else if (role === "ombre") {
        if (l > .7) l = .06;
      }
    }
    if (contrasteOn) {
      const sb = sombreOn;
      if (role === "auto") role = (sb ? l < .5 : l > .5) ? "fond" : "texte";
      if (role === "texte") l = sb ? (l > .45 ? 1 - (1 - l) * .3 : l) : (l < .5 && !vif(s, l) ? l * .45 : l);
      else if (role === "bord") l = sb ? Math.max(l, .62) : Math.min(l, .42);
      else if (role === "fond" && sb && l < .3) l *= .55;
    }
    return texte(deTsl(h, s, l), a);
  }
  const RE_COULEUR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)|hsla?\([^()]*\)|\b(?:white|black)\b/g;
  function transformerValeur(v, role, so, co) {
    if (!v || v.includes("url(")) return v;
    return v.replace(RE_COULEUR, t => { const c = enRvb(t); return c ? transformer(c, role, so, co) : t; });
  }
  function roleDe(prop, roles) {
    if (prop.startsWith("--")) return roles[prop] || "auto";
    if (prop === "color" || prop === "-webkit-text-fill-color" || prop === "caret-color" || prop === "text-decoration-color" || prop.startsWith("outline")) return "texte";
    if (prop.startsWith("background")) return "fond";
    if (prop.startsWith("border") || prop.startsWith("column-rule")) return "bord";
    if (prop === "box-shadow" || prop === "text-shadow") return "ombre";
    if (prop === "fill" || prop === "stroke" || prop === "stop-color" || prop === "flood-color") return "auto";
    return null;
  }

  // Déclarations d'une règle telles qu'écrites (les raccourcis avec var() ne sont pas détaillés par le navigateur)
  function declarations(st) {
    const t = st.cssText, out = [];
    let prof = 0, q = "", debut = 0;
    for (let i = 0; i <= t.length; i++) {
      const c = t[i];
      if (q) { if (c === q && t[i - 1] !== "\\") q = ""; continue; }
      if (c === '"' || c === "'") q = c;
      else if (c === "(") prof++; else if (c === ")") prof--;
      else if ((c === ";" || i === t.length) && prof <= 0) {
        const d = t.slice(debut, i).trim(); debut = i + 1;
        const k = d.indexOf(":"); if (k < 1) continue;
        let v = d.slice(k + 1).trim(), imp = false;
        if (/!\s*important$/i.test(v)) { imp = true; v = v.replace(/!\s*important$/i, "").trim(); }
        out.push([d.slice(0, k).trim(), v, imp]);
      }
    }
    return out;
  }

  // --- rôle des variables CSS d'après leur usage (fond, texte, bordure) ---
  function rolesVariables(feuilles) {
    const n = {};
    const voir = l => { for (const r of l) {
      if (r.style) for (const [p, v] of declarations(r.style)) {
        const role = roleDe(p, {});
        if (!role || role === "auto" || !v.includes("var(--")) continue;
        for (const m of v.matchAll(/var\(\s*(--[\w-]+)/g)) { const o = n[m[1]] = n[m[1]] || {}; o[role] = (o[role] || 0) + 1; }
      }
      if (r.cssRules) voir(r.cssRules);
    } };
    feuilles.forEach(f => voir(f));
    const roles = {};
    for (const [k, o] of Object.entries(n)) {
      const t = Object.entries(o).sort((a, b) => b[1] - a[1]);
      roles[k] = t.length > 1 && t[1][1] >= t[0][1] * .5 && (o.fond && o.texte) ? "accent" : t[0][0] === "ombre" ? "ombre" : t[0][0];
    }
    return roles;
  }

  // --- feuille générée ---
  let feuilleGen = null, signature = "", rolesVar = {};
  function prefixer(sel) {
    return sel.split(/,(?![^()]*\))/).map(x => {
      x = x.trim(); if (!x) return x;
      if (/^(:root|html)\b/.test(x)) return x.replace(/^(:root|html)/, "html.aff-gen");
      return "html.aff-gen " + x;
    }).join(",");
  }
  function feuillesSource() {
    const l = [];
    for (const s of document.styleSheets) {
      if (s.ownerNode && (s.ownerNode.id === "aff-gen" || s.ownerNode.id === "aff-plancher")) continue;
      try { if (s.cssRules) l.push(s.cssRules); } catch (e) {}
    }
    return l;
  }
  function genererFeuille() {
    const so = genSombre(), co = genContraste();
    h.classList.toggle("aff-gen", so || co);
    if (!so && !co) { if (feuilleGen) feuilleGen.textContent = ""; signature = ""; return; }
    const src = feuillesSource();
    const sig = (so ? "S" : "") + (co ? "C" : "") + src.reduce((n, l) => n + l.length, 0) + ":" + src.length;
    if (sig === signature && feuilleGen && feuilleGen.isConnected) return;
    signature = sig;
    rolesVar = rolesVariables(src);
    const out = [], varsCouleur = new Set();
    // 1er passage : variables dont la valeur contient une couleur
    const actives = (liste, f) => { for (const r of liste) {
      if (r.type === 1 && r.style && r.selectorText) f(r);
      else if (r.cssRules && (r.type === 4 || r.type === 12)) {
        let ok = true;
        try { ok = r.type === 4 ? matchMedia(r.media.mediaText || "all").matches : CSS.supports(r.conditionText); } catch (e) {}
        if (ok) actives(r.cssRules, f);
      }
    } };
    src.forEach(l => actives(l, r => { for (const [p, v] of declarations(r.style)) { if (p.startsWith("--") && RE_COULEUR.test(v)) varsCouleur.add(p); RE_COULEUR.lastIndex = 0; } }));
    // Chaque usage d'une variable reçoit la version adaptée à son rôle : var(--x) → var(--aff-f--x, var(--x))
    const CODE = { fond: "f", texte: "t", bord: "b" };
    const reecrire = (v, role) => {
      if (!CODE[role] || !v.includes("var(")) return v;
      let res = "", i = 0;
      while (i < v.length) {
        const j = v.indexOf("var(", i); if (j < 0) { res += v.slice(i); break; }
        let k = j + 4, prof = 1; while (k < v.length && prof) { if (v[k] === "(") prof++; else if (v[k] === ")") prof--; k++; }
        const exp = v.slice(j, k), n = (exp.match(/^var\(\s*(--[\w-]+)/) || [])[1];
        res += v.slice(i, j) + (n && varsCouleur.has(n) ? `var(--aff-${CODE[role]}${n}, ${exp})` : exp);
        i = k;
      }
      return res;
    };
    src.forEach(l => actives(l, r => {
      const decl = [];
      for (const [p, v, important] of declarations(r.style)) {
        const imp = important ? " !important" : "";
        if (p.startsWith("--")) {
          if (!varsCouleur.has(p)) continue;
          const maj = rolesVar[p] && rolesVar[p] !== "accent" ? rolesVar[p] : "auto";
          decl.push(`${p}:${transformerValeur(v, maj, so, co)}${imp}`);
          for (const [role, c] of Object.entries(CODE)) decl.push(`--aff-${c}${p}:${transformerValeur(v, role, so, co)}`);
          continue;
        }
        const role = roleDe(p, rolesVar);
        if (!role || role === "accent") continue;
        // on recopie toutes les déclarations de couleur (même inchangées) pour garder l'ordre de priorité des règles
        decl.push(`${p}:${transformerValeur(reecrire(v, role), role, so, co)}${imp}`);
      }
      if (decl.length) out.push(`${prefixer(r.selectorText)}{${decl.join(";")}}`);
    }));
    if (so) out.push("html.aff-gen{color-scheme:dark}");
    if (!feuilleGen) { feuilleGen = document.createElement("style"); feuilleGen.id = "aff-gen"; }
    feuilleGen.textContent = out.join("\n");
    if (feuilleGen.parentNode !== document.head || document.head.lastElementChild !== feuilleGen) document.head.appendChild(feuilleGen);
  }

  // --- textes jamais plus petits que 12 px (lisibilité sur iPad) ---
  let feuillePl = null, sigPl = "";
  function plancherTexte() {
    const src = feuillesSource();
    const sig = src.reduce((n, l) => n + l.length, 0) + ":" + src.length;
    if (sig === sigPl && feuillePl && feuillePl.isConnected) return;
    sigPl = sig;
    const petit = v => {
      const m = /^(-?[\d.]+)(px|rem|em|%)$/.exec(v.trim()); if (!m) return false;
      const n = +m[1]; return m[2] === "px" ? n < 12 : m[2] === "rem" ? n < .75 : m[2] === "em" ? n < .8 : n < 80;
    };
    const out = [];
    const voir = liste => { for (const r of liste) {
      if (r.type === 1 && r.style && r.selectorText) {
        if (/\b(svg|text|tspan|sup|sub)\b|::?(before|after|marker)/i.test(r.selectorText)) continue;
        for (const [p, v, imp] of declarations(r.style))
          if (p === "font-size" && petit(v)) out.push(`${r.selectorText.split(/,(?![^()]*\))/).map(x => /^(:root|html)\b/.test(x.trim()) ? x : "html.aff-pl " + x.trim()).join(",")}{font-size:max(${v}, 12px)${imp ? " !important" : ""}}`);
      } else if (r.cssRules && (r.type === 4 || r.type === 12)) {
        let ok = true;
        try { ok = r.type === 4 ? matchMedia(r.media.mediaText || "all").matches : CSS.supports(r.conditionText); } catch (e) {}
        if (ok) voir(r.cssRules);
      }
    } };
    src.forEach(voir);
    h.classList.add("aff-pl");
    if (!feuillePl) { feuillePl = document.createElement("style"); feuillePl.id = "aff-plancher"; }
    feuillePl.textContent = out.join("\n");
    if (feuillePl.parentNode !== document.head) document.head.appendChild(feuillePl);
  }

  // --- styles écrits dans les éléments (style="…") et couleurs des SVG ---
  const origStyle = new WeakMap(), origAttr = new WeakMap(), ecrit = new WeakMap();   // ecrit : dernière valeur posée par nous
  let ecriture = false;
  const poser = (el, at, v) => { const e = ecrit.get(el) || {}; e[at] = v; ecrit.set(el, e); el.setAttribute(at, v); };
  const deNous = (el, at) => { const e = ecrit.get(el); return !!e && e[at] === el.getAttribute(at); };
  function traiterElement(el) {
    const so = genSombre(), co = genContraste();
    if (el.hasAttribute && el.hasAttribute("style")) {
      const o = origStyle.has(el) ? origStyle.get(el) : el.getAttribute("style");
      if (!origStyle.has(el)) origStyle.set(el, o);
      if (!so && !co) { if (el.getAttribute("style") !== o) poser(el, "style", o); }
      else {
        const st = el.style, maj = [];
        for (let i = 0; i < st.length; i++) { const p = st[i], role = roleDe(p, rolesVar); if (role && role !== "accent") maj.push([p, role]); }
        if (maj.length) {
          const tmp = document.createElement("i"); tmp.setAttribute("style", o);
          for (const [p, role] of maj) { const v = tmp.style.getPropertyValue(p), t = transformerValeur(v, role, so, co); if (t !== v) tmp.style.setProperty(p, t, tmp.style.getPropertyPriority(p)); }
          const nv = tmp.getAttribute("style");
          if (el.getAttribute("style") !== nv) poser(el, "style", nv);
        }
      }
    }
    if (el instanceof SVGElement) {
      for (const at of ["fill", "stroke", "stop-color"]) {
        if (!el.hasAttribute(at)) continue;
        let o = origAttr.get(el); if (!o) origAttr.set(el, o = {});
        if (!(at in o)) o[at] = el.getAttribute(at);
        const role = at === "fill" && (el.tagName === "text" || el.tagName === "tspan") ? "texte" : "auto";
        const v = so || co ? transformerValeur(o[at], role, so, co) : o[at];
        if (el.getAttribute(at) !== v) poser(el, at, v);
      }
    }
  }
  function traiterArbre(racineEl) {
    if (racineEl.nodeType !== 1 || racineEl.id === "aff-hote") return;
    traiterElement(racineEl);
    racineEl.querySelectorAll("[style],svg [fill],svg [stroke],svg [stop-color],svg[fill],svg[stroke]").forEach(traiterElement);
  }
  let observateurGen = null, inline = false;
  function couleursElements() {
    const actif = actifGen();
    if (!actif && !inline) return;
    inline = actif;
    if (document.body) traiterArbre(document.body);
    if (actif && !observateurGen && document.body) {
      observateurGen = new MutationObserver(l => {
        if (ecriture || !actifGen()) return;
        for (const m of l) {
          if (m.type === "attributes") {
            const el = m.target, at = m.attributeName;
            if (!el.hasAttribute(at) || deNous(el, at)) continue;          // notre propre écriture
            if (at === "style") origStyle.delete(el); else if (origAttr.get(el)) delete origAttr.get(el)[at];
            traiterElement(el);
          }
          else m.addedNodes.forEach(n => traiterArbre(n));
        }
      });
      observateurGen.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "fill", "stroke", "stop-color"] });
    }
  }
  let attenteGen = 0;
  const regenerer = () => { if (attenteGen) return; attenteGen = requestAnimationFrame(() => { attenteGen = 0; plancherTexte(); if (PAGE !== "appli-3pm") { genererFeuille(); couleursElements(); } }); };

  /* ---------- Application ---------- */
  const TAILLE = { 1: "100%", 2: "115%", 3: "130%" };
  function appliquer() {
    plancherTexte();
    if (PAGE === "appli-3pm") return;            // Maths 3PM applique elle-même ces réglages (même clé)
    if (R.theme === "light" || R.theme === "dark") h.setAttribute("data-theme", R.theme); else h.removeAttribute("data-theme");
    h.toggleAttribute("data-contraste", !!R.contraste);
    h.toggleAttribute("data-police-lisible", !!R.police);
    h.setAttribute("data-taille", R.taille);
    h.classList.toggle("aff-sombre", sombre());
    if (PAGE === "cap-brevet") {
      h.dataset.fs = { 1: 100, 2: 115, 3: 130 }[R.taille]; h.dataset.hc = R.contraste ? 1 : 0; h.dataset.dys = R.police ? 1 : 0;
    } else {
      h.style.fontSize = TAILLE[R.taille] || "";
    }
    if (R.police && !document.getElementById("aff-police")) {
      const l = document.createElement("link"); l.id = "aff-police"; l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap";
      document.head.appendChild(l);
    }
    forcerTheme();
    genererFeuille(); couleursElements();
    const b = document.getElementById("aff-bouton"); if (b) b.setAttribute("aria-expanded", !!(hote && hote.isConnected));
    if (hote && hote.isConnected) dessiner();
  }
  function changer(nouveau) { R = Object.assign({}, DEFAUT, nouveau); ecrire(CLE, R); appliquer(); }

  /* ---------- Styles communs (police, contraste, couleurs sombres des pages qui n'en ont pas) ---------- */
  const CSS = `
  :root[data-police-lisible] body, :root[data-police-lisible] body :is(button,input,select,textarea,h1,h2,h3,h4,p,li,td,th,label,a,span,div,b,strong,small,em,i){
    font-family:"Atkinson Hyperlegible",Verdana,"Segoe UI",sans-serif!important}
  :root[data-police-lisible] body{letter-spacing:.03em;word-spacing:.14em;line-height:1.7}
  #site-barre .aff-btn-barre{display:inline-flex;align-items:center;justify-content:center;font:800 .8rem/1.2 'Poppins',system-ui,-apple-system,sans-serif;
    padding:5px 11px;border:2px solid #7048e8;border-radius:99px;background:#fff;color:#5b3fd6;cursor:pointer;white-space:nowrap;min-width:40px}
  html body .aff-btn-barre{display:inline-flex;align-items:center;justify-content:center;font:800 .8rem/1.2 'Poppins',system-ui,-apple-system,sans-serif;
    padding:5px 11px;border:2px solid transparent;border-radius:99px;cursor:pointer;white-space:nowrap;min-width:40px;box-sizing:border-box}
  #site-barre .aff-btn-barre:hover{background:#7048e8;color:#fff}
  #site-barre .aff-btn-barre[aria-expanded="true"]{background:#7048e8;color:#fff}
  .entete #site-barre .aff-btn-barre, header .aff-btn-barre{order:0;background:rgba(255,255,255,.16);color:#fff;border-color:transparent}
  .entete #site-barre .aff-btn-barre:hover, header .aff-btn-barre:hover{background:rgba(255,255,255,.3)}
  @media print{.aff-btn-barre,#aff-hote{display:none!important}}`;
  function style() {
    if (document.getElementById("aff-style")) return;
    const s = document.createElement("style"); s.id = "aff-style";
    s.textContent = CSS;
    (document.head || h).appendChild(s);
  }

  /* ---------- Panneau (même présentation que dans Maths 3PM) ---------- */
  const CSS_PANNEAU = `
  :host{all:initial}
  *{box-sizing:border-box}
  .affichage{position:fixed;z-index:2147482800;top:calc(64px + env(safe-area-inset-top,0px));right:max(16px,env(safe-area-inset-right,0px));
    width:min(400px,calc(100vw - 32px));background:#fff;color:#2b2d42;border:2px solid #3b7cf0;border-radius:18px;box-shadow:0 14px 40px rgba(0,0,0,.2);
    padding:16px;display:flex;flex-direction:column;gap:10px;align-items:flex-start;font:15px/1.4 'Poppins',system-ui,-apple-system,'Segoe UI',sans-serif}
  .aff-titre{font-size:18px;font-weight:800}
  .aff-ligne{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-weight:600}
  .aff-btn{border:0;background:#e4eeff;color:#2b2d42;border-radius:12px;padding:10px 16px;font:600 15px/1.2 'Poppins',system-ui,-apple-system,sans-serif;cursor:pointer;min-height:44px}
  .aff-btn:hover{filter:brightness(.96)}
  .aff-btn.actif{background:#ef8a2a;color:#fff}
  .aff-btn.large{text-align:left}
  .aff-btn.serre{padding:10px 12px}
  .aff-btn:focus-visible{outline:3px solid #3b7cf0;outline-offset:2px}
  small{color:#6b6f8a;font-size:13px}
  .sombre .affichage{background:#221f3b;color:#eceaf8;border-color:#74a7ff}
  .sombre .aff-btn{background:#1c2b4b;color:#eceaf8}
  .sombre .aff-btn.actif{background:#ffad5f;color:#16152a}
  .sombre small{color:#aaa7c6}`;
  let hote = null, racine = null;
  function dessiner() {
    const t = R.taille;
    racine.innerHTML = `<style>${CSS_PANNEAU}</style><div class="${sombre() ? "sombre" : ""}"><div class="affichage" role="dialog" aria-label="Réglages d'affichage">
      <b class="aff-titre">Affichage</b>
      <div class="aff-ligne"><span>Texte :</span>
        ${[1, 2, 3].map(n => `<button class="aff-btn ${t === n ? "actif" : ""}" data-taille="${n}" aria-pressed="${t === n}" aria-label="Taille du texte ${["normale", "grande", "très grande"][n - 1]}">${["A", "A+", "A++"][n - 1]}</button>`).join("")}</div>
      <div class="aff-ligne"><span>Thème :</span>
        ${[["light", "☀️ Clair"], ["dark", "🌙 Sombre"], ["auto", "Auto"]].map(([v, l]) => `<button class="aff-btn serre ${R.theme === v ? "actif" : ""}" data-theme-choix="${v}" aria-pressed="${R.theme === v}">${l}</button>`).join("")}</div>
      <button class="aff-btn large ${R.contraste ? "actif" : ""}" data-bascule="contraste" aria-pressed="${R.contraste}">Contraste élevé : ${R.contraste ? "oui" : "non"}</button>
      <button class="aff-btn large ${R.police ? "actif" : ""}" data-bascule="police" aria-pressed="${R.police}">Police lisible et espacée : ${R.police ? "oui" : "non"}</button>
      <div class="aff-ligne"><button class="aff-btn" data-reinit>Réinitialiser</button><button class="aff-btn" data-fermer>Fermer</button></div>
      <small>Réglages gardés sur cet appareil.</small></div></div>`;
    const b = document.getElementById("aff-bouton");
    if (b) { const r = b.getBoundingClientRect(); if (r.bottom > 0) racine.querySelector(".affichage").style.top = Math.round(r.bottom + 10) + "px"; }
  }
  function ouvrir() {
    if (PAGE === "appli-3pm" && window.AFFICHAGE && AFFICHAGE.ouvrir) return AFFICHAGE.ouvrir();
    if (!hote) {
      hote = document.createElement("div"); hote.id = "aff-hote";
      racine = hote.attachShadow({ mode: "open" });
      racine.addEventListener("click", e => {
        const b = e.target.closest("button"); if (!b) return;
        const n = Object.assign({}, R);
        if (b.dataset.taille) n.taille = +b.dataset.taille;
        else if (b.dataset.bascule) n[b.dataset.bascule] = !n[b.dataset.bascule];
        else if (b.dataset.themeChoix) n.theme = b.dataset.themeChoix;
        else if (b.hasAttribute("data-reinit")) Object.assign(n, DEFAUT);
        else if (b.hasAttribute("data-fermer")) return fermer();
        changer(n);
      });
    }
    document.body.appendChild(hote); dessiner(); appliquer();
    const p = racine.querySelector(".aff-btn.actif") || racine.querySelector("button"); if (p) p.focus({ preventScroll: true });
  }
  function fermer() {
    if (hote && hote.isConnected) { hote.remove(); appliquer(); const b = document.getElementById("aff-bouton"); if (b) b.focus({ preventScroll: true }); }
  }
  const basculer = () => (hote && hote.isConnected ? fermer() : ouvrir());
  document.addEventListener("click", e => {
    if (!hote || !hote.isConnected) return;
    const chemin = e.composedPath();
    if (!chemin.includes(hote) && !e.target.closest("#aff-bouton,.uib,[data-affichage]")) fermer();
  }, true);
  document.addEventListener("keydown", e => { if (e.key === "Escape") fermer(); });

  /* ---------- Bouton « Aa » dans le bandeau ---------- */
  let bouton = null;
  function placerBouton() {
    if (PAGE === "appli-3pm") return;          // bouton « Aa » déjà dans sa barre
    if (PAGE === "cap-brevet") return;         // bouton « Aa » déjà dans son bandeau (il ouvre ce panneau)
    const barre = document.getElementById("site-barre") || (PAGE === "tableau-de-bord" ? document.querySelector("header") : null);
    if (!barre) return;
    if (!bouton) {
      bouton = document.createElement("button"); bouton.type = "button"; bouton.id = "aff-bouton"; bouton.className = "aff-btn-barre";
      bouton.textContent = "Aa"; bouton.title = "Affichage : taille du texte, thème, contraste, police";
      bouton.setAttribute("aria-label", "Réglages d'affichage"); bouton.setAttribute("aria-expanded", "false");
      bouton.addEventListener("click", basculer);
    }
    if (bouton.parentNode !== barre) {
      const avant = PAGE === "tableau-de-bord" ? barre.querySelector("a") : barre.firstChild;
      barre.insertBefore(bouton, avant);
    }
  }

  /* ---------- Démarrage ---------- */
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", appliquer);
  window.addEventListener("storage", e => { if (e.key === CLE) { R = Object.assign({}, DEFAUT, lire(CLE)); appliquer(); } });
  window.addEventListener("pageshow", () => { const n = lire(CLE); if (n && JSON.stringify(Object.assign({}, DEFAUT, n)) !== JSON.stringify(R)) { R = Object.assign({}, DEFAUT, n); appliquer(); } });
  style(); appliquer();
  const demarrer = () => {
    style(); appliquer(); placerBouton();
    if (PAGE === "cap-brevet") window.uiPanel = () => basculer();       // son bouton « Aa » ouvre le panneau commun
    let attente = 0;
    new MutationObserver(l => {
      const feuille = l.some(m => [...m.addedNodes].some(n => n.nodeName === "STYLE" || n.nodeName === "LINK"));
      if (feuille) { if (PAGE !== "appli-3pm") forcerTheme(); regenerer(); }
      if (!attente) attente = requestAnimationFrame(() => { attente = 0; placerBouton(); });
    }).observe(document.documentElement, { childList: true, subtree: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer); else demarrer();
  window.addEventListener("load", () => { if (PAGE !== "appli-3pm") forcerTheme(); regenerer(); placerBouton(); });

  // Application installable et utilisable sans réseau (voir sw.js)
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol))
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(e => console.warn("Hors ligne indisponible", e)));

  window.Affichage = { ouvrir, fermer, basculer, appliquer, reglages: () => Object.assign({}, R), changer, CLE };
})();
