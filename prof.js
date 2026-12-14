/* Mode prof du site : un seul mot de passe pour toutes les applications.
   Le mot de passe n'est pas écrit ici, seulement son empreinte (PBKDF2-SHA256).
   Une seconde dérivation (autre sel) donne la clé qui déchiffre les cours réservés au prof ;
   elle n'est gardée que sur l'appareil du prof, le temps du mode prof.
   Pour changer le mot de passe : python3 outils/mode_prof.py --mdp NOUVEAU ... */
(function () {
  const CLE = "profsite-v1", SEL = "maths-ali59155-v1", ITER = 150000, DUREE = 8 * 3600e3;
  const EMPREINTE = "b5f4eb203638ae3cbf516b8c5c39b3d4c3aa249022c4db81527a448e83cce23b";
  const lire = () => { try { return JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { return null; } };
  const enc = new TextEncoder();
  async function derive(mdp, sel) {
    const k = await crypto.subtle.importKey("raw", enc.encode(String(mdp || "").trim()), "PBKDF2", false, ["deriveBits"]);
    const b = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(sel), iterations: ITER }, k, 256);
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
  }
  let cleEnAttente = null;
  window.ProfSite = {
    ok: false,
    actif() { const t = lire(); return !!(t && t.e === EMPREINTE && t.exp > Date.now()); },
    fin() { const t = lire(); return t ? t.exp : 0; },
    cle() { const t = lire(); return this.actif() && t.k ? t.k : null; },
    activer() {
      const t = lire(), k = cleEnAttente || (t && t.e === EMPREINTE ? t.k : null);
      try { localStorage.setItem(CLE, JSON.stringify(Object.assign({ e: EMPREINTE, exp: Date.now() + DUREE }, k ? { k } : {}))); } catch (e) {}
    },
    quitter() { cleEnAttente = null; try { localStorage.removeItem(CLE); } catch (e) {} window.dispatchEvent(new CustomEvent("profsite:quitte")); },
    async verifier(mdp) {
      try {
        if (await derive(mdp, SEL) !== EMPREINTE) return false;
        cleEnAttente = await derive(mdp, SEL + "-cours");
        return true;
      } catch (e) { return false; }
    },
  };
})();
