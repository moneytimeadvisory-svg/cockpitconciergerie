# Cockpit Conciergerie

Interface mobile hébergée (GitHub Pages). Elle appelle l'API Apps Script via `config.js` (`window.COCKPIT_API`).
Les sources Apps Script de référence sont dans `apps-script/`. Les données restent dans le Google Sheet ; l'accès est protégé par le code personnel.

## Essais

- `node --test tests/*.test.js` : essais des réservations et des ménages, sans toucher aux vraies données.
- `node tests/serveur-local.js` : l'appli complète en local, avec des données fictives.

## Plusieurs calendriers par logement

Dans l'onglet `Logements`, colonne `Lien iCal` : coller un lien par ligne dans la même cellule (Airbnb, puis Booking).
Après la mise à jour du script, lancer une fois le menu Conciergerie > « Réparer les formules ».
La première synchro crée l'onglet technique `FluxIcal` et la colonne `Flux iCal` dans `Reservations`.
