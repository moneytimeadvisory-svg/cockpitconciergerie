// Connexion par lien : un lien à usage unique ouvre l'accès d'un appareil, qui reste connecté.
const test = require('node:test'), assert = require('node:assert/strict');
const { monter } = require('./faux-google.js');
const MAIL = 'gerant@exemple.fr';
const un = () => monter({ logements: [{ id: 'L-001' }] });
const g = (m, a, p) => m.appel('U-1', a, p);
const jeton = lien => { const x = /#e=([0-9a-f]{64})$/.exec(lien); assert.ok(x, lien); return x[1]; };
const poste = (m, fn, ...args) => m.poste({ fn, args });
const demande = (m, mail = MAIL) => poste(m, 'demanderLien', mail);
/** Oublie une partie de la mémoire courte, comme si une heure était passée. */
const vider = (m, debut) => { for (const k of Object.keys(m.etat.cache)) if (k.startsWith(debut)) delete m.etat.cache[k]; };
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
test('un lien ne sert qu’une fois ; une demande venue de n’importe qui n’annule aucun lien déjà envoyé', () => {
  const m = un(); demande(m); const a = recu(m); assert.equal(poste(m, 'entrer', a).ok, true); assert.equal(poste(m, 'entrer', a).ok, false);
  m.avancer(1); demande(m); const b = recu(m); m.avancer(0.1); demande(m); assert.equal(poste(m, 'entrer', b).ok, true); assert.equal(poste(m, 'entrer', recu(m)).ok, true);
  const p = g(m, 'addPersonne', { nom: 'Nadia', role: 'Ménage', email: 'nadia@exemple.fr' }); demande(m, 'nadia@exemple.fr'); assert.equal(poste(m, 'entrer', jeton(p.lien)).ok, true);
});
test('un lien créé par la gestion remplace le précédent', () => {
  const m = un(), p = g(m, 'addPersonne', { nom: 'Nadia', role: 'Ménage' }), n = g(m, 'nouveauLien', { id: p.id }); assert.equal(poste(m, 'entrer', jeton(p.lien)).ok, false); assert.equal(poste(m, 'entrer', jeton(n.lien)).ok, true);
});
test('demandes de lien : plafond par adresse sur 6 heures et plafond de tout le compte', () => {
  const m = un(); for (let i = 0; i < 40; i++) { if (i % 5 === 0) vider(m, 'd:'); demande(m); } assert.equal(m.etat.mails.length, 8);
  const n = un(); for (let i = 0; i < 30; i++) g(n, 'addPersonne', { nom: 'P' + i, role: 'Ménage', email: 'p' + i + '@exemple.fr' });
  for (let i = 0; i < 30; i++) demande(n, 'p' + i + '@exemple.fr'); assert.equal(n.etat.mails.length, 20);
  assert.deepEqual(demande(n, 'inconnu@exemple.fr'), demande(n, 'p29@exemple.fr'));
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
test('e-mail d’une personne : saisi par le principal, il lui permet de demander son lien', () => {
  const m = un(); g(m, 'setPersonne', { id: 'U-2', email: ' Nadia@Exemple.fr ' }); demande(m, 'nadia@exemple.fr'); assert.equal(m.etat.mails.length, 1);
  assert.equal(poste(m, 'entrer', recu(m), 'x').me.id, 'U-2'); assert.equal(g(m, 'listMenages').personnes.find(p => p.id === 'U-2').email, 'nadia@exemple.fr');
  const { id } = g(m, 'addPersonne', { nom: 'Paul', role: 'Ménage', email: 'paul@exemple.fr' }); demande(m, 'paul@exemple.fr'); assert.equal(poste(m, 'entrer', recu(m), 'x').me.id, id);
});
test('e-mail : jamais celui du principal, ni un doublon, ni une saisie douteuse', () => {
  const m = un(), avant = JSON.stringify(m.f.Codes.v);
  assert.throws(() => g(m, 'setPersonne', { id: 'U-1', email: 'pirate@x.fr' })); for (const email of [MAIL, MAIL.toUpperCase(), 'x', '=a@b.fr', '+a@b.fr', 'a@b.fr,c@d.fr', 'a'.repeat(120) + '@b.fr']) { assert.throws(() => g(m, 'setPersonne', { id: 'U-2', email }), undefined, email); assert.throws(() => g(m, 'addPersonne', { nom: 'Z', role: 'Ménage', email }), undefined, email); }
  assert.throws(() => m.appel('U-2', 'setPersonne', { id: 'U-2', email: 'pirate@x.fr' }), /Accès refusé/); assert.deepEqual(JSON.parse(JSON.stringify(m.f.Codes.v)).map(l => l.slice(0, 8)), JSON.parse(avant).map(l => l.slice(0, 8)));
});
test('e-mail changé ou effacé : un lien déjà parti vers l’ancienne adresse ne marche plus', () => {
  const m = un(); g(m, 'setPersonne', { id: 'U-2', email: 'a@exemple.fr' }); demande(m, 'a@exemple.fr'); const vieux = recu(m);
  g(m, 'setPersonne', { id: 'U-2', email: 'b@exemple.fr' }); assert.equal(poste(m, 'entrer', vieux, 'x').ok, false);
  g(m, 'setPersonne', { id: 'U-2', email: '' }); const n = m.etat.mails.length; demande(m, 'b@exemple.fr'); assert.equal(m.etat.mails.length, n);
});
test('accès redonné : l’e-mail repris entre-temps par une autre personne n’est pas partagé', () => {
  const m = un(); g(m, 'setPersonne', { id: 'U-2', email: 'a@exemple.fr' }); g(m, 'revokePersonne', { id: 'U-2' });
  const { id } = g(m, 'addPersonne', { nom: 'Paul', role: 'Ménage', email: 'a@exemple.fr' }); g(m, 'nouveauLien', { id: 'U-2' }); demande(m, 'a@exemple.fr'); assert.equal(poste(m, 'entrer', recu(m), 'x').me.id, id);
});
test('adresse directe du script : aucune page Google, donc aucune fonction interne appelable par un visiteur', () => {
  const m = un(); assert.equal(m.ctx.doGet().type, 'texte');
  for (const f of ['addManualReservation', 'updateReservation', 'cancelReservation', 'authenticate']) assert.equal(typeof m.ctx[f], 'undefined', f);
});
