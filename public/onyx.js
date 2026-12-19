(()=>{
'use strict';
const $=id=>document.getElementById(id),view=$('views'),sheet=$('sheet'),app=window.RahaApp;
function el(tag,parent,cls='',txt){const n=document.createElement(tag);n.className=cls;if(txt!=null)n.textContent=txt;parent.append(n);return n}
function button(p,t,fn,c=''){const b=el('button',p,c,t);b.type='button';b.onclick=()=>Promise.resolve().then(fn).catch(fail);return b}
function icon(b,k){b.innerHTML=ikon(k);return b}
function save(k,val){let s=JSON.stringify(val);try{localStorage.setItem('rk_'+k,s);app?.storeSet('rk_'+k,s)}catch{}}
function read(k,d){try{return JSON.parse(app?.storeGet('rk_'+k)??localStorage.getItem('rk_'+k))??d}catch{return d}}
let pin=read('pin',''),page='',back='home',state={},pc={},media={},mediaAt=0,apps=[],games=[],active=null,art='',artId='',timer,seq=0,live=false,seen=0,miss=0,following=false,hold=0,sceneFrame,stopwatch=0;
const urls=[],pref=Object.assign({cream:false,font:0,auto:true,fav:[],hidden:[],seconds:false},read('onyx',{}));
const tabs={home:['Kumanda','kumanda'],game:['Oyun','oyun'],music:['Müzik','nota'],clock:['Saat','saat'],scene:['Sahne','yildiz'],screen:['PC ekranı','pc'],pad:['Touchpad','touchpad'],more:['Araçlar','menu'],settings:['Ayarlar','dişli']};
const genres={pop:'Pop',rap:'Rap',turku:'Türkü',bozlak:'Bozlak',oyun:'Oyun Havası',halay:'Halay',hareketli:'Hareketli',arabesk:'Arabesk',damar:'Damar',duygusal:'Duygusal',rock:'Rock',sanat:'Sanat Müziği',karadeniz:'Karadeniz',akustik:'Akustik',roman:'Roman Havası',zeybek:'Zeybek',ilahi:'İlahi'};
const fonts=['"Segoe UI Light",system-ui,sans-serif','Georgia,serif','monospace','Arial,sans-serif','"Trebuchet MS",sans-serif'];
function notice(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3200)}
function fail(e){if(sheet.open)el('p',sheet,'',e.message);else notice(e.message)}
function theme(v){pref.cream=v;save('onyx',pref);document.documentElement.classList.toggle('cream',v);document.querySelector('meta[name=theme-color]').content=v?'#ece7de':'#060708';$('theme').textContent=v?'☾':'☀';if($('tone'))$('tone').textContent=v?'Krem':'Siyah'}
$('theme').onclick=()=>theme(!pref.cream);theme(pref.cream);
function reset(){currentExe='';leaveClock();dragId=null;wanted=null;audioEpoch++;railObserver?.disconnect();pin='';save('pin','');seq++;page='';sheet.close();$('app').hidden=true;$('login').hidden=false;$('code').value='';view.replaceChildren();state={};pc={};media={};active=null;following=false;apps=[];games=[];seen=miss=0;cancelAnimationFrame(sceneFrame);if(art)URL.revokeObjectURL(art);art=artId='';clearImages()}
async function api(path,data,raw=false){
if(!pin)throw Error('PIN gerekli');
const id=pin,file=data instanceof File;
const r=await fetch('/api/'+path,{cache:'no-store',method:data===undefined?'GET':'POST',headers:{'x-pin':id,'Content-Type':file?'application/octet-stream':'application/json'},body:file?data:JSON.stringify(data)});
if(id!==pin)throw Error('Bağlantı değişti');
if([401,429].includes(r.status)){reset();$('err').textContent=r.status===429?'Biraz bekle ve yeniden dene.':'PC PIN kodunu kontrol et.';throw Error($('err').textContent)}
if(raw&&r.ok)return r.blob();
const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Hata '+r.status);return d
}
async function tool(tool,args={},silent=false){const d=await api('action',{tool,args});if(!silent&&d.message)notice(d.message);return d}
function popup(name){sheet.replaceChildren();const r=el('div',sheet,'row');el('h2',r,'',name);button(r,'Kapat',()=>sheet.close());if(!sheet.open)sheet.showModal();return el('div',sheet,'line')}
function top(p,fn){let r=el('div',p,'top');button(r,'‹ Geri',()=>go(back),'plain');if(fn)icon(button(r,'',fn,'plain'),'dişli').setAttribute('aria-label','Seçenekler')}
function wave(p){el('div',p).innerHTML='<svg class="silk" viewBox="0 0 650 180" preserveAspectRatio="none">'+Array.from({length:82},(_,i)=>'<path d="M0 '+(129+i*.6)+' C215 '+(169-i)+',240 '+(-57+i*2.4)+',367 '+(72+i*.48)+' S522 '+(189-i*1.9)+',680 '+(17+i)+'" fill="none" stroke="currentColor" opacity=".065" stroke-width=".8"/>').join('')+'</svg>'}
let clockTimer,clockOwnsScreen=false;
function isFull(){return document.fullscreenElement||document.webkitFullscreenElement}
function enterScreen(){
 if(isFull()||app)return;
 const root=document.documentElement,request=root.requestFullscreen||root.webkitRequestFullscreen;
 if(!request)return;
 try{
  Promise.resolve(request.call(root)).then(()=>{clockOwnsScreen=!!isFull();if(page!=='clock')leaveClock()}).catch(()=>{})
 }catch{}
}
function leaveClock(){
 clearTimeout(clockTimer);
 if(clockOwnsScreen&&isFull()){
  const exit=document.exitFullscreen||document.webkitExitFullscreen;
  if(exit)Promise.resolve(exit.call(document)).catch(()=>{})
 }
 clockOwnsScreen=false
}
document.addEventListener('fullscreenchange',()=>{if(!isFull())clockOwnsScreen=false});
function clockPage(){
 const p=el('div',view,'face watch'),content=el('div',p,'watchContent');clock(content);
 let dim=0;
 function reveal(){
  p.classList.remove('quiet');clearTimeout(clockTimer);
  clockTimer=setTimeout(()=>{if(!sheet.open){p.classList.add('quiet');if(bar.contains(document.activeElement))document.activeElement.blur()}},3000)
 }
 function shade(v){
  dim=Number(v);content.style.opacity=String(1-dim/100);
  mood.setAttribute('aria-pressed',String(dim>0));mood.textContent=dim?'Karartma · %'+dim:'Karart';
  if($('shadeVal'))$('shadeVal').textContent=dim?'%'+dim:'Kapalı'
 }
 const bar=el('div',p,'top');
 button(bar,'‹ Geri',()=>go(back),'plain');
 const opts=el('div',bar,'line');
 const mood=button(opts,'Karart',()=>{
  const box=popup('Saat karartma');box.className='shadePanel';
  const label=el('label',box,'row','Karartma');label.htmlFor='shade';el('b',label).id='shadeVal';
  const range=el('input',box);range.id='shade';range.type='range';range.min=0;range.max=95;range.value=dim;
  range.oninput=()=>shade(range.value);
  const row=el('div',box,'line');
  for(const [text,n] of [['Kapalı',0],['Loş',55],['Gece',85]])button(row,text,()=>{range.value=n;shade(n);sheet.close()});
  el('small',box,'','Saatten çıkınca karartma kapanır.');shade(dim)
 },'plain');
 if(!app&&(document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen)){
  const full=icon(button(opts,'',enterScreen,'plain'),'tamekran');full.setAttribute('aria-label','Tam ekran')
 }
 icon(button(opts,'',fontMenu,'plain'),'dişli').setAttribute('aria-label','Saat yazı tipi');
 p.onclick=e=>{if(!bar.contains(e.target)){if(p.classList.contains('quiet'))reveal();else p.classList.add('quiet')}};
 p.onkeydown=reveal;bar.onpointerdown=reveal;
 sheet.onclose=()=>{if(page==='clock'&&p.isConnected)reveal()};
 reveal();enterScreen()
}
function clock(p){wave(p);let t=el('div',p,'digits');t.id='time';t.style.fontFamily=fonts[pref.font];if(pref.font===3)t.style.fontWeight='700';if(pref.seconds)t.style.fontSize=page==='clock'?'min(14vw,56vh)':'min(13vh,14vw)';el('small',p).id='date';tick()}
function tick(){if($('time')){let d=new Date();$('time').textContent=d.toTimeString().slice(0,pref.seconds?8:5);$('date').textContent=d.toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long'})}drawMedia();if(stopwatch){let rem=Math.ceil((stopwatch-Date.now())/1000);if($('timer'))$('timer').textContent=fmt(rem);if(rem<=0){stopwatch=0;notice('Süre doldu');api('ses',{ad:'alarm'}).catch(()=>{})}}}
function fontMenu(){const p=popup('Saat yazı tipi');['İnce','Klasik','Dijital','Kalın','Yumuşak'].forEach((t,i)=>{const b=button(p,t+'  23:08',()=>{pref.font=i;save('onyx',pref);if(page==='clock'){sheet.close();$('time').style.fontFamily=fonts[i];$('time').style.fontWeight=i===3?'700':'200'}else go(page)},i===pref.font?'active':'');b.style.fontFamily=fonts[i];if(i===3)b.style.fontWeight=700})}
function slider(p,name,v,fn){let r=el('label',p,'slider');if(['ses','gunes'].includes(name))icon(r,name);else el('span',r,'',name);let s=el('input',r);s.type='range';s.min=0;s.max=100;s.value=Math.max(0,v||0);s.setAttribute('aria-label',name);let a=el('small',r,'',s.value+'%');s.oninput=()=>a.textContent=s.value+'%';s.onchange=()=>fn(+s.value).catch(fail);if(fn===volume){s.className='master';s.oninput=()=>volume(+s.value);s.onchange=null;volumeView()}return s}
// The Windows helper clears mute on set_volume. Serialize writes and
// ignore snapshots that were taken before the latest acknowledged change.
let audioEpoch=0,audioWriting=false,wanted=null,lastLevel=40,dragId=null;
function volumeView(){
 const v=state.mute?0:Math.max(0,Number(state.vol)||0);
 document.querySelectorAll('.master').forEach(s=>{s.value=v;s.nextElementSibling.textContent=state.mute?'Sessiz':v+'%'});
 if($('knob')){
  $('knob').style.setProperty('--turn',(v*2.7-135)+'deg');
  $('knob').setAttribute('aria-valuenow',v);$('readout').textContent=state.mute?'Sessiz':v+'%';
  const b=$('muteAudio');b.textContent=state.mute?'Sesi aç':'Sessize al';b.setAttribute('aria-pressed',String(!!state.mute))
 }
}
async function flushSound(){
 if(audioWriting)return;
 audioWriting=true;
 try{
  while(wanted){
   const cmd=wanted;wanted=null;
   try{await tool(cmd.name,cmd.args,true)}
   catch(e){if(cmd.epoch===audioEpoch)fail(e)}
   finally{hold=Date.now()+450}
  }
 }finally{audioWriting=false}
}
function sendSound(name,args){
 wanted={name,args,epoch:++audioEpoch};volumeView();return flushSound()
}
function volume(n){
 const level=Math.min(100,Math.max(0,Math.round(Number(n)||0)));
 if(!level){state.mute=true;return sendSound('mute',{on:true})}
 state.vol=lastLevel=level;state.mute=false;return sendSound('set_volume',{level})
}
function muteAudio(){
 if(state.mute)return volume(lastLevel);
 if(state.vol>0)lastLevel=state.vol;
 state.mute=true;return sendSound('mute',{on:true})
}
function stepSound(delta){return volume((state.mute?0:Number(state.vol)||0)+delta)}
function bindSound(p,d,k){
 const bar=el('div',d,'volumeBar');
 button(bar,'−',()=>stepSound(-2)).setAttribute('aria-label','Sesi azalt');
 el('b',bar).id='readout';
 button(bar,'+',()=>stepSound(2)).setAttribute('aria-label','Sesi artır');
 button(d,'Sessize al',muteAudio,'plain').id='muteAudio';
 k.setAttribute('aria-valuemin','0');k.setAttribute('aria-valuemax','100');
 k.setAttribute('aria-description','Yukarı sürükle veya saat yönünde çevir.');
 let startX,startY,startV,cx,cy,radius,lastAngle,mode,level;
 const angle=e=>Math.atan2(e.clientY-cy,e.clientX-cx)*180/Math.PI;
 k.onpointerdown=e=>{
  if(dragId!==null||e.button!==0)return;
  const r=k.getBoundingClientRect();cx=r.left+r.width/2;cy=r.top+r.height/2;
  startX=e.clientX;startY=e.clientY;radius=Math.hypot(startX-cx,startY-cy);
  mode=radius>r.width*.33?'turn':'slide';lastAngle=angle(e);
  level=startV=state.mute?0:Number(state.vol)||0;dragId=e.pointerId;k.setPointerCapture(dragId)
 };
 k.onpointermove=e=>{
  if(e.pointerId!==dragId)return;
  if(mode==='turn'){
   const a=angle(e),delta=(a-lastAngle+540)%360-180;lastAngle=a;
   if(Math.hypot(e.clientX-cx,e.clientY-cy)<radius*.45||Math.abs(delta)>65)return;
   level=Math.max(0,Math.min(100,level+delta/2.7))
  }else{
   const dx=e.clientX-startX,dy=startY-e.clientY;
   if(mode==='slide'){if(Math.max(Math.abs(dx),Math.abs(dy))<4)return;mode=Math.abs(dx)>Math.abs(dy)?'x':'y'}
   level=startV+(mode==='x'?dx:dy)*.55
  }
  const n=Math.max(0,Math.min(100,Math.round(level)));
  if(n!==(state.mute?0:state.vol))volume(n)
 };
 k.onpointerup=k.onlostpointercapture=k.onpointercancel=e=>{if(dragId===e.pointerId)dragId=null};
 k.onkeydown=e=>{if(/^Arrow/.test(e.key)){e.preventDefault();stepSound(/Up|Right/.test(e.key)?2:-2)}};
 k.onwheel=e=>{e.preventDefault();stepSound(-Math.sign(e.deltaY)*2)};
 slider(p,'ses',state.vol,volume);volumeView()
}

const systemKeys={youtube:'YouTube',yt_music:'YT Music',explorer:'Dosyalar',downloads:'İndirilenler',this_pc:'Bilgisayar',screenshot:'Ekran görüntüsü',snip:'Ekran alıntısı',task_manager:'Görev yöneticisi',show_desktop:'Masaüstü',task_view:'Pencereler',calculator:'Hesap',settings:'PC ayarları'};
function keys(edit=false){
let a=apps.map(x=>({id:'a:'+x.key,name:x.ad,key:x.key,run:()=>tool('uygulama_ac',{key:x.key})}));
for(const [id,name] of Object.entries(systemKeys))a.push({id,name,key:id,run:()=>tool('pc_shortcut',{name:id})});
(state.custom||[]).forEach((x,index)=>a.push({id:'c:'+x.ad,name:x.ad,key:'ozel',run:()=>tool('custom',{index})}));
const priorities=['a:chrome','a:spotify','a:discord','a:steam','explorer','youtube'],order=pref.order||[];
function rank(x){const i=order.indexOf(x.id),j=priorities.indexOf(x.id);return i>=0?i:order.length+(j<0?priorities.length:j)}
return a.filter(x=>edit||!pref.hidden.includes(x.id)).sort((x,y)=>Number(pref.fav.includes(y.id))-Number(pref.fav.includes(x.id))||rank(x)-rank(y))
}
// Onyx shortcuts. Each glyph shares a 24-unit grid and inherits the theme.
const glyphs={
 chrome:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 8h9M8.5 14 3.4 5.5M15.5 14 11 22',
 edge:'M2 12C3 1 17-2 21 8c3 8-8 9-10 5 5 2 6-5 0-5-6 0-9 7-5 11M5 11c-4 9 9 15 16 6-7 3-15-2-11-7',
 firefox:'M8 4Q6 6 7 9l4 1-3 3c2 5 9 3 8-2 0-3-4-4-1-9 11 8 7 20-3 20C4 22 0 15 4 7l1 2Z',
 opera:'M21 12a9 10 0 1 1-18 0 9 10 0 1 1 18 0M17 12a5 8 0 1 1-10 0 5 8 0 1 1 10 0',
 brave:'M4 5l4-2 4 1 4-1 4 2 1 5-3 8-6 4-6-4-3-8ZM7 9l3 1-1 4 3 3 3-3-1-4 3-1M10 14h4',
 whatsapp:'M4 17A9.5 9.5 0 1 1 8 21l-6 1ZM8 7c-3 2 3 10 8 10l1-3-3-1-1 1-3-3 1-1-1-3Z',
 discord:'M8 5 5 6Q2 10 2 17l5 2 2-3m7-11 3 1q3 4 3 11l-5 2-2-3M6 8q6-3 12 0M6 15q6 3 12 0M9 12v1m6-1v1',
 telegram:'M2 11 22 3l-4 18-7-5-4 3v-6ZM7 13l10-6-7 8 1 1',
 instagram:'M8 2h8q6 0 6 6v8q0 6-6 6H8q-6 0-6-6V8q0-6 6-6ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M18 6v.5',
 tiktok:'M11 3h4q1 5 6 5v3q-4 0-6-2v7a6 6 0 1 1-7-6v3a3 3 0 1 0 3 3Z',
 spotify:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M5 9q7-2.8 14 .4M6 12.5q6-2.4 12 .4M7 16q5-2 10 .3',
 netflix:'M6 21V3h3l6 12V3h3v18h-3L9 9v12Z',
 vlc:'M10 3h4l5 15H5ZM9 7h6M7 12h10M3 18h18v3H3Z',
 steam:'M2 10a10 10 0 1 1 1 6M19 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M11 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0M2 13l6 3M9 13l3-5m-1 9 6-6',
 epic:'M5 3h14v15l-7 4-7-4ZM15 7H9v8h6M9 11h5',
 ea:'M3 17h12l-2-3H9l2-3H6m2-4h7M12 14l4-6 6 9',
 rockstar:'M4 19 7 5h6c6 0 4 7-1 7H6m4 0 3 5m5-4 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z',
 ubisoft:'M7 5C20-4 28 16 16 21 5 25-3 9 10 6c10-2 11 12 3 12-8 0-6-10 0-8 4 1 1 6-1 4',
 xbox:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M5 18Q8 9 17 4M19 18Q16 9 7 4',
 battlenet:'M5 6c12-7 20 8 12 13C10 24 3 13 9 9c6-4 12 5 6 7-5 2-7-7-3-13M3 16l17-8M8 13l11 8',
 riot:'M2 9l16-6 4 2-2 15-9-1-2-3h8M5 15 2 9m7 5-2-6m6 5-2-6m6 5-1-6',
 vscode:'M3 8l2-2 12 10V3l4 2v14l-4 2L3 8ZM3 16l2 2L17 8V3Z',
 obs:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 6a5 5 0 1 0 9 4M9 19a5 5 0 1 0-1-10M19 11a5 5 0 1 0-8 5',
 word:'M3 5h18v14H3ZM6 9l3 7 3-7 3 7 3-7',
 excel:'M3 4h18v16H3ZM8 8l8 8m0-8-8 8',
 powerpoint:'M3 4h18v16H3ZM10 16V8h3a2.5 2.5 0 0 1 0 5h-3',
 teams:'M2 8h12v12H2ZM5 11h6m-3 0v6m2-12a3 3 0 1 1 6 0m2 3h4v7q0 4-5 4',
 zoom:'M3 6h9q3 0 3 3v9H6q-3 0-3-3ZM15 10l6-4v12l-6-4',
 capcut:'M3 6h15q3 0 3 3v6q0 3-3 3H3V6l18 14M3 18 21 4',
 photoshop:'M2 4h20v16H2ZM6 16V8h3a2.5 2.5 0 0 1 0 5H6m12-3c-5-2-6 2-2 3s2 4-2 3',
 chatgpt:'M8 10V6a5 5 0 0 1 9-2M8 14l-4-2a5 5 0 0 1 4-8M12 17l-4 2a5 5 0 0 1-5-8M16 14v4a5 5 0 0 1-9 2M16 10l4 2a5 5 0 0 1-4 8M12 7l4-2a5 5 0 0 1 5 8M8 10l4-3 4 3v4l-4 3-4-3Z',
 youtube:'M6 5h12q4 0 4 4v6q0 4-4 4H6q-4 0-4-4V9q0-4 4-4ZM10 9l5 3-5 3Z',
 yt_music:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M18.5 12a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M10 9l5 3-5 3Z',
 explorer:'M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z',
 downloads:'M12 3v12m-5-5 5 5 5-5M3 15v3q0 3 3 3h12q3 0 3-3v-3',
 this_pc:'M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM8 21h8m-4-4v4',
 screenshot:'M3 8h4l2-3h6l2 3h4v12H3ZM16 14a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 snip:'M8 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M7 8l14 12M7 16 21 4',
 task_manager:'M3 4h18v16H3ZM6 15v-4m4 4V8m4 7v-3m4 3V9',
 show_desktop:'M2 5h20v14H2ZM17 5v14M5 9h5',
 task_view:'M3 4h13v12H3ZM8 16v4h13V8h-5',
 calculator:'M5 2h14v20H5ZM8 7h8M9 12h.5m5 0h.5M9 17h.5m5 0h.5',
 settings:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h4m4 0h10M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 ozel:'M14 4h6v6M20 4l-9 9M10 5H6q-3 0-3 3v10q0 3 3 3h10q3 0 3-3v-4',
 launch:'M8 6h8q4 0 5 6l1 5q-1 5-5 1l-2-2H9l-2 2q-4 4-5-1l1-5q1-6 5-6ZM6 11h4M8 9v4M16 11h.1M18 9h.1',
 all:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z'
};
function drawKey(b,key){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','glyph');
 path.setAttribute('d',Object.prototype.hasOwnProperty.call(glyphs,key)?glyphs[key]:glyphs.ozel);svg.append(path);b.append(svg);return b
}
let firstKey='',railObserver;
function customize(){catalog(true)}
function catalog(edit=false){
 const p=popup('Kısayollar');p.className='catalog';
 const search=el('input',p);search.type='search';search.placeholder='Uygulama veya komut ara';search.setAttribute('aria-label','Kısayol ara');
 const filters=el('div',p,'filters'),box=el('div',p,'results');let filter='Tümü';
 const actions=el('div',p,'row');
 const mode=button(actions,edit?'Bitti':'Düzenle',()=>{edit=!edit;filter='Tümü';search.value='';mode.textContent=edit?'Bitti':'Düzenle';render()});
 button(actions,'＋ Ekle',()=>{
 const form=popup('Kısayol ekle');form.className='catalog';const n=el('input',form),t=el('input',form);
 n.placeholder='Ad';t.placeholder='Program yolu veya adres';n.maxLength=60;
 const r=el('div',form,'row');button(r,'Geri',()=>catalog(edit));const add=button(r,'Kaydet',async()=>{
 if(!n.value.trim()||!t.value.trim()){(!n.value.trim()?n:t).focus();return}
 add.disabled=true;
 try{state.custom=(await api('kisayol',{islem:'ekle',ad:n.value.trim(),ac:t.value.trim(),ikon:'yildiz'})).custom;catalog(true);shelf()}finally{add.disabled=false}
 },'primary')
 });
 const segments=['Tümü','Favoriler','Uygulamalar','Sistem','Özel'];
 segments.forEach(f=>button(filters,f,()=>{filter=f;render()}));
 function render(){
 const query=search.value.trim().toLocaleLowerCase('tr');
 const list=keys(edit).filter(a=>a.name.toLocaleLowerCase('tr').includes(query)&&
 (filter==='Tümü'||filter==='Favoriler'&&pref.fav.includes(a.id)||filter==='Sistem'&&!a.id.includes(':')||filter==='Özel'&&a.id.startsWith('c:')||filter==='Uygulamalar'&&a.id.startsWith('a:')));
 const old=box.scrollTop;box.replaceChildren();box.classList.toggle('manage',edit);
 Array.from(filters.children).forEach(b=>{b.classList.toggle('active',b.textContent===filter);b.setAttribute('aria-pressed',String(b.textContent===filter))});
 if(!list.length)el('p',box,'',filter==='Favoriler'?'Düzenle ile yıldızlı kısayollar ekle.':'Eşleşen kısayol yok.');
 for(const a of list){
 if(!edit){const b=drawKey(button(box,'',()=>{sheet.close();return a.run()},'short'),a.key);el('span',b,'',a.name);b.title=a.name;continue}
 const r=el('div',box,'editKey');drawKey(r,a.key);el('span',r,'',a.name);
 function persist(){firstKey='';save('onyx',pref);shelf();render()}
 const fav=pref.fav.includes(a.id),hidden=pref.hidden.includes(a.id);
 function control(label,text,fn){const b=button(r,text,fn);b.title=label;b.setAttribute('aria-label',a.name+' · '+label);return b}
 control(fav?'Favoriden çıkar':'Favoriye ekle',fav?'★':'☆',()=>{
 pref.fav=fav?pref.fav.filter(id=>id!==a.id):[a.id,...pref.fav];if(!fav)pref.hidden=pref.hidden.filter(id=>id!==a.id);persist()});
 const group=keys(true).filter(x=>pref.fav.includes(x.id)===fav).map(x=>x.id);
 for(const d of [-1,1]){const i=group.indexOf(a.id),j=i+d;
 control(d<0?'Öne taşı':'Arkaya taşı',d<0?'‹':'›',()=>{
 [group[i],group[j]]=[group[j],group[i]];
 pref.order=group.concat((pref.order||[]).filter(id=>!group.includes(id)));persist()
 }).disabled=j<0||j>=group.length||!!query||!['Tümü','Favoriler'].includes(filter)}
 control(hidden?'Göster':'Gizle',hidden?'Göster':'Gizle',()=>{pref.hidden=hidden?pref.hidden.filter(id=>id!==a.id):pref.hidden.concat(a.id);if(!hidden)pref.fav=pref.fav.filter(id=>id!==a.id);persist()})
 }
 box.scrollTop=old
 }
 search.oninput=render;render()
}
function shelf(){
 const rail=$('rail'),dots=$('dots');if(!rail||!rail.clientWidth)return;
 const list=keys(),n=Math.max(2,Math.min(6,Math.floor(rail.clientWidth/99))),total=Math.ceil(list.length/n);
 let current=Math.floor(Math.max(0,list.findIndex(a=>a.id===firstKey))/n);
 rail.replaceChildren();dots.replaceChildren();rail.style.setProperty('--n',n);
 if(!total)button(rail,'Kısayol seç',customize);
 function move(i,smooth=true){i=Math.max(0,Math.min(total-1,i));rail.scrollTo({left:i*rail.clientWidth,behavior:smooth?'smooth':'auto'})}
 for(let i=0;i<total;i++){
 const group=el('div',rail,'group');group.setAttribute('aria-label','Sayfa '+(i+1));
 for(const a of list.slice(i*n,i*n+n)){
 const b=drawKey(button(group,'',a.run,'short'),a.key);el('span',b,'',a.name);b.title=a.name;b.dataset.key=a.id
 }
 if(total>1)button(dots,'',()=>move(i),'dot').setAttribute('aria-label','Sayfa '+(i+1))
 }
 function sync(){current=Math.round(rail.scrollLeft/Math.max(1,rail.clientWidth));firstKey=list[n*current]?.id||'';
 Array.from(dots.children).forEach((b,i)=>{b.classList.toggle('on',i===current);b.setAttribute('aria-current',i===current?'page':'false');b.hidden=total>7&&Math.abs(i-Math.min(total-4,Math.max(3,current)))>3})}
 rail.onscroll=sync;move(current,false);sync();
 let last=-Infinity;
 rail.onwheel=e=>{if(total>1&&Math.abs(e.deltaY)>Math.abs(e.deltaX)&&!e.ctrlKey){e.preventDefault();if(performance.now()-last>330){move(current+Math.sign(e.deltaY));last=performance.now()}}};
 rail.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();const all=Array.from(rail.querySelectorAll('button')),idx=all.indexOf(e.target)+(e.key==='ArrowRight'?1:-1);if(all[idx]){all[idx].focus({preventScroll:true});move(Math.floor(idx/n))}}}
}
function home(){
 clock(el('div',view,'hero'));let r=el('div',view,'shelf'),rail=el('div',r,'rail');rail.id='rail';
 let start=0,left=0,drag=false,mouse=false;
 rail.onpointerdown=e=>{start=e.clientX;left=rail.scrollLeft;drag=false;mouse=e.pointerType==='mouse'&&e.button===0};
 rail.onpointermove=e=>{if(!mouse||!e.buttons)return;const delta=e.clientX-start;if(Math.abs(delta)>8&&!drag){drag=true;rail.setPointerCapture(e.pointerId);rail.style.scrollSnapType='none'}if(drag)rail.scrollLeft=left-delta};
 rail.onpointercancel=rail.onpointerup=e=>{if(mouse&&drag){rail.style.scrollSnapType='';let dx=start-e.clientX;let step=Math.abs(dx)>rail.clientWidth*.14?Math.sign(dx):0;rail.scrollTo({left:left+step*rail.clientWidth,behavior:'smooth'})}mouse=false};
 rail.addEventListener('click',e=>{if(drag&&e.detail)e.stopImmediatePropagation();drag=false},true);
 rail.ontouchmove=e=>{if(Math.abs(e.touches[0].clientX-start)>9)drag=true};
 const b=drawKey(button(r,'',()=>go('library'),'short launch'),'launch');el('span',b,'','Oyun aç');
 el('div',view,'dots').id='dots';shelf();
 if(window.ResizeObserver){let w=rail.clientWidth;railObserver=new ResizeObserver(()=>{if(rail.clientWidth!==w){w=rail.clientWidth;shelf()}});railObserver.observe(rail)}
 r=el('div',view,'line strip');slider(r,'ses',state.vol,volume).id='mainVol';if(state.bright>=0)slider(r,'gunes',state.bright,level=>tool('set_brightness',{level},true));
 let tools=el('div',r,'line miniTools');
 icon(button(tools,'',()=>tool('mic_mute'),'plain'),'mikrofon').setAttribute('aria-label','Mikrofon');
 icon(button(tools,'',mix,'plain'),'ayar').setAttribute('aria-label','Ses mikseri');
 const all=drawKey(button(tools,'',()=>catalog(),'plain browse'),'all');el('span',all,'','Tümü');all.setAttribute('aria-label','Tüm kısayollar')
}
async function mix(){let p=popup('Ses mikseri');p.style.display='block';slider(p,'ses',state.vol,volume);for(let a of (await api('apps')).apps||[])slider(p,a.Name,a.Vol,level=>api('app-volume',{id:a.Id,level}))}
function genre(){let p=popup('Müzik tarzı');for(const [genre,label] of Object.entries(genres))button(p,label,()=>{sheet.close();return tool('play_music',{genre})});button(p,'Siyah / Krem',()=>theme(!pref.cream),'primary')}
function controls(p){for(let [command,key] of [['previous','onceki'],['play_pause','oynat'],['next','sonraki']]){let b=icon(button(p,'',()=>tool('media',{command},true)),key);b.setAttribute('aria-label',command);if(command==='play_pause')b.className='play'}}
function lyricToggle(p){
 const b=button(p.querySelector('.top'),'Sözler',()=>{
  const box=$('words');box.hidden=!box.hidden;$('art').hidden=!box.hidden;
  b.setAttribute('aria-pressed',String(!box.hidden));b.textContent=box.hidden?'Sözler':'Kapak';
  drawMedia()
 },'wordsBtn');
 b.setAttribute('aria-pressed','false');
 const box=el('div',p,'lyrics');box.id='words';box.hidden=true;
 box.setAttribute('aria-label','Şarkı sözleri');
}
function timedLines(src){
 const lines=[];
 for(const line of src.split(/\r?\n/)){
  const re=/\[(\d+):(\d+(?:\.\d+)?)\]/g,txt=line.replace(re,'').trim();
  for(const m of line.matchAll(re))lines.push({at:Number(m[1])*60+Number(m[2]),txt})
 }
 return lines.sort((a,b)=>a.at-b.at)
}
function syncWords(){
 const box=$('words');if(!box||box.hidden||!box.lines?.length)return;
 const t=(Number(media.pos)||0)+(media.status==='Playing'?(Date.now()-mediaAt)/1000:0);
 let i=-1;
 while(box.lines[i+1]?.at<=t)i++;
 if(box.current===i)return;
 box.current=i;box.querySelector('.now')?.classList.remove('now');
 const row=box.children[i];if(!row){box.scrollTop=0;return}
 row.classList.add('now');
 box.scrollTop=row.offsetTop-(box.clientHeight-row.offsetHeight)/2
}
async function showWords(){
 const box=$('words');if(!box||box.hidden)return;
 const key=JSON.stringify([media.title,media.artist,Math.round(media.len||0)]);
 if(box.key===key)return;
 const token=box.token={};box.key=key;box.lines=[];box.current=null;box.scrollTop=0;
 box.textContent='Şarkı bekleniyor';if(!media.title)return;
 box.textContent='Sözler aranıyor…';
 try{
  const data=await api('lyrics?'+new URLSearchParams({title:media.title,artist:media.artist||'',len:media.len||0}));
  if(!box.isConnected||box.token!==token)return;
  const lines=timedLines(data.synced||'');
  if(lines.length){
   box.textContent='';box.lines=lines;
   for(const l of lines)el('div',box,'verse',l.txt||'♪');
   syncWords()
  }else box.textContent=data.plain||(data.instrumental?'Enstrümantal':'Bu kayıt için söz bulunamadı.')
 }catch{
  if(box.token!==token||!box.isConnected)return;
  box.textContent='Sözlere ulaşılamadı. ';
  button(box,'Tekrar dene',()=>{box.key=null;showWords()})
 }
}
setInterval(()=>{if(page==='music'&&!document.hidden)syncWords()},150);
function music(){let p=el('div',view,'player');top(p,genre);el('div',p,'album').id='art';lyricToggle(p);let m=el('div',p,'meta');el('h1',m).id='track';el('small',m).id='artist';el('progress',m).id='progress';let r=el('div',m,'row');el('small',r).id='pos';el('small',r).id='len';controls(el('div',m,'transport'));let d=el('div',p,'dial'),k=el('div',d,'knob');k.id='knob';k.tabIndex=0;k.setAttribute('role','slider');k.setAttribute('aria-label','Ses');bindSound(p,d,k);drawMedia()}
function fmt(s){s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function drawMedia(){const playing=media.status==='Playing';document.querySelectorAll('.play').forEach(b=>icon(b,playing?'duraklat':'oynat'));if(!$('track'))return;showWords();syncWords();
$('track').textContent=media.title||'Müzik seç';$('artist').textContent=media.artist||media.app||'Sağ üstten müzik tarzı seç';const len=media.len||0,pos=Math.min(len,(media.pos||0)+(playing?(Date.now()-mediaAt)/1000:0));$('progress').value=len?pos/len:0;$('pos').textContent=fmt(pos);$('len').textContent=fmt(len);$('art').style.backgroundImage=art?'url("'+art+'")':'';volumeView()}
function clearImages(){urls.splice(0).forEach(u=>URL.revokeObjectURL(u))}
async function cover(o,e){e.gameId=o.id;try{const blob=await api('oyun/kapak?id='+encodeURIComponent(o.id),undefined,true);if(!e.isConnected||e.gameId!==o.id)return;let u=URL.createObjectURL(blob);if(e.id==='banner'){e.coverURL=u;gameColor(e,u)}urls.push(u);e.style.backgroundImage='linear-gradient(30deg,#040405ef,transparent 92%),url("'+u+'")';e.style.color='white'}catch{}}
async function listGames(refresh=false){games=(await api('oyunlar'+(refresh?'?yenile=1':''))).list||[];if(page==='library')library()}
function library(){clearImages();view.replaceChildren();let r=el('div',view,'row');el('h1',r,'','Oyunlarım');button(r,'Yenile',()=>listGames(true));const g=el('div',view,'grid');if(!games.length)el('p',g,'','Oyun bulunamazsa Yenile ile yeniden tara.');for(const o of games){const b=button(g,'',async()=>{b.disabled=true;try{await tool('oyun_ac',{id:o.id});active=o;go('game')}finally{b.disabled=false}},'cover');el('b',b,'',o.ad);el('small',b,'','▶ Başlat');cover(o,b)}}
function game(){const h=el('div',view,'banner');h.id='banner';el('small',h,'','OYUN MODU');el('h1',h).id='name';el('strong',h).id='fps';el('span',h,'',' FPS');if(active)cover(active,h);let r=el('div',view,'stats');for(const [k,t] of Object.entries({cpu:'CPU',gpu:'GPU',temp:'GPU sıcaklığı',ram:'RAM'})){let a=el('div',r,'metric');el('small',a,'',t);el('b',a).id=k}
const dock=el('div',view,'dock');button(dock,'Oyun aç',()=>go('library'));button(dock,'Müzik',genre);controls(dock);button(dock,'Mikser',mix);button(dock,'Mikrofon',()=>tool('mic_mute'));button(dock,'Kısayollar',()=>catalog());button(view,'FPS ölçüm izni iste',async()=>notice((await api('fps-izin',{})).mesaj)).id='allow';stats();drawMedia()}
function stats(){if(!$('fps'))return;const g=pc.gpu,f=pc.fps;$('name').textContent=f?.uygulama||active?.ad||'Oyun bekleniyor';$('fps').textContent=f?.deger!=null?Math.round(f.deger):'—';$('allow').hidden=!['yok','oturum'].includes(pc.fpsIzin);
for(const [k,v,u] of [['cpu',pc.cpu,'%'],['gpu',g?.kullanim,'%'],['temp',g?.sicaklik,'°C'],['ram',pc.ram,'%']])$(k).textContent=v==null?'—':Math.round(v)+u}
function gameColor(h,u){
 const img=new Image();
 img.onload=()=>{
  if(!h.isConnected||h.coverURL!==u)return;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=36;
  const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,36,36);
  const px=ctx.getImageData(0,0,36,36).data,bins=new Map();
  for(let i=0;i<px.length;i+=4){
   const r=px[i],g=px[i+1],b=px[i+2],max=Math.max(r,g,b),chroma=max-Math.min(r,g,b);
   if(max<40||max-chroma>225||px[i+3]<130)continue;
   const key=(r>>6)*16+(g>>6)*4+(b>>6);
   const a=bins.get(key)||[0,0,0,0,0];
   a[0]+=r;a[1]+=g;a[2]+=b;a[3]++;a[4]+=10+chroma*max/80;bins.set(key,a)
  }
  const sorted=Array.from(bins.values()).sort((a,b)=>b[4]-a[4]);
  const color=a=>a.slice(0,3).map(x=>Math.round(x/a[3])).join(',');
  if(sorted.length){
   view.style.setProperty('--gameA',color(sorted[0]));
   view.style.setProperty('--gameB',color(sorted[1]||sorted[0]));
   view.classList.add('tinted')
  }
 };
 img.src=u
}
function gameKey(s){return String(s||'').toLowerCase().replace(/\.exe$/,'').replace(/[^a-z0-9]/g,'')}
let currentExe='';
function autoGame(){
 if(pc.fps?.oyun){
  miss=0;seen++;
  if(seen<3)return;
  const name=gameKey(pc.fps.uygulama);
  const match=games.find(x=>name&&gameKey(x.process)===name)||games.find(x=>name.length>2&&gameKey(x.ad).includes(name));
  if(currentExe!==name||match&&active?.id!==match.id){
   if(match||currentExe)active=match||null;
   currentExe=name;
   if(page==='game'){
    view.classList.remove('tinted');
    const h=$('banner');h.style.backgroundImage='';h.style.color='';h.coverURL='';h.gameId=null;
    if(active)cover(active,h)
   }
  }
  if(!following&&(page==='game'||(page==='home'&&pref.auto&&!sheet.open))){
   following=true;if(page==='home')go('game')
  }
 }else{
  seen=0;if(++miss>=5&&currentExe){
   currentExe='';active=null;
   if(following&&page==='game'&&!sheet.open)go('home');following=false
  }
 }
}
async function screen(){let id=seq,p=el('div',view,'screen');let touch=false;top(p,()=>{let box=popup('PC ekranı');button(box,touch?'Dokunmayı kapat':'Dokunarak kontrol et',()=>{touch=!touch;sheet.close()});button(box,'Yeniden bağlan',()=>go('screen'))});let img=el('img',p);img.alt='PC ekranına bağlanılıyor';const {bilet}=await api('ekran/bilet');if(id!==seq)return;img.src='/ekran-akis?b='+encodeURIComponent(bilet)+'&w=1280&q=70&fps=20&m=0';img.onerror=()=>{if(id===seq)notice('Akış kesildi. Sağ üstten yeniden bağlan.')};img.onclick=e=>{if(!touch||!img.naturalWidth)return;const r=img.getBoundingClientRect(),s=Math.min(r.width/img.naturalWidth,r.height/img.naturalHeight),x=.5+(e.clientX-r.left-r.width/2)/(s*img.naturalWidth),y=.5+(e.clientY-r.top-r.height/2)/(s*img.naturalHeight);if(x>=0&&y>=0&&x<=1&&y<=1)api('ekran/dokun',{x,y,m:0,act:'click'}).catch(fail)}}
function pad(){el('h2',view,'','Touchpad');const p=el('div',view,'pad','Kaydır · Dokunarak tıkla');let x,y,dist=0,dx=0,dy=0,busy=false;
async function flush(){if(busy||(!dx&&!dy)||page!=='pad')return;busy=true;const move=[dx,dy];dx=dy=0;try{await api('mouse',{move})}catch(e){fail(e)}finally{busy=false;flush()}}
p.onpointerdown=e=>{p.setPointerCapture(e.pointerId);x=e.clientX;y=e.clientY;dist=0};p.onpointermove=e=>{if(!p.hasPointerCapture(e.pointerId))return;let a=e.clientX-x,b=e.clientY-y;x=e.clientX;y=e.clientY;dist+=Math.abs(a)+Math.abs(b);dx+=Math.round(1.6*a);dy+=Math.round(1.6*b);flush()};p.onpointerup=()=>{if(dist<8)api('mouse',{click:'left'}).catch(fail)};
const row=el('div',view,'line');for(let [t,click] of [['Sol tık','left'],['Çift tık','double'],['Sağ tık','right']])button(row,t,()=>api('mouse',{click}));for(let scroll of [120,-120])button(row,scroll>0?'↑':'↓',()=>api('mouse',{scroll}));const r=el('div',view,'bar'),n=el('input',r);n.placeholder='PC’ye yaz';button(r,'Yaz',()=>tool('type_text',{text:n.value}));for(let key of ['escape','space','enter','backspace'])button(r,key,()=>tool('press_key',{key}))}
function scene(){let p=el('div',view,'face'),c=el('canvas',p),ctx=c.getContext('2d'),v=el('video',p);v.hidden=true;v.muted=true;v.loop=true;v.playsInline=true;
top(p,async()=>{const box=popup('Sahne seç');button(box,'İpek',()=>go('scene'));button(box,'Tema değiştir',()=>theme(!pref.cream));for(const item of (await api('sahne-video')).list||[])button(box,item.ad,async()=>{v.src=item.dosya;await v.play();v.hidden=false;sheet.close()})});
function draw(t){if(page!=='scene')return;const w=c.clientWidth,h=c.clientHeight;if(c.width!==w||c.height!==h){c.width=w;c.height=h}ctx.clearRect(0,0,w,h);if(v.hidden)for(let i=0;i<60;i++){let a=i/60,b=t/6500;ctx.beginPath();ctx.moveTo(0,h*(.51+.2*Math.sin(b+a)));ctx.bezierCurveTo(w*.32,h*(.1+.45*a+.14*Math.sin(b)),w*.63,h*(1-.5*a+.13*Math.cos(b)),w,h*(.48+.25*Math.sin(b+a*4)));ctx.strokeStyle=pref.cream?'rgba(83,70,49,.10)':'rgba(216,222,240,.115)';ctx.stroke()}sceneFrame=requestAnimationFrame(draw)}sceneFrame=requestAnimationFrame(draw)}
async function files(){let p=popup('Dosya aktarımı'),f=el('input',p);f.type='file';button(p,'PC’ye gönder',async()=>{const b=f.files[0];if(!b)return;await api('dosya?ad='+encodeURIComponent(b.name),b);sheet.close();notice('PC’ye gönderildi')});
const d=await api('gelen?since=0');for(let x of d.list||[])button(p,'İndir · '+x.ad,async()=>{if(app?.dosyaIndir){app.dosyaIndir(x.id,x.ad);return}const b=await api('gelen/dosya?id='+x.id,undefined,true);let a=el('a',p);a.href=URL.createObjectURL(b);a.download=x.ad;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)})}
function more(){el('h1',view,'','Araçlar');const box=el('div',view,'grid');button(box,'Dosya aktarımı',files);button(box,'PC panosu',()=>{const p=popup('Panoya gönder');let t=el('input',p);t.placeholder='Metin veya bağlantı';button(p,'Gönder',async()=>{await api('gonder',{metin:t.value,ac:false});sheet.close();notice('PC panosuna gönderildi')})});button(box,'PC videosunu aç',async()=>{const d=await api('video',{});if(d.yt&&app?.playYoutube)app.playYoutube(d.yt,d.start);else if(app?.openUrl)app.openUrl(d.url);else if(/^https?:/.test(d.url))window.open(d.url,'_blank','noopener')});button(box,'PC’de devam et',()=>api('video',{islem:'devam'}));button(box,'Ses mikseri',mix);button(box,'Ekran görüntüsü',()=>tool('pc_shortcut',{name:'screenshot'}));el('h2',view,'','Zamanlayıcı').style.marginTop='24px';let r=el('div',view,'line');el('b',r,'',stopwatch?fmt((stopwatch-Date.now())/1000):'00:00').id='timer';for(let n of [5,15,25,45])button(r,n+' dk',()=>{stopwatch=Date.now()+60000*n;tick()});button(r,'Sıfırla',()=>{stopwatch=0;$('timer').textContent='00:00'})}
function settings(){el('h1',view,'','Ayarlar');function row(t){let r=el('div',view,'row setting');el('span',r,'',t);return r}
button(row('Tüm ekranların teması'),pref.cream?'Krem':'Siyah',()=>theme(!pref.cream)).id='tone';button(row('Saat yazı tipi'),'Seç',fontMenu);
for(let [k,t] of [['auto','Oyun açıldığında otomatik geç'],['seconds','Saatte saniyeleri göster']]){let n=el('input',row(t));n.type='checkbox';n.checked=pref[k];n.onchange=()=>{pref[k]=n.checked;save('onyx',pref)}}
button(row('Kısayollar'),'Düzenle',customize);button(row('PC bağlantısı'),'Bağlantıyı kes',reset);el('p',view,'','RAHA Onyx · '+(state.host||'PC'))}
function go(k){view.classList.remove('tinted');if(page==='clock'&&k!=='clock')leaveClock();dragId=null;railObserver?.disconnect();if(sheet.open)sheet.close();if(page==='screen'){let img=view.querySelector('img');if(img)img.removeAttribute('src');api('ekran/birak',{}).catch(()=>{})}if(['home','game','settings','more','pad'].includes(page)&&page!==k)back=page;
seq++;clearImages();cancelAnimationFrame(sceneFrame);page=k;view.replaceChildren();view.scrollTop=0;$('app').classList.toggle('full',['music','scene','clock','screen'].includes(k));$('tabs').replaceChildren();
for(let [id,[label,symbol]] of Object.entries(tabs)){let b=icon(button($('tabs'),'',()=>go(id),id===k?'on':''),symbol);el('span',b,'',label)}
if(k==='clock'){clockPage()}else if(k==='screen')screen().catch(fail);else ({home,music,library,game,settings,scene,more,pad})[k]();
try{app?.keepScreenOn(true)}catch{}}
async function poll(){if(!pin||live||document.hidden||$('app').hidden)return;live=true;try{
const stamp=audioEpoch,locked=audioWriting||!!wanted||dragId!==null||Date.now()<hold;
let s=await api('state');
if(locked||stamp!==audioEpoch||audioWriting||dragId!==null||s.vol==null||s.vol<0){s.vol=state.vol;s.mute=state.mute}
else if(s.vol>0)lastLevel=s.vol;
state=s;volumeView();$('host').textContent=state.host+' · Bağlı';
try{pc=await api('pc');stats();autoGame()}catch{pc={};stats()}
try{media=await api('media');mediaAt=Date.now();if(media.art!==artId){if(art)URL.revokeObjectURL(art);art=artId='';if(media.art){const b=await api('media/art?k='+encodeURIComponent(media.art),undefined,true);art=URL.createObjectURL(b);artId=media.art}}drawMedia()}catch{media={};drawMedia()}
}catch(e){$('host').textContent='Bağlantı kesildi';pc={};stats()}finally{live=false}}
async function connect(){try{state=await api('state');lastLevel=state.vol>0?state.vol:40;save('pin',pin);$('login').hidden=true;$('app').hidden=false;$('code').value='';$('err').textContent='';go('home');$('host').textContent=state.host+' · Bağlı';api('uygulamalar').then(d=>{apps=d.list||[];shelf()}).catch(fail);listGames().catch(fail);poll();const key=location.hash.match(/k=(\w+)/)?.[1];if(key)window.rahaKisayol(key)}catch(e){reset();$('err').textContent=e.message}}
$('login').onsubmit=e=>{e.preventDefault();pin=$('code').value.trim();connect()};if(app?.changeServer){$('server').hidden=false;$('server').onclick=()=>app.changeServer()}
window.rahaKisayol=k=>{if(!pin)return;if(k==='raha')go('clock');if(['previous','play_pause','next'].includes(k))tool('media',{command:k}).catch(fail)};
window.rahaIndirildi=(id,ok,msg)=>notice(msg||(ok?'İndirildi':'İndirilemedi'));
if(!window.ResizeObserver)window.addEventListener('resize',shelf);document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});setInterval(tick,1000);setInterval(poll,2200);window.__rahaOk=true;if(pin)connect()
})();