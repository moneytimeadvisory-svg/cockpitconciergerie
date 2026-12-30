// Faux classeur Google : juste ce que le script utilise, pour essayer la logique sans toucher aux vraies données.
// Les formules ne sont pas calculées : la cellule vaut « #N/A », comme dans le pire cas du vrai classeur.
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const DIR = path.join(__dirname, '..', 'apps-script');

function feuille(nom, lignes) {
  const v = lignes.map(l => l.slice()), formules = {};
  const cell = (r, c) => { while (v.length < r) v.push([]); while (v[r - 1].length < c) v[r - 1].push(''); };
  return {
    v, formules, getName: () => nom, getLastRow: () => v.length, getLastColumn: () => Math.max(...v.map(l => l.length)),
    getDataRange() { const w = this.getLastColumn(); return { getValues: () => v.map(l => Array.from({ length: w }, (_, i) => l[i] === undefined ? '' : l[i])) }; },
    getRange(r, c, nr = 1, nc = 1) {
      if (typeof r === 'string') return { getValue: () => 12 };
      return {
        getValue: () => (v[r - 1] || [])[c - 1] ?? '',
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (v[r - 1 + i] || [])[c - 1 + j] ?? '')),
        setValue(x) { cell(r, c); v[r - 1][c - 1] = x; },
        setValues(x) { x.forEach((l, i) => l.forEach((y, j) => { cell(r + i, c + j); v[r - 1 + i][c - 1 + j] = y; })); },
        setFormula(f) { cell(r, c); v[r - 1][c - 1] = '#N/A'; formules[r + ',' + c] = f; }
      };
    },
    appendRow(l) { v.push(l.slice()); }, setFrozenRows() {}
  };
}

const ENTETES = {
  Logements: ['ID', 'Nom', 'Adresse', 'Type', 'ID propriétaire', "Consignes d'accès", 'Lien iCal', 'Taux de commission', 'Étape (1-5)', 'Dernière synchro iCal', 'Heures depuis synchro', 'Alerte synchro'],
  Reservations: ['ID', 'ID logement', 'Arrivée', 'Départ', 'Canal', 'Voyageur (saisi à la main)', 'Caution (statut)', 'Source', 'Chevauchements', 'Alerte', 'UID iCal', 'Statut'],
  Menages: ['ID', 'ID logement', 'ID réservation', 'Date (suit la réservation)', 'Jour (déduit)', 'ID agent', 'Statut', 'Liste de contrôle', 'Nb photos', 'Début', 'Fin', 'Alerte', 'Cochés (JSON)', 'Photos (ids Drive)', 'Linge manquant', 'Dernière modif'],
  ModelesListe: ['ID point', 'Modèle', 'Ordre', 'Point à contrôler'],
  Interventions: ['ID', 'ID logement', 'Type', 'Description', 'Nb photos', 'ID agent', 'Statut', 'Urgence', 'ID tâche', 'Photos (ids Drive)', 'Signalé par'],
  Taches: ['ID', 'Titre', 'Échéance', 'ID responsable', 'Statut', 'ID logement (facultatif)', 'ID intervention', 'Priorité', 'Détails', 'Contact', 'Téléphone', 'E-mail', 'Créée par', 'Créée le'],
  Commentaires: ['ID', 'ID tâche', 'Date', 'Auteur', 'Texte'],
  Proprietaires: ['ID', 'Nom', 'Contact', 'Mode de relevé'],
  Codes: ['ID personne', 'Nom', 'Rôle', 'Empreinte du code (SHA-256)', 'Actif', 'Créé le', 'Révoqué le', 'E-mail'],
  Journal: ['Horodatage', 'ID personne', 'Action', 'Onglet', 'ID de la ligne', 'Détail'],
  OpsTraitees: ['ID', 'Date', 'Personne', 'Action'], Parametres: [['']]
};

