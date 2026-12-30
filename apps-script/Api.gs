/**
 * Cockpit Conciergerie — étape 3 : API de l'application mobile.
 * Déploiement : Déployer > Application Web, exécuter en tant que MOI, accès « Tout le monde » (les accès par appareil protègent tout le reste).
 * Dépend de Ical.gs et Conciergerie.gs.
 */
var APP_URL = 'https://moneytimeadvisory-svg.github.io/cockpitconciergerie/';
var MAX_PHOTO_BYTES = 3 * 1024 * 1024;
var LIEN_MAIL_H = 0.25;        // lien reçu par e-mail : 15 minutes
var LIEN_EQUIPE_H = 48;        // lien partagé par la gestion
var APPAREIL_H = 30 * 24;      // un appareil inutilisé pendant 30 jours est déconnecté
var COL_CODE = 'Code d\'accès';
var MAX_DEMANDES = 5;          // demandes de lien par heure et par adresse
var MAX_DEMANDES_6H = 8;       // et par tranche de 6 heures : une adresse connue ne peut pas être inondée
var MAX_MAILS_6H = 20;         // liens envoyés par tranche de 6 heures, toutes adresses confondues : le quota d'e-mails du compte ne peut pas être vidé

/** Texte simple, jamais une page HtmlService : une telle page permettrait à un visiteur d'appeler les fonctions du script par google.script.run. */
function doGet() { return ContentService.createTextOutput('Cockpit Conciergerie : ouvrez ' + APP_URL); }

/** Accès depuis l'interface hébergée hors Google (GitHub Pages…) : POST texte brut {fn, args:[…]}. Seules ces quatre fonctions sont joignables. */
function doPost(e) {
  var out;
  try {
    var req = JSON.parse(e.postData.contents), a = req.args || [];
    if (req.fn === 'demanderLien') out = demanderLien_(a[0]);
    else if (req.fn === 'entrer') out = entrer_(a[0], a[1]);
    else if (req.fn === 'quitter') out = quitter_(a[0]);
    else if (req.fn === 'api') out = api_(a[0], a[1] || {});
    else out = { ok: false, error: 'Fonction inconnue' };
  } catch (err) { out = { ok: false, error: 'Requête invalide' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Accès : liens à usage unique et appareils connectés ----------
// Onglet technique « Acces » : le classeur ne contient que des empreintes, jamais un lien ni un jeton utilisable.
var ACCES_ENTETES = ['Empreinte', 'ID personne', 'Type', 'Créé le', 'Expire le', 'Vu le', 'Appareil'];
function acces_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Acces');
  if (!sh) { sh = ss.insertSheet('Acces'); sh.appendRow(ACCES_ENTETES); sh.setFrozenRows(1); }
  return ensureColumn_(table_('Acces'), 'Abonnement');
}
function empreinte_(jeton) { return 'h:' + hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'acces|' + jeton, Utilities.Charset.UTF_8)); }
function active_(id) { return table_('Codes').rows.filter(function (c) { return c['ID personne'] === id && c['Actif'] === 'Oui' && !c['Révoqué le']; })[0]; }
/** Crée un accès et rend le jeton en clair, une seule fois. */
function creerAcces_(id, type, heures, appareil) {
  var jeton = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), now = new Date();
  appendRow_(acces_(), { 'Empreinte': empreinte_(jeton), 'ID personne': id, 'Type': type, 'Créé le': now, 'Expire le': new Date(now.getTime() + heures * 3600000), 'Vu le': now, 'Appareil': appareil || '' });
  return jeton;
}
/** Accès valide correspondant au jeton, sinon null. La personne doit toujours être active. */
function trouver_(jeton, type) {
  if (!/^[0-9a-f]{64}$/.test(typeof jeton === 'string' ? jeton : '')) return null;
  var h = empreinte_(jeton), t = acces_(), r = t.rows.filter(function (x) { return x['Empreinte'] === h && x['Type'] === type; })[0];
  if (!r || !(new Date(r['Expire le']).getTime() > Date.now())) return null;
  var p = active_(r['ID personne']);
  return p ? { t: t, r: r, me: moi_(p) } : null;
}
/** L'empreinte est effacée mais la ligne reste : aucun numéro de ligne ne bouge pendant une autre exécution. */
function fermer_(t, r) { setCell_(t, r.__row, 'Empreinte', 'fermé'); setCell_(t, r.__row, 'Expire le', new Date(0)); setCell_(t, r.__row, 'Abonnement', ''); }
function fermerTout_(id, type, sauf) {
  var t = acces_();
  t.rows.forEach(function (r) { if (r['ID personne'] === id && r['Empreinte'] !== 'fermé' && r['Empreinte'] !== sauf && (!type || r['Type'] === type)) fermer_(t, r); });
}
/** garder : laisse valables les liens déjà envoyés. Sinon le nouveau lien les remplace. */
function nouveauLien_(id, heures, garder) { if (!garder) fermerTout_(id, 'lien'); return APP_URL + '#e=' + creerAcces_(id, 'lien', heures, ''); }
function verrou_(f) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, error: 'Serveur occupé, réessayez' };
  try { return f(); } finally { lock.releaseLock(); }
}

/** Réponse identique que l'adresse soit connue ou non : on ne révèle pas qui a un accès. */
function demanderLien_(email) {
  var m = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(m) || m.length > 120) return { ok: false, error: 'E-mail invalide' };
  return verrou_(function () {
    var cache = CacheService.getScriptCache(), k = 'd:' + empreinte_(m), k6 = 'j:' + empreinte_(m), n = Number(cache.get(k) || 0), n6 = Number(cache.get(k6) || 0), t = Number(cache.get('mails') || 0);
    if (n >= MAX_DEMANDES) return { ok: false, error: 'Trop de demandes. Réessayez dans une heure.' };
    if (n6 >= MAX_DEMANDES_6H || t >= MAX_MAILS_6H) return { ok: false, error: 'Trop de demandes. Réessayez plus tard, ou demandez un lien à votre gestionnaire.' };
    cache.put(k, String(n + 1), 3600); cache.put(k6, String(n6 + 1), 21600);
    var p = table_('Codes').rows.filter(function (c) { return String(c['E-mail'] || '').trim().toLowerCase() === m && c['Actif'] === 'Oui' && !c['Révoqué le']; })[0];
    // N'importe qui peut faire cette demande : elle n'annule donc jamais un lien déjà envoyé.
    if (p) { cache.put('mails', String(t + 1), 21600); envoyerLien_(p['ID personne'], m, true); }
    return { ok: true };
  });
}
function envoyerLien_(id, email, garder) {
  MailApp.sendEmail({ to: email, name: 'Cockpit Conciergerie', subject: 'Votre lien de connexion',
    body: 'Bonjour,\n\nTouchez ce lien pour vous connecter :\n' + nouveauLien_(id, LIEN_MAIL_H, garder) + '\n\nIl est valable 15 minutes et ne sert qu\'une fois. Si vous n\'avez rien demandé, ignorez ce message.' });
  journal_(id, 'lien_envoye', 'Acces', id, 'par e-mail');
}
function entrer_(jeton, appareil) {
  return verrou_(function () {
    var x = trouver_(jeton, 'lien');
    if (!x) return { ok: false, error: 'Ce lien a déjà servi ou a expiré. Demandez-en un nouveau.' };
    fermer_(x.t, x.r);
    var token = creerAcces_(x.me.id, 'appareil', APPAREIL_H, safe_(appareil, 30) || 'Appareil');
    journal_(x.me.id, 'connexion', 'Acces', x.me.id, safe_(appareil, 30));
    return { ok: true, token: token, me: { id: x.me.id, nom: x.me.nom, role: x.me.role } };
  });
}
function quitter_(token) { return verrou_(function () { var x = trouver_(token, 'appareil'); if (x) fermer_(x.t, x.r); return { ok: true }; }); }
function session_(token) {
  var x = trouver_(token, 'appareil');
  if (!x) throw new Error('SESSION');
  var now = Date.now();
  if (now - new Date(x.r['Vu le']).getTime() > 86400000) {      // au plus une écriture par jour et par appareil
    setCell_(x.t, x.r.__row, 'Vu le', new Date(now)); setCell_(x.t, x.r.__row, 'Expire le', new Date(now + APPAREIL_H * 3600000));
  }
  x.me.acces = x.r['Empreinte'];
  return x.me;
}

