/**
 * Cockpit Conciergerie — étape 2 : réservations (import iCal, saisie manuelle, chevauchement, état de synchro).
 * Lie les onglets par en-têtes (l'ordre des colonnes peut changer, pas leurs noms).
 * Dépend de Ical.gs.
 */
var TZ = 'Europe/Paris';
var SYSTEM = 'SYSTEM';
var CANAUX = ['Airbnb', 'Booking', 'Direct', 'Blocage'];

// ---------- Accès aux onglets ----------
function table_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Onglet introuvable : ' + name);
  var v = sh.getDataRange().getValues(), h = v[0], rows = [];
  for (var i = 1; i < v.length; i++) {
    if (v[i][0] === '') continue;
    var o = { __row: i + 1 };
    h.forEach(function (k, j) { o[k] = v[i][j]; });
    rows.push(o);
  }
  return { sh: sh, h: h, rows: rows };
}
/** Lecture mémorisée pour la durée d'une exécution : réservée aux onglets que l'API ne modifie jamais (Logements, ModelesListe, Codes). */
var MEMO_ = {};
function ref_(name) { return MEMO_[name] || (MEMO_[name] = table_(name)); }
function colLetter_(t, header) {
  var j = t.h.indexOf(header);
  if (j < 0) throw new Error('Colonne introuvable : ' + header);
  var n = j + 1, s = '';
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function day_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v); }
function dateOf_(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function nextId_(t, prefix, pad) {
  var max = 0;
  t.rows.forEach(function (r) { var n = parseInt(String(r['ID']).replace(prefix + '-', ''), 10); if (n > max) max = n; });
  var s = String(max + 1); while (s.length < pad) s = '0' + s;
  return prefix + '-' + s;
}
/** Toute écriture passe par ici : un texte reste un texte, le classeur ne le calcule jamais. Les vraies formules passent par formula_. */
function texteSeul_(v) { return typeof v === 'string' && /^\s*[=+\-@]/.test(v) ? "'" + v : v; }
function appendRow_(t, obj) {
  t.sh.appendRow(t.h.map(function (k) { return obj.hasOwnProperty(k) ? texteSeul_(obj[k]) : ''; }));
  return t.sh.getLastRow();
}
function setCell_(t, row, header, value) { t.sh.getRange(row, t.h.indexOf(header) + 1).setValue(texteSeul_(value)); }

// ---------- Journal : chaque écriture est horodatée et attribuée ----------
function journal_(personId, action, tab, rowId, detail) {
  var sh = SpreadsheetApp.getActive().getSheetByName('Journal');
  if (!sh) throw new Error('Onglet introuvable : Journal');
  sh.appendRow([new Date(), personId, action, tab, rowId, texteSeul_(detail || '')]);
}

// ---------- Droits ----------
function requireRole_(personId, roles) {
  var p = table_('Codes').rows.filter(function (r) { return r['ID personne'] === personId && r['Actif'] === 'Oui'; })[0];
  if (!p || roles.indexOf(p['Rôle']) < 0) throw new Error('Accès refusé');
  return p;
}

// ---------- Formules des lignes ajoutées ----------
// Les plages vont jusqu'au bas de l'onglet : aucune limite de nombre de réservations.
/** Un classeur en français refuse la virgule entre arguments ; le point-virgule est accepté dans toutes les langues. */
function formula_(t, row, col, f) { t.sh.getRange(row, col).setFormula(f.replace(/"[^"]*"|,/g, function (m) { return m === ',' ? ';' : m; })); }
function reservationFormulas_(t, row) {
  var L = function (h) { return colLetter_(t, h); };
  var B = L('ID logement'), C = L('Arrivée'), D = L('Départ'), S = L('Statut'), K = L('Canal'), O = L('Source');
  var col = function (x) { return '$' + x + '$2:$' + x; };
  var base = col(B) + ',' + B + row + ',' + col(S) + ',"Active",' + col(C) + ',"<"&' + D + row + ',' + col(D) + ',">"&' + C + row;
  formula_(t, row, t.h.indexOf('Chevauchements') + 1, '=IF(OR(' + S + row + '<>"Active",AND(' + K + row + '="Blocage",' + O + row + '="iCal")),0,COUNTIFS(' + base +
    ')-COUNTIFS(' + base + ',' + col(K) + ',"Blocage",' + col(O) + ',"iCal")-1)');
  formula_(t, row, t.h.indexOf('Alerte') + 1, '=IF(' + L('Chevauchements') + row + '>0,"CHEVAUCHEMENT","")');
}
function menageFormulas_(t, row) {
  var L = function (h) { return colLetter_(t, h); }, r = table_('Reservations'), D = colLetter_(r, 'Départ'), A = colLetter_(r, 'ID');
  formula_(t, row, t.h.indexOf('Date (suit la réservation)') + 1, 
    '=INDEX(Reservations!$' + D + '$2:$' + D + ',MATCH(' + L('ID réservation') + row + ',Reservations!$' + A + '$2:$' + A + ',0))');
  formula_(t, row, t.h.indexOf('Jour (déduit)') + 1, 
    '=CHOOSE(WEEKDAY(' + L('Date (suit la réservation)') + row + ',2),"lundi","mardi","mercredi","jeudi","vendredi","samedi","dimanche")');
  formula_(t, row, t.h.indexOf('Alerte') + 1, 
    '=IF(' + L('Statut') + row + '="À affecter","MÉNAGE NON AFFECTÉ","")');
}
/** À lancer une fois après la mise à jour : remplace les anciennes formules, limitées à 200 lignes. */
function repairFormulas() {
  var r = table_('Reservations'), m = table_('Menages');
  r.rows.forEach(function (x) { reservationFormulas_(r, x.__row); });
  m.rows.forEach(function (x) { menageFormulas_(m, x.__row); });
  return { reservations: r.rows.length, menages: m.rows.length };
}

// ---------- Lecture des réservations et des ménages ----------
function resaView_(r) {
  var ical = r['Source'] === 'iCal';
  return { id: r['ID'], logement: r['ID logement'], start: day_(r['Arrivée']), end: day_(r['Départ']), status: r['Statut'], canal: r['Canal'],
    flux: ical ? String(r['Flux iCal'] || r['Canal'] || 'iCal') : '', icalBloc: ical && r['Canal'] === 'Blocage' };
}
var JOURS_ = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
/** Ménages avec leur date lue directement dans la réservation : le résultat ne dépend plus des formules du classeur. */
function menages_() {
  var t = table_('Menages'), dep = {};
  table_('Reservations').rows.forEach(function (r) { dep[r['ID']] = day_(r['Départ']); });
  t.rows.forEach(function (m) {
    m.date = dep[m['ID réservation']] || day_(m['Date (suit la réservation)']);
    m.jour = /^\d{4}-\d{2}-\d{2}$/.test(m.date) ? JOURS_[dateOf_(m.date).getDay()] : '';
  });
  return t;
}

/** Un ménage est créé pour chaque départ (hors blocage). Un seul par réservation. */
function ensureMenage_(resId, logId, personId) {
  var t = table_('Menages');
  if (t.rows.some(function (m) { return m['ID réservation'] === resId; })) return null;
  var id = nextId_(t, 'M', 3);
  var row = appendRow_(t, { 'ID': id, 'ID logement': logId, 'ID réservation': resId, 'Statut': 'À affecter', 'Liste de contrôle': 'Liste standard', 'Nb photos': 0 });
  menageFormulas_(t, row);
  journal_(personId, 'menage_cree', 'Menages', id, 'départ ' + resId);
  return id;
}
/**
 * Un seul ménage par séjour : quand la même réservation arrive par deux calendriers (mêmes dates), un ménage suffit.
 * Un ménage annulé à la main n'est pas recréé, car la réservation garde sa ligne de ménage.
 */
function completeMenages_(logId, personId) {
  var today = today_(), avec = {}, groupes = {};
  table_('Menages').rows.forEach(function (m) { avec[m['ID réservation']] = true; });
  table_('Reservations').rows.map(resaView_).forEach(function (r) {
    if (r.logement !== logId || r.status !== 'Active' || r.canal === 'Blocage' || r.end < today) return;
    var k = r.start + '|' + r.end; (groupes[k] = groupes[k] || []).push(r.id);
  });
  Object.keys(groupes).forEach(function (k) {
    if (!groupes[k].some(function (id) { return avec[id]; })) ensureMenage_(groupes[k][0], logId, personId);
  });
}
function cancelMenage_(resId, personId) {
  var t = table_('Menages');
  t.rows.forEach(function (m) {
    if (m['ID réservation'] === resId && m['Statut'] !== 'Terminé' && m['Statut'] !== 'En cours' && m['Statut'] !== 'Annulé') {
      notifResa_(resId, 'Ménage annulé');
      setCell_(t, m.__row, 'Statut', 'Annulé');
      journal_(personId, 'menage_annule', 'Menages', m['ID'], 'réservation ' + resId + ' annulée');
    }
  });
}
function reviveMenage_(resId, personId) {
  table_('Menages').rows.forEach(function (m) {
    if (m['ID réservation'] !== resId || m['Statut'] !== 'Annulé') return;
    var t = table_('Menages');
    setCell_(t, m.__row, 'Statut', m['ID agent'] ? 'Affecté' : 'À affecter');
    journal_(personId, 'menage_rouvert', 'Menages', m['ID'], 'réservation ' + resId + ' réactivée');
    notifResa_(resId, 'Ménage rétabli');
  });
}

// ---------- Import iCal ----------
var DELAI_VIDE_H = 24;   // un calendrier soudain vide n'annule les réservations qu'après ce délai

function syncAll() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return [{ statut: 'occupé' }];
  try {
    var report = [];
    table_('Logements').rows.forEach(function (log) {
      try { report = report.concat(syncLogement_(log)); }
      catch (e) {      // un logement en erreur ne prive pas les suivants de leur synchro
        journal_(SYSTEM, 'sync_echec', 'Logements', log['ID'], String(e));
        report.push({ logement: log['ID'], statut: 'échec : ' + e });
      }
    });
    SpreadsheetApp.flush();
    notifConflits_(); notifConformite_();
    return report;
  } finally { lock.releaseLock(); envoyerNotifs_(); }
}

/** Un lien iCal est actif sauf si la colonne « Synchro iCal active » vaut « Non ». */
function icalOff_(log) { return String(log['Synchro iCal active'] == null ? '' : log['Synchro iCal active']).trim().toLowerCase() === 'non'; }

/** Liens du logement. La clé identifie un lien sans recopier son adresse, qui est secrète. */
function links_(log) {
  return splitLinks_(log['Lien iCal']).map(function (url) {
    var h = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, url, Utilities.Charset.UTF_8)).substring(0, 10);
    return { url: url, canal: channelOf_(url, ''), key: log['ID'] + ':' + h };
  });
}

