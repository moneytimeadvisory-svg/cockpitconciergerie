/* La règle de sécurité de la page interdit tout code écrit dans le HTML : aucun attribut on…="" ici. Les formulaires n'envoient jamais la page. */
document.addEventListener('submit',e=>e.preventDefault());
/* ===== Utilitaires ===== */
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=()=>(crypto.randomUUID?crypto.randomUUID():'op-'+Date.now()+'-'+Math.random().toString(16).slice(2));
const JOURS=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
const fmtDate=d=>{const [y,m,j]=d.split('-');return j+'/'+m};
/* action : bouton « Annuler ». */
function toast(t,ms=2600,action){const e=$('#toast');e.classList.add('hide');e.textContent='';e.append(document.createElement('span'));e.firstChild.textContent=t;if(action){const b=document.createElement('button');b.type='button';b.textContent='Annuler';b.onclick=()=>{e.classList.add('hide');action()};e.append(b)}
  e.offsetWidth;e.classList.remove('hide');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.add('hide'),ms)}
function pill(st){const c={'À affecter':'red','Affecté':'orange','En cours':'orange','Terminé':'green','Ouverte':'red','Planifiée':'orange','Clôturée':'green','À faire':'grey','Faite':'green'}[st]||'grey';return `<span class="pill p-${c}">${esc(st)}</span>`}

/* ===== Dessin : icônes, clés, lignes, fiches et tiroirs ===== */
const IC={jour:'<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>',cal:'<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',men:'<path d="M14 3l-3 9M7 12h8l2 9H4z"/><path d="M9 17v4M13 17v4"/>',cle:'<circle cx="8" cy="8" r="4"/><path d="M11 11l9 9M16 16l2-2"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',add:'<path d="M12 5v14M5 12h14"/>',ret:'<path d="M15 5l-7 7 7 7"/>',suiv:'<path d="M9 5l7 7-7 7"/>',clo:'<path d="M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4"/>',ale:'<path d="M12 4l9 16H3zM12 10v4M12 17v.5"/>',out:'<path d="M14.700 6.300a1 1 0 000 1.400l1.600 1.600a1 1 0 001.400 0l3.770-3.770a6 6 0 01-7.940 7.940l-6.910 6.910a2.120 2.120 0 01-3-3l6.910-6.910a6 6 0 017.940-7.940z"/>',per:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>',tac:'<path d="M4 6l2 2 3-4M4 14l2 2 3-4M13 7h7M13 15h7"/>',pho:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7l2-3h4l2 3"/><circle cx="12" cy="13" r="3.500"/>',aid:'<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 115 .5c0 1.500-2.500 2-2.500 3.500M12 17v.5"/>',arr:'<path d="M4 12h11M11 7l5 5-5 5M20 4v16"/>',dep:'<path d="M20 12H9M13 7l-5 5 5 5M4 4v16"/>',map:'<path d="M12 21c-5-6-7-8-7-11a7 7 0 0114 0c0 3-2 5-7 11z"/><circle cx="12" cy="10" r="2.500"/>',ok:'<path d="M5 13l4 4L19 7"/>',off:'<path d="M14 4h5v16h-5M4 12h10M10 8l4 4-4 4"/>'};
const I=(n,s=24)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const CLE='<svg viewBox="0 0 46 76" aria-hidden="true"><circle cx="23" cy="5" r="4" fill="#e9eef0"/><g class="k" fill="currentColor"><path fill-rule="evenodd" d="M23 8a13 13 0 014 25.400V66l-4 5-4-5v-3h-6v-5h6v-4h-4v-5h4V33.400A13 13 0 0123 8zm0 6a7 7 0 100 14 7 7 0 000-14z"/></g></svg>';
const calme=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const rd=(i,attr,l)=>`<button type="button" class="rd" ${attr} aria-label="${l}">${I(i)}</button>`;
const tete=(t,sous,btn,plus)=>`<header class="tete"><div class="l">${btn&&btn.g||''}<h1>${t}</h1>${btn&&btn.d||''}</div>${sous?`<p>${sous}</p>`:''}${plus||''}</header>`;
/* Une ligne de liste. o : i icône, k couleur, av pastille, a attribut du geste, btn bouton à droite, r texte à droite, id pour l'animer, c classe. */
function lig(t,s,o={}){const ic=o.av||(o.i?`<span class="pt ${o.k||''}">${I(o.i)}</span>`:''),g=ic+`<span class="g"><b>${t}</b>${s?`<small class="${o.sr?'rouge':''}">${s}</small>`:''}</span>`,id=o.id?`data-ligne="${esc(o.id)}"`:'';
  if(o.a&&!o.btn)return `<button type="button" class="lig ${o.c||''}" ${id} ${o.a}>${g}${o.r||''}${I('suiv',20)}</button>`;
  return `<div class="lig ${o.c||''}" ${id}>${o.a?`<button type="button" class="in" ${o.a}>${g}</button>`:g}${o.btn||o.r||''}</div>`}
const bloc=l=>l.length?`<div class="bloc">${l.join('')}</div>`:'';
const filtres=(l,cur,attr)=>`<div class="filtres">${l.map(x=>`<button type="button" ${attr}="${esc(x[0])}" aria-pressed="${x[0]===cur}">${x[1]} ${x[2]}</button>`).join('')}</div>`;
const quiBtn=(attr,n,id)=>`<button type="button" class="qui ${S._pop===id?'pop':''}" ${attr} aria-label="Confié à ${esc(n)}, changer">${avatar(n)}<span>${esc(n)}</span></button>`;
function jourTxt(x,t){if(t&&x===t)return 'Aujourd’hui';if(t&&x===addDays(t,1))return 'Demain';if(t&&x===addDays(t,-1))return 'Hier';const s=new Date(x+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}).replace(/ 1 /,' 1er ');return s[0].toUpperCase()+s.slice(1)}
const jourMin=(x,t)=>{const s=jourTxt(x,t);return s[0].toLowerCase()+s.slice(1)};
/* Quitter une fiche ou un tiroir : ses identifiants partent tout de suite, l'image glisse ensuite. */
function oter(e){if(!e)return;if(calme()){e.remove();return}[e,...e.querySelectorAll('[id]')].forEach(x=>x.removeAttribute('id'));e.classList.add('part');setTimeout(()=>e.remove(),190)}
/* Bouton retour du téléphone : ferme ce qui est ouvert au lieu de quitter l'appli. */
function retourPossible(){if(!(history.state&&history.state.p))history.pushState({p:1},'')}
window.addEventListener('popstate',()=>{const b=$('#tiroir')?null:$('#sheet #back');if($('#tiroir'))oter($('#tiroir'));else if($('#pret'))$('#pret').remove();else if(b)b.click();if($('#sheet')&&!b)retourPossible()});
function panneau(){let el=$('#sheet');if(!el){el=document.createElement('div');el.id='sheet';el.className='sheet';el.setAttribute('role','dialog');document.body.appendChild(el);retourPossible()}return el}
const barre=(t,plus,sous)=>`<div class="bar"><div class="l"><button type="button" class="rd" id="back" aria-label="Retour">${I('ret')}</button><h1>${esc(t)}</h1>${plus||''}</div></div>${sous?`<div class="sous">${sous}</div>`:''}`;
function tiroir(html){oter($('#tiroir'));$('#toast').classList.add('hide');const e=document.createElement('div');e.id='tiroir';e.innerHTML=`<div class="voile"></div><div class="tir" role="dialog">${html}</div>`;document.body.appendChild(e);e.firstChild.onclick=()=>oter(e);e.querySelectorAll('[data-non]').forEach(b=>b.onclick=()=>oter(e));retourPossible();return e}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#tiroir'))oter($('#tiroir'))});
/* Code et consignes d'accès, copie et itinéraire. */
function accesHtml(code,cons,adr){return `<div class="acces">${code?`<p>Code d’accès</p><div class="f">${esc(code)}</div>`:''}<p>${esc(cons||(code?'':'Consignes d’accès non renseignées'))}</p></div>${code||adr?`<div class="duo">${code?`<button type="button" class="btn ghost" data-copie="${esc(code)}">Copier le code</button>`:''}${adr?`<a class="btn ghost" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adr)}">${I('map',20)}Itinéraire</a>`:''}</div>`:''}`}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-copie]');if(!b)return;try{await navigator.clipboard.writeText(b.dataset.copie);toast('Code copié')}catch(x){toast('Copie impossible : le code est affiché au-dessus',4000)}});

/* ===== Stockage local (IndexedDB) : session + file d'attente ===== */
const DB={db:null,
  open(){return new Promise((ok,ko)=>{try{const r=indexedDB.open('cockpit',1);r.onupgradeneeded=()=>{r.result.createObjectStore('queue',{keyPath:'k',autoIncrement:true});r.result.createObjectStore('kv')};r.onsuccess=()=>{this.db=r.result;ok()};r.onerror=()=>ko(r.error)}catch(e){ko(e)}})},
  tx(store,mode,fn){return new Promise((ok,ko)=>{const t=this.db.transaction(store,mode),s=t.objectStore(store),r=fn(s);t.oncomplete=()=>ok(r&&r.result);t.onerror=()=>ko(t.error);t.onabort=()=>ko(t.error)})},
  get(k){return this.db?this.tx('kv','readonly',s=>s.get(k)):Promise.resolve(null)},
  set(k,v){return this.db?this.tx('kv','readwrite',s=>s.put(v,k)):Promise.resolve()},
  del(k){return this.db?this.tx('kv','readwrite',s=>s.delete(k)):Promise.resolve()},
  clearKv(){return this.db?this.tx('kv','readwrite',s=>s.clear()):Promise.resolve()},
  add(op){return this.db?this.tx('queue','readwrite',s=>s.add(op)):Promise.reject(new Error('Stockage local indisponible'))},
  all(){return this.db?this.tx('queue','readonly',s=>s.getAll()):Promise.resolve([])},
  put(op){return this.tx('queue','readwrite',s=>s.put(op))},
  remove(k){return this.tx('queue','readwrite',s=>s.delete(k))}
};

/* ===== Appels serveur ===== */
const API_URL=window.COCKPIT_API||'https://script.google.com/macros/s/AKfycbzrb2truwSvmcabRrfYlxm2xemE54lthTCfiegbmIM1fFoJzHX4786cqMUdi3n5hbxaRA/exec';
async function server(fn,...args){
  const c=new AbortController(),h=setTimeout(()=>c.abort(),60000);      // réseau trop faible : on rend la main, la saisie reste en file
  try{const r=await fetch(API_URL,{method:'POST',redirect:'follow',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({fn,args}),signal:c.signal});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}
  finally{clearTimeout(h)}}
const S={token:null,me:null,view:'list',data:null,detail:null,pending:0,online:navigator.onLine,flushing:false,localPhotos:{},filter:'À venir',tab:'Ma journée'};

/* File d'attente : toute écriture passe par ici. Rien n'est perdu sans réseau ; chaque opération est rejouée avec le même opId (dédoublonnée côté serveur). */
async function enqueue(action,payload){
  if(payload&&payload.id===EXO)return;      // ménage d'exercice du guide : rien ne part au serveur
  const op={opId:uuid(),action,payload,by:S.me.id,at:Date.now()};
  await DB.add(op); await refreshPending(); flush(); arrierePlan(); return op;
}
/* Android : le système enverra la file même si l'application est fermée. iPhone ne le permet pas : l'envoi part à la prochaine ouverture. */
function arrierePlan(){if(navigator.serviceWorker&&window.SyncManager)navigator.serviceWorker.ready.then(g=>g.sync.register('envoi')).catch(()=>{})}
async function refreshPending(){S.pending=S.me?(await DB.all()).filter(o=>o.by===S.me.id).length:0;paintNet()}
async function flush(){
  if(S.flushing||!S.token)return; S.flushing=true;let fini=false;
  try{
    // Seules les saisies de la personne connectée sont rejouées : jamais sous le nom de quelqu'un d'autre.
    for(const op of (await DB.all()).filter(o=>o.by===S.me.id)){
      let r;
      try{r=await server('api',S.token,{opId:op.opId,action:op.action,payload:op.payload})}
      catch(e){S.online=false;paintNet();break}               // réseau : on garde tout et on réessaiera
      S.online=true;
      if(r.ok){await DB.remove(op.k)}
      else if(r.session){await logout(true);toast('Appareil déconnecté : reconnectez-vous, vos saisies sont conservées',5000);break}
      else if(r.retry&&(op.essais||0)<30){op.essais=(op.essais||0)+1;await DB.put(op);break}      // panne passagère : on garde et on réessaiera
      else{await DB.remove(op.k);toast('Refusé : '+r.error,4500)}  // erreur logique : inutile de rejouer
      await refreshPending();
    }
    fini=true;
  }finally{S.flushing=false;await refreshPending()}
  if(fini&&S.token&&S.pending>0)return flush();      // saisies arrivées pendant l'envoi : elles partent tout de suite
  if(S.token&&S.pending===0&&S.view==='list')loadList(true);
}
window.addEventListener('online',()=>{S.online=true;paintNet();flush()});
window.addEventListener('offline',()=>{S.online=false;paintNet()});
setInterval(()=>{if(S.token&&S.pending>0)flush()},20000);

function paintNet(){const e=$('#net');if(!e)return;const off=!S.online||!navigator.onLine;
  const x=off||S.pending;e.className=x?'net'+(off?' coupe':''):'hide';e.textContent=off?('Hors ligne'+(S.pending?', '+S.pending+' en attente':'')):(S.pending?S.pending+' à envoyer':'')}

