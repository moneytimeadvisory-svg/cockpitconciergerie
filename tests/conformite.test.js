// Conformité : le compteur de jours doit être juste, et les alertes ni oubliées ni répétées. « Aujourd'hui » vaut 2027-01-10.
const test = require('node:test'), assert = require('node:assert/strict'), { monter, ical } = require('./faux-google.js');
const un = (o = {}) => monter({ logements: [{ id: 'L-001', nom: 'Studio', ...o }, { id: 'L-002', nom: 'T2' }] });
const g = (m, a, p) => m.appel('U-1', a, p);
const conf = (m, o) => g(m, 'setConformite', { id: 'L-001', occupant: 'Propriétaire', usage: 'Résidence principale', plafond: 120, ...o });
const vue = (m, id = 'L-001') => g(m, 'listMenages').conformite.find(x => x.id === id);
const resa = (m, arrivee, depart, canal = 'Direct') => g(m, 'addReservation', { logement: 'L-001', arrivee, depart, canal, voyageur: 'Dupont' }).id;
const titres = m => vue(m).alertes.map(a => a.titre);

test('décompte : nuits de l’année, coupées au 31 décembre, sans blocage ni annulation', () => {
  const m = un(); resa(m, '2026-12-28', '2027-01-04'); resa(m, '2027-02-01', '2027-02-08'); resa(m, '2027-03-01', '2027-03-20', 'Blocage'); g(m, 'cancelReservation', { id: resa(m, '2027-04-01', '2027-04-10') }); resa(m, '2027-12-30', '2028-01-03');
  assert.deepEqual(vue(m).annees, [{ annee: 2027, faits: 3, total: 3 + 7 + 2 }, { annee: 2028, faits: 0, total: 2 }]); assert.deepEqual(vue(m, 'L-002').annees[0].total, 0);
});
test('même séjour vu par deux plateformes : compté une fois', () => {
  const A = 'https://airbnb.fr/1', B = 'https://booking.com/1', m = un({ liens: A + '\n' + B });
  m.etat.flux[A] = ical(['a', '2027-02-01', '2027-02-08']); m.etat.flux[B] = ical(['b', '2027-02-01', '2027-02-08', 'CLOSED - Not available'], ['c', '2027-02-07', '2027-02-10', 'CLOSED - Not available']); m.sync();
  assert.equal(vue(m).annees[0].total, 9);
});
test('année bissextile et heure d’été : aucun jour perdu ni ajouté', () => {
  const m = un(); assert.equal(m.ctx.nuits_('2028-02-27', '2028-03-02').length, 4); assert.equal(m.ctx.nuits_('2027-03-27', '2027-03-30').length, 3); assert.equal(m.ctx.nuits_('2027-10-30', '2027-11-02').length, 3); assert.equal(m.ctx.nuits_('2027-01-01', '2028-01-01').length, 365);
});
test('plafond : rien à 95, bientôt à 96, encore permis à 120, dépassé à 121', () => {
  const m = un(); conf(m, { hors: { 2027: 95 } }); assert.deepEqual(titres(m), []); conf(m, { hors: { 2027: 96 } }); assert.deepEqual(titres(m), ['Plafond bientôt atteint']); assert.match(vue(m).alertes[0].texte, /plus que 24/);
  conf(m, { hors: { 2027: 120 } }); assert.deepEqual(titres(m), ['Plafond bientôt atteint']); conf(m, { hors: { 2027: 121 } }); assert.deepEqual(titres(m), ['Plafond dépassé']);
  conf(m, { hors: { 2027: 91 }, plafond: 90 }); assert.deepEqual(titres(m), ['Plafond dépassé']); conf(m, { hors: { 2027: 200 }, plafond: 0 }); assert.deepEqual(titres(m), []); conf(m, { hors: { 2027: 200 }, usage: 'Résidence secondaire' }); assert.deepEqual(titres(m), []);
});
test('jours hors application : par année, et l’année passée reste disponible pour la commune', () => {
  const m = un(); conf(m, { hors: { 2026: 80, 2027: 121 } }); assert.equal(g(m, 'exportConformite', { annee: 2026 }).logements[0].total, 80); assert.deepEqual(titres(m), ['Plafond dépassé']);
  m.avancer(365 * 24); assert.equal(vue(m).annees[0].total, 0); assert.deepEqual(titres(m), []); conf(m, { hors: { 2028: 7 } }); assert.equal(vue(m).annees[0].total, 7); assert.equal(g(m, 'exportConformite', { annee: 2027 }).logements[0].total, 121);
});
test('un séjour passé que la plateforme retire de son calendrier reste compté', () => {
  const A = 'https://airbnb.fr/1', m = un({ liens: A }); m.etat.flux[A] = ical(['a', '2027-01-08', '2027-01-12'], ['b', '2027-02-01', '2027-02-03']); m.sync(); assert.equal(vue(m).annees[0].total, 6);
  m.avancer(10 * 24); m.etat.flux[A] = ical(['b', '2027-02-01', '2027-02-03']); m.sync(); m.avancer(48); m.sync(); assert.deepEqual(vue(m).annees[0], { annee: 2027, faits: 4, total: 6 });
});
test('séjour de plus de 90 nuits signalé', () => { const m = un(); resa(m, '2027-02-01', '2027-05-02'); assert.deepEqual(titres(m), []); resa(m, '2027-06-01', '2027-08-31'); assert.deepEqual(titres(m), ['Séjour de plus de 90 jours']); });
test('locataire : accord, logement social, fin de bail et séjours après le bail', () => {
  const m = un(), L = { occupant: 'Locataire', usage: 'Résidence secondaire' }; conf(m, L); assert.deepEqual(titres(m), ['Accord écrit manquant']);
  conf(m, { ...L, accord: '2026-11-02', bail: '2027-12-31' }); assert.deepEqual(titres(m), []); conf(m, { ...L, accord: '2026-11-02', bail: '2027-03-11' }); assert.deepEqual(titres(m), ['Fin du bail proche']);
  resa(m, '2027-03-09', '2027-03-13'); assert.deepEqual(titres(m), ['Fin du bail proche', 'Réservation après la fin du bail']); conf(m, { ...L, accord: '2026-11-02', bail: '2027-01-09', social: true }); assert.deepEqual(titres(m), ['Logement social', 'Bail terminé', 'Réservation après la fin du bail']);
  conf(m, {}); assert.deepEqual(titres(m), []); assert.equal(vue(m).bail, '', 'redevenu propriétaire : les données du bail sont effacées');
});
test('numéro : zéro de tête gardé, format reconnu ou signalé, jamais bloquant', () => {
  const m = un(); conf(m, { numero: '06088 123456 a1' }); assert.equal(vue(m).numero, '06088123456A1'); assert.equal(vue(m).numeroOk, true); assert.equal(m.lignes('Conformite')[0]["Numéro d'enregistrement"][0], "'");
  conf(m, { numero: 'FRA06088AB12CD' }); assert.equal(vue(m).numeroOk, true); conf(m, { numero: '123' }); assert.equal(vue(m).numeroOk, false); assert.equal(m.lignes('Conformite').length, 1);
  conf(m, { numero: '2A004123456B7' }); assert.equal(vue(m).numeroOk, true);
});
test('saisies refusées : valeurs absurdes, logement inconnu, agent', () => {
  const m = un(); for (const o of [{ plafond: -1 }, { plafond: 400 }, { plafond: 'abc' }, { hors: { 2027: 1.5 } }, { hors: { 2020: 3 } }, { hors: { x: 3 } }, { usage: 'x' }, { occupant: '' }, { numero: '=1+1' }, { id: 'L-999' }, { occupant: 'Locataire', bail: '2027-02-31' }, { occupant: 'Locataire', accord: 'hier' }]) assert.throws(() => conf(m, o), JSON.stringify(o));
  assert.equal(m.f.Conformite, undefined); assert.throws(() => m.appel('U-2', 'setConformite', {}), /refusé/); assert.throws(() => m.appel('U-2', 'exportConformite', { annee: 2027 }), /refusé/); assert.ok(!('conformite' in m.appel('U-2', 'myMenages')));
  conf(m, { occupant: 'Locataire', loyer: '=SOMME(A1)' }); assert.equal(m.lignes('Conformite')[0]['Loyer autorisé'][0], "'"); assert.equal(vue(m).loyer, '=SOMME(A1)');
});
test('export : décompte par année, séjours sans nom de voyageur', () => {
  const m = un(); conf(m, { hors: { 2027: 5 }, numero: '06088123456A1' }); resa(m, '2026-12-28', '2027-01-04'); resa(m, '2027-02-01', '2027-02-03');
  const e = g(m, 'exportConformite', { annee: 2027 }), l = e.logements[0]; assert.deepEqual([l.total, l.hors, l.sejours.map(s => s.jours)], [3 + 2 + 5, 5, [3, 2]]); assert.ok(!JSON.stringify(e).includes('Dupont'));
  assert.equal(g(m, 'exportConformite', { annee: 2026 }).logements[0].total, 4); assert.throws(() => g(m, 'exportConformite', { annee: 2020 }));
});
test('notification de plafond : une seule fois par palier', () => {
  const m = un(), t = m.ctx.creerAcces_('U-1', 'appareil', 720, 'x'); m.poste({ fn: 'api', args: [t, { action: 'abonner', opId: 'a', payload: { adresse: 'https://web.push.apple.com/x' } }] });
  conf(m, { hors: { 2027: 100 } }); m.sync(); m.sync(); conf(m, { hors: { 2027: 101 } }); m.sync(); assert.deepEqual(m.lignes('Notifs').map(n => n.Titre), ['Plafond bientôt atteint']); conf(m, { hors: { 2027: 130 } }); m.sync(); m.sync(); assert.equal(m.lignes('Notifs').length, 2);
});
