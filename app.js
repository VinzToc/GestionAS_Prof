/* Gestion AS — application professeur (intégrée au portail MesAppsEPS Prof). 100 % local. */
(function(){
'use strict';
const A=window.ASCORE,$=id=>document.getElementById(id),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const INS=A.ACT_ID,GES='gestion_as',PRE='gestion_as_presences',QK='gestion_as_file_v1';
let L=[],logo=null,queue=[];
const CFG='gestion_as_cfg_v1',LOGO_NOMS={defaut:'Logo Mon AS (par défaut)',rolland:'AS du lycée Romain Rolland (Amiens)'};
const cfgLire=()=>{try{return A.cfgClean(JSON.parse(localStorage.getItem(CFG)||'null'))}catch(e){return{}}};
function cfgAppliquer(){A.setConfig(cfgLire());$('saison').textContent=['Saison '+A.SAISON,A.ETAB].filter(Boolean).join(' · ');
 const i=new Image();i.onload=()=>{logo=i};i.src=A.LOGOS[A.LOGO]||A.LOGOS.defaut;const d=$('aActs');if(d)d.innerHTML=A.ACT_AS.map(x=>`<option value="${esc(x)}">`).join('')}
cfgAppliquer();$('ver').textContent='v'+(window.VERSION||'');
try{queue=JSON.parse(localStorage.getItem(QK)||'[]')}catch(e){queue=[]}
const saveQ=()=>{try{localStorage.setItem(QK,JSON.stringify(queue))}catch(e){}};
function toast(t){const d=document.createElement('div');d.className='toast';d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),3200)}
const G=e=>(e.ext&&e.ext[GES])||{},R=e=>(e.ext&&e.ext[INS])||null,PL=e=>((e.ext&&e.ext[PRE])||{}).lignes||[];
const inscrit=e=>{const g=G(e);return g.Inscrit?g.Inscrit==='Oui':!!(R(e)&&Object.keys(R(e)).length)};
const licence=e=>G(e).Licence||(R(e)||{}).Licence||'';
const jo=e=>G(e).Jeune_officiel||(R(e)||{}).Jeune_officiel||'';
const byName=(a,b)=>(a.nom+a.prenom).localeCompare(b.nom+b.prenom,'fr');
const nomc=e=>e.nom+' '+A.tc(e.prenom);
async function load(){L=(await EPS.all()).sort(byName);render()}

/* ---------- Onglets ---------- */
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{fermeScan();document.querySelectorAll('.tabs button').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('.pane').forEach(p=>p.classList.toggle('on',p.id===b.dataset.p));render()});

/* ---------- Application d'une inscription à un élève ---------- */
async function applique(e,rec,pres,extra){
 await EPS.setExt(INS,e.id,rec);
 const g={Inscrit:'Oui'};if(extra&&extra.licence)g.Licence=extra.licence;if(rec.Licence&&!G(e).Licence)g.Licence=rec.Licence;if(rec.Jeune_officiel&&!G(e).Jeune_officiel)g.Jeune_officiel=rec.Jeune_officiel;
 await EPS.setExt(GES,e.id,g);
 for(const p of pres||[])await EPS.addLigne(PRE,e.id,{Date:p.Date,Activite:p.Activite||'',Presence:'Oui'});
}
async function recoit(it,silencieux){ // it={nom,prenom,classe,naissance,record,presences}
 const m=A.matchEleve(L,it);
 if(m.statut==='certain'){await applique(m.eleve,it.record,it.presences);await load();if(!silencieux)toast('✅ '+nomc(m.eleve)+' enregistré(e)'+(m.notes.length?' ('+m.notes[0]+')':''));return'ok'}
 const k=A.norm(it.nom+it.prenom+it.classe);queue=queue.filter(x=>x.k!==k);
 queue.push({k,nom:it.nom,prenom:it.prenom,classe:it.classe,naissance:it.naissance||'',record:it.record,presences:it.presences||[],cands:m.candidats.map(c=>c.eleve.id),notes:m.notes});
 saveQ();render();if(!silencieux)toast('⚠ '+it.nom+' '+it.prenom+' : à rapprocher');return'queue'}
async function traiteTexte(t){
 const ty=A.typeCode(t);
 if(ty==='inscription'){const d=A.decodeInscription(t);const r=await recoit({nom:d.nom,prenom:d.prenom,classe:d.classe,naissance:d.record.Naissance,record:d.record});if(d.avertissement)setTimeout(()=>toast('⚠ '+d.avertissement),1200);return r}
 if(ty==='carte')throw new Error('Ceci est une carte d’adhérent : utilisez l’onglet Appel.');
 throw new Error('Code non reconnu.');
}

/* ---------- Scanner caméra ---------- */
let stream=null,scanOn=false,lastTxt='',lastT=0,detector=null;
async function scanner(onCode,titre){
 if(scanOn)return;
 try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false})}catch(e){toast('Caméra indisponible : '+e.message);return}
 try{const tr=stream.getVideoTracks()[0],cap=tr.getCapabilities?tr.getCapabilities():{};if(cap.focusMode&&cap.focusMode.includes('continuous'))await tr.applyConstraints({advanced:[{focusMode:'continuous'}]})}catch(e){}
 const v=$('vid');v.srcObject=stream;await v.play();$('scan').classList.add('on');$('scanTx').textContent=titre;scanOn=true;
 try{detector=('BarcodeDetector' in window)?new BarcodeDetector({formats:['qr_code']}):null}catch(e){detector=null}
 const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});
 const lire=async()=>{
  if(detector){try{const r=await detector.detect(v);if(r&&r.length&&r[0].rawValue)return r[0].rawValue}catch(e){detector=null}}
  const s=Math.min(1,1280/v.videoWidth);cv.width=Math.round(v.videoWidth*s);cv.height=Math.round(v.videoHeight*s);cx.drawImage(v,0,0,cv.width,cv.height);
  const r=jsQR(cx.getImageData(0,0,cv.width,cv.height).data,cv.width,cv.height,{inversionAttempts:'attemptBoth'});return r&&r.data};
 const tick=async()=>{if(!scanOn)return;
  if(v.videoWidth){const txt=await lire();
   if(scanOn&&txt&&(txt!==lastTxt||Date.now()-lastT>3000)){lastTxt=txt;lastT=Date.now();
    let msg='';try{msg=await onCode(txt)||''}catch(e){msg='❌ '+e.message}
    const warn=msg&&typeof msg==='object'&&msg.warn;if(warn)msg=msg.t;
    if(msg){const f=$('flash');f.textContent=msg;f.classList.toggle('warn',!!warn);f.hidden=false;if(warn){try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}}clearTimeout(f._t);f._t=setTimeout(()=>f.hidden=true,warn?5000:2200)}}}
  if(scanOn)setTimeout(tick,detector?80:140)};tick()}
