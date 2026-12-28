// Connexion par lien : un lien à usage unique ouvre l'accès d'un appareil, qui reste connecté.
const test = require('node:test'), assert = require('node:assert/strict');
const { monter } = require('./faux-google.js');
const MAIL = 'gerant@exemple.fr';
const un = () => monter({ logements: [{ id: 'L-001' }] });
const g = (m, a, p) => m.appel('U-1', a, p);
const jeton = lien => { const x = /#e=([0-9a-f]{64})$/.exec(lien); assert.ok(x, lien); return x[1]; };
const poste = (m, fn, ...args) => m.poste({ fn, args });
const demande = (m, mail = MAIL) => poste(m, 'demanderLien', mail);
const recu = m => jeton(/https:\/\/\S+/.exec(m.etat.mails.at(-1).body)[0]);
const lire = (m, t) => poste(m, 'api', t, { action: 'listMenages' });

test('gérant : e-mail, lien, connecté ; toujours connecté trois semaines après', () => {
  const m = un(); assert.equal(demande(m).ok, true); assert.equal(m.etat.mails[0].to, MAIL);
  const r = poste(m, 'entrer', recu(m), 'iPhone'); assert.equal(r.me.role, 'Gestion'); assert.equal(lire(m, r.token).ok, true);
  m.avancer(21 * 24); assert.equal(lire(m, r.token).ok, true); m.avancer(21 * 24); assert.equal(lire(m, r.token).ok, true);
});
test('30 jours sans utilisation : déconnecté', () => {
  const m = un(); demande(m); const r = poste(m, 'entrer', recu(m)); m.avancer(31 * 24); assert.equal(lire(m, r.token).session, true);
});
test('un lien ne sert qu’une fois, et un nouveau lien annule le précédent', () => {
  const m = un(); demande(m); const a = recu(m); assert.equal(poste(m, 'entrer', a).ok, true); assert.equal(poste(m, 'entrer', a).ok, false);
  m.avancer(1); demande(m); const b = recu(m); m.avancer(0.1); demande(m); assert.equal(poste(m, 'entrer', b).ok, false); assert.equal(poste(m, 'entrer', recu(m)).ok, true);
});
test('lien reçu par e-mail : expire après 15 minutes ; lien d’équipe : après 48 heures', () => {
  const m = un(); demande(m); const a = recu(m); m.avancer(0.3); assert.equal(poste(m, 'entrer', a).ok, false);
  const t = jeton(g(m, 'addPersonne', { nom: 'Nadia', role: 'Ménage' }).lien); m.avancer(47); assert.equal(poste(m, 'entrer', t).ok, true);
  const u = jeton(g(m, 'addPersonne', { nom: 'Marc', role: 'Ménage' }).lien); m.avancer(49); assert.equal(poste(m, 'entrer', u).ok, false);
});
test('e-mail inconnu : même réponse, aucun envoi ; demandes répétées limitées', () => {
  const m = un(); assert.deepEqual(demande(m, 'inconnu@exemple.fr'), demande(m)); assert.equal(m.etat.mails.length, 1);
  let refus = 0; for (let i = 0; i < 9; i++) { m.avancer(0.03); if (!demande(m).ok) refus++; } assert.ok(m.etat.mails.length <= 5); assert.ok(refus > 0);
  for (const x of ['', null, {}, [MAIL], MAIL + ',autre@x.fr']) demande(m, x); assert.ok(m.etat.mails.every(x => x.to === MAIL));
});
test('jetons : jamais en clair dans le classeur ; un lien ne vaut pas un appareil, ni l’inverse', () => {
  const m = un(); demande(m); const l = recu(m); assert.equal(lire(m, l).session, true); const r = poste(m, 'entrer', l); assert.equal(poste(m, 'entrer', r.token).ok, false);
  const tout = JSON.stringify(Object.values(m.f).map(x => x.v)); assert.ok(!tout.includes(l) && !tout.includes(r.token));
  const e = m.lignes('Acces').map(x => x.Empreinte); for (const x of e.concat('utilisé', '', null, {}, 'x')) { assert.equal(lire(m, x).session, true); assert.equal(poste(m, 'entrer', x).ok, false); }
});
test('ancien code : la connexion par code n’existe plus', () => { const m = un(); assert.equal(poste(m, 'login', 'U-1').error, 'Fonction inconnue'); });
test('retrait d’accès : appareils et liens coupés tout de suite, et pas ranimés par un nouvel accès', () => {
  const m = un(), p = g(m, 'addPersonne', { nom: 'Nadia', role: 'Ménage' }), r = poste(m, 'entrer', jeton(p.lien)), attente = jeton(g(m, 'nouveauLien', { id: p.id }).lien);
  assert.equal(poste(m, 'api', r.token, { action: 'myMenages' }).ok, true); g(m, 'revokePersonne', { id: p.id });
  assert.equal(poste(m, 'api', r.token, { action: 'myMenages' }).session, true); assert.equal(poste(m, 'entrer', attente).ok, false);
  const n = jeton(g(m, 'nouveauLien', { id: p.id }).lien); assert.equal(poste(m, 'api', r.token, { action: 'myMenages' }).session, true); assert.equal(poste(m, 'entrer', n).ok, true);
});
test('téléphone perdu : déconnecter coupe les autres appareils, pas celui en main', () => {
  const m = un(); demande(m); const a = poste(m, 'entrer', recu(m), 'iPhone'), b = poste(m, 'entrer', jeton(g(m, 'nouveauLien', { id: 'U-1' }).lien), 'Ordinateur');
  const moi = lire(m, a.token).data.personnes.find(x => x.id === 'U-1'); assert.ok(moi.appareils.some(x => x.nom === 'Ordinateur'));
  assert.equal(poste(m, 'api', a.token, { action: 'deconnecter', opId: 'o1', payload: { id: 'U-1' } }).ok, true);
  assert.equal(lire(m, b.token).session, true); assert.equal(lire(m, a.token).ok, true);
});
test('quitter : l’appareil est déconnecté côté serveur aussi', () => { const m = un(); demande(m); const r = poste(m, 'entrer', recu(m)); poste(m, 'quitter', r.token); assert.equal(lire(m, r.token).session, true); });
test('un agent ne crée aucun lien ; un gérant n’en crée pas pour un autre gérant', () => {
  const m = un(); m.f.Codes.appendRow(['U-9', 'Autre', 'Gestion', '', 'Oui', '', '', '']);
  for (const a of ['nouveauLien', 'deconnecter']) { assert.throws(() => m.appel('U-2', a, { id: 'U-1' }), /Accès refusé/); assert.throws(() => m.appel('U-2', a, { id: 'U-2' }), /Accès refusé/); assert.throws(() => g(m, a, { id: 'U-9' })); }
});
test('l’adresse e-mail de secours ne se change pas depuis l’application', () => { const m = un(); try { g(m, 'setPersonne', { id: 'U-2', nom: 'A', email: 'pirate@x.fr' }); } catch (e) {} assert.ok(!JSON.stringify(m.f.Codes.v).includes('pirate')); });
test('adresse directe du script : aucune page Google, donc aucune fonction interne appelable par un visiteur', () => {
  const m = un(); assert.equal(m.ctx.doGet().type, 'texte');
  for (const f of ['addManualReservation', 'updateReservation', 'cancelReservation', 'authenticate']) assert.equal(typeof m.ctx[f], 'undefined', f);
});
