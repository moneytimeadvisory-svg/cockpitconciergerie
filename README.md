# Cockpit Conciergerie

Interface mobile hébergée (GitHub Pages). Elle appelle l'API Apps Script via `config.js` (`window.COCKPIT_API`).
Les sources Apps Script de référence sont dans `apps-script/`. Les données restent dans le Google Sheet ; l'accès est protégé par des liens de connexion à usage unique.

## Essais

- `node --test tests/*.test.js` : essais des réservations et des ménages, sans toucher aux vraies données.
- `node tests/serveur-local.js` : l'appli complète en local, avec des données fictives.

## Plusieurs calendriers par logement

Dans l'onglet `Logements`, colonne `Lien iCal` : coller un lien par ligne dans la même cellule (Airbnb, puis Booking).
Après la mise à jour du script, lancer une fois le menu Conciergerie > « Réparer les formules ».
La première synchro crée l'onglet technique `FluxIcal` et la colonne `Flux iCal` dans `Reservations`.

## Saisie depuis le téléphone (gestion)
Réservations, logements, liens de calendrier et personnes s'ajoutent et se modifient dans l'application. Un accès « Gestion » ne se crée et ne se retire que dans le classeur. Les liens de calendrier sont secrets : ils ne sont jamais renvoyés à l'application.
Mise en ligne : d'abord les 3 fichiers `apps-script/` (nouvelle version du déploiement existant), puis `index.html`, enfin le menu « Réparer les formules ».

## Connexion par lien
Pas de code personnel. Le gérant reçoit un lien par e-mail (15 minutes, une seule fois), l'équipe un lien partagé par le gérant (48 h, une seule fois). L'appareil reste connecté et se déconnecte après 30 jours sans utilisation. L'onglet « Acces » ne contient que des empreintes. L'e-mail du gérant se change seulement dans le classeur : menu Conciergerie > Me connecter.
