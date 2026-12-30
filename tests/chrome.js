// Chrome séparé, profil temporaire, format téléphone : outils communs aux parcours conformité et guide.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const DOS = process.argv[2] || os.tmpdir(), CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', W = ms => new Promise(r => setTimeout(r, ms));
async function attendre(f, n = 60) { for (let i = 0; i < n; i++) { try { const x = await f(); if (x) return x; } catch (e) {} await W(250); } throw new Error('délai dépassé'); }
module.exports = async function parcours(port, suite) {
  const U = 'http://localhost:' + port + '/', dbg = port + 1000, enfants = [], erreurs = []; let echecs = 0;
  const ok = (n, x, d) => { if (!x) echecs++; console.log((x ? 'OK    ' : 'ÉCHEC ') + n + (x || d === undefined ? '' : ' : ' + JSON.stringify(d))); };
  const lancer = (c, a, env) => enfants.push(spawn(c, a, { stdio: 'ignore', env: { ...process.env, ...env } }));
  try {
    lancer(process.execPath, [path.join(__dirname, 'serveur-local.js')], { PORT: String(port) }); await attendre(() => fetch(U).then(r => r.ok));
    lancer(CHROME, ['--headless=new', ...(process.env.CHROME ? ['--no-sandbox'] : []), '--remote-debugging-port=' + dbg, '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-essai-')), '--no-first-run', 'about:blank']);
    const v = await attendre(() => fetch('http://127.0.0.1:' + dbg + '/json/version').then(r => r.json())), ws = new WebSocket(v.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let n = 0, page; const att = {};
    ws.onmessage = e => { const d = JSON.parse(e.data); if (d.id) return att[d.id](d); if (d.method === 'Runtime.exceptionThrown') erreurs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
    const cdp = (method, params = {}) => new Promise((r, k) => { const id = ++n; att[id] = d => d.error ? k(new Error(method + ' ' + d.error.message)) : r(d.result); ws.send(JSON.stringify({ id, method, params, sessionId: page })); });
    const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' }); page = (await cdp('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    const js = async x => { const r = await cdp('Runtime.evaluate', { expression: '(async()=>{' + x + '})()', awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const photo = async nom => fs.writeFileSync(path.join(DOS, nom + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    const toucher = async q => { const p = await js(`const r=$(${JSON.stringify(q)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]`); for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount: 1 }); await W(150); };
    const entrer = async lien => { await js(`location.hash=${JSON.stringify(lien.match(/#\S+/)[0])}`); await W(400); await js(`$('#lbtn').click()`); await attendre(() => js(`return !!S.data`)); await W(300); };
    await cdp('Page.navigate', { url: U }); await W(1500); await js(`return server('demanderLien','gerant@exemple.fr')`); await entrer((await (await fetch(U + 'dernier-mail')).json()).body);
    await suite({ U, W, attendre, ok, js, photo, toucher, entrer, cdp }); ok('aucune erreur dans la page', !erreurs.length, erreurs); ws.close();
  } catch (e) { echecs++; console.log('ARRÊT', e.message); }
  enfants.forEach(e => e.kill()); console.log(echecs ? echecs + ' échec(s)' : 'Tout est bon'); setTimeout(() => process.exit(echecs ? 1 : 0), 300);
};