function fermeScan(){if(!scanOn&&!stream)return;scanOn=false;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}$('vid').srcObject=null;$('scan').classList.remove('on')}
$('scanX').onclick=fermeScan;document.addEventListener('visibilitychange',()=>{if(document.hidden)fermeScan()});window.addEventListener('pagehide',fermeScan);

$('bScan').onclick=()=>scanner(async t=>{const r=await traiteTexte(t);setTimeout(fermeScan,900);return r==='ok'?'✅ Inscription enregistrée':'⚠ À rapprocher'},'Scannez le QR « Mon AS » de l’élève');
$('bPaste').onclick=()=>{$('pasteTx').value='';$('dPaste').showModal()};$('pasteX').onclick=()=>$('dPaste').close();
$('pasteOk').onclick=async()=>{try{await traiteTexte($('pasteTx').value);$('dPaste').close()}catch(e){toast(e.message)}};

/* ---------- Import de fichiers ---------- */
const readText=async f=>{const b=await f.arrayBuffer();try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch(e){return new TextDecoder('windows-1252').decode(b)}};
async function importeFichier(f){
 const p=LEGACY.parse(await readText(f));let ok=0,q=0;
 for(const s of p.eleves){const rec=Object.assign({},s.record);
  if(await recoit({nom:s.nom,prenom:s.prenom,classe:s.classe,naissance:s.naissance,record:rec,presences:s.presences},true)==='ok')ok++;else q++}
 await load();return f.name+' (format '+p.type+') : '+ok+' rapproché(s) automatiquement'+(q?', '+q+' à rapprocher':'')}
$('bFile').onclick=()=>$('fileIn').click();
$('fileIn').onchange=async ev=>{const out=[];for(const f of ev.target.files){try{out.push(await importeFichier(f))}catch(e){out.push(f.name+' : '+e.message)}}ev.target.value='';alert(out.join('\n'))};

