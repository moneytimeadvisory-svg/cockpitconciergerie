// Parcours réel dans un Chrome séparé, profil vide et temporaire : hors réseau, reprise, notifications.
// node tests/navigateur.js [dossier des captures]. Envoie une vraie notification vide à Google pour vérifier la signature.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const DOS = process.argv[2] || os.tmpdir(), U = 'http://localhost:8123/', CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const W = ms => new Promise(r => setTimeout(r, ms)), enfants = [];
let echecs = 0; const ok = (n, x, d) => { if (!x) echecs++; console.log((x ? 'OK    ' : 'ÉCHEC ') + n + (x || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
const lancer = (c, a) => { const e = spawn(c, a, { stdio: 'ignore' }); enfants.push(e); return e; };
async function attendre(f, n = 60) { for (let i = 0; i < n; i++) { try { const x = await f(); if (x) return x; } catch (e) {} await W(250); } throw new Error('délai dépassé'); }
const serveur = () => lancer(process.execPath, [path.join(__dirname, 'serveur-local.js')]);
(async () => {
  let srv = serveur(); await attendre(() => fetch(U).then(r => r.ok));
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-essai-'));
  lancer(CHROME, ['--headless=new', '--remote-debugging-port=9377', '--user-data-dir=' + profil, '--no-first-run', '--window-size=600,1000', 'about:blank']);
  const v = await attendre(() => fetch('http://127.0.0.1:9377/json/version').then(r => r.json()));
  const ws = new WebSocket(v.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let n = 0; const att = {}, erreurs = []; let page, reg = null;
  ws.onmessage = e => { const d = JSON.parse(e.data); if (d.id) { att[d.id](d); return; }
    if (d.method === 'ServiceWorker.workerRegistrationUpdated') d.params.registrations.forEach(x => { if (!x.isDeleted) reg = x.registrationId; });
    if (d.method === 'ServiceWorker.workerErrorReported') erreurs.push(d.params.errorMessage.errorMessage);
    if (d.method === 'Runtime.exceptionThrown') erreurs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  const cdp = (method, params = {}, sessionId) => new Promise((r, k) => { const id = ++n; att[id] = d => d.error ? k(new Error(method + ' ' + d.error.message)) : r(d.result); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' }); page = (await cdp('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  for (const m of ['Page.enable', 'Runtime.enable', 'Network.enable', 'ServiceWorker.enable']) await cdp(m, {}, page);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }, page);
  const js = async x => { const r = await cdp('Runtime.evaluate', { expression: '(async()=>{' + x + '})()', awaitPromise: true, returnByValue: true, userGesture: true }, page); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const aller = async (u, ms = 1500) => { await cdp('Page.navigate', { url: u }, page); await W(ms); };
  const photo = async nom => fs.writeFileSync(path.join(DOS, nom + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' }, page)).data, 'base64'));
  const entrer = async lien => { await js(`location.hash=${JSON.stringify(lien.split('#')[1])}`); await W(400); await js(`$('#lbtn').click()`); await W(1200); };
  const api = (action, payload = {}) => js(`return server('api',S.token,{opId:uuid(),action:${JSON.stringify(action)},payload:${JSON.stringify(payload)}})`);

  await aller(U); ok('service actif et page gardée', await js(`await navigator.serviceWorker.ready;return !!(await caches.match('./'))`));
  await js(`return server('demanderLien','gerant@exemple.fr')`); await entrer((await (await fetch(U + 'dernier-mail')).json()).body.match(/http\S+/)[0]);
  ok('gérant connecté', await js(`return S.me&&S.me.role`) === 'Gestion');
  const men = await js(`return S.data.menages.filter(m=>m.statut==='À affecter').map(m=>m.id)`);
  await photo('gestion'); ok('en-tête sans débordement', await js(`return document.documentElement.scrollWidth<=375`));
  await cdp('Browser.grantPermissions', { origin: U.slice(0, -1), permissions: ['notifications', 'backgroundSync'] }).catch(() => cdp('Browser.grantPermissions', { origin: U.slice(0, -1), permissions: ['notifications'] }));
  await js(`$('#cloche').click()`); await W(800); await photo('notifs-activer'); ok('bouton d’activation prêt', await js(`return !$('#n-go').disabled`));
  await js(`$('#n-go').click()`); await attendre(() => js(`return DB.get('abo')`), 80).catch(() => 0); await W(500);
  const abo = await js(`return DB.get('abo')`);
  if (!abo) {      // Google limite les inscriptions répétées de profils neufs : le reste se contrôle quand même
    console.log('NON VÉRIFIÉ  abonnement réel : pas de réponse de Google en 20 s · bouton : ' + await js(`return ($('#n-go')||{}).textContent+' · autorisation '+Notification.permission`));
    await api('abonner', { adresse: 'https://fcm.googleapis.com/fcm/send/essai', essai: true });
  } else {
    ok('abonnement réel', /^https:\/\/fcm\.googleapis\.com\//.test(abo));
    const p = await (await fetch(U + 'dernier-push')).json(); ok('envoi préparé, vide', p.u === abo && p.o.payload === '');
    const codes = []; for (let i = 0; i < 7 && !codes.includes(201); i++) { if (i) await W(2000); codes.push((await fetch(p.u, { method: 'POST', headers: p.o.headers, body: '' })).status); }
    console.log('INFO  réponses de Google, toutes les 2 s : ' + codes.join(', ')); ok('Google accepte la signature', codes.at(-1) === 201);
    const affichees = () => js(`const g=await navigator.serviceWorker.ready;return (await g.getNotifications()).map(x=>x.title+' | '+x.body)`);
    const vraie = await attendre(async () => (await affichees()).length, 20).catch(() => 0), attendu = 'Notifications activées | Vous serez prévenu ici.';
    console.log('INFO  livraison par Google en moins de 5 s : ' + (vraie ? 'oui' : 'non')); if (vraie) ok('texte lu après la livraison réelle', (await affichees()).includes(attendu), await affichees());
  }
  {
    const affichees = () => js(`const g=await navigator.serviceWorker.ready;return (await g.getNotifications()).map(x=>x.title+' | '+x.body)`), attendu = 'Notifications activées | Vous serez prévenu ici.';
    // Même réveil déclenché dans le service, pour un contrôle qui ne dépend pas de Google.
    const t = await attendre(async () => { await js(`return fetch('manifest.webmanifest').then(r=>r.ok)`); return (await cdp('Target.getTargets')).targetInfos.find(x => x.type === 'service_worker'); });
    const sw = (await cdp('Target.attachToTarget', { targetId: t.targetId, flatten: true })).sessionId;
    const x = await cdp('Runtime.evaluate', { expression: `prevenir().then(()=>'fait',e=>'erreur '+e)`, awaitPromise: true, returnByValue: true }, sw);
    const l = await affichees(); ok('réveil : bon texte, une seule fois', x.result.value === 'fait' && l.length === 1 && l[0] === attendu, [x.result.value, l]);
  }
  if (abo) {
    await js(`await server('api',S.token,{opId:uuid(),action:'desabonner',payload:{}});await reprendreAbonnement()`);
    ok('inscription perdue : réparée toute seule', await js(`return (await server('api',S.token,{action:'clePush',payload:{}})).data.actif&&!!(await DB.get('abo'))&&await DB.get('abo')!==${JSON.stringify(abo)}`));
  }
  for (const id of men.slice(0, 2)) await api('assignMenage', { id, agent: 'U-2' });
  const lien = (await api('nouveauLien', { id: 'U-2' })).data.lien;
  await js(`if($('#sheet'))finFeuille();await quitter()`); await W(600);
  ok('déconnexion : rien de lisible ne reste', JSON.stringify(await js(`return DB.tx('kv','readonly',s=>s.getAllKeys())`)) === '["lastUser"]');
  await entrer(lien); ok('agent connecté, fiches gardées', (await js(`return (await DB.tx('kv','readonly',s=>s.getAllKeys())).filter(k=>k.startsWith('d:')).length`)) === 2); await photo('agent');

  // Vraie coupure : le serveur est arrêté, puis l'application est rouverte.
  srv.kill('SIGUSR2'); await W(200); await aller(U, 2500);
  ok('ouverture sans réseau', await js(`return !!S.me&&S.data.menages.length===2`)); await photo('hors-ligne');
  await js(`document.querySelector('[data-open]').click()`); await W(700); ok('fiche ouverte sans réseau', await js(`return S.detail&&S.detail.points.length===4`)); await photo('fiche-hors-ligne');
  await js(`$('#start').click()`); await W(300); await js(`document.querySelector('[data-pt]').click()`); await W(300);
  await js(`const c=document.createElement('canvas');c.width=c.height=20;const u=c.toDataURL('image/jpeg');await enqueue('addPhoto',{id:S.detail.id,data:u})`);
  await aller(U, 2500); const id = await js(`return S.data.menages[0].id`);
  ok('après réouverture : saisies toujours là', await js(`return S.pending`) === 3, await js(`return S.pending`));
  await js(`document.querySelector('[data-open]').click()`); await W(700);
  ok('fiche reprise où elle en était', await js(`return S.detail.statut==='En cours'&&S.detail.points.filter(p=>p.coche).length===1&&document.querySelectorAll('#phs img').length===1`)); await photo('fiche-reprise');
  await aller('about:blank', 300); srv.kill('SIGUSR2'); await W(300);      // application fermée, le réseau revient
  await cdp('ServiceWorker.dispatchSyncEvent', { origin: U.slice(0, -1), registrationId: reg, tag: 'envoi', lastChance: false }, page); await W(2000);
  await aller(U, 100); const reste = await js(`await DB.open();return (await DB.all()).length`); await W(1500);
  ok('envoi appli fermée, au retour du réseau', reste === 0, reste);
  const f = (await api('menageDetail', { id })).data; ok('le serveur a tout reçu une fois', f.statut === 'En cours' && f.points.filter(x => x.coche).length === 1, f);
  // iPhone dans Safari : pas de notification tant que l'application n'est pas posée sur l'écran d'accueil.
  await cdp('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1' }, page);
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'delete window.PushManager' }, page); await aller(U, 1800);
  await js(`if($('#g-non'))$('#g-non').click()`); await W(300); ok('iPhone : proposition affichée', await js(`return !!$('#n-oui')`)); await photo('iphone-accueil'); await js(`$('#n-oui').click()`); await W(300); await photo('iphone-guide');
  await js(`$('#n-lien').click()`); await W(900); const mien = await js(`return navigator.clipboard.readText().catch(()=>$('#n-txt').value).then(x=>x||$('#n-txt').value)`);
  ok('iPhone : lien pour la nouvelle icône', /#e=[0-9a-f]{64}$/.test(mien || ''), await js(`return $('#n-lien').textContent`));
  ok('aucune erreur dans la page', !erreurs.length, erreurs);
  ws.close(); console.log(echecs ? echecs + ' échec(s)' : 'Tout est bon', '· ménage', id);
})().catch(e => { echecs++; console.log('ARRÊT', e.message); }).finally(() => { enfants.forEach(e => e.kill()); setTimeout(() => process.exit(echecs ? 1 : 0), 300); });
