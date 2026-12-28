// Appli complète en local, avec des données fictives : node tests/serveur-local.js puis http://localhost:8123
const http = require('http'), fs = require('fs'), path = require('path'), { monter, ical } = require('./faux-google.js');
const u = n => 'https://' + n, m = monter({ maintenant: new Date().toISOString(), logements: [
  { id: 'L-1', nom: 'Studio Promenade', liens: u('airbnb.fr/1') + '\n' + u('booking.com/1') }, { id: 'L-2', nom: 'T2 Vieux Nice', liens: u('airbnb.fr/2') + ' ' + u('booking.com/2') },
  { id: 'L-3', nom: 'T3 Port', liens: u('airbnb.fr/3') }, { id: 'L-4', nom: 'Villa Les Pins', liens: u('booking.com/4') }] });
const j = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
m.etat.flux = { [u('airbnb.fr/1')]: ical(['a', j(1), j(5)]), [u('booking.com/1')]: ical(['b', j(4), j(8), 'CLOSED - Not available']),
  [u('airbnb.fr/2')]: ical(['c', j(2), j(4)], ['c2', j(6), j(9), 'Airbnb (Not available)']), [u('booking.com/2')]: ical(['d', j(2), j(4), 'CLOSED - Not available'], ['d2', j(6), j(9), 'CLOSED - Not available']),
  [u('booking.com/4')]: ical(['e', j(1), j(3), 'CLOSED - Not available']) };
m.sync(); m.etat.flux[u('booking.com/4')] = ical(); m.sync();
http.createServer((q, r) => {
  if (q.method === 'POST') { let b = ''; q.on('data', x => b += x).on('end', () => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(m.poste(JSON.parse(b)))); }); return; }
  if (q.url === '/dernier-mail') return r.end(JSON.stringify(m.etat.mails.at(-1) || null).replace(/https:[^#]*#/, 'http://localhost:8123/#'));
  if (q.url === '/config.js') return r.end("window.COCKPIT_API='/api';");
  r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(path.join(__dirname, '..', 'index.html')));
}).listen(8123, '127.0.0.1', () => ['U-1', 'U-2'].forEach(p => console.log(p, m.ctx.nouveauLien_(p, 48).replace(/^.*#/, 'http://localhost:8123/#'))));
