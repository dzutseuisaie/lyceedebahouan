# Devoirs à rendre : mise en route

1. Republier `firestore.rules` dans Firebase (Firestore > Règles > Publier).
2. (Recommandé) Suppression automatique : Firestore > Index/TTL (« Stratégies TTL ») > Créer une stratégie :
   - groupe de collections : `morceaux`
   - champ d'horodatage : `purgeAt`
   Firestore efface alors les fichiers tout seul peu après le délai (jusqu'à environ 24 h de retard).
3. En plus, le site efface lui-même les fichiers expirés dès qu'un enseignant ou un administrateur ouvre l'administration.
   Le nom de l'élève reste coché (collection `remises`, quelques lignes seulement).