/* ---------- File « À rapprocher » ---------- */
function renderQueue(){
 $('nbq').hidden=!queue.length;$('nbq').textContent=queue.length;
 $('queue').innerHTML=queue.map((q,i)=>{const cs=q.cands.map(id=>L.find(e=>e.id===id)).filter(Boolean);
  return`<div class="queue"><h3>${esc(q.nom)} ${esc(q.prenom)} <span class="pill">${esc(q.classe)}</span></h3><div class="sb hint">${esc((q.notes||[]).join(' · '))}</div>
  <div class="cands">${cs.map(e=>`<button class="btn b sm" data-lie="${i}|${e.id}">C'est ${esc(nomc(e))} (${esc(e.classe)})</button>`).join('')}</div>
  <div class="row" style="margin-top:6px"><button class="btn r sm" data-cherche="${i}">Chercher dans la liste…</button><button class="btn r sm" data-cree="${i}">Créer l'élève</button><button class="btn r sm" data-ignore="${i}">Ignorer</button></div></div>`}).join('')}
$('queue').onclick=async ev=>{const b=ev.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.lie){const[i,id]=d.lie.split('|');const q=queue[+i],e=L.find(x=>x.id===id);await applique(e,q.record,q.presences);queue.splice(+i,1);saveQ();await load();toast('✅ '+nomc(e))}
 else if(d.ignore){queue.splice(+d.ignore,1);saveQ();render()}
 else if(d.cree){const q=queue[+d.cree];const e=await EPS.putEleve({nom:q.nom,prenom:q.prenom,classe:q.classe});await applique(e,q.record,q.presences);queue.splice(+d.cree,1);saveQ();await load();toast('Élève créé : '+nomc(e))}
 else if(d.cherche){const q=queue[+d.cherche];const s=prompt('Nom de l’élève dans la liste du portail :',q.nom);if(!s)return;
  const r=L.filter(e=>A.norm(e.nom+e.prenom).includes(A.norm(s))).slice(0,6);if(!r.length)return toast('Aucun résultat');
  q.cands=r.map(e=>e.id);saveQ();render()}};

/* ---------- Liste des élèves ---------- */
const classes=()=>[...new Set(L.map(e=>e.classe).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{numeric:true}));
function fillSel(sel,all){const v=sel.value,c=classes();sel.innerHTML='<option value="">Toutes les classes</option>'+c.map(x=>`<option>${esc(x)}</option>`).join('');if(c.includes(v))sel.value=v}
function pills(e){const g=G(e),p=(ok,t)=>`<span class="pill ${ok?'ok':'ko'}">${t}</span>`,out=[
 p(inscrit(e),'inscription'),p(g.Cotisation==='Oui','cotisation'),p(!!licence(e),'licence'),p(g.Dossier_papier==='Oui','fiche')];
 if(g.Section_sportive==='Oui')out.push('<span class="pill">section sportive</span>');
 const n=PL(e).length;if(n)out.push(`<span class="pill">${n} présence${n>1?'s':''}</span>`);return out.join('')}
function renderList(){
 $('vide').hidden=!!L.length;
 const q=A.norm($('q').value),cl=$('fcl').value,st=$('fst').value;
 let l=L.filter(e=>(!cl||e.classe===cl));
 if(q)l=l.filter(e=>A.norm(e.nom+e.prenom+e.classe).includes(q));
 else l=l.filter(e=>st==='all'?true:st==='ins'?inscrit(e):inscrit(e)&&(st==='sect'?G(e).Section_sportive==='Oui':st==='coti'?G(e).Cotisation!=='Oui':st==='lic'?!licence(e):G(e).Dossier_papier!=='Oui'));
 $('cnt').textContent=l.length+' élève'+(l.length>1?'s':'')+(q?' (recherche dans toute la liste)':'');
 $('lst').innerHTML=l.slice(0,300).map(e=>`<li><div class="cl"><span class="nm">${esc(e.nom)} ${esc(A.tc(e.prenom))}</span> <span class="sb">· ${esc(e.classe)}</span></div><div class="act"><span class="pls">${inscrit(e)?pills(e):'<span class="pill ko">inscription</span>'}</span><button class="btn b ed" data-id="${esc(e.id)}" title="Ouvrir la fiche" aria-label="Ouvrir la fiche">✏️</button></div></li>`).join('')}
['q','fcl','fst'].forEach(i=>$(i).addEventListener('input',renderList));
$('lst').onclick=ev=>{const c=ev.target.closest('button[data-id]');if(c)fiche(c.dataset.id)};
function renderKpis(){const I=L.filter(inscrit);
 $('kpis').innerHTML=[[I.length,'Inscrits'],[I.filter(e=>G(e).Cotisation!=='Oui').length,'Cotisation due'],[I.filter(e=>!licence(e)).length,'Sans licence'],[I.filter(e=>G(e).Dossier_papier!=='Oui').length,'Sans fiche']].map(([n,t])=>`<div class="kpi"><b>${n}</b><span>${t}</span></div>`).join('')}

/* ---------- Fiche élève ---------- */
let curId=null;
function fiche(id){const e=L.find(x=>x.id===id);if(!e)return;curId=id;const r=R(e)||{};
 $('fTitre').textContent=nomc(e)+' · '+(e.classe||'');
 const kv=[['Naissance',A.frDate(r.Naissance||e.naissance)+(r.Lieu_naissance?' à '+r.Lieu_naissance:'')],['Sexe',r.Sexe],['Responsable',[r.Nom_responsable,r.Qualite_responsable&&'('+r.Qualite_responsable+')'].filter(Boolean).join(' ')],['Téléphone',r.Telephone_responsable],['E-mail',r.Mail_responsable],['Activités',r.Activites],['Compétitions',r.Competitions_UNSS],['Sport partagé',r.Sport_partage],['Club',r.Club],['Droit à l’image',r.Droit_image],['Inscription du',A.frDate(r.Date_signature)]].filter(x=>x[1]);
 $('fInfo').innerHTML=kv.length?'<div class="kv">'+kv.map(([k,v])=>`<b>${k}</b><span>${esc(v)}</span>`).join('')+'</div>':'<p class="hint">Pas encore de fiche d’inscription reçue.</p>';
 const g=G(e);$('fIns').checked=inscrit(e);$('fCoti').checked=g.Cotisation==='Oui';$('fPap').checked=g.Dossier_papier==='Oui';$('fSect').checked=g.Section_sportive==='Oui';$('fLic').value=licence(e);$('fJo').value=jo(e);$('fNotes').value=g.Notes||'';
 $('dFiche').showModal()}
$('fX').onclick=()=>$('dFiche').close();
$('fOk').onclick=async()=>{await EPS.setExt(GES,curId,{Inscrit:$('fIns').checked?'Oui':'Non',Cotisation:$('fCoti').checked?'Oui':'Non',Dossier_papier:$('fPap').checked?'Oui':'Non',Section_sportive:$('fSect').checked?'Oui':'Non',Licence:A.clean($('fLic').value),Jeune_officiel:A.clean($('fJo').value),Notes:A.clean($('fNotes').value)});$('dFiche').close();await load()};
$('fDel').onclick=async()=>{await EPS.setExt(GES,curId,{Inscrit:'Non'});$('dFiche').close();await load()};

/* ---------- Cartes ---------- */
function renderCartes(){fillSel($('ccl'));const cl=$('ccl').value,keep=new Set([...document.querySelectorAll('#clst input:checked')].map(i=>i.value));
 const l=L.filter(e=>inscrit(e)&&(!cl||e.classe===cl));
 $('clst').innerHTML=l.map(e=>`<li><label class="cl ck" style="font-weight:700"><input class="chkcol" type="checkbox" value="${esc(e.id)}" ${keep.has(e.id)?'checked':''}><span>${esc(e.nom)} ${esc(A.tc(e.prenom))} <span class="sb">· ${esc(e.classe)} · ${licence(e)?esc(licence(e)):'licence en attente'}</span></span></label></li>`).join('')||'<li class="hint">Aucun inscrit pour l’instant.</li>'}
$('ccl').onchange=renderCartes;$('cAll').onchange=ev=>document.querySelectorAll('#clst input').forEach(i=>i.checked=ev.target.checked);
const sel=()=>[...document.querySelectorAll('#clst input:checked')].map(i=>L.find(e=>e.id===i.value)).filter(Boolean);
const dataCarte=e=>({nom:e.nom,prenom:e.prenom,classe:e.classe,licence:licence(e),jo:jo(e)});
$('cPng').onclick=()=>{const s=sel()[0];if(!s)return toast('Cochez au moins un élève');const c=A.cardCanvas(document,dataCarte(s),{logo}),d=$('cprev');d.hidden=false;d.width=c.width;d.height=c.height;d.getContext('2d').drawImage(c,0,0)};
$('cPdf').onclick=()=>{const s=sel();if(!s.length)return toast('Cochez au moins un élève');
 const P=new jspdf.jsPDF({unit:'mm',format:'a4'}),W=85.6,H=54,gx=(210-2*W)/3,gy=(297-5*H)/6;
 s.forEach((e,k)=>{if(k&&k%10===0)P.addPage();const p=k%10,x=gx+(p%2)*(W+gx),y=gy+Math.floor(p/2)*(H+gy);
  P.addImage(A.cardCanvas(document,dataCarte(e),{logo},1011).toDataURL('image/png'),'PNG',x,y,W,H);P.setDrawColor(190);P.setLineWidth(.1);P.roundedRect(x,y,W,H,3,3)});
 P.save('Cartes_AS_'+A.SAISON+'.pdf')};

/* ---------- Appel ---------- */
$('aDate').value=A.today();
$('aActs').innerHTML=A.ACT_AS.map(a=>`<option value="${esc(a)}">`).join('');
try{$('aAct').value=localStorage.getItem('gestion_as_act')||''}catch(e){}
$('aAct').oninput=()=>{try{localStorage.setItem('gestion_as_act',$('aAct').value)}catch(e){}renderAppel()};$('aDate').oninput=renderAppel;
const seance=()=>({Date:A.isoDate($('aDate').value)||A.today(),Activite:A.clean($('aAct').value)});
const estPresent=(e,s)=>PL(e).some(l=>l.Date===s.Date&&(l.Activite||'')===s.Activite);
async function marque(e,v){const s=seance();if(v){await EPS.addLigne(PRE,e.id,{Date:s.Date,Activite:s.Activite,Presence:'Oui'})}
 else{const l=PL(e).filter(x=>!(x.Date===s.Date&&(x.Activite||'')===s.Activite));await EPS.setExt(PRE,e.id,{lignes:l})}await load()}
function renderAppel(){const s=seance();
 const pr=L.filter(e=>estPresent(e,s));$('aN').textContent='('+pr.length+')';
 $('aPres').innerHTML=pr.map(e=>`<li><span class="nm">${esc(nomc(e))} <span class="sb">· ${esc(e.classe)}</span></span><button class="btn r sm" data-no="${esc(e.id)}">Retirer</button></li>`).join('')||'<li class="hint">Personne pour l’instant.</li>';
 const q=A.norm($('aQ').value);
 $('aRes').innerHTML=q.length<2?'':L.filter(e=>A.norm(e.nom+e.prenom).includes(q)&&!estPresent(e,s)).slice(0,6).map(e=>`<li><span class="nm">${esc(nomc(e))} <span class="sb">· ${esc(e.classe)}</span> ${inscrit(e)?'':'<span class="pill ko">non inscrit</span>'}</span><button class="btn sm" data-ok="${esc(e.id)}">Présent</button></li>`).join('');
 renderStats()}
$('aQ').oninput=renderAppel;
$('aRes').onclick=async ev=>{const b=ev.target.closest('[data-ok]');if(b){const e=L.find(x=>x.id===b.dataset.ok);await marque(e,true);$('aQ').value='';renderAppel();const mq=piecesManquantes(e);if(mq.length)toast('⚠ '+nomc(e)+' : '+mq.join(' · '))}};
$('aPres').onclick=async ev=>{const b=ev.target.closest('[data-no]');if(b)await marque(L.find(e=>e.id===b.dataset.no),false)};
const AK='gestion_as_alertes_v1',alertes=()=>{try{return Object.assign({cot:1,pap:1,lic:1},JSON.parse(localStorage.getItem(AK)||'{}'))}catch(e){return{cot:1,pap:1,lic:1}}};
function alertesInit(){const o=alertes();[['alCot','cot'],['alPap','pap'],['alLic','lic']].forEach(([id,k])=>{const c=$(id);c.checked=!!o[k];c.onchange=()=>{const n=alertes();n[k]=c.checked?1:0;try{localStorage.setItem(AK,JSON.stringify(n))}catch(e){}}})}
function piecesManquantes(e){const g=G(e),o=alertes(),m=[];if(o.cot&&g.Cotisation!=='Oui')m.push('cotisation non réglée');if(o.pap&&g.Dossier_papier!=='Oui')m.push('fiche non rendue');if(o.lic&&!licence(e))m.push('licence UNSS non saisie');return m}
function trouveCarte(t){const c=A.parseCardPayload(t);if(!c)return null;
 const e=L.find(x=>A.cardId(x)===c.id);if(e)return e;
 const m=A.matchEleve(L,c);return m.statut==='certain'?m.eleve:null}
$('aScan').onclick=()=>{if(!A.clean($('aAct').value)&&!confirm('Aucune activité saisie : l’appel sera enregistré sans activité. Continuer ?'))return;
 scanner(async t=>{const e=trouveCarte(t);if(!e){if(A.typeCode(t)==='inscription')return'Ceci est un QR d’inscription';return'❌ Carte non reconnue'}
  const mq=piecesManquantes(e),deja=estPresent(e,seance());if(!deja)await marque(e,true);
  if(mq.length)return{warn:true,t:'⚠ '+nomc(e)+(deja?' (déjà présent·e)':' (présent·e)')+' — dossier incomplet : '+mq.join(' · ')};
  return deja?'Déjà présent(e) : '+nomc(e):'✅ '+nomc(e)+(inscrit(e)?'':' (non inscrit)')},'Flashez les cartes d’AS')};
function renderStats(){
 const I=L.filter(e=>PL(e).length||inscrit(e)),seances=new Map();
 L.forEach(e=>PL(e).forEach(l=>{const k=l.Date+'|'+(l.Activite||'');if(!seances.has(k))seances.set(k,{d:l.Date,a:l.Activite||'',n:0});seances.get(k).n++}));
 if(!seances.size){$('stats').innerHTML='<p class="hint">Les statistiques apparaîtront après le premier appel.</p>';return}
 const S=[...seances.values()],N=S.length,tot=S.reduce((a,s)=>a+s.n,0),pc=(a,b)=>b?Math.round(100*a/b):0;
 const act={};S.forEach(s=>{const a=s.a||'(sans activité)';act[a]=act[a]||{s:0,p:0};act[a].s++;act[a].p+=s.n});
 const bar=p=>`<div class="bar2"><i style="width:${Math.min(100,p)}%"></i></div>`;
 const tb=(h,rows)=>'<div style="overflow:auto"><table class="st"><tr>'+h.map(x=>`<th>${x}</th>`).join('')+'</tr>'+rows.map(r=>'<tr>'+r.map(x=>`<td>${x}</td>`).join('')+'</tr>').join('')+'</table></div>';
 const el=I.map(e=>({e,n:PL(e).length})).sort((a,b)=>b.n-a.n||byName(a.e,b.e));
 $('stats').innerHTML=`<p class="hint"><b>${N}</b> séance${N>1?'s':''} · <b>${tot}</b> présences · moyenne <b>${(tot/N).toFixed(1)}</b> par séance</p>`+
  '<h2>Par activité</h2>'+tb(['Activité','Séances','Présences','Moy.'],Object.entries(act).sort((a,b)=>a[0].localeCompare(b[0],'fr')).map(([a,v])=>[esc(a),v.s,v.p,(v.p/v.s).toFixed(1)]))+
  '<h2 style="margin-top:14px">Par élève</h2>'+tb(['Élève','Classe','Prés.','Assiduité'],el.slice(0,150).map(x=>[esc(nomc(x.e)),esc(x.e.classe),x.n,bar(pc(x.n,N))]))}


/* ---------- Cotisation en ligne ---------- */
const CK='gestion_as_cotis_v1',MON_AS_URL='https://vinztoc.github.io/Mon_AS_Eleves/';
const cotisOk=u=>/^https:\/\/[^\s]+$/i.test(u);
const cotis=()=>{try{return JSON.parse(localStorage.getItem(CK)||'null')||{u:'',m:''}}catch(e){return{u:'',m:''}}};
function lienEleves(c){return MON_AS_URL+'?cfg='+A.cfgToParam(cfgLire(),c)}
function renderCotis(){const c=cotis();$('cUrl').value=c.u||'';$('cMont').value=c.m||'';const ok=cotisOk(c.u||''),k=cfgLire(),util=ok||!!(k.etab||k.ville||k.acts||k.logo||k.saison);
 $('cTest').hidden=!ok;$('cDiff').hidden=!util;if(ok)$('cTest').href=c.u;if(util)$('cLien').value=lienEleves(c)}
$('cSave').onclick=()=>{const u=A.clean($('cUrl').value),m=A.clean($('cMont').value);
 if(u&&!cotisOk(u)){$('cMsg').textContent='Le lien doit commencer par https://';$('cMsg').className='hint err';return}
 try{localStorage.setItem(CK,JSON.stringify({u,m}))}catch(e){}
 $('cMsg').className='hint ok';$('cMsg').textContent=u?'Lien enregistré.':'Lien supprimé : le bouton de paiement ne sera plus proposé aux nouveaux élèves.';renderCotis()};
$('cCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('cLien').value);toast('Lien copié')}catch(e){$('cLien').select();toast('Sélectionnez puis copiez le lien')}};
$('cCfg').onclick=()=>{const c=cotis();dl(new Blob([JSON.stringify({cotisation:{url:c.u,montant:c.m||''},as:cfgLire()},null,2)],{type:'application/json'}),'config.json')};

/* ---------- Réglages de l'AS ---------- */
function renderCfg(){const k=cfgLire();$('rEtab').value=k.etab||'';$('rVille').value=k.ville||'';$('rSaison').value=k.saison||'';
 $('rLogo').innerHTML=Object.keys(A.LOGOS).map(x=>`<option value="${x}">${esc(LOGO_NOMS[x]||x)}</option>`).join('');$('rLogo').value=k.logo||'defaut';
 $('rActs').value=(k.acts||A.ACT_DEFAUT).join('\n')}
$('rSave').onclick=()=>{const acts=$('rActs').value.split(/\n/).map(A.clean).filter(Boolean),saison=A.clean($('rSaison').value);
 if(saison&&!/^\d{4}-\d{4}$/.test(saison)){$('rMsg').textContent='Saison : format 2026-2027.';$('rMsg').className='hint err';return}
 const same=acts.join('|')===A.ACT_DEFAUT.join('|');
 const k=A.cfgClean({etab:$('rEtab').value,ville:$('rVille').value,saison,acts:same?[]:acts,logo:$('rLogo').value==='defaut'?'':$('rLogo').value});
 try{localStorage.setItem(CFG,JSON.stringify(k))}catch(e){}cfgAppliquer();renderCfg();renderCotis();
 $('rMsg').className='hint ok';$('rMsg').textContent='Réglages enregistrés. Donnez maintenant le lien Mon AS aux élèves (plus bas) : il les transmet.'};
$('rDef').onclick=()=>{$('rActs').value=A.ACT_DEFAUT.join('\n')};
/* ---------- Données : export, imports, nettoyage ---------- */
const dl=(blob,n)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=n;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000)};
function classeurStats(){
 const I=L.filter(e=>inscrit(e)),ph=L.filter(e=>PL(e).length),seances=new Map(),pres=[];
 L.forEach(e=>PL(e).forEach(l=>{const k=l.Date+'|'+(l.Activite||'');if(!seances.has(k))seances.set(k,{d:l.Date,a:l.Activite||'',n:0});seances.get(k).n++;pres.push([l.Date,l.Activite||'',e.nom,A.tc(e.prenom),e.classe])}));
 const N=seances.size,act={};seances.forEach(s=>{const a=s.a||'(sans activité)';act[a]=act[a]||{s:0,p:0};act[a].s++;act[a].p+=s.n});
 const ins=[['Nom','Prénom','Classe','Sexe','Date de naissance','N° licence','N° jeune officiel','Cotisation réglée','Fiche signée rendue','Section sportive','Activités','Compétitions UNSS','Notes'],
  ...I.map(e=>{const r=R(e)||{},g=G(e);return[e.nom,A.tc(e.prenom),e.classe,r.Sexe||'',A.frDate(r.Naissance||e.naissance),licence(e),jo(e),g.Cotisation==='Oui'?'Oui':'Non',g.Dossier_papier==='Oui'?'Oui':'Non',g.Section_sportive==='Oui'?'Oui':'Non',r.Activites||'',r.Competitions_UNSS||'',g.Notes||'']})];
 const sa=[['Activité','Séances','Présences','Moyenne par séance'],...Object.entries(act).sort((a,b)=>a[0].localeCompare(b[0],'fr')).map(([a,v])=>[a,v.s,v.p,+(v.p/v.s).toFixed(1)])];
 const se=[['Nom','Prénom','Classe','Inscrit','Présences','Assiduité (%)'],...L.filter(e=>inscrit(e)||PL(e).length).sort(byName).map(e=>[e.nom,A.tc(e.prenom),e.classe,inscrit(e)?'Oui':'Non',PL(e).length,N?Math.round(100*PL(e).length/N):0])];
 const pr=[['Date','Activité','Nom','Prénom','Classe'],...pres.sort((a,b)=>String(a[0]).localeCompare(String(b[0]))||a[2].localeCompare(b[2],'fr'))];
 return[{name:'Inscrits',rows:ins},{name:'Stats activités',rows:sa},{name:'Stats élèves',rows:se},{name:'Présences',rows:pr}]}
$('xAS').onclick=()=>{try{if(!L.some(e=>inscrit(e)||PL(e).length)){toast('Rien à exporter pour l’instant.');return}
 dl(new Blob([XLS.build(classeurStats())],{type:XLS.mime}),'Gestion_AS_'+A.SAISON+'.xlsx')}catch(e){toast(e.message)}};
$('xOpuss').onclick=()=>{const rows=[['Nom','Prénom','Sexe','Date de naissance','Classe','N° licence','N° jeune officiel','Activités','Compétitions','Sport partagé']];
 L.filter(inscrit).forEach(e=>{const r=R(e)||{};rows.push([e.nom,A.tc(e.prenom),r.Sexe||'',A.frDate(r.Naissance||e.naissance),e.classe,licence(e),jo(e),r.Activites||'',r.Competitions_UNSS||'',(r.Sport_partage==='Ne souhaite pas répondre'?'':r.Sport_partage)||''])});
 const csv='﻿'+rows.map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(';')).join('\r\n');dl(new Blob([csv],{type:'text/csv;charset=utf-8'}),'Inscrits_AS_'+A.SAISON+'.csv')};