/* ===== Photos : prises sur le téléphone, compressées avant envoi ===== */
function compress(file,max=1280,q=.7){return new Promise((ok,ko)=>{
  const img=new Image(),u=URL.createObjectURL(file);
  img.onload=()=>{const k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');
    c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',q))};
  img.onerror=()=>ko(new Error('Photo illisible'));img.src=u})}
function pickPhoto(){return new Promise(ok=>{const i=document.createElement('input');i.type='file';i.accept='image/'+String.fromCharCode(42);i.capture='environment';
  i.onchange=async()=>{if(!i.files[0])return ok(null);try{ok(await compress(i.files[0]))}catch(e){toast(e.message);ok(null)}};i.click()})}

/* ===== Connexion ===== */
async function logout(){S.token=null;S.me=null;S.data=null;S.detail=null;S.localPhotos={};S.tab='Ma journée';S.filter='À venir';S._rang=undefined;S._fresh=1;S.cal=0;S.guideVu=undefined;await finGuide(true);await effacerLocal();oter($('#sheet'));oter($('#tiroir'));if($('#pret'))$('#pret').remove();S.view='list';render()}
/* À la déconnexion, listes et consignes d'accès quittent le téléphone. Les saisies non envoyées restent en file. */
async function effacerLocal(){const u=await DB.get('lastUser');await DB.clearKv();if(u)await DB.set('lastUser',u);couperAbonnement()}
const lienDans=t=>(/#e=([0-9a-f]{64})/.exec(t||'')||[])[1]||null;
function appareil(){const u=navigator.userAgent;return /iPhone/.test(u)?'iPhone':/iPad/.test(u)?'iPad':/Android/.test(u)?'Android':/Mac/.test(u)?'Mac':/Windows/.test(u)?'PC Windows':'Ordinateur'}
/* Le lien se trouve après « # » : il n'est envoyé à aucun serveur tant que la personne n'a pas touché « Entrer ». */
function lireLien(){const j=lienDans(location.hash);if(!j)return false;history.replaceState(null,'',location.pathname+location.search);S.lien=j;return true}
async function demander(){
  const v=$('#mail').value.trim(),j=lienDans(v);if(!v)return;if(j){S.lien=j;entrer();return}
  $('#lbtn').disabled=true;$('#err').textContent='';let r;
  try{r=await server('demanderLien',v)}catch(e){r={error:'Pas de réseau. Réessayez une fois connecté.'}}
  if(!r.ok){$('#err').textContent=r.error;$('#lbtn').disabled=false;return}
  S.envoye=v;render()
}
async function entrer(){
  const b=$('#lbtn');b.disabled=true;$('#err').textContent='';let r;
  try{r=await server('entrer',S.lien,appareil())}catch(e){$('#err').textContent='Pas de réseau. Réessayez une fois connecté.';b.disabled=false;return}
  S.lien=null;S.envoye=null;
  if(!r.ok){render();if($('#err'))$('#err').textContent=r.error;else toast(r.error,5000);return}
  const last=await DB.get('lastUser');
  if(last!==r.me.id)await DB.clearKv();                 // autre personne sur cet appareil : on repart de zéro
  await DB.set('lastUser',r.me.id);
  S.token=r.token;S.me=r.me;S.data=null;await DB.set('session',{token:r.token,me:r.me,at:Date.now()});
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  S.view='list';S._fresh=1;await refreshPending();render();loadList();flush();reprendreAbonnement()
}
async function quitter(){const t=S.token;await logout();try{await server('quitter',t)}catch(e){toast('Déconnecté de cet appareil. Sans réseau, le serveur n’a pas été prévenu.',5000)}}
function loginHtml(){
  if(S.lien)return `<p class="mute">Votre lien est prêt. Cet appareil restera connecté.</p><div class="err" id="err"></div><button class="btn or big" id="lbtn">Entrer</button>`;
  if(S.envoye)return `<p>Si <b>${esc(S.envoye)}</b> a un accès, un lien vient d'être envoyé.</p><p class="mute">Ouvrez-le dans les 15 minutes. Pensez à regarder dans les indésirables.</p><div class="err" id="err"></div><button class="btn ghost big" id="lautre">Recommencer</button>`;
  return `<p class="mute">Recevez un lien de connexion, sans mot de passe</p><input id="mail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="Votre e-mail" aria-label="Votre e-mail"><div class="err" role="alert" id="err"></div>
    <button class="btn or big" id="lbtn">Recevoir mon lien</button><p class="mute" style="margin-top:22px">Vous faites partie de l'équipe ? Ouvrez le lien envoyé par votre gestionnaire.</p>`}
window.addEventListener('hashchange',()=>{if(lireLien()){oter($('#sheet'));oter($('#tiroir'));S.view='list';render()}});

/* ===== Chargement ===== */
function jourLocal(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
/* « Gestion » : gestionnaire principal. « Gestionnaire » : seulement les logements confiés, contrôlé par le serveur. */
const gere=()=>!!S.me&&['Gestion','Gestionnaire'].includes(S.me.role),principal=()=>!!S.me&&S.me.role==='Gestion',roleTxt=q=>q==='Gestion'?'Gestionnaire principal':q;
const enAttente=async id=>(await DB.all()).filter(o=>o.by===S.me.id&&o.payload&&o.payload.id===id);
/* Fiches des ménages proches, gardées pour une ouverture sans réseau. Une fiche avec des saisies en attente n'est pas remplacée. */
async function garderFiches(l){for(const f of l||[])if(!(await enAttente(f.id)).length)await DB.set('d:'+f.id,f)}
async function loadList(silent){
  if(!S.token)return;
  const action=gere()?'listMenages':S.me.role==='Ménage'?'myMenages':S.me.role==='Jardin et entretien'?'myInterventions':null;
  if(!action){S.data={menages:[],today:'',logements:[]};render();return}
  if(!S.data){const c=await DB.get('cache');if(c&&c.role===S.me.role&&!S.data){S.data=Object.assign(c.data,{today:jourLocal()});S._fresh=1;if(S.view==='list')render()}}      // la dernière liste s'affiche tout de suite
  if(S.guideVu===undefined)S.guideVu=!!(await DB.get('guide'));
  const t=S.token;
  try{const r=await server('api',t,{action,payload:{}});if(S.token!==t)return;
    if(r.ok&&silent&&S.data&&S.pending>0){S.online=true;paintNet();return}   // une saisie attend : la liste sera relue après son envoi
    if(r.ok){if(!S.data)S._fresh=1;S.data=r.data;S.online=true;await DB.set('cache',{role:S.me.role,data:r.data});await garderFiches(r.data.fiches)}
    else if(r.session){await logout(true);return}
    else toast(r.error)
  }catch(e){if(S.token!==t)return;S.online=false;if(!silent)toast('Hors ligne : dernière liste connue')}
  if(S.view==='list')render();paintNet()
}

/* ===== Rendu ===== */
function banniere(){if(!S.data||G)return '';
  if(S.guideVu===false)return `<div class="propose"><span><b>Premiers pas</b><br>Un guide vous montre l’essentiel, étape par étape, en ${gere()?'3':'2'} minutes.</span><button class="btn or" id="g-oui">Commencer</button><button class="btn ghost" id="g-non">Plus tard</button></div>`;
  return S.proposer?`<div class="propose"><span>Être prévenu ${gere()?'d’un incident ou d’un conflit de dates':'quand un travail vous est confié'} ?</span><button class="btn or" id="n-oui">Activer</button><button class="btn ghost" id="n-non">Plus tard</button></div>`:''}
const page=(t,corps,c)=>t+`<main class="${c||''}">${banniere()}${corps}</main>`,cloche=()=>rd('clo','id="cloche"','Notifications');
const reglages=()=>`<div class="bloc" style="margin-top:26px">${lig('Guide pas à pas','2 minutes',{i:'aid',a:'id="g-go"'})}<button type="button" class="lig" id="out"><span class="pt">${I('off')}</span><span class="g"><b>Se déconnecter</b></span></button></div>`;
function render(){
  const app=$('#app');
  if(!S.token||S.lien){app.innerHTML=`<div class="login fresh"><div class="tab" aria-hidden="true">${[0,1,2].map(i=>`<div class="cle" style="--i:${i}">${CLE}</div>`).join('')}</div><h1>Cockpit Conciergerie</h1>${loginHtml()}</div>`;
    if($('#lbtn'))$('#lbtn').onclick=S.lien?entrer:demander;if($('#mail'))$('#mail').onkeydown=e=>{if(e.key==='Enter')demander()};
    if($('#lautre'))$('#lautre').onclick=()=>{S.envoye=null;render()};return}
  const cw=$('.calwrap'),cx=cw&&!S._fresh?cw.scrollLeft:0,fr=S._fresh;S._fresh=0;
  const corps=!S.data?page(tete('Bonjour '+esc(S.me.nom)),'<p class="mute">Chargement…</p>'):S.me.role==='Ménage'?agentList():gere()?gestionList():S.me.role==='Jardin et entretien'?jardinList():page(tete('Bonjour '+esc(S.me.nom)),'');
  app.innerHTML=`<span id="net"></span><div class="${fr?'fresh':''}" style="--s:${fr||1}">${corps}</div>${gere()?navHtml():''}`;S._pop=null;
  if(cx&&$('.calwrap'))$('.calwrap').scrollLeft=cx;if(fr)scrollTo(0,0);
  const tr=$('.nb .tr');if(tr){const k=rang(),de=S._rang===undefined?k:S._rang;tr.style.transform=`translateX(${de*100}%)`;if(de!==k){tr.offsetWidth;tr.style.transform=`translateX(${k*100}%)`}S._rang=k}
  const clic=(q,f)=>{if($(q))$(q).onclick=f};
  clic('#g-oui',()=>lancerGuide());clic('#g-go',()=>lancerGuide());clic('#g-non',()=>finGuide());
  clic('#cloche',ecranNotifs);clic('#n-oui',ecranNotifs);clic('#n-non',async()=>{S.proposer=false;await DB.set('plusTard',1);render()});
  clic('#out',()=>{tiroir('<h2>Se déconnecter ?</h2><p class="mute">Il faudra un nouveau lien pour revenir.</p><button type="button" class="btn or big" id="out-oui">Se déconnecter</button><button type="button" class="btn ghost big" data-non>Rester connecté</button>');$('#out-oui').onclick=()=>{oter($('#tiroir'));quitter()}});
  clic('#inc',()=>openIncident());
  document.querySelectorAll('#app [data-open]').forEach(e=>e.onclick=()=>openDetail(e.dataset.open));
  document.querySelectorAll('#app [data-iopen]').forEach(e=>e.onclick=()=>openIntervention(e.dataset.iopen));
  bindGestion();bindSaisie();paintNet()
}
function agentList(){
  const d=S.data,t=d.today,M=d.menages,fini=m=>m.statut==='Terminé',a=M.filter(m=>m.date===t&&!fini(m)),r=M.filter(m=>m.date<t&&!fini(m)),f=M.filter(m=>m.date>t&&!fini(m)),p=M.filter(fini).reverse();
  const go=m=>`<div class="bloc"><div class="lig"><span class="g"><b class="f" style="font-size:20px">${esc(m.logement.nom)}</b><small>${esc(m.logement.adresse||'')}</small><small class="${m.date<t?'rouge':''}">${m.date<t?esc(jourTxt(m.date,t))+', pas encore terminé':m.statut==='En cours'?m.coches+' points sur '+m.total:m.total+' points à contrôler'}</small></span></div></div><button type="button" class="btn or big" data-open="${esc(m.id)}" style="margin-bottom:14px">${m.statut==='En cours'?'Continuer':'Ouvrir le ménage'}</button>`;
  return page(tete('Bonjour '+esc(S.me.nom),jourTxt(t),{d:cloche()}),(r.length?'<h2>En retard</h2>'+r.map(go).join(''):'')+(a.length?'<h2>Aujourd’hui</h2>'+a.map(go).join(''):`<h2>Aujourd’hui</h2><p class="mute">${M.length?'Aucun ménage aujourd’hui.':'Aucun ménage confié pour l’instant. Ils s’afficheront ici.'}</p>`)
    +(f.length?'<h2>Ensuite</h2>'+bloc(f.map(m=>lig(esc(m.logement.nom),jourTxt(m.date,t),{i:'men',a:`data-open="${esc(m.id)}"`}))):'')+(p.length?'<h2>Terminés</h2>'+bloc(p.map(m=>lig(esc(m.logement.nom),jourTxt(m.date,t),{i:'ok',c:'fini',a:`data-open="${esc(m.id)}"`}))):'')
    +'<button type="button" class="btn ghost big" id="inc" style="margin-top:26px">Signaler un incident</button>'+reglages(),'seul')}
const PAGES={'Ma journée':d=>journeeHtml(d),'Calendrier':d=>calendrierHtml(d),'Ménages':d=>menagesHtml(d),'Logements':d=>logementsHtml(d),'Plus':d=>plusHtml(d),'Personnes':d=>personnesHtml(d),'Interventions':d=>interventionsHtml(d),'Tâches':d=>tachesHtml(d)};
const gestionList=()=>(PAGES[S.tab]||PAGES['Ma journée'])(S.data);
const versPlus=()=>({g:rd('ret','data-tab-go="Plus"','Retour')});
function plusHtml(d){const w=d.work||{},it=(w.interventions||[]).filter(i=>i.statut!=='Clôturée').length,ta=(w.taches||[]).filter(k=>k.statut!=='Faite').length,pe=(d.personnes||[]).filter(x=>x.actif&&x.terrain).length;
  return page(tete('Plus'),bloc([lig('Interventions',it?it+' en cours':'Aucune en cours',{i:'out',a:'data-tab-go="Interventions"'}),lig('Tâches',ta?ta+' à faire':'Rien à faire',{i:'tac',a:'data-tab-go="Tâches"'}),lig(principal()?'Personnes':'Mon accès',principal()?(pe?pe+' dans l’équipe':'Ajoutez votre équipe'):'Mes appareils',{i:'per',a:'data-tab-go="Personnes"'})])
    +'<div style="height:14px"></div>'+bloc([lig('Notifications','Incident, conflit de dates',{i:'clo',a:'data-notifs'}),lig('Guide pas à pas','3 minutes',{i:'aid',a:'id="g-go"'})])+'<button type="button" class="btn ghost big" id="out">Se déconnecter</button><p class="mute" style="text-align:center;margin-top:14px">Connecté : '+esc(S.me.nom)+'</p>')}
const FM=['À confier','À venir','Terminés'];
function menagesHtml(d){const t=d.today,M=d.menages.filter(m=>m.statut!=='Annulé'),F={'À confier':m=>m.statut==='À affecter','À venir':m=>m.statut!=='Terminé','Terminés':m=>m.statut==='Terminé'},f=FM.includes(S.filter)?S.filter:'À venir';
  let l=M.filter(F[f]).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);if(f==='Terminés')l=l.reverse().slice(0,40);const j=[...new Set(l.map(m=>m.date))];
  return page(tete('Ménages'),filtres(FM.map(x=>[x,x,M.filter(F[x]).length]),f,'data-filter')+(j.map(x=>`<h2>${jourTxt(x,t)}</h2>`+bloc(l.filter(m=>m.date===x).map(m=>menageLig(d,m,f==='À confier')))).join('')||`<div class="empty">${f==='À confier'?'Tous les ménages sont confiés.':f==='Terminés'?'Aucun ménage terminé pour l’instant.':'Aucun ménage prévu.'}</div>`))}
const nomAgent=(d,id)=>((d.agents||[]).find(g=>g.id===id)||{}).nom||(id?whoName(d,id):'');
function menageBtn(d,m){if(['Terminé','En cours'].includes(m.statut))return m.agent?`<span class="qui">${avatar(nomAgent(d,m.agent))}</span>`:'';const n=nomAgent(d,m.agent),a=`data-assign="${esc(m.id)}"`;return n?quiBtn(a,n,m.id):`<button type="button" class="btn or min" ${a}>Confier</button>`}
function menageLig(d,m,part){const retard=m.date<d.today&&m.statut!=='Terminé';
  return lig(esc(m.logement.nom),m.statut==='En cours'?`En cours, ${m.coches} points sur ${m.total}`:m.statut==='Terminé'?`${m.coches} points sur ${m.total}${m.photos?', '+m.photos+' photo'+(m.photos>1?'s':''):''}`:retard?'Pas encore terminé':esc(m.logement.adresse||''),{a:`data-open="${esc(m.id)}"`,btn:menageBtn(d,m),id:part?m.id:'',sr:retard,c:m.statut==='Terminé'?'fini':''})}
const ST_I=['Ouverte','Planifiée','En cours','Clôturée'],ST_T=['À faire','En cours','Faite'],TV_ST=ST_T;
function intervLig(d,i,part){const ouv=i.statut!=='Clôturée',n=i.agent?nomAgent(d,i.agent):'',a=`data-iassign="${esc(i.id)}"`;
  return lig(esc(i.description),esc(i.logement.nom)+(i.urgence==='Haute'&&ouv?', urgent':'')+(i.statut==='En cours'?', en cours':''),{i:'out',k:!ouv?'':i.urgence==='Haute'?'r':'o',a:`data-ivoir="${esc(i.id)}"`,id:part?i.id:'',c:ouv?'':'fini',btn:!ouv?(n?`<span class="qui">${avatar(n)}</span>`:' '):n?quiBtn(a,n,i.id):`<button type="button" class="btn or min" ${a}>Confier</button>`})}
function interventionsHtml(d){const L=(d.work||{}).interventions||[],ouv=i=>i.statut!=='Clôturée',F={'':ouv,free:i=>ouv(i)&&!i.agent,done:i=>!ouv(i)},f=F[S.fi]?S.fi:'',rank=i=>i.urgence==='Haute'?0:!i.agent?1:2,l=L.filter(F[f]).sort((a,b)=>rank(a)-rank(b));
  return page(tete('Interventions','',versPlus()),filtres([['','En cours',L.filter(ouv).length],['free','À confier',L.filter(F.free).length],['done','Clôturées',L.filter(F.done).length]],f,'data-ifl')+(bloc(l.map(i=>intervLig(d,i,f==='free')))||`<div class="empty">${f==='done'?'Aucune intervention clôturée.':'Aucune intervention ici. Un incident signalé par l’équipe s’affichera ici.'}</div>`))}
/* Tiroirs du gestionnaire : confier, suivre une intervention, comprendre un conflit. */
function choisir(genre,id){const d=S.data,inter=genre==='i',o=(inter?(d.work||{}).interventions||[]:d.menages).find(x=>x.id===id);if(!o)return;const L=inter?(d.work||{}).intervenants||[]:d.agents||[];
  const e=tiroir(`<h2>${inter?'Confier l’intervention':'Confier le ménage'}</h2><p class="mute">${esc(o.logement.nom)}, ${inter?esc(o.description):jourMin(o.date,d.today)}</p>${L.length?bloc(L.map(g=>`<button type="button" class="lig" data-donne="${esc(g.id)}">${avatar(g.nom)}<span class="g"><b>${esc(g.nom)}</b></span>${g.id===o.agent?I('ok'):''}</button>`)):`<p>Personne dans l’équipe ne peut s’en charger pour l’instant.</p>${principal()?'<button type="button" class="btn or big" id="t-pers">Ajouter une personne</button>':'<p class="mute">Demandez au gestionnaire principal d’ajouter une personne.</p>'}`}${o.agent?'<button type="button" class="btn ghost big" data-donne="">Ne plus confier</button>':''}`);
  e.querySelectorAll('[data-donne]').forEach(b=>b.onclick=()=>{oter(e);if(b.dataset.donne!==(o.agent||''))confier(genre,id,b.dataset.donne)});if($('#t-pers'))$('#t-pers').onclick=()=>{oter(e);formPersonne(null)}}
async function confier(genre,id,agent,retour){
  const d=S.data,inter=genre==='i',o=(inter?(d.work||{}).interventions||[]:d.menages).find(x=>x.id===id);if(!o)return;const avant=o.agent||'';o.agent=agent;
  if(inter){if(agent&&o.statut==='Ouverte')o.statut='Planifiée';else if(!agent&&o.statut==='Planifiée')o.statut='Ouverte'}else o.statut=agent?'Affecté':'À affecter';
  await enqueue(inter?'assignIntervention':'assignMenage',{id,agent});
  if(S.view==='detail'){if(!inter&&S.detail&&S.detail.id===id){S.detail.agent=agent;S.detail.statut=o.statut;paintDetail()}}
  else{const l=agent&&!avant&&!retour&&!calme()&&document.querySelector(`#app [data-ligne="${CSS.escape(id)}"]`);if(l){l.style.maxHeight=l.offsetHeight+'px';l.classList.add('sort');await new Promise(r=>setTimeout(r,290))}S._pop=id;if(S.view==='list')render()}
  if(!retour)toast(agent?'Confié à '+nomAgent(S.data||d,agent)+SUITE():'Remis à confier'+SUITE(),6000,()=>confier(genre,id,avant,true))}
function voirInterv(id){const d=S.data,i=((d.work||{}).interventions||[]).find(x=>x.id===id);if(!i)return;
  const e=tiroir(`<h2>${esc(i.description)}</h2><p class="mute">${esc(i.logement.nom)}, ${esc(String(i.type||'').toLowerCase())}${i.urgence==='Haute'?', urgent':''}${i.photos?', '+i.photos+' photo'+(i.photos>1?'s':''):''}</p><div class="puces" role="group" aria-label="Avancement">${ST_I.map(x=>`<button type="button" data-istat="${x}" aria-pressed="${x===i.statut}">${x}</button>`).join('')}</div>${i.statut==='Clôturée'?'':`<button type="button" class="btn or big" id="t-conf">${i.agent?'Confiée à '+esc(nomAgent(d,i.agent))+', changer':'Confier'}</button>`}<button type="button" class="btn ghost big" data-non>Fermer</button>`);
  if($('#t-conf'))$('#t-conf').onclick=()=>choisir('i',id);
  e.querySelectorAll('[data-istat]').forEach(b=>b.onclick=async()=>{const st=b.dataset.istat;oter(e);if(st===i.statut)return;i.statut=st;if(st==='Clôturée'){const k=((d.work||{}).taches||[]).find(x=>x.id===i.tache);if(k)k.statut='Faite'}await enqueue('setIntervention',{id,statut:st});render();toast('Intervention '+st.toLowerCase()+SUITE())})}
function voirConflit(a,b){const d=S.data,R=[a,b].map(id=>((d.plan||{}).resas||[]).find(x=>x.id===id)).filter(Boolean);if(!R.length)return;
  const e=tiroir(`<h2>Dates en double</h2><p class="mute">${esc(nomLogement(d,R[0].logement))}</p>${bloc(R.map(r=>lig(esc(r.canal)+(r.voyageur?', '+esc(r.voyageur):''),'du '+fmtDate(r.start)+' au '+fmtDate(r.end),{i:'cal',a:`data-ropen="${esc(r.id)}"`})))}<p style="margin:14px 0">Gardez une seule réservation. Celle d’Airbnb ou de Booking s’annule sur sa plateforme : l’alerte disparaît quand le calendrier est relu. Une réservation ajoutée à la main s’annule ici, touchez-la.</p><button type="button" class="btn ghost big" data-non>Fermer</button>`);
  e.querySelectorAll('[data-ropen]').forEach(x=>x.onclick=()=>{oter(e);openResa(x.dataset.ropen)})}
const TCOL=['#b3392d','#E08A2E','#0F5C5A','#10303A','#2f7d4f'];
function dNum(x){if(!x)return null;const q=x.split('-');return Date.UTC(+q[0],+q[1]-1,+q[2])/864e5}
function relDue(k,t){const a=dNum(k.echeance),b=dNum(t);if(a==null)return{txt:'sans échéance',c:'n'};const n=a-b;
  if(n<0)return{txt:'en retard de '+(-n)+' j',c:'late'};if(n===0)return{txt:"aujourd'hui",c:'today'};if(n===1)return{txt:'demain',c:'soon'};return{txt:fmtDate(k.echeance),c:n<=7?'soon':'later'}}
function whoName(d,id){const l=[].concat(d.agents||[],((d.work||{}).intervenants)||[]),g=l.find(x=>x.id===id);if(g)return g.nom;if(S.me&&S.me.id===id)return S.me.nom;return id||''}
function avatar(n){const p=String(n||'?').trim().split(/\s+/),ini=((p[0]||'').charAt(0)+(p[1]||'').charAt(0)).toUpperCase();let h=0;for(const c of String(n))h=(h*31+c.charCodeAt(0))>>>0;
  return `<span class="av" title="${esc(n)}" style="--rc:${TCOL[h%TCOL.length]}">${esc(ini)}</span>`}
function tacheMeta(k,t){const r=relDue(k,t);return [`<span class="dd ${r.c}">${r.txt}</span>`,k.logement?esc(k.logement):'',k.contact?esc(k.contact):'',(k.com||[]).length?k.com.length+' commentaire'+(k.com.length>1?'s':''):''].filter(Boolean).join(', ')}
function tachesHtml(d){const L=(d.work||{}).taches||[],t=d.today,v=S.tv||'liste',ouv=k=>k.statut!=='Faite',jour=k=>ouv(k)&&!!k.echeance&&k.echeance<=t;
  const F={'':ouv,today:jour,done:k=>!ouv(k)},f=F[S.tf]?S.tf:'',cmp=(a,b)=>(ouv(b)-ouv(a))||((a.echeance||'9999')<(b.echeance||'9999')?-1:(a.echeance||'9999')>(b.echeance||'9999')?1:0),l=(v==='tableau'?L:L.filter(F[f])).slice().sort(cmp);
  const quick=`<form class="quick" id="quick"><input class="field" id="ttitre" placeholder="Nouvelle tâche, ex. racheter du linge" aria-label="Nouvelle tâche" maxlength="200" autocomplete="off"><input class="field" id="tdate" type="date" aria-label="Échéance" value="${esc(t)}"><button class="btn or" id="tadd" type="button">Ajouter</button><button class="btn ghost" id="tdet" type="button">Fiche complète</button></form><div class="vtog puces"><button type="button" aria-pressed="${v==='liste'}" data-tv="liste">Liste</button><button type="button" aria-pressed="${v==='tableau'}" data-tv="tableau">Tableau</button></div>`;
  const tab=()=>'<div class="kanban">'+TV_ST.map(st=>{const c=l.filter(k=>k.statut===st);return `<div class="kcol" data-kcol="${esc(st)}"><h3>${esc(st)} <span>${c.length}</span></h3>`+c.map(k=>`<article class="kc" draggable="true" data-kid="${esc(k.id)}" data-topen="${esc(k.id)}"><b>${esc(k.titre)}</b><div class="kf"><span>${tacheMeta(k,t)}</span><select data-tstat="${esc(k.id)}" aria-label="Statut">${TV_ST.map(s=>`<option ${s===k.statut?'selected':''}>${esc(s)}</option>`).join('')}</select></div></article>`).join('')+'</div>'}).join('')+'</div>';
  const liste=()=>filtres([['','À faire',L.filter(ouv).length],['today','Aujourd’hui et en retard',L.filter(jour).length],['done','Faites',L.filter(F.done).length]],f,'data-tkf')+(bloc(l.map(k=>{const dn=!ouv(k);
    return `<div class="lig tache ${dn?'fini':''}" data-ligne="${esc(k.id)}"><button type="button" class="cz" data-tdone="${esc(k.id)}" aria-label="${dn?'Rouvrir':'Marquer comme faite'} : ${esc(k.titre)}"><span class="coch ${dn?'on':''}"></span></button><button type="button" class="in" data-topen="${esc(k.id)}"><span class="g"><b>${esc(k.titre)}</b><small>${tacheMeta(k,t)}${k.statut==='En cours'?', en cours':''}</small></span></button>${k.priorite==='Haute'&&!dn?'<span class="pill p-red">Haute</span>':''}${mentionedMe(k)?'<span class="pill p-orange">@ vous</span>':''}${k.responsable&&k.responsable!==S.me.id?avatar(whoName(d,k.responsable)):''}</div>`}))||`<div class="empty">${f==='done'?'Aucune tâche terminée pour l’instant.':f==='today'?'Rien pour aujourd’hui.':'Aucune tâche à faire.'}</div>`);
  return page(tete('Tâches','',versPlus()),quick+(v==='tableau'?tab():liste()),v==='tableau'?'large':'')}
function allerA(t){const a=rang(),av=S.tab;if(t===av){scrollTo({top:0,behavior:calme()?'auto':'smooth'});return}S.tab=t;S._fresh=rang()<a||t==='Plus'&&!NAV.some(x=>x[0]===av)?-1:1;render()}
function bindGestion(){
  const T=(q,f)=>document.querySelectorAll('#app '+q).forEach(e=>e.onclick=()=>f(e));
  T('[data-tab]',e=>allerA(e.dataset.tab));T('[data-tab-go]',e=>allerA(e.dataset.tabGo));
  T('[data-cal]',e=>{const n=Number(e.dataset.cal);S.cal=n?(S.cal||0)+n:0;S._fresh=n<0?-1:1;render()});
  T('[data-export]',()=>decompte(+S.data.today.slice(0,4)));
  T('[data-lopen]',e=>{const go=()=>openLogement(e.dataset.lopen);if(e.classList.contains('cle')&&!calme()){e.classList.add('touche');setTimeout(go,160)}else go()});
  T('[data-filter]',e=>{S.filter=e.dataset.filter;render()});T('[data-confier-tout]',()=>{S.filter='À confier';allerA('Ménages')});
  T('[data-assign]',e=>choisir('m',e.dataset.assign));T('[data-iassign]',e=>choisir('i',e.dataset.iassign));T('[data-ivoir]',e=>voirInterv(e.dataset.ivoir));
  T('[data-conflit]',e=>voirConflit(...e.dataset.conflit.split('|')));T('[data-notifs]',()=>ecranNotifs());T('[data-rcal]',e=>openResa(e.dataset.rcal));
  T('[data-ifl]',e=>{S.fi=e.dataset.ifl;render()});T('[data-tkf]',e=>{S.tf=e.dataset.tkf;render()});T('[data-tv]',e=>{S.tv=e.dataset.tv;render()});
  const W=()=>(S.data&&S.data.work)||{interventions:[],taches:[]};
  const setT=async(id,patch)=>{const k=W().taches.find(x=>x.id===id);if(!k)return;Object.assign(k,patch);await enqueue('setTache',Object.assign({id},patch));if(S.view==='list')render()};
  T('[data-tdone]',e=>{const id=e.dataset.tdone,k=W().taches.find(x=>x.id===id);if(!k)return;if(k.id==='…'){toast('Tâche en cours d’envoi');return}
    if(k.statut==='Faite'){setT(id,{statut:'À faire'});return}
    const av=k.statut,l=e.closest('.lig');e.firstChild.classList.add('on');setTimeout(()=>{if(l&&!calme()){l.style.maxHeight=l.offsetHeight+'px';l.classList.add('sort')}},260);
    setTimeout(()=>{setT(id,{statut:'Faite'});toast('Tâche faite'+SUITE(),6000,()=>setT(id,{statut:av}))},calme()?0:560)});
  document.querySelectorAll('.kc[draggable]').forEach(e=>{e.ondragstart=ev=>{ev.dataTransfer.setData('text/plain',e.dataset.kid);e.classList.add('drag')};e.ondragend=()=>e.classList.remove('drag')});
  document.querySelectorAll('.kcol').forEach(c=>{c.ondragover=ev=>{ev.preventDefault();c.classList.add('over')};c.ondragleave=()=>c.classList.remove('over');
    c.ondrop=ev=>{ev.preventDefault();c.classList.remove('over');const id=ev.dataTransfer.getData('text/plain'),k=W().taches.find(x=>x.id===id);if(k&&k.statut!==c.dataset.kcol)setT(id,{statut:c.dataset.kcol})}});
  T('[data-topen]',e=>openTache(e.dataset.topen));
  if($('#tdet'))$('#tdet').onclick=()=>openTache('new',{titre:$('#ttitre').value.trim(),echeance:$('#tdate').value});
  if($('#ttitre'))$('#ttitre').onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();$('#tadd').click()}};
  document.querySelectorAll('[data-tstat]').forEach(e=>{e.onclick=x=>x.stopPropagation();e.onchange=()=>setT(e.dataset.tstat,{statut:e.value})});
  if($('#tadd'))$('#tadd').onclick=async()=>{const titre=$('#ttitre').value.trim();if(!titre){toast('Donnez un titre à la tâche');return}
    const w=S.data.work=S.data.work||{interventions:[],taches:[]};
    w.taches.push({id:'…',titre,echeance:$('#tdate').value,responsable:S.me.id,statut:'À faire',logement:'',intervention:''});
    await enqueue('addTache',{titre,echeance:$('#tdate').value});toast('Tâche ajoutée'+SUITE(),3000);render()}}

