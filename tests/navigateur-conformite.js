// Parcours de la conformité : node tests/navigateur-conformite.js [dossier des captures]
require('./chrome.js')(8124, async ({ W, attendre, ok, js, photo }) => {
  const texte = q => js(`return $('${q}').innerText`), bas = q => js(`$('${q}').scrollIntoView({block:'center'})`), val = (i, x) => js(`const e=$('#${i}');e.value=${JSON.stringify(x)};e.dispatchEvent(new Event('change'))`);
  const large = () => js(`const s=$('#sheet');return document.documentElement.scrollWidth<=375&&(!s||s.scrollWidth<=375)`), jour = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
  await js(`openLogement('L-1')`); ok('à compléter au départ', /Compléter la conformité/.test(await texte('#sheet')));
  await js(`$('#lconf').click()`); await js(`$('#k-ok').click()`); await W(300); ok('saisie vide refusée', await js(`return !!$('#k-ok')&&!confDe('L-1').rempli`));
  for (const [i, x] of [['k-occ', 'Locataire'], ['k-us', 'Résidence principale'], ['k-num', '06088 123456 a1'], ['k-loy', '<b>60</b> € par nuit'], ['k-bail', jour(5)]]) await val(i, x);
  await js(`$('[data-hors]').value=110;$('#sheet').scrollTop=0`); await photo('conf-saisie'); await bas('#k-ok'); await photo('conf-saisie-bas'); ok('saisie sans débordement', await large());
  await js(`$('#k-ok').click()`); await attendre(() => js(`return !!$('.jauge')`)); const fc = await texte('#sheet'); await bas('.jauge'); await photo('conf-fiche');
  ok('jauge, numéro, alertes, texte neutralisé', /\/ 120 jours/.test(fc) && /06088123456A1/.test(fc) && /Accord écrit manquant/.test(fc) && /Fin du bail proche/.test(fc) && fc.includes('<b>60</b>') && await large(), fc);
  await js(`$('#lconf').click()`); ok('valeurs relues à la modification', JSON.stringify(await js(`return ['k-occ','k-num','k-pl','k-bail'].map(i=>$('#'+i).value).concat($('[data-hors]').value)`)) === JSON.stringify(['Locataire', '06088123456A1', '120', jour(5), '110']));
  await js(`finFeuille();S.tab='Ma journée';render()`); await W(300); ok('alertes en clair', /Accord écrit manquant\s+Studio Promenade/.test(await texte('body'))); await photo('conf-alertes');
  await js(`S.tab='Logements';render()`); await W(2200); await photo('conf-logements'); ok('logements sans débordement', await large());
  await js(`$('[data-export]').click()`); await attendre(() => js(`return !!$('#x-part')`)); await photo('conf-decompte'); ok('décompte affiché', /Studio Promenade/.test(await texte('#sheet')) && await large());
  const csv = await js(`return csvDecompte((await server('api',S.token,{action:'exportConformite',payload:{annee:+S.data.today.slice(0,4)}})).data)`), piege = await js(`return csvDecompte({annee:2027,logements:[{nom:'=1+1;"x"',adresse:'',numero:'',usage:'',hors:0,total:0,sejours:[]}]})`);
  ok('fichier : numéro, total, formules neutralisées', /"06088123456A1"/.test(csv) && /"Hors application";"110"/.test(csv) && /"TOTAL"/.test(csv) && piege.includes(`"'=1+1;""x"""`), csv.slice(0, 400));
  await js(`finFeuille();delete S.data.conformite;render();openLogement('L-1')`); ok('ancienne liste gardée sur le téléphone : pas d’erreur', !/Conformité/.test(await texte('#sheet')));
});