$('iEleves').onclick=()=>$('fEleves').click();
$('fEleves').onchange=async ev=>{const f=ev.target.files[0];ev.target.value='';if(!f)return;try{const r=await EPS.importFile(f);await load();toast('Import : '+(r.add||0)+' ajouté(s), '+(r.upd||0)+' mis à jour')}catch(e){alert(e.message)}};
$('clearAS').onclick=async()=>{if(!confirm('Effacer inscriptions, suivi et présences AS de TOUS les élèves ?'))return;await EPS.delExtTous([INS,GES,PRE]);queue=[];saveQ();await load();toast('Données AS effacées')};

/* ---------- Sauvegarde complète (.json) : réglages + données de l'appli ---------- */
const lsGet=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}};
$('xJson').onclick=()=>{try{
 const eleves=L.filter(e=>R(e)||Object.keys(G(e)).length||PL(e).length).map(e=>({id:e.id,nom:e.nom,prenom:e.prenom,naissance:e.naissance||'',classe:e.classe||'',regime:e.regime||'',sexe:e.sexe||'',ext:{[INS]:R(e)||undefined,[GES]:e.ext&&e.ext[GES]||undefined,[PRE]:e.ext&&e.ext[PRE]||undefined}}));
 const o={app:'gestion_as',type:'sauvegarde',format:1,version:window.VERSION||'',date:new Date().toISOString(),saison:A.SAISON,
  config:{reglages:cfgLire(),cotisation:cotis(),alertes:alertes(),file:queue},eleves};
 dl(new Blob([JSON.stringify(o)],{type:'application/json'}),'Gestion_AS_sauvegarde_'+new Date().toISOString().slice(0,10)+'.json');
 toast('Sauvegarde créée ('+eleves.length+' élève'+(eleves.length>1?'s':'')+')')}catch(e){toast(e.message)}};
