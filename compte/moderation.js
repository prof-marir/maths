/* Bot modérateur de la messagerie : liste des expressions interdites.
   - dans le navigateur de l'élève : texte normalisé (accents, chiffres à la place des lettres, l.e.t.t.r.e.s séparées, lettres répétées) ;
   - dans les règles de sécurité Firestore (copiées par le prof) : la même liste, sur le texte brut en minuscules.
   Un message qui contient une expression interdite est « retenu » : la classe ne le voit pas, le prof décide. */
(function () {
  "use strict";
  const L = "a-z0-9àâäéèêëîïôöùûüç";                    // lettres d'un mot (pour les limites de mots)
  const MOTS = [
    // insultes
    "con(ne|nes|s)?", "conn?ard(e|s|es)?", "conn?asse(s)?", "salope(s)?", "salaud(s)?", "pute(s)?", "putain", "encul(e|é|er|és|ée|es|ées|ee|ees)?",
    "b[aâ]tard(e|s|es)?", "fdp", "ntm", "tg", "niqu(e|er|es|ez|é|ée|ées|és)", "nik(e|er)? ta", "ta gueule", "ta m[eè]re", "ta race", "fils de (pute|chien|p)",
    "pd", "p[eé]d[eé](s)?", "tapette(s)?", "gouine(s)?", "tarlouze(s)?", "tantouze(s)?", "abruti(e|s|es)?", "d[eé]bile(s)?", "cr[eé]tin(e|s|es)?",
    "idiot(e|s|es)?", "imb[eé]cile(s)?", "mongol(e|s|es)?", "gogol(e|s|es)?", "attard[eé](e|s|es)?", "trisom(ique|iques)", "triso(s)?",
    "bouffon(ne|s|nes)?", "boloss?(e|es)?", "merde(s|ux|use)?", "chier", "batard", "clochard(e|s)?", "grosse vache", "gros porc",
    // sexuel
    "bite(s)?", "couille(s)?", "suce(r|s|z)?", "branl(e|er|es|eur|euse|ette)", "ta chatte", "porno?", "sodomi(e|ser)", "chibre", "teub", "zizi",
    // racisme, xénophobie, haine
    "n[eè]gre(s|sse|sses)?", "n[eé]gro(s)?", "bougnoul(e|es|s)?", "bicot(s)?", "youpin(e|s|es)?", "youtre(s)?", "chinetoque(s)?", "chintok(s)?",
    "bamboula(s)?", "macaque(s)?", "nazi(e|s|es)?", "hitler", "heil", "terroriste(s)?",
    "sale (arabe|noir|juif|juive|blanc|blanche|musulman|chr[eé]tien|chinois|renoi|rebeu|feuj|gitan|roumain|portugais|africain|turc|asiat|black|immigr[eé]|[eé]tranger|migrant|singe|race)(e|s|es)?",
    "retourne (dans|chez) (ton|toi)", "rentre (dans|chez) (ton|toi)",
    // menaces, violence
    "(je vais|jvais|j vais|on va|je v) te (tuer|frapper|d[eé]foncer|niquer|taper|buter|[eé]gorger|planter|casser|massacrer|choper)",
    "cr[eè]ve", "va mourir", "suicide toi", "tue toi", "pends toi", "te buter", "je vais t attendre",
    // vie privée : réseaux, coordonnées
    "snap(chat)?", "insta(gram)?", "tiktok", "whatsapp", "discord", "facebook", "telegram", "mon (num|num[eé]ro|adresse|t[eé]l|mail|snap|insta)",
  ];
  // Coordonnées : téléphone, adresse mail, lien
  const MOTIFS = ["0[1-9]([ .-]?[0-9]{2}){4}", "[+]33", "https?:", "www[.]", "[a-z0-9._-]+@[a-z0-9-]+[.][a-z]{2,}", "[a-z0-9-]+[.](com|fr|net|org|io|be|gg|ly|me)([^a-z]|$)"];

  // Expression unique pour les règles Firestore (RE2, correspondance sur tout le texte)
  const regle = "(?s).*((^|[^" + L + "])(" + MOTS.join("|").replace(/'/g, " ") + ")([^" + L + "]|$)|" + MOTIFS.join("|") + ").*";

  const MOTS_RE = new RegExp("(^|[^" + L + "])(" + MOTS.join("|") + ")(?=[^" + L + "]|$)", "i");
  const MOTIFS_RE = new RegExp(MOTIFS.join("|"), "i");
  const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "€": "e", "!": "i" };
  const sansAccents = t => t.normalize("NFD").replace(/[̀-ͯ]/g, "");
  function variantes(texte) {
    const t = String(texte || "").toLowerCase().replace(/[’'`´_*]/g, " ");
    const s = sansAccents(t);
    const leet = s.replace(/[0134578@$€!]/g, c => LEET[c]);
    // lettres isolées séparées par des espaces, points, tirets : « c.o.n.n.a.r.d » → « connard »
    const colle = leet.replace(/(^|[^a-z])((?:[a-z][\s.\-]+){2,}[a-z])(?=[^a-z]|$)/g, (m, a, b) => a + b.replace(/[\s.\-]+/g, ""));
    const unique = colle.replace(/([a-z])\1+/g, "$1");     // « connnnard » → « conard »
    return [t, s, leet, colle, unique];
  }
  function verifier(texte) {
    const t = String(texte || "").toLowerCase();
    if (MOTIFS_RE.test(t)) return { interdit: true, motif: "coordonnées ou lien" };
    for (const v of variantes(texte)) if (MOTS_RE.test(v)) return { interdit: true, motif: "expression interdite" };
    return { interdit: false };
  }
  // Règlement proposé par défaut (le prof peut le modifier dans le tableau de bord : les élèves le signent à nouveau)
  const REGLEMENT = [
    ["Respect", "Pas d’insulte, de moquerie, de menace ni de harcèlement. Aucun propos raciste, xénophobe ou discriminatoire (origine, religion, handicap, genre, orientation)."],
    ["Vie privée", "Ne donne jamais ton nom complet, ton adresse, ton téléphone, ton mail ni tes réseaux sociaux. Ne demande pas ceux des autres. Pas de photo, pas de lien."],
    ["On est là pour travailler", "Entraide sur les cours et les exercices, questions sur le travail. Pas de spam, pas de messages en majuscules, pas de gros mots."],
    ["Évaluations", "Aucune réponse n’est partagée pendant une évaluation. Ton professeur peut suspendre ou fermer la discussion à tout moment."],
    ["Pas de messages entre élèves", "Tu peux écrire à toute la classe ou à ton professeur, jamais en privé à un autre élève."],
    ["Un souci ?", "Ne règle pas tes comptes dans la discussion. Signale le message (⚑) ou écris à M. Marir dans « Mon enseignant »."],
    ["Le bot modérateur", "Un bot retient automatiquement les messages interdits (insultes, propos racistes, menaces, coordonnées…). Ils restent « en cours de modération » jusqu’à ce que ton professeur les vérifie. Le bot peut se tromper : c’est ton professeur qui décide."],
    ["Ce qui est lu et conservé", "Ton professeur peut lire tous les messages (discussion de classe et messages qui lui sont adressés). Les messages sont supprimés automatiquement après 90 jours."],
    ["Sanctions", "Premier message retenu : avertissement du bot. À partir du deuxième : pause de 10 minutes. Ensuite, suspension décidée par ton professeur. Les faits graves sont traités selon le règlement intérieur de l’établissement."],
    ["Danger", "Si tu es en danger ou si tu penses à te faire du mal : appelle le 3114 (gratuit, 24 h/24) ou le 112 en cas d’urgence. Enfance en danger : 119. Cyberharcèlement : 3018."],
  ];
  window.Moderation = { verifier, regle, MOTS, MOTIFS, REGLEMENT };
})();