const NAV=[['Ma journée','Journée','jour'],['Calendrier','Calendrier','cal'],['Ménages','Ménages','men'],['Logements','Logements','cle'],['Plus','Plus','menu']],T_PR=['Haute','Normale','Basse'];
const rang=()=>{const i=NAV.findIndex(x=>x[0]===S.tab);return i<0?4:i};
function navHtml(){const d=S.data,n=d?{'Ma journée':pointsDe(d).length,'Ménages':d.menages.filter(m=>m.statut==='À affecter').length}:{},k=rang();
  return `<nav class="nb" aria-label="Rubriques"><div><i class="tr"></i>${NAV.map((x,i)=>`<button type="button" data-tab="${x[0]}" ${i===k?'aria-current="page"':''}>${I(x[2])}${x[1]}${n[x[0]]?`<em>${n[x[0]]>99?'99+':n[x[0]]}</em>`:''}</button>`).join('')}</div></nav>`}

/* ===== Fiche tâche (formulaire complet + commentaires) ===== */
function fmtStamp(s){const [a,b]=String(s||'').split(' ');return a?fmtDate(a)+(b?' à '+b:''):''}
function nowStamp(){const n=new Date(),p=x=>String(x).padStart(2,'0');return n.getFullYear()+'-'+p(n.getMonth()+1)+'-'+p(n.getDate())+' '+p(n.getHours())+':'+p(n.getMinutes())}
function openTache(id,pre){const d=S.data;if(!d)return;
  const k=id==='new'?Object.assign({id:'new',titre:'',priorite:'Normale',statut:'À faire',echeance:d.today,responsable:S.me.id,logementId:'',details:'',contact:'',tel:'',email:'',com:[]},pre||{}):((d.work||{}).taches||[]).find(x=>x.id===id);
  if(!k||k.id==='…')return;S.detail=k;S.view='detail';paintTache()}
const escRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function mentionHtml(txt){const P=((S.data||{}).work||{}).people||[];let h=esc(txt);if(!P.length)return h;
  const ns=P.map(p=>p.nom).sort((a,b)=>b.length-a.length).map(n=>escRe(esc(n)));
  return h.replace(new RegExp('(^|\\s)@('+ns.join('|')+')(?![\\p{L}\\p{N}])','giu'),(m,s,n)=>{const p=P.find(x=>esc(x.nom).toLowerCase()===n.toLowerCase());return s+'<span class="mention '+(p&&p.id===S.me.id?'mm':'')+'">@'+n+'</span>'})}
function mentionIdsC(txt){const P=((S.data||{}).work||{}).people||[],out=[];let low=' '+txt.toLowerCase();
  P.slice().sort((a,b)=>b.nom.length-a.nom.length).forEach(p=>{const tag='@'+p.nom.toLowerCase();let i=low.indexOf(tag);while(i>=0){const nx=low.charAt(i+tag.length);if(!/[a-z0-9@À-ſ]/.test(low.charAt(i-1))&&(nx===''||!/[a-z0-9\u00c0-\u017f]/.test(nx))){if(!out.includes(p.id))out.push(p.id);low=low.slice(0,i)+' '.repeat(tag.length)+low.slice(i+tag.length);break}i=low.indexOf(tag,i+1)}});return out}
const mentionedMe=k=>k.statut!=='Faite'&&(k.com||[]).some(a=>(a.ment||[]).includes(S.me.id)&&a.par!==S.me.nom);
function feedHtml(k){const c=k.com||[];
  return `<h2>${c.length?c.length+' commentaire'+(c.length>1?'s':''):'Commentaires'}</h2><div class="fil" id="fil">${c.length?c.map(a=>`<div class="bub ${a.par===S.me.nom?'me':''}">${avatar(a.par)}<div><div class="bh"><b>${esc(a.par)}</b> <span class="mute">${esc(fmtStamp(a.date))}</span></div><div class="bt">${mentionHtml(a.txt)}</div></div></div>`).join(''):'<p class="mute">Aucun échange pour l\'instant.</p>'}</div>
  <div class="mwrap"><div class="mpop" id="mpop" hidden></div><textarea id="tnote" rows="3" maxlength="2000" aria-label="Commentaire" placeholder="Écrire un commentaire, @ pour mentionner"></textarea></div><div style="display:flex;justify-content:space-between;margin-top:8px"><button class="btn ghost" id="tat" type="button" style="width:auto">@ Mentionner</button><button class="btn or" id="tcom" type="button" style="width:auto">Commenter</button></div>`}