/** Onglet technique « FluxIcal » : état de lecture de chaque lien. Créé à la première synchro. */
var FLUX_ENTETES = ['Clé', 'ID logement', 'Canal', 'Dernière lecture', 'Vide depuis', 'Dernière erreur'];
function fluxTable_(create) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('FluxIcal');
  if (!sh) {
    if (!create) return { h: FLUX_ENTETES, rows: [] };
    sh = ss.insertSheet('FluxIcal'); sh.appendRow(FLUX_ENTETES); sh.setFrozenRows(1);
  }
  return table_('FluxIcal');
}
function saveFlux_(link, logId, fields) {
  var t = fluxTable_(true), r = t.rows.filter(function (x) { return x['Clé'] === link.key; })[0];
  if (!r) { appendRow_(t, { 'Clé': link.key, 'ID logement': logId, 'Canal': link.canal }); t = fluxTable_(true); r = t.rows.filter(function (x) { return x['Clé'] === link.key; })[0]; }
  Object.keys(fields).forEach(function (k) { setCell_(t, r.__row, k, fields[k]); });
}
/** Ajoute une colonne en fin d'onglet si elle manque. */
function ensureColumn_(t, header) {
  if (t.h.indexOf(header) < 0) { t.sh.getRange(1, t.h.length + 1).setValue(header); t.h.push(header); }
  return t;
}

