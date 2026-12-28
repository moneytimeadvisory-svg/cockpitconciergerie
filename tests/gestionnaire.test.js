// Gestionnaire : gère les logements qu'on lui confie pour le compte des propriétaires. Rien des autres logements ne doit lui parvenir.
const test = require('node:test'), assert = require('node:assert/strict');
const { monter, ical } = require('./faux-google.js');
const g = (m, a, p) => m.appel('U-1', a, p), PHOTO = 'data:image/jpeg;base64,AAAA', PUSH = 'https://fcm.googleapis.com/fcm/send/';
/** L-A est confié à Karim, L-SECRET non. Chaque logement a réservation, ménage, incident avec photo, tâche et conformité. */
function monde(logements = ['L-A']) {
  const m = monter({ logements: [{ id: 'L-A', nom: 'Studio A' }, { id: 'L-SECRET', nom: 'Villa SECRET' }] }), x = {};
  for (const [k, l, v] of [['a', 'L-A', 'Léa'], ['s', 'L-SECRET', 'Voyageur SECRET']]) {
    const r = g(m, 'addReservation', { logement: l, arrivee: '2027-02-01', depart: '2027-02-04', canal: 'Direct', voyageur: v });
    g(m, 'addReservation', { logement: l, arrivee: '2027-02-03', depart: '2027-02-06', canal: 'Direct', voyageur: v });
    const i = g(m, 'reportIncident', { logement: l, description: 'Fuite ' + v, photo: PHOTO }), t = g(m, 'addTache', { titre: 'Tâche ' + v, logement: l });
    g(m, 'setConformite', { id: l, occupant: 'Locataire', usage: 'Résidence principale', plafond: 5 });
    x[k] = { l, resa: r.id, menage: m.lignes('Menages').find(y => y['ID réservation'] === r.id).ID, inter: i.intervention, tInc: i.tache, tache: t.tache, photo: m.lignes('Interventions').find(y => y.ID === i.intervention)['Photos (ids Drive)'] };
  }
  x.interne = g(m, 'addTache', { titre: 'Interne SECRET' }).tache;
  const p = g(m, 'addPersonne', { nom: 'Karim', role: 'Gestionnaire', logements }); x.k = p.id;
  return { m, x, k: (a, q) => m.appel(p.id, a, q), lien: p.lien };
}
const abonner = (m, id) => m.appel(id, 'abonner', { adresse: PUSH + id });
const notifs = (m, id) => m.lignes('Notifs').filter(n => n['ID personne'] === id).map(n => n.Titre + ' ' + n.Texte);

