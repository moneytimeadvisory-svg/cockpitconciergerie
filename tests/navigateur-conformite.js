// Parcours de la conformité dans un Chrome séparé, profil temporaire : node tests/navigateur-conformite.js [dossier des captures]
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const DOS = process.argv[2] || os.tmpdir(), U = 'http://localhost:8124/', CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const W = ms => new Promise(r => setTimeout(r, ms)), enfants = [], erreurs = [];
let echecs = 0; const ok = (n, x, d) => { if (!x) echecs++; console.log((x ? 'OK    ' : 'ÉCHEC ') + n + (x || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
const lancer = (c, a, env) => enfants.push(spawn(c, a, { stdio: 'ignore', env: { ...process.env, ...env } }));
async function attendre(f, n = 60) { for (let i = 0; i < n; i++) { try { const x = await f(); if (x) return x; } catch (e) {} await W(250); } throw new Error('délai dépassé'); }
(async () => {
  lancer(process.execPath, [path.join(__dirname, 'serveur-local.js')], { PORT: '8124' }); await attendre(() => fetch(U).then(r => r.ok));
  lancer(CHROME, ['--headless=new', '--remote-debugging-port=9379', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-essai-')), '--no-first-run', 'about:blank']);
  const v = await attendre(() => fetch('http://127.0.0.1:9379/json/version').then(r => r.json())), ws = new WebSocket(v.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let n = 0, page; const att = {};
  ws.onmessage = e => { const d = JSON.parse(e.data); if (d.id) return att[d.id](d); if (d.method === 'Runtime.exceptionThrown') erreurs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  const cdp = (method, params = {}) => new Promise((r, k) => { const id = ++n; att[id] = d => d.error ? k(new Error(method + ' ' + d.error.message)) : r(d.result); ws.send(JSON.stringify({ id, method, params, sessionId: page })); });
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' }); page = (await cdp('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  const js = async x => { const r = await cdp('Runtime.evaluate', { expression: '(async()=>{' + x + '})()', awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const photo = async nom => fs.writeFileSync(path.join(DOS, nom + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const texte = q => js(`return $('${q}').innerText`), bas = q => js(`$('${q}').scrollIntoView({block:'center'})`), val = (i, x) => js(`const e=$('#${i}');e.value=${JSON.stringify(x)};e.dispatchEvent(new Event('change'))`);
  const large = () => js(`const s=$('#sheet');return document.documentElement.scrollWidth<=375&&(!s||s.scrollWidth<=375)`), jour = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);

  await cdp('Page.navigate', { url: U }); await W(1500); await js(`return server('demanderLien','gerant@exemple.fr')`);
  await js(`location.hash=${JSON.stringify((await (await fetch(U + 'dernier-mail')).json()).body.match(/#\S+/)[0])}`); await W(400); await js(`$('#lbtn').click()`); await attendre(() => js(`return !!S.data`));
  await js(`openLogement('L-1')`); ok('à compléter au départ', /Compléter la conformité/.test(await texte('#sheet')));
  await js(`$('#lconf').click()`); await js(`$('#k-ok').click()`); await W(300); ok('saisie vide refusée', await js(`return !!$('#k-ok')&&!confDe('L-1').rempli`));
  for (const [i, x] of [['k-occ', 'Locataire'], ['k-us', 'Résidence principale'], ['k-num', '06088 123456 a1'], ['k-loy', '<b>60</b> € par nuit'], ['k-bail', jour(5)]]) await val(i, x);
  await js(`$('[data-hors]').value=110;$('#sheet').scrollTop=0`); await photo('conf-saisie'); await bas('#k-ok'); await photo('conf-saisie-bas'); ok('saisie sans débordement', await large());
  await js(`$('#k-ok').click()`); await attendre(() => js(`return !!$('.jauge')`)); const fc = await texte('#sheet'); await bas('.jauge'); await photo('conf-fiche');
  ok('jauge, numéro, alertes, texte neutralisé', /\/ 120 jours/.test(fc) && /06088123456A1/.test(fc) && /Accord écrit manquant/.test(fc) && /Fin du bail proche/.test(fc) && fc.includes('<b>60</b>') && await large(), fc);
  await js(`$('#lconf').click()`); ok('valeurs relues à la modification', JSON.stringify(await js(`return ['k-occ','k-num','k-pl','k-bail'].map(i=>$('#'+i).value).concat($('[data-hors]').value)`)) === JSON.stringify(['Locataire', '06088123456A1', '120', jour(5), '110']));
  await js(`finFeuille();S.tab='Alertes';render()`); await W(300); ok('alertes en clair', /Accord écrit manquant\s+Studio Promenade/.test(await texte('body'))); await photo('conf-alertes');
  await js(`S.tab='Logements';render()`); await W(2200); await photo('conf-logements'); ok('logements sans débordement', await large());
  await js(`$('[data-export]').click()`); await attendre(() => js(`return !!$('#x-part')`)); await photo('conf-decompte'); ok('décompte affiché', /Studio Promenade/.test(await texte('#sheet')) && await large());
  const csv = await js(`return csvDecompte((await server('api',S.token,{action:'exportConformite',payload:{annee:+S.data.today.slice(0,4)}})).data)`), piege = await js(`return csvDecompte({annee:2027,logements:[{nom:'=1+1;"x"',adresse:'',numero:'',usage:'',hors:0,total:0,sejours:[]}]})`);
  ok('fichier : numéro, total, formules neutralisées', /"06088123456A1"/.test(csv) && /"Hors application";"110"/.test(csv) && /"TOTAL"/.test(csv) && piege.includes(`"'=1+1;""x"""`), csv.slice(0, 400));
  await js(`finFeuille();delete S.data.conformite;render();openLogement('L-1')`); ok('ancienne liste gardée sur le téléphone : pas d’erreur', !/Conformité/.test(await texte('#sheet')));
  ok('aucune erreur dans la page', !erreurs.length, erreurs); ws.close();
})().catch(e => { echecs++; console.log('ARRÊT', e.message); }).finally(() => { enfants.forEach(e => e.kill()); console.log(echecs ? echecs + ' échec(s)' : 'Tout est bon'); setTimeout(() => process.exit(echecs ? 1 : 0), 300); });
