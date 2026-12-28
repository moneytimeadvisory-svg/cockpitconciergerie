// Notifications : la bonne personne, une seule fois, sans rien confier aux services tiers.
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('crypto');
const { monter, ical } = require('./faux-google.js');
const LIEN = 'https://airbnb.fr/1', APPLE = 'https://web.push.apple.com/QExemple', FCM = 'https://fcm.googleapis.com/fcm/send/abc:def';
const un = o => monter({ logements: [{ id: 'L-001', nom: 'Studio', ...o }] });
/** Appareil connecté : garde le même accès d'un appel à l'autre. */
function appareil(m, id, adresse) {
  const t = m.ctx.creerAcces_(id, 'appareil', 720, 'essai');
  const f = (action, payload) => { const r = m.poste({ fn: 'api', args: [t, { action, payload, opId: crypto.randomUUID() }] }); if (!r.ok) throw Object.assign(new Error(r.error), r); return r.data; };
  if (adresse) f('abonner', { adresse });
  return f;
}
const textes = f => f('mesNotifs').map(n => n.titre + ' | ' + n.texte);
const resa = (m, g, arrivee, depart) => g('addReservation', { logement: 'L-001', arrivee, depart, canal: 'Direct' }).id;
const clePublique = q => crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: q.subarray(1, 33).toString('base64url'), y: q.subarray(33).toString('base64url') } });
const valide = (texte, pub, s) => crypto.verify('sha256', Buffer.from(texte), { key: clePublique(Buffer.from(pub, 'base64url')), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'));

test('ménage affecté, déplacé, annulé : l’agent est prévenu, avec le jour', () => {
  const m = un(), g = appareil(m, 'U-1', FCM), a = appareil(m, 'U-2', APPLE), r = resa(m, g, '2027-01-12', '2027-01-15');
  g('assignMenage', { id: 'M-001', agent: 'U-2' });
  assert.deepEqual(textes(a), ['Nouveau ménage | Studio, vendredi 15/01']); assert.deepEqual(m.etat.push.map(p => p.u), [APPLE]);
  g('assignMenage', { id: 'M-001', agent: 'U-2' }); assert.equal(m.etat.push.length, 1, 'rien de neuf, rien d’envoyé');
  g('setReservation', { id: r, arrivee: '2027-01-11' }); assert.equal(m.etat.push.length, 1, 'l’arrivée ne change pas le ménage');
  g('setReservation', { id: r, depart: '2027-01-16' }); g('cancelReservation', { id: r });
  assert.deepEqual(textes(a).slice(1), ['Ménage déplacé | Studio, samedi 16/01', 'Ménage annulé | Studio, samedi 16/01']); assert.deepEqual(textes(g), []);
});
test('date changée par la plateforme : l’agent est prévenu', () => {
  const m = un({ liens: LIEN }), g = appareil(m, 'U-1'), a = appareil(m, 'U-2', APPLE);
  m.etat.flux[LIEN] = ical(['x', '2027-01-12', '2027-01-15']); m.sync(); g('assignMenage', { id: 'M-001', agent: 'U-2' });
  m.etat.flux[LIEN] = ical(['x', '2027-01-12', '2027-01-17']); m.sync(); m.sync();
  assert.deepEqual(textes(a), ['Nouveau ménage | Studio, vendredi 15/01', 'Ménage déplacé | Studio, dimanche 17/01']);
});
test('incident : la gestion est prévenue, pas la personne qui signale', () => {
  const m = un(), g = appareil(m, 'U-1', FCM), a = appareil(m, 'U-2', APPLE);
  resa(m, g, '2027-01-12', '2027-01-15'); g('assignMenage', { id: 'M-001', agent: 'U-2' });
  a('reportIncident', { logement: 'L-001', description: 'Fuite', urgent: true });
  assert.deepEqual(textes(g), ['Incident urgent | Studio : Fuite']); assert.equal(textes(a).length, 1);
  g('reportIncident', { logement: 'L-001', description: 'Autre' }); assert.equal(textes(g).length, 1);
});
test('deux réservations qui se chevauchent : une seule alerte, même après plusieurs synchros', () => {
  const m = un(), g = appareil(m, 'U-1', FCM);
  resa(m, g, '2027-01-12', '2027-01-15'); resa(m, g, '2027-01-14', '2027-01-18'); m.sync(); m.sync();
  assert.equal(textes(g).length, 1); assert.match(textes(g)[0], /chevauchent \| Studio/); m.avancer(30); m.sync(); assert.equal(m.etat.push.length, 1);
});
test('envoi vide et signé : la signature est valide pour une bibliothèque indépendante', () => {
  const m = un(), g = appareil(m, 'U-1', FCM); g('abonner', { adresse: APPLE, essai: true });
  const { u, o } = m.etat.push[0]; assert.equal(o.payload, ''); assert.equal(u, APPLE);
  const [, t, k] = /^vapid t=(\S+), k=(\S+)$/.exec(o.headers.Authorization), [h, c, s] = t.split('.');
  assert.ok(valide(h + '.' + c, k, s)); assert.ok(!valide(h + '.' + c + 'x', k, s));
  const d = JSON.parse(Buffer.from(c, 'base64url')); assert.equal(d.aud, 'https://web.push.apple.com'); assert.match(d.sub, /^https:/);
  assert.ok(d.exp - m.etat.now / 1000 <= 86400); assert.equal(g('clePush').cle, k);
});
test('signatures : 25 clés et messages différents, toutes valides', () => {
  const m = un();
  for (let i = 0; i < 25; i++) { m.etat.props = {}; const c = m.ctx.clesPush_(); assert.ok(valide('message ' + i, c.pub, m.ctx.signe_('message ' + i, c.d)), 'essai ' + i); }
});
test('secrets : la clé privée n’est ni dans le classeur, ni renvoyée', () => {
  const m = un(), g = appareil(m, 'U-1', FCM); g('abonner', { adresse: FCM, essai: true });
  const d = m.etat.props.PUSH_PRIVEE; assert.match(d, /^[0-9a-f]{64}$/);
  const vu = JSON.stringify([Object.values(m.f).map(x => x.v), g('clePush'), g('mesNotifs'), g('listMenages')]);
  assert.ok(!vu.includes(d)); assert.ok(!JSON.stringify(g('listMenages')).includes(FCM));
});
test('seuls les services de notification connus sont appelés', () => {
  const m = un(), g = appareil(m, 'U-1');
  for (const x of ['http://web.push.apple.com/x', 'https://exemple.fr/x', 'https://web.push.apple.com.exemple.fr/x', 'https://fcm.googleapis.com@exemple.fr/x', 'https://exemple.fr/?https://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8080/x', '', null, {}])
    assert.throws(() => g('abonner', { adresse: x }), /non prises en charge/);
  assert.equal(m.etat.push.length, 0);
});
test('appareil déconnecté : plus rien n’est envoyé', () => {
  const m = un(), g = appareil(m, 'U-1', FCM), a = appareil(m, 'U-2', APPLE);
  resa(m, g, '2027-01-12', '2027-01-15'); g('deconnecter', { id: 'U-2' }); g('assignMenage', { id: 'M-001', agent: 'U-2' });
  assert.equal(m.etat.push.length, 0); assert.ok(!JSON.stringify(m.lignes('Acces')).includes(APPLE)); assert.throws(() => a('mesNotifs'), /Session/);
});
test('même téléphone, autre personne : l’ancienne ne reçoit plus rien dessus', () => {
  const m = un(); appareil(m, 'U-1', APPLE); appareil(m, 'U-2', APPLE);
  assert.deepEqual(m.lignes('Acces').map(x => [x['ID personne'], x.Abonnement]), [['U-1', ''], ['U-2', APPLE]]);
});
test('panne d’envoi : l’affectation est gardée, l’envoi est retenté puis abandonné', () => {
  const m = un(), g = appareil(m, 'U-1'); appareil(m, 'U-2', APPLE); resa(m, g, '2027-01-12', '2027-01-15');
  m.etat.codePush = new Error('panne'); g('assignMenage', { id: 'M-001', agent: 'U-2' }); assert.equal(m.lignes('Menages')[0].Statut, 'Affecté');
  m.etat.codePush = 201; m.sync(); assert.equal(m.etat.push.length, 2); m.sync(); assert.equal(m.etat.push.length, 2);
  m.etat.codePush = 500; g('assignMenage', { id: 'M-001', agent: '' }); m.avancer(25); m.etat.codePush = 201;
  const n = m.etat.push.length; m.sync(); assert.equal(m.etat.push.length, n);
});
test('autorisation retirée sur le téléphone : l’adresse est oubliée', () => {
  const m = un(), g = appareil(m, 'U-1', FCM); m.etat.codePush = 410; g('abonner', { adresse: FCM, essai: true });
  assert.equal(m.lignes('Acces')[0].Abonnement, ''); assert.equal(g('clePush').actif, false, 'l’application le voit et se réinscrit');
  g('abonner', { adresse: APPLE }); assert.equal(g('clePush').actif, true);
});
test('fiches pour le hors réseau : les siennes, sur 7 jours, sans voyageur', () => {
  const m = un(), g = appareil(m, 'U-1'), a = appareil(m, 'U-2');
  g('addReservation', { logement: 'L-001', arrivee: '2027-01-12', depart: '2027-01-15', canal: 'Direct', voyageur: 'Dupont' });
  resa(m, g, '2027-01-20', '2027-01-25'); resa(m, g, '2027-01-15', '2027-01-16');
  g('assignMenage', { id: 'M-001', agent: 'U-2' }); g('assignMenage', { id: 'M-002', agent: 'U-2' });
  const d = a('myMenages'); assert.deepEqual(d.fiches.map(x => x.id), ['M-001']); assert.ok(Array.isArray(d.fiches[0].points));
  assert.equal(d.menages.length, 2); assert.ok(!JSON.stringify(d).includes('Dupont'));
});
test('lien pour soi-même : pour sa propre personne, 15 minutes', () => {
  const m = un(), a = appareil(m, 'U-2'), j = () => /#e=(.*)$/.exec(a('monLien', { id: 'U-1' }).lien)[1];
  assert.equal(m.poste({ fn: 'entrer', args: [j()] }).me.id, 'U-2');
  const k = j(); m.avancer(0.3); assert.equal(m.poste({ fn: 'entrer', args: [k] }).ok, false);
});
test('serveur occupé : la réponse demande de réessayer ; un refus logique, non', () => {
  const m = un(), g = appareil(m, 'U-1'), l = m.ctx.LockService.getScriptLock;
  m.ctx.LockService.getScriptLock = () => ({ tryLock: () => false }); assert.throws(() => g('assignMenage', { id: 'M-001' }), e => e.retry === true);
  m.ctx.LockService.getScriptLock = l; assert.throws(() => g('assignMenage', { id: 'M-404' }), e => e.retry === false);
});
