const test = require('node:test'), assert = require('node:assert/strict');
const { monter, ical } = require('./faux-google.js');
const A = 'https://www.airbnb.fr/calendar/ical/1.ics?s=x', B = 'https://ical.booking.com/v1/export?t=y';
const deux = () => monter({ logements: [{ id: 'L-1', liens: A + '\n' + B }] });
const actives = m => m.lignes('Reservations').filter(r => r.Statut === 'Active');
const menagesVivants = m => m.lignes('Menages').filter(x => x.Statut !== 'Annulé');
const FERME = 'CLOSED - Not available';

test('deux liens : les réservations des deux plateformes sont importées', () => {
  const m = deux(); m.etat.flux = { [A]: ical(['a1', '2027-02-01', '2027-02-04']), [B]: ical(['b1', '2027-02-10', '2027-02-12', FERME]) };
  m.sync(); m.sync();
  assert.deepEqual(actives(m).map(r => r.Canal).sort(), ['Airbnb', 'Booking']);
  assert.equal(menagesVivants(m).length, 2);
});
test('deux liens : une vraie double réservation déclenche l’alerte', () => {
  const m = deux(); m.etat.flux = { [A]: ical(['a1', '2027-02-01', '2027-02-05']), [B]: ical(['b1', '2027-02-04', '2027-02-08', FERME]) };
  m.sync();
  assert.equal(m.appel('U-1', 'listMenages').alertes.overlaps.length, 1);
});
test('deux liens : une plateforme en panne n’annule rien et n’empêche pas l’autre', () => {
  const m = deux(); m.etat.flux = { [A]: ical(['a1', '2027-02-01', '2027-02-04']), [B]: ical(['b1', '2027-02-10', '2027-02-12', FERME]) }; m.sync();
  m.etat.flux[B] = new Error('panne'); m.etat.flux[A] = ical(['a1', '2027-02-01', '2027-02-04'], ['a2', '2027-03-01', '2027-03-04']);
  m.avancer(13); m.sync();
  assert.equal(actives(m).length, 3);
  const s = m.appel('U-1', 'listMenages').alertes.staleSyncs;
  assert.equal(s.length, 1); assert.equal(s[0].canal, 'Booking'); assert.equal(s[0].heures, 13);
});
test('blocage importé en retour par Airbnb : ni alerte, ni second ménage', () => {
  const m = deux(); m.etat.flux = { [B]: ical(['b1', '2027-02-10', '2027-02-12', FERME]), [A]: ical(['a9', '2027-02-10', '2027-02-12', 'Airbnb (Not available)']) };
  m.sync(); const d = m.appel('U-1', 'listMenages');
  assert.equal(d.alertes.overlaps.length, 0); assert.equal(menagesVivants(m).length, 1);
});
test('mêmes dates sur deux plateformes : un seul ménage, signalé « à vérifier »', () => {
  const m = deux(); m.etat.flux = { [A]: ical(['a1', '2027-02-10', '2027-02-12']), [B]: ical(['b1', '2027-02-10', '2027-02-12', FERME]) };
  m.sync(); const d = m.appel('U-1', 'listMenages');
  assert.equal(d.alertes.overlaps.length, 0); assert.equal(d.alertes.doublons.length, 1);
  assert.equal(menagesVivants(m).length, 1); assert.equal(d.plan.resas.length, 1);
  m.etat.flux[A] = ical(['a2', '2027-04-01', '2027-04-02']); m.sync();   // l'une disparaît : le départ restant garde un ménage
  assert.ok(menagesVivants(m).some(x => x['ID réservation'] === actives(m).find(r => r.Canal === 'Booking').ID));
});
test('au-delà de 200 réservations, l’agent voit encore ses ménages', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }] }), evts = [];
  for (let i = 0; i < 230; i++) { const j = n => new Date(Date.UTC(2027, 0, 12 + n)).toISOString().slice(0, 10); evts.push(['u' + i, j(i * 2), j(i * 2 + 1)]); }
  m.etat.flux[A] = ical(...evts); m.sync();
  const dernier = m.lignes('Menages').at(-1); m.appel('U-1', 'assignMenage', { id: dernier.ID, agent: 'U-2' });
  const vus = m.appel('U-2', 'myMenages').menages;
  assert.equal(vus.length, 1); assert.equal(vus[0].date, evts[229][2]); assert.match(vus[0].jour, /di$|dimanche/);
  assert.ok(!Object.values(m.f.Reservations.formules).concat(Object.values(m.f.Menages.formules)).some(x => x.includes('$200')));
});
test('calendrier vide : rien n’est annulé tout de suite, une alerte apparaît', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }] }); m.etat.flux[A] = ical(['a1', '2027-02-01', '2027-02-04']); m.sync();
  m.etat.flux[A] = ical(); m.avancer(1); m.sync();
  assert.equal(actives(m).length, 1); assert.equal(menagesVivants(m).length, 1);
  assert.equal(m.appel('U-1', 'listMenages').alertes.staleSyncs[0].etat, 'vide');
});
test('calendrier vide depuis 24 h : l’annulation est réelle', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }] }); m.etat.flux[A] = ical(['a1', '2027-02-01', '2027-02-04']); m.sync();
  m.etat.flux[A] = ical(); m.sync(); m.avancer(25); m.sync();
  assert.equal(actives(m).length, 0); assert.equal(m.appel('U-1', 'listMenages').alertes.staleSyncs.length, 0);
});
test('calendrier vide puis rétabli : le délai repart de zéro', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }] }), plein = ical(['a1', '2027-02-01', '2027-02-04']);
  m.etat.flux[A] = plein; m.sync(); m.etat.flux[A] = ical(); m.sync(); m.etat.flux[A] = plein; m.avancer(20); m.sync();
  m.etat.flux[A] = ical(); m.avancer(10); m.sync(); assert.equal(actives(m).length, 1);
});
test('calendrier coupé en route : traité comme une panne', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }] }); m.etat.flux[A] = ical(['a1', '2027-02-01', '2027-02-04'], ['a2', '2027-03-01', '2027-03-04']); m.sync();
  m.etat.flux[A] = m.etat.flux[A].split('BEGIN:VEVENT').slice(0, 2).join('BEGIN:VEVENT'); m.sync();
  assert.equal(actives(m).length, 2);
});
test('lien jamais lu : alerte dès le départ', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }] }); m.sync();
  const s = m.appel('U-1', 'listMenages').alertes.staleSyncs; assert.equal(s.length, 1); assert.equal(s[0].etat, 'jamais');
});
test('annulation simple, retour, et changement de dates', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }] }), a2 = ['a2', '2027-03-01', '2027-03-04'];
  m.etat.flux[A] = ical(['a1', '2027-02-01', '2027-02-04'], a2); m.sync();
  m.etat.flux[A] = ical(a2); m.sync(); assert.equal(actives(m).length, 1); assert.equal(menagesVivants(m).length, 1);
  m.etat.flux[A] = ical(['a1', '2027-02-01', '2027-02-06'], a2); m.sync();
  assert.equal(actives(m).length, 2); assert.equal(menagesVivants(m).length, 2);
  assert.ok(m.appel('U-1', 'listMenages').menages.some(x => x.date === '2027-02-06'));
});
test('ménage annulé à la main : la synchro ne le recrée pas', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }] }); m.etat.flux[A] = ical(['a1', '2027-02-01', '2027-02-04']); m.sync();
  m.f.Menages.v[1][6] = 'Annulé'; m.sync(); assert.equal(menagesVivants(m).length, 0); assert.equal(m.lignes('Menages').length, 1);
});
test('réservations d’avant la mise à jour : reprises sans doublon, et lien remplacé', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }] });
  m.f.Reservations.appendRow(['R-001', 'L-1', new Date(2027, 1, 1), new Date(2027, 1, 4), 'Airbnb', '', '', 'iCal', '', '', 'a1', 'Active']);
  m.f.Menages.appendRow(['M-001', 'L-1', 'R-001', '#N/A', '', 'U-2', 'Affecté', 'Liste standard', 0]);
  m.etat.flux[A] = ical(['a1', '2027-02-01', '2027-02-04']); m.sync();
  assert.equal(m.lignes('Reservations').length, 1); assert.equal(m.lignes('Menages').length, 1);
  const A2 = A + '2'; m.f.Logements.v[1][6] = A2; m.etat.flux[A2] = ical(['a1', '2027-02-01', '2027-02-04']); m.sync();
  assert.equal(m.lignes('Reservations').length, 1);
});
test('un logement en erreur ne bloque pas les suivants', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }, { id: 'L-2', liens: B }] });
  m.etat.flux = { [B]: ical(['b1', '2027-02-10', '2027-02-12', FERME]) }; m.sync(); assert.equal(actives(m).length, 1);
});
test('saisie manuelle et blocage du propriétaire : le conflit reste signalé', () => {
  const m = monter({ logements: [{ id: 'L-1', liens: A }] }); m.etat.flux[A] = ical(['a1', '2027-02-01', '2027-02-04']); m.sync();
  const r = m.ctx.addManualReservation_('U-1', { logement: 'L-1', arrivee: '2027-02-03', depart: '2027-02-08', canal: 'Blocage' });
  assert.ok(r.chevauchement);
});