// ---------- Point d'entrée unique ----------
/** op = { opId, action, payload }. Les écritures sont dédoublonnées par opId : rejouer une saisie après une coupure ne l'applique pas deux fois. */
function api_(token, op) {
  try {
    var me = session_(token);
    var a = String(op.action), h = READS.hasOwnProperty(a) && READS[a], w = WRITES.hasOwnProperty(a) && WRITES[a];
    if (h) return { ok: true, data: h(me, op.payload || {}) };
    if (!w) throw new Error('Action inconnue');
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) throw new Error('Serveur occupé, réessayez');
    try {
      if (typeof op.opId !== 'string' || !/^[\w-]{1,80}$/.test(op.opId)) throw new Error('Opération sans identifiant');
      if (done_(op.opId)) return { ok: true, dup: true };
      var data = w(me, op.payload || {});
      SpreadsheetApp.getActive().getSheetByName('OpsTraitees').appendRow([op.opId, new Date(), me.id, op.action]);
      return { ok: true, data: data };
    } finally { lock.releaseLock(); if (NOTIF_EN_ATTENTE_) envoyerNotifs_(); }
  } catch (e) {
    var m = String(e && e.message || e);
    // « retry » : panne passagère (serveur occupé, service Google indisponible). Le téléphone garde alors la saisie au lieu de la jeter.
    return { ok: false, error: m === 'SESSION' ? 'Session expirée' : m, session: m === 'SESSION', retry: m.indexOf('Serveur occupé') === 0 || !!e && e.name === 'Exception' };
  }
}
function done_(opId) {
  var sh = SpreadsheetApp.getActive().getSheetByName('OpsTraitees');
  var n = sh.getLastRow() - 1;
  if (n < 1) return false;
  return sh.getRange(2, 1, n, 1).getValues().some(function (r) { return r[0] === opId; });
}

