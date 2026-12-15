/* Règles de sécurité Firestore du site (à copier dans la console Firebase depuis le tableau de bord prof).
   Elles protègent les comptes élèves ET la messagerie : le bot modérateur y est inscrit (compte/moderation.js),
   un élève ne peut donc pas le contourner en trafiquant la page. */
(function () {
  "use strict";
  window.ReglesFirestore = function (uid) {
    const BOT = window.Moderation.regle;
    return `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function estProf() { return request.auth != null && request.auth.uid == "${uid}"; }
    function moi(uid) { return request.auth != null && request.auth.uid == uid; }
    function chemin(c, id) { return /databases/$(database)/documents/$(c)/$(id); }
    function fiche() { return get(chemin('eleves', request.auth.uid)).data; }
    function versionReglement() { return get(chemin('config', 'messagerie')).data.version; }
    function aSigne(f) { return f.get('reglement', {}).get('v', -1) == versionReglement(); }
    function etatForum(classe) { return exists(chemin('forums', classe)) ? get(chemin('forums', classe)).data.get('etat', 'ouvert') : 'ouvert'; }
    function interdit(t) { return t.lower().matches('${BOT}'); }
    function eleveOk() { return request.auth != null && exists(chemin('eleves', request.auth.uid)) && fiche().get('actif', true) != false && aSigne(fiche()); }

    // Fiche de chaque élève : créée par le prof ; l'élève ne modifie que sa présence, ses résumés,
    // sa signature du règlement et, pour le bot, son compteur de messages retenus et sa pause (jamais vers le bas)
    match /eleves/{uid} {
      allow read: if estProf() || moi(uid);
      allow create, delete: if estProf();
      allow update: if estProf() || (moi(uid) && changementEleve());
      function changementEleve() {
        let n = request.resource.data;
        let k = n.diff(resource.data).affectedKeys();
        return k.hasOnly(['vu', 'app', 'page', 'apps', 'reglement', 'retenus', 'pause'])
          && (!('reglement' in k) || (n.reglement.keys().hasOnly(['v', 'le']) && n.reglement.v == versionReglement() && n.reglement.le == request.time))
          && (!('retenus' in k) || n.retenus == resource.data.get('retenus', 0) + 1)
          && (!('pause' in k) || n.pause == request.time);
      }

      // Progression détaillée de chaque application
      match /apps/{app} {
        allow read, write: if estProf() || moi(uid);
      }
    }

    // Mots de passe des élèves : lisibles par le prof seulement
    match /secrets/{uid} {
      allow read, write: if estProf();
    }

    // ---------- Messagerie ----------
    // Règlement (version, articles) : tout le monde le lit, seul le prof le modifie
    match /config/{doc} {
      allow read: if request.auth != null;
      allow write: if estProf();
    }

    // État du forum de chaque classe (ouvert, suspendu, fermé) et heure du dernier message
    match /forums/{classe} {
      allow read: if request.auth != null;
      allow write: if estProf();
      allow create, update: if eleveOk() && fiche().classe == classe
        && request.resource.data.diff(resource == null ? {} : resource.data).affectedKeys().hasOnly(['dernier'])
        && request.resource.data.dernier == request.time;
    }

    // Discussion de classe. Statut : visible, retenu (par le bot, en attente du prof) ou supprime
    match /forum/{id} {
      allow read: if estProf() || (request.auth != null && (resource.data.auteur == request.auth.uid
        || (eleveOk() && resource.data.classe == fiche().classe && resource.data.statut in ['visible', 'supprime'] && etatForum(resource.data.classe) != 'ferme')));
      allow create: if estProf() || (eleveOk() && nouveauMessage());
      allow update, delete: if estProf();
      function nouveauMessage() {
        let f = fiche();
        let d = request.resource.data;
        let n = f.get('retenus', 0);
        let apres = getAfter(chemin('eleves', request.auth.uid)).data;
        return d.keys().hasOnly(['classe', 'auteur', 'auteurId', 'texte', 'date', 'statut'])
          && d.auteur == request.auth.uid && d.auteurId == f.id && d.classe == f.classe && d.date == request.time
          && d.texte is string && d.texte.size() > 0 && d.texte.size() <= 300
          && f.get('suspendu', false) != true
          && etatForum(f.classe) == 'ouvert'
          && (f.get('pause', null) == null || request.time > f.pause + duration.value(10, 'm'))
          && (d.statut == 'visible' ? !interdit(d.texte)
              : (d.statut == 'retenu' && apres.get('retenus', 0) == n + 1 && (n + 1 < 2 || apres.get('pause', null) == request.time)));
      }
    }

    // Signalements d'un message de la classe par un autre élève (un seul par élève et par message)
    match /signalements/{id} {
      allow read, update, delete: if estProf();
      allow create: if eleveOk()
        && request.resource.data.keys().hasOnly(['msg', 'par', 'parId', 'classe', 'date'])
        && request.resource.data.par == request.auth.uid && request.resource.data.parId == fiche().id
        && request.resource.data.classe == fiche().classe && request.resource.data.date == request.time
        && id == request.resource.data.msg + '_' + request.auth.uid
        && get(chemin('forum', request.resource.data.msg)).data.classe == fiche().classe;
    }

    // Messages privés élève ↔ enseignant (jamais entre élèves)
    match /prives/{id} {
      allow read: if estProf() || (request.auth != null && resource.data.eleve == request.auth.uid);
      allow create: if (estProf() && request.resource.data.de == 'prof')
        || (eleveOk() && request.resource.data.keys().hasOnly(['eleve', 'eleveId', 'classe', 'de', 'texte', 'date'])
          && request.resource.data.eleve == request.auth.uid && request.resource.data.eleveId == fiche().id
          && request.resource.data.classe == fiche().classe && request.resource.data.de == 'eleve'
          && request.resource.data.date == request.time
          && request.resource.data.texte is string && request.resource.data.texte.size() > 0 && request.resource.data.texte.size() <= 1000);
      allow update, delete: if estProf();
    }

    // Fil privé de chaque élève : heures du dernier message et de la dernière lecture (pour les pastilles « non lu »)
    match /fils/{uid} {
      allow read: if estProf() || moi(uid);
      allow write: if estProf();
      allow create, update: if moi(uid) && eleveOk() && filOk();
      function filOk() {
        let n = request.resource.data;
        let k = n.diff(resource == null ? {} : resource.data).affectedKeys();
        return k.hasOnly(['dernierEleve', 'luEleve'])
          && (!('dernierEleve' in k) || n.dernierEleve == request.time)
          && (!('luEleve' in k) || n.luEleve == request.time);
      }
    }

    // ---------- Quiz notés ----------
    function eleveActif() { return request.auth != null && exists(chemin('eleves', request.auth.uid)) && fiche().get('actif', true) != false; }
    // Ouvert pour ma classe, et pas encore l'heure de fermeture automatique (avec une marge pour les copies rendues à l'heure)
    function quizOuvertPourMoi(q, marge) { let d = get(chemin('quiz', q)).data;
      return d.get('ouvert', false) == true && fiche().classe in d.get('classes', [])
        && (d.get('fermeLe', null) == null || request.time < d.fermeLe + duration.value(marge, 'm')); }
    // Copie corrigée rendue par le prof (quiz fermé) : seulement à ceux de la classe qui ont une note
    function correctionPourMoi(q) { let d = get(chemin('quiz', q)).data;
      return d.get('correction', false) == true && fiche().classe in d.get('classes', [])
        && exists(chemin('notes', q + '__' + fiche().id)); }
    // Titre et état de chaque quiz : un élève ne voit que les quiz ouverts ou dont la correction est rendue
    match /quiz/{q} {
      allow read: if estProf() || (eleveActif() && (resource.data.ouvert == true || resource.data.get('correction', false) == true));
      allow write: if estProf();
    }
    // Questions du quiz : lisibles seulement quand le prof l'a ouvert, et pour les classes choisies
    match /quizContenu/{q} {
      allow read: if estProf() || (eleveActif() && (quizOuvertPourMoi(q, 0) || correctionPourMoi(q)));
      allow write: if estProf();
      // Suite des quiz trop lourds pour un seul document (photos)
      match /morceaux/{i} {
        allow read: if estProf() || (eleveActif() && (quizOuvertPourMoi(q, 0) || correctionPourMoi(q)));
        allow write: if estProf();
      }
    }
    // Suivi en direct le jour du quiz (commencé, avancement, sorties) : écrit par l'élève, lu par le prof seulement
    match /encours/{e} {
      allow read, delete: if estProf();
      allow create, update: if eleveActif() && encoursOk();
      function encoursOk() {
        let d = request.resource.data;
        let f = fiche();
        return d.keys().hasOnly(['quiz', 'id', 'groupe', 'debut', 'maj', 'sorties', 'avance', 'total'])
          && d.quiz is string && e == d.quiz + '__' + f.id && d.id == f.id && quizOuvertPourMoi(d.quiz, 15)
          && d.groupe is list && d.groupe.size() <= 3 && f.id in d.groupe
          && d.debut is timestamp && d.maj == request.time
          && d.sorties is int && d.sorties >= 0 && d.sorties <= 999
          && d.avance is int && d.avance >= 0 && d.avance <= 999
          && d.total is int && d.total >= 0 && d.total <= 999;
      }
    }
    // Notes : nom du document = quiz__identifiant ; une seule note par élève et par quiz, jamais modifiable par l'élève
    match /notes/{n} {
      allow read: if estProf() || (eleveActif() && n.split('__')[1] == fiche().id);
      allow create: if estProf() || (eleveActif() && noteOk());
      allow update, delete: if estProf();
      function noteOk() {
        let d = request.resource.data;
        let f = fiche();
        return d.keys().hasOnly(['quiz', 'titre', 'id', 'par', 'groupe', 'note', 'resultat', 'sorties', 'reprises', 'le', 'copie'])
          && d.quiz is string && quizOuvertPourMoi(d.quiz, 15) && n == d.quiz + '__' + d.id
          && (!('copie' in d) || (d.copie is string && d.copie.size() <= 20000))
          && d.id is string && d.id.size() > 0 && d.id.size() <= 40
          && d.par == f.id && d.groupe is list && d.groupe.size() <= 3 && d.id in d.groupe && f.id in d.groupe
          && d.note is number && d.note >= 0 && d.note <= 20
          && d.sorties is int && d.sorties >= 0
          && (!('reprises' in d) || (d.reprises is int && d.reprises >= 0))
          && d.resultat is string && d.resultat.size() <= 200
          && d.titre is string && d.titre.size() <= 120
          && d.le == request.time;
      }
    }
  }
}`;
  };
})();