$('iJson').onclick=()=>$('fJson').click();
$('fJson').onchange=async ev=>{const f=ev.target.files&&ev.target.files[0];if(!f)return;
 toast('Lecture de « '+f.name+' »…');let o;
 try{o=JSON.parse(await readText(f));if(!o||o.app!=='gestion_as'||o.type!=='sauvegarde'||!Array.isArray(o.eleves))throw new Error('Ce fichier n’est pas une sauvegarde Gestion AS (.json).')}
 catch(e){ev.target.value='';alert(e instanceof SyntaxError?'Fichier illisible : ce n’est pas une sauvegarde Gestion AS.':(e.message||String(e)));return}
 ev.target.value='';
 $('rsTx').textContent='Sauvegarde de '+o.eleves.length+' élève'+(o.eleves.length>1?'s':'')+(o.date?', créée le '+new Date(o.date).toLocaleDateString('fr-FR'):'')+'. Les réglages seront remplacés ; les données seront fusionnées avec celles de cet appareil.';
 $('rsX').onclick=()=>$('dRest').close();
 $('rsOk').onclick=async()=>{$('dRest').close();try{await restaure(o)}catch(e){alert(e.message||String(e))}};
 $('dRest').showModal()};
async function restaure(o){
  const c=o.config||{};
  if(c.reglages&&typeof c.reglages==='object')try{localStorage.setItem(CFG,JSON.stringify(A.cfgClean(c.reglages)))}catch(e){}
  if(c.cotisation&&typeof c.cotisation==='object'){const u=A.clean(c.cotisation.u||''),m=A.clean(c.cotisation.m||'');try{localStorage.setItem(CK,JSON.stringify({u:cotisOk(u)?u:'',m}))}catch(e){}}
  if(c.alertes&&typeof c.alertes==='object')try{localStorage.setItem(AK,JSON.stringify({cot:c.alertes.cot?1:0,pap:c.alertes.pap?1:0,lic:c.alertes.lic?1:0}))}catch(e){}
  if(Array.isArray(c.file)){queue=c.file.filter(x=>x&&typeof x==='object');saveQ()}
  await load();let ok=0,cree=0;
  for(const s of o.eleves){if(!s||!s.nom)continue;let e=L.find(x=>x.id===s.id);
   if(!e){const m=A.matchEleve(L,{nom:s.nom,prenom:s.prenom,classe:s.classe,naissance:s.naissance});e=m&&m.statut==='certain'?m.eleve:null}
   if(!e){e=await EPS.putEleve({nom:s.nom,prenom:s.prenom,classe:s.classe,naissance:s.naissance,regime:s.regime,sexe:s.sexe});cree++}
   const x=s.ext||{};
   if(x[INS]&&typeof x[INS]==='object')await EPS.setExt(INS,e.id,x[INS]);
   if(x[GES]&&typeof x[GES]==='object')await EPS.setExt(GES,e.id,x[GES]);
   const ls=x[PRE]&&Array.isArray(x[PRE].lignes)?x[PRE].lignes:[];for(const l of ls)if(l&&l.Date)await EPS.addLigne(PRE,e.id,l);
   ok++}
  cfgAppliquer();renderCfg();renderCotis();alertesInit();await load();
  alert('Sauvegarde restaurée : '+ok+' élève'+(ok>1?'s':'')+(cree?' ('+cree+' ajouté'+(cree>1?'s':'')+' à la liste)':'')+'.')}

