// Parcours du guide pas à pas, avec de vrais appuis : node tests/navigateur-guide.js [dossier des captures]
require('./chrome.js')(8125, async ({ W, attendre, ok, js, photo, toucher, entrer, cdp }) => {
  const etat = () => js(`const b=$('#guide'),h=$('#halo');if(!b)return null;const q=b.getBoundingClientRect(),e=cibleGuide(G.l[G.i]),r=e&&e.getBoundingClientRect(),vu=h.style.display!=='none';return {i:G.i,n:G.l.length,titre:b.querySelector('b').textContent,sur:e?e.outerHTML.slice(0,90):'',vu,dedans:q.top>=0&&q.bottom<=innerHeight&&q.left>=0&&q.right<=innerWidth,cible:!!r&&r.width>0&&r.top>=-1&&r.top<innerHeight,couvert:!!r&&r.height<300&&!(q.bottom<=r.top||q.top>=r.bottom)}`);
  const bien = e => e && e.vu && e.dedans && e.cible && !e.couvert, api = (a, p = {}) => js(`return server('api',S.token,{opId:uuid(),action:${JSON.stringify(a)},payload:${JSON.stringify(p)}})`);
  const attendu = { gestion0: 'data-newlog', gestion1: 'data-lopen', gestion4: 'data-assign', gestion5: 'data-lopen' };
  const tour = async (nom, hauteur) => { const n = (await etat()).n; for (let i = 0; i < n; i++) { await W(450); const e = await etat(); ok(`${nom} ${i + 1}/${n} : ${e && e.titre}`, bien(e) && e.i === i && (!attendu[nom + i] || e.sur.includes(attendu[nom + i])), e); if (!hauteur) await photo(nom + '-' + (i + 1)); await toucher('#g-suiv'); } await W(300); ok(nom + ' : guide fermé à la fin', await js(`return !$('#guide')&&!$('#halo')&&!$('#sheet')`)); };

  ok('proposé à la première ouverture', await js(`return !!$('#g-oui')`)); await photo('guide-propose');
  await toucher('#g-oui'); await tour('gestion');
  ok('plus proposé, relançable dans « Plus »', await js(`return !$('#g-oui')`)); await js(`S.tab='Plus';render();$('#g-go').scrollIntoView({block:'center'})`); await photo('guide-revoir');
  await js(`location.reload()`); await attendre(() => js(`return !!S.data`)); await W(400); ok('après réouverture : plus proposé', await js(`return !$('#g-oui')`));
  await js(`S.tab='Plus';render();$('#g-go').click()`); await W(400); await toucher('[data-newlog]'); await W(500);
  ok('vrai bouton touché : la bulle s’efface pendant la saisie', await js(`return !!$('#l-nom')&&$('#guide').style.display==='none'&&$('#halo').style.display==='none'`));
  await toucher('#back'); await W(600); ok('la bulle revient à la même étape', bien(await etat()) && (await etat()).i === 0, await etat());
  await toucher('#g-suiv'); await W(300); await toucher('#g-prec'); await W(400); ok('retour possible', (await etat()).i === 0); await toucher('#g-fin'); ok('arrêt possible', await js(`return !$('#guide')`));

  const lien = (await api('nouveauLien', { id: 'U-2' })).data.lien; await js(`await quitter()`); await W(500); ok('déconnexion : aucun reste du guide', JSON.stringify(await js(`return DB.tx('kv','readonly',s=>s.getAllKeys())`)) === '["lastUser"]');
  await js(`window.__env=[];const v=window.fetch;window.fetch=(u,o)=>{if(o&&o.body)__env.push(o.body);return v(u,o)}`);
  await entrer(lien); ok('agent : proposé', await js(`return !!$('#g-oui')`)); await toucher('#g-oui'); await tour('menage');
  await js(`$('#g-go').click()`); await W(500); await toucher('#g-suiv'); await W(400); await toucher('#g-suiv'); await W(400);
  await toucher('#start'); await W(1100); ok('exercice : « Démarrer » fait avancer', (await etat()).i === 3, await etat());
  await toucher('#sheet .check'); await W(1100); ok('exercice : cocher fait avancer', (await etat()).i === 4 && await js(`return S.detail.points.filter(p=>p.coche).length`) === 1, await etat());
  await toucher('#g-suiv'); await W(400); await toucher('#g-suiv'); await W(400); await toucher('#fin'); await W(300); ok('exercice : confirmation demandée', /Il reste 2 points/.test(await js(`return $('#tiroir').innerText`))); await photo('exercice-reste');
  await toucher('#fin-oui'); await W(900); ok('exercice : « Terminer » passe à la suite', (await etat()).titre === 'Un problème ?' && bien(await etat()), await etat()); await toucher('#g-fin'); await W(300);
  ok('exercice : rien envoyé, rien gardé', await js(`return !__env.some(x=>x.includes('EXERCICE'))&&(await DB.all()).length===0&&!(await DB.tx('kv','readonly',s=>s.getAllKeys())).includes('d:EXERCICE')`));
  await js(`$('#g-go').click()`); await W(400); await toucher('#g-suiv'); await W(500); await toucher('#back'); await W(600); ok('exercice fermé en route : la suite s’affiche', (await etat()).titre === 'Un problème ?', await etat()); await toucher('#g-fin');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: true }); await W(200); await js(`lancerGuide()`); await tour('petit écran, ménage', true);
  await js(`S.me.role='Jardin et entretien';S.data.interventions=[];render();lancerGuide()`); await tour('jardin', true);
  await js(`S.me.role='Gestion'`);
});
