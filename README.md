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
Réservations, logements, liens de calendrier et personnes s'ajoutent et se modifient dans l'application. Le gestionnaire principal (rôle « Gestion » dans le classeur) voit tout ; son accès ne se crée et ne se retire que dans le classeur. Il peut ajouter des gestionnaires (rôle « Gestionnaire ») et leur confier tous les logements ou une liste (colonne « Logements confiés » de l'onglet Codes) : le serveur leur refuse tous les autres. L'onglet Parametres doit proposer « Gestionnaire » dans la liste des rôles. Les liens de calendrier sont secrets : ils ne sont jamais renvoyés à l'application.
Mise en ligne : d'abord les 3 fichiers `apps-script/` (nouvelle version du déploiement existant), puis `index.html`, `app.js` et `sw.js` ensemble, enfin le menu « Réparer les formules ».

## Connexion par lien
Pas de code personnel. Le gérant reçoit un lien par e-mail (15 minutes, une seule fois), l'équipe un lien partagé par le gérant (48 h, une seule fois). L'appareil reste connecté et se déconnecte après 30 jours sans utilisation. L'onglet « Acces » ne contient que des empreintes. L'e-mail du gérant se change seulement dans le classeur : menu Conciergerie > Me connecter.

Une demande de lien faite avec un e-mail n'annule pas les liens déjà envoyés. Plafonds : 5 demandes par heure et 8 par tranche de 6 heures pour une adresse, 20 envois par tranche de 6 heures en tout.

## Règle de sécurité de la page
Le code est dans `app.js` : `index.html` interdit tout script écrit dans le HTML (Content-Security-Policy). Pas d'attribut `onclick=""` ni de balise `<script>` avec du code. Un nouveau service extérieur doit être ajouté à la règle.

## Sans réseau et notifications
`sw.js` garde la page sur le téléphone. Les ménages des 7 prochains jours sont gardés avec leur fiche ; ils sont effacés à la déconnexion. Les saisies et photos attendent dans une file et partent au retour du réseau (sur Android, même application fermée ; sur iPhone, à la prochaine ouverture).
`apps-script/Notifs.gs` prévient l'agent (ménage confié, déplacé, annulé), l'intervenant et la gestion (incident, chevauchement). Le message confié à Apple ou Google est vide. La clé privée est créée au premier usage dans les propriétés du script. Sur iPhone, il faut d'abord poser l'application sur l'écran d'accueil.
L'e-mail d'une personne (facultatif) se saisit dans sa fiche, par le gestionnaire principal seulement : elle peut alors demander elle-même son lien. Le code d'accès d'un logement se saisit dans sa fiche (colonne `Code d'accès`, créée à la première saisie) ; seule la personne à qui le ménage ou l'intervention est confié le voit, avec les gestionnaires du logement.

Essais : `node --test tests/*.test.js`, puis chaque `node tests/navigateur*.js` (Chrome requis).