function syncLogement_(log) {
  var id = log['ID'], links = links_(log);
  if (icalOff_(log)) return [{ logement: id, statut: 'ignoré (iCal désactivé)' }];
  var valides = links.filter(function (l) { return /^https?:\/\//.test(l.url) && l.url.indexOf('exemple.invalid') < 0; });
  if (!valides.length) return [{ logement: id, statut: 'ignoré (pas de lien iCal)' }];
  var report = valides.map(function (l) { return syncLink_(id, l, links); });
  completeMenages_(id, SYSTEM);
  if (report.every(function (r) { return r.statut === 'ok'; })) setCell_(table_('Logements'), log.__row, 'Dernière synchro iCal', new Date());
  return report;
}

/** Réservations déjà connues qui relèvent de ce lien : les siennes, plus celles qu'aucun lien actuel ne réclame (import ancien, lien remplacé). */
function ownRows_(rows, id, link, links, events) {
  var keys = links.map(function (l) { return l.key; }), uids = {};
  events.forEach(function (e) { uids[e.uid] = true; });
  return rows.filter(function (r) {
    if (r['ID logement'] !== id || r['Source'] !== 'iCal') return false;
    var k = String(r['Flux iCal'] || '');
    if (k === link.key) return true;
    if (keys.indexOf(k) > -1) return false;
    return !!uids[r['UID iCal']] || links.length === 1 || r['Canal'] === link.canal;
  });
}

function syncLink_(id, link, links) {
  var text;
  try {
    var resp = UrlFetchApp.fetch(link.url, { muteHttpExceptions: true, followRedirects: true });
    text = resp.getContentText();
    if (resp.getResponseCode() !== 200) throw new Error('HTTP ' + resp.getResponseCode());
    if (!isCompleteIcal_(text)) throw new Error('calendrier illisible ou incomplet');
  } catch (e) {
    // La lecture n'est PAS horodatée : l'alerte « synchro en panne depuis X heures » finit par se déclencher.
    var msg = String(e).split(link.url).join('(lien)').substring(0, 200);      // l'adresse du calendrier reste secrète
    saveFlux_(link, id, { 'Dernière erreur': msg });
    journal_(SYSTEM, 'sync_echec', 'Logements', id, link.canal + ' : ' + msg);
    return { logement: id, canal: link.canal, statut: 'échec : ' + msg };
  }
  var events = parseIcal_(text), today = today_(), now = new Date();
  var tr = ensureColumn_(table_('Reservations'), 'Flux iCal');
  var existing = ownRows_(tr.rows, id, link, links, events)
    .map(function (r) { return { id: r['ID'], uid: r['UID iCal'], start: day_(r['Arrivée']), end: day_(r['Départ']), status: r['Statut'], row: r.__row, flux: r['Flux iCal'] }; });
  var d = diffEvents_(existing, events, today), n = { add: 0, update: 0, cancel: 0, reactivate: 0 };

  // Calendrier soudain vide : souvent une erreur de la plateforme. On attend 24 h avant de croire à l'annulation de tout.
  if (!events.length && d.cancel.length) {
    var f = fluxTable_(true).rows.filter(function (x) { return x['Clé'] === link.key; })[0], depuis = f && f['Vide depuis'];
    if (!depuis || hoursSince_(new Date(depuis).getTime(), now.getTime()) < DELAI_VIDE_H) {
      saveFlux_(link, id, { 'Dernière lecture': now, 'Vide depuis': depuis || now, 'Dernière erreur': '' });
      if (!depuis) journal_(SYSTEM, 'sync_calendrier_vide', 'Logements', id, link.canal + ' : ' + d.cancel.length + ' réservation(s) conservée(s) pendant ' + DELAI_VIDE_H + ' h');
      return { logement: id, canal: link.canal, statut: 'calendrier vide, annulations en attente' };
    }
  }

  var byUid = {}; existing.forEach(function (r) { byUid[r.uid] = r; if (r.flux !== link.key) setCell_(tr, r.row, 'Flux iCal', link.key); });
  d.add.forEach(function (e) {
    var t = table_('Reservations');                      // recharge pour obtenir le bon prochain identifiant
    var rid = nextId_(t, 'R', 3), canal = channelOf_(link.url, e.summary);
    var row = appendRow_(t, { 'ID': rid, 'ID logement': id, 'Arrivée': dateOf_(e.start), 'Départ': dateOf_(e.end), 'Canal': canal,
      'Voyageur (saisi à la main)': '', 'Caution (statut)': '', 'Source': 'iCal', 'UID iCal': e.uid, 'Statut': 'Active', 'Flux iCal': link.key });
    reservationFormulas_(t, row);
    journal_(SYSTEM, 'reservation_importee', 'Reservations', rid, canal + ' ' + e.start + ' → ' + e.end);
    n.add++;
  });
  d.update.forEach(function (u) {
    var r = byUid[u.event.uid];
    setCell_(tr, r.row, 'Arrivée', dateOf_(u.event.start)); setCell_(tr, r.row, 'Départ', dateOf_(u.event.end));
    journal_(SYSTEM, 'reservation_modifiee', 'Reservations', r.id, u.before.start + '→' + u.before.end + ' devient ' + u.event.start + '→' + u.event.end);
    if (u.before.end !== u.event.end) notifResa_(r.id, 'Ménage déplacé');
    n.update++;
  });
  d.cancel.forEach(function (r) {
    setCell_(tr, r.row, 'Statut', 'Annulée'); cancelMenage_(r.id, SYSTEM);
    journal_(SYSTEM, 'reservation_annulee', 'Reservations', r.id, 'absente du flux iCal'); n.cancel++;
  });
  d.reactivate.forEach(function (e) {
    var r = byUid[e.uid];
    setCell_(tr, r.row, 'Statut', 'Active'); reviveMenage_(r.id, SYSTEM);
    journal_(SYSTEM, 'reservation_reactivee', 'Reservations', r.id, 'de retour dans le flux iCal'); n.reactivate++;
  });
  saveFlux_(link, id, { 'Dernière lecture': now, 'Vide depuis': '', 'Dernière erreur': '' });
  return { logement: id, canal: link.canal, statut: 'ok', ajouts: n.add, modifiees: n.update, annulees: n.cancel, reactivees: n.reactivate };
}

// ---------- Saisie manuelle (réservations directes, blocages propriétaire) ----------
var CAUTIONS = ['', 'À contrôler', 'Libérée'];
/** Vraie date « AAAA-MM-JJ » : le 31 février est refusé. */
function isDay_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && day_(dateOf_(String(s))) === s; }
function checkStay_(arrivee, depart) {
  if (!isDay_(arrivee) || !isDay_(depart)) throw new Error('Date invalide');
  if (arrivee >= depart) throw new Error('Le départ doit être après l\'arrivée');
  if (dateOf_(depart) - dateOf_(arrivee) > 366 * 86400000) throw new Error('Séjour de plus d\'un an : vérifiez les dates');
}
function checkCaution_(c) { if (CAUTIONS.indexOf(c) < 0) throw new Error('Caution inconnue'); return c; }
function conflictOf_(id) { return alerts().overlaps.filter(function (pr) { return pr.indexOf(id) > -1; })[0] || null; }
/**
 * p = { logement:'L-001', arrivee:'2026-11-12', depart:'2026-11-16', canal:'Direct'|'Blocage'|..., voyageur:'', caution:'À contrôler'|'Libérée'|'' }
 * Un chevauchement n'empêche pas la saisie (la réalité prime) : il est signalé dans le retour et par l'alerte du classeur.
 */
function addManualReservation_(personId, p) {
  requireRole_(personId, GERANTS);
  var logs = table_('Logements').rows;
  if (!logs.some(function (l) { return l['ID'] === p.logement; })) throw new Error('Logement inconnu : ' + p.logement);
  if (CANAUX.indexOf(p.canal) < 0) throw new Error('Canal invalide : ' + p.canal);
  checkStay_(p.arrivee, p.depart);
  var bloc = p.canal === 'Blocage', caution = checkCaution_(p.caution || '');
  var t = table_('Reservations');
  var id = nextId_(t, 'R', 3);
  var row = appendRow_(t, { 'ID': id, 'ID logement': p.logement, 'Arrivée': dateOf_(p.arrivee), 'Départ': dateOf_(p.depart), 'Canal': p.canal,
    'Voyageur (saisi à la main)': bloc ? '' : safe_(p.voyageur, 120), 'Caution (statut)': bloc ? '' : caution,
    'Source': 'Manuelle', 'UID iCal': '', 'Statut': 'Active' });
  reservationFormulas_(t, row);
  completeMenages_(p.logement, personId);
  journal_(personId, 'reservation_creee', 'Reservations', id, p.canal + ' ' + p.arrivee + ' → ' + p.depart);
  return { id: id, chevauchement: conflictOf_(id) };
}
/** Seuls les champs fournis changent. Une réservation importée garde ses dates : elles viennent de la plateforme. */
function updateReservation_(personId, p) {
  requireRole_(personId, GERANTS);
  var x = rowById_('Reservations', p.id, 'Réservation'), r = x.r, has = function (k) { return p[k] !== undefined && p[k] !== null; };
  if (r['Statut'] !== 'Active') throw new Error('Cette réservation est annulée');
  if (r['Source'] !== 'Manuelle' && (has('arrivee') || has('depart') || has('canal'))) throw new Error('Une réservation importée se modifie sur la plateforme d\'origine');
  var a0 = day_(r['Arrivée']), d0 = day_(r['Départ']), a = has('arrivee') ? p.arrivee : a0, d = has('depart') ? p.depart : d0, canal = has('canal') ? p.canal : r['Canal'];
  if (a !== a0 || d !== d0) checkStay_(a, d);
  if (CANAUX.indexOf(canal) < 0) throw new Error('Canal invalide : ' + canal);
  var bloc = canal === 'Blocage', o = {};
  if (a !== a0) o['Arrivée'] = dateOf_(a);
  if (d !== d0) o['Départ'] = dateOf_(d);
  if (canal !== r['Canal']) o['Canal'] = canal;
  if (has('voyageur')) o['Voyageur (saisi à la main)'] = safe_(p.voyageur, 120);
  if (has('caution')) o['Caution (statut)'] = checkCaution_(p.caution);
  if (bloc) { o['Voyageur (saisi à la main)'] = ''; o['Caution (statut)'] = ''; }
  Object.keys(o).forEach(function (k) { setCell_(x.t, r.__row, k, o[k]); });
  if (o['Canal']) { if (bloc) cancelMenage_(p.id, personId); else if (r['Canal'] === 'Blocage') reviveMenage_(p.id, personId); }
  completeMenages_(r['ID logement'], personId);
  if (d !== d0) notifResa_(p.id, 'Ménage déplacé');
  journal_(personId, 'reservation_modifiee', 'Reservations', p.id, canal + ' ' + a + ' → ' + d);
  return { id: p.id, chevauchement: conflictOf_(p.id) };
}
function cancelReservation_(personId, resId) {
  requireRole_(personId, GERANTS);
  var x = rowById_('Reservations', resId, 'Réservation');
  if (x.r['Source'] !== 'Manuelle') throw new Error('Une réservation importée s\'annule sur la plateforme d\'origine');
  if (x.r['Statut'] !== 'Active') return { id: resId };
  setCell_(x.t, x.r.__row, 'Statut', 'Annulée'); cancelMenage_(resId, personId);
  completeMenages_(x.r['ID logement'], personId);
  journal_(personId, 'reservation_annulee', 'Reservations', resId, 'annulée à la main');
  return { id: resId };
}

// ---------- Alertes (consommées par Ma journée, le calendrier et la fiche logement) ----------
function alerts() {
  var today = today_(), now = Date.now();
  var res = table_('Reservations').rows.map(resaView_).filter(function (r) { return r.end >= today; });     // un conflit passé n'appelle plus d'action
  var seuil = Number(SpreadsheetApp.getActive().getSheetByName('Parametres').getRange('B4').getValue()) || 12;
  var flux = {}; fluxTable_(false).rows.forEach(function (f) { flux[f['Clé']] = f; });
  var stale = [];
  table_('Logements').rows.forEach(function (l) {
    if (icalOff_(l)) return;
    var links = links_(l);
    links.forEach(function (k) {
      var f = flux[k.key] || {}, lu = f['Dernière lecture'] || (!flux[k.key] && links.length === 1 ? l['Dernière synchro iCal'] : '');
      var h = lu ? Math.round(hoursSince_(new Date(lu).getTime(), now) * 10) / 10 : null;
      var etat = h === null ? 'jamais' : h > seuil ? 'panne' : f['Vide depuis'] ? 'vide' : '';
      if (etat) stale.push({ logement: l['ID'], canal: k.canal, heures: h, etat: etat });
    });
  });
  var unassigned = menages_().rows.filter(function (m) { return m['Statut'] === 'À affecter' && !(m.date < today); }).map(function (m) { return m['ID']; });
  return { overlaps: findOverlaps_(res), doublons: findPairs_(res, 'doublon'), staleSyncs: stale, unassignedMenages: unassigned };
}
function showAlerts() {
  var a = alerts();
  SpreadsheetApp.getUi().alert('Chevauchements : ' + (a.overlaps.map(function (p) { return p.join(' / '); }).join(', ') || 'aucun') +
    '\nSynchros en panne : ' + (a.staleSyncs.map(function (s) { return s.logement + ' ' + s.canal + ' (' + (s.etat === 'jamais' ? 'jamais lu' : s.etat === 'vide' ? 'calendrier vide' : s.heures + ' h') + ')'; }).join(', ') || 'aucune') +
    '\nMénages non affectés : ' + (a.unassignedMenages.join(', ') || 'aucun'));
}

// ---------- Menu et déclencheur ----------
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Conciergerie')
    .addItem('Synchroniser les iCal maintenant', 'syncAll')
    .addItem('Installer la synchro automatique (toutes les heures)', 'installTrigger')
    .addItem('Afficher les alertes', 'showAlerts')
    .addItem('Réparer les formules (après une mise à jour)', 'repairFormulas')
    .addSeparator()
    .addItem('Me connecter à l\'application (lien par e-mail)', 'menuMeConnecter')
    .addItem('Lien de secours, sans e-mail', 'menuLienSecours').addToUi();
}
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'syncAll') ScriptApp.deleteTrigger(tr); });
  ScriptApp.newTrigger('syncAll').timeBased().everyHours(1).create();
}
