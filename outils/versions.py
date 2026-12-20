#!/usr/bin/env python3
"""Ajoute ?v=<empreinte du fichier> aux scripts communs du site (prof.js, accueil.js, compte/*.js) dans toutes les pages,
pour que les tablettes chargent toujours la dernière version au lieu d'une copie gardée en cache.
À lancer après chaque reconstruction : python3 outils/versions.py"""
import hashlib, pathlib, re
racine = pathlib.Path(__file__).resolve().parent.parent
communs = ["affichage.js", "site.css", "prof.js", "accueil.js", "calculatrice.js", "compte/compte.js", "compte/firebase.js", "compte/moderation.js", "compte/messagerie.js", "compte/regles.js", "compte/messagerie-prof.js", "compte/comptes-import.js", "compte/quiz-moteur.js", "compte/quiz-prof.js", "compte/numworks.js", "compte/ludimaths-catalogue.js"]
v = {f: hashlib.sha1((racine / f).read_bytes()).hexdigest()[:8] for f in communs if (racine / f).exists()}
for page in sorted(racine.glob("*.html")):
    s = page.read_text(encoding="utf-8")
    t = re.sub(r'(?:src|href)="(' + "|".join(map(re.escape, v)) + r')(\?v=[0-9a-f]*)?"', lambda m: m.group(0).split("=")[0] + f'="{m.group(1)}?v={v[m.group(1)]}"', s)
    if t != s:
        page.write_text(t, encoding="utf-8")
        print("versionné", page.name)
