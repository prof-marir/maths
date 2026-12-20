/* Fabrique compte/ludimaths-catalogue.js (liste des activités de Ludi'Maths pour le tableau de bord prof)
   à partir de ludimaths.html.  Usage : node outils/ludimaths_catalogue.js */
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const racine = path.resolve(__dirname, "..");
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.route(/^https?:/, r => r.abort());                 // hors ligne : seul le fichier local compte
  await p.goto("file://" + path.join(racine, "ludimaths.html"));
  await p.waitForFunction(() => window.LUDI_CATALOGUE && document.querySelector("#htabs"), null, { timeout: 15000 });
  const c = await p.evaluate(() => window.LUDI_CATALOGUE());
  await b.close();
  const n = c.onglets.reduce((a, o) => a + o.sections.reduce((x, s) => x + s.activites.length, 0), 0);
  const ids = c.onglets.flatMap(o => o.sections.flatMap(s => s.activites.map(a => a[0])));
  if (new Set(ids).size !== ids.length) throw new Error("identifiants en double");
  fs.writeFileSync(path.join(racine, "compte/ludimaths-catalogue.js"),
    "/* Fichier fabriqué par outils/ludimaths_catalogue.js : ne pas modifier à la main. */\nwindow.LUDI_CATALOGUE = " + JSON.stringify(c) + ";\n");
  console.log(n + " activités", c.onglets.map(o => o.titre + " " + o.sections.reduce((x, s) => x + s.activites.length, 0)).join(" · "));
})();
