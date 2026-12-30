// Un texte saisi par quelqu'un reste un texte : le classeur ne doit jamais le calculer comme une formule.
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('crypto');
const { monter, ical } = require('./faux-google.js');
const PIEGES = ['=1+1', '+1+1', '-1+1', '@A1', '  =1+1', '\n=1+1'];
const URL_CAL = 'https://calendrier.exemple/a.ics';
const pret = () => {
  const m = monter({ logements: [{ id: 'L-001', liens: URL_CAL }] });
  m.appel('U-1', 'addReservation', { logement: 'L-001', arrivee: '2027-01-12', depart: '2027-01-14', canal: 'Direct', voyageur: 'X' });
  m.id = m.lignes('Menages')[0].ID; m.appel('U-1', 'assignMenage', { id: m.id, agent: 'U-2' }); m.appel('U-2', 'startMenage', { id: m.id });
  m.jardin = m.appel('U-1', 'addPersonne', { nom: 'Marc', role: 'Jardin et entretien' }).id;
  return m;
};
/** Aucune cellule écrite comme valeur, dans aucun onglet, ne peut être lue comme une formule. */
const propre = (m, quoi) => { for (const [nom, f] of Object.entries(m.f)) f.v.forEach((l, i) => l.forEach((c, j) => {
  if (typeof c === 'string') assert.ok(!/^\s*[=+\-@]/.test(c), `${quoi} : ${nom} ligne ${i + 1}, colonne ${j + 1} : ${c}`); })); };

for (const x of PIEGES) test('saisies de toute l’équipe, avec ' + JSON.stringify(x), () => {
  const m = pret();
  m.appel('U-2', 'saveProgress', { id: m.id, coches: [], linge: x }); propre(m, 'linge manquant');
  m.appel('U-2', 'reportIncident', { logement: 'L-001', description: x }); propre(m, 'incident');
  m.appel('U-1', 'setConsignes', { id: 'L-001', consignes: x, adresse: x }); propre(m, 'consignes');
  const i = m.lignes('Interventions')[0].ID; m.appel('U-1', 'assignIntervention', { id: i, agent: m.jardin });
  m.appel(m.jardin, 'startIntervention', { id: i }); m.appel(m.jardin, 'finishIntervention', { id: i, note: x }); propre(m, 'note de fin');
  m.appel('U-1', 'addTache', { titre: x, details: x, contact: x }); m.appel('U-1', 'addCommentaire', { tache: m.lignes('Taches')[0].ID, txt: x }); propre(m, 'tâche');
  m.appel('U-1', 'setLogement', { id: 'L-001', nom: x, type: x, code: x, proprio: x }); propre(m, 'logement');
});
test('calendrier importé piégé', () => {
  const m = pret(); m.etat.flux[URL_CAL] = ical(['=1+1', '2027-02-01', '2027-02-03', '=1+1']); m.sync(); propre(m, 'calendrier');
  assert.equal(m.lignes('Reservations').length, 2);
});
test('numéro d’opération : lettres, chiffres et tirets seulement', () => {
  const m = pret(), t = m.ctx.creerAcces_('U-2', 'appareil', 720, 'essai'), n = m.lignes('OpsTraitees').length;
  for (const opId of ['=1+1', ' =1', ['=1+1'], { a: 1 }, 12, '', 'x'.repeat(200)]) assert.equal(m.ctx.api_(t, { opId, action: 'desabonner', payload: {} }).ok, false, JSON.stringify(opId));
  assert.equal(m.lignes('OpsTraitees').length, n);
  const bon = crypto.randomUUID(); assert.equal(m.ctx.api_(t, { opId: bon, action: 'desabonner', payload: {} }).ok, true); assert.equal(m.ctx.api_(t, { opId: bon, action: 'desabonner', payload: {} }).dup, true);
});
test('un texte normal n’est pas modifié', () => {
  const m = pret(); m.appel('U-2', 'saveProgress', { id: m.id, coches: [], linge: '2 draps - taille 160 = grand lit' });
  assert.equal(m.lignes('Menages')[0]['Linge manquant'], '2 draps - taille 160 = grand lit');
});