function paintTache(){
  const d=S.data,k=S.detail,isNew=k.id==='new',w=d.work||{},P=w.people||[],Lg=d.logements||[];
  const el=panneau();
  const opt=(v,l,sel)=>`<option value="${esc(v)}" ${sel?'selected':''}>${esc(l)}</option>`;
  el.innerHTML=barre(isNew?'Nouvelle tâche':k.titre,isNew?'':pill(k.statut),k.creePar?`<p>Créée par ${esc(k.creePar)}${k.creeLe?' le '+esc(fmtStamp(k.creeLe)):''}</p>`:'')+`<div class="body">
  <form class="tform" id="tf">
   <label class="fld full">Tâche<input class="field" id="f-titre" maxlength="200" value="${esc(k.titre)}"></label>
   <label class="fld">Priorité<select class="field" id="f-prio">${T_PR.map(x=>opt(x,x,k.priorite===x)).join('')}</select></label>
   <label class="fld">Statut<select class="field" id="f-stat">${ST_T.map(x=>opt(x,x,k.statut===x)).join('')}</select></label>
   <label class="fld">Attribuée à<select class="field" id="f-who">${opt('','— à attribuer —',!k.responsable)}${P.map(p=>opt(p.id,p.nom,k.responsable===p.id)).join('')}</select></label>
   <label class="fld">Échéance<input class="field" id="f-date" type="date" value="${esc(k.echeance||'')}"></label>
   ${isNew||k.statut==='Faite'?'':`<div class="fld full">Reporter<div class="puces">${[['À demain',1],['Lundi',0],['Dans une semaine',7]].map(x=>`<button type="button" data-rep="${x[1]}" aria-pressed="false">${x[0]}</button>`).join('')}</div></div>`}
   <label class="fld full">Logement concerné<select class="field" id="f-log">${opt('','— aucun —',!k.logementId)}${Lg.map(l=>opt(l.id,l.nom,k.logementId===l.id)).join('')}</select></label>
   <label class="fld">Contact<input class="field" id="f-contact" maxlength="120" value="${esc(k.contact)}" placeholder="Prénom Nom"></label>
   <label class="fld"><span>Téléphone ${k.tel?`<a href="tel:${esc(String(k.tel).replace(/\s/g,''))}">appeler</a>`:''}</span><input class="field" id="f-tel" type="tel" maxlength="40" value="${esc(k.tel)}"></label>
   <label class="fld full"><span>E-mail ${k.email?`<a href="mailto:${esc(k.email)}">écrire</a>`:''}</span><input class="field" id="f-email" type="email" maxlength="120" value="${esc(k.email)}"></label>
   <label class="fld full">Détails<textarea id="f-det" rows="4" maxlength="2000">${esc(k.details)}</textarea></label>
   <div class="fld full rb"><button class="btn or" id="f-save" type="button">${isNew?'Ajouter la tâche':'Enregistrer'}</button>${isNew?'':`<button class="btn ghost" id="f-done" type="button">${k.statut==='Faite'?'Rouvrir':'Marquer faite'}</button>`}</div>
  </form>${isNew?'<p class="mute">Les commentaires s\'ouvrent une fois la tâche créée.</p>':'<div id="tfeed">'+feedHtml(k)+'</div>'}</div>`;
  el.querySelectorAll('[data-rep]').forEach(b=>b.onclick=()=>{const t=S.data.today,n=+b.dataset.rep;$('#f-date').value=addDays(t,n||((8-new Date(t+'T12:00:00').getDay())%7||7));el.querySelectorAll('[data-rep]').forEach(x=>x.setAttribute('aria-pressed',x===b))});
  const close=()=>{oter(el);S.view='list';S.detail=null;render()};
  $('#back').onclick=close;
  $('#f-save').onclick=async()=>{
    const v={titre:$('#f-titre').value.trim(),priorite:$('#f-prio').value,statut:$('#f-stat').value,responsable:$('#f-who').value,echeance:$('#f-date').value,logement:$('#f-log').value,contact:$('#f-contact').value.trim(),tel:$('#f-tel').value.trim(),email:$('#f-email').value.trim(),details:$('#f-det').value.trim()};
    if(!v.titre){toast('Donnez un titre à la tâche');return}
    if(v.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)){toast('E-mail invalide');return}
    if(!/^[0-9 +().\-]*$/.test(v.tel)){toast('Téléphone invalide : chiffres, espaces et + seulement');return}
    const wk=S.data.work=S.data.work||{interventions:[],taches:[],people:[]},lg=(S.data.logements||[]).find(l=>l.id===v.logement),ln=lg?lg.nom:'';
    if(isNew){wk.taches.push(Object.assign({},v,{id:'…',creePar:S.me.nom,com:[],intervention:'',logementId:v.logement,logement:ln}));await enqueue('addTache',v);toast('Tâche ajoutée'+(S.online?'':', sera envoyée au retour du réseau'),2500)}
    else{const cur={titre:k.titre,priorite:k.priorite,statut:k.statut,responsable:k.responsable||'',echeance:k.echeance||'',logement:k.logementId||'',contact:k.contact||'',tel:k.tel||'',email:k.email||'',details:k.details||''};
      const patch={};Object.keys(v).forEach(x=>{if(v[x]!==cur[x])patch[x]=v[x]});
      if(!Object.keys(patch).length){toast('Aucun changement',1500);close();return}
      Object.assign(k,v,{logementId:v.logement,logement:ln});await enqueue('setTache',Object.assign({id:k.id},patch));toast('Enregistré'+(S.online?'':', sera envoyé au retour du réseau'),2500)}
    close()};
  if($('#f-done'))$('#f-done').onclick=async()=>{const st=k.statut==='Faite'?'À faire':'Faite';k.statut=st;await enqueue('setTache',{id:k.id,statut:st});toast(st==='Faite'?'Tâche terminée':'Tâche rouverte',1800);close()};
  bindFeed(k)}
function bindFeed(k){const send=async()=>{const n=$('#tnote');if(!n)return;const txt=n.value.trim();if(!txt)return;
    k.com=(k.com||[]).concat([{id:'…',par:S.me.nom,date:nowStamp(),txt,ment:mentionIdsC(txt)}]);await enqueue('addCommentaire',{tache:k.id,txt});
    $('#tfeed').innerHTML=feedHtml(k);bindFeed(k);const f=$('#fil');if(f)f.scrollTop=f.scrollHeight;toast('Commentaire ajouté'+(S.online?'':', sera envoyé au retour du réseau'),2000)};
  const n=$('#tnote'),pop=$('#mpop'),P=((S.data.work||{}).people||[]);let act=0,cur=[];
  const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const closeP=()=>{if(pop){pop.hidden=true;cur=[]}};
  const pick=p=>{const pos=n.selectionStart,b=n.value.slice(0,pos),a=n.value.slice(pos),m=b.match(/(^|\s)@([^\s@]*)$/),ins='@'+p.nom+' ';
    n.value=(m?b.slice(0,b.length-m[0].length)+m[1]:b)+ins+a;const c=(m?b.length-m[0].length+m[1].length:b.length)+ins.length;n.focus();n.setSelectionRange(c,c);closeP()};
  const showP=()=>{if(!n||!pop)return;const m=n.value.slice(0,n.selectionStart).match(/(^|\s)@([^\s@]*)$/);if(!m){closeP();return}
    const q=norm(m[2]);cur=P.filter(p=>p.id!==S.me.id||true).filter(p=>norm(p.nom).includes(q)).slice(0,6);if(!cur.length){closeP();return}
    act=Math.min(act,cur.length-1);pop.innerHTML=cur.map((p,i)=>`<button type="button" data-mi="${i}" class="${i===act?'on':''}">${avatar(p.nom)}<span>${esc(p.nom)} <small>${esc(p.role)}</small></span></button>`).join('');pop.hidden=false;
    pop.querySelectorAll('[data-mi]').forEach(b=>b.onmousedown=e=>{e.preventDefault();pick(cur[+b.dataset.mi])})};
  if($('#tcom'))$('#tcom').onclick=send;
  if($('#tat'))$('#tat').onclick=()=>{const pos=n.selectionStart,b=n.value.slice(0,pos),sp=b&&!/\s$/.test(b)?' ':'';n.value=b+sp+'@'+n.value.slice(pos);const c=pos+sp.length+1;n.focus();n.setSelectionRange(c,c);act=0;showP()};
  if(n){n.oninput=()=>{act=0;showP()};n.onclick=showP;n.onblur=()=>setTimeout(closeP,150);
    n.onkeydown=e=>{if(pop&&!pop.hidden&&cur.length){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();act=(act+(e.key==='ArrowDown'?1:cur.length-1))%cur.length;showP();return}
      if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();pick(cur[act]);return}if(e.key==='Escape'){e.preventDefault();closeP();return}}
      if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();send()}}}
  const f=$('#fil');if(f)f.scrollTop=f.scrollHeight}

/* ===== Fenêtre de détail d'un ménage (plein écran, sortie toujours visible) ===== */
async function openDetail(id){
  let det=null;const att=await enAttente(id),loc=att.length?await DB.get('d:'+id):null;
  if(att.length&&!S.localPhotos[id]){const ph=att.filter(o=>o.action==='addPhoto').map(o=>o.payload.data);if(ph.length)S.localPhotos[id]=ph}
  if(loc)det=loc;else try{const r=await server('api',S.token,{action:'menageDetail',payload:{id}});
    if(r.ok){det=r.data;await DB.set('d:'+id,det)}else if(r.session){await logout(true);return}else{toast(r.error);return}
  }catch(e){S.online=false;det=await DB.get('d:'+id);if(!det){toast('Hors ligne : fiche non gardée sur ce téléphone');return}}
  if(!S.token)return;
  S.detail=det;S.view='detail';paintDetail()}
/* La liste montre tout de suite ce qui vient d'être fait, même sans réseau. */
function closeSheet(){oter($('#sheet'));const d=S.detail,m=d&&d.points&&((S.data||{}).menages||[]).find(x=>x.id===d.id);S.view='list';S.detail=null;
  if(m){Object.assign(m,{statut:d.statut,photos:d.photos,coches:etatPts(d)[0]});DB.set('cache',{role:S.me.role,data:S.data})}
  if(S.data)render();loadList(true)}
const photosHtml=(d,loc,ajout)=>`<div class="photos" id="phs">${ajout?`<button type="button" id="addph" aria-label="Prendre une photo">${I('pho',30)}</button>`:''}${d.photos&&!loc.length?`<div class="ph">${d.photos} photo${d.photos>1?'s':''}</div>`:''}${loc.map(u=>`<img src="${u}" alt="">`).join('')}</div>`;
const etatPts=d=>{const n=d.points.filter(p=>p.coche).length;return [n,d.points.length,d.points.length?n/d.points.length:0]};
function paintDetail(){
  const d=S.detail,isG=gere(),live=d.statut==='En cours',locked=isG||d.statut!=='En cours';
  const loc=S.localPhotos[d.id]||[],el=panneau(),e=etatPts(d),n=isG&&d.agent?nomAgent(S.data,d.agent):'';
  const pts=d.points.map(p=>`<label class="check ${p.coche?'done':''}"><input type="checkbox" data-pt="${esc(p.id)}" ${p.coche?'checked':''} ${locked?'disabled':''}><span>${esc(p.texte)}</span></label>`).join('');
  el.innerHTML=barre(d.logement.nom,d.statut==='Terminé'?pill(d.statut):'',`<p>${d.id===EXO?'Exercice':jourTxt(d.date,S.data&&S.data.today)}${d.logement.adresse?', '+esc(d.logement.adresse):''}</p>`)+`<div class="body">
  ${isG?`<div class="bloc" style="margin-bottom:14px">${lig(n?esc(n):'Personne pour l’instant',esc({'À affecter':'À confier','Affecté':'Ménage confié'}[d.statut]||d.statut),{av:n?avatar(n):'',i:'men',k:'o',btn:['À affecter','Affecté'].includes(d.statut)?`<button type="button" class="btn ${n?'ghost':'or'} min" id="dconf">${n?'Changer':'Confier'}</button>`:''})}</div>`:''}
  ${accesHtml(d.code,d.consignes,d.logement.adresse)}
  <h2><span id="nb">${e[0]} sur ${e[1]}</span></h2><div class="av2"><i style="--p:${e[2]}"></i></div><div class="bloc">${pts}</div>
  <h2>Photos</h2>${photosHtml(d,loc,!isG&&live)}
  <h2>Linge manquant</h2><textarea id="linge" aria-label="Linge manquant" ${locked?'disabled':''} placeholder="Ex. 2 serviettes, 1 drap housse">${esc(d.linge||'')}</textarea></div>
  ${isG||!['Affecté','En cours'].includes(d.statut)?'':`<div class="foot">${live?'<button type="button" class="btn or" id="fin">Terminer le ménage</button>':'<button type="button" class="btn or" id="start">Démarrer le ménage</button>'}</div>`}`;
  $('#back').onclick=closeSheet;if($('#dconf'))$('#dconf').onclick=()=>choisir('m',d.id);
  if(isG&&d.photos){/* la gestion peut charger les photos à la demande */const b=document.createElement('button');b.className='btn ghost';b.style.marginTop='10px';b.textContent='Voir les photos';b.onclick=()=>loadPhotos(d);$('#phs').after(b)}
  /* Mise à jour sur place : la coche se dessine et la barre avance, sans refaire la fiche. */
  el.querySelectorAll('[data-pt]').forEach(c=>c.onchange=()=>{const p=d.points.find(x=>x.id===c.dataset.pt);p.coche=c.checked;c.closest('.check').classList.toggle('done',c.checked);const x=etatPts(d);$('#nb').textContent=x[0]+' sur '+x[1];el.querySelector('.av2 i').style.setProperty('--p',x[2]);saveProgress()});
  if($('#linge'))$('#linge').onchange=saveProgress;
  const refaire=()=>{const y=el.scrollTop;paintDetail();el.scrollTop=y};
  if($('#start'))$('#start').onclick=async()=>{d.statut='En cours';await enqueue('startMenage',{id:d.id});await DB.set('d:'+d.id,d);refaire()};
  if($('#addph'))$('#addph').onclick=async()=>{const u=await pickPhoto();if(!u)return;(S.localPhotos[d.id]=S.localPhotos[d.id]||[]).push(u);d.photos=(d.photos||0)+1;await enqueue('addPhoto',{id:d.id,data:u});await DB.set('d:'+d.id,d);refaire()};
  const finir=async()=>{if($('#fin'))$('#fin').disabled=true;await saveProgress();d.statut='Terminé';await enqueue('finishMenage',{id:d.id});await DB.set('d:'+d.id,d);const nom=d.logement.nom,exo=d.id===EXO;closeSheet();if(!exo)ecranPret(nom)};
  if($('#fin'))$('#fin').onclick=()=>{const r=d.points.filter(p=>!p.coche).length;if(!r){finir();return}
    const t=tiroir(`<h2>Il reste ${r} point${r>1?'s':''}</h2><p class="mute">Vous pouvez terminer quand même, le gestionnaire verra ce qui manque.</p><button type="button" class="btn or big" data-non>Revenir à la liste</button><button type="button" class="btn ghost big" id="fin-oui">Terminer quand même</button>`);$('#fin-oui').onclick=()=>{oter(t);finir()}}
}
function ecranPret(nom){const e=document.createElement('div');e.id='pret';e.className='pret';e.setAttribute('role','dialog');e.innerHTML=`<i></i>${CLE}<h2>${esc(nom)} est prêt</h2><p>La clé est au tableau. ${S.online&&navigator.onLine?'Le gestionnaire le voit dans son appli.':'Le gestionnaire le verra dès le retour du réseau.'}</p><button type="button" class="btn or" id="pret-ok">Revenir à mes ménages</button>`;document.body.appendChild(e);$('#pret-ok').onclick=()=>e.remove();retourPossible()}
async function saveProgress(){const d=S.detail;if(!d||d.statut!=='En cours')return;
  await enqueue('saveProgress',{id:d.id,coches:d.points.filter(p=>p.coche).map(p=>p.id),linge:($('#linge')||{}).value||d.linge||''});if($('#linge'))d.linge=$('#linge').value;await DB.set('d:'+d.id,d)}
async function loadPhotos(d){toast('Chargement des photos…');const box=$('#phs');box.innerHTML='';
  for(const fid of d.photoIds||[]){try{const r=await server('api',S.token,{action:'getPhoto',payload:{fileId:fid}});if(r.ok)box.insertAdjacentHTML('beforeend',`<img src="${r.data}" alt="">`)}catch(e){toast('Hors ligne');break}}}