/* ---------- Remontée vers MesAppsEPS + sauvegarde automatique dans le dossier de MesAppsEPS ---------- */
/* Les données sont écrites dans la base commune « MesAppsEPS » (même domaine que le portail) à chaque saisie.
   Le dossier de sauvegarde automatique est celui choisi dans le portail (base « MesAppsEPS_cfg », clé « dossier »). */
const PORTAIL='https://vinztoc.github.io/MesAppsEPS_Prof/',MEME=location.origin==='https://vinztoc.github.io';
const SV={dispo:!!window.showDirectoryPicker,dir:null,ok:false,dernier:0,fp:'',t:null,err:''};
const cfgDB=(m,f)=>new Promise((ok,ko)=>{const r=indexedDB.open('MesAppsEPS_cfg',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onerror=()=>ko(r.error);r.onsuccess=()=>{const t=r.result.transaction('k',m),st=t.objectStore('k'),q=f(st);t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>ko(t.error)}});
const empreinte=()=>{let h=5381;const s=JSON.stringify(L.map(e=>e.ext&&[e.id,e.ext[INS],e.ext[GES],e.ext[PRE]]));for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return String(h)+':'+L.length};
const nbAS=()=>L.filter(e=>inscrit(e)||PL(e).length).length;
async function classeurPortail(){return EPS.exportXLSX({apps:[INS,GES,PRE],ids:L.filter(e=>inscrit(e)||PL(e).length).map(e=>e.id)})}
async function svEcrire(force){if(!(SV.dir&&SV.ok)||!nbAS())return false;const fp=empreinte();if(!force&&fp===SV.fp)return false;
 const bytes=await classeurPortail(),jour=new Date().toISOString().slice(0,10);
 for(const nom of['Gestion_AS_sauvegarde_auto.xlsx','Gestion_AS_sauvegarde_'+jour+'.xlsx']){const fh=await SV.dir.getFileHandle(nom,{create:true}),w=await fh.createWritable();await w.write(bytes);await w.close()}
 try{const v=[];for await(const [n] of SV.dir.entries())if(/^Gestion_AS_sauvegarde_\d{4}-\d\d-\d\d\.xlsx$/.test(n))v.push(n);v.sort().slice(0,-7).forEach(n=>SV.dir.removeEntry(n).catch(()=>{}))}catch(e){}
 SV.fp=fp;SV.dernier=Date.now();SV.err='';return true}
function svPlanifie(){if(!(SV.dir&&SV.ok))return;clearTimeout(SV.t);SV.t=setTimeout(async()=>{try{if(await svEcrire(false))svRender()}catch(e){SV.ok=false;SV.err=e.message;svRender()}},3000)}
function svRender(){const r=$('svRemonte'),p=$('svAuto'),b=$('svBtns');if(!r)return;b.innerHTML='';
 const n=nbAS();
 r.innerHTML=MEME?'✅ <b>Remontée vers MesAppsEPS :</b> chaque inscription, saisie de dossier et appel est enregistré directement dans MesAppsEPS Prof, sur cet appareil'+(n?' ('+n+' élève'+(n>1?'s':'')+' concerné'+(n>1?'s':'')+' pour l’instant)':'')+'. Rien à faire : retrouvez-les dans l’onglet « Élèves » du portail et dans son export global.'
  :'ℹ️ Cette copie de Gestion AS n’est pas hébergée à l’adresse de MesAppsEPS : ses données ne remontent pas toutes seules. Téléchargez le fichier ci-dessous puis importez-le dans MesAppsEPS Prof (« Importer un fichier élève »).';
 if(!MEME){const x=document.createElement('button');x.className='btn b';x.textContent='Fichier pour MesAppsEPS (.xlsx)';x.onclick=async()=>{try{EPS.downloadXLSX(await classeurPortail(),'Gestion_AS_pour_MesAppsEPS_'+A.SAISON+'.xlsx')}catch(e){toast(e.message)}};b.appendChild(x)}
 else{const o=document.createElement('a');o.className='btn r';o.href=PORTAIL;o.textContent='Ouvrir MesAppsEPS Prof';b.appendChild(o)}
 if(!SV.dispo){p.innerHTML='📱 <b>Sauvegarde automatique dans un dossier :</b> indisponible sur téléphone ou tablette (le navigateur ne le permet pas). Vos données restent dans MesAppsEPS ; pensez à utiliser l’export ci-dessous.';return}
 if(!SV.dir){p.innerHTML='<b>Sauvegarde automatique :</b> inactive. Choisissez le dossier de sauvegarde de MesAppsEPS (le même que dans le portail) : une copie des données AS y est enregistrée automatiquement à chaque changement, avec les 7 dernières journées conservées.';
  const x=document.createElement('button');x.className='btn';x.textContent='📁 Choisir le dossier de sauvegarde';x.onclick=svChoisir;b.appendChild(x);return}
 if(!SV.ok){p.innerHTML='<b>Sauvegarde automatique :</b> en pause, le navigateur demande de réautoriser le dossier « '+esc(SV.dir.name)+' ».'+(SV.err?' ('+esc(SV.err)+')':'');
  const x=document.createElement('button');x.className='btn';x.textContent='Reprendre';x.onclick=svReprendre;b.appendChild(x);return}
 p.innerHTML='✅ <b>Sauvegarde automatique active</b> dans le dossier « '+esc(SV.dir.name)+' » (fichier Gestion_AS_sauvegarde_auto.xlsx)'+(SV.dernier?' · dernière écriture à '+new Date(SV.dernier).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'')+'.'}
async function svChoisir(){try{const d=await window.showDirectoryPicker({id:'mesappseps',mode:'readwrite'});SV.dir=d;SV.ok=true;try{await cfgDB('readwrite',st=>st.put(d,'dossier'))}catch(e){}await svEcrire(true);toast('✅ Sauvegarde automatique activée');svRender()}catch(e){if(e.name!=='AbortError')toast('❌ '+e.message)}}
async function svReprendre(){try{SV.ok=(await SV.dir.requestPermission({mode:'readwrite'}))==='granted';if(SV.ok)await svEcrire(true)}catch(e){SV.err=e.message}svRender()}
async function svInit(){if(SV.dispo){try{const d=await cfgDB('readonly',st=>st.get('dossier'));if(d){SV.dir=d;SV.ok=(await d.queryPermission({mode:'readwrite'}))==='granted'}}catch(e){}}svRender();if(SV.ok)svPlanifie()}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&SV.dir&&SV.ok)svEcrire(false).catch(()=>{})});
async function renderMeta(){try{const m=await EPS.meta();$('meta').textContent=m?'Dernier import : '+m.n+' ('+new Date(m.v).toLocaleString('fr-FR')+')':'Aucun import pour l’instant.'}catch(e){}}

