// La page n'exécute que ses propres fichiers : aucun code écrit dans le HTML.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
test('règle de sécurité présente, sans script libre', () => {
  const r = /Content-Security-Policy" content="([^"]+)"/.exec(lire('index.html'))[1], s = /script-src ([^;]+)/.exec(r)[1];
  assert.equal(s, "'self'"); assert.match(r, /default-src 'none'/);
});
test('aucun code dans le HTML, ni dans la page ni dans ce que le script fabrique', () => {
  assert.ok(!/<script(?![^>]*src=)/.test(lire('index.html')));
  for (const f of ['index.html', 'app.js']) assert.ok(!/<[^<>]*\son[a-z]+="/.test(lire(f).split('\n').slice(f === 'app.js' ? 1 : 0).join('\n')), f);
});
test('sans réseau : chaque script de la page est gardé sur le téléphone', () => {
  const gardes = /FICHIERS=\[([^\]]+)\]/.exec(lire('sw.js'))[1];
  for (const m of lire('index.html').matchAll(/<script src="([^"]+)"/g)) assert.ok(gardes.includes("'" + m[1] + "'"), m[1]);
});
