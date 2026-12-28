/**
 * Cockpit Conciergerie — conformité des locations de courte durée.
 * Règles relues le 28/12/2026 : service-public.gouv.fr F33175 (résidence principale), F2043 (résidence secondaire), F36010 (sous-location).
 * L'application aide à suivre ces règles. Elle ne dit jamais qu'une location est « en règle » : la commune et le bail priment.
 */
var CONF_ENTETES = ['ID logement', 'Occupant', 'Usage', 'Numéro d\'enregistrement', 'Plafond (jours par an)', 'Jours hors application',
  'Logement social', 'Accord écrit du propriétaire', 'Loyer autorisé', 'Fin du bail', 'Modifié le'];
var OCCUPANTS = ['Propriétaire', 'Locataire'], USAGES = ['Résidence principale', 'Résidence secondaire'];
var SEJOUR_MAX = 90;          // nuits consécutives pour un même client, dans toutes les communes
var BAIL_PREAVIS_J = 60;      // alerte avant la fin du bail
var PART_ALERTE = 0.8;        // alerte à 80 % du plafond

function confRows_() { return SpreadsheetApp.getActive().getSheetByName('Conformite') ? table_('Conformite').rows : []; }
function confTable_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Conformite');
  if (!sh) { sh = ss.insertSheet('Conformite'); sh.appendRow(CONF_ENTETES); sh.setFrozenRows(1); }
  return table_('Conformite');
}
/** Texte pur : l'apostrophe empêche le classeur de transformer « 06088… » en nombre et de perdre le zéro. */
function texte_(v) { return String(v === undefined || v === null ? '' : v).replace(/^'/, ''); }

/** Jours loués hors application, année par année : « 2026 : 40 / 2027 : 5 ». Une année passée reste lisible pour la commune. */
function horsLire_(v) { var o = {}; texte_(v).split('/').forEach(function (x) { var m = /^\s*(\d{4}) : (\d+)\s*$/.exec(x); if (m) o[m[1]] = +m[2]; }); return o; }
function horsEcrire_(o) { return Object.keys(o).sort().filter(function (a) { return o[a]; }).map(function (a) { return a + ' : ' + o[a]; }).join(' / '); }

// ---------- Calcul ----------
/** Nuits de [start, end[ sous forme de dates « AAAA-MM-JJ ». */
function nuits_(start, end) {
  var out = [], p = start.split('-'), t = Date.UTC(+p[0], +p[1] - 1, +p[2]);
  for (var i = 0; i < 800; i++) { var d = new Date(t + i * 86400000).toISOString().substring(0, 10); if (d >= end) break; out.push(d); }
  return out;
}
/** Séjours loués d'un logement : ni annulés, ni blocages. */
function sejours_(logId, resas) { return resas.filter(function (r) { return r.logement === logId && r.status === 'Active' && r.canal !== 'Blocage'; }); }
/** Nuits louées dans l'année. Une nuit vue par deux plateformes compte une seule fois. */
function nuitsAnnee_(sejours, annee) {
  var vues = {};
  sejours.forEach(function (r) { nuits_(r.start, r.end).forEach(function (d) { if (d.substring(0, 4) === String(annee)) vues[d] = true; }); });
  return Object.keys(vues);
}
function numeroConnu_(n) { return /^(\d{2}|2[AB])\d{9}[A-Z0-9]{2}$/.test(n) || /^FRA[A-Z0-9]{5,40}$/.test(n); }      // format communal, ou futur format national
function dateFr_(d) { return d.substring(8, 10) + '/' + d.substring(5, 7) + '/' + d.substring(0, 4); }

function confVue_(log, c, resas) {
  var id = log['ID'], today = today_(), an = +today.substring(0, 4), sej = sejours_(id, resas), al = [];
  var v = { id: id, rempli: !!c, occupant: c ? c['Occupant'] : '', usage: c ? c['Usage'] : '', numero: c ? texte_(c['Numéro d\'enregistrement']) : '',
    plafond: c ? Number(c['Plafond (jours par an)']) || 0 : 0, hors: c ? horsLire_(c['Jours hors application']) : {},
    social: !!c && c['Logement social'] === 'Oui', accord: c && c['Accord écrit du propriétaire'] ? day_(c['Accord écrit du propriétaire']) : '', loyer: c ? texte_(c['Loyer autorisé']) : '',
    bail: c && c['Fin du bail'] ? day_(c['Fin du bail']) : '' };
  v.numeroOk = !v.numero || numeroConnu_(v.numero);
  v.annees = [an, an + 1].map(function (a) {
    var n = nuitsAnnee_(sej, a), h = v.hors[a] || 0;
    return { annee: a, faits: n.filter(function (d) { return d < today; }).length + h, total: n.length + h };
  });
  if (v.usage === 'Résidence principale' && v.plafond) v.annees.forEach(function (x) {
    var fait = x.total + ' jours loués ou réservés en ' + x.annee;
    if (x.total > v.plafond) al.push({ cle: 'depasse:' + x.annee, titre: 'Plafond dépassé', texte: fait + ', pour un plafond de ' + v.plafond });
    else if (x.total >= v.plafond * PART_ALERTE) al.push({ cle: 'proche:' + x.annee, titre: 'Plafond bientôt atteint', texte: fait + ', plus que ' + (v.plafond - x.total) + ' avant le plafond' });
  });
  sej.forEach(function (r) { if (r.end > today && nuits_(r.start, r.end).length > SEJOUR_MAX) al.push({ cle: 'long:' + r.id, titre: 'Séjour de plus de 90 jours', texte: 'du ' + dateFr_(r.start) + ' au ' + dateFr_(r.end) + ', trop long pour un même client' }); });
  if (v.occupant === 'Locataire') {
    if (v.social) al.push({ cle: 'social', titre: 'Logement social', texte: 'la location touristique y est interdite' });
    if (!v.accord) al.push({ cle: 'accord', titre: 'Accord écrit manquant', texte: 'le propriétaire doit accepter par écrit la sous-location et son loyer' });
    if (v.bail) {
      var j = Math.round((dateOf_(v.bail) - dateOf_(today)) / 86400000);
      if (j < 0) al.push({ cle: 'bailfini:' + v.bail, titre: 'Bail terminé', texte: 'depuis le ' + dateFr_(v.bail) });
      else if (j <= BAIL_PREAVIS_J) al.push({ cle: 'bail:' + v.bail, titre: 'Fin du bail proche', texte: 'le ' + dateFr_(v.bail) });
      var apres = sej.filter(function (r) { return r.end > v.bail && r.end > today; });
      if (apres.length) al.push({ cle: 'apresbail:' + v.bail, titre: 'Réservation après la fin du bail', texte: (apres.length > 1 ? apres.length + ' séjours se terminent' : 'un séjour se termine') + ' après le ' + dateFr_(v.bail) });
    }
  }
  v.alertes = al;
  return v;
}
function conformite_() {
  var par = {}, resas = table_('Reservations').rows.map(resaView_);
  confRows_().forEach(function (c) { par[c['ID logement']] = c; });
  return ref_('Logements').rows.map(function (l) { return confVue_(l, par[l['ID']], resas); });
}
/** Chaque alerte de conformité n'est notifiée qu'une fois. */
function notifConformite_() {
  try {
    var g = gestion_(); if (!g.length) return;
    conformite_().forEach(function (v) { v.alertes.forEach(function (a) { notifier_(g, 'conf:' + v.id + ':' + a.cle, a.titre, nomLogement_(v.id) + ' : ' + a.texte, true); }); });
  } catch (e) { console.error('conformité non notifiée : ' + e); }
}

// ---------- Saisie ----------
function entier_(x, max, quoi) { var n = x === '' ? 0 : Number(x); if (!(n >= 0 && n <= max && Math.floor(n) === n)) throw new Error(quoi + ' : nombre entre 0 et ' + max); return n; }
function jourOuVide_(x, quoi) { if (x === '') return ''; if (!isDay_(x)) throw new Error(quoi + ' : date invalide'); return dateOf_(x); }
function setConformite_(me, p) {
  if (!logementOf_(p.id)) throw new Error('Logement inconnu');
  if (OCCUPANTS.indexOf(p.occupant) < 0) throw new Error('Précisez si vous êtes propriétaire ou locataire');
  if (USAGES.indexOf(p.usage) < 0) throw new Error('Précisez l\'usage du logement');
  var loc = p.occupant === 'Locataire', num = String(p.numero || '').toUpperCase().replace(/[\s.\-]/g, '');
  if (!/^[A-Z0-9]{0,45}$/.test(num)) throw new Error('Numéro d\'enregistrement : lettres et chiffres seulement');
  var r = confRows_().filter(function (x) { return x['ID logement'] === p.id; })[0], hors = r ? horsLire_(r['Jours hors application']) : {}, an = +today_().substring(0, 4);
  Object.keys(p.hors || {}).forEach(function (a) {
    if (!/^\d{4}$/.test(a) || +a < an - 2 || +a > an + 1) throw new Error('Jours loués hors application : année non acceptée');
    hors[a] = entier_(p.hors[a], 366, 'Jours loués hors application');
  });
  var o = {
    'ID logement': p.id, 'Occupant': p.occupant, 'Usage': p.usage, 'Numéro d\'enregistrement': num ? "'" + num : '',
    'Plafond (jours par an)': p.usage === 'Résidence principale' ? entier_(p.plafond === undefined ? '' : p.plafond, 366, 'Plafond') : 0,
    'Jours hors application': horsEcrire_(hors), 'Logement social': loc && p.social === true ? 'Oui' : 'Non',
    'Accord écrit du propriétaire': loc ? jourOuVide_(p.accord || '', 'Accord du propriétaire') : '', 'Loyer autorisé': loc ? safe_(p.loyer, 60) : '', 'Fin du bail': loc ? jourOuVide_(p.bail || '', 'Fin du bail') : '', 'Modifié le': new Date() };
  var t = confTable_(), row = r ? r.__row : appendRow_(t, { 'ID logement': p.id });
  CONF_ENTETES.forEach(function (k) { setCell_(t, row, k, o[k]); });
  journal_(me.id, 'conformite_modifiee', 'Conformite', p.id, p.occupant + ', ' + p.usage);
  return { id: p.id };
}
/** Décompte d'une année, sans aucun nom de voyageur. */
function exportConformite_(annee) {
  var an = +today_().substring(0, 4), a = Number(annee);
  if ([an - 1, an, an + 1].indexOf(a) < 0) throw new Error('Année non disponible');
  var par = {}, resas = table_('Reservations').rows.map(resaView_), lignes = [];
  confRows_().forEach(function (c) { par[c['ID logement']] = c; });
  ref_('Logements').rows.forEach(function (l) {
    var v = confVue_(l, par[l['ID']], resas), sej = sejours_(l['ID'], resas), hors = v.hors[a] || 0;
    var dans = sej.map(function (r) { return { r: r, n: nuitsAnnee_([r], a).length }; }).filter(function (x) { return x.n; }).sort(function (x, y) { return x.r.start < y.r.start ? -1 : 1; });
    lignes.push({ nom: l['Nom'], adresse: l['Adresse'] || '', numero: v.numero, occupant: v.occupant, usage: v.usage, plafond: v.plafond || '', total: nuitsAnnee_(sej, a).length + hors, hors: hors, accord: v.accord, bail: v.bail,
      sejours: dans.map(function (x) { return { du: x.r.start, au: x.r.end, canal: x.r.canal, jours: x.n }; }) });
  });
  return { annee: a, jusquau: today_(), logements: lignes };
}
