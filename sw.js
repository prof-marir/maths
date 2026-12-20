/* Service worker du site : l'application marche sans réseau.
   - Pages et fichiers du site : on essaie d'abord le réseau (toujours la dernière version),
     et sans réseau (ou s'il met plus de 6 s à répondre) on sert la copie gardée sur l'iPad.
   - Polices Google : copie gardée, mise à jour en arrière-plan.
   - Firebase (comptes, progression, messagerie) n'est pas touché : la progression reste sur l'iPad
     et part toute seule au retour du réseau (voir compte/compte.js). */
const VERSION = "2026-12-20";
const CACHE = "maths-" + VERSION;
const COQUILLE = [
  "./", "index.html", "accueil.js", "prof.js", "affichage.js", "site.css", "calculatrice.js",
  "compte/firebase.js", "compte/compte.js", "compte/messagerie.js", "compte/moderation.js",
  "confidentialite.html", "manifest.webmanifest", "icones/icone-192.png", "icones/icone-180.png"
];
// Activités élèves : chargées une fois pour qu'elles s'ouvrent même sans réseau (les cours projetés ne le sont qu'à la première ouverture)
const ACTIVITES = [
  "appli-3pm.html", "cap-brevet.html", "talents-valmont-1.html", "talents-valmont-2.html",
  "automatismes-challenge.html", "pourcentages-challenge.html", "automatismes-brevet.html",
  "proportionnalite.html", "pythagore.html", "thales.html", "ludimaths.html"
];

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(COQUILLE);
    await Promise.allSettled(ACTIVITES.map(u => c.add(u)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("maths-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const POLICES = ["fonts.googleapis.com", "fonts.gstatic.com"];

async function garder(req, rep) {
  if (!rep || !rep.ok || rep.type === "opaqueredirect") return;
  const c = await caches.open(CACHE), u = new URL(req.url);
  if (u.search) {  // fichier versionné (?v=…) : on retire les anciennes versions du même fichier
    for (const k of await c.keys()) { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) await c.delete(k); }
  }
  await c.put(req, rep);
}

async function copie(req) {
  const c = await caches.open(CACHE);
  return (await c.match(req)) || (await c.match(req, { ignoreSearch: true })) ||
    (req.mode === "navigate" && new URL(req.url).pathname.endsWith("/") ? await c.match("index.html") : undefined);
}

async function reseauDAbord(e) {
  const req = e.request;
  const reseau = fetch(req);
  e.waitUntil(reseau.then(rep => garder(req, rep.clone())).catch(() => {}));
  const delai = new Promise(r => setTimeout(r, 6000, "delai"));
  try {
    const r = await Promise.race([reseau, delai]);
    if (r !== "delai") return r;
    return (await copie(req)) || (await reseau);           // réseau trop lent : la copie si on l'a, sinon on attend
  } catch (err) {
    const c = await copie(req);
    if (c) return c;
    if (req.mode === "navigate") return new Response(HORS_LIGNE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    throw err;
  }
}

function copieDAbord(e) {
  const reseau = fetch(e.request);
  e.waitUntil(reseau.then(async rep => { if (rep.ok || rep.type === "opaque") await (await caches.open(CACHE)).put(e.request, rep.clone()); }).catch(() => {}));
  return caches.open(CACHE).then(c => c.match(e.request)).then(deja => deja || reseau);
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin === location.origin) { e.respondWith(reseauDAbord(e)); return; }
  if (POLICES.includes(u.hostname)) e.respondWith(copieDAbord(e));
});

const HORS_LIGNE = `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pas de connexion</title><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;background:#f4f1ff;color:#2b2350;text-align:center">
<div style="max-width:420px;padding:24px"><div style="font-size:3rem">📡</div><h1 style="font-size:1.4rem">Pas de connexion internet</h1>
<p>Cette page n'a pas encore été ouverte sur cet iPad, elle n'est donc pas disponible hors ligne.</p>
<p>Ton travail déjà fait est bien gardé : il partira tout seul au retour du réseau.</p>
<p><a href="index.html" style="display:inline-block;padding:12px 22px;border-radius:99px;background:linear-gradient(90deg,#7048e8,#3b82f6);color:#fff;text-decoration:none;font-weight:700">🏠 Accueil</a></p></div></body></html>`;