/** Monte le script avec des logements { id, liens }. flux : adresse -> texte iCal, ou Error pour simuler une panne. */
function monter({ logements = [], maintenant = '2027-01-10T10:00:00+01:00' } = {}) {
  const f = {}, etat = { flux: {}, mails: [], push: [], codePush: 201, props: {}, now: new Date(maintenant).getTime(), f };
  Object.keys(ENTETES).forEach(n => { f[n] = feuille(n, [ENTETES[n].flat()]); });
  logements.forEach(l => f.Logements.appendRow([l.id, l.nom || l.id, 'adresse', 'T2', 'P-001', '', l.liens || '', '', 5, l.synchro || '', '', '']));
  f.Proprietaires.appendRow(['P-001', 'M. Test', '', '']);
  [['U-1', 'Gérant', 'Gestion'], ['U-2', 'Agent', 'Ménage']].forEach(p => f.Codes.appendRow([p[0], p[1], p[2], '', 'Oui', '', '', p[0] === 'U-1' ? 'gerant@exemple.fr' : '']));
  class D extends Date { constructor(...a) { a.length ? super(...a) : super(etat.now); } static now() { return etat.now; } }
  const cache = etat.cache = {}, classeur = { getSheetByName: n => f[n] || null, insertSheet: n => (f[n] = feuille(n, [])) };
  const ctx = {
    Date: D, console,
    SpreadsheetApp: { getActive: () => classeur, flush() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, x) => { cache[k] = x; } }) },
    ScriptApp: {}, DriveApp: { getFolderById: () => { throw new Error('inconnu'); }, createFolder: () => ({ getId: () => 'dossier', createFile: () => ({ getId: () => 'photo-' + crypto.randomUUID() }) }) }, HtmlService: {}, PropertiesService: { getScriptProperties: () => ({ getProperty: k => etat.props[k] || null, setProperty: (k, x) => { etat.props[k] = x; } }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ type: 'texte', texte: t, setMimeType() { return this; } }) },
    MailApp: { sendEmail: o => { etat.mails.push(o); } },
    Utilities: {
      base64Decode: s => [...Buffer.from(s, 'base64')], newBlob: b => b,
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, getUuid: () => crypto.randomUUID(), base64EncodeWebSafe: x => Buffer.from(typeof x === 'string' ? x : x.map(b => b & 255)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      computeDigest: (_, s) => [...crypto.createHash('sha256').update(s).digest()].map(b => b > 127 ? b - 256 : b),
      formatDate(d, tz, fmt) {
        const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(d).map(x => [x.type, x.value]));
        return fmt.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
      }
    },
    UrlFetchApp: { fetch(u, o) { if (o && o.method === 'post') { etat.push.push({ u, o }); if (etat.codePush instanceof Error) throw etat.codePush; return { getResponseCode: () => etat.codePush }; } const x = etat.flux[u]; if (x === undefined || x instanceof Error) throw x || new Error('introuvable'); return { getContentText: () => x, getResponseCode: () => 200 }; } }
  };
  vm.createContext(ctx);
  ['Ical.gs', 'Conciergerie.gs', 'Notifs.gs', 'Conformite.gs', 'Api.gs'].forEach(n => vm.runInContext(fs.readFileSync(path.join(DIR, n), 'utf8'), ctx, { filename: n }));
  const lignes = n => { const [h, ...r] = f[n].v; return r.map(l => Object.fromEntries(h.map((k, i) => [k, l[i] ?? '']))); };
  return {
    etat, ctx, lignes, f,
    sync() { vm.runInContext('MEMO_={}', ctx); return ctx.syncAll(); },
    avancer(heures) { etat.now += heures * 3600000; },
    /** Comme un appel venu d'internet. */
    poste(corps) { vm.runInContext('MEMO_={}', ctx); return JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(corps) } }).texte); },
    appel(personne, action, payload) {
      vm.runInContext('MEMO_={}', ctx);
      const r = ctx.api_(ctx.creerAcces_(personne, 'appareil', 720, 'essai'), { action, payload, opId: crypto.randomUUID() });
      if (!r.ok) throw new Error(r.error);
      return JSON.parse(JSON.stringify(r.data ?? null));
    }
  };
}
/** Fabrique un flux iCal : evts = [uid, début, fin, résumé]. */
const ical = (...evts) => ['BEGIN:VCALENDAR', ...evts.flatMap(([u, s, e, t]) => ['BEGIN:VEVENT', 'UID:' + u, 'DTSTART;VALUE=DATE:' + s.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + e.replace(/-/g, ''), 'SUMMARY:' + (t || 'Reserved'), 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
module.exports = { monter, ical };
