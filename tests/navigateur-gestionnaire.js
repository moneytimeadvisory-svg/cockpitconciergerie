// Parcours du gestionnaire : node tests/navigateur-gestionnaire.js [dossier des captures]
require('./chrome.js')(8126, async ({ W, attendre, ok, js, photo, toucher, entrer }) => {
  const texte = q => js(`return $('${q}').innerText`), large = () => js(`const s=$('#sheet');return document.documentElement.scrollWidth<=375&&(!s||s.scrollWidth<=375)`), onglet = t => js(`S.tab='${t}';render()`);
  await onglet('Personnes'); ok('principal nommé en clair', /Gestionnaire principal/.test(await texte('main')));
  await js(`$('[data-newpers]').click()`); ok('ménage : pas de choix de logements', await js(`return $('#p-logs').classList.contains('hide')&&!$('#p-aide').classList.contains('hide')`));
  await js(`$('#p-nom').value='Karim <b>';const e=$('#p-role');e.value='Gestionnaire';e.dispatchEvent(new Event('change'))`); await photo('gest-ajout');
  ok('choix des logements affiché', await js(`return !$('#p-logs').classList.contains('hide')&&document.querySelectorAll('[data-conf]').length===4`) && await large());
  await js(`$('#p-ok').click()`); await W(200); ok('aucun logement choisi : refusé', await js(`return !!$('#p-ok')&&S.data.personnes.length===2`));
  await js(`document.querySelectorAll('[data-conf]')[0].click();document.querySelectorAll('[data-conf]')[2].click();$('#p-ok').click()`); await attendre(() => js(`return !!$('#c-txt')`)); const lien = await js(`return $('#c-txt').value`);
  await js(`$('#c-ok').click()`); await attendre(() => js(`return S.data.personnes.length===3`)); await W(300); ok('liste : rôle et nombre de logements', /Gestionnaire · 2 logements/.test(await texte('main')), await texte('main')); await photo('gest-liste');
  await js(`[...document.querySelectorAll('[data-popen]')].find(e=>/Karim/.test(e.innerText)).click()`); ok('fiche relue', await js(`return document.querySelectorAll('[data-conf]:checked').length`) === 2);
  await js(`$('#p-tous').click();$('#p-ok').click()`); await attendre(() => js(`return S.view==='list'&&S.data.personnes.some(p=>p.logements==='Tous')`)); await W(300); ok('passage à tous les logements', /tous les logements/.test(await texte('main')));
  await js(`[...document.querySelectorAll('[data-popen]')].find(e=>/Karim/.test(e.innerText)).click()`); await js(`$('#p-tous').click();document.querySelectorAll('[data-conf]')[0].click();document.querySelectorAll('[data-conf]')[2].click();$('#p-ok').click()`); await attendre(() => js(`return S.view==='list'&&S.data.personnes.some(p=>Array.isArray(p.logements)&&p.logements.length===2)`));
  await js(`openLogement('L-1')`); ok('nom du propriétaire sur la fiche', /Propriétaire : M\. Test/.test(await texte('#sheet'))); await js(`$('#ledit').click()`); await js(`$('#l-pro').value='Mme Durand'`); await photo('gest-logement'); ok('fiche logement sans débordement', await large());
  await js(`$('#l-ok').click()`); await attendre(() => js(`return S.pending===0&&S.data.plan.logements[0].proprio==='Mme Durand'`)); ok('propriétaire modifié', true);
  await toucher('#out'); await js(`if($('#out'))$('#out').click()`); await attendre(() => js(`return !S.me`)); await entrer(lien.match(/https?:\S+/)[0]);
  ok('gestionnaire connecté', await js(`return S.me.role`) === 'Gestionnaire'); await attendre(() => js(`return !!S.data.plan`));
  ok('ne reçoit que ses logements', JSON.stringify(await js(`return S.data.plan.logements.map(l=>l.id)`)) === '["L-1","L-3"]' && !/Villa|Vieux Nice/.test(await js(`return JSON.stringify(S.data)`)));
  for (const t of ['Ma journée', 'Calendrier', 'Ménages', 'Logements', 'Interventions', 'Tâches', 'Alertes', 'Personnes']) { await onglet(t); await W(150); const x = await texte('main'); ok('écran ' + t, x.length > 10 && !/Villa|Vieux Nice/.test(x) && await large()); if (['Calendrier', 'Personnes'].includes(t)) await photo('gest-' + t); }
  ok('pas de bouton d’ajout de personne', await js(`return !$('[data-newpers]')`)); await js(`$('[data-popen]').click()`); ok('ses appareils seulement', await js(`return !!$('#p-lien')&&!$('#p-x')&&!$('#p-logs')`)); await js(`finFeuille()`); await W(500);
  await onglet('Logements'); await js(`$('[data-newlog]').click()`); await js(`$('#l-nom').value='Loft Neuf';$('#l-ok').click()`); await attendre(() => js(`return S.data.plan.logements.length===3`)); ok('logement ajouté par lui, visible aussitôt', true); await js(`finFeuille()`); await W(500);
  await js(`lancerGuide()`); await W(300); const n = await js(`return G.l.length`), vus = []; for (let i = 0; i < n; i++) { vus.push(await js(`return $('#guide').innerText+'|'+!!cibleGuide(G.l[G.i])`)); if (!i) await photo('gest-guide'); await js(`$('#g-suiv').click()`); await W(150); }
  ok('guide : 7 étapes, sans « Votre équipe », chacune avec sa cible', n === 7 && !/Votre équipe/.test(vus.join()) && vus.every(v => v.endsWith('true')), vus);
});
