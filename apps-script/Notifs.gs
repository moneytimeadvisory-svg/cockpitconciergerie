/**
 * Cockpit Conciergerie — notifications sur les téléphones (Web Push).
 * Le message envoyé à Apple ou Google est VIDE : il réveille seulement l'application, qui vient lire le texte ici avec l'accès de l'appareil.
 * Aucun nom, aucune adresse ni aucune date ne passe donc par un tiers.
 */
var NOTIF_ENTETES = ['ID', 'ID personne', 'Clé', 'Créée le', 'Titre', 'Texte', 'Envoyée le'];
var NOTIF_H = 24;            // au-delà, une notification non partie est abandonnée
var NOTIF_EN_ATTENTE_ = false;
/** Seuls les services de notification des navigateurs sont joignables : le script n'appelle jamais une adresse choisie par un visiteur. */
var PUSH_OK = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com)\/[\w\-\/.:=?&%~+]{1,900}$/;

function notifs_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Notifs');
  if (!sh) { sh = ss.insertSheet('Notifs'); sh.appendRow(NOTIF_ENTETES); sh.setFrozenRows(1); }
  return table_('Notifs');
}
function abonnes_(id) {
  return acces_().rows.filter(function (a) { return a['ID personne'] === id && a['Type'] === 'appareil' && a['Abonnement'] && new Date(a['Expire le']).getTime() > Date.now(); });
}
/** Prépare une notification. Une erreur ici ne doit jamais empêcher l'écriture qui la déclenche. */
function notifier_(ids, cle, titre, texte, uneFois) {
  try {
    ids.forEach(function (id) {
      if (!id || !active_(id) || !abonnes_(id).length) return;
      var t = notifs_();
      if (uneFois && t.rows.some(function (n) { return n['Clé'] === cle && n['ID personne'] === id; })) return;
      appendRow_(t, { 'ID': nextId_(t, 'N', 4), 'ID personne': id, 'Clé': cle, 'Créée le': new Date(), 'Titre': titre, 'Texte': safe_(texte, 180) });
      NOTIF_EN_ATTENTE_ = true;
    });
  } catch (e) { console.error('notification non préparée : ' + e); }
}
/** Qui prévenir pour un logement : le gestionnaire principal, et les gestionnaires à qui ce logement est confié. */
function gestion_(logement, sauf) {
  return ref_('Codes').rows.filter(function (c) { return c['Actif'] === 'Oui' && c['ID personne'] !== sauf && voit_(moi_(c), logement); }).map(function (c) { return c['ID personne']; });
}
function jourCourt_(d) { return JOURS_[dateOf_(d).getDay()] + ' ' + d.substring(8, 10) + '/' + d.substring(5, 7); }
function nomLogement_(id) { return (logementOf_(id) || {})['Nom'] || id; }
/** Prévient l'agent d'un ménage à venir. m = ligne de Menages, date = jour du ménage. */
function notifMenage_(agent, m, date, titre) {
  if (!agent || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today_()) return;
  notifier_([agent], 'menage:' + m['ID'], titre, nomLogement_(m['ID logement']) + ', ' + jourCourt_(date));
}
/** Même chose à partir de la réservation, pour les ménages déjà confiés à quelqu'un. */
function notifResa_(resId, titre) {
  try {
    menages_().rows.forEach(function (m) { if (m['ID réservation'] === resId && (m['Statut'] === 'Affecté' || m['Statut'] === 'En cours')) notifMenage_(m['ID agent'], m, m.date, titre); });
  } catch (e) { console.error('notification non préparée : ' + e); }
}
function notifConflits_() {
  try {
    var info = {}; table_('Reservations').rows.forEach(function (r) { info[r['ID']] = r; });
    alerts().overlaps.forEach(function (p) {
      var a = info[p[0]], b = info[p[1]];
      notifier_(gestion_(a['ID logement']), 'conflit:' + p.slice().sort().join('/'), 'Deux réservations se chevauchent', nomLogement_(a['ID logement']) + ' : ' + a['Canal'] + ' et ' + b['Canal'] + ', ' + jourCourt_(day_(a['Arrivée'])), true);
    });
  } catch (e) { console.error('conflits non notifiés : ' + e); }
}

