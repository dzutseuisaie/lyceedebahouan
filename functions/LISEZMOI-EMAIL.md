# Activer les e-mails de la « Demande d'information »

Ce code est déjà dans `index.js` (fonction `emailDemande`). Il ne fonctionne qu'après ces étapes :

1. Forfait Blaze activé dans Firebase (carte bancaire demandée ; gratuit dans les petits volumes).
2. Un compte Gmail pour l'envoi, avec la validation en 2 étapes, puis un « mot de passe d'application » (compte Google → Sécurité → Mots de passe d'application).
3. Dans un terminal, à la racine du projet Firebase :
   firebase functions:secrets:set GMAIL_USER          (l'adresse Gmail)
   firebase functions:secrets:set GMAIL_APP_PASSWORD  (le mot de passe d'application)
   cd functions && npm install && cd ..
   firebase deploy --only functions
4. Testez : envoyez une demande depuis « Demande d'information » avec votre adresse e-mail.

Effet : la famille reçoit un accusé de réception, et l'adresse Gmail d'envoi reçoit une alerte pour chaque nouvelle demande.
Limite Gmail : environ 500 e-mails par jour.