test('ajout : son lien le connecte avec son rôle', () => {
  const { m, lien } = monde(), r = m.poste({ fn: 'entrer', args: [lien.split('#e=')[1], 'essai'] });
  assert.equal(r.me.role, 'Gestionnaire'); assert.deepEqual(Object.keys(r.me).sort(), ['id', 'nom', 'role']);
});
test('lecture : tout de ses logements, rien des autres', () => {
  const { x, k } = monde(), d = k('listMenages');
  assert.ok(!/SECRET/.test(JSON.stringify(d)), 'fuite : ' + (JSON.stringify(d).match(/.{80}SECRET/) || [])[0]);
  for (const id of [x.s.resa, x.s.menage, x.s.inter, x.s.tache, x.s.tInc]) assert.ok(!JSON.stringify(d).includes('"' + id + '"'), id);
  assert.equal(d.menages.length, 2); assert.equal(d.plan.resas.length, 2); assert.equal(d.alertes.overlaps.length, 1); assert.equal(d.alertes.unassignedMenages.length, 2);
  assert.equal(d.work.interventions.length, 1); assert.equal(d.work.taches.length, 2); assert.equal(d.conformite.length, 1); assert.equal(d.logements.length, 1);
  assert.equal(d.plan.logements[0].proprio, 'M. Test'); assert.deepEqual(d.personnes.map(p => p.id), [x.k]);
});
test('décompte et photos : seulement ses logements', () => {
  const { x, k } = monde(); assert.deepEqual(k('exportConformite', { annee: 2027 }).logements.map(l => l.nom), ['Studio A']);
  assert.throws(() => k('getPhoto', { fileId: x.s.photo }), /Photo inconnue/); assert.throws(() => k('getPhoto', { fileId: x.a.photo }), e => !/Photo inconnue/.test(e.message));
  assert.throws(() => k('menageDetail', { id: x.s.menage }), /refusé/); assert.equal(k('menageDetail', { id: x.a.menage }).id, x.a.menage);
});
const ACTIONS = x => c => ({
  addReservation: { logement: c.l, arrivee: '2027-05-01', depart: '2027-05-04', canal: 'Direct' }, setReservation: { id: c.resa, voyageur: 'Zoé' },
  setLogement: { id: c.l, adresse: 'ici' }, setLiens: { id: c.l, liens: 'https://airbnb.fr/x', mode: 'ajouter' }, setIcal: { id: c.l, actif: false }, setConsignes: { id: c.l, consignes: 'x' },
  setConformite: { id: c.l, occupant: 'Propriétaire', usage: 'Résidence secondaire' }, assignMenage: { id: c.menage, agent: 'U-2' }, assignIntervention: { id: c.inter, agent: 'U-2' },
  setIntervention: { id: c.inter, statut: 'En cours' }, setTache: { id: c.tache, statut: 'En cours' }, addTache: { titre: 't', logement: c.l }, addCommentaire: { tache: c.tache, txt: 'ok' },
  reportIncident: { logement: c.l, description: 'x' }, cancelReservation: { id: c.resa } });