/* ===== Ma journée (gestion) : le tableau de clés, puis ce qui demande une action ===== */
/* État d'un logement aujourd'hui. À nettoyer : son dernier ménage prévu n'est pas terminé et personne n'y est entré depuis. */
function etatCle(d,l){const t=d.today,rs=((d.plan||{}).resas||[]).filter(r=>r.logement===l.id),m=d.menages.filter(x=>x.logement.id===l.id&&x.date<=t&&x.statut!=='Annulé').sort((a,b)=>a.date<b.date?1:-1)[0];
  if(m&&m.statut!=='Terminé'&&!rs.some(r=>r.start>=m.date&&r.start<t))return ['men',m.statut==='En cours'?'En ménage':'À nettoyer'];
  const r=rs.find(x=>x.start<=t&&t<x.end);return r?['occ',r.bloc||r.canal==='Blocage'?'Bloqué':'Occupé']:['lib','Libre']}
const nomCourt=n=>{const c=n.replace(/^(studio|appartement|maison|villa|loft|chambre|[tf]\d)\s+(?=\S{3})/i,'');return c[0].toUpperCase()+c.slice(1)};
function clesHtml(d){const L=lgts();return L.length?`<div class="tab ${L.length>4?'long':''}">${L.map((l,i)=>{const e=etatCle(d,l);return `<button type="button" class="cle ${e[0]}" style="--i:${Math.min(i,8)}" data-lopen="${esc(l.id)}" aria-label="${esc(l.nom)}, ${e[1]}">${CLE}<b>${esc(nomCourt(l.nom))}</b><span>${e[1]}</span></button>`}).join('')}</div>`:''}
/* Tout ce qui attend une décision, du plus pressé au moins pressé. Les ménages lointains sont résumés. */
function pointsDe(d){
  const t=d.today,a=d.alertes||{},w=d.work||{},l=[],max=addDays(t,7);
  (a.overlaps||[]).forEach(p=>{const r=((d.plan||{}).resas||[]).find(x=>p.includes(x.id));l.push(lig('Dates en double',r?esc(nomLogement(d,r.logement)+', '+sejour(d,p[0])+' et '+sejour(d,p[1])):'',{i:'ale',k:'r',a:`data-conflit="${esc(p.join('|'))}"`}))});
  (w.interventions||[]).filter(i=>i.statut!=='Clôturée'&&(!i.agent||i.urgence==='Haute'&&i.statut!=='En cours')).sort((x,y)=>(x.urgence==='Haute'?0:1)-(y.urgence==='Haute'?0:1)).forEach(i=>l.push(intervLig(d,i,true)));
  const M=d.menages.filter(m=>m.statut==='À affecter'&&m.date>=t).sort((x,y)=>x.date<y.date?-1:1),pres=M.filter(m=>m.date<=max),loin=M.length-pres.length;
  pres.forEach(m=>l.push(lig('Ménage à confier',esc(m.logement.nom)+', '+jourMin(m.date,t),{i:'men',k:'o',a:`data-open="${esc(m.id)}"`,btn:menageBtn(d,m),id:m.id})));
  if(loin)l.push(lig(loin+(pres.length?' autre':'')+(pres.length&&loin>1?'s':'')+' ménage'+(loin>1?'s':'')+' à confier','Dans plus d’une semaine',{i:'men',a:'data-confier-tout'}));
  (a.staleSyncs||[]).forEach(s=>{const x=synchroTexte(s);l.push(lig(x[0],esc(nomLogement(d,s.logement)+x[1]),{i:'cal',k:'r',a:`data-lopen="${esc(s.logement)}"`}))});
  confAlertes(d).forEach(x=>l.push(lig(esc(x.titre),esc(nomLogement(d,x.id)+' : '+x.texte),{i:'cle',k:'o',a:`data-lopen="${esc(x.id)}"`})));
  (w.taches||[]).filter(k=>k.statut!=='Faite'&&k.echeance&&k.echeance<=t).forEach(k=>l.push(lig(esc(k.titre),k.echeance<t?'Tâche en retard depuis le '+fmtDate(k.echeance):'Tâche pour aujourd’hui',{i:'tac',k:k.echeance<t?'r':'o',a:`data-topen="${esc(k.id)}"`})));
  return l}
function journeeHtml(d){
  const t=d.today,R=(d.plan||{}).resas||[],pts=pointsDe(d),dbl=doublonsListe(d),v=r=>r.voyageur?' de '+esc(r.voyageur):'';
  const j=R.filter(r=>r.end===t&&!r.bloc).map(r=>lig('Départ'+v(r),esc(nomLogement(d,r.logement)+', '+r.canal),{i:'dep',a:`data-lopen="${esc(r.logement)}"`}))
    .concat(d.menages.filter(m=>m.date===t&&!['Annulé','À affecter'].includes(m.statut)).map(m=>lig(m.statut==='Terminé'?'Ménage terminé':m.statut==='En cours'?'Ménage en cours':'Ménage par '+esc(nomAgent(d,m.agent)),esc(m.logement.nom)+(m.statut==='En cours'?`, ${m.coches} points sur ${m.total}`:''),{i:m.statut==='Terminé'?'ok':'men',a:`data-open="${esc(m.id)}"`})))
    .concat(R.filter(r=>r.start===t&&!r.bloc).map(r=>lig('Arrivée'+v(r),esc(nomLogement(d,r.logement)+', '+r.canal)+(r.caution?', caution : '+esc(r.caution.toLowerCase()):''),{i:'arr',a:`data-lopen="${esc(r.logement)}"`})));
  if(!lgts().length)return page(tete(jourTxt(t),'',{d:cloche()}),'<h2>Bienvenue</h2><p>Ajoutez votre premier logement : sa clé s’accrochera au tableau.</p><button type="button" class="btn or big" data-newlog>Ajouter un logement</button>');
  return page(tete(jourTxt(t),'',{d:cloche()},clesHtml(d)),`<h2>${pts.length?pts.length+' point'+(pts.length>1?'s':'')+' à régler':'Tout est réglé'}</h2>${bloc(pts)||'<p class="mute">Les prochaines alertes s’afficheront ici.</p>'}<h2>Aujourd’hui</h2>${bloc(j)||'<p class="mute">Ni arrivée, ni départ, ni ménage.</p>'}${dbl.length?'<h2>À vérifier</h2>'+bloc(dbl):''}`)}

/* ===== Calendrier global et fiches logement (gestion) ===== */
function addDays(s,n){const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
/* Alertes en clair : nom du logement, plateformes et dates plutôt que des identifiants. */
function nomLogement(d,id){return ((((d.plan||{}).logements||[]).find(l=>l.id===id))||{}).nom||id}
function sejour(d,id){const r=((d.plan||{}).resas||[]).find(x=>x.id===id);return r?r.canal+' du '+fmtDate(r.start)+' au '+fmtDate(r.end):id}
function synchroTexte(s){const c=s.canal?' ('+s.canal+')':'';return s.etat==='jamais'?['Calendrier jamais lu',c+' : vérifiez le lien']:s.etat==='vide'?['Calendrier vide',c+' : réservations conservées 24 h, vérifiez sur la plateforme']:['Synchro en panne',c+' depuis '+s.heures+' h']}
function confAlertes(d){return (d.conformite||[]).flatMap(v=>v.alertes.map(a=>({id:v.id,titre:a.titre,texte:a.texte})))}
/* Mêmes dates sur deux plateformes : information à vérifier, hors compteur d'alertes. */
function doublonsListe(d){return ((d.alertes||{}).doublons||[]).map(p=>{const r=((d.plan||{}).resas||[]).find(x=>p.includes(x.id));
  return r?lig('Mêmes dates sur deux plateformes',esc(nomLogement(d,r.logement)+', du '+fmtDate(r.start)+' au '+fmtDate(r.end)+'. Une plateforme recopie souvent la réservation de l’autre. Si ce sont deux voyageurs différents, annulez-en une.'),{i:'cal'}):''}).filter(Boolean)}
const COLJ=48;
function calendrierHtml(d){
  const p=d.plan||{resas:[],logements:[]},n=14,t=d.today,start=addDays(t,S.cal||0),days=[];for(let i=0;i<n;i++)days.push(addDays(start,i));
  const pos=x=>dNum(x)-dNum(start);let k=0;
  const place=(a,b)=>{const g=Math.max(0,pos(a)*COLJ+COLJ/2),f=Math.min(n*COLJ,pos(b)*COLJ+COLJ/2);return [g,f-g]};
  const rangs=p.logements.map(l=>{
    const rs=p.resas.filter(r=>r.logement===l.id&&pos(r.end)>=0&&pos(r.start)<n).sort((a,b)=>a.start<b.start?-1:1),pr=rs.filter(r=>!r.bloc),cx=[],pad={};
    pr.forEach((a,i)=>pr.slice(i+1).forEach(b=>{if(b.start<a.end){const f=a.end<b.end?a.end:b.end,q=place(b.start,f);if(q[1]>0){cx.push([a.id,b.id,q]);pad[b.id]=q[1]+10}}}));
    return `<div class="rang"><button type="button" data-lopen="${esc(l.id)}">${esc(l.nom)}</button><div class="piste">${days.map(x=>`<button type="button" class="${x===t?'auj':''}" data-jour="${x}" data-jl="${esc(l.id)}" aria-label="${esc(l.nom)}, ${jourMin(x)}"></button>`).join('')}${rs.map(r=>{const q=place(r.start,r.end),bl=r.bloc||r.canal==='Blocage';return `<button type="button" class="sej ${bl?'blo':r.manuelle?'dir':''}" style="left:${q[0]+1}px;width:${Math.max(6,q[1]-2)}px;--i:${k++};${pad[r.id]?'padding-left:'+pad[r.id]+'px;':''}" data-rcal="${esc(r.id)}">${bl?'Bloqué':esc(r.canal)+(r.voyageur?', '+esc(r.voyageur):'')}</button>`}).join('')}${cx.map(c=>`<button type="button" class="conf" style="left:${c[2][0]}px;width:${c[2][1]}px" data-conflit="${esc(c[0]+'|'+c[1])}" aria-label="Dates en double"></button>`).join('')}</div><div class="mens">${d.menages.filter(m=>m.logement.id===l.id&&m.statut!=='Annulé'&&pos(m.date)>=0&&pos(m.date)<n).map(m=>`<span class="${m.statut==='À affecter'?'r':''}" style="left:${pos(m.date)*COLJ}px">${I(m.statut==='Terminé'?'ok':'men',20)}</span>`).join('')}</div></div>`}).join('');
  return page(tete('Calendrier','',{d:rd('add','data-newresa=""','Ajouter une réservation')}),`<div class="calnav">${rd('ret','data-cal="-7"','Semaine précédente')}<button type="button" class="btn ghost min" data-cal="0">Aujourd’hui</button>${rd('suiv','data-cal="7"','Semaine suivante')}</div>
  ${p.logements.length?`<div class="calwrap"><div><div class="jours">${days.map(x=>`<div class="${x===t?'auj':''}">${['di','lu','ma','me','je','ve','sa'][new Date(x+'T12:00:00').getDay()]}<b>${+x.slice(8)}</b></div>`).join('')}</div>${rangs}</div></div><p class="mute leg"><span>${I('men',18)}Ménage confié</span><span class="rouge">${I('men',18)}Ménage à confier</span></p><p class="mute">Touchez un jour libre pour ajouter une réservation, un séjour pour l’ouvrir.</p>`:'<div class="empty">Ajoutez d’abord un logement.</div>'}`)}
function logementsHtml(d){const L=lgts(),st=((d.alertes||{}).staleSyncs||[]).map(s=>s.logement);
  return page(tete('Logements',L.length?L.length+' logement'+(L.length>1?'s':''):'',{d:rd('add','data-newlog','Ajouter un logement')}),(bloc(L.map(l=>{const e=etatCle(d,l),x=st.includes(l.id);return lig(esc(l.nom),x?'Calendrier à vérifier':e[1]+(l.proprio?', pour '+esc(l.proprio):''),{i:'cle',k:x?'r':e[0]==='occ'?'':'o',sr:x,a:`data-lopen="${esc(l.id)}"`})}))||'<div class="empty">Aucun logement. Touchez le + pour ajouter le premier.</div>')+(L.length&&d.conformite?'<button type="button" class="btn ghost big" data-export>Décompte des jours loués</button>':''))}
function openLogement(id){const l=lgts().find(x=>x.id===id);if(!l)return;S.detail=l;S.view='detail';paintLogement()}
function paintLogement(){
  const d=S.data,l=S.detail,p=d.plan||{resas:[]},t=d.today;
  const rs=p.resas.filter(r=>r.logement===l.id&&r.end>=t).sort((a,b)=>a.start<b.start?-1:1);
  const ms=d.menages.filter(m=>m.logement.id===l.id&&m.date>=t&&m.statut!=='Annulé');
  const is=((d.work||{}).interventions||[]).filter(i=>i.logement.id===l.id&&i.statut!=='Clôturée');
  const stale=((d.alertes||{}).staleSyncs||[]).some(s=>s.logement===l.id),act=()=>l.icalActif!==false?(l.synchro?'Lus le '+esc(l.synchro):'Pas encore lus'):'Lecture arrêtée : aucune réservation importée',el=panneau();
  const suite=(L,n)=>L.length>n?bloc(L.slice(0,n))+`<details><summary class="btn ghost big" style="margin-top:12px">Voir les ${L.length-n} suivants</summary><div style="height:12px"></div>${bloc(L.slice(n))}</details>`:bloc(L);
  el.innerHTML=barre(l.nom,'',`<p>${esc([l.type,l.adresse].filter(Boolean).join(', ')||'Adresse à compléter')}</p><p>Propriétaire : ${esc(l.proprio||'non renseigné')}</p>`)+`<div class="body">
  ${accesHtml(l.code,l.consignes,l.adresse)}<button type="button" class="btn ghost big" id="ledit" style="margin-top:10px">Modifier la fiche et les calendriers</button>
  ${confHtml(l.id)}
  <h2>Réservations à venir</h2>${suite(rs.map(r=>lig(`Du ${fmtDate(r.start)} au ${fmtDate(r.end)}`,esc(r.bloc?'Bloqué':r.canal)+(r.voyageur?', '+esc(r.voyageur):'')+(r.caution?', caution : '+esc(r.caution.toLowerCase()):''),{i:'cal',a:`data-ropen="${esc(r.id)}"`})),4)||'<p class="mute">Aucune pour l’instant.</p>'}
  ${ms.length?'<h2>Ménages à venir</h2>'+suite(ms.map(m=>lig(jourTxt(m.date,t),esc(nomAgent(d,m.agent)||'Personne pour l’instant'),{i:'men',k:m.agent?'':'o'})),4):''}
  ${is.length?'<h2>Interventions en cours</h2>'+bloc(is.map(i=>lig(esc(i.description),esc(nomAgent(d,i.agent)||'Personne pour l’instant')+(i.urgence==='Haute'?', urgent':''),{i:'out',k:i.urgence==='Haute'?'r':'o'}))):''}
  <h2>Calendriers reliés</h2>${l.ical?`<label class="card ical"><span class="grow"><b>${esc((l.liens||[]).join(' et ')||'Calendrier')}</b><span class="mute" id="licst">${act()}</span>${stale?'<span class="mute rouge" style="display:block">À vérifier : la lecture ne marche plus</span>':''}</span><input type="checkbox" id="lical" class="sw" role="switch" aria-label="Lire les calendriers" ${l.icalActif!==false?'checked':''}></label>`:'<p class="mute">Aucun. Reliez Airbnb ou Booking depuis « Modifier la fiche et les calendriers ».</p>'}</div><div class="foot"><button type="button" class="btn or" id="lresa">Ajouter une réservation</button></div>`;
  $('#back').onclick=()=>{oter(el);S.view='list';S.detail=null;render()};
  if($('#lical'))$('#lical').onchange=async e=>{const on=e.target.checked;l.icalActif=on;$('#licst').textContent=act();
    await enqueue('setIcal',{id:l.id,actif:on});toast((on?'Calendriers lus à nouveau':'Lecture des calendriers arrêtée')+SUITE(),2500)};
  if($('#lconf'))$('#lconf').onclick=()=>formConformite(l);
  $('#ledit').onclick=()=>formLogement(l);$('#lresa').onclick=()=>formResa({logement:l.id});
  el.querySelectorAll('[data-ropen]').forEach(e=>e.onclick=()=>openResa(e.dataset.ropen))
}
/* ===== Conformité (gestion) : suivi, jamais un avis « en règle » ===== */
const jma=d=>d?d.split('-').reverse().join('/'):'',confDe=id=>((S.data||{}).conformite||[]).find(x=>x.id===id);
function confHtml(id){const v=confDe(id);if(!v)return '';const a=v.annees[0],suit=v.usage==='Résidence principale'&&v.plafond,pc=suit?Math.min(100,Math.round(a.total*100/v.plafond)):0,co=!suit||a.total<v.plafond*.8?'var(--teal)':a.total>v.plafond?'var(--red)':'var(--orange)';
  const L=(k,x)=>`<div class="cl"><span class="mute">${k}</span><span>${x}</span></div>`;
  return `<h2>Conformité</h2>${v.alertes.map(x=>`<div class="alert"><b>${esc(x.titre)}</b> ${esc(x.texte)}</div>`).join('')}
  <div class="card"><div class="grow"><b class="f" style="font-size:24px;color:var(--navy)">${a.total}${suit?' / '+v.plafond:''} jours en ${a.annee}</b><span class="mute">${a.faits} déjà loués, ${a.total-a.faits} réservés${v.usage==='Résidence secondaire'?', pas de plafond suivi':suit?'':', plafond non renseigné'}</span>
  ${suit?`<div class="jauge" role="img" aria-label="${pc} % du plafond"><i style="width:${pc}%;background:${co}"></i></div>`:''}
  ${v.rempli?L('Usage',esc(v.usage))+L('Numéro d’enregistrement',v.numero?esc(v.numero)+(v.numeroOk?'':' <b style="color:var(--red)">format à vérifier</b>'):'non renseigné')+(v.occupant==='Locataire'?L('Accord du propriétaire',v.accord?'signé le '+jma(v.accord):'manquant')+(v.loyer?L('Loyer autorisé',esc(v.loyer)):'')+L('Fin du bail',v.bail?jma(v.bail):'non renseignée'):''):''}</div></div>
  <button type="button" class="btn ghost big" id="lconf" style="margin-top:0">${v.rempli?'Modifier la conformité':'Compléter la conformité'}</button>`}
const AIDE_CONF=`<p class="mute">Cette page aide au suivi. Elle ne remplace ni la mairie, ni votre bail, ni un juriste. Règles officielles : <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F33175" target="_blank" rel="noopener">résidence principale</a>, <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F2043" target="_blank" rel="noopener">résidence secondaire</a>, <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F36010" target="_blank" rel="noopener">sous-location</a>.</p>`;
function formConformite(l){
  const v=confDe(l.id),op=uuid(),an=+S.data.today.slice(0,4),n=x=>x?esc(x):'';
  feuille('Conformité',`<form class="tform">
   <label class="fld full">Vous êtes<select class="field" id="k-occ">${optH('','À préciser',v.occupant)}${optH('Propriétaire','Propriétaire du logement',v.occupant)}${optH('Locataire','Locataire, avec sous-location',v.occupant)}</select></label>
   <label class="fld full">Ce logement est<select class="field" id="k-us">${optH('','À préciser',v.usage)}${optH('Résidence principale','La résidence principale de l’occupant',v.usage)}${optH('Résidence secondaire','Une résidence secondaire ou un investissement',v.usage)}</select></label>
   <div class="fld full" id="k-pri"><label for="k-pl">Plafond de jours par an</label><input class="field" id="k-pl" type="number" inputmode="numeric" min="0" max="366" value="${v.rempli&&v.usage==='Résidence principale'?v.plafond:120}"><span class="mute">120 en général, 90 si la commune l’a décidé. Vérifiez auprès de la mairie. 0 pour ne pas suivre.</span></div>
   <div class="fld full mute" id="k-sec">Pas de plafond annuel, mais un changement d’usage peut être exigé par la commune. Demandez à la mairie avant de louer.</div>
   <div class="fld full"><label for="k-num">Numéro d’enregistrement</label><input class="field" id="k-num" maxlength="45" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${n(v.numero)}"><span class="mute">13 caractères, donné par la commune. À afficher dans chaque annonce si la commune l’exige.</span></div>
   <div class="fld full">Jours loués hors de l’application<div class="rb">${[an,an-1].map(a=>`<label style="flex:1">${a}<input class="field" data-hors="${a}" type="number" inputmode="numeric" min="0" max="366" value="${v.hors[a]||0}" style="width:100%"></label>`).join('')}</div><span class="mute">Par exemple, les séjours d’avant votre inscription ici.</span></div>
   <div class="full tform" id="k-loc" style="margin:0">
    <label class="full"><input type="checkbox" id="k-soc" ${v.social?'checked':''} style="width:22px;height:22px;vertical-align:middle"> C’est un logement social</label>
    <div class="fld full"><label for="k-acc">Accord écrit du propriétaire, signé le</label><input class="field" id="k-acc" type="date" value="${n(v.accord)}"><span class="mute">Il doit porter sur la sous-location et sur son loyer. Gardez le document.</span></div>
    <label class="fld full">Loyer autorisé<input class="field" id="k-loy" maxlength="60" value="${n(v.loyer)}" placeholder="Ex. 60 € par nuit"></label>
    <label class="fld full">Fin du bail<input class="field" id="k-bail" type="date" value="${n(v.bail)}"></label></div>
   <div class="fld full rb"><button class="btn or" id="k-ok" type="button">Enregistrer</button></div></form>${AIDE_CONF}`);
  const voir=()=>{const u=$('#k-us').value;$('#k-pri').style.display=u==='Résidence principale'?'':'none';$('#k-sec').style.display=u==='Résidence secondaire'?'':'none';$('#k-loc').style.display=$('#k-occ').value==='Locataire'?'':'none'};
  $('#k-us').onchange=$('#k-occ').onchange=voir;voir();
  $('#k-ok').onclick=async()=>{const o={id:l.id,occupant:$('#k-occ').value,usage:$('#k-us').value,plafond:$('#k-pl').value,numero:$('#k-num').value,hors:Object.fromEntries([...document.querySelectorAll('[data-hors]')].map(e=>[e.dataset.hors,e.value])),social:$('#k-soc').checked,accord:$('#k-acc').value,loyer:$('#k-loy').value.trim(),bail:$('#k-bail').value};
    if(!o.occupant||!o.usage){toast('Précisez les deux premières lignes');return}
    const r=await direct($('#k-ok'),'setConformite',o,op);if(!r)return;toast('Conformité enregistrée',2000);await loadList(true);openLogement(l.id)}}
/* Décompte d'une année, à remettre à la commune si elle le demande. Aucun nom de voyageur. */
function csvDecompte(x){const q=v=>{let t=String(v==null?'':v);if(/^[=+\-@\t\r]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'},l=[['Logement','Adresse','Numéro d’enregistrement','Usage','Année','Du','Au','Origine','Jours loués']];
  x.logements.forEach(g=>{const b=[g.nom,g.adresse,g.numero,g.usage,x.annee];g.sejours.forEach(s=>l.push(b.concat(jma(s.du),jma(s.au),s.canal,s.jours)));if(g.hors)l.push(b.concat('','','Hors application',g.hors));l.push(b.concat('','','TOTAL',g.total))});
  return '\ufeff'+l.map(r=>r.map(q).join(';')).join('\r\n')}
async function decompte(annee){
  const an=+S.data.today.slice(0,4);feuille('Décompte '+annee,'<p class="mute">Chargement…</p>');
  let r;try{r=await server('api',S.token,{action:'exportConformite',payload:{annee}})}catch(e){r=null}
  if(!$('#sheet')||S.view!=='detail')return;
  if(!r||!r.ok){feuille('Décompte '+annee,`<div class="alert">${esc((r&&r.error)||'Le décompte a besoin du réseau. Réessayez une fois connecté.')}</div>`);return}
  const x=r.data;feuille('Décompte '+annee,`<div class="rb">${[an-1,an,an+1].map(a=>`<button class="btn ${a===annee?'or':'ghost'}" data-an="${a}">${a}</button>`).join('')}</div>
   <p class="mute">Séjours réservés compris, blocages Airbnb et annulations exclus. Une nuit vue sur deux plateformes compte une fois. Booking ne distingue pas un blocage d’une réservation : vérifiez ses lignes.</p>${x.logements.map(g=>`<div class="card"><div class="grow"><b>${esc(g.nom)}</b><span class="mute">${g.sejours.length} séjour${g.sejours.length>1?'s':''}${g.hors?', dont '+g.hors+' jours hors application':''}${g.numero?', '+esc(g.numero):', numéro non renseigné'}</span></div><b>${g.total}${g.plafond?' / '+g.plafond:''} j</b></div>`).join('')}
   <button class="btn or big" id="x-part" type="button">Partager le fichier du décompte</button><p class="mute">Fichier pour Excel ou Numbers, sans aucun nom de voyageur.</p>`);
  document.querySelectorAll('[data-an]').forEach(b=>b.onclick=()=>decompte(+b.dataset.an));
  $('#x-part').onclick=async()=>{const nom='decompte-'+annee+'.csv',f=new File([csvDecompte(x)],nom,{type:'text/csv'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]})}catch(e){if(e.name!=='AbortError')toast('Partage impossible',3000)}return}
    const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=nom;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}}