/** Envoie ce qui attend. Hors verrou : un service lent ne bloque pas les autres téléphones. Un échec est retenté à la synchro suivante. */
function envoyerNotifs_() {
  try {
    NOTIF_EN_ATTENTE_ = false;
    var t = notifs_(), par = {}, now = Date.now();
    t.rows.forEach(function (n) { if (!n['Envoyée le'] && now - new Date(n['Créée le']).getTime() < NOTIF_H * 3600000) (par[n['ID personne']] = par[n['ID personne']] || []).push(n); });
    Object.keys(par).forEach(function (id) {
      var parti = false;
      abonnes_(id).forEach(function (a) {
        var code = 0;
        try { code = pousser_(a['Abonnement']); } catch (e) { console.error('envoi impossible'); }
        if (code >= 200 && code < 300) parti = true;
        else if (code === 404 || code === 410) setCell_(acces_(), a.__row, 'Abonnement', '');      // l'appareil a retiré l'autorisation
        else console.error('notification refusée, code ' + code);
      });
      if (parti) par[id].forEach(function (n) { setCell_(t, n.__row, 'Envoyée le', new Date()); });
    });
  } catch (e) { console.error('notifications non envoyées : ' + e); }
}
function pousser_(adresse) {
  if (!PUSH_OK.test(adresse)) return 404;
  var r = UrlFetchApp.fetch(adresse, { method: 'post', payload: '', muteHttpExceptions: true, followRedirects: false,
    headers: { Authorization: 'vapid t=' + jetonPush_(/^https:\/\/[^\/]+/.exec(adresse)[0]) + ', k=' + clesPush_().pub, TTL: String(NOTIF_H * 3600), Urgency: 'high' } });
  return r.getResponseCode();
}

// ---------- Signature des envois (VAPID, ES256) ----------
// Apps Script ne sait pas signer sur la courbe P-256 : calcul fait ici, contrôlé dans les essais avec une bibliothèque indépendante.
var EC_ = null;
function ec_() {
  var h = function (s) { return BigInt('0x' + s); };
  return EC_ || (EC_ = { p: h('ffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), n: h('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
    g: [h('6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), h('4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')] });
}
function mod_(a, m) { var r = a % m, z = BigInt(0); return r < z ? r + m : r; }
function inv_(a, m) {
  var z = BigInt(0), r0 = m, r1 = mod_(a, m), s0 = z, s1 = BigInt(1);
  while (r1 !== z) { var q = r0 / r1, r2 = r0 - q * r1, s2 = s0 - q * s1; r0 = r1; r1 = r2; s0 = s1; s1 = s2; }
  return mod_(s0, m);
}
function ajoute_(a, b) {
  if (!a) return b;
  if (!b) return a;
  var p = ec_().p, l, trois = BigInt(3), deux = BigInt(2);
  if (a[0] === b[0]) { if (a[1] !== b[1]) return null; l = mod_((trois * a[0] * a[0] - trois) * inv_(deux * a[1], p), p); }
  else l = mod_((b[1] - a[1]) * inv_(b[0] - a[0], p), p);
  var x = mod_(l * l - a[0] - b[0], p);
  return [x, mod_(l * (a[0] - x) - a[1], p)];
}
function multiplie_(k) {
  var r = null, q = ec_().g, z = BigInt(0), un = BigInt(1);
  while (k > z) { if (k & un) r = ajoute_(r, q); q = ajoute_(q, q); k = k >> un; }
  return r;
}
function hex64_(x) { return ('0000000000000000000000000000000000000000000000000000000000000000' + x.toString(16)).slice(-64); }
function octets_(hex) { return hex.match(/../g).map(function (c) { var n = parseInt(c, 16); return n > 127 ? n - 256 : n; }); }
function b64u_(x) { return Utilities.base64EncodeWebSafe(x).replace(/=+$/, ''); }
function sha_(s) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }
/** Nombre secret entre 1 et n-1, tiré d'une empreinte. */
function scalaire_(graine) {
  for (var i = 0; ; i++) { var k = BigInt('0x' + sha_(graine + '|' + i)); if (k > BigInt(0) && k < ec_().n) return k; }
}
/** Paire de clés créée une seule fois. La clé privée reste dans les propriétés du script, jamais dans le classeur ni dans l'application. */
function clesPush_() {
  var props = PropertiesService.getScriptProperties(), d = props.getProperty('PUSH_PRIVEE'), pub = props.getProperty('PUSH_PUBLIQUE');
  if (!d || !pub) {
    var g = ''; for (var i = 0; i < 6; i++) g += Utilities.getUuid();
    var k = scalaire_('cle|' + g), q = multiplie_(k);
    d = hex64_(k); pub = b64u_(octets_('04' + hex64_(q[0]) + hex64_(q[1])));
    props.setProperty('PUSH_PRIVEE', d); props.setProperty('PUSH_PUBLIQUE', pub);
  }
  return { d: d, pub: pub };
}
function signe_(texte, dHex) {
  var n = ec_().n, d = BigInt('0x' + dHex), z = BigInt('0x' + sha_(texte)), k = scalaire_('nonce|' + dHex + '|' + texte);
  var r = mod_(multiplie_(k)[0], n), s = mod_(inv_(k, n) * (z + r * d), n);
  return b64u_(octets_(hex64_(r) + hex64_(s)));
}
/** Jeton valable 12 h, réutilisé 6 h : Apple demande de ne pas le renouveler plus d'une fois par heure. */
function jetonPush_(origine) {
  var cache = CacheService.getScriptCache(), k = 'push:' + origine, j = cache.get(k);
  if (j) return j;
  var t = b64u_(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64u_(JSON.stringify({ aud: origine, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: APP_URL }));
  j = t + '.' + signe_(t, clesPush_().d);
  cache.put(k, j, 21600);
  return j;
}