// ---------- Aides ----------
function need_(me, roles) { if (roles.indexOf(me.role) < 0) throw new Error('Accès refusé'); }
/** « Gestion » : gestionnaire principal, voit tout. « Gestionnaire » : seulement les logements que le principal lui confie. */
var GERANTS = ['Gestion', 'Gestionnaire'], TOUS = 'Tous', COL_CONFIES = 'Logements confiés';
/** logs : null = tous les logements. Une case vide ou mal remplie n'ouvre rien. */
function moi_(c) {
  var v = String(c[COL_CONFIES] || '').trim(), role = c['Rôle'];
  return { id: c['ID personne'], nom: c['Nom'], role: role, logs: role === 'Gestion' || (role === 'Gestionnaire' && v === TOUS) ? null : role === 'Gestionnaire' ? v.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x; }) : [] };
}
function voit_(me, logement) { return GERANTS.indexOf(me.role) > -1 && (me.logs === null || !!logement && me.logs.indexOf(logement) > -1); }
function besoin_(me, logement) { if (!voit_(me, logement)) throw new Error('Accès refusé'); }
function logementsDe_(me) { return ref_('Logements').rows.filter(function (l) { return voit_(me, l['ID']); }); }
/** Logement d'une réservation ou d'une intervention. */
function logementDe_(tab, id) { return rowById_(tab, id, tab === 'Reservations' ? 'Réservation' : 'Intervention').r['ID logement']; }
/** Une tâche sans logement reste privée : le principal, son auteur et son responsable. */
function voitTache_(me, t) {
  var l = t['ID logement (facultatif)'];
  return me.role === 'Gestion' || (l ? voit_(me, l) : t['ID responsable'] === me.id || t['Créée par'] === me.id);
}
/** Contrôle la tâche telle qu'elle sera après l'écriture. */
function controleTache_(me, t) {
  if (!voitTache_(me, t)) throw new Error('Accès refusé');
  var c = ref_('Codes').rows.filter(function (x) { return x['ID personne'] === t['ID responsable']; })[0];
  if (c && c['Rôle'] === 'Gestionnaire' && t['ID logement (facultatif)'] && !voit_(moi_(c), t['ID logement (facultatif)'])) throw new Error(c['Nom'] + ' ne gère pas ce logement');
}
/** Le code est rangé comme du texte (apostrophe) : sinon le classeur ferait de 0482 le nombre 482. */
function codeAcces_(l) { return String(l[COL_CODE] === undefined || l[COL_CODE] === null ? '' : l[COL_CODE]).replace(/^'/, ''); }
function logementOf_(id) { return ref_('Logements').rows.filter(function (l) { return l['ID'] === id; })[0]; }
function points_(modele) {
  return ref_('ModelesListe').rows.filter(function (p) { return p['Modèle'] === modele; })
    .sort(function (a, b) { return a['Ordre'] - b['Ordre']; });
}
function parseJson_(s) { try { return s ? JSON.parse(s) : []; } catch (e) { return []; } }
function ids_(s) { return String(s || '').split(',').filter(function (x) { return x; }); }
/** Vue d'un ménage SANS aucune donnée voyageur : l'agent voit adresse, accès, date, liste. */
function menageView_(m, withDetail) {
  var log = logementOf_(m['ID logement']) || {};
  var pts = points_(m['Liste de contrôle']), coches = parseJson_(m['Cochés (JSON)']);
  var v = { id: m['ID'], date: m.date, jour: m.jour, statut: m['Statut'], agent: m['ID agent'],
    logement: { id: log['ID'], nom: log['Nom'], adresse: log['Adresse'] }, total: pts.length, coches: coches.length,
    photos: ids_(m['Photos (ids Drive)']).length };
  if (withDetail) {
    v.consignes = log['Consignes d\'accès'] || ''; v.code = codeAcces_(log);
    v.points = pts.map(function (p) { return { id: p['ID point'], texte: p['Point à contrôler'], coche: coches.indexOf(p['ID point']) > -1 }; });
    v.photoIds = ids_(m['Photos (ids Drive)']);
    v.linge = m['Linge manquant'] || '';
    v.debut = m['Début'] ? new Date(m['Début']).toISOString() : null;
  }
  return v;
}
function menageFor_(me, id) {
  var t = menages_();
  var m = t.rows.filter(function (r) { return r['ID'] === id; })[0];
  if (!m) throw new Error('Ménage inconnu');
  if (!voit_(me, m['ID logement']) && (me.role !== 'Ménage' || m['ID agent'] !== me.id)) throw new Error('Accès refusé');
  return { t: t, m: m };
}
function touch_(t, m) { setCell_(t, m.__row, 'Dernière modif', new Date()); }

// ---------- Lectures ----------
var READS = {
  myMenages: function (me) {
    need_(me, ['Ménage']);
    var limit = new Date(); limit.setDate(limit.getDate() - 7);
    var min = Utilities.formatDate(limit, TZ, 'yyyy-MM-dd');
    var list = menages_().rows.filter(function (m) { return m['ID agent'] === me.id && m['Statut'] !== 'Annulé' && m.date >= min; })
      .map(function (m) { return menageView_(m, false); })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    // Fiches complètes des ménages proches, pour les ouvrir sans réseau. Limité à 7 jours : les consignes d'accès ne restent pas inutilement sur le téléphone.
    var fin = new Date(); fin.setDate(fin.getDate() + 7); var max = Utilities.formatDate(fin, TZ, 'yyyy-MM-dd');
    var fiches = menages_().rows.filter(function (m) { return m['ID agent'] === me.id && (m['Statut'] === 'Affecté' || m['Statut'] === 'En cours') && m.date >= min && m.date <= max; })
      .map(function (m) { return menageView_(m, true); });
    return { today: today_(), menages: list, fiches: fiches, logements: myLogements_(me) };
  },
  exportConformite: function (me, p) { need_(me, GERANTS); return exportConformite_(me, p.annee); },
  /** actif = l'appareil est encore inscrit ici. Sinon l'application se réinscrit d'elle-même. */
  clePush: function (me) {
    var cle = PropertiesService.getScriptProperties().getProperty('PUSH_PUBLIQUE'), r = cle ? { cle: cle } : verrou_(function () { return { cle: clesPush_().pub }; });
    if (!r.cle) throw new Error(r.error);
    r.actif = abonnes_(me.id).some(function (a) { return a['Empreinte'] === me.acces; });
    return r;
  },
  /** Textes des notifications récentes de la personne, lus par le téléphone quand il est réveillé. */
  mesNotifs: function (me) {
    return notifs_().rows.filter(function (n) { return n['ID personne'] === me.id && Date.now() - new Date(n['Créée le']).getTime() < 48 * 3600000; }).slice(-10)
      .map(function (n) { return { id: n['ID'], cle: n['Clé'], titre: n['Titre'], texte: n['Texte'] }; });
  },
  menageDetail: function (me, p) { need_(me, ['Ménage'].concat(GERANTS)); return menageView_(menageFor_(me, p.id).m, true); },
  listMenages: function (me) {   // gestion : tout le planning + alertes
    need_(me, GERANTS);
    var agents = ref_('Codes').rows.filter(function (c) { return c['Rôle'] === 'Ménage' && c['Actif'] === 'Oui'; })
      .map(function (c) { return { id: c['ID personne'], nom: c['Nom'] }; });
    var list = menages_().rows.filter(function (m) { return m['Statut'] !== 'Annulé' && voit_(me, m['ID logement']); }).map(function (m) { return menageView_(m, false); })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return { today: today_(), menages: list, agents: agents, alertes: alertesDe_(me), logements: logementsDe_(me).map(function (l) { return { id: l['ID'], nom: l['Nom'] }; }), work: work_(me), plan: planning_(me), personnes: personnes_(me),
      conformite: conformite_().filter(function (v) { return voit_(me, v.id); }) };
  },
  /** Intervenant (Jardin et entretien) : ses interventions non closes, avec adresse et consignes d'accès. */
  myInterventions: function (me) {
    need_(me, ['Jardin et entretien']);
    var list = table_('Interventions').rows.filter(function (i) { return i['ID'] && i['ID agent'] === me.id && i['Statut'] !== 'Clôturée'; })
      .map(interventionView_)
      .sort(function (a, b) { return (a.urgence === 'Haute' ? 0 : 1) - (b.urgence === 'Haute' ? 0 : 1); });
    return { today: today_(), interventions: list, logements: allLogements_() };
  },
  getPhoto: function (me, p) {   // gestion seulement, et seulement une photo enregistrée dans le classeur
    need_(me, GERANTS);
    var ok = table_('Menages').rows.some(function (m) { return voit_(me, m['ID logement']) && ids_(m['Photos (ids Drive)']).indexOf(p.fileId) > -1; }) ||
             table_('Interventions').rows.some(function (m) { return voit_(me, m['ID logement']) && ids_(m['Photos (ids Drive)']).indexOf(p.fileId) > -1; });
    if (!ok) throw new Error('Photo inconnue');
    var b = DriveApp.getFileById(p.fileId).getBlob();
    return 'data:image/jpeg;base64,' + Utilities.base64Encode(b.getBytes());
  }
};
// ---------- Fiches logement et calendrier (vue Gestion) ----------
function alertesDe_(me) {
  var a = alerts(), log = {};
  if (me.logs === null) return a;
  ['Reservations', 'Menages'].forEach(function (n) { table_(n).rows.forEach(function (r) { log[r['ID']] = r['ID logement']; }); });
  var vu = function (id) { return voit_(me, log[id]); }, paire = function (p) { return vu(p[0]) && vu(p[1]); };
  return { overlaps: a.overlaps.filter(paire), doublons: a.doublons.filter(paire), staleSyncs: a.staleSyncs.filter(function (s) { return voit_(me, s.logement); }), unassignedMenages: a.unassignedMenages.filter(vu) };
}
function planning_(me) {
  var t = today_(), lo = new Date(); lo.setDate(lo.getDate() - 7);
  var min = Utilities.formatDate(lo, TZ, 'yyyy-MM-dd');
  var rows = table_('Reservations').rows.filter(function (r) { return r['ID'] && voit_(me, r['ID logement']) && r['Statut'] !== 'Annulée' && day_(r['Départ']) >= min; });
  var info = {}; rows.forEach(function (r) { info[r['ID']] = r; });
  var vues = rows.map(resaView_), cache = {}, canaux = {};
  findPairs_(vues, 'doublon').forEach(function (p) {      // même séjour vu par deux calendriers : une seule bande
    if (cache[p[0]]) return;
    cache[p[1]] = true; canaux[p[0]] = (canaux[p[0]] || []).concat([info[p[1]]['Canal']]);
  });
  var resas = vues.filter(function (v) { return !cache[v.id]; }).map(function (v) {
    var r = info[v.id];
    return { id: v.id, logement: v.logement, start: v.start, end: v.end, canal: [v.canal].concat(canaux[v.id] || []).join(' + '), bloc: v.icalBloc, manuelle: r['Source'] === 'Manuelle',
      voyageur: r['Voyageur (saisi à la main)'] || '', caution: r['Caution (statut)'] || '' };
  });
  var proprios = {}; proprios_().rows.forEach(function (p) { proprios[p['ID']] = p['Nom']; });
  var logements = logementsDe_(me).map(function (l) {
    var s = l['Dernière synchro iCal'];
    return { id: l['ID'], nom: l['Nom'], adresse: l['Adresse'] || '', type: l['Type'] || '', proprio: proprios[l['ID propriétaire']] || l['ID propriétaire'] || '', consignes: l['Consignes d\'accès'] || '', code: codeAcces_(l),
      ical: !!l['Lien iCal'], liens: links_(l).map(function (k) { return k.canal; }), icalActif: !icalOff_(l), synchro: s instanceof Date ? Utilities.formatDate(s, TZ, 'dd/MM HH:mm') : '' };
  });
  return { resas: resas, logements: logements };
}
// ---------- Interventions : vue de l'intervenant ----------
function interventionView_(i) {
  var l = logementOf_(i['ID logement']) || {};
  return { id: i['ID'], logement: { id: l['ID'], nom: l['Nom'] || i['ID logement'], adresse: l['Adresse'] || '' }, consignes: l['Consignes d\'accès'] || '', code: codeAcces_(l),
    type: i['Type'], description: i['Description'], statut: i['Statut'], urgence: i['Urgence'], photos: ids_(i['Photos (ids Drive)']).length };
}
function interventionFor_(me, id) {
  var x = rowById_('Interventions', id, 'Intervention');
  if (x.r['ID agent'] !== me.id) throw new Error('Accès refusé');
  return x;
}
function closeLinkedTask_(me, x) {      // une intervention close ne laisse pas de tâche ouverte
  if (!x.r['ID tâche']) return;
  var tt = rowById_('Taches', x.r['ID tâche'], 'Tâche');
  if (tt.r['Statut'] !== 'Faite') { setCell_(tt.t, tt.r.__row, 'Statut', 'Faite'); journal_(me.id, 'tache_statut', 'Taches', tt.r['ID'], 'Faite (intervention clôturée)'); }
}
// ---------- Interventions et tâches (vue Gestion) ----------
var STATUTS_INTERVENTION = ['Ouverte', 'Planifiée', 'En cours', 'Clôturée'];
var STATUTS_TACHE = ['À faire', 'En cours', 'Faite'];
var PRIORITES_TACHE = ['Haute', 'Normale', 'Basse'];
function safe_(v, max) { var t = String(v === undefined || v === null ? '' : v).trim().substring(0, max); return /^[=+\-@]/.test(t) ? "'" + t : t; }
function stamp_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm') : String(v || ''); }
function people_() {
  return ref_('Codes').rows.filter(function (c) { return c['Actif'] === 'Oui' && (GERANTS.indexOf(c['Rôle']) > -1 || ROLES_TERRAIN.indexOf(c['Rôle']) > -1); })
    .map(function (c) { return { id: c['ID personne'], nom: c['Nom'], role: c['Rôle'] }; });
}
/** Un gestionnaire ne voit un autre gestionnaire que s'ils partagent un logement. */
function peopleDe_(me) {
  var codes = {}, logs = logementsDe_(me); ref_('Codes').rows.forEach(function (c) { codes[c['ID personne']] = c; });
  return people_().filter(function (p) { return me.role === 'Gestion' || p.role !== 'Gestionnaire' || p.id === me.id || logs.some(function (l) { return voit_(moi_(codes[p.id]), l['ID']); }); });
}
/** Personnes mentionnées par « @Nom » dans un texte (le plus long nom d'abord, mention en début de mot). */
function mentionIds_(txt) {
  var low = ' ' + String(txt || '').toLowerCase(), out = [];
  people_().slice().sort(function (a, b) { return b.nom.length - a.nom.length; }).forEach(function (p) {
    var tag = '@' + String(p.nom).toLowerCase(), i = low.indexOf(tag);
    while (i >= 0) {
      var nx = low.charAt(i + tag.length);
      if (!/[a-z0-9@À-ſ]/.test(low.charAt(i - 1)) && (nx === '' || !/[a-z0-9\u00c0-\u017f]/.test(nx))) {
        if (out.indexOf(p.id) < 0) out.push(p.id);
        low = low.substring(0, i) + new Array(tag.length + 1).join(' ') + low.substring(i + tag.length); break;
      }
      i = low.indexOf(tag, i + 1);
    }
  });
  return out;
}
function personName_(id) { var p = people_().filter(function (x) { return x.id === id; })[0]; return p ? p.nom : ''; }
/** Valide les champs d'une tâche. partial = modification : seuls les champs fournis sont contrôlés. */
function tacheFields_(me, p, partial) {
  var o = {}, has = function (k) { return p[k] !== undefined && p[k] !== null; };
  if (has('titre') || !partial) { var t = safe_(p.titre, 200); if (!t) throw new Error('Donnez un titre à la tâche'); o['Titre'] = t; }
  if (has('priorite')) { if (PRIORITES_TACHE.indexOf(p.priorite) < 0) throw new Error('Priorité inconnue'); o['Priorité'] = p.priorite; }
  if (has('statut')) { if (STATUTS_TACHE.indexOf(p.statut) < 0) throw new Error('Statut inconnu'); o['Statut'] = p.statut; }
  if (has('details')) o['Détails'] = safe_(p.details, 2000);
  if (has('contact')) o['Contact'] = safe_(p.contact, 120);
  if (has('tel')) { var tl = String(p.tel).trim(); if (!/^[0-9 +().\-]{0,40}$/.test(tl)) throw new Error('Téléphone invalide'); o['Téléphone'] = tl; }
  if (has('email')) { var em = String(p.email).trim(); if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw new Error('E-mail invalide'); o['E-mail'] = em.substring(0, 120); }
  if (has('responsable')) { if (p.responsable && !peopleDe_(me).some(function (x) { return x.id === p.responsable; })) throw new Error('Personne inconnue'); o['ID responsable'] = p.responsable; }
  if (has('logement')) { if (p.logement && !logementOf_(p.logement)) throw new Error('Logement inconnu'); o['ID logement (facultatif)'] = p.logement; }
  if (has('echeance')) { if (p.echeance !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(String(p.echeance))) throw new Error('Échéance invalide'); o['Échéance'] = p.echeance === '' ? '' : dateOf_(p.echeance); }
  return o;
}
function work_(me) {
  var intervenants = ref_('Codes').rows.filter(function (c) { return (c['Rôle'] === 'Jardin et entretien' || c['Rôle'] === 'Ménage') && c['Actif'] === 'Oui'; })
    .map(function (c) { return { id: c['ID personne'], nom: c['Nom'], role: c['Rôle'] }; });
  var interventions = table_('Interventions').rows.filter(function (i) { return i['ID'] && voit_(me, i['ID logement']); }).map(function (i) {
    var l = logementOf_(i['ID logement']) || {};
    return { id: i['ID'], logement: { id: l['ID'], nom: l['Nom'] || i['ID logement'] }, type: i['Type'], description: i['Description'], statut: i['Statut'],
      urgence: i['Urgence'], agent: i['ID agent'], tache: i['ID tâche'], photos: ids_(i['Photos (ids Drive)']).length };
  });
  var coms = {};
  table_('Commentaires').rows.forEach(function (c) { (coms[c['ID tâche']] = coms[c['ID tâche']] || []).push({ id: c['ID'], par: personName_(c['Auteur']) || c['Auteur'], date: stamp_(c['Date']), txt: String(c['Texte']), ment: mentionIds_(c['Texte']) }); });
  var taches = table_('Taches').rows.filter(function (t) { return t['ID'] && voitTache_(me, t); }).map(function (t) {
    var l = logementOf_(t['ID logement (facultatif)']) || {};
    return { id: t['ID'], titre: t['Titre'], echeance: t['Échéance'] ? day_(t['Échéance']) : '', responsable: t['ID responsable'], statut: t['Statut'],
      logement: l['Nom'] || '', logementId: l['ID'] || '', intervention: t['ID intervention'],
      priorite: t['Priorité'] || 'Normale', details: t['Détails'] || '', contact: t['Contact'] || '', tel: String(t['Téléphone'] || ''), email: t['E-mail'] || '',
      creePar: personName_(t['Créée par']) || t['Créée par'] || '', creeLe: stamp_(t['Créée le']), com: coms[t['ID']] || [] };
  });
  return { interventions: interventions, taches: taches, intervenants: intervenants, people: peopleDe_(me) };
}
function rowById_(tab, id, what) {
  var t = table_(tab), r = t.rows.filter(function (x) { return x['ID'] === id; })[0];
  if (!r) throw new Error(what + ' inconnu(e)');
  return { t: t, r: r };
}
function myLogements_(me) {
  var ids = {};
  table_('Menages').rows.forEach(function (m) { if (m['ID agent'] === me.id) ids[m['ID logement']] = true; });
  return ref_('Logements').rows.filter(function (l) { return ids[l['ID']]; }).map(function (l) { return { id: l['ID'], nom: l['Nom'] }; });
}
function allLogements_() { return ref_('Logements').rows.map(function (l) { return { id: l['ID'], nom: l['Nom'] }; }); }

// ---------- Saisie depuis le téléphone (gestion) ----------
/** Rôles gérables depuis l'application, par le gestionnaire principal seulement. Un accès « Gestion » (principal) ne se crée ni ne se retire que dans le classeur : pas de blocage ni d'élévation depuis un téléphone. */
var ROLES_TERRAIN = ['Ménage', 'Jardin et entretien'];
/** Choix du principal : « Tous », ou une liste de logements existants. */
function confies_(v) {
  if (v === TOUS) return TOUS;
  if (!Array.isArray(v) || !v.length) throw new Error('Choisissez au moins un logement');
  if (!v.every(function (id) { return !!logementOf_(id); })) throw new Error('Logement inconnu');
  return v.filter(function (id, i) { return v.indexOf(id) === i; }).join(',');
}
/** Les tâches ouvertes qu'un gestionnaire ne peut plus voir reviennent au principal. */
function reprendreTaches_(me, id, garde) {
  var t = table_('Taches'), n = 0;
  t.rows.forEach(function (r) { if (r['ID'] && r['ID responsable'] === id && r['Statut'] !== 'Faite' && !garde(r)) { setCell_(t, r.__row, 'ID responsable', me.id); n++; } });
  return n;
}
function proprios_() { return SpreadsheetApp.getActive().getSheetByName('Proprietaires') ? ref_('Proprietaires') : { rows: [] }; }
/** Fiche du propriétaire portant ce nom, créée au besoin. */
function proprioId_(v) {
  var nom = safe_(v, 80); if (!nom) return '';
  var t = proprios_(), r = t.rows.filter(function (p) { return String(p['Nom']).trim().toLowerCase() === nom.toLowerCase(); })[0];
  if (r) return r['ID'];
  if (!t.h) throw new Error('Onglet Proprietaires introuvable');
  var id = nextId_(t, 'P', 3); appendRow_(t, { 'ID': id, 'Nom': nom }); delete MEMO_['Proprietaires'];
  return id;
}
function personnes_(me) {
  var vus = {}, now = Date.now();
  acces_().rows.forEach(function (a) {
    if (a['Type'] !== 'appareil' || !(new Date(a['Expire le']).getTime() > now)) return;
    (vus[a['ID personne']] = vus[a['ID personne']] || []).push({ nom: a['Appareil'], vu: day_(a['Vu le']), notif: !!a['Abonnement'], ici: a['Empreinte'] === me.acces });
  });
  return table_('Codes').rows.filter(function (c) { return me.role === 'Gestion' || c['ID personne'] === me.id; }).map(function (c) { var id = c['ID personne'], ok = c['Actif'] === 'Oui' && !c['Révoqué le'];
    var v = { id: id, nom: c['Nom'], role: c['Rôle'], actif: ok, terrain: ROLES_TERRAIN.indexOf(c['Rôle']) > -1, moi: id === me.id, logements: c['Rôle'] === 'Gestionnaire' ? moi_(c).logs || TOUS : '', appareils: ok ? vus[id] || [] : [] };
    if (me.role === 'Gestion') v.email = String(c['E-mail'] || '').replace(/^'/, '');
    return v; });
}
/** Le principal gère les accès de tous sauf d'un autre principal. Un gestionnaire ne gère que ses propres appareils. */
function gerable_(me, id) { if (id !== me.id) { need_(me, ['Gestion']); equipe_(id); } }
function equipe_(id) {
  var x = rowPersonne_(id), t = x.t, r = x.r;
  if (r['Rôle'] !== 'Gestionnaire' && ROLES_TERRAIN.indexOf(r['Rôle']) < 0) throw new Error('Cet accès se modifie dans le classeur');
  return { t: t, r: r };
}
function rowPersonne_(id) {
  var t = ensureColumn_(table_('Codes'), COL_CONFIES), r = t.rows.filter(function (x) { return x['ID personne'] === id; })[0];
  if (!r) throw new Error('Personne inconnue');
  return { t: t, r: r };
}
/** E-mail de connexion : une seule personne active par adresse, sinon le lien partirait vers le mauvais accès. */
function email_(v, id) {
  var m = String(v || '').trim().toLowerCase(); if (!m) return '';
  if (!/^[a-z0-9_][^\s@,;<>]*@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(m) || m.length > 120) throw new Error('E-mail invalide');
  if (table_('Codes').rows.some(function (c) { return c['ID personne'] !== id && c['Actif'] === 'Oui' && !c['Révoqué le'] && String(c['E-mail'] || '').trim().toLowerCase() === m; })) throw new Error('Une autre personne utilise déjà cet e-mail');
  return m;
}
function nom_(v, quoi) { var n = safe_(v, 80); if (!n) throw new Error('Donnez un nom ' + quoi); return n; }
function logementFields_(p, partial) {
  var o = {}, has = function (k) { return p[k] !== undefined && p[k] !== null; };
  if (has('nom') || !partial) o['Nom'] = nom_(p.nom, 'au logement');
  if (has('type')) o['Type'] = safe_(p.type, 40);
  if (has('adresse')) o['Adresse'] = safe_(p.adresse, 200);
  if (has('consignes')) o['Consignes d\'accès'] = safe_(p.consignes, 1000);
  if (has('code')) { var c = String(p.code).trim().substring(0, 30); o[COL_CODE] = c ? "'" + c : ''; }
  if (has('proprio')) o['ID propriétaire'] = proprioId_(p.proprio);
  return o;
}

// ---------- Écritures ----------
var WRITES = {
  /** Notifications de l'appareil en main : son adresse d'envoi est rangée avec son accès et disparaît avec lui. */
  abonner: function (me, p) {
    var u = String(p.adresse || ''), t = acces_();
    if (!PUSH_OK.test(u)) throw new Error('Notifications non prises en charge par ce navigateur');
    t.rows.forEach(function (a) { if (a['Empreinte'] === me.acces) setCell_(t, a.__row, 'Abonnement', u); else if (a['Abonnement'] === u) setCell_(t, a.__row, 'Abonnement', ''); });
    if (p.essai) notifier_([me.id], 'essai', 'Notifications activées', 'Vous serez prévenu ici.');
    return { ok: true };
  },
  desabonner: function (me) {
    var t = acces_(); t.rows.forEach(function (a) { if (a['Empreinte'] === me.acces) setCell_(t, a.__row, 'Abonnement', ''); });
    return { ok: true };
  },
  /** Lien pour soi-même, 15 minutes : sur iPhone, l'application posée sur l'écran d'accueil demande une nouvelle connexion. */
  monLien: function (me) { journal_(me.id, 'lien_cree', 'Acces', me.id, 'pour soi-même'); return { lien: nouveauLien_(me.id, LIEN_MAIL_H) }; },
  addReservation: function (me, p) { need_(me, GERANTS); besoin_(me, p.logement); return addManualReservation_(me.id, p); },
  setReservation: function (me, p) { need_(me, GERANTS); besoin_(me, logementDe_('Reservations', p.id)); return updateReservation_(me.id, p); },
  cancelReservation: function (me, p) { need_(me, GERANTS); besoin_(me, logementDe_('Reservations', p.id)); return cancelReservation_(me.id, p.id); },
  addLogement: function (me, p) {
    need_(me, GERANTS);
    var o = logementFields_(p, false), t = table_('Logements'); if (o[COL_CODE]) ensureColumn_(t, COL_CODE);
    o['ID'] = nextId_(t, 'L', 3); appendRow_(t, o); delete MEMO_['Logements'];
    journal_(me.id, 'logement_cree', 'Logements', o['ID'], o['Nom']);
    if (me.role !== 'Gestion') {
      if (me.logs) { var c = rowPersonne_(me.id); setCell_(c.t, c.r.__row, COL_CONFIES, me.logs.concat([o['ID']]).join(',')); delete MEMO_['Codes']; }
      notifier_(ref_('Codes').rows.filter(function (x) { return x['Rôle'] === 'Gestion'; }).map(function (x) { return x['ID personne']; }), 'logement:' + o['ID'], 'Logement ajouté', o['Nom'] + ', par ' + me.nom);
    }
    return { id: o['ID'] };
  },
  setLogement: function (me, p) {
    need_(me, GERANTS); besoin_(me, p.id);
    var o = logementFields_(p, true), x = rowById_('Logements', p.id, 'Logement'), keys = Object.keys(o);
    if (!keys.length) throw new Error('Rien à modifier');
    if (o[COL_CODE] !== undefined) ensureColumn_(x.t, COL_CODE);
    keys.forEach(function (k) { setCell_(x.t, x.r.__row, k, o[k]); }); delete MEMO_['Logements'];
    journal_(me.id, 'logement_modifie', 'Logements', p.id, keys.join(', '));
    return { id: p.id };
  },
  setConformite: function (me, p) { need_(me, GERANTS); besoin_(me, p.id); return setConformite_(me, p); },
  /** Liens de calendrier : secrets, donc jamais renvoyés à l'application ni recopiés dans le journal. Lus aussitôt pour confirmer qu'ils marchent. */
  setLiens: function (me, p) {
    need_(me, GERANTS); besoin_(me, p.id);
    var liens = splitLinks_(p.liens), x = rowById_('Logements', p.id, 'Logement');
    if (!liens.length || !liens.every(function (u) { return /^https:\/\/[^\s"'<>]+$/.test(u); })) throw new Error('Collez un lien complet, qui commence par https://');
    if (p.mode !== 'ajouter' && p.mode !== 'remplacer') throw new Error('Mode inconnu');
    if (p.mode === 'ajouter') liens = splitLinks_([x.r['Lien iCal']].concat(liens).join('\n')).filter(function (u) { return u.indexOf('exemple.invalid') < 0; });
    if (liens.length > 6) throw new Error('6 liens au maximum par logement');
    setCell_(x.t, x.r.__row, 'Lien iCal', liens.join('\n')); delete MEMO_['Logements'];
    journal_(me.id, 'liens_ical', 'Logements', p.id, p.mode + ' : ' + liens.length + ' lien(s)');
    return { lecture: syncLogement_(rowById_('Logements', p.id, 'Logement').r) };
  },
  addPersonne: function (me, p) {
    need_(me, ['Gestion']);
    if (p.role !== 'Gestionnaire' && ROLES_TERRAIN.indexOf(p.role) < 0) throw new Error('Rôle non autorisé depuis l\'application');
    var nom = nom_(p.nom, 'à la personne'), logs = p.role === 'Gestionnaire' ? confies_(p.logements) : '', mail = email_(p.email, ''), t = ensureColumn_(ensureColumn_(table_('Codes'), COL_CONFIES), 'E-mail'), max = 0;
    if (t.rows.some(function (c) { return c['Actif'] === 'Oui' && String(c['Nom']).toLowerCase() === nom.toLowerCase(); })) throw new Error('Une personne active porte déjà ce nom');
    t.rows.forEach(function (c) { var n = parseInt(String(c['ID personne']).replace(/^\D+/, ''), 10); if (n > max) max = n; });
    var id = 'U-' + ('00' + (max + 1)).slice(-Math.max(3, String(max + 1).length));
    appendRow_(t, { 'ID personne': id, 'Nom': nom, 'Rôle': p.role, 'Actif': 'Oui', 'Créé le': dateOf_(today_()), 'Logements confiés': logs, 'E-mail': mail }); delete MEMO_['Codes'];
    journal_(me.id, 'personne_creee', 'Codes', id, nom + ' (' + p.role + (logs ? ' : ' + logs : '') + ')');
    return { id: id, lien: nouveauLien_(id, LIEN_EQUIPE_H) };
  },
  setPersonne: function (me, p) {
    need_(me, ['Gestion']);
    var x = equipe_(p.id), aNom = p.nom !== undefined, aLogs = p.logements !== undefined, aMail = p.email !== undefined;
    if (!aNom && !aLogs && !aMail) throw new Error('Rien à modifier');
    if (aLogs && x.r['Rôle'] !== 'Gestionnaire') throw new Error('Seul un gestionnaire a des logements confiés');
    var nom = aNom ? nom_(p.nom, 'à la personne') : '', logs = aLogs ? confies_(p.logements) : '', mail = aMail ? email_(p.email, p.id) : '';
    if (aMail && mail !== String(x.r['E-mail'] || '').trim().toLowerCase()) { setCell_(ensureColumn_(x.t, 'E-mail'), x.r.__row, 'E-mail', mail); fermerTout_(p.id, 'lien'); }      // un lien déjà parti vers l'ancienne adresse ne sert plus
    if (aNom) setCell_(x.t, x.r.__row, 'Nom', nom);
    if (aLogs) setCell_(x.t, x.r.__row, COL_CONFIES, logs);
    delete MEMO_['Codes'];
    if (aLogs) { var apres = moi_(rowPersonne_(p.id).r); reprendreTaches_(me, p.id, function (t) { return voitTache_(apres, t); }); }
    journal_(me.id, 'personne_modifiee', 'Codes', p.id, (aNom ? 'nom ' : '') + (aLogs ? 'logements : ' + logs : '') + (aMail ? ' e-mail' : ''));
    return { id: p.id };
  },
  /** Lien à partager, valable 48 h et une seule fois. Redonne aussi l'accès à une personne qui l'avait perdu. */
  nouveauLien: function (me, p) {
    need_(me, GERANTS); gerable_(me, p.id);
    if (!active_(p.id)) { var x = equipe_(p.id); setCell_(x.t, x.r.__row, 'Actif', 'Oui'); setCell_(x.t, x.r.__row, 'Révoqué le', ''); delete MEMO_['Codes'];
      try { email_(x.r['E-mail'], p.id); } catch (e) { setCell_(x.t, x.r.__row, 'E-mail', ''); } }      // adresse reprise entre-temps par quelqu'un d'autre
    journal_(me.id, 'lien_cree', 'Acces', p.id, 'à partager');
    return { id: p.id, lien: nouveauLien_(p.id, LIEN_EQUIPE_H) };
  },
  /** Téléphone perdu : coupe tous les appareils et liens de la personne, sauf l'appareil qui fait la demande. */
  deconnecter: function (me, p) {
    need_(me, GERANTS); gerable_(me, p.id);
    fermerTout_(p.id, '', me.acces); journal_(me.id, 'appareils_deconnectes', 'Acces', p.id, '');
    return { id: p.id };
  },
  /** Retire l'accès et remet à affecter ce qui restait à faire par cette personne. */
  revokePersonne: function (me, p) {
    need_(me, ['Gestion']);
    var x = equipe_(p.id); setCell_(x.t, x.r.__row, 'Actif', 'Non'); setCell_(x.t, x.r.__row, 'Révoqué le', dateOf_(today_())); delete MEMO_['Codes'];
    fermerTout_(p.id); journal_(me.id, 'acces_retire', 'Codes', p.id, '');
    var m = table_('Menages'), i = table_('Interventions'), n = x.r['Rôle'] === 'Gestionnaire' ? reprendreTaches_(me, p.id, function () { return false; }) : 0;
    m.rows.forEach(function (r) { if (r['ID agent'] === p.id && r['Statut'] === 'Affecté') { setCell_(m, r.__row, 'ID agent', ''); setCell_(m, r.__row, 'Statut', 'À affecter'); n++; } });
    i.rows.forEach(function (r) { if (r['ID agent'] === p.id && r['Statut'] === 'Planifiée') { setCell_(i, r.__row, 'ID agent', ''); setCell_(i, r.__row, 'Statut', 'Ouverte'); n++; } });
    return { id: p.id, aReaffecter: n };
  },
  startMenage: function (me, p) {
    need_(me, ['Ménage']);
    var x = menageFor_(me, p.id), s = x.m['Statut'];
    if (s === 'En cours') return { statut: s };
    if (s !== 'Affecté') throw new Error('Ce ménage ne peut pas être démarré (' + s + ')');
    setCell_(x.t, x.m.__row, 'Statut', 'En cours'); setCell_(x.t, x.m.__row, 'Début', new Date()); touch_(x.t, x.m);
    journal_(me.id, 'menage_demarre', 'Menages', p.id, '');
    return { statut: 'En cours' };
  },
  saveProgress: function (me, p) {
    need_(me, ['Ménage']);
    var x = menageFor_(me, p.id);
    if (x.m['Statut'] !== 'En cours') throw new Error('Démarrez le ménage avant de cocher la liste');
    var valid = points_(x.m['Liste de contrôle']).map(function (q) { return q['ID point']; });
    var coches = (p.coches || []).filter(function (c) { return valid.indexOf(c) > -1; });
    setCell_(x.t, x.m.__row, 'Cochés (JSON)', JSON.stringify(coches));
    setCell_(x.t, x.m.__row, 'Linge manquant', String(p.linge || '').substring(0, 500));
    touch_(x.t, x.m);
    journal_(me.id, 'liste_mise_a_jour', 'Menages', p.id, coches.length + '/' + valid.length + (p.linge ? ' ; linge : ' + p.linge : ''));
    return { coches: coches.length, total: valid.length };
  },
  addPhoto: function (me, p) {
    need_(me, ['Ménage']);
    var x = menageFor_(me, p.id);
    if (x.m['Statut'] !== 'En cours') throw new Error('Démarrez le ménage avant d\'ajouter des photos');
    var fid = savePhoto_(p.data, p.id);
    var all = ids_(x.m['Photos (ids Drive)']).concat([fid]);
    setCell_(x.t, x.m.__row, 'Photos (ids Drive)', all.join(',')); setCell_(x.t, x.m.__row, 'Nb photos', all.length); touch_(x.t, x.m);
    journal_(me.id, 'photo_ajoutee', 'Menages', p.id, fid);
    return { photos: all.length };
  },
  finishMenage: function (me, p) {
    need_(me, ['Ménage']);
    var x = menageFor_(me, p.id), s = x.m['Statut'];
    if (s === 'Terminé') return { statut: s };
    if (s !== 'En cours') throw new Error('Ce ménage n\'est pas en cours (' + s + ')');
    setCell_(x.t, x.m.__row, 'Statut', 'Terminé'); setCell_(x.t, x.m.__row, 'Fin', new Date()); touch_(x.t, x.m);
    var n = parseJson_(x.m['Cochés (JSON)']).length, tot = points_(x.m['Liste de contrôle']).length;
    journal_(me.id, 'menage_termine', 'Menages', p.id, n + '/' + tot + ' points');
    return { statut: 'Terminé', coches: n, total: tot };
  },
  assignMenage: function (me, p) {
    need_(me, GERANTS);
    var x = menageFor_(me, p.id), s = x.m['Statut'];
    if (s === 'Terminé' || s === 'Annulé' || s === 'En cours') throw new Error('Ce ménage ne peut plus être réaffecté (' + s + ')');
    if (p.agent) {
      var ok = ref_('Codes').rows.some(function (c) { return c['ID personne'] === p.agent && c['Rôle'] === 'Ménage' && c['Actif'] === 'Oui'; });
      if (!ok) throw new Error('Agent inconnu ou inactif');
    }
    setCell_(x.t, x.m.__row, 'ID agent', p.agent || ''); setCell_(x.t, x.m.__row, 'Statut', p.agent ? 'Affecté' : 'À affecter'); touch_(x.t, x.m);
    journal_(me.id, 'menage_affecte', 'Menages', p.id, p.agent || 'désaffecté');
    if ((p.agent || '') !== x.m['ID agent']) { notifMenage_(p.agent, x.m, x.m.date, 'Nouveau ménage'); notifMenage_(x.m['ID agent'], x.m, x.m.date, 'Ménage retiré'); }
    return { statut: p.agent ? 'Affecté' : 'À affecter' };
  },
  assignIntervention: function (me, p) {
    need_(me, GERANTS); besoin_(me, logementDe_('Interventions', p.id));
    var x = rowById_('Interventions', p.id, 'Intervention'), st = x.r['Statut'];
    if (st === 'Clôturée') throw new Error('Intervention clôturée');
    if (p.agent) {
      var ok = ref_('Codes').rows.some(function (c) { return c['ID personne'] === p.agent && (c['Rôle'] === 'Jardin et entretien' || c['Rôle'] === 'Ménage') && c['Actif'] === 'Oui'; });
      if (!ok) throw new Error('Intervenant inconnu ou inactif');
    }
    setCell_(x.t, x.r.__row, 'ID agent', p.agent || '');
    if (p.agent && st === 'Ouverte') setCell_(x.t, x.r.__row, 'Statut', 'Planifiée');
    if (!p.agent && st === 'Planifiée') setCell_(x.t, x.r.__row, 'Statut', 'Ouverte');
    journal_(me.id, 'intervention_affectee', 'Interventions', p.id, p.agent || 'désaffectée');
    if (p.agent && p.agent !== x.r['ID agent']) notifier_([p.agent], 'intervention:' + p.id, 'Nouvelle intervention' + (x.r['Urgence'] === 'Haute' ? ' urgente' : ''), nomLogement_(x.r['ID logement']) + ' : ' + x.r['Description']);
    return { ok: true };
  },
  setIntervention: function (me, p) {
    need_(me, GERANTS); besoin_(me, logementDe_('Interventions', p.id));
    if (STATUTS_INTERVENTION.indexOf(p.statut) < 0) throw new Error('Statut inconnu');
    var x = rowById_('Interventions', p.id, 'Intervention');
    setCell_(x.t, x.r.__row, 'Statut', p.statut);
    journal_(me.id, 'intervention_statut', 'Interventions', p.id, p.statut);
    if (p.statut === 'Clôturée' && x.r['ID tâche']) {      // la tâche liée suit : une intervention close ne laisse pas de tâche ouverte
      var tt = rowById_('Taches', x.r['ID tâche'], 'Tâche');
      if (tt.r['Statut'] !== 'Faite') { setCell_(tt.t, tt.r.__row, 'Statut', 'Faite'); journal_(me.id, 'tache_statut', 'Taches', tt.r['ID'], 'Faite (intervention clôturée)'); }
    }
    return { ok: true };
  },
  setTache: function (me, p) {
    need_(me, GERANTS);
    var o = tacheFields_(me, p, true), keys = Object.keys(o);
    if (!keys.length) throw new Error('Rien à modifier');
    var x = rowById_('Taches', p.id, 'Tâche'), apres = {};
    if (!voitTache_(me, x.r)) throw new Error('Accès refusé');
    ['ID logement (facultatif)', 'ID responsable', 'Créée par'].forEach(function (k) { apres[k] = o[k] === undefined ? x.r[k] : o[k]; });
    controleTache_(me, apres);
    keys.forEach(function (k) { setCell_(x.t, x.r.__row, k, o[k]); });
    var autres = keys.filter(function (k) { return k !== 'Statut' && k !== 'Échéance'; });
    if (o['Statut'] !== undefined) journal_(me.id, 'tache_statut', 'Taches', p.id, o['Statut']);
    if (o['Échéance'] !== undefined) journal_(me.id, 'tache_report', 'Taches', p.id, p.echeance);
    if (autres.length) journal_(me.id, 'tache_modifiee', 'Taches', p.id, autres.join(', '));
    return { ok: true };
  },
  addTache: function (me, p) {
    need_(me, GERANTS);
    var q = {}; Object.keys(p).forEach(function (k) { q[k] = p[k]; });
    if (q.echeance === undefined || q.echeance === null) q.echeance = today_();
    var o = tacheFields_(me, q, false);
    var tt = table_('Taches'), tid = nextId_(tt, 'T', 3);
    o['ID'] = tid; if (o['Statut'] === undefined) o['Statut'] = 'À faire';
    if (o['ID responsable'] === undefined) o['ID responsable'] = (p.responsable === undefined ? me.id : '');
    if (o['Priorité'] === undefined) o['Priorité'] = 'Normale';
    o['Créée par'] = me.id; o['Créée le'] = new Date();
    controleTache_(me, o);
    appendRow_(tt, o);
    journal_(me.id, 'tache_creee', 'Taches', tid, o['Titre'].substring(0, 80));
    return { tache: tid };
  },
  addCommentaire: function (me, p) {
    need_(me, GERANTS);
    var txt = safe_(p.txt, 2000);
    if (!txt) throw new Error('Écrivez un commentaire');
    if (!voitTache_(me, rowById_('Taches', p.tache, 'Tâche').r)) throw new Error('Accès refusé');
    var tc = table_('Commentaires'), id = nextId_(tc, 'C', 4);
    appendRow_(tc, { 'ID': id, 'ID tâche': p.tache, 'Date': new Date(), 'Auteur': me.id, 'Texte': txt });
    journal_(me.id, 'tache_commentaire', 'Taches', p.tache, txt.substring(0, 80) + (mentionIds_(txt).length ? ' · mentionne ' + mentionIds_(txt).join(', ') : ''));
    return { commentaire: id };
  },
  setIcal: function (me, p) {
    need_(me, GERANTS); besoin_(me, p.id);
    var t = table_('Logements'), l = t.rows.filter(function (x) { return x['ID'] === p.id; })[0];
    if (!l) throw new Error('Logement inconnu');
    if (typeof p.actif !== 'boolean') throw new Error('Valeur invalide');
    if (t.h.indexOf('Synchro iCal active') < 0) {            // colonne créée à la première utilisation
      t.sh.getRange(1, t.h.length + 1).setValue('Synchro iCal active'); t.h.push('Synchro iCal active');
    }
    setCell_(t, l.__row, 'Synchro iCal active', p.actif ? 'Oui' : 'Non');
    journal_(me.id, p.actif ? 'ical_active' : 'ical_desactive', 'Logements', p.id, p.actif ? 'synchronisation réactivée' : 'synchronisation suspendue');
    return { ok: true };
  },
  setConsignes: function (me, p) {
    need_(me, GERANTS); besoin_(me, p.id);
    var t = table_('Logements'), l = t.rows.filter(function (x) { return x['ID'] === p.id; })[0];
    if (!l) throw new Error('Logement inconnu');
    setCell_(t, l.__row, 'Consignes d\'accès', String(p.consignes || '').substring(0, 1000));
    if (p.adresse !== undefined && String(p.adresse).trim()) setCell_(t, l.__row, 'Adresse', String(p.adresse).trim().substring(0, 200));
    journal_(me.id, 'logement_modifie', 'Logements', p.id, 'consignes/adresse');
    return { ok: true };
  },
  startIntervention: function (me, p) {
    need_(me, ['Jardin et entretien']);
    var x = interventionFor_(me, p.id), s = x.r['Statut'];
    if (s === 'En cours') return { statut: s };
    if (s === 'Clôturée') throw new Error('Intervention déjà clôturée');
    setCell_(x.t, x.r.__row, 'Statut', 'En cours');
    journal_(me.id, 'intervention_demarree', 'Interventions', p.id, '');
    return { statut: 'En cours' };
  },
  addInterventionPhoto: function (me, p) {
    need_(me, ['Jardin et entretien']);
    var x = interventionFor_(me, p.id);
    if (x.r['Statut'] !== 'En cours') throw new Error('Démarrez l\'intervention avant d\'ajouter des photos');
    var fid = savePhoto_(p.data, p.id);
    var all = ids_(x.r['Photos (ids Drive)']).concat([fid]);
    setCell_(x.t, x.r.__row, 'Photos (ids Drive)', all.join(',')); setCell_(x.t, x.r.__row, 'Nb photos', all.length);
    journal_(me.id, 'photo_ajoutee', 'Interventions', p.id, fid);
    return { photos: all.length };
  },
  finishIntervention: function (me, p) {
    need_(me, ['Jardin et entretien']);
    var x = interventionFor_(me, p.id), s = x.r['Statut'];
    if (s === 'Clôturée') return { statut: s };
    if (s !== 'En cours') throw new Error('Cette intervention n\'est pas en cours (' + s + ')');
    setCell_(x.t, x.r.__row, 'Statut', 'Clôturée');
    journal_(me.id, 'intervention_terminee', 'Interventions', p.id, String(p.note || '').substring(0, 300));
    closeLinkedTask_(me, x);
    return { statut: 'Clôturée' };
  },
  /** Signalement d'incident : logement, photo, description. Crée l'intervention et une tâche pour la gestion. */
  reportIncident: function (me, p) {
    need_(me, ROLES_TERRAIN.concat(GERANTS)); if (GERANTS.indexOf(me.role) > -1) besoin_(me, p.logement);
    var desc = String(p.description || '').trim();
    if (!desc) throw new Error('Décrivez l\'incident');
    if (!logementOf_(p.logement)) throw new Error('Logement inconnu');
    if (me.role === 'Ménage' && !myLogements_(me).some(function (l) { return l.id === p.logement; })) throw new Error('Accès refusé');
    var photos = p.photo ? [savePhoto_(p.photo, 'incident')] : [];
    var ti = table_('Interventions'), id = nextId_(ti, 'I', 3);
    appendRow_(ti, { 'ID': id, 'ID logement': p.logement, 'Type': 'Incident', 'Description': desc.substring(0, 1000), 'Nb photos': photos.length,
      'ID agent': '', 'Statut': 'Ouverte', 'Urgence': p.urgent ? 'Haute' : 'Normale', 'ID tâche': '', 'Photos (ids Drive)': photos.join(','), 'Signalé par': me.id });
    var gestion = ref_('Codes').rows.filter(function (c) { return c['Rôle'] === 'Gestion' && c['Actif'] === 'Oui'; })[0];
    var tt = table_('Taches'), tid = nextId_(tt, 'T', 3);
    appendRow_(tt, { 'ID': tid, 'Titre': 'Traiter l\'incident ' + id + ' (' + (logementOf_(p.logement)['Nom']) + ')', 'Échéance': dateOf_(today_()),
      'ID responsable': gestion ? gestion['ID personne'] : '', 'Statut': 'À faire', 'ID logement (facultatif)': p.logement, 'ID intervention': id });
    var ti2 = table_('Interventions'); var r = ti2.rows.filter(function (x) { return x['ID'] === id; })[0];
    setCell_(ti2, r.__row, 'ID tâche', tid);
    journal_(me.id, 'incident_signale', 'Interventions', id, p.logement + ' : ' + desc.substring(0, 80));
    notifier_(gestion_(p.logement, me.id), 'incident:' + id, p.urgent ? 'Incident urgent' : 'Incident signalé', nomLogement_(p.logement) + ' : ' + desc);
    return { intervention: id, tache: tid };
  }
};

function savePhoto_(dataUrl, label) {
  var m = /^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Photo invalide (JPEG attendu)');
  var bytes = Utilities.base64Decode(m[1]);
  if (bytes.length > MAX_PHOTO_BYTES) throw new Error('Photo trop lourde');
  var props = PropertiesService.getScriptProperties(), fid = props.getProperty('PHOTO_FOLDER'), folder;
  try { folder = fid ? DriveApp.getFolderById(fid) : null; } catch (e) { folder = null; }
  if (!folder) { folder = DriveApp.createFolder('Cockpit Conciergerie — photos'); props.setProperty('PHOTO_FOLDER', folder.getId()); }
  var name = label + '_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd-HHmmss') + '.jpg';
  return folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', name)).getId();
}

// ---------- Connexion du gérant (depuis le menu du classeur) ----------
function gerant_() {
  var t = ensureColumn_(table_('Codes'), 'E-mail'), r = t.rows.filter(function (c) { return c['Rôle'] === 'Gestion' && c['Actif'] === 'Oui' && !c['Révoqué le']; })[0];
  if (!r) throw new Error('Aucune personne active avec le rôle Gestion dans l\'onglet Codes');
  return { t: t, r: r };
}
/** Enregistre l'e-mail du gérant (il ne se change qu'ici, jamais depuis l'application), puis lui envoie un lien. */
function menuMeConnecter() {
  var ui = SpreadsheetApp.getUi(), g = gerant_(), a = ui.prompt('Me connecter à l\'application', 'Votre e-mail (laissez vide pour garder : ' + (g.r['E-mail'] || 'aucun') + ')', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  var m = (a.getResponseText().trim() || String(g.r['E-mail'] || '')).toLowerCase();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(m)) { ui.alert('E-mail invalide.'); return; }
  setCell_(g.t, g.r.__row, 'E-mail', m); envoyerLien_(g.r['ID personne'], m);
  ui.alert('Lien envoyé à ' + m + '. Ouvrez-le sur votre téléphone dans les 15 minutes.');
}
function menuLienSecours() {
  var ui = SpreadsheetApp.getUi();
  ui.alert('Lien de connexion (valable 15 minutes, une seule fois) :\n\n' + nouveauLien_(gerant_().r['ID personne'], LIEN_MAIL_H));
}
