# Activer les e-mails automatiques et les notifications « application fermée »

Tout le code est déjà dans le site (`functions/index.js`, `assets/notif.js`, `sw.js`). Il manque seulement des réglages qui se font dans votre compte Firebase / Google : je ne peux pas les faire à votre place.

## 1. Forfait Blaze (obligatoire pour les fonctions)
Console Firebase → Utilisation et facturation → Passer au forfait Blaze. Gratuit dans les petits volumes (quota offert), mais une carte bancaire est demandée.

## 2. Clé de notification (vapidKey) – notifications téléphone fermé
Console Firebase → Paramètres du projet → Cloud Messaging → « Certificats Web Push » → Générer une paire de clés.
Copiez la clé publique et collez-la dans `assets/config.js` : `vapidKey: "VOTRE_CLE"`.

## 3. E-mails des demandes (accusé à la famille + alerte à l'administration)
Voir `functions/LISEZMOI-EMAIL.md` (compte Gmail avec « mot de passe d'application », deux secrets Firebase).

## 4. Déploiement des fonctions
Dans un terminal, à la racine du projet :
    npm install -g firebase-tools
    firebase login
    cd functions && npm install && cd ..
    firebase deploy --only functions

## 5. SMS
Les SMS exigent un opérateur payant (ex. Twilio ou un agrégateur camerounais) avec une clé : à choisir ensemble. Tant que ce n'est pas fait, l'interrupteur SMS reste désactivé sur le site.

## 6. E-mails de notification (résumé quotidien)
Même compte d'envoi que le point 3 ; il faudra une fonction planifiée (forfait Blaze). Non activée tant que le point 1 et 3 ne sont pas faits.