/* ===== Saisie : réservations, logements, personnes (gestion) ===== */
const SUITE=()=>S.online?'':', sera envoyé au retour du réseau',TYPES=['Studio','T1','T2','T3','T4','Maison','Villa','Loft','Chambre','Appartement'],ROLES=['Ménage','Jardin et entretien','Gestionnaire'];
const optH=(v,l,sel)=>`<option value="${esc(v)}" ${v===sel?'selected':''}>${esc(l)}</option>`;
function feuille(titre,html){
  const el=panneau();el.innerHTML=barre(titre)+`<div class="body">${html}</div>`;el.scrollTop=0;
  S.view='detail';$('#back').onclick=finFeuille}
function finFeuille(){oter($('#sheet'));S.view='list';S.detail=null;render();if(S.pending===0)loadList(true)}
/* Envoi immédiat, pour ce qui a besoin d'une réponse (lien d'accès) ou ne doit pas rester sur le téléphone (lien secret). */
async function direct(btn,action,payload,opId){
  btn.disabled=true;
  try{const r=await server('api',S.token,{opId:opId||uuid(),action,payload});S.online=true;if(r.ok)return r;
    if(r.session){await logout(true);toast('Appareil déconnecté : reconnectez-vous',5000)}else toast(r.error,5000)}
  catch(e){S.online=false;toast('Pas de réseau : rien n’est confirmé. Réessayez une fois connecté.',5000)}
  paintNet();btn.disabled=false;return null}
/* Deuxième appui obligatoire pour ce qui retire quelque chose. */
function confirme(btn,texte){if(btn.dataset.ok)return true;btn.dataset.ok='1';btn.textContent=texte;return false}
function openResa(id){const r=((S.data.plan||{}).resas||[]).find(x=>x.id===id);if(!r)return;if(r.id==='…'){toast('Réservation en cours d’envoi');return}formResa(r)}
function formResa(r){
  const d=S.data,p=d.plan||{resas:[],logements:[]},isNew=!r.id,lib=isNew||r.manuelle,dis=lib?'':'disabled';
  if(!p.logements.length){toast('Ajoutez d’abord un logement');return}
  const s=Object.assign({logement:p.logements[0].id,start:d.today,end:addDays(d.today,1),canal:'Direct',voyageur:'',caution:''},r);
  const canaux=lib?[['Direct','Réservation directe'],['Blocage','Blocage (usage personnel, travaux)'],['Airbnb','Airbnb'],['Booking','Booking']]:[[s.canal,s.canal]];
  feuille(isNew?'Nouvelle réservation':nomLogement(d,s.logement),`${lib?'':'<p class="mute">Réservation importée : les dates et l’annulation se gèrent sur la plateforme.</p>'}
  <form class="tform">
   <label class="fld full">Logement<select class="field" id="r-log" ${isNew?'':'disabled'}>${p.logements.map(l=>optH(l.id,l.nom,s.logement)).join('')}</select></label>
   <label class="fld">Arrivée<input class="field" id="r-a" type="date" value="${esc(s.start)}" ${dis}></label>
   <label class="fld">Départ<input class="field" id="r-d" type="date" value="${esc(s.end)}" ${dis}></label>
   <label class="fld full">Type<select class="field" id="r-c" ${dis}>${canaux.map(c=>optH(c[0],c[1],s.canal)).join('')}</select></label>
   <label class="fld full" data-hote>Voyageur<input class="field" id="r-v" maxlength="120" value="${esc(s.voyageur)}" autocomplete="off"></label>
   <label class="fld full" data-hote>Caution<select class="field" id="r-k">${[['','Pas de caution'],['À contrôler','À contrôler'],['Libérée','Libérée']].map(c=>optH(c[0],c[1],s.caution)).join('')}</select></label>
   <div class="fld full"><div id="r-al"></div></div>
   <div class="fld full rb"><button class="btn or" id="r-ok" type="button">${isNew?'Ajouter la réservation':'Enregistrer'}</button>${!isNew&&lib?'<button class="btn ghost" id="r-x" type="button">Annuler cette réservation</button>':''}</div>
  </form>`);
  const lire=()=>({logement:$('#r-log').value,arrivee:$('#r-a').value,depart:$('#r-d').value,canal:$('#r-c').value,voyageur:$('#r-v').value.trim(),caution:$('#r-k').value});
  const maj=()=>{const v=lire(),b=v.canal==='Blocage';document.querySelectorAll('[data-hote]').forEach(e=>e.classList.toggle('hide',b));
    const c=p.resas.filter(x=>x.id!==r.id&&x.logement===v.logement&&!x.bloc&&x.start<v.depart&&v.arrivee<x.end);
    $('#r-al').innerHTML=lib&&c.length?`<div class="alert"><b>Dates déjà prises</b> ${esc(c.map(x=>x.canal+' du '+fmtDate(x.start)+' au '+fmtDate(x.end)).join(', '))}. Vous pouvez enregistrer, une alerte restera affichée.</div>`:''};
  ['#r-log','#r-a','#r-d','#r-c'].forEach(q=>$(q).onchange=()=>{if(q==='#r-a'&&$('#r-a').value&&$('#r-d').value<=$('#r-a').value)$('#r-d').value=addDays($('#r-a').value,1);maj()});maj();
  $('#r-ok').onclick=async()=>{const v=lire();
    if(lib&&(!v.arrivee||!v.depart||v.depart<=v.arrivee)){toast('Le départ doit être après l’arrivée');return}
    if(v.canal==='Blocage'){v.voyageur='';v.caution=''}
    const vue={logement:v.logement,start:v.arrivee,end:v.depart,canal:v.canal,voyageur:v.voyageur,caution:v.caution};$('#r-ok').disabled=true;
    const pl=S.data.plan,cible=pl.resas.find(x=>x.id===r.id)||r;      // la liste a pu être relue pendant la saisie
    if(isNew){pl.resas.push(Object.assign({id:'…',manuelle:true,bloc:false},vue));await enqueue('addReservation',v)}
    else{const av={arrivee:s.start,depart:s.end,canal:s.canal,voyageur:s.voyageur,caution:s.caution},ch={};
      (lib?Object.keys(av):['voyageur','caution']).forEach(k=>{if(v[k]!==av[k])ch[k]=v[k]});
      if(!Object.keys(ch).length){toast('Aucun changement',1500);finFeuille();return}
      if(lib)Object.assign(cible,vue);else Object.assign(cible,{voyageur:v.voyageur,caution:v.caution});await enqueue('setReservation',Object.assign({id:r.id},ch))}
    toast((isNew?'Réservation ajoutée':'Enregistré')+SUITE(),2500);finFeuille()};
  if($('#r-x'))$('#r-x').onclick=async()=>{if(!confirme($('#r-x'),'Confirmer l’annulation'))return;
    S.data.plan.resas=S.data.plan.resas.filter(x=>x.id!==r.id);await enqueue('cancelReservation',{id:r.id});toast('Réservation annulée'+SUITE(),2500);finFeuille()}}