function render(){fillSel($('fcl'));renderKpis();renderList();renderQueue();renderCartes();renderAppel();renderMeta();svRender();svPlanifie()}
renderCfg();renderCotis();alertesInit();load().then(svInit);
/* ---------- Mises à jour de l'application ---------- */
const vNum=v=>String(v||'').split('.').map(x=>parseInt(x,10)||0);
const plusRecent=(a,b)=>{const x=vNum(a),y=vNum(b);for(let i=0;i<Math.max(x.length,y.length);i++){const d=(x[i]||0)-(y[i]||0);if(d)return d>0}return false};
async function versionServeur(){try{const t=await(await fetch('version.js?t='+Date.now(),{cache:'no-store'})).text(),m=t.match(/VERSION\s*=\s*['"]([\d.]+)['"]/);return m?m[1]:''}catch(e){return''}}
async function majMaintenant(){try{if('serviceWorker' in navigator){const r=await navigator.serviceWorker.getRegistrations();await Promise.all(r.map(x=>x.unregister()))}if(window.caches){const k=await caches.keys();await Promise.all(k.map(x=>caches.delete(x)))}}catch(e){}
 location.replace(location.pathname+'?maj='+Date.now())}
async function verifMaj(manuel){const v=await versionServeur();
 if(v&&plusRecent(v,window.VERSION)){$('majTx').textContent='Nouvelle version disponible : v'+v+' (vous avez v'+window.VERSION+').';$('maj').hidden=false;if(manuel)toast('Nouvelle version : v'+v)}
 else{$('maj').hidden=true;if(manuel)toast(v?'✅ L’application est à jour (v'+window.VERSION+').':'Impossible de vérifier : pas de connexion ?')}}
$('majOk').onclick=majMaintenant;$('majBtn').onclick=()=>verifMaj(true);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)verifMaj(false)});verifMaj(false);
if(location.search.indexOf('maj=')>=0)try{history.replaceState(null,'',location.pathname)}catch(e){}
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{r.update().catch(()=>{})}).catch(()=>{});
window.__gas={classeurStats,alertes,load,recoit,traiteTexte,importeFichier,get L(){return L},get queue(){return queue},fiche,piecesManquantes};
})();
