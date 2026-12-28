// Saisie depuis le téléphone : réservations, logements, personnes.
const test = require('node:test'), assert = require('node:assert/strict');
const { monter, ical } = require('./faux-google.js');
const A = 'https://www.airbnb.fr/calendar/ical/1.ics?s=secret', B = 'https://ical.booking.com/v1/export?t=secret';
const un = () => monter({ logements: [{ id: 'L-001', liens: A }] });
const g = (m, a, p) => m.appel('U-1', a, p);
const resa = (o = {}) => ({ logement: 'L-001', arrivee: '2027-02-01', depart: '2027-02-04', canal: 'Direct', voyageur: 'Léa', ...o });
const entrer = (m, lien) => m.poste({ fn: 'entrer', args: [lien.split('#e=')[1], 'essai'] });
const vivants = m => m.lignes('Menages').filter(x => x.Statut !== 'Annulé');

test('réservation : création, ménage au départ, visible dans le planning', () => {
  const m = un(), r = g(m, 'addReservation', resa()); const d = g(m, 'listMenages');
  assert.equal(d.plan.resas[0].id, r.id); assert.equal(d.plan.resas[0].manuelle, true); assert.equal(d.menages[0].date, '2027-02-04');
});
test('réservation : dates impossibles, canal ou logement inconnu refusés sans rien écrire', () => {
  const m = un();
  for (const o of [{ depart: '2027-02-01' }, { arrivee: '2027-02-31', depart: '2027-03-09' }, { arrivee: 'demain' }, { depart: '2029-02-01' }, { canal: 'Autre' }, { logement: 'L-9' }, { caution: 'x' }])
    assert.throws(() => g(m, 'addReservation', resa(o)), JSON.stringify(o));
  assert.equal(m.lignes('Reservations').length, 0);
});
test('réservation : un nom qui ressemble à une formule est neutralisé', () => {
  const m = un(); g(m, 'addReservation', resa({ voyageur: '=IMPORTXML("x")' })); assert.ok(m.lignes('Reservations')[0]['Voyageur (saisi à la main)'].startsWith("'="));
});
test('réservation : changer les dates déplace le ménage, passer en blocage le retire', () => {
  const m = un(), { id } = g(m, 'addReservation', resa()); g(m, 'setReservation', { id, arrivee: '2027-02-02', depart: '2027-02-07' });
  assert.equal(g(m, 'listMenages').menages[0].date, '2027-02-07');
  g(m, 'setReservation', { id, canal: 'Blocage' }); assert.equal(vivants(m).length, 0); assert.equal(m.lignes('Reservations')[0]['Voyageur (saisi à la main)'], '');
  g(m, 'setReservation', { id, canal: 'Direct' }); assert.equal(vivants(m).length, 1);
});
test('réservation : une seule date modifiée est contrôlée avec l’autre', () => {
  const m = un(), { id } = g(m, 'addReservation', resa()); assert.throws(() => g(m, 'setReservation', { id, depart: '2027-01-31' }), /départ/);
});
test('réservation annulée : ménage annulé, dates libérées', () => {
  const m = un(), { id } = g(m, 'addReservation', resa()); g(m, 'cancelReservation', { id });
  assert.equal(vivants(m).length, 0); assert.equal(g(m, 'listMenages').plan.resas.length, 0);
  assert.throws(() => g(m, 'setReservation', { id, voyageur: 'x' }), /annulée/);
});
test('réservation importée : nom et caution modifiables, dates et annulation refusées', () => {
  const m = un(); m.etat.flux[A] = ical(['a1', '2027-02-01', '2027-02-04']); m.sync(); const id = m.lignes('Reservations')[0].ID;
  g(m, 'setReservation', { id, voyageur: 'Paul', caution: 'À contrôler' }); assert.equal(g(m, 'listMenages').plan.resas[0].voyageur, 'Paul');
  assert.throws(() => g(m, 'setReservation', { id, depart: '2027-02-05' }), /plateforme/); assert.throws(() => g(m, 'cancelReservation', { id }), /plateforme/);
  m.sync(); assert.equal(g(m, 'listMenages').plan.resas[0].voyageur, 'Paul');
});
test('chevauchement avec une saisie manuelle : renvoyé et signalé', () => {
  const m = un(); g(m, 'addReservation', resa()); assert.ok(g(m, 'addReservation', resa({ arrivee: '2027-02-03', depart: '2027-02-06' })).chevauchement);
});
test('logement : création, modification, champs contrôlés', () => {
  const m = un(), { id } = g(m, 'addLogement', { nom: 'Studio', type: 'Studio', adresse: '1 rue A', consignes: 'Clé' });
  assert.equal(id, 'L-002'); g(m, 'setLogement', { id, nom: 'Studio B' });
  const l = g(m, 'listMenages').plan.logements[1]; assert.equal(l.nom, 'Studio B'); assert.equal(l.adresse, '1 rue A');
  assert.throws(() => g(m, 'addLogement', { nom: ' ' }), /nom/); assert.throws(() => g(m, 'setLogement', { id: 'L-9', nom: 'x' }));
  g(m, 'addReservation', resa({ logement: id })); assert.equal(vivants(m).length, 1);
});
test('lien de calendrier : importé aussitôt, jamais renvoyé ni journalisé', () => {
  const m = monter({ logements: [{ id: 'L-001' }] }); m.etat.flux = { [A]: ical(['a1', '2027-02-01', '2027-02-04']), [B]: ical() };
  const r = g(m, 'setLiens', { id: 'L-001', liens: A, mode: 'ajouter' }); assert.equal(r.lecture[0].statut, 'ok'); assert.equal(r.lecture[0].ajouts, 1);
  g(m, 'setLiens', { id: 'L-001', liens: B, mode: 'ajouter' }); const d = g(m, 'listMenages');
  assert.deepEqual(d.plan.logements[0].liens, ['Airbnb', 'Booking']); assert.ok(!JSON.stringify([d, r, m.lignes('Journal')]).includes('secret'));
  g(m, 'setLiens', { id: 'L-001', liens: B, mode: 'remplacer' }); assert.deepEqual(g(m, 'listMenages').plan.logements[0].liens, ['Booking']);
});
test('lien de calendrier : adresse non https refusée, lien en panne signalé sans perdre la saisie', () => {
  const m = monter({ logements: [{ id: 'L-001' }] });
  for (const liens of ['', 'bonjour', 'http://a.fr/x.ics', '=A1', A + ' ftp://x']) assert.throws(() => g(m, 'setLiens', { id: 'L-001', liens, mode: 'ajouter' }));
  assert.match(g(m, 'setLiens', { id: 'L-001', liens: A, mode: 'ajouter' }).lecture[0].statut, /échec/); assert.equal(g(m, 'listMenages').plan.logements[0].liens.length, 1);
});
test('personne : création avec un lien qui fonctionne', () => {
  const m = un(), r = g(m, 'addPersonne', { nom: 'Nadia', role: 'Ménage' });
  assert.equal(entrer(m, r.lien).me.nom, 'Nadia');
  assert.ok(!JSON.stringify(g(m, 'listMenages')).match(/Empreinte|[0-9a-f]{64}/));
});
test('personne : pas de gestionnaire créé ni modifié depuis le téléphone', () => {
  const m = un(); assert.throws(() => g(m, 'addPersonne', { nom: 'X', role: 'Gestion' }));
  for (const a of ['revokePersonne']) assert.throws(() => g(m, a, { id: 'U-1' })); assert.throws(() => g(m, 'setPersonne', { id: 'U-1', nom: 'X' }));
});
test('personne : retrait, ses ménages à venir sont à réaffecter', () => {
  const m = un(), r = g(m, 'addPersonne', { nom: 'Nadia', role: 'Ménage' });
  g(m, 'addReservation', resa()); g(m, 'assignMenage', { id: m.lignes('Menages')[0].ID, agent: r.id }); g(m, 'revokePersonne', { id: r.id });
  assert.equal(m.lignes('Menages')[0].Statut, 'À affecter'); assert.equal(m.lignes('Menages')[0]['ID agent'], '');
});
test('un agent n’a accès à aucune de ces saisies', () => {
  const m = un();
  for (const a of ['addReservation', 'setReservation', 'cancelReservation', 'addLogement', 'setLogement', 'setLiens', 'addPersonne', 'setPersonne', 'nouveauLien', 'deconnecter', 'revokePersonne'])
    assert.throws(() => m.appel('U-2', a, resa({ id: 'U-2', nom: 'x', role: 'Ménage' })), /Accès refusé/, a);
});
test('formules : séparateur « ; », le seul accepté par un classeur en français', () => {
  const m = un(); g(m, 'addReservation', resa()); m.ctx.repairFormulas();
  const f = [...Object.values(m.f.Reservations.formules), ...Object.values(m.f.Menages.formules)]; assert.equal(f.length, 5);
  for (const x of f) { assert.ok(!x.replace(/"[^"]*"/g, '').includes(','), x); assert.ok(x.includes(';')); }
});
test('code d’accès : gardé tel quel, zéros compris, vu par la personne qui fait le ménage', () => {
  const m = un(); assert.equal(g(m, 'listMenages').plan.logements[0].code, ''); g(m, 'setLogement', { id: 'L-001', code: ' 0482# ' });
  assert.equal(m.lignes('Logements')[0]["Code d'accès"], "'0482#"); assert.equal(g(m, 'listMenages').plan.logements[0].code, '0482#');
  g(m, 'addReservation', resa()); const id = m.lignes('Menages')[0].ID; g(m, 'assignMenage', { id, agent: 'U-2' }); assert.equal(m.appel('U-2', 'menageDetail', { id }).code, '0482#');
  assert.ok(!JSON.stringify(m.lignes('Journal')).includes('0482')); g(m, 'setLogement', { id: 'L-001', nom: 'Autre' }); assert.equal(g(m, 'listMenages').plan.logements[0].code, '0482#');
  g(m, 'setLogement', { id: 'L-001', code: '' }); assert.equal(g(m, 'listMenages').plan.logements[0].code, '');
  const n = g(m, 'addLogement', { nom: 'Loft', code: '=1+1' }).id; assert.equal(m.lignes('Logements').find(l => l.ID === n)["Code d'accès"], "'=1+1");
});
test('code d’accès : nombre saisi à la main dans le classeur, colonne absente', () => {
  const m = un(); g(m, 'setLogement', { id: 'L-001', code: '1' }); const c = m.f.Logements.v[0].indexOf("Code d'accès"); m.f.Logements.v[1][c] = 4821; assert.equal(g(m, 'listMenages').plan.logements[0].code, '4821');
});