function formLogement(l){
  const isNew=!l,op=uuid(),v=l||{nom:'',type:'',adresse:'',proprio:'',consignes:'',code:'',liens:[]},pr=[...new Set(lgts().map(x=>x.proprio).filter(Boolean))].sort(),ty=TYPES.includes(v.type)||!v.type?TYPES:[v.type].concat(TYPES),n=(v.liens||[]).length;
  feuille(isNew?'Nouveau logement':v.nom,`<form class="tform">
   <label class="fld full">Nom<input class="field" id="l-nom" maxlength="80" value="${esc(v.nom)}" placeholder="Ex. Studio Promenade"></label>
   <label class="fld full">Type<select class="field" id="l-type">${optH('','À préciser',v.type)}${ty.map(x=>optH(x,x,v.type)).join('')}</select></label>
   <label class="fld full">Adresse<input class="field" id="l-adr" maxlength="200" value="${esc(v.adresse)}"></label>
   <label class="fld full">Propriétaire du logement<input class="field" id="l-pro" maxlength="80" list="l-pros" autocomplete="off" value="${esc(v.proprio||'')}" placeholder="Nom de celui pour qui vous le gérez"><datalist id="l-pros">${pr.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></label>
   <label class="fld full">Code d’accès<input class="field" id="l-code" maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(v.code||'')}" placeholder="Boîte à clés, digicode ou portail"></label>
   <label class="fld full">Consignes d'accès<textarea id="l-con" rows="4" maxlength="1000" placeholder="Ex. boîte à clés à droite de la porte, 2e étage">${esc(v.consignes)}</textarea></label>
   <div class="fld full rb"><button class="btn or" id="l-ok" type="button">${isNew?'Ajouter le logement':'Enregistrer'}</button></div></form>
   ${isNew?'<p class="mute">Les calendriers Airbnb et Booking s’ajoutent juste après.</p>':`<h2>Calendriers des plateformes</h2>
   <p class="mute">${n?'Reliés : '+esc(v.liens.join(', '))+'.':'Aucun calendrier relié.'} Sur Airbnb ou Booking, copiez le lien d'exportation du calendrier, puis collez-le ici. Il est secret : l'application ne le réaffiche pas.</p>
   <textarea id="l-ical" rows="3" placeholder="https://…" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><div id="l-res"></div>
   <div class="rb" style="margin-top:8px"><button class="btn or" id="l-add" type="button">Ajouter ce lien</button>${n?'<button class="btn ghost" id="l-rep" type="button">Remplacer les liens reliés</button>':''}</div>`}`);
  $('#l-ok').onclick=async()=>{const o={nom:$('#l-nom').value.trim(),type:$('#l-type').value,adresse:$('#l-adr').value.trim(),proprio:$('#l-pro').value.trim(),code:$('#l-code').value.trim(),consignes:$('#l-con').value.trim()};
    if(!o.nom){toast('Donnez un nom au logement');return}
    if(isNew){const r=await direct($('#l-ok'),'addLogement',o,op);if(!r)return;toast('Logement ajouté',2000);await loadList(true);
      const c=r.data&&((S.data.plan||{}).logements||[]).find(x=>x.id===r.data.id);if(c)formLogement(c);else finFeuille();return}
    Object.assign(((S.data.plan||{}).logements||[]).find(x=>x.id===l.id)||l,o);await enqueue('setLogement',Object.assign({id:l.id},o));toast('Enregistré'+SUITE(),2500);finFeuille()};
  const lien=async(b,mode)=>{const t=$('#l-ical').value.trim();if(!/^https:\/\//.test(t)){toast('Collez un lien complet, qui commence par https://');return}
    const r=await direct(b,'setLiens',{id:l.id,liens:t,mode});if(!r)return;
    await loadList(true);const c=((S.data.plan||{}).logements||[]).find(x=>x.id===l.id);formLogement(c||l);
    $('#l-res').innerHTML=((r.data||{}).lecture||[]).map(x=>x.statut==='ok'?`<div class="card"><div class="grow"><b>${esc(x.canal)} : calendrier lu</b><span class="mute">${x.ajouts} réservation(s) ajoutée(s)</span></div></div>`
      :`<div class="alert"><b>${esc(x.canal||'Calendrier')}</b> : lien enregistré, mais le calendrier n’a pas pu être lu. Vérifiez que le lien est complet.</div>`).join('');$('#l-res').scrollIntoView({block:'center'})};
  if($('#l-add'))$('#l-add').onclick=()=>lien($('#l-add'),'ajouter');
  if($('#l-rep'))$('#l-rep').onclick=()=>{if(confirme($('#l-rep'),'Confirmer le remplacement'))lien($('#l-rep'),'remplacer')}}
function appareilsTxt(x){const n=(x.appareils||[]).length;return n?n+' appareil'+(n>1?'s':'')+' connecté'+(n>1?'s':''):'pas encore connecté'}
const confiesTxt=x=>x.logements==='Tous'?'tous les logements':(n=>n+' logement'+(n>1?'s':''))((x.logements||[]).length);
function personnesHtml(d){const L=(d.personnes||[]).filter(x=>x.terrain||['Gestion','Gestionnaire'].includes(x.role)).sort((a,b)=>b.actif-a.actif);
  return page(tete(principal()?'Personnes':'Mon accès','',Object.assign(versPlus(),principal()?{d:rd('add','data-newpers','Ajouter une personne')}:{})),(principal()?'':'<p class="mute" style="margin-top:0">L’équipe et les accès sont gérés par le gestionnaire principal.</p>')+(bloc(L.map(x=>lig(esc(x.nom)+(x.moi?' (vous)':''),esc(roleTxt(x.role))+(x.role==='Gestionnaire'&&!x.moi?', '+confiesTxt(x):'')+(x.actif?', '+appareilsTxt(x):', sans accès'),{av:avatar(x.nom),c:x.actif?'':'fini',a:x.terrain||x.moi||x.role==='Gestionnaire'?`data-popen="${esc(x.id)}"`:''})))||'<div class="empty">Aucune personne.</div>'))}
function montreLien(nom,lien,moi){
  const txt=moi?lien:'Bonjour '+nom+', voici votre accès à Cockpit Conciergerie. Ouvrez ce lien puis touchez « Entrer » (valable 48 h, une seule fois) : '+lien;
  feuille(moi?'Connecter un autre appareil':'Accès de '+nom,`<p>${moi?'Ouvrez ce lien sur votre autre appareil, puis touchez « Entrer ».':'Envoyez ce lien à '+esc(nom)+'. La personne l’ouvre, touche « Entrer », et reste connectée.'}</p>
  <button class="btn or big" id="c-part" type="button">${navigator.share?'Partager le lien':'Copier le message'}</button>
  <textarea id="c-txt" readonly rows="5" style="margin-top:12px">${esc(txt)}</textarea>
  <p class="mute">Valable 48 heures, une seule fois. Ne l'envoyez qu'à cette personne : celui qui l'ouvre en premier obtient l'accès.</p><button class="btn ghost big" id="c-ok" type="button">Terminé</button>`);
  $('#c-ok').onclick=finFeuille;$('#c-txt').onclick=e=>e.target.select();
  $('#c-part').onclick=async()=>{try{if(navigator.share)await navigator.share({text:txt});else{await navigator.clipboard.writeText(txt);toast('Message copié')}}catch(e){if(e.name!=='AbortError'){$('#c-txt').select();toast('Sélectionnez le texte et copiez-le',4000)}}}}
/* Logements confiés à un gestionnaire : tous, ou une liste. */
function choixLogements(v){const t=v==='Tous',c=(k,l,on,a)=>`<label class="check"><input type="checkbox" ${a} ${on?'checked':''}><span>${esc(l)}</span></label>`;
  return `<div class="fld full" id="p-logs"><b>Logements confiés</b><div class="bloc">${c('','Tous, y compris les prochains',t,'id="p-tous"')}</div><div id="p-liste" class="bloc">${lgts().map(l=>c('',l.nom+(l.proprio?', '+l.proprio:''),!t&&(v||[]).includes(l.id),`data-conf="${esc(l.id)}"`)).join('')}</div><span class="mute">Il y gère tout : réservations avec le nom des voyageurs, calendriers, ménages, incidents et conformité. Il ne voit pas les autres logements.</span></div>`}
const lireLogements=()=>$('#p-tous').checked?'Tous':[...document.querySelectorAll('[data-conf]:checked')].map(e=>e.dataset.conf);
function formPersonne(x){
  const isNew=!x,ge=!isNew&&x.role==='Gestionnaire',op=uuid(),moi=!isNew&&x.moi,ap=isNew?[]:x.appareils||[];
  feuille(isNew?'Nouvelle personne':x.nom,`${moi?'':`<form class="tform"><label class="fld full">Nom<input class="field" id="p-nom" maxlength="80" value="${esc(isNew?'':x.nom)}" autocomplete="off"></label>
   <label class="fld full">Rôle<select class="field" id="p-role" ${isNew?'':'disabled'}>${ROLES.map(q=>optH(q,q,isNew?'Ménage':x.role)).join('')}</select></label>
   <label class="fld full">E-mail<input class="field" id="p-mail" type="email" inputmode="email" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(isNew?'':x.email||'')}"><span class="mute">Facultatif. La personne pourra alors demander elle-même son lien de connexion.</span></label>
   ${isNew||ge?choixLogements(isNew?[]:x.logements):''}
   <div class="fld full rb"><button class="btn or" id="p-ok" type="button">${isNew?'Ajouter et préparer son lien':'Enregistrer'}</button></div></form>`}
   ${isNew?'<p class="mute" id="p-aide">La personne ne verra que le travail que vous lui affectez, jamais le nom des voyageurs.</p>':`<h2>${moi?'Mes appareils':'Accès'}</h2>
   ${!x.actif?'<p class="mute">Cette personne n’a plus accès à l’application.</p>':ap.length?ap.map(a=>`<div class="card"><div class="grow"><b>${esc(a.nom)}${a.ici?' (celui-ci)':''}</b><span class="mute">Utilisé le ${fmtDate(a.vu)}, notifications ${a.notif?'actives':'non activées'}</span></div></div>`).join(''):'<p class="mute">Aucun appareil connecté pour l’instant.</p>'}
   <div class="rb"><button class="btn or" id="p-lien" type="button">${moi?'Connecter un autre appareil':x.actif?'Envoyer un accès':'Redonner un accès'}</button>${ap.filter(a=>!a.ici).length?`<button class="btn ghost" id="p-dec" type="button">${moi?'Déconnecter mes autres appareils':'Téléphone perdu : tout déconnecter'}</button>`:''}${x.actif&&!moi?'<button class="btn ghost" id="p-x" type="button">Retirer l’accès</button>':''}</div>`}`);
  if($('#p-logs')){const voir=()=>{const on=$('#p-role').value==='Gestionnaire';$('#p-logs').classList.toggle('hide',!on);if($('#p-aide'))$('#p-aide').classList.toggle('hide',on);$('#p-liste').classList.toggle('hide',$('#p-tous').checked)};$('#p-role').onchange=$('#p-tous').onchange=voir;voir()}
  if($('#p-ok'))$('#p-ok').onclick=async()=>{const nom=$('#p-nom').value.trim();if(!nom){toast('Donnez un nom');return}
    const email=$('#p-mail').value.trim().toLowerCase(),change=!isNew&&email!==(x.email||'');if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){toast('E-mail invalide');return}
    const role=$('#p-role').value,o=role==='Gestionnaire'?{logements:lireLogements()}:{};if(o.logements&&!o.logements.length){toast('Choisissez au moins un logement');return}
    if(ge||change){if(await direct($('#p-ok'),'setPersonne',Object.assign({id:x.id,nom},o,change?{email}:{}),op)){toast('Enregistré',2000);finFeuille()}return}
    if(!isNew){x.nom=nom;await enqueue('setPersonne',{id:x.id,nom});toast('Enregistré'+SUITE(),2500);finFeuille();return}
    const r=await direct($('#p-ok'),'addPersonne',Object.assign({nom,role,email},o),op);if(!r)return;
    if(r.data)montreLien(nom,r.data.lien);else{toast('Personne déjà ajoutée : envoyez-lui un accès depuis sa fiche',5000);finFeuille()}};
  if($('#p-lien'))$('#p-lien').onclick=async()=>{const r=await direct($('#p-lien'),'nouveauLien',{id:x.id});if(r&&r.data)montreLien(x.nom,r.data.lien,moi)};
  if($('#p-dec'))$('#p-dec').onclick=async()=>{const b=$('#p-dec');if(!confirme(b,'Confirmer la déconnexion'))return;if(await direct(b,'deconnecter',{id:x.id})){toast('Appareils déconnectés',2500);finFeuille()}};
  if($('#p-x'))$('#p-x').onclick=async()=>{const b=$('#p-x');if(!confirme(b,'Confirmer le retrait'))return;const r=await direct(b,'revokePersonne',{id:x.id});if(!r)return;
    const n=(r.data||{}).aReaffecter;toast('Accès retiré'+(n?', '+n+(n>1?' travaux':' travail')+' à confier de nouveau':''),4000);finFeuille()}}
function bindSaisie(){const q=(s,f)=>document.querySelectorAll('#app '+s).forEach(e=>e.onclick=()=>f(e));
  q('[data-newresa]',()=>formResa({}));q('[data-newlog]',()=>formLogement(null));q('[data-newpers]',()=>formPersonne(null));
  q('[data-popen]',e=>{const x=(S.data.personnes||[]).find(y=>y.id===e.dataset.popen);if(x)formPersonne(x)});
  q('[data-jour]',e=>{const j=e.dataset.jour,l=e.dataset.jl,c=S.data.plan.resas.filter(r=>r.logement===l&&r.start<=j&&j<r.end);
    if(c.length>1)voirConflit(c[0].id,c[1].id);else if(c.length)openResa(c[0].id);else formResa({logement:l,start:j,end:addDays(j,1)})})}

/* ===== Intervenant (Jardin et entretien) : ses interventions ===== */
function jardinList(){
  const d=S.data,L=d.interventions||[];
  return page(tete('Bonjour '+esc(S.me.nom),jourTxt(d.today),{d:cloche()}),`<h2>${L.length?L.length+' intervention'+(L.length>1?'s':''):'Rien à faire pour l’instant'}</h2>${bloc(L.map(i=>lig(esc(i.description),esc(i.logement.nom)+(i.urgence==='Haute'?', urgent':'')+(i.statut==='En cours'?', en cours':''),{i:'out',k:i.urgence==='Haute'?'r':'o',a:`data-iopen="${esc(i.id)}"`})))||'<p class="mute">Une intervention qu’on vous confie s’affichera ici.</p>'}<button type="button" class="btn ghost big" id="inc" style="margin-top:26px">Signaler un incident</button>`+reglages(),'seul')}
function openIntervention(id){const i=((S.data&&S.data.interventions)||[]).find(x=>x.id===id);if(!i)return;S.detail=i;S.view='detail';paintIntervention()}
function paintIntervention(){
  const d=S.detail,live=d.statut==='En cours',loc=S.localPhotos[d.id]||[],el=panneau(),y=el.scrollTop;
  el.innerHTML=barre(d.logement.nom,d.urgence==='Haute'?'<span class="pill p-red">Urgent</span>':'',`<p>${esc([d.type,d.logement.adresse].filter(Boolean).join(', '))}</p>`)+`<div class="body">${accesHtml(d.code,d.consignes,d.logement.adresse)}
  <h2>À faire</h2><div class="card"><div class="grow">${esc(d.description)}</div></div>
  ${live||d.photos||loc.length?'<h2>Photos</h2>'+photosHtml(d,loc,live):''}
  ${live?`<h2>Compte rendu</h2><textarea id="inote" aria-label="Compte rendu" placeholder="Ce qui a été fait (facultatif)">${esc(d.note||'')}</textarea>`:''}</div>
  <div class="foot">${live?'<button type="button" class="btn or" id="fin">Terminer</button>':'<button type="button" class="btn or" id="start">Démarrer</button>'}</div>`;el.scrollTop=y;
  $('#back').onclick=closeSheet;
  if($('#inote'))$('#inote').oninput=e=>{d.note=e.target.value};
  if($('#start'))$('#start').onclick=async()=>{d.statut='En cours';await enqueue('startIntervention',{id:d.id});paintIntervention()};
  if($('#addph'))$('#addph').onclick=async()=>{const u=await pickPhoto();if(!u)return;(S.localPhotos[d.id]=S.localPhotos[d.id]||[]).push(u);d.photos=(d.photos||0)+1;await enqueue('addInterventionPhoto',{id:d.id,data:u});paintIntervention()};
  if($('#fin'))$('#fin').onclick=async()=>{await enqueue('finishIntervention',{id:d.id,note:($('#inote')||{}).value||''});
    S.data.interventions=S.data.interventions.filter(x=>x.id!==d.id);await DB.set('cache',{role:S.me.role,data:S.data});await flush();toast('Intervention terminée'+SUITE());oter($('#sheet'));S.view='list';S.detail=null;render()}
}

