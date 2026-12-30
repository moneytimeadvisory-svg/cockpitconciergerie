/* Cockpit Conciergerie : ouverture sans réseau, envoi en arrière-plan, notifications. Ne s'occupe que de la page principale, jamais de modele/, planb/ ou demos/. */
self.window=self;importScripts('config.js');
const CACHE='cockpit-2',BASE=new URL('./',self.location).pathname,FICHIERS=['./','config.js','app.js','manifest.webmanifest','icon-192.png'];
const POLICES=['fonts.googleapis.com','fonts.gstatic.com'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FICHIERS.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('cockpit-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));

/* Réseau d'abord, pour toujours avoir la dernière version ; copie du téléphone si le réseau manque ou traîne plus de 3 secondes. */
async function page(req,cle){
  const c=await caches.open(CACHE),copie=await c.match(cle);
  const reseau=fetch(req).then(async r=>{if(r.ok&&!r.redirected)await c.put(cle,r.clone());return r});
  if(!copie)return reseau;
  const attente=new Promise(ok=>setTimeout(()=>ok(copie),3000));
  return Promise.race([reseau.then(r=>r.ok?r:copie,()=>copie),attente])}
async function police(req){const c=await caches.open(CACHE),x=await c.match(req.url);if(x)return x;const r=await fetch(req);if(r.ok||r.type==='opaque')await c.put(req.url,r.clone());return r}
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(POLICES.includes(u.hostname)){e.respondWith(police(e.request));return}
  if(u.origin!==self.location.origin||!u.pathname.startsWith(BASE))return;
  const f=u.pathname.slice(BASE.length);
  if(f===''||f==='index.html')e.respondWith(page(e.request,'./'));
  else if(FICHIERS.includes(f))e.respondWith(page(e.request,f))});

/* Même stockage que la page. */
function base(){return new Promise((ok,ko)=>{const r=indexedDB.open('cockpit',1);r.onupgradeneeded=()=>{r.result.createObjectStore('queue',{keyPath:'k',autoIncrement:true});r.result.createObjectStore('kv')};r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)})}
function sur(db,store,mode,fn){return new Promise((ok,ko)=>{const t=db.transaction(store,mode),r=fn(t.objectStore(store));t.oncomplete=()=>ok(r&&r.result);t.onerror=t.onabort=()=>ko(t.error)})}
async function api(token,op,ms){const c=new AbortController(),h=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(self.COCKPIT_API,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({fn:'api',args:[token,op]}),signal:c.signal});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(h)}}
const fenetres=()=>self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>l.filter(c=>{const p=new URL(c.url).pathname;return p===BASE||p===BASE+'index.html'}));

/* Envoi des saisies et photos quand le réseau revient, application fermée (Android). Une saisie déjà reçue n'est jamais appliquée deux fois : même numéro d'opération. */
async function vider(){
  if((await fenetres()).some(c=>c.visibilityState==='visible'))return;     // la page ouverte s'en charge
  const db=await base(),s=await sur(db,'kv','readonly',o=>o.get('session'));if(!s)return;
  for(const op of (await sur(db,'queue','readonly',o=>o.getAll())).filter(o=>o.by===s.me.id)){
    const r=await api(s.token,{opId:op.opId,action:op.action,payload:op.payload},60000);
    if(!r.ok)return;                                                       // refus ou reconnexion : la page l'expliquera à la prochaine ouverture
    await sur(db,'queue','readwrite',o=>o.delete(op.k))}}
self.addEventListener('sync',e=>{if(e.tag==='envoi')e.waitUntil(vider())});

/* Le message reçu est vide : le texte est lu ici, avec l'accès de l'appareil. Une notification s'affiche toujours, même sans réseau (exigé par iPhone). */
async function prevenir(){
  let l=[],vues=[],db;
  try{db=await base();const s=await sur(db,'kv','readonly',o=>o.get('session'));vues=await sur(db,'kv','readonly',o=>o.get('vues'))||[];
    if(s){const r=await api(s.token,{action:'mesNotifs',payload:{}},12000);if(r.ok)l=r.data}}catch(e){}
  const neuves=l.filter(n=>!vues.includes(n.id)),opt={icon:'icon-192.png',badge:'badge-96.png',lang:'fr'};
  const der=l[l.length-1];      // réveil en double : on remet la dernière, sans nouvelle sonnerie
  if(!neuves.length&&der)await self.registration.showNotification(der.titre,{...opt,body:der.texte,tag:der.id});
  else if(!neuves.length)await self.registration.showNotification('Cockpit Conciergerie',{...opt,body:'Il y a du nouveau. Ouvrez l’application.',tag:'nouveau'});
  for(const n of neuves)await self.registration.showNotification(n.titre,{...opt,body:n.texte,tag:n.id});
  if(neuves.length)try{await sur(db,'kv','readwrite',o=>o.put(vues.concat(neuves.map(n=>n.id)).slice(-50),'vues'))}catch(e){}
  for(const c of await fenetres())c.postMessage('nouveau')}
self.addEventListener('push',e=>e.waitUntil(prevenir()));
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{const c=(await fenetres())[0];if(c){await c.focus();c.postMessage('nouveau')}else await self.clients.openWindow('./')})())});