test('écriture : tout marche sur ses logements, tout est refusé ailleurs sans rien changer', () => {
  const { m, x, k } = monde(), etat = () => JSON.stringify(['Logements', 'Reservations', 'Menages', 'Interventions', 'Taches', 'Commentaires', 'Conformite'].map(n => m.lignes(n))), avant = etat();
  const non = ACTIONS()(x.s); for (const a of Object.keys(non)) assert.throws(() => k(a, non[a]), /refusé/, a); assert.equal(etat(), avant);
  const oui = ACTIONS()(x.a); for (const a of Object.keys(oui)) assert.doesNotThrow(() => k(a, oui[a]), a);
});
test('toute action de gestion est couverte par ces essais', () => {
  const { m, x } = monde(), reste = Object.keys(m.ctx.WRITES).filter(a => /GERANTS/.test(m.ctx.WRITES[a].toString())).filter(a => !ACTIONS()(x.a)[a]).sort();
  assert.deepEqual(reste, ['addLogement', 'deconnecter', 'nouveauLien']);
});
test('tâches : pas de déplacement hors de ses logements, tâche interne invisible, la sienne visible', () => {
  const { x, k } = monde(); assert.throws(() => k('setTache', { id: x.a.tache, logement: 'L-SECRET' }), /refusé/); assert.throws(() => k('setTache', { id: x.interne, statut: 'Faite' }), /refusé/);
  const t = k('addTache', { titre: 'Mon rappel' }).tache; assert.ok(k('listMenages').work.taches.some(y => y.id === t));
});
test('tâche d’un autre logement : impossible de la tirer vers le sien', () => {
  const { x, k } = monde(); assert.throws(() => k('setTache', { id: x.s.tache, logement: 'L-A' }), /refusé/);
});
test('photo de ménage, doublons et pannes de calendrier : seulement ses logements', () => {
  const m = monter({ logements: ['L-A', 'L-SECRET'].map(id => ({ id, liens: 'https://airbnb.fr/' + id + ' https://booking.com/' + id })) });
  for (const id of ['L-A', 'L-SECRET']) { m.etat.flux['https://airbnb.fr/' + id] = ical(['a' + id, '2027-02-01', '2027-02-04']); m.etat.flux['https://booking.com/' + id] = ical(['b' + id, '2027-02-01', '2027-02-04', 'CLOSED - Not available']); }
  m.sync(); m.avancer(48); const id = g(m, 'addPersonne', { nom: 'K', role: 'Gestionnaire', logements: ['L-A'] }).id, t = g(m, 'listMenages').alertes, a = m.appel(id, 'listMenages').alertes;
  assert.equal(t.doublons.length, 2); assert.equal(a.doublons.length, 1); assert.equal(t.staleSyncs.length, 4); assert.deepEqual(a.staleSyncs.map(s => s.logement), ['L-A', 'L-A']);
  const mg = m.lignes('Menages').find(y => y['ID logement'] === 'L-SECRET' && y.Statut !== 'Annulé').ID; g(m, 'assignMenage', { id: mg, agent: 'U-2' }); m.appel('U-2', 'startMenage', { id: mg }); m.appel('U-2', 'addPhoto', { id: mg, data: PHOTO });
  assert.throws(() => m.appel(id, 'getPhoto', { fileId: m.lignes('Menages').find(y => y.ID === mg)['Photos (ids Drive)'] }), /Photo inconnue/);
});
test('tâche confiée à un gestionnaire qui n’a pas le logement : refusée', () => {
  const { m, x } = monde(); assert.throws(() => g(m, 'setTache', { id: x.s.tache, responsable: x.k }), /ne gère pas ce logement/); g(m, 'setTache', { id: x.a.tache, responsable: x.k });
});
test('équipe et accès : réservés au gestionnaire principal, sauf ses propres appareils', () => {
  const { m, x, k } = monde();
  for (const [a, p] of [['addPersonne', { nom: 'X', role: 'Ménage' }], ['addPersonne', { nom: 'X', role: 'Gestionnaire', logements: 'Tous' }], ['setPersonne', { id: x.k, logements: 'Tous' }], ['setPersonne', { id: 'U-2', nom: 'X' }],
    ['revokePersonne', { id: 'U-2' }], ['revokePersonne', { id: x.k }], ['nouveauLien', { id: 'U-1' }], ['nouveauLien', { id: 'U-2' }], ['deconnecter', { id: 'U-1' }], ['deconnecter', { id: 'U-2' }]]) assert.throws(() => k(a, p), /refusé/, a + p.id);
  assert.ok(k('nouveauLien', { id: x.k }).lien); k('deconnecter', { id: x.k });
  for (const role of ['Gestion', 'Autre', '']) assert.throws(() => g(m, 'addPersonne', { nom: 'Y', role }));
});
test('logements confiés : choix obligatoire et contrôlé', () => {
  const { m } = monde(); for (const logements of [undefined, [], ['L-9'], 'tous', 'L-A', null, {}]) assert.throws(() => g(m, 'addPersonne', { nom: 'Z', role: 'Gestionnaire', logements }), JSON.stringify(logements));
  assert.ok(!m.lignes('Codes').some(c => c.Nom === 'Z'));
});
test('case vide ou inconnue dans le classeur : aucun logement, jamais tous', () => {
  const { m, x, k } = monde(), h = m.f.Codes.v[0], c = h.indexOf('Logements confiés'), l = m.f.Codes.v.find(r => r[0] === x.k);
  for (const v of ['', 'tout', '*']) { l[c] = v; assert.equal(k('listMenages').logements.length, 0, v); }
  l[c] = ' L-A , L-9'; assert.equal(k('listMenages').logements.length, 1);
});
test('tous les logements : il voit aussi les suivants', () => {
  const { m, k } = monde('Tous'); assert.equal(k('listMenages').logements.length, 2); g(m, 'addLogement', { nom: 'Neuf' }); assert.equal(k('listMenages').logements.length, 3);
  assert.ok(!/Interne/.test(JSON.stringify(k('listMenages'))));
});
test('logement ajouté par lui : confié d’office, le principal est prévenu', () => {
  const { m, x, k } = monde(); abonner(m, 'U-1'); const { id } = k('addLogement', { nom: 'Loft', proprio: 'Mme Neuve' });
  assert.deepEqual(k('listMenages').logements.map(l => l.id), ['L-A', id]); assert.ok(notifs(m, 'U-1').some(n => /Loft/.test(n) && /Karim/.test(n)));
  assert.equal(k('listMenages').plan.logements[1].proprio, 'Mme Neuve'); assert.equal(g(m, 'listMenages').personnes.find(p => p.id === x.k).logements.length, 2);
});
test('propriétaire : même nom, même fiche ; nom vide, plus de propriétaire', () => {
  const { m } = monde(); g(m, 'setLogement', { id: 'L-A', proprio: 'm. test' }); assert.equal(m.lignes('Proprietaires').length, 1);
  g(m, 'setLogement', { id: 'L-A', proprio: 'Autre' }); assert.equal(m.lignes('Proprietaires')[1].ID, 'P-002'); assert.equal(m.lignes('Logements')[1]['ID propriétaire'], 'P-001');
  g(m, 'setLogement', { id: 'L-A', proprio: '' }); assert.equal(g(m, 'listMenages').plan.logements[0].proprio, '');
});
test('changer ses logements : effet immédiat, ses tâches hors périmètre reviennent au principal', () => {
  const { m, x, k } = monde(); g(m, 'setTache', { id: x.a.tache, responsable: x.k }); g(m, 'setPersonne', { id: x.k, logements: ['L-SECRET'] });
  assert.deepEqual(k('listMenages').logements.map(l => l.id), ['L-SECRET']); assert.throws(() => k('setLogement', { id: 'L-A', nom: 'x' }), /refusé/);
  assert.equal(m.lignes('Taches').find(t => t.ID === x.a.tache)['ID responsable'], 'U-1'); assert.equal(m.lignes('Codes').find(c => c['ID personne'] === x.k).Nom, 'Karim');
});
test('retrait : accès coupé tout de suite, ses tâches reviennent au principal', () => {
  const { m, x, k } = monde(); g(m, 'setTache', { id: x.a.tache, responsable: x.k }); const t = m.ctx.creerAcces_(x.k, 'appareil', 720, 'e'); g(m, 'revokePersonne', { id: x.k });
  assert.equal(m.poste({ fn: 'api', args: [t, { action: 'listMenages' }] }).ok, false); assert.throws(() => k('listMenages'));
  assert.equal(m.lignes('Taches').find(y => y.ID === x.a.tache)['ID responsable'], 'U-1');
});
test('notifications : incident, conflit et conformité de ses logements seulement', () => {
  const { m, x } = monde(); abonner(m, 'U-1'); abonner(m, x.k);
  for (const l of ['L-A', 'L-SECRET']) g(m, 'reportIncident', { logement: l, description: 'casse' });
  m.sync(); const n = notifs(m, x.k), tout = notifs(m, 'U-1');
  assert.ok(!/SECRET/.test(n.join())); for (const t of [/Incident/, /chevauchent/, /Plafond/]) { assert.ok(n.some(y => t.test(y)), String(t)); }
  assert.ok(tout.some(y => /chevauchent.*SECRET/.test(y)) && tout.some(y => /Plafond.*SECRET/.test(y)));
});
test('deux gestionnaires ne se voient que s’ils partagent un logement', () => {
  const { m, k } = monde(); g(m, 'addPersonne', { nom: 'Inès', role: 'Gestionnaire', logements: ['L-SECRET'] }); assert.ok(!k('listMenages').work.people.some(p => p.nom === 'Inès'));
  g(m, 'addPersonne', { nom: 'Paul', role: 'Gestionnaire', logements: ['L-A'] }); assert.ok(k('listMenages').work.people.some(p => p.nom === 'Paul'));
});
test('gestionnaire : ne reçoit aucun e-mail et ne peut pas en changer', () => {
  const { m, x, k } = monde(); g(m, 'setPersonne', { id: 'U-2', email: 'agent@exemple.fr' }); g(m, 'setPersonne', { id: x.k, email: 'karim@exemple.fr' });
  assert.ok(!/@exemple/.test(JSON.stringify(k('listMenages')))); for (const id of ['U-1', 'U-2', x.k]) assert.throws(() => k('setPersonne', { id, email: 'z@z.fr' }), /Accès refusé/);
  assert.throws(() => k('setLogement', { id: 'L-SECRET', code: '1' }), /Accès refusé/); k('setLogement', { id: 'L-A', code: '12' });
});