/* ===== Guide pas à pas : montre les vrais boutons, un par un. L'équipe s'entraîne sur un ménage d'exercice, jamais envoyé. ===== */
const EXO='EXERCICE';let G=null;
const onglet=t=>()=>{if(S.tab!==t){S.tab=t;render()}},lgts=()=>((S.data||{}).plan||{}).logements||[],AIDE_CLOCHE=()=>IOS&&!navigator.standalone?'Touchez la cloche. Sur iPhone, l’appli doit d’abord être posée sur l’écran d’accueil : les étapes s’affichent.':'Touchez la cloche, puis « Activer les notifications ».';
const GUIDES={
 'Gestionnaire':()=>GUIDES.Gestion().filter(e=>e.t!=='Votre équipe').map((e,i)=>i?e:Object.assign(e,{x:'Voici les logements qu’on vous confie. Vous pouvez aussi en ajouter : le gestionnaire principal est prévenu.',el:'main [data-lopen],[data-newlog]'})),
 'Gestion':()=>[
  {t:'Vos logements',x:'Commencez ici : ajoutez chaque logement avec son adresse et ses consignes d’accès.',va:onglet('Logements'),el:'[data-newlog]',fait:()=>lgts().length>0},
  {t:'Reliez Airbnb et Booking',x:'Ouvrez un logement, touchez « Modifier la fiche et les calendriers », puis collez le lien du calendrier. Les réservations arrivent ensuite toutes seules.',va:onglet('Logements'),el:'main [data-lopen],[data-newlog]',fait:()=>lgts().some(l=>(l.liens||[]).length)},
  {t:'Le calendrier',x:'Touchez un jour libre pour ajouter une réservation, un séjour pour l’ouvrir. Le rouge signale deux réservations en même temps.',va:onglet('Calendrier'),el:'.calwrap'},
  {t:'Votre équipe',x:'Ajoutez une personne et envoyez-lui son lien de connexion. L’équipe ne voit que son travail, un gestionnaire ne voit que les logements que vous lui confiez.',va:onglet('Personnes'),el:'[data-newpers]',fait:()=>(S.data.personnes||[]).some(x=>x.terrain&&x.actif)},
  {t:'Les ménages',x:'Chaque réservation prépare un ménage au départ. Choisissez qui s’en occupe avec « Confier ».',va:()=>{S.filter='À venir';S.tab='Ménages';render()},el:'main [data-assign],.filtres'},
  {t:'La conformité',x:'Ouvrez un logement, puis « Compléter la conformité » : jours loués, numéro d’enregistrement et bail. Le décompte pour la mairie est sous la liste.',va:onglet('Logements'),el:'main [data-lopen],[data-newlog]',fait:()=>{const c=S.data.conformite||[];return c.length>0&&c.every(v=>v.rempli)}},
  {t:'Chaque matin',x:'Chaque logement a sa clé : orange s’il est libre, claire s’il est à nettoyer, absente s’il est occupé. En dessous, ce qu’il vous reste à régler.',va:onglet('Ma journée'),el:'.tete .tab,.tete'},
  {t:'Soyez prévenu',x:AIDE_CLOCHE(),va:onglet('Ma journée'),el:'#cloche'}],
 'Ménage':()=>[
  {t:'Vos ménages',x:'Les ménages qu’on vous confie s’affichent ici. Touchez-en un pour l’ouvrir. Essayons avec un exercice : rien ne sera envoyé.',el:'main [data-open],.tete'},
  {ex:1,t:'Comment entrer',x:'L’adresse et les consignes d’accès sont en haut de la fiche, avec le code quand il est renseigné.',el:'#sheet .acces'},
  {ex:1,t:'Démarrez',x:'En arrivant, touchez « Démarrer le ménage ».',el:'#start',agir:()=>$('#start').click(),ok:()=>S.detail.statut!=='Affecté'},
  {ex:1,t:'Cochez au fur et à mesure',x:'Touchez un point dès qu’il est fait. Tout est gardé, même sans réseau.',el:'#sheet .check',agir:()=>$('#sheet [data-pt]').click(),ok:()=>S.detail.points.some(p=>p.coche)},
  {ex:1,t:'Prenez des photos',x:'Elles montrent le logement après votre passage. Pas besoin d’en prendre une maintenant.',el:'#addph'},
  {ex:1,t:'Linge manquant',x:'Écrivez ici ce qui manque. Le gestionnaire le verra.',el:'#linge'},
  {ex:1,t:'Terminez',x:'Touchez « Terminer le ménage ». S’il reste des points non cochés, l’appli demande de confirmer.',el:'#fin',agir:()=>closeSheet()},
  {t:'Un problème ?',x:'Fuite, casse, vol : signalez-le ici, avec une photo. Le gestionnaire est prévenu.',el:'#inc'},
  {t:'Soyez prévenu',x:AIDE_CLOCHE(),el:'#cloche'}],
 'Jardin et entretien':()=>[
  {t:'Vos interventions',x:'Le travail qu’on vous confie s’affiche ici. Touchez une intervention pour voir l’adresse, les consignes d’accès et ce qu’il faut faire.',el:'main [data-iopen],.tete'},
  {t:'Sur place',x:'Dans l’intervention, touchez « Démarrer », prenez vos photos, écrivez un compte rendu, puis touchez « Terminer ». Tout est gardé, même sans réseau.',el:'main [data-iopen],.tete'},
  {t:'Un autre problème ?',x:'Signalez-le ici, avec une photo. Le gestionnaire est prévenu.',el:'#inc'},
  {t:'Soyez prévenu',x:AIDE_CLOCHE(),el:'#cloche'}]};
function ouvrirExo(){S.detail={id:EXO,statut:'Affecté',date:S.data.today,jour:'Exercice',logement:{nom:'Exercice',adresse:'12 rue de l’Exemple'},code:'0000',consignes:'Boîte à clés à gauche de la porte',points:['Aérer les pièces','Changer les draps','Vider les poubelles'].map((texte,i)=>({id:'E'+i,texte,coche:false})),photos:0,photoIds:[],linge:''};S.view='detail';paintDetail()}
async function lancerGuide(){const f=S.me&&GUIDES[S.me.role];if(!f||!S.data)return;S.guideVu=true;G={l:f(),i:0};render();etapeGuide(0);G.h=setInterval(suivreGuide,250);await DB.set('guide',1)}
/* Premier choix d'abord ; les suivants servent quand la page est encore vide. */
const cibleGuide=e=>{for(const q of e.el.split(',')){const c=document.querySelector(q);if(c)return c}return null};
function etapeGuide(i){
  if(!G)return;const e=G.l[i];if(!e){finGuide();toast(gere()?'Guide terminé. Vous le retrouvez dans « Plus ».':'Guide terminé. Vous le retrouvez en bas de la page.',4000);return}
  G.i=i;if(e.ex&&!(S.detail&&S.detail.id===EXO))ouvrirExo();else if(!e.ex&&S.detail&&S.detail.id===EXO)closeSheet();
  if(e.va)e.va();G.agi=false;const c=cibleGuide(e);if(c)c.scrollIntoView({block:'center'});
  let b=$('#guide');if(!b){document.body.insertAdjacentHTML('beforeend','<div class="halo" id="halo"></div><div class="guide bas" id="guide" role="dialog" aria-label="Guide pas à pas"></div>');b=$('#guide')}
  b.innerHTML=`<div class="mute" aria-live="polite">Étape ${i+1} sur ${G.l.length}${e.fait&&e.fait()?', <span class="ok">déjà fait</span>':''}</div><b>${esc(e.t)}</b><p>${esc(e.x)}</p><div class="rb"><button class="btn ghost" id="g-fin">Arrêter</button>${i?'<button class="btn ghost" id="g-prec">Retour</button>':''}<button class="btn or" id="g-suiv">${i===G.l.length-1?'Terminer':'Suivant'}</button></div>`;
  $('#g-fin').onclick=()=>finGuide();if($('#g-prec'))$('#g-prec').onclick=()=>etapeGuide(i-1);
  $('#g-suiv').onclick=()=>{if(e.agir&&!(e.ok&&e.ok()))e.agir();etapeGuide(i+1)};suivreGuide();
  /* Petit écran : si la bulle couvre la cible, la page se décale juste ce qu'il faut. */
  if(c&&b.style.display!=='none'){const q=c.getBoundingClientRect(),g=b.getBoundingClientRect();if(q.height<300&&g.bottom>q.top&&g.top<q.bottom){(c.closest('.sheet')||document.scrollingElement).scrollBy(0,b.classList.contains('haut')?q.top-g.bottom-12:q.bottom-g.top+12);suivreGuide()}}}
/* Suit l'écran réel : la bulle s'efface pendant une saisie, et l'exercice avance quand le geste est fait. */
function suivreGuide(){
  if(!G)return;const e=G.l[G.i],b=$('#guide'),h=$('#halo'),exo=S.detail&&S.detail.id===EXO;if(!b||!h)return;
  if(e.ex&&!exo){etapeGuide(G.l.findIndex((x,i)=>i>G.i&&!x.ex));return}      // exercice terminé ou fermé
  if(e.ok&&e.ok()&&!G.agi){G.agi=true;const i=G.i;setTimeout(()=>{if(G&&G.i===i)etapeGuide(i+1)},500)}
  const cache=!e.ex&&!!$('#sheet');b.style.display=h.style.display=cache||$('#tiroir')?'none':'';if(cache||$('#tiroir'))return;
  const c=cibleGuide(e),q=c&&c.getBoundingClientRect();if(!q||!q.width){h.style.display='none';return}
  const m=5;Object.assign(h.style,{left:Math.max(3,q.left-m)+'px',top:q.top-m+'px',width:Math.min(innerWidth-6,q.width+2*m)+'px',height:q.height+2*m+'px'});
  const haut=innerHeight-q.bottom<b.offsetHeight+24&&q.top>innerHeight-q.bottom;b.classList.toggle('haut',haut);b.classList.toggle('bas',!haut)}
async function finGuide(muet){
  const g=G;G=null;if(g)clearInterval(g.h);['#guide','#halo'].forEach(x=>{const e=$(x);if(e)e.remove()});
  if(S.localPhotos)delete S.localPhotos[EXO];if(S.detail&&S.detail.id===EXO){oter($('#sheet'));oter($('#tiroir'));S.view='list';S.detail=null}
  if(muet)return;S.guideVu=true;await DB.del('d:'+EXO);await DB.set('guide',1);if(S.me&&S.view==='list')render()}

/* ===== Incident : logement, photo, description (3 gestes) ===== */
function openIncident(){
  const logs=(S.data&&S.data.logements)||[];
  const pre=S.detail?S.detail.logement.id:(logs[0]&&logs[0].id);
  let photo=null;
  const el=panneau();S.view='incident';
  el.innerHTML=barre('Signaler un incident')+`<div class="body"><label class="fld">Logement<select class="field" id="ilog">${logs.map(l=>`<option value="${esc(l.id)}" ${l.id===pre?'selected':''}>${esc(l.nom)}</option>`).join('')}</select></label>
  <label class="fld" style="margin-top:16px">Que s’est-il passé ?<textarea id="idesc" placeholder="Ex. l’eau coule sous l’évier"></textarea></label>
  <h2>Photo</h2><div class="photos"><button type="button" id="iadd" aria-label="Prendre une photo">${I('pho',30)}</button><span id="iph" style="display:contents"></span></div>
  <div class="bloc" style="margin-top:18px"><label class="check"><input type="checkbox" id="iurg"><span>C’est urgent</span></label></div></div>
  <div class="foot"><button type="button" class="btn or" id="isend">Envoyer</button></div>`;
  $('#back').onclick=()=>{oter(el);S.view=S.detail?'detail':'list'};
  $('#iadd').onclick=async()=>{const u=await pickPhoto();if(u){photo=u;$('#iph').innerHTML=`<img src="${u}" alt="">`}};
  $('#isend').onclick=async()=>{const desc=$('#idesc').value.trim();if(!desc){toast('Décrivez l\'incident');return}
    await enqueue('reportIncident',{logement:$('#ilog').value,description:desc,photo,urgent:$('#iurg').checked});
    oter(el);S.view=S.detail?'detail':'list';toast('Incident enregistré'+(S.online?'':', sera envoyé au retour du réseau'),3500)}
}

/* ===== Notifications ===== */
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
const pushPossible=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const enOctets=b=>Uint8Array.from(atob(b.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function abonnement(){if(!pushPossible())return null;const g=await navigator.serviceWorker.getRegistration();return g?g.pushManager.getSubscription():null}
async function abonner(cle,essai){
  const g=await navigator.serviceWorker.ready;let a=await g.pushManager.getSubscription();
  if(!a)a=await Promise.race([g.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:enOctets(cle)}),new Promise((_,ko)=>setTimeout(()=>ko(new Error('le service de notifications ne répond pas, réessayez')),45000))]);
  const r=await server('api',S.token,{opId:uuid(),action:'abonner',payload:{adresse:a.endpoint,essai:!!essai}});if(!r.ok)throw new Error(r.error);
  await DB.set('abo',a.endpoint)}
/* Autorisation déjà donnée : l'abonnement suit la connexion, et se répare si le navigateur a changé d'adresse. */
async function reprendreAbonnement(){
  try{if(!S.token)return;
    if(pushPossible()&&Notification.permission==='granted'&&!(await DB.get('sansNotif'))){const a=await abonnement(),r=await server('api',S.token,{action:'clePush',payload:{}});
      if(r.ok&&(!r.data.actif||!a||a.endpoint!==await DB.get('abo'))){if(a&&!r.data.actif)await a.unsubscribe();await abonner(r.data.cle)}return}
    const non=await DB.get('plusTard');S.proposer=!non&&(pushPossible()?Notification.permission==='default':IOS&&!navigator.standalone);if(S.proposer&&S.view==='list')render()
  }catch(e){}}
async function couperAbonnement(){try{const a=await abonnement();if(a)await a.unsubscribe()}catch(e){}}
async function ecranNotifs(){
  const quoi=gere()?'un incident signalé ou deux réservations qui se chevauchent':S.me.role==='Ménage'?'un ménage confié, déplacé ou annulé':'une nouvelle intervention';
  const intro=`<p>Votre téléphone vous prévient pour ${quoi}, même application fermée.</p>`;
  if(!pushPossible()){
    if(!IOS||navigator.standalone){feuille('Notifications',intro+'<div class="alert">Ce navigateur ne permet pas les notifications. Mettez le téléphone à jour, ou utilisez Chrome sur Android et Safari sur iPhone.</div>');return}
    feuille('Notifications',intro+`<p>Sur iPhone, il faut d'abord poser l'application sur l'écran d'accueil :</p>
      <div class="card"><div class="grow"><b>1. Copiez votre lien de connexion</b><span class="mute">Valable 15 minutes, une seule fois.</span></div></div><button class="btn or big" id="n-lien" type="button">Copier mon lien</button><textarea id="n-txt" class="hide" readonly rows="3"></textarea>
      <div class="card" style="margin-top:12px"><div class="grow"><b>2. Dans Safari, touchez Partager, puis « Sur l'écran d'accueil »</b></div></div>
      <div class="card"><div class="grow"><b>3. Ouvrez l'application depuis sa nouvelle icône</b><span class="mute">Collez le lien à la place de l'e-mail, puis touchez la cloche et « Activer ».</span></div></div>`);
    $('#n-lien').onclick=async()=>{const b=$('#n-lien'),r=await direct(b,'monLien',{});if(!r||!r.data)return;b.disabled=false;
      try{await navigator.clipboard.writeText(r.data.lien);b.textContent='Lien copié'}catch(e){const t=$('#n-txt');t.classList.remove('hide');t.value=r.data.lien;t.select();b.textContent='Copiez le lien ci-dessous'}};return}
  if(Notification.permission==='denied'){feuille('Notifications',intro+'<div class="alert">Les notifications sont bloquées pour cette application. Autorisez-les dans les réglages du téléphone ou du navigateur, puis revenez ici.</div>');return}
  const actif=Notification.permission==='granted'&&await abonnement()&&await DB.get('abo');
  if(actif){feuille('Notifications',intro+'<div class="card"><div class="grow"><b>Activées sur cet appareil</b></div></div><div class="rb"><button class="btn or" id="n-essai" type="button">Envoyer un essai</button><button class="btn ghost" id="n-stop" type="button">Désactiver</button></div>');
    $('#n-essai').onclick=async()=>{const b=$('#n-essai');if(await direct(b,'abonner',{adresse:await DB.get('abo'),essai:true})){b.disabled=false;toast('Essai envoyé : il arrive dans quelques secondes',4000)}};
    $('#n-stop').onclick=async()=>{if(!await direct($('#n-stop'),'desabonner',{}))return;await couperAbonnement();await DB.del('abo');await DB.set('sansNotif',1);toast('Notifications désactivées');finFeuille()};return}
  feuille('Notifications',intro+'<button class="btn or big" id="n-go" type="button" disabled>Activer les notifications</button><p class="mute">Le contenu n’est jamais confié à Apple ni à Google : ils réveillent l’application, qui vient le lire elle-même.</p>');
  const b=$('#n-go');let cle;
  try{const r=await server('api',S.token,{action:'clePush',payload:{}});if(!r.ok)throw 0;cle=r.data.cle;b.disabled=false}catch(e){toast('Pas de réseau : réessayez une fois connecté',4000);return}
  b.onclick=async()=>{b.disabled=true;
    try{if(await Notification.requestPermission()!=='granted'){toast('Autorisation refusée',4000);b.disabled=false;return}
      b.textContent='Activation…';
      await abonner(cle,true);await DB.del('sansNotif');S.proposer=false;toast('Notifications activées',3000);finFeuille()}
    catch(e){toast('Activation impossible : '+(e.message||e),6000);b.textContent='Activer les notifications';b.disabled=false}}}

/* ===== Démarrage ===== */
if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
  navigator.serviceWorker.addEventListener('message',e=>{if(e.data==='nouveau'&&S.token&&S.view==='list')loadList(true)})}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S.token){if(S.pending>0)flush();else if(S.view==='list')loadList(true)}});
(async function(){
  try{await DB.open()}catch(e){toast('Stockage local indisponible : la saisie hors ligne ne sera pas conservée',6000)}
  const s=await DB.get('session');
  lireLien();
  if(s){S.token=s.token;S.me=s.me;render();await refreshPending();loadList();flush();reprendreAbonnement()}
  else render();
})();
