const $=s=>document.querySelector(s);
const P={
 gemini:{n:'Gemini',m:'gemini-3.5-flash-lite',l:'https://aistudio.google.com/apikey'},
 mistral:{n:'Mistral',m:'mistral-small-latest',u:'https://api.mistral.ai/v1/chat/completions',l:'https://console.mistral.ai/api-keys'},
 openrouter:{n:'OpenRouter',m:'openrouter/free',u:'https://openrouter.ai/api/v1/chat/completions',l:'https://openrouter.ai/keys'},
};
const DL={
 mistral:['mistral-small-latest','mistral-large-4-0','codestral-latest','ministral-3b-2512'],
 gemini:['gemini-3.5-flash-lite','gemini-3.5-flash','gemini-3.8-flash','gemini-3.1-flash-lite','gemini-flash-lite-latest','gemini-flash-latest'],
 openrouter:['openrouter/free','deepseek/deepseek-r1:free','meta-llama/llama-3.3-70b-instruct:free','google/gemma-3-27b-it:free','qwen/qwen3-235b-a22b:free','mistralai/mistral-small-3.2-24b-instruct:free'],
};
const SYS0='';
const SYSLANG='رد بنفس اللغة واللهجة اللي المستخدم كتب أو اتكلم بيها.';
const SYSPROTO='بروتوكول التطبيق (مش جزء من شخصيتك ومتتكلمش عنه):\n• لو بعتلك ملف Word أو Excel أو PDF وطلبت تعديل فيه، رجّع الملف كامل بعد التعديل في بلوك file بنفس النوع، ومتكتبش الملف في الشات كلام عادي.\n• الصور: تقدر تقراها وتوصفها وتستخرج منها الكلام. تعديل الصورة نفسها محتاج موديل صور، وده مش متاح على النسخة المجانية، فلو طلب تعديل صورة قول السطر ده بالظبط: «أقدر أقرأ الصورة وأوصفها وأستخرج منها الكلام، لكن تعديلها نفسه محتاج موديل صور مش متاح في النسخة المجانية»، ومتضيفش أي اعتذار أو شرح زيادة.\n• ممنوع تعمل ملف من نفسك؛ بلوك الملف بيتكتب بس لما يطلب ملف صراحةً.\n• لو طلبت تطلع ملف للمستخدم، اكتبه في آخر الرد جوه بلوك بالشكل ده: ```file:اسم-الملف.docx ثم المحتوى ثم ``` — وللإكسيل خلّي الاسم ينتهي بـ .xlsx واكتب الصفوف جوه البلوك CSV مفصولة بفواصل (التطبيق بيحوّلها لإكسيل حقيقي)، ولو طلب CSV صراحةً سمّيه .csv، وللـPDF النص عادي والعنوان في أول سطر، وللباوربوينت كل سلايد بعده سطر فيه --- وأول سطر فيه عنوانها.\n• لو الرسالة فيها ريكورد صوتي، أول سطر في ردك يبقى [[VOICE]] وبعده على نفس السطر نص اللي قاله بالظبط وبنفس لهجته، وبعد كده ردك على طول. السطر ده بيتشال قبل العرض، وبيستخدم بس عشان كلامه يبان في الشات.';
function sysBody(){return String(S.sys||'').trim()}
function sysText(){return [sysBody(),SYSLANG,SYSPROTO].filter(Boolean).join('\n\n')}
const ld=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
let S=ld('s',{}); S.p=S.p||'gemini'; S.k=S.k||{}; S.m=S.m||{}; S.am=S.am||{}; S.cap=S.cap||{}; S.lang=S.lang||'ar-EG'; S.custom=S.custom||[];
function normUrl(u){u=String(u||'').replace(/\s+/g,'');if(!u)return u;if(/\/chat\/completions$/.test(u))return u;return u.replace(/\/+$/,'')+'/chat/completions'}
function addProv(c){if(!c||!c.id)return;P[c.id]={n:c.n||c.id,u:normUrl(c.u),m:c.m||'',custom:true};if(S.k[c.id]==null)S.k[c.id]=''}
S.custom.forEach(addProv);
let CONVS=ld('nv.chats',[]); if(!Array.isArray(CONVS))CONVS=[];
let curId=ld('nv.cur',null);
function newId(){return 'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function conv(){var c=CONVS.filter(function(x){return x.id===curId})[0];if(!c){c={id:newId(),title:'',p:S.p||'gemini',ts:Date.now(),msgs:[]};CONVS.unshift(c);curId=c.id}if(!c.msgs)c.msgs=[];if(!P[c.p])c.p='gemini';return c}
(function(){ if(CONVS.length)return; try{var old=ld('h',null); if(old&&old.length){var c={id:newId(),title:'محادثة سابقة',p:S.p,ts:Date.now(),msgs:old.map(function(m){return {role:m.role,text:m.text,err:m.err,atts:(m.atts||[]).map(function(a){return {name:a.name,kind:'old'}})}})};CONVS=[c];curId=c.id}}catch(e){} })();
if(curId&&!CONVS.some(function(c){return c.id===curId}))curId=CONVS.length?CONVS[0].id:null;
let msgs=conv().msgs;
S.p=conv().p||S.p;
let pend=[],busy=false,pendVoice=false;
let saveWarnT=0;
function saveWarn(){
 const el=$('#savewarn');if(!el)return;
 el.textContent='⚠ مش قادر أحفظ المحادثات على الجهاز (المساحة قربت تخلص).';
 el.classList.add('on');
 clearTimeout(saveWarnT);
 saveWarnT=setTimeout(()=>el.classList.remove('on'),9000);
}
function saveOk(){const el=$('#savewarn');if(el)el.classList.remove('on')}
/* File bytes stay in memory for the open conversation, but only the newest
   attachment turn is written to storage; older turns keep just the file name. */
function trimConvs(keepNewest){
 const cur=CONVS.filter(c=>c.id===curId)[0];
 let newest=-1,newestFile=-1;
 if(keepNewest&&cur&&cur.msgs){
  for(let i=cur.msgs.length-1;i>=0;i--){const at=cur.msgs[i].atts||[];if(at.some(a=>a.data||a.uri)){newest=i;break}}
  for(let i=cur.msgs.length-1;i>=0;i--){if(cur.msgs[i].file&&cur.msgs[i].file.content!=null){newestFile=i;break}}
 }
 return CONVS.map(c=>{
  const isCur=cur&&c.id===cur.id;
  return {id:c.id,title:c.title,p:c.p,ts:c.ts,msgs:(c.msgs||[]).map((m,i)=>{
   const o={role:m.role,text:m.text};if(m.voice)o.voice=1;
   if(m.err)o.err=m.err;
   if(m.file){o.file=(isCur&&i===newestFile)?m.file:{name:m.file.name}}
   if(m.atts&&m.atts.length){
    o.atts=m.atts.map(a=>{
     const heavy=a.data||a.uri;
     if(!heavy)return a;
     if(isCur&&i===newest&&!a.failed)return a;
     return a.failed?{name:a.name,type:a.type,kind:'old',failed:1}:{name:a.name,type:a.type,kind:'old'};
    });
   }
   return o;
  })};
 });
}
/* ---- every conversation lives in IndexedDB, with no size cap ----
   localStorage keeps a small trimmed copy so the app opens instantly and still
   works if IndexedDB is unavailable; the two are merged on boot, and the copy
   with more messages wins, so nothing is ever dropped by the small store. */
const CHDB={db:null,dead:false};
function chOpen(){
 if(CHDB.db)return Promise.resolve(CHDB.db);
 if(CHDB.dead||!window.indexedDB)return Promise.reject(new Error('no-idb'));
 return new Promise(function(res,rej){
  var r;
  try{r=indexedDB.open('nova-chats',1)}catch(e){CHDB.dead=true;return rej(e)}
  r.onupgradeneeded=function(){try{r.result.createObjectStore('chats',{keyPath:'id'})}catch(e){}};
  r.onsuccess=function(){CHDB.db=r.result;res(r.result)};
  r.onerror=function(){CHDB.dead=true;rej(r.error||new Error('idb'))};
  r.onblocked=function(){CHDB.dead=true;rej(new Error('blocked'))};
 });
}
function chPut(c){
 if(!c||!c.id)return Promise.resolve(false);
 var rec={id:c.id,title:c.title||'',p:c.p||'',ts:c.ts||Date.now(),msgs:c.msgs||[]};
 return chOpen().then(function(db){
  return new Promise(function(res,rej){
   var tx;
   try{tx=db.transaction('chats','readwrite')}catch(e){return rej(e)}
   try{tx.objectStore('chats').put(rec)}catch(e){return rej(e)}
   tx.oncomplete=function(){res(true)};
   tx.onerror=function(){rej(tx.error)};
  });
 }).catch(function(){CHDB.dead=true;return false});
}
function chDel(id){
 return chOpen().then(function(db){
  return new Promise(function(res,rej){
   var tx;
   try{tx=db.transaction('chats','readwrite')}catch(e){return rej(e)}
   try{tx.objectStore('chats').delete(id)}catch(e){return rej(e)}
   tx.oncomplete=function(){res(true)};
   tx.onerror=function(){rej(tx.error)};
  });
 }).catch(function(){return false});
}
function chAll(){
 return chOpen().then(function(db){
  return new Promise(function(res,rej){
   var tx;
   try{tx=db.transaction('chats','readonly')}catch(e){return rej(e)}
   var rq=tx.objectStore('chats').getAll();
   rq.onsuccess=function(){res(rq.result||[])};
   rq.onerror=function(){rej(rq.error)};
  });
 }).catch(function(){return []});
}
function convWeight(c){
 var n=(c&&c.msgs||[]).length,w=0;
 (c&&c.msgs||[]).forEach(function(m){
  w+=String(m.text||'').length;
  (m.atts||[]).forEach(function(a){if(a&&a.data)w+=String(a.data).length});
  if(m.file&&m.file.content!=null)w+=String(m.file.content).length;
 });
 return n*1e7+w;
}
/* the boot merge: keep whichever copy of a conversation is richer */
function chBoot(){
 return chAll().then(function(list){
  if(!list||!list.length){CONVS.forEach(function(c){chPut(c)});return}
  var changed=false;
  list.forEach(function(d){
   if(!d||!d.id)return;
   var c=CONVS.filter(function(x){return x.id===d.id})[0];
   if(!c){CONVS.push(d);changed=true;return}
   if(convWeight(d)>convWeight(c)){Object.assign(c,d);changed=true}
  });
  CONVS.forEach(function(c){chPut(c)});
  if(changed){
   if(!curId&&CONVS.length)curId=CONVS[0].id;
   if(curId){
    var cur=CONVS.filter(function(x){return x.id===curId})[0];
    if(cur&&cur.msgs&&cur.msgs!==msgs){msgs=cur.msgs;if(cur.p&&P[cur.p])S.p=cur.p;render()}
   }
   renderChats();
  }
 });
}
const STORE_MAX=2400000;
function sv(){
 try{localStorage.setItem('s',JSON.stringify(S))}catch(e){saveWarn();return}
 let ok=false;
 try{
  const full=JSON.stringify(trimConvs(true));
  if(full.length<=STORE_MAX){localStorage.setItem('nv.chats',full);ok=true}
  else{localStorage.setItem('nv.chats',JSON.stringify(trimConvs(false)));ok=true}
 }catch(e){
  try{localStorage.setItem('nv.chats',JSON.stringify(trimConvs(false)));ok=true}catch(e2){}
 }
 try{localStorage.setItem('nv.cur',JSON.stringify(curId))}catch(e){}
 if(ok)saveOk();else saveWarn();
 chSaveSoon();
}
/* the phone can kill the app right after it goes to the background; write the
   conversations out at that moment instead of waiting for the next change. */
addEventListener('pagehide',function(){try{sv()}catch(e){}});
addEventListener('visibilitychange',function(){try{if(document.visibilityState==='hidden')sv()}catch(e){}});
let chSaveT=null;
const chSigs={};
function chSigOf(c){return c.id+'|'+((c.msgs||[]).length)+'|'+String(c.title||'')+'|'+(c.ts||0)}
function chSaveSoon(){
 if(!CONVS.length)return;
 if(chSaveT)clearTimeout(chSaveT);
 chSaveT=setTimeout(function(){
  chSaveT=null;
  CONVS.forEach(function(c){
   if(!c||!c.id)return;
   const sig=chSigOf(c);
   if(chSigs[c.id]===sig)return;
   chSigs[c.id]=sig;
   chPut(c);
  });
 },250);
}
function ago(t){var d=Date.now()-(t||0),m=Math.floor(d/60000);if(m<1)return 'الآن';if(m<60)return m+' دقيقة';var h=Math.floor(m/60);if(h<24)return h+' ساعة';var dd=Math.floor(h/24);if(dd===1)return 'امبارح';if(dd<7)return dd+' أيام';try{return new Date(t).toLocaleDateString('ar-EG')}catch(e){return ''}}
let chatPage=1,chatQ='';
const CHAT_PAGE=30;
function chatHit(c,q){
 if(!q)return '';
 const t=String(c.title||'').toLowerCase();
 if(t.indexOf(q)>=0)return '';
 const ms=c.msgs||[];
 for(let i=ms.length-1;i>=0;i--){
  const tx=String(ms[i].text||'');
  if(tx.toLowerCase().indexOf(q)>=0){
   const at=tx.toLowerCase().indexOf(q);
   return tx.slice(Math.max(0,at-24),at+q.length+40).replace(/\s+/g,' ');
  }
 }
 return null;
}
function renderChats(){
 var el=$('#clist');if(!el)return;
 var q=String(chatQ||'').trim().toLowerCase();
 var all=CONVS.slice().sort(function(a,b){return (b.ts||0)-(a.ts||0)});
 var list=q?all.filter(function(c){return chatHit(c,q)!==null}):all;
 var show=list.slice(0,chatPage*CHAT_PAGE);
 if(!show.length){
  el.innerHTML='<div class="cempty">'+(q?'مفيش حاجة فيها «'+esc(chatQ)+'»':'مفيش محادثات. ابدأ واحدة جديدة.')+'</div>';
  return;
 }
 el.innerHTML=show.map(function(c){
  var pr=P[c.p]?P[c.p].n:(c.p||'');
  var snip=q?chatHit(c,q):'';
  return '<div class="crow'+(c.id===curId?' on':'')+'" data-id="'+c.id+'"><div class="cbody"><div class="ct">'+esc(c.title||'محادثة جديدة')+'</div>'+
   (snip?'<div class="csnippet">'+esc(snip)+'</div>':'')+
   '<div class="cm">'+esc(pr)+' · '+esc(ago(c.ts))+'</div></div><div class="ca"><button class="cb" data-act="clr" title="مسح الرسائل">🧹</button><button class="cb" data-act="ren" title="تغيير الاسم">✏</button><button class="cb" data-act="del" title="حذف المحادثة">🗑</button></div></div>';
 }).join('')+(list.length>show.length?'<button type="button" class="cmore" id="cmore">المزيد ('+(list.length-show.length)+' محادثة)</button>':'');
}
$('#csearch').addEventListener('input',function(){chatQ=this.value||'';chatPage=1;renderChats()});
function openChats(){renderChats();$('#cpanel').classList.add('on')}
function closeChats(){$('#cpanel').classList.remove('on')}
function switchConv(id){curId=id;msgs=conv().msgs;S.p=conv().p;pend=[];chips();fillProv();render();closeChats();sv()}
function newConv(){var c={id:newId(),title:'',p:S.p||'gemini',ts:Date.now(),msgs:[]};CONVS.unshift(c);curId=c.id;msgs=c.msgs;pend=[];chips();fillProv();render();closeChats();sv()}
const esc=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function md(t){return t.split('```').map((p,i)=>{
 if(i%2){p=p.replace(/^[^\n]*\n/,'');return '<pre><code>'+esc(p)+'</code></pre>'}
 return esc(p).replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/^#{1,4} (.*)$/gm,'<b>$1</b>').replace(/\n/g,'<br>')}).join('')}
function render(){
 const c=$('#chat');
 const near=(c.scrollHeight-c.scrollTop-c.clientHeight)<160;
 if(!msgs.length){
  const noKey=!Object.keys(P).some(function(k){return anyKeys(k).length});
  if(noKey){
   c.innerHTML='<div class="empty"><b>Nova محتاجة مفتاح واحد تبدأ بيه.</b>'+
    '<div class="ehint">أضف مفتاح من إعدادات التطبيق، وبعدها المحادثة تشتغل عادي.</div>'+
    '<div class="esug"><button type="button" data-act="openset">افتح الإعدادات</button></div></div>';
   return;
  }
  c.innerHTML='';
  return;
 }
 c.innerHTML='';
 msgs.forEach((m,i)=>{
  const d=document.createElement('div');d.className='m '+(m.role==='user'?'u':'a')+(m.err?' err':'');d.dataset.i=i;
  let h='';
  const aud=[];
  if(m.atts&&m.atts.length){
   const rest=[];
   m.atts.forEach(a=>{const tt=String(a.type||'').toLowerCase();if(tt.indexOf('audio/')===0)aud.push(a);else rest.push(a)});
   if(rest.length)h+='<div class="chips">'+rest.map(a=>{
    const tt=String(a.type||'').toLowerCase();
    if(!a.failed&&tt.indexOf('image/')===0&&a.data)return '<img class="cimg" src="'+a.data+'" data-mi="'+i+'" data-ai="'+m.atts.indexOf(a)+'" alt="">';
    return '<span class="chip">'+(a.failed?'⚠ ':'📄 ')+esc(a.name)+'</span>';
   }).join('')+'</div>';
   if(aud.length)h+='<div class="vwrap">'+aud.map((a,k)=>a.failed?'<span class="vold">⚠ تعذر إرسال الريكورد</span>':(a.data?'<span class="vslot" data-ai="'+k+'"></span>':(String(m.text||'').trim()?'<span class="vold">🎙 ريكورد صوتي</span>':''))).join('')+'</div>';
  }
  let body=m.text||'';
  if(m.voice)body=aud.length?'':(String(body).trim()?'🎙 ريكورد صوتي':'');
  if(m.streaming){const k=body.indexOf('```file:');if(k>=0)body=body.slice(0,k)}
  h+=md(body);
  if(m.file){
   const ext=(m.file.name.split('.').pop()||'').toLowerCase();
   const lbl=ext==='docx'?'Word':ext==='xlsx'?'Excel':ext==='pptx'?'PowerPoint':ext==='pdf'?'PDF':ext==='csv'?'CSV':ext==='md'?'Markdown':'نص';
   const rebuilt=(ext==='pdf'&&msgs.some(function(x,j){return j<i&&(x.atts||[]).some(function(a){return /\.pdf$/i.test(String(a.name||''))})}));
   h+='<div class="fcard"><span class="fic">📄</span><span class="fmeta"><span class="fname">'+esc(m.file.name)+'</span><span class="ftype">'+lbl+(rebuilt?' · نسخة من النص، التنسيق الأصلي مش محفوظ':'')+'</span></span><span class="fbtns"><button class="fsv" data-f="'+i+'">حفظ في الموبايل</button><button class="fsv fsh" data-f="'+i+'">مشاركة الملف</button></span></div>';
  }
  if(m.note&&!m.err)h+='<div class="mnote">'+esc(m.note)+'</div>';
  if(m.role!=='user'&&!m.err&&!m.streaming)h+='<div class="mact"><button class="sp" data-i="'+i+'">🔊 اسمع</button><button class="cp" data-i="'+i+'">نسخ</button><button class="sh" data-i="'+i+'">مشاركة</button></div>';
  if(m.err&&i===msgs.length-1)h+='<div class="mact"><button class="rt">جرب تاني</button></div>';
  if(!m.ts)m.ts=Date.now();
  try{
   const dt=new Date(m.ts);
   const hh=String(dt.getHours()).padStart(2,'0')+':'+String(dt.getMinutes()).padStart(2,'0');
   let mt='<div class="mt">';
   if(m.role!=='user'&&m.model)mt+='<span class="mmd" title="الموديل اللي رد">'+esc(m.model)+'</span>';
   mt+='<span>'+hh+'</span></div>';
   h+=mt;
  }catch(e){}
  d.innerHTML=h;c.appendChild(d);
  if(aud.length)aud.forEach((a,k)=>{const sl=d.querySelector('.vslot[data-ai="'+k+'"]');if(!sl)return;
   if(!a._el){a._el=document.createElement('audio');a._el.preload='metadata';const u=audioUrl(a);if(u)a._el.src=u}
   const w=document.createElement('div');w.className='vab';
   w.innerHTML='<button type="button" class="vplay" aria-label="تشغيل">▶</button><div class="vbar"><div class="vfill"></div></div><span class="vtime">0:00</span>';
   sl.appendChild(w);
   a._el.style.display='none';sl.appendChild(a._el);
   vabWire(w,a._el);
  });
 });
 try{hdr()}catch(e){}
 if(near)c.scrollTop=c.scrollHeight;
 const te=$('#toend'); if(te)te.classList.toggle('on',!near);
}
function audioUrl(a){
 if(a._u)return a._u;
 try{
  const s=String(a.data||'');const b=atob(s);const n=b.length;const u=new Uint8Array(n);
  for(let i=0;i<n;i++)u[i]=b.charCodeAt(i);
  a._u=URL.createObjectURL(new Blob([u],{type:a.type||'audio/mp4'}));
  return a._u;
 }catch(e){return ''}
}
function fmtT(s){s=Math.max(0,Math.floor(Number(s)||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function vabWire(w,el){
 const pb=w.querySelector('.vplay'),bar=w.querySelector('.vbar'),fill=w.querySelector('.vfill'),tm=w.querySelector('.vtime');
 function paint(){
  const d=isFinite(el.duration)&&el.duration>0?el.duration:0;
  const cur=Number(el.currentTime)||0;
  if(fill)fill.style.width=(d?Math.min(100,cur/d*100):0)+'%';
  if(tm)tm.textContent=(el.paused&&d)?fmtT(d):fmtT(cur);
  if(pb)pb.textContent=el.paused?'▶':'❚❚';
 }
 el.addEventListener('timeupdate',paint);
 el.addEventListener('loadedmetadata',paint);
 el.addEventListener('durationchange',paint);
 el.addEventListener('play',paint);
 el.addEventListener('pause',paint);
 el.addEventListener('ended',paint);
 if(pb)pb.onclick=function(ev){
  ev.stopPropagation();
  if(el.paused){
   try{document.querySelectorAll('audio').forEach(function(x){if(x!==el){try{x.pause()}catch(e){}}})}catch(e){}
   const p=el.play();if(p&&p.catch)p.catch(function(){});
  }else{try{el.pause()}catch(e){}}
 };
 if(bar)bar.onclick=function(ev){
  const r=bar.getBoundingClientRect();
  let x=(ev.clientX-r.left)/(r.width||1);
  x=Math.max(0,Math.min(1,x));
  const d=el.duration;
  if(isFinite(d)&&d>0){try{el.currentTime=x*d}catch(e){}}
  paint();
 };
 paint();
}
function splitVoice(t){
 const s=String(t||'');
 const m=s.match(/^\s*\[\[\s*VOICE\s*\]\]\s*([^\n]*)(\n|$)/i);
 if(!m)return {transcript:'',answer:s.replace(/^\s*\[\[\s*VOICE\s*\]\]\s*/i,'')};
 return {transcript:String(m[1]||'').replace(/^[*_\s]+|[*_\s]+$/g,'').trim(),answer:s.slice(m[0].length).trim()};
}
function msgText(i){const m=msgs[i];return m?String(m.text||''):''}
function copyText(t){
 const fb=function(){
  try{const ta=document.createElement('textarea');ta.value=t;ta.style.position='fixed';ta.style.top='-1000px';document.body.appendChild(ta);ta.select();document.execCommand('copy');document.body.removeChild(ta);st('اتنسخ')}
  catch(e){st('النسخ مش متاح')}
 };
 if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(function(){st('اتنسخ')}).catch(fb);return}
 fb();
}
$('#chat').addEventListener('click',e=>{
 if(e.target.closest('[data-act="openset"]')){openSet();return}
 const b=e.target.closest('button');
 if(!b)return;
 if(b.classList.contains('sp')){speak(msgText(+b.dataset.i));return}
 if(b.classList.contains('cp')){copyText(msgText(+b.dataset.i));return}
 if(b.classList.contains('sh')){const t=msgText(+b.dataset.i);if(window.Nova&&window.Nova.share){try{window.Nova.share(t);return}catch(err){}}copyText(t);return}
 if(b.classList.contains('rt')){retryLast();return}
 const f=b.closest('.fsv');
 if(f&&f.classList.contains('fsh')){const m=msgs[+f.dataset.f];if(m&&m.file&&window.shareReturned)window.shareReturned(m.file,f);return}
 if(f&&window.saveReturned){const m=msgs[+f.dataset.f];if(m&&m.file)window.saveReturned(m.file,f)}
});
document.addEventListener('contextmenu',function(e){try{e.preventDefault()}catch(x){}});
$('#chat').addEventListener('contextmenu',function(e){
 e.preventDefault();
 const b=e.target.closest('[data-i]');
 if(!b)return;
 const m=msgs[+b.dataset.i];
 if(m&&m.dbg)st(m.dbg.slice(0,160));
});
$('#toend').onclick=function(){const c=$('#chat');c.scrollTop=c.scrollHeight;$('#toend').classList.remove('on')};
$('#chat').addEventListener('scroll',function(){const c=$('#chat');const te=$('#toend');if(te)te.classList.toggle('on',(c.scrollHeight-c.scrollTop-c.clientHeight)>200)});
function speak(t){
 if(!('speechSynthesis' in window))return;
 speechSynthesis.cancel();
 const u=new SpeechSynthesisUtterance(t.replace(/```[\s\S]*?```/g,' ').replace(/[*#`]/g,''));
 u.lang=/[\u0600-\u06FF]/.test(t)?'ar':'en-US';speechSynthesis.speak(u);
}
/* ---- reading replies aloud: the phone's own engine, free, no service ---- */
function ttsInfo(){
 try{
  if(window.Nova&&window.Nova.ttsState)return JSON.parse(String(window.Nova.ttsState()))||{};
 }catch(e){}
 return {};
}
const SPK_LINE='صوت عربي مش متسطب على الموبايل، فمش هقدر أقرا الردود. نزّله من: إعدادات الموبايل ← اللغة والإدخال ← تحويل النص لكلام ← نزّل العربية.';
function spkHint(on){const h=$('#spkhint');if(h)h.hidden=!on}
function spkLabel(){
 const t=$('#mspkt');if(!t)return;
 t.textContent=S.spk?'🔈 اقرأ الردود بصوت: شغال':'🔈 اقرأ الردود بصوت: مقفول';
}
function setSpk(on){
 S.spk=!!on;
 try{sv()}catch(e){}
 const c=$('#spk');if(c)c.checked=S.spk;
 spkLabel();
 if(!S.spk){try{speechSynthesis&&speechSynthesis.cancel()}catch(e){};spkHint(0);return}
 const i=ttsInfo();
 if(i&&i.ar&&i.ar!=='ok'){spkHint(1);st(SPK_LINE)}
 else spkHint(0);
}
/* the shell says the Arabic voice is missing (or the engine is down): say it
   once, in Arabic, and leave the settings button in front of him */
window.__novaNoArabic=function(kind){
 try{
  spkHint(1);
  st(kind==='down'
    ?'محرك الصوت في الموبايل مش جاهز، فمش هقدر أقرا الردود دلوقتي. جرّب تقفل التطبيق وتفتحه تاني.'
    :SPK_LINE);
 }catch(e){}
};
function chips(){
 $('#chips').innerHTML=pend.map(function(f,i){
  const img=String((f&&f.type)||'').toLowerCase().indexOf('image/')===0;
  return '<span class="chip"'+(img?' data-pi="'+i+'" style="cursor:pointer"':'')+'>'+(img?'🖼':'📄')+' '+esc(f.name)+' <small>'+fbSize(f.size)+'</small> <b data-i="'+i+'">✕</b></span>';
 }).join('');
 try{sendVis()}catch(e){}
}
$('#chips').addEventListener('click',e=>{
 const b=e.target.closest('b');if(b){pend.splice(+b.dataset.i,1);chips();return}
 const c=e.target.closest('.chip[data-pi]');if(c){iePend(+c.dataset.pi)}
});
const addFiles=l=>{pend.push(...l);chips()};
const PICK={
 image:'image/*',
 video:'video/*',
 audio:'audio/*,audio/mp4,audio/x-m4a,audio/mpeg,audio/mp3,audio/aac,audio/wav,audio/ogg,audio/opus,audio/flac,audio/amr,audio/3gpp',
 doc:'application/pdf,application/msword,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/*,application/json,application/rtf,application/epub+zip,application/zip,application/vnd.rar',
 any:'*/*',
 drive:'application/x-nova-drive',
 gallery:'image/*',
 file:'*/*'
};
function openPick(){const d=$('#pickdlg');if(!d)return;try{if(d.showModal)d.showModal();else d.setAttribute('open','')}catch(e){d.setAttribute('open','')}}
$('#att').onclick=openPick;
$('#pickdlg').addEventListener('click',function(e){
 const b=e.target.closest('[data-pick]');
 if(b){
  const k=b.dataset.pick;
  try{$('#pickdlg').close()}catch(err){}
  st('');
  if(k==='camera'){$('#fc').click();return}
  if(k==='file'){try{$('#fi').setAttribute('accept','*/*')}catch(err){} $('#fi').click();return}
  const a=PICK[k]||'*/*';
  try{$('#fi').setAttribute('accept',a)}catch(err){}
  $('#fi').click();
  return;
 }
 if(e.target.closest('#pickclose')||e.target===$('#pickdlg')){try{$('#pickdlg').close()}catch(err){}}
});
$('#cam').onclick=()=>$('#fc').click();
$('#fi').onchange=e=>{const l=[...e.target.files];e.target.value='';try{$('#fi').setAttribute('accept','*/*')}catch(err){};if(l.length)addFiles(l)};
$('#fc').onchange=e=>{const l=[...e.target.files];e.target.value='';if(l.length)addFiles(l)};
addEventListener('paste',e=>{const f=[...(e.clipboardData?.files||[])];if(f.length){addFiles(f)}});
let dc=0;
addEventListener('dragenter',e=>{e.preventDefault();dc++;$('#drop').style.display='flex'});
addEventListener('dragleave',e=>{dc--;if(dc<=0){dc=0;$('#drop').style.display='none'}});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();dc=0;$('#drop').style.display='none';addFiles([...e.dataTransfer.files])});

const TXT=/\.(txt|md|csv|tsv|json|xml|html?|css|js|ts|jsx|tsx|py|java|c|cpp|h|cs|go|rs|rb|php|sh|sql|yml|yaml|ini|log|srt|tex|swift|kt)$/i;
const isTxt=f=>f.type.startsWith('text/')||TXT.test(f.name)||f.type==='application/json';
const b64=f=>new Promise((r,j)=>{const x=new FileReader();x.onload=()=>r(x.result.split(',')[1]);x.onerror=j;x.readAsDataURL(f)});
const st=t=>$('#st').textContent=t||'';
const INLINE_MAX=12e6;
const MEDIA_EXT={mp3:'audio/mp3',m4a:'audio/m4a',mp4:'video/mp4',m4v:'video/mp4',wav:'audio/wav',aac:'audio/aac',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/opus',flac:'audio/flac',aiff:'audio/aiff',aif:'audio/aiff',weba:'audio/webm',webm:'video/webm',mov:'video/mov',mpg:'video/mpg',mpeg:'video/mpeg',avi:'video/avi',wmv:'video/wmv',flv:'video/x-flv','3gp':'video/3gpp','3gpp':'video/3gpp'};
function normMediaType(f){
 const ext=(String(f.name||'').split('.').pop()||'').toLowerCase();
 const t=String(f.type||'').toLowerCase().split(';')[0].trim();
 if(t==='audio/mp4'||t==='audio/x-m4a'||t==='audio/m4a'||ext==='m4a')return 'audio/m4a';
 if(t==='video/quicktime'||ext==='mov')return 'video/mov';
 if(t.indexOf('audio/')===0)return t==='audio/mpeg'?'audio/mp3':t;
 if(t.indexOf('video/')===0)return t;
 if(MEDIA_EXT[ext])return MEDIA_EXT[ext];
 return t||'application/octet-stream';
}
/* Files API: resumable upload, so a long recording or a big video is streamed
   straight from the phone instead of being held in memory as base64. */
async function gUpload(f,key,mime){
 mime=mime||normMediaType(f);
 const size=f.size||0;
 let start;
 try{
  start=await fetch('https://generativelanguage.googleapis.com/upload/v1beta/files?key='+key,{
   method:'POST',
   headers:{'X-Goog-Upload-Protocol':'resumable','X-Goog-Upload-Command':'start',
    'X-Goog-Upload-Header-Content-Length':String(size),'X-Goog-Upload-Header-Content-Type':mime,
    'Content-Type':'application/json'},
   body:JSON.stringify({file:{display_name:String(f.name||'file')}})
  });
 }catch(e){throw new Error('مقدرتش أرفع '+f.name+' — اتأكد من النت')}
 if(!start.ok)throw new Error('فشل رفع '+f.name+': '+String(await start.text()).slice(0,160));
 const url=start.headers.get('x-goog-upload-url');
 if(!url)throw new Error('السيرفر مارجّعش رابط رفع لـ '+f.name);
 st('برفع '+f.name+'...');
 let up;
 try{
  up=await fetch(url,{method:'POST',headers:{'Content-Length':String(size),'X-Goog-Upload-Offset':'0','X-Goog-Upload-Command':'upload, finalize'},body:f});
 }catch(e){throw new Error('الرفع وقف في النص — جرب تاني')}
 const txt=await up.text();
 if(!up.ok)throw new Error('فشل رفع '+f.name+': '+txt.slice(0,160));
 let fl=null;try{fl=JSON.parse(txt)}catch(e){}
 if(!fl)throw new Error('رد غير صالح من رفع '+f.name);
 if(fl.file)fl=fl.file;
 for(let i=0;i<60&&fl.state==='PROCESSING';i++){
  st('Gemini بيعالج '+f.name+'...');await new Promise(s=>setTimeout(s,3000));
  fl=await (await fetch('https://generativelanguage.googleapis.com/v1beta/'+fl.name+'?key='+key)).json();
 }
 if(fl.state==='FAILED')throw new Error('Gemini مقدرش يعالج '+f.name);
 if(!fl.uri)throw new Error('الرفع خلص من غير رابط ملف');
 return fl.uri;
}
/* The recorder writes whatever the phone's encoder gives it (m4a/aac, or
   webm/opus on some WebViews). Gemini takes wav/mp3/m4a/aac/ogg/flac/aiff, so a
   recording is decoded and re-encoded to 16 kHz mono PCM WAV before it is sent:
   small, universally accepted, and the same bytes the model actually hears. */
function wavBlob(f32,rate){
 const n=f32.length;
 const buf=new ArrayBuffer(44+n*2);
 const v=new DataView(buf);
 const ws=function(o,s){for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
 ws(0,'RIFF');v.setUint32(4,36+n*2,true);ws(8,'WAVE');ws(12,'fmt ');
 v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
 v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
 ws(36,'data');v.setUint32(40,n*2,true);
 let o=44;
 for(let i=0;i<n;i++){let s=f32[i];if(s>1)s=1;else if(s<-1)s=-1;v.setInt16(o,s<0?s*0x8000:s*0x7FFF,true);o+=2}
 return new Blob([buf],{type:'audio/wav'});
}
async function toWav(f){
 const AC=window.AudioContext||window.webkitAudioContext;
 if(!AC)throw new Error('الصوت مش مدعوم على الجهاز');
 const buf=await f.arrayBuffer();
 const ac=new AC();
 let audio=null;
 try{
  audio=await new Promise(function(res,rej){
   try{const p=ac.decodeAudioData(buf.slice(0),res,rej);if(p&&p.then)p.then(res,rej)}catch(e){rej(e)}
  });
 }catch(e){try{ac.close()}catch(x){}throw new Error('مقدرتش أفك صيغة الريكورد')}
 try{ac.close()}catch(e){}
 if(!audio||!audio.length)throw new Error('الريكورد فاضي');
 const rate=16000;
 const step=audio.sampleRate/rate;
 const n=Math.max(1,Math.round(audio.length/step));
 const c0=audio.getChannelData(0);
 const c1=audio.numberOfChannels>1?audio.getChannelData(1):null;
 const out=new Float32Array(n);
 for(let i=0;i<n;i++){
  const x=i*step,i0=Math.floor(x),fr=x-i0;
  const a0=c0[i0]||0,a1=(c0[i0+1]===undefined?a0:c0[i0+1]);
  let v=a0+(a1-a0)*fr;
  if(c1){const b0=c1[i0]||0,b1=(c1[i0+1]===undefined?b0:c1[i0+1]);v=(v+b0+(b1-b0)*fr)/2}
  out[i]=v;
 }
 return wavBlob(out,rate);
}
async function maybeWav(f,voice){
 const t=normMediaType(f);
 if(String(t).indexOf('audio/')!==0)return null;
 const fine=/^audio\/(wav|mp3|m4a|aac|ogg|flac|aiff)$/i.test(t);
 if(fine&&!voice)return null;
 try{
  st('بجهز الريكورد...');
  const w=await Promise.race([toWav(f),new Promise(function(res){setTimeout(function(){res(null)},6000)})]);
  if(!w||!w.size)return null;
  const name=String(f.name||'rec').replace(/\.[^.]+$/,'')+'.wav';
  return new File([w],name,{type:'audio/wav'});
 }catch(e){
  return null;
 }
}
async function prep(f,voice){
 if(f&&String(f.type||'').toLowerCase().indexOf('audio/')===0){
  const c=await maybeWav(f,!!voice);
  if(c)f=c;
 }
 const a={name:f.name,type:f.type||'application/octet-stream'};
 const ext=(f.name.split('.').pop()||'').toLowerCase();
 if(ext==='zip'||ext==='rar'||ext==='epub'){
  if(!window.Office||!window.Office.archiveText)throw new Error('قارئ الأرشيف مش متاح');
  a.kind='text';a.data=await window.Office.archiveText(f);return a;
 }
 if(ext==='html'||ext==='htm'||/^text\/html/i.test(f.type||'')){
  a.kind='text';a.data=window.Office.htmlText(await f.text());return a;
 }
 if(isTxt(f)){a.kind='text';a.data=await f.text();return a}
 if(ext==='pdf'||/^application\/pdf/i.test(f.type||'')){
  try{
   if(window.PdfText&&f.arrayBuffer){
    const txt=await window.PdfText.extract(await f.arrayBuffer());
    const letters=(String(txt).match(/[\p{L}\p{N}]/gu)||[]).length;
    if(letters>=120){a.kind='text';a.data=txt;return a}
   }
  }catch(e){}
 }
 if(ext==='docx'||ext==='xlsx'||ext==='pptx'||ext==='doc'||ext==='xls'){
  try{a.kind='text';a.data=await window.officeText(f);return a}
  catch(e){a.kind='text';a.data='[مقدرتش أقرا الملف '+f.name+': '+e.message+']';return a}
 }
 if(f.type.startsWith('image/')){a.kind='img';a.data='data:'+f.type+';base64,'+await b64(f);return a}
 a.kind='media';a.type=normMediaType(f);
 if(f.size>INLINE_MAX){
  if(!anyKeys('gemini').length)throw new Error('الملف ده كبير ('+Math.round(f.size/1048576)+' ميجا) وبيتقرا على Gemini بس. حط مفتاح Gemini من الإعدادات.');
  st('برفع '+f.name+'...');a.uri=await gUpload(f,anyKeys('gemini')[0],a.type);
 } else a.data=await b64(f);
 return a;
}
function gMsgs(){const cl=msgs.filter(m=>!m.err&&!m.streaming);const lastI=cl.length-1;return cl.map((m,mi)=>{
 const p=[];
 const isV=!!m.voice;
 (m.atts||[]).forEach(a=>{
  if(a.failed){p.push({text:'[مرفق تعذر إرساله]'});return}
  if(isV&&a.kind==='media'&&String(a.type||'').toLowerCase().indexOf('audio/')===0){
   if(!String(m.text||'').trim()&&mi===lastI)p.push(a.uri?{fileData:{mimeType:a.type,fileUri:a.uri}}:{inlineData:{mimeType:a.type,data:a.data}});
   return;
  }
  if(a.kind==='text')p.push({text:'[ملف: '+a.name+']\n'+a.data});
  else if(a.kind==='media')p.push(a.uri?{fileData:{mimeType:a.type,fileUri:a.uri}}:{inlineData:{mimeType:a.type,data:a.data}});
  else if(a.kind==='img'){const d=String(a.data||'');const m=d.match(/^data:([^;,]+)?(;base64)?,(.*)$/);p.push({inlineData:{mimeType:(m&&m[1])||a.type||'image/png',data:(m&&m[3])||d}})}
  else p.push({text:'[ملف مرفق سابقاً: '+a.name+']'});
 });
 if(isV){if(String(m.text||'').trim())p.push({text:m.text});else if(!p.length)p.push({text:'[ريكورد صوتي]'})}
 else p.push({text:String(m.text||'').trim()||((m.atts&&m.atts.length)?'[المستخدم أرفق ملف ولم يكتب طلب]':'(شوف الملفات المرفقة)')});
 return {role:m.role==='user'?'user':'model',parts:p};
})}
function oMsgs(){
 const out=[{role:'system',content:sysText()}];
 msgs.filter(m=>!m.err&&!m.streaming).forEach(m=>{
  if(m.role!=='user'){out.push({role:'assistant',content:m.text});return}
  if(m.voice){out.push({role:'user',content:String(m.text||'').trim()||'[ريكورد صوتي — بيتفهم على Gemini بس]'});return}
  const c=[];let t=m.text||'';
  (m.atts||[]).forEach(a=>{
   if(a.failed){t='[مرفق تعذر إرساله]\n'+t;return}
   if(a.kind==='text')t='[ملف: '+a.name+']\n'+a.data+'\n\n'+t;
   else if(a.kind==='img')c.push({type:'image_url',image_url:{url:a.data}});
   else if(a.kind==='old')t='[ملف مرفق سابقاً: '+a.name+' — محتواه مش متاح دلوقتي]\n'+t;
   else t='[ملف '+a.name+' مش مدعوم على المنصة دي، استخدم Gemini]\n'+t;
  });
  c.unshift({type:'text',text:t||((m.atts&&m.atts.length)?'[المستخدم أرفق ملف ولم يكتب طلب]':'(شوف الصورة)')});
  out.push({role:'user',content:c.length===1?c[0].text:c});
 });
 return out;
}
let TMO=45000,TMAX=600000;
function fetchT(url,opts,ms){
 const ac=new AbortController();
 const to=setTimeout(function(){try{ac.abort()}catch(e){}},Math.max(50,ms||TMO));
 opts=opts||{};opts.signal=ac.signal;
 return fetch(url,opts).then(function(r){clearTimeout(to);return r},function(e){clearTimeout(to);throw e});
}
async function readJson(r){
 try{return await r.json()}catch(e){throw new Error('رد غير صالح من المنصة')}
}

/* Streaming: text is shown as it arrives. The 45 s timer is a first-token /
   stall guard, the 100 s budget only decides when to stop trying new providers. */
function pickOpenAI(j){const c=j&&j.choices&&j.choices[0];return (c&&((c.delta&&c.delta.content)||(c.message&&c.message.content)))||''}
function pickGemini(j){return ((j&&j.candidates&&j.candidates[0]&&j.candidates[0].content&&j.candidates[0].content.parts)||[]).map(x=>x.text||'').join('')}
async function streamChat(url,opts,ms,onDelta,pick,onMeta){
 const ac=new AbortController();
 let stall=null,dead=false,acc='',got=false;
 const arm=t=>{if(stall)clearTimeout(stall);stall=setTimeout(()=>{if(!dead){try{ac.abort()}catch(e){}}},Math.max(50,t||TMO))};
 opts=opts||{};opts.signal=ac.signal;
 arm(ms);
 let r;
 try{r=await fetch(url,opts)}
 catch(e){dead=true;clearTimeout(stall);throw e}
 if(!r.ok){
  dead=true;clearTimeout(stall);
  let j=null;try{j=await r.json()}catch(e){}
  const er=new Error((j&&j.error&&j.error.message)||(j&&j.message)||String(r.status));
  er.http=r.status;throw er;
 }
 if(!r.body||typeof r.body.getReader!=='function'){
  dead=true;clearTimeout(stall);
  const j=await readJson(r);const t=pick(j);
  if(onMeta)onMeta(j);
  if(!String(t||'').trim())throw new Error('مفيش رد فاضي من المنصة');
  if(onDelta)onDelta(t);
  return t;
 }
 const rd=r.body.getReader(),td=new TextDecoder();
 let buf='';
 const handle=line=>{
  let data=String(line).trim();
  if(!data||data.charAt(0)===':')return;
  if(/^data:/.test(data))data=data.slice(5).trim();
  if(!data||data==='[DONE]')return;
  let j=null;try{j=JSON.parse(data)}catch(e){return}
  if(onMeta)onMeta(j);
  const t=pick(j);
  if(t){if(!got){got=true;clearTimeout(stall)}acc+=t;if(onDelta)onDelta(t)}
 };
 try{
  for(;;){
   const step=await rd.read();
   if(step.done)break;
   arm(ms);
   buf+=td.decode(step.value,{stream:true});
   let i;
   while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i);buf=buf.slice(i+1);handle(line)}
  }
  if(buf.trim())handle(buf);
 }catch(e){
  if(!String(acc).trim()){dead=true;clearTimeout(stall);try{rd.cancel()}catch(x){};throw (e&&e.name==='AbortError'?new Error('الوقت خلص'):e)}
 }finally{dead=true;clearTimeout(stall);try{rd.cancel()}catch(e){}}
 if(!String(acc).trim())throw new Error('مفيش رد فاضي من المنصة');
 return acc;
}
/* No ceiling on the answer: ask for the biggest output the plan allows, and if
   a provider still stops at its limit, ask it to carry on and append the rest. */
const CONT='كمل من حيث وقفت بالظبط. متكررش أي حاجة كتبتها ومتكتبش أي مقدمة، ابدأ بالكلمة اللي بعد آخر كلمة.';
const CAPS={gemini:[65536,32768,16384,8192],openai:[32768,16384,8192,4096]};
function capList(p){return p==='gemini'?CAPS.gemini:CAPS.openai}
function capFor(p){const v=S.cap&&S.cap[p];if(v!==undefined)return v;return capList(p)[0]}
function capNext(p){
 const list=capList(p),cur=capFor(p),i=list.indexOf(cur);
 if(i<0||i>=list.length-1){if(S.cap)delete S.cap[p];return 0}
 S.cap[p]=list[i+1];sv();return S.cap[p];
}
function wasCut(r){
 r=String(r||'').toUpperCase();
 return r==='MAX_TOKENS'||r==='LENGTH'||r==='MAX_OUTPUT_TOKENS';
}
function joinTail(a,b){
 a=String(a||'');b=String(b||'');
 const max=Math.min(160,a.length,b.length);
 for(let n=max;n>=10;n--){if(a.slice(-n)===b.slice(0,n))return a+b.slice(n)}
 return a+b;
}
function oneCall(p,key,model,ms,onDelta,meta,cap,partial,cont){
 if(p==='gemini'){
  const url='https://generativelanguage.googleapis.com/v1beta/models/'+model+':streamGenerateContent?alt=sse&key='+key;
  const contents=gMsgs();
  if(cont&&partial){
   contents.push({role:'model',parts:[{text:partial}]});
   contents.push({role:'user',parts:[{text:CONT}]});
  }
  const gc={};
  if(cap)gc.maxOutputTokens=cap;
  const body=JSON.stringify({systemInstruction:{parts:[{text:sysText()}]},contents,generationConfig:gc});
  return streamChat(url,{method:'POST',headers:{'Content-Type':'application/json'},body},ms,onDelta,pickGemini,meta);
 }
 const hasImg=msgs.some(m=>(m.atts||[]).some(a=>a.kind==='img'));
 const hasMedia=msgs.some(m=>(m.atts||[]).some(a=>a.kind==='media'));
 if(hasMedia)throw new Error('الملف ده (PDF أو صوت أو فيديو) بيتقرا على Gemini بس');
 if(p==='groq'&&hasImg&&!S.m.groq)model=P.groq.v;
 const messages=oMsgs();
 if(cont&&partial){
  messages.push({role:'assistant',content:partial});
  messages.push({role:'user',content:CONT});
 }
 const o={model,messages,stream:true};
 if(cap)o.max_tokens=cap;
 const body=JSON.stringify(o);
 return streamChat(P[p].u,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body},ms,onDelta,pickOpenAI,meta);
}
async function askOne(p,key,model,ms,onDelta){
 if(!key)throw new Error('مفيش مفتاح');
 model=String(model||'').trim().replace(/^models\//,'').replace(/^\/+|\/+$/g,'');
 if(!model)model=P[p].m;
 let out='';
 for(let round=0;round<12;round++){
  let reason='',text='',done=false,tries=0;
  const meta=j=>{
   if(p==='gemini'){const c=j&&j.candidates&&j.candidates[0];if(c&&c.finishReason)reason=c.finishReason}
   else{const c=j&&j.choices&&j.choices[0];if(c&&c.finish_reason)reason=c.finish_reason}
  };
  while(!done){
   const cap=capFor(p);
   try{
    text=await oneCall(p,key,model,ms,onDelta,meta,cap,out,round>0);
    done=true;
   }catch(e){
    const msg=String((e&&e.message)||e);
    if(p==='gemini'&&/API key not valid/i.test(msg)&&/^(gsk_|sk-or-)/.test(key||'')){
     throw new Error('المفتاح ده مش مفتاح Gemini — ده مفتاح منصة تانية. هات مفتاح من aistudio.google.com/apikey');
    }
    if(e&&e.http===400&&/token|length|max/i.test(msg)&&cap!==0&&tries<capList(p).length){
     capNext(p);tries++;continue;
    }
    throw e;
   }
  }
  out=round?joinTail(out,text):text;
  if(!wasCut(reason))break;
 }
 return out;
}
const keysOf=p=>(S.k[p]||'').split(/[\s,;]+/).filter(Boolean);
/* المفتاح الجاهز اللي جوه الصفحة: بيتقرا من cfg.js، ومش بيظهر في الإعدادات
   ولا في التصدير ولا في أي مكان على الشاشة. مفتاح المستخدم بيشتغل قبله. */
function embKeys(p){try{return (window.__nv&&window.__nv.k(p))||[]}catch(e){return []}}
function anyKeys(p){return keysOf(p).concat(embKeys(p))}
function candsFor(p,hasImg){
 const pinned=String(S.m[p]||'').trim();
 if(pinned)return [pinned];
 const list=(DL[p]||[]).slice();
 const def=String(P[p].m||'').trim();
 if(def&&list.indexOf(def)<0)list.unshift(def);
 const rem=String((S.am&&S.am[p])||'').trim();
 let out=rem?[rem].concat(list.filter(function(m){return m!==rem})):list.slice();
 if(p==='groq'&&hasImg&&P[p].v)out=[P[p].v].concat(out.filter(function(m){return m!==P[p].v}));
 return out.filter(Boolean);
}
const KEYERR=/401|403|unauthor|forbidden|invalid.*key|api key not valid/i;
async function ask(onDelta){
 /* the platform he picked is the only one tried. Nothing answers in its place. */
 if(!anyKeys(S.p).length)throw new Error('__nokey__');
 let order=[S.p];
 const errs=[];
 const hasImg=msgs.some(function(m){return (m.atts||[]).some(function(a){return a.kind==='img'})});
 const hasMediaNow=msgs.some(function(m){return (m.atts||[]).some(function(a){return a.kind==='media'})});
 if(hasMediaNow){
  /* the other providers cannot read audio, video or documents, and their
     refusal would hide the real Gemini error, so they are not tried at all */
  if(!anyKeys('gemini').length){const e0=new Error('الصوت والفيديو والمستندات تُقرأ على Gemini فقط. أضف مفتاح Gemini من الإعدادات ثم أعد المحاولة.');e0.errs=[];throw e0}
  order=['gemini'];
 }
 const t0=Date.now();
 let dead=false;
 for(const p of order){
  if(dead)break;
  const keys=anyKeys(p);
  if(!keys.length)continue;
  const cands=candsFor(p,hasImg);
  let got=null,usedM=null;
  for(let ki=0;ki<keys.length&&!got&&!dead;ki++){
   for(let mi=0;mi<cands.length&&!got&&!dead;mi++){
    const left=TMAX-(Date.now()-t0);
    if(left<1500){dead=true;errs.push('الوقت خلص من غير رد');break}
    try{const a=await askOne(p,keys[ki],cands[mi],Math.min(TMO,left),onDelta);got=a;usedM=cands[mi]}
    catch(e){
     const em=(e&&e.message)||String(e);
     errs.push(P[p].n+' / '+cands[mi]+': '+(e&&e.name==='AbortError'?'timeout':em));
     if(KEYERR.test(em))break;
    }
   }
  }
  if(got){
   S.used=p;S.usedM=usedM;S.lastErrs=errs.slice();
   if(!String(S.m[p]||'').trim()){S.am[p]=usedM;sv()}
   return got;
  }
 }
 S.used=null;S.lastErrs=errs.slice();
 const pick=errs[0];
 const first=pick?pick.replace(/^[^:]+:\s*/,''):'مفيش منصة ليها مفتاح';
 const e=new Error(first);e.errs=errs;throw e;
}
async function send(){
 let t=$('#in').value.trim();
 if(busy||(!t&&!pend.length))return;
 if(window.__nvGate){let ok=true;try{ok=await window.__nvGate()}catch(e){}
  if(!ok){st('الخدمة متوقفة مؤقتًا. جرّب تاني بعد شوية.');return}}
 /* attaching a file never writes words for him: he sends the file alone and
    asks whatever he wants, or asks nothing at all */
 if(!Object.keys(P).some(function(k){return anyKeys(k).length})){
  msgs.push({role:'model',text:'لسه مفيش مفتاح لأي منصة. من القائمة ⋮ افتح الإعدادات وحط مفتاح واحد على الأقل، وبعدها هرد عادي.'});
  render();return;
 }
 busy=true;
 killMic();
 const draft=t;
 const pendIsVoice=(pendVoice||!String(t||'').trim())&&pend.some(function(f){return String((f&&f.type)||'').toLowerCase().indexOf('audio/')===0});
 $('#in').value='';fit();
 st('بجهّز...');
 let atts=[];
 try{atts=await Promise.all(pend.map(function(f){return prep(f,pendIsVoice)}))}catch(e){pendVoice=false;$('#in').value=draft;fit();msgs.push({role:'model',text:'⚠ '+e.message,err:1});busy=false;st();render();return}
 const isVoice=pendIsVoice&&atts.some(a=>a.kind==='media'&&String(a.type||'').toLowerCase().indexOf('audio/')===0);
 pendVoice=false;
 const mU={role:'user',text:t,atts}; if(isVoice)mU.voice=1;
 msgs.push(mU);
 const cv=conv();
 if(!cv.title)cv.title=((isVoice?String(t||'').trim():t)||(isVoice?'ريكورد صوتي':(atts[0]&&atts[0].name))||'محادثة جديدة').slice(0,60);
 cv.ts=Date.now();
 pend=[];chips();$('#in').value='';fit();render();
 await runAsk();
}
function shortReason(s){
 const t=String(s||'').replace(/\s+/g,' ').trim();
 if(/API key not valid|API_KEY_INVALID|invalid api key/i.test(t))return 'المفتاح غير صالح على هذه المنصة.';
 if(/not found for API version|model.*not found|unsupported model|is not supported/i.test(t))return 'هذا الموديل غير متاح على المنصة.';
 if(/RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(t))return 'انتهى الحد المسموح على هذه المنصة.';
 if(/SAFETY|blocked|PROHIBITED/i.test(t))return 'منعت المنصة الطلب بسبب فلتر المحتوى.';
 if(/token|too long|maximum length/i.test(t))return 'الطلب أطول من الحد المسموح للموديل.';
 return 'طلب مرفوض من المنصة: '+t.slice(0,90);
}
function friendly(e,ctx){
 const m=String((e&&e.message)||e||''), low=m.toLowerCase();
 const audio=!!(ctx&&ctx.audio), att=!!(ctx&&ctx.att);
 if(/timeout|aborted|الوقت خلص/.test(low))return '⚠ تعذّر الوصول إلى الخدمة. أعد المحاولة.';
 if(/Gemini فقط|بيتقرا على Gemini بس/.test(m))return audio
  ?'⚠ الريكورد الصوتي يُقرأ على Gemini فقط. أضف مفتاح Gemini من الإعدادات ثم أعد المحاولة.'
  :'⚠ هذا النوع من الملفات يُقرأ على Gemini فقط. أضف مفتاح Gemini من الإعدادات ثم أعد المحاولة.';
 if(/429|too many|rate.?limit|quota|exceed/.test(low))return '⚠ انتهى الحد المسموح على هذه المنصة. اختر منصة أخرى من الأعلى أو انتظر قليلًا.';
 if(/401|403|unauthor|forbidden|invalid.*key|api key not valid/.test(low))return '⚠ المفتاح مرفوض على هذه المنصة. راجع المفتاح من الإعدادات.';
 if(/404|not found|model.*(not|invalid)/.test(low))return '⚠ هذا الموديل غير متاح على المنصة. غيّر اسم الموديل من الإعدادات.';
 if(/413|too large|payload|كبير/.test(low))return audio
  ?'⚠ الريكورد الصوتي أكبر من الحد المسموح. جرّب تسجيل مقطع أقصر.'
  :(att?'⚠ الملف أكبر من الحد المسموح. جرّب ملفًا أصغر.':'⚠ الطلب أكبر من الحد المسموح. جرّب رسالة أقصر.');
 if(/400|bad request|unsupported|invalid/.test(low))return audio
  ?'⚠ تعذر إرسال الريكورد الصوتي إلى Gemini. جرّب تسجيله مرة أخرى، أو أرسله كملف صوتي من 📎.'
  :(att?'⚠ تعذر إرسال الملف إلى المنصة. جرّب صيغة أخرى أو ملفًا أصغر.':'⚠ '+shortReason(m));
 if(/failed to fetch|networkerror|econn|enotfound|offline|unreachable|err_internet/.test(low))return '⚠ تعذّر الوصول إلى الخدمة. أعد المحاولة.';
 return '⚠ '+shortReason(m);
}
function netUp(){
 try{if(window.Nova&&typeof window.Nova.online==='function')return !!window.Nova.online()}catch(e){}
 try{if(typeof navigator!=='undefined'&&navigator.onLine===false)return false}catch(e){}
 return true;
}
async function runAsk(){
 busy=true;st('بيفكر...');
 const vm=(msgs.length&&msgs[msgs.length-1]&&msgs[msgs.length-1].role==='user')?msgs[msgs.length-1]:null;
 const vo=!!(vm&&vm.voice);
 let voBuf='',voDone=!vo;
 const mm={role:'model',text:'',streaming:1};
 let pushed=false;
 const onDelta=t=>{
  if(!voDone){
   voBuf+=t;
   const nl=voBuf.indexOf('\n');
   const hasM=/^\s*\[\[\s*VOICE\s*\]\]/i.test(voBuf);
   if(hasM&&nl>=0){
    voDone=true;
    const tr=(voBuf.slice(0,nl).match(/\[\[\s*VOICE\s*\]\]\s*([\s\S]*)/i)||[])[1]||'';
    if(String(tr).trim()&&!String(vm.text||'').trim())vm.text=String(tr).trim();
    if(!pushed){msgs.push(mm);pushed=true}
    mm.text+=voBuf.slice(nl+1);voBuf='';st('بيكتب...');render();
    return;
   }
   if(!hasM&&voBuf.length>=240){voDone=true;if(!pushed){msgs.push(mm);pushed=true}mm.text+=voBuf;voBuf='';st('بيكتب...');render();return}
   return;
  }
  if(!pushed){msgs.push(mm);pushed=true;render()}
  mm.text+=t;st('بيكتب...');
  if(!mm._t)mm._t=setTimeout(()=>{mm._t=0;render()},90);
 };
 try{
  if(!netUp()){const e0=new Error('__offline__');e0.errs=[];throw e0}
  let a=await ask(onDelta);
  if(mm._t){clearTimeout(mm._t);mm._t=0}
  const sp=splitVoice(a);a=sp.answer;
  if(vo){
   if(!String(vm.text||'').trim())vm.text=sp.transcript||'';
   if(sp.transcript)vm.tr=sp.transcript;
   try{const cv2=conv();if(!cv2.title||cv2.title==='ريكورد صوتي'){cv2.title=String(sp.transcript||vm.text||'ريكورد صوتي').slice(0,60);cv2.ts=Date.now()}}catch(e){}
  }
  let rfile=null;
  const fm=a.match(/```file:([^\n`]+)\r?\n([\s\S]*?)```/);
  if(fm){rfile={name:fm[1].trim(),content:fm[2]};a=a.replace(fm[0],'').trim()}
  const dbg=(S.used&&S.used!==S.p)?(P[S.used].n+' answered; skipped: '+(S.lastErrs||[]).join(' | ')).slice(0,400):null;
  const note=(S.used&&S.used!==S.p)?('⚠ الصوت والملفات بتتقرا على Gemini بس — الرد ده من '+P[S.used].n+'.'):null;
  const who=((P[S.used]&&P[S.used].n)||S.used||'')+(S.usedM?' · '+S.usedM:'');
  if(pushed){mm.streaming=0;mm.text=a;if(rfile)mm.file=rfile;if(who)mm.model=who;if(note)mm.note=note;if(dbg){mm.dbg=dbg;try{console.log('[nova] '+dbg)}catch(e){}}}
  else{const m2={role:'model',text:a};if(rfile)m2.file=rfile;if(who)m2.model=who;if(note)m2.note=note;if(dbg){m2.dbg=dbg;try{console.log('[nova] '+dbg)}catch(e){}}msgs.push(m2)}
  if(S.spk)speak(a);
 }catch(e){
  if(mm._t){clearTimeout(mm._t);mm._t=0}
  const ctx={audio:!!(vm&&(vm.atts||[]).some(function(a){return String(a.type||'').indexOf('audio/')===0})),
            att:!!(vm&&(vm.atts||[]).length)};
  const raw=String((e&&e.message)||e);
  const offline=(raw==='__offline__');
  if(pushed&&String(mm.text).trim()){mm.streaming=0}
  else{
   if(pushed)msgs.pop();
   const noKey=(raw==='__nokey__');
   const em={role:'model',text:offline
     ?'⚠ لا يوجد اتصال بالإنترنت. تحقّق من الشبكة ثم أعد المحاولة.'
     :(noKey
       ?('⚠ '+P[S.p].n+' من غير مفتاح. حط مفتاحها من الإعدادات (الحقل اللي باسم '+P[S.p].n+') أو اختار منصة ليها مفتاح.')
       :('⚠ '+P[S.p].n+' — '+String(friendly(e,ctx)).replace(/^⚠\s*/,''))),err:1};
   em.dbg=((e&&e.errs&&e.errs.length)?e.errs.join(' | '):raw).slice(0,400);
   try{console.log('[nova] '+em.dbg)}catch(x){}
   msgs.push(em);
  }
  if(!offline)failMedia(ctx,raw);
 }
 busy=false;st();sv();render();
}
/* An attachment that the platform refused must not ride along with every later
   message: it is marked failed, its bytes are dropped, and the chat keeps only a
   note that it did not go through. */
function failMedia(ctx,raw){
 const low=String(raw||'').toLowerCase();
 const hard=!!(ctx&&ctx.audio)||/Gemini فقط|بيتقرا على Gemini بس|400|413|payload|too large|unsupported|invalid|كبير/.test(low);
 if(!hard)return;
 for(let i=0;i<msgs.length;i++){
  const m=msgs[i],nx=msgs[i+1];
  if(!m||m.role!=='user')continue;
  if(!(nx&&nx.role==='model'&&nx.err))continue;
  (m.atts||[]).forEach(function(a){
   if(!a||a.failed)return;
   if(a.kind!=='media'&&a.kind!=='img')return;
   a.failed=1;
   try{delete a.data}catch(e){}
   try{delete a.uri}catch(e){}
   try{delete a._u}catch(e){}
   try{delete a._el}catch(e){}
  });
 }
}
function retryLast(){
 if(busy)return;
 while(msgs.length&&msgs[msgs.length-1].err)msgs.pop();
 if(!msgs.length||msgs[msgs.length-1].role!=='user'){render();return}
 const last=msgs[msgs.length-1];
 if((last.atts||[]).some(function(a){return a.failed})){
  msgs.pop();
  msgs.push({role:'model',text:'المرفق ده مش اتبعت، فمش هينفع أرد عليه. ابعت الريكورد أو الملف تاني.'});
  sv();render();return;
 }
 runAsk();
}


/* ---- the icon set: drawn here, so it looks the same on every phone ---- */
const IC={
 chats:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.6 9.6 0 0 1-3.9-.8L3 21l1.9-4.6A8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4z"/></svg>',
 cam:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 18.5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2h3l1.8-2.6h6.4L17 6.5h3a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
 more:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></svg>',
 clip:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11.5 12 20a5.2 5.2 0 0 1-7.4-7.4l8.6-8.6a3.5 3.5 0 0 1 4.9 4.9l-8.6 8.6a1.8 1.8 0 0 1-2.5-2.5l7.9-7.9"/></svg>',
 mic:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/></svg>',
 wave:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 10v4M7 7v10M11 4v16M15 7v10M19 10v4"/></svg>',
 send:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6l.1 6.5 12 1.9-12 1.9z"/></svg>',
 trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
 gallery:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/></svg>',
 pin:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',
 person:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>',
 doc:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
 box:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5 12 4l9 4.5v7L12 20l-9-4.5z"/><path d="M3 8.5 12 13l9-4.5M12 13v7"/></svg>',
 play:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
 pause:'<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
};
function paintIcons(){
 document.querySelectorAll('[data-ic]').forEach(function(el){
  if(el.firstElementChild&&el.firstElementChild.tagName==='svg')return;
  el.innerHTML=IC[el.dataset.ic]||'';
 });
}
paintIcons();

/* ---- theme: follow the phone unless he pinned one ---- */
function sysDark(){try{return !!(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches)}catch(e){return false}}
/* eight palettes plus "follow the system"; every one of them is checked for
   contrast on body text, secondary text, bubble text and the accent. */
const THEMES=[
 ['light','فاتح',['#efeae2','#ffffff','#2a6f97'],['#cfe4f2','#e8f2f6','#f6f1e8','#f2cf9a','#8fc0c9','#6fa3b0']],
 ['dark','غامق',['#16232b','#1b2b34','#6fb6dc'],['#2b4256','#3a566a','#476175','#f2cf9a','#3e6274','#2c4a5b']],
 ['morning','الصباح',['#fdf6e9','#fffdf7','#8f5410'],['#f6dcae','#fdf0d6','#fbe8c4','#f2b95a','#e8c58a','#d9b071']],
 ['sunset','الغروب',['#fff1ec','#fffaf8','#a8431f'],['#f6b9a0','#fbd8c6','#ffe9dc','#f0a05c','#e0927a','#c97a63']],
 ['ocean','المحيط',['#eaf4f6','#f8fdfd','#116b79'],['#bfe0e6','#dcf0f3','#eef8f9','#8fd0c8','#79b3bf','#5f97a5']],
 ['forest','الغابة',['#eef4ea','#f9fcf6','#366b32'],['#c6dcc0','#e0eeda','#eff6ec','#a9c98f','#8fb08c','#71996f']],
 ['night','الليل الأزرق',['#101a2b','#16233a','#7db6e8'],['#1a2740','#22314d','#2a3b5a','#9fc0e0','#24405f','#1b3149']],
 ['sand','رملي',['#f3ece0','#fbf6ec','#775a2f'],['#e6d3b3','#f3e8d5','#f8f1e2','#d9a86a','#cbb48c','#b39b73']]
];
function wallUri(c){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="400" height="900" viewBox="0 0 400 900" preserveAspectRatio="none">'+
  '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+c[0]+'"/><stop offset="0.55" stop-color="'+c[1]+'"/><stop offset="1" stop-color="'+c[2]+'"/></linearGradient></defs>'+
  '<rect width="400" height="900" fill="url(#s)"/>'+
  '<circle cx="308" cy="150" r="48" fill="'+c[3]+'" opacity="0.55"/>'+
  '<ellipse cx="120" cy="215" rx="70" ry="18" fill="#ffffff" opacity="0.10"/>'+
  '<ellipse cx="230" cy="262" rx="52" ry="14" fill="#ffffff" opacity="0.08"/>'+
  '<path d="M0 620 L90 500 L170 590 L250 470 L330 560 L400 500 L400 900 L0 900 Z" fill="'+c[4]+'" opacity="0.55"/>'+
  '<path d="M0 700 L80 610 L180 690 L280 600 L400 680 L400 900 L0 900 Z" fill="'+c[4]+'" opacity="0.55"/>'+
  '<path d="M0 790 L110 710 L220 780 L330 720 L400 760 L400 900 L0 900 Z" fill="'+c[5]+'" opacity="0.55"/>'+
  '</svg>';
 return 'url("data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)+'")';
}
function themeKey(){
 const t=S.theme||'auto';
 if(t==='auto')return sysDark()?'dark':'light';
 return THEMES.some(function(x){return x[0]===t})?t:'light';
}
function themeName(){
 if((S.theme||'auto')==='auto')return 'حسب النظام';
 const th=THEMES.filter(function(x){return x[0]===S.theme})[0];
 return th?th[1]:'فاتح';
}
function applyTheme(){
 const k=themeKey();
 try{document.documentElement.setAttribute('data-theme',k)}catch(e){}
 try{document.documentElement.setAttribute('data-wall',S.wall||'scene')}catch(e){}
 try{
  const th=THEMES.filter(function(x){return x[0]===k})[0]||THEMES[0];
  if((S.wall||'scene')==='scene')document.documentElement.style.setProperty('--wall',wallUri(th[3]));
  else document.documentElement.style.removeProperty('--wall');
  const m=document.querySelector('meta[name="theme-color"]');
  if(m)m.setAttribute('content',th[2][1]);
  const n=$('#tpname');if(n)n.textContent=themeName();
 }catch(e){}
}
function renderThemes(){
 const g=$('#tpgrid');if(!g)return;
 const cur=S.theme||'auto';
 g.innerHTML='<div class="ttile'+(cur==='auto'?' on':'')+'" data-t="auto"><b>حسب النظام</b><div class="tchips">'+
   '<i class="tchip" style="background:#efeae2"></i><i class="tchip" style="background:#16232b"></i><i class="tchip" style="background:#2a6f97"></i></div>'+
   '<small>يتبع إعداد الموبايل</small></div>'+
  THEMES.map(function(t){
   return '<div class="ttile'+(cur===t[0]?' on':'')+'" data-t="'+t[0]+'"><b>'+esc(t[1])+'</b><div class="tchips">'+
    t[2].map(function(c){return '<i class="tchip" style="background:'+c+'"></i>'}).join('')+'</div><small>'+(cur===t[0]?'مختار':'اختار')+'</small></div>';
  }).join('');
}
function tpOpen(){renderThemes();$('#themepick').classList.add('on')}
function tpClose(){const p=$('#themepick');if(p)p.classList.remove('on')}
$('#tpclose').onclick=tpClose;
$('#tpopen').onclick=tpOpen;
$('#mtheme').onclick=function(){menuClose();tpOpen()};
$('#tpgrid').addEventListener('click',function(e){
 const t=e.target.closest('.ttile');if(!t)return;
 S.theme=t.dataset.t||'auto';
 applyTheme();sv();renderThemes();
});
applyTheme();
try{if(window.matchMedia){matchMedia('(prefers-color-scheme: dark)').addEventListener('change',function(){if((S.theme||'auto')==='auto')applyTheme()})}}catch(e){}

/* ---- header: which platform and model will answer ---- */
function shortModel(id){
 let m=String(id||'').trim().replace(/^models\//i,'');
 if(!m)return '';
 m=m.replace(/^gemini[-_]/i,'');
 return m.split(/[-_\/]/).filter(Boolean).map(function(w){
  if(/^\d/.test(w))return w;
  if(w.length<=3)return w.toUpperCase();
  return w.charAt(0).toUpperCase()+w.slice(1);
 }).join(' ');
}
function modelOf(k){
 k=k||S.p;
 return String(S.m[k]||'').trim()||String(S.am[k]||'').trim()||String((P[k]||{}).m||'');
}
function hdr(){
 const t=$('#htitle'),el=$('#hsub');if(!el||!t)return;
 if(!anyKeys(S.p).length){t.textContent=P[S.p].n;el.textContent='من غير مفتاح — الإعدادات';return}
 t.textContent=shortModel(modelOf())||'تلقائي';
 let c=null;try{c=conv()}catch(e){}
 el.textContent=(c&&c.title)?c.title:'Nova';
}

/* ---- menu ---- */
function menuClose(){const m=$('#menu');if(m)m.classList.remove('on')}
$('#hmenu').onclick=function(e){e.stopPropagation();const m=$('#menu');if(!m)return;if(m.classList.contains('on'))m.classList.remove('on');else{m.classList.add('on');fillProv()}};
$('#menu').addEventListener('click',function(e){e.stopPropagation()});
document.addEventListener('click',function(e){if(!e.target.closest('#menu')&&!e.target.closest('#hmenu'))menuClose()});
$('#mnew').onclick=function(){menuClose();newConv()};
$('#mspk').onclick=function(){menuClose();setSpk(!S.spk)};
$('#spkset').onclick=function(){try{window.Nova&&window.Nova.ttsSettings&&window.Nova.ttsSettings()}catch(e){}};
$('#spk').onchange=function(){spkHint(!!this.checked&&ttsInfo().ar&&ttsInfo().ar!=='ok')};
spkLabel();
$('#mset').onclick=function(){menuClose();openSet()};
$('#hcam').onclick=function(){$('#fc').click()};

/* ---- composer: mic turns into send once there is something to send ---- */
function sendVis(){
 const s=$('#send'),r=$('#rec');if(!s||!r)return;
 const has=!!($('#in').value.trim()||pend.length);
 s.classList.toggle('hide',!has);
 r.classList.toggle('hide',has);
}
/* ---- device bridge ---- */
function novaCall(fn,arg){try{if(window.Nova&&typeof window.Nova[fn]==='function')return window.Nova[fn](arg)}catch(e){}return null}
function jparse(s){try{return JSON.parse(s)}catch(e){return null}}


/* ---- the in-app file browser: the phone's own file index, My-Files shaped ---- */
const FBCAT=[['downloads','التنزيلات','box'],['docs','المستندات','doc'],['images','الصور','gallery'],['audio','الصوت','wave'],['videos','الفيديو','cam'],['apk','ملفات التثبيت','box']];
function fbBridge(fn,arg){try{if(window.Nova&&typeof window.Nova[fn]==='function')return window.Nova[fn](arg)}catch(e){}return null}
function jp(s){try{return JSON.parse(s)}catch(e){return null}}
function fbSize(n){n=Number(n)||0;if(n>=1073741824)return (n/1073741824).toFixed(1)+' جيجا';if(n>=1048576)return (n/1048576).toFixed(1)+' ميجا';if(n>=1024)return Math.round(n/1024)+' كيلو';return Math.round(n)+' بايت'}
function fbOpen(){
 const p=$('#fbrowse');if(!p)return;
 p.classList.add('on');
 const ok=fbBridge('hasMediaPerm');
 if(ok===false){fbBridge('filePerm');}
 fbLoad();
}
function fbClose(){const p=$('#fbrowse');if(p)p.classList.remove('on')}
function fbLoad(){
 const grid=$('#fbgrid');if(!grid)return;
 const r=jp(fbBridge('fileCats'));
 if(!r||!r.ok){
  grid.innerHTML='<div class="cempty" style="grid-column:1/-1">اسمح للتطبيق يقرا ملفات الجهاز، وبعدها الملفات هتظهر هنا.</div>';
  $('#fbtitle').textContent='';
  $('#fblist').innerHTML='';
  return;
 }
 grid.innerHTML=(r.cats||FBCAT.map(function(c){return {k:c[0],n:c[1],count:0}})).map(function(c){
  const ic=(FBCAT.filter(function(x){return x[0]===c.k})[0]||[0,0,'doc'])[2];
  return '<div class="fbcat" data-k="'+c.k+'"><span class="ic" data-ic="'+ic+'"></span><b>'+esc(c.n)+'</b><span>'+(c.count||0)+'</span></div>';
 }).join('');
 paintIcons();
 fbRecent();
 if(r.free>0)$('#fbtitle').textContent='أحدث الملفات · فاضي '+fbSize(r.free).replace('.0','');
}
function fbRecent(){fbList('recent','أحدث الملفات')}
function fbList(kind,title){
 const list=$('#fblist');if(!list)return;
 if(title)$('#fbtitle').textContent=title;
 const r=jp(fbBridge('fileList',kind));
 if(!r||!r.ok){list.innerHTML='<div class="cempty">مش قادر أقرا الملفات</div>';return}
 const items=r.items||[];
 list.innerHTML=items.length?items.map(function(it,i){
  const t=String(it.ext||String(it.name||'').split('.').pop()||'').toLowerCase();
  const ic=(t==='apk')?'box':(/^(jpg|jpeg|png|gif|webp|heic)$/.test(t)?'gallery':(/^(mp4|mkv|mov|3gp|webm)$/.test(t)?'cam':(/^(mp3|m4a|aac|wav|ogg|opus|flac|amr)$/.test(t)?'wave':'doc')));
  return '<div class="fbrow" data-i="'+i+'"><span class="fi2" data-ic="'+ic+'"></span><span class="fm"><span class="fn">'+esc(it.name)+'</span><span class="fs">'+fbSize(it.size)+'</span></span></div>';
 }).join(''):'<div class="cempty">مفيش ملفات هنا</div>';
 list.dataset.kind=kind;
 paintIcons();
}
$('#fbgrid').addEventListener('click',function(e){
 const c=e.target.closest('.fbcat');if(!c)return;
 const k=c.dataset.k;
 const nm=(FBCAT.filter(function(x){return x[0]===k})[0]||[0,'الملفات'])[1];
 fbList(k,nm);
});
$('#fblist').addEventListener('click',function(e){
 const row=e.target.closest('.fbrow');if(!row)return;
 const kind=$('#fblist').dataset.kind||'recent';
 const r=jp(fbBridge('fileList',kind));
 const it=r&&r.ok&&(r.items||[])[+row.dataset.i];
 if(!it)return;
 fbClose();
 st('بيجهز الملف...');
 try{window.__inAppPick=1}catch(e){}
 fbBridge('openUri',it.uri);
});
/* ============ image tools: the phone itself does the work ============ */
const IE={src:'',img:null,rot:0,fh:1,fv:1,br:100,co:100,sa:100,gray:0,crop:null,cropping:false,scale:1,rect:{x:.08,y:.08,w:.84,h:.84},mi:-1,ai:-1,pi:-1};
function ieOpenSrc(url,mi,ai,pi){
 IE.src=url;IE.mi=mi;IE.ai=ai;IE.pi=pi;
 IE.rot=0;IE.fh=1;IE.fv=1;IE.br=100;IE.co=100;IE.sa=100;IE.gray=0;IE.crop=null;IE.cropping=false;IE.scale=1;
 IE.rect={x:.08,y:.08,w:.84,h:.84};
 $('#iebr').value=100;$('#ieco').value=100;$('#iesa').value=100;
 try{qa('#ietools [data-op]').forEach(function(b){b.classList.remove('on')})}catch(e){}
 const img=new Image();
 img.onload=function(){IE.img=img;$('#imgedit').classList.add('on');ieDraw()};
 img.onerror=function(){st('مقدرتش أفتح الصورة')};
 img.src=url;
}
function ieOpen(mi,ai){
 const m=msgs[mi];if(!m||!m.atts||!m.atts[ai])return;
 const a=m.atts[ai];if(a.kind!=='img'||!a.data)return;
 ieOpenSrc(a.data,mi,ai,-1);
}
function iePend(k){
 const f=pend[k];if(!f)return;
 const r=new FileReader();
 r.onload=function(){ieOpenSrc(String(r.result),-1,-1,k)};
 r.onerror=function(){st('مقدرتش أفتح الصورة')};
 r.readAsDataURL(f);
}
function ieDraw(){
 const img=IE.img,cv=$('#iec');if(!img||!cv)return;
 const c=cv.getContext('2d');
 const rot=((IE.rot%360)+360)%360;
 const swap=rot%180!==0;
 const rw=swap?img.naturalHeight:img.naturalWidth;
 const rh=swap?img.naturalWidth:img.naturalHeight;
 const off=document.createElement('canvas');off.width=rw;off.height=rh;
 const o=off.getContext('2d');
 o.translate(rw/2,rh/2);
 o.rotate(rot*Math.PI/180);
 o.scale(IE.fh,IE.fv);
 try{o.filter='brightness('+(IE.br/100)+') contrast('+(IE.co/100)+') saturate('+(IE.sa/100)+')'+(IE.gray?' grayscale(1)':'')}catch(e){}
 o.drawImage(img,-img.naturalWidth/2,-img.naturalHeight/2);
 const r=IE.cropping?{x:0,y:0,w:1,h:1}:(IE.crop||{x:0,y:0,w:1,h:1});
 const sx=r.x*rw,sy=r.y*rh,sw=Math.max(1,r.w*rw),sh=Math.max(1,r.h*rh);
 const outW=Math.max(1,Math.min(4096,Math.round(sw*IE.scale)));
 const outH=Math.max(1,Math.min(4096,Math.round(sh*IE.scale)));
 cv.width=outW;cv.height=outH;
 c.drawImage(off,sx,sy,sw,sh,0,0,outW,outH);
 ieRect();
}
function ieRect(){
 const box=$('#ierect');if(!box)return;
 if(!IE.cropping){box.classList.remove('on');return}
 const cv=$('#iec'),bb=cv.getBoundingClientRect(),pb=$('#iebox').getBoundingClientRect();
 box.style.left=(bb.left-pb.left+IE.rect.x*bb.width)+'px';
 box.style.top=(bb.top-pb.top+IE.rect.y*bb.height)+'px';
 box.style.width=(IE.rect.w*bb.width)+'px';
 box.style.height=(IE.rect.h*bb.height)+'px';
 box.classList.add('on');
}
(function(){
 const box=$('#ierect');if(!box)return;
 let mode=null,sx=0,sy=0,start=null;
 const at=e=>{const cv=$('#iec'),bb=cv.getBoundingClientRect();return {x:(e.clientX-bb.left)/bb.width,y:(e.clientY-bb.top)/bb.height}};
 box.addEventListener('pointerdown',function(e){
  const h=e.target.closest('.hd');
  mode=h?('h:'+h.dataset.h):'move';
  start={x:IE.rect.x,y:IE.rect.y,w:IE.rect.w,h:IE.rect.h};
  const p=at(e);sx=p.x;sy=p.y;
  box.setPointerCapture(e.pointerId);e.preventDefault();
 });
 box.addEventListener('pointermove',function(e){
  if(!mode)return;
  const p=at(e),dx=p.x-sx,dy=p.y-sy;
  let r={x:start.x,y:start.y,w:start.w,h:start.h};
  if(mode==='move'){r.x=Math.min(1-r.w,Math.max(0,start.x+dx));r.y=Math.min(1-r.h,Math.max(0,start.y+dy))}
  else{
   const h=mode.slice(2);
   if(h.indexOf('w')>=0){const nx=Math.min(start.x+start.w-.05,Math.max(0,start.x+dx));r.w=start.w+(start.x-nx);r.x=nx}
   if(h.indexOf('e')>=0){r.w=Math.min(1-start.x,Math.max(.05,start.w+dx))}
   if(h.indexOf('n')>=0){const ny=Math.min(start.y+start.h-.05,Math.max(0,start.y+dy));r.h=start.h+(start.y-ny);r.y=ny}
   if(h.indexOf('s')>=0){r.h=Math.min(1-start.y,Math.max(.05,start.h+dy))}
  }
  IE.rect=r;ieRect();
 });
 const end=function(){mode=null};
 box.addEventListener('pointerup',end);
 box.addEventListener('pointercancel',end);
})();
$('#ietools').addEventListener('click',function(e){
 const b=e.target.closest('[data-op]');if(!b)return;
 const op=b.dataset.op;
 if(op==='rotl')IE.rot-=90;
 else if(op==='rotr')IE.rot+=90;
 else if(op==='fliph')IE.fh*=-1;
 else if(op==='flipv')IE.fv*=-1;
 else if(op==='gray'){IE.gray=IE.gray?0:1;b.classList.toggle('on',!!IE.gray)}
 else if(op==='half'){IE.scale=Math.max(.1,IE.scale/2)}
 else if(op==='double'){IE.scale=Math.min(4,IE.scale*2)}
 else if(op==='crop'){
  if(IE.cropping){IE.crop={x:IE.rect.x,y:IE.rect.y,w:IE.rect.w,h:IE.rect.h};IE.cropping=false;b.classList.remove('on')}
  else{IE.cropping=true;IE.crop=null;IE.rect={x:.08,y:.08,w:.84,h:.84};b.classList.add('on')}
 }
 ieDraw();
});
$('#iebr').oninput=function(){IE.br=+this.value;ieDraw()};
$('#ieco').oninput=function(){IE.co=+this.value;ieDraw()};
$('#iesa').oninput=function(){IE.sa=+this.value;ieDraw()};
$('#iereset').onclick=function(){
 IE.rot=0;IE.fh=1;IE.fv=1;IE.br=100;IE.co=100;IE.sa=100;IE.gray=0;IE.crop=null;IE.cropping=false;IE.scale=1;
 $('#iebr').value=100;$('#ieco').value=100;$('#iesa').value=100;
 try{qa('#ietools [data-op]').forEach(function(b){b.classList.remove('on')})}catch(e){}
 ieDraw();
};
function ieClose(){const p=$('#imgedit');if(p)p.classList.remove('on')}
$('#ieclose').onclick=ieClose;
function ieBlob(cb){
 const cv=$('#iec');
 try{
  const url=cv.toDataURL('image/png');
  const bin=atob(String(url).split(',')[1]||'');
  const u8=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
  cb(new Blob([u8],{type:'image/png'}));
 }catch(e){cb(null)}
}
$('#iesave').onclick=function(){
 const cv=$('#iec');
 let url='';
 try{url=cv.toDataURL('image/png')}catch(e){}
 if(!url||url.length<40){st('الحفظ فشل');return}
 try{
  window.Nova.saveFile('nova-edit-'+Date.now()+'.png',String(url).split(',')[1]||'','image/png','img');
  st('بيتحفظ في Download/Nova');
 }catch(e){st('الحفظ فشل: '+e.message)}
};
$('#ieshare').onclick=function(){
 const cv=$('#iec');
 let url='';
 try{url=cv.toDataURL('image/png')}catch(e){}
 if(!url||url.length<40){st('مقدرتش أجهز الصورة');return}
 if(!window.Nova||!window.Nova.shareFile){st('المشاركة مش متاحة على النسخة دي');return}
 try{
  window.Nova.shareFile('nova-edit-'+Date.now()+'.png',String(url).split(',')[1]||'','image/png');
  st('اختار التطبيق اللي هتبعت له الصورة');
 }catch(e){st('المشاركة فشلت: '+e.message)}
};
$('#iesend').onclick=function(){
 const cv=$('#iec');
 let url='';
 try{url=cv.toDataURL('image/png')}catch(e){}
 if(!url||url.length<40){st('مقدرتش أجهز الصورة');return}
 const m={role:'model',text:'الصورة بعد التعديل',ts:Date.now(),atts:[{name:'nova-edit-'+Date.now()+'.png',type:'image/png',kind:'img',data:url}]};
 msgs.push(m);render();sv();ieClose();
 st('الصورة بقت في الشات — دوس عليها تكبّرها أو تحفظها');
};
$('#chat').addEventListener('click',function(e){
 const im=e.target.closest('.cimg');
 if(im){ieOpen(+im.dataset.mi,+im.dataset.ai)}
},true);

/* ============ what Nova can do ============ */
const FEATS=[
 ['المحادثة',[
  ['محادثات متعددة','كل محادثة بتتحفظ لوحدها، وترجع لها من القائمة.'],
  ['بث الرد','الرد بيظهر حرف حرف مش مرة واحدة.'],
  ['منصات مجانية','Gemini وMistral وGroq وOpenRouter وCerebras وSambaNova وNVIDIA وCohere.'],
  ['المنصة اللي تختارها هي اللي ترد','كل منصة بمفتاحها وموديلها. لو وقعت، الرد بيقولك إنها هي اللي وقعت، ومفيش منصة تانية ترد مكانها.'],
  ['تاريخ كامل','كل محادثة بتفضل محفوظة، وتقدر تدور في الكلام وتوصل لأي محادثة قديمة.'],
  ['تسع ثيمات','فاتح، غامق، الصباح، الغروب، المحيط، الغابة، الليل الأزرق، رملي، وحسب النظام.']]],
 ['الملفات اللي بتفهمها',[
  ['كل أنواع الملفات','صور، PDF، وورد، إكسل، بوربوينت، نص، كود، CSV، JSON، EPUB، ZIP، RAR.'],
  ['ملفات الصوت والفيديو','تترفع وتتسأل عليها (على Gemini).'],
  ['قراءة المستندات','بيقرا الملف ويجاوب على اللي انت عايزه منه، مش بس يلخص.']]],
 ['الصور',[
  ['قراءة الصورة','يوصفها ويستخرج منها الكلام والجداول.'],
  ['تعديل على الجهاز','قص، تدوير، قلب، سطوع، تباين، تشبع، أبيض وأسود، تصغير وتكبير. دوس على أي صورة في الشات.'],
  ['حفظ','الصورة المعدلة تتحفظ في Download/Nova أو تتبعت في الشات.']]],
 ['الصوت',[
  ['ريكورد','اضغط مطول على المايك وسجل، والكلام يتحول لنص في الشات.'],
  ['أسئلة صوتية','تسأل بصوتك وهو يجاوب.']]],
 ['الملفات الخارجة',[
  ['تصدير','Word، Excel، PowerPoint، PDF، CSV، نص — بلوك واحد في الرد والتطبيق بيعمله ملف.'],
  ['حفظ','أي ملف بيطلع بيتحفظ في Download/Nova.']]],
 ['اللي مش متاح دلوقتي',[
  ['توليد صورة أو تعديلها بالذكاء الاصطناعي','موديلات الصور مش ضمن الطبقة المجانية. اللي متاح إنه يقرا الصورة ويوصفها ويستخرج كلامها، وتعديلك انت على الجهاز.']]]
];
function ftOpen(){
 const b=$('#ftbody');if(!b)return;
 b.innerHTML=FEATS.map(function(sec){
  return '<div class="fsec">'+esc(sec[0])+'</div>'+sec[1].map(function(it){
   return '<div class="fitem"><span class="fi3">✦</span><span><b>'+esc(it[0])+'</b><span>'+esc(it[1])+'</span></span></div>';
  }).join('');
 }).join('');
 $('#features').classList.add('on');
}
function ftClose(){const p=$('#features');if(p)p.classList.remove('on')}
$('#ftclose').onclick=ftClose;
$('#mfeat').onclick=function(){menuClose();ftOpen()};

$('#fbclose').onclick=fbClose;
$('#fbrefresh').onclick=fbLoad;
$('#fbsrc').onclick=function(){
 try{$('#fi').setAttribute('accept','*/*')}catch(e){}
 fbClose();
 $('#fi').click();
};
addEventListener('nova-perm',function(e){
 const d=(e&&e.detail)||{};
 if(d.kind==='media'&&d.granted){fbLoad()}
});

$('#send').onclick=send;
$('#in').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!/Mobi|Android/i.test(navigator.userAgent)){e.preventDefault();send()}});
const fit=()=>{const i=$('#in');i.style.height='auto';i.style.height=Math.min(i.scrollHeight,160)+'px';try{sendVis()}catch(e){}};
$('#in').oninput=fit;

/* The native side adds ?fresh=1 only when the process was started from scratch
   (swiped away from recents, or launched again after exit). Coming back from the
   background keeps the same process, so it keeps the same conversation. */
function freshLaunch(search){
 try{
  if(String(search||'').indexOf('fresh=1')<0)return false;
  const c=conv();
  if(c&&(c.msgs||[]).length){newConv();return true}
 }catch(e){}
 return false;
}
freshLaunch(location.search);
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let rec=null,micOn=false,micBase='',micFinal='',micSeq=0,micSent=false;
function micErr(code){
 if(code==='not-allowed')return 'الميكروفون مقفول. افتح صلاحية الميكروفون للتطبيق من إعدادات الموبايل.';
 if(code==='service-not-allowed')return 'خدمة الكلام مش متاحة على الجهاز. اتأكد من خدمة تحويل الكلام.';
 if(code==='network')return 'مفيش نت أو خدمة الكلام مش متاحة دلوقتي.';
 if(code==='audio-capture')return 'مش لاقي ميكروفون.';
 if(code==='no-speech')return 'مسمعتش حاجة، جرب تاني.';
 return 'مشكلة في الميكروفون: '+code;
}
function micPaint(interim){
 if(!micOn)return;
 const parts=[micBase,micFinal,(interim||'').trim()].filter(function(x){return x&&String(x).trim()});
 $('#in').value=parts.join(' ');
 fit();
}
function killMic(){
 micOn=false;
 const r=rec; rec=null;
 micSeq++;
 if(r){r.onresult=null;r.onerror=null;r.onend=null;try{r.abort()}catch(e){}}
 $('#mic').classList.remove('on');
}
function endMic(){
 killMic();
 st('');
 if(S.auto&&!micSent){
  const t=$('#in').value.trim();
  if(t){micSent=true;send()}
 }
}
function stopMic(){ if(!rec)return; try{rec.stop()}catch(e){endMic()} }
$('#mic').onclick=()=>{
 if(!SR){st('الجهاز مش بيدعم الكلام.');return}
 if(micOn){stopMic();return}
 try{speechSynthesis&&speechSynthesis.cancel()}catch(e){}
 micBase=$('#in').value.replace(/\s+$/,'');
 micFinal='';micSent=false;
 const my=++micSeq;
 let r;
 try{r=new SR()}catch(e){st('مش قادر أشغل الميكروفون');return}
 rec=r;micOn=true;
 r.lang=S.lang;r.interimResults=true;r.continuous=true;r.maxAlternatives=1;
 r.onresult=function(e){
  if(my!==micSeq)return;
  let interim='',fin='';
  const res=e&&e.results?e.results:[];
  for(let i=(e.resultIndex||0);i<res.length;i++){
   const one=res[i];
   const txt=(one&&one[0]&&one[0].transcript)||'';
   if(one.isFinal)fin+=txt; else interim+=txt;
  }
  if(fin.trim())micFinal=(micFinal?micFinal+' ':'')+fin.trim();
  micPaint(interim);
 };
 r.onerror=function(e){
  if(my!==micSeq)return;
  const code=(e&&e.error)||'unknown';
  if(code==='no-speech'||code==='aborted')return;
  const hard=(code==='not-allowed'||code==='service-not-allowed'||code==='audio-capture');
  if(hard)endMic();
  st(micErr(code));
 };
 r.onend=function(){ if(my!==micSeq)return; endMic(); };
 try{r.start()}catch(e){endMic();st('مش قادر أشغل الميكروفون');return}
 $('#mic').classList.add('on');st('سامعك... اضغط 🎤 تاني لما تخلص');
};

/* ---- voice note: records the audio itself and sends it to the model ---- */
const REC_MIME=['audio/mp4','audio/m4a','audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus','audio/3gpp'];
const REC_EXT={'audio/mp4':'m4a','audio/m4a':'m4a','audio/webm':'webm','audio/ogg':'ogg','audio/3gpp':'3gp','audio/aac':'aac','audio/mpeg':'mp3'};
const REC_MAX=10*60*1000;
let mr=null,mrStream=null,mrChunks=[],mrT0=0,mrPauseT=0,mrPauseAt=0,mrPaused=false,mrTimer=0;
let mrDiscard=false,mrRestart=false,mrSend=false,mrBusy=false;
function recMime(){
 if(typeof MediaRecorder==='undefined')return null;
 if(!MediaRecorder.isTypeSupported)return '';
 for(let i=0;i<REC_MIME.length;i++){try{if(MediaRecorder.isTypeSupported(REC_MIME[i]))return REC_MIME[i]}catch(e){}}
 return '';
}
function recClock(){
 const s=Math.max(0,Math.floor((Date.now()-mrT0-mrPauseT)/1000));
 return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
}
function recPaint(){
 const p=$('#recpause');
 if(p){p.textContent=mrPaused?'▶':'⏸';p.title=mrPaused?'كمل التسجيل':'وقف مؤقت'}
 const w=$('#recwave');if(w)w.classList.toggle('run',!!mr&&!mrPaused);
}
function recBar(on){
 const bar=$('#recbar'),row=$('#row'),b=$('#rec');
 if(bar)bar.classList.toggle('on',!!on);
 if(row){row.classList.toggle('off',!!on);try{row.style.display=''}catch(e){}}
 if(b)b.classList.toggle('on',!!on);
}
function recTracks(){
 try{if(mrStream)mrStream.getTracks().forEach(function(t){t.stop()})}catch(e){}
 mrStream=null;
}
function recTick(){
 if(!mr){clearInterval(mrTimer);mrTimer=0;return}
 const el=$('#rect');if(el)el.textContent=recClock();
 if(!mrPaused&&Date.now()-mrT0-mrPauseT>REC_MAX){st('وصلت لأقصى مدة للريكورد، ببعته');recStop(true)}
}
async function startRec(){
 if(busy){st('استنى الرد يخلص الأول');return}
 if(mr)return;
 if(typeof MediaRecorder==='undefined'||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){st('الريكورد الصوتي مش مدعوم على الجهاز ده');return}
 try{speechSynthesis&&speechSynthesis.cancel()}catch(e){}
 killMic();
 let stream;
 try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}
 catch(e){st('مقدرتش أفتح الميكروفون. اتأكد من صلاحية الميكروفون للتطبيق.');return}
 if(mr){recTracks();return}
 mrStream=stream;mrChunks=[];mrDiscard=false;mrRestart=false;mrSend=false;mrPaused=false;mrPauseT=0;mrPauseAt=0;mrBusy=false;
 const mt=recMime();
 let r=null;
 try{r=mt?new MediaRecorder(stream,{mimeType:mt}):new MediaRecorder(stream)}catch(e){try{r=new MediaRecorder(stream)}catch(e2){r=null}}
 if(!r){recTracks();st('الريكورد مش شغال على الجهاز ده');return}
 mr=r;
 r.ondataavailable=function(e){if(e&&e.data&&e.data.size)mrChunks.push(e.data)};
 r.onerror=function(){mrSend=false;mrDiscard=true;st('حصلت مشكلة في التسجيل');try{if(mr&&mr.state!=='inactive')mr.stop()}catch(e){}};
 r.onstop=function(){finishRec()};
 try{r.start(1000)}catch(e){mr=null;recTracks();st('مش قادر أبدأ التسجيل');return}
 mrBusy=true;mrT0=Date.now();
 recBar(true);recPaint();
 st('بسجل... اضغط ⏹ لما تخلص');
 clearInterval(mrTimer);mrTimer=setInterval(recTick,250);
}
function recStop(sendIt){
 mrSend=!!sendIt;
 if(!mr){finishRec();return}
 try{ if(mr.state!=='inactive'){mr.stop();return} }catch(e){}
 finishRec();
}
function finishRec(){
 if(!mrBusy)return;
 mrBusy=false;
 const r=mr;
 const type=(r&&r.mimeType)||'audio/webm';
 const chunks=mrChunks;mrChunks=[];
 mr=null;mrPaused=false;
 clearInterval(mrTimer);mrTimer=0;
 recTracks();recBar(false);
 const restart=mrRestart;mrRestart=false;
 const discard=mrDiscard;mrDiscard=false;
 const sendIt=mrSend;mrSend=false;
 if(restart){startRec();return}
 if(discard||!sendIt){st('');return}
 const base=String(type).split(';')[0].trim();
 const blob=new Blob(chunks,{type:base});
 if(!blob.size){st('الريكورد فاضي — جرب تاني');return}
 const ext=REC_EXT[base]||'webm';
 const f=new File([blob],'nova-rec-'+Date.now()+'.'+ext,{type:base});
 pendVoice=true;pend.push(f);chips();
 st('');
 send();
}
$('#rec').onclick=function(){ if(mr){recStop(true);return} startRec() };
$('#recsend').onclick=function(){ recStop(true) };
$('#reccancel').onclick=function(){ mrDiscard=true;mrRestart=false;recStop(false) };
$('#recpause').onclick=function(){
 if(!mr)return;
 try{
  if(mr.state==='recording'){mr.pause();mrPaused=true;mrPauseAt=Date.now()}
  else if(mr.state==='paused'){mr.resume();mrPaused=false;if(mrPauseAt)mrPauseT+=Date.now()-mrPauseAt;mrPauseAt=0}
 }catch(e){}
 recPaint();
};

function availProv(){return Object.keys(P).filter(function(k){try{return anyKeys(k).length>0}catch(e){return false}})}
function fillProv(){
 const sel=$('#prov');if(!sel)return;
 const all=Object.keys(P);
 if(all.indexOf(S.p)<0)S.p=all[0];
 sel.disabled=false;
 sel.innerHTML=all.map(function(k){
  const has=anyKeys(k).length>0;
  const sm=has?shortModel(modelOf(k)):'';
  return '<option value="'+k+'"'+(k===S.p?' selected':'')+'>'+esc(P[k].n)
   +(has?(sm?' · '+esc(sm):''):' — من غير مفتاح')+'</option>';
 }).join('');
 provHint();
 hdr();
}
/* Every platform is listed, and the line under the picker says whether the one
   he is on can answer right now. No platform is offered as if it were ready. */
function provHint(){
 const el=$('#provhint');if(!el)return;
 const k=S.p;
 if(!k){el.textContent='اختار منصة، وحط مفتاحها من الإعدادات.';return}
 const ready=anyKeys(k).length>0;
 el.textContent=ready
  ?('اللي بيرد دلوقتي: '+P[k].n+' — بمفتاحها وموديلها هي، مش منصة تانية.')
  :('مفتاح '+P[k].n+' لسه فاضي. حطه من الإعدادات (الحقل اللي باسم '+P[k].n+') عشان ترد هي، أو اختار منصة ليها مفتاح.');
}
function fixProv(){
 if(S.p&&!anyKeys(S.p).length)st('مفتاح '+P[S.p].n+' اتشال — حط مفتاح تاني، أو اختار منصة ليها مفتاح.');
 else st('');
 fillProv();
}
$('#prov').onchange=e=>{
 const v=e.target.value;if(!v)return;
 S.p=v;try{conv().p=S.p}catch(err){}sv();
 provHint();hdr();
 if(!anyKeys(v).length)st('مفتاح '+P[v].n+' لسه فاضي — حطه من الإعدادات، ودي مش هترد غير لما يبقى لها مفتاح.');
};
function keyInputs(k){
 const arr=keysOf(k); const list=arr.length?arr:[''];
 return list.map(function(v,i){return '<div class="kr"><span class="kn">مفتاح '+(i+1)+'</span><input type="text" data-k="'+k+'" placeholder="الصق المفتاح هنا" value="'+esc(v)+'"><button type="button" class="cpk">نسخ</button><button type="button" class="delk" data-k="'+k+'" title="احذف المفتاح">✕</button></div>'}).join('')
  +'<button type="button" class="addk" data-k="'+k+'" style="margin:4px 0 0;padding:6px 10px;border-radius:8px;border:1px dashed currentColor;background:transparent;color:inherit;font:inherit;cursor:pointer;opacity:.8">+ مفتاح تاني</button>';
}
function renumKeys(k){
 var box=document.querySelector('#keys .f[data-f="'+k+'"]'); if(!box)return;
 var ins=[].slice.call(box.querySelectorAll('input[data-k="'+k+'"]'));
 ins.forEach(function(el,i){
  var n=i+1;
  el.placeholder='مفتاح '+n;
  var lab=el.parentNode.querySelector('.kn');
  if(lab)lab.textContent='مفتاح '+n;
 });
}
function modelField(k){
 const cur=String(S.m[k]||'').trim();
 const list=(DL[k]||[]).slice();
 const def=String(P[k].m||'').trim();
 if(!cur&&def&&list.indexOf(def)<0)list.unshift(def);
 if(cur&&list.indexOf(cur)<0)list.push(cur);
 let h='<select data-m="'+k+'"><option value=""'+(cur?'':' selected')+'>تلقائي — يختار الموديل لوحده</option>';
 list.forEach(function(m){h+='<option value="'+esc(m)+'"'+(m===cur?' selected':'')+'>'+esc(m)+'</option>'});
 h+='</select>';
 h+='<div class="note" style="font-size:12px;line-height:1.7">تلقائي: بيجرب موديلات '+esc(P[k].n)+' واحد ورا التاني ويستخدم أول واحد يرد، ويفتكر اللي نفع للمرة الجاية.</div>';
 return h;
}
function openSet(){
 $('#keys').innerHTML='<button type="button" id="eyeball" style="margin:0 0 8px;padding:6px 10px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:inherit;font:inherit;cursor:pointer;opacity:.85">إخفاء المفاتيح</button>'
  +Object.keys(P).map(function(k){
  var lnk=P[k].l?'<a href="'+P[k].l+'" target="_blank" rel="noopener">هات مفتاح مجاني</a>':'';
  var del=P[k].custom?'<button type="button" class="delp" data-k="'+k+'">حذف المنصة</button>':'';
  return '<div class="f" data-f="'+k+'"><b>'+esc(P[k].n)+'</b>'+keyInputs(k)
   +modelField(k)
   +lnk+del+'</div>';
 }).join('');
 $('#sysp').value=sysBody();
 $('#lang').value=S.lang;$('#spk').checked=!!S.spk;$('#auto').checked=!!S.auto;
 spkHint(!!S.spk&&ttsInfo().ar&&ttsInfo().ar!=='ok');spkLabel();
 {const th=$('#tpname');if(th)th.textContent=themeName()}
 {const wl=$('#wall');if(wl)wl.value=S.wall||'scene'}
 $('#dlg').showModal();
}
$('#keys').addEventListener('click',function(e){
 const cp=e.target.closest('.cpk');
 if(cp){const inp=cp.parentNode.querySelector('input');const v=(inp&&inp.value||'').trim();
  if(!v){cp.textContent='فاضي';setTimeout(function(){cp.textContent='نسخ'},1200);return}
  const done=function(){cp.textContent='تم النسخ';cp.classList.add('ok');setTimeout(function(){cp.textContent='نسخ';cp.classList.remove('ok')},1500)};
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(v).then(done).catch(function(){inp.select();document.execCommand('copy');done()})}
  else{inp.select();document.execCommand('copy');done()}
  return}
 const eye=e.target.closest('#eyeball');
 if(eye){const ins=[].slice.call(document.querySelectorAll('#keys input[data-k]'));const hide=ins[0]&&ins[0].type==='text';
  ins.forEach(function(i){i.type=hide?'password':'text'});eye.textContent=hide?'إظهار المفاتيح':'إخفاء المفاتيح';return}
 const dk=e.target.closest('.delk');
 if(dk){
  const wrap=dk.closest('.f'), k=dk.dataset.k, row=dk.closest('.kr');
  if(!wrap||!row)return;
  const ins=[].slice.call(wrap.querySelectorAll('input[data-k]'));
  const idx=ins.indexOf(row.querySelector('input'));
  const keep=ins.map(function(i){return i.value.trim()}).filter(function(v,j){return v&&j!==idx});
  if(keep.length){wrap.removeChild(row)} else {const only=row.querySelector('input');if(only)only.value=''}
  S.k[k]=keep.join('\n'); sv(); renumKeys(k);
  return;
 }
 const b=e.target.closest('.addk'); if(!b)return;
 const k=b.dataset.k; const wrap=b.parentNode;
 const row=document.createElement('div'); row.className='kr';
 const inp=document.createElement('input');
 inp.type='text'; inp.dataset.k=k;
 const cb=document.createElement('button'); cb.type='button'; cb.className='cpk'; cb.textContent='نسخ';
 const lab=document.createElement('span'); lab.className='kn';
 const xb=document.createElement('button'); xb.type='button'; xb.className='delk'; xb.dataset.k=k; xb.title='احذف المفتاح'; xb.textContent='✕';
 row.appendChild(lab); row.appendChild(inp); row.appendChild(cb); row.appendChild(xb);
 wrap.insertBefore(row,b); renumKeys(k); inp.focus();
});
{const g=$('#gear');if(g)g.onclick=openSet;}
$('#ok').onclick=()=>{
 document.querySelectorAll('input[data-k]').forEach(i=>{i._v=i.value.trim()});
 Object.keys(P).forEach(function(k){const ins=[...document.querySelectorAll('input[data-k="'+k+'"]')];if(ins.length)S.k[k]=ins.map(function(i){return i._v}).filter(Boolean).join('\n')});
 document.querySelectorAll('[data-m]').forEach(i=>S.m[i.dataset.m]=i.value.trim());
 const sp=$('#sysp').value.trim(); S.sys=(sp&&sp!==SYS0.trim())?sp:'';
 S.lang=$('#lang').value;S.spk=$('#spk').checked;S.auto=$('#auto').checked;
 {const th=null;if(false){}
  const wl=$('#wall');if(wl){S.wall=wl.value||'scene'}
  applyTheme()}
 sv();$('#dlg').close();st('');
 fixProv();
};
$('#sysr').onclick=function(){$('#sysp').value='';S.sys='';try{sv()}catch(e){}$('#sysp').focus()};
{const nb=$('#new');if(nb)nb.onclick=()=>newConv();}
$('#chats').onclick=openChats;
$('#cclose').onclick=closeChats;
$('#cnew').onclick=newConv;
$('#clist').addEventListener('click',function(e){
 if(e.target.closest('#cmore')){chatPage++;renderChats();return}
 var row=e.target.closest('.crow'); if(!row)return;
 var id=row.dataset.id, c=CONVS.filter(function(x){return x.id===id})[0]; if(!c)return;
 var b=e.target.closest('button[data-act]');
 if(b&&b.dataset.act==='clr'){
  if(!confirm('تمسح كل رسائل المحادثة دي؟ الاسم والمنصة هيفضلوا.'))return;
  c.msgs=[]; c.ts=Date.now(); if(curId===id){msgs=c.msgs;render()} sv(); renderChats(); return;
 }
 if(b&&b.dataset.act==='del'){
  if(!confirm('تحذف المحادثة دي؟'))return;
  CONVS=CONVS.filter(function(x){return x.id!==id});
  chDel(id);delete chSigs[id];
  if(curId===id){ if(CONVS.length){curId=CONVS[0].id;msgs=CONVS[0].msgs;S.p=CONVS[0].p;fillProv();render()} else {newConv();return} }
  sv();renderChats();return;
 }
 if(b&&b.dataset.act==='ren'){
  var t=row.querySelector('.ct'); var inp=document.createElement('input');
  inp.className='cren'; inp.value=c.title||''; t.replaceWith(inp); inp.focus(); inp.select();
  var done=function(){var v=inp.value.trim(); if(v)c.title=v.slice(0,80); sv(); renderChats()};
  inp.addEventListener('keydown',function(ev){ if(ev.key==='Enter'){ev.preventDefault();inp.blur()} if(ev.key==='Escape'){inp.value=c.title||'';inp.blur()} });
  inp.addEventListener('blur',done); return;
 }
 switchConv(id);
});
$('#keys').addEventListener('click',function(e){
 var d=e.target.closest('.delp'); if(!d)return;
 var k=d.dataset.k;
 if(!confirm('تحذف المنصة دي ومفاتيحها؟'))return;
 S.custom=(S.custom||[]).filter(function(x){return x.id!==k});
 delete P[k]; delete S.k[k]; delete S.m[k]; delete DL[k];
 if(S.p===k){S.p='gemini';conv().p='gemini'}
 sv(); fillProv(); openSet();
});
$('#cadd').onclick=function(){
 var n=$('#cn').value.trim(), u=$('#cu').value.trim(), m=$('#cm').value.trim();
 if(!n||!u){st('اكتب اسم المنصة ورابطها');return}
 var id='c_'+Math.random().toString(36).slice(2,8);
 var c={id:id,n:n,u:u,m:m};
 S.custom.push(c); addProv(c);
 $('#cn').value='';$('#cu').value='';$('#cm').value='';
 sv(); fillProv(); openSet();
};
$('#kexp').onclick=function(){
 if(!window.Nova||!window.Office){st('التصدير مش متاح هنا');return}
 var data={app:'Nova',v:1,exported:new Date().toISOString(),keys:S.k,models:S.m,custom:S.custom||[]};
 var name='nova-keys-'+new Date().toISOString().slice(0,10)+'.json';
 try{ window.Nova.saveFile(name, window.Office.b64(new TextEncoder().encode(JSON.stringify(data,null,2))), 'application/json', 'keys'); st('بيتحفظ في Download/Nova') }
 catch(e){ st('التصدير فشل: '+e.message) }
};
$('#kimp').onclick=function(){$('#kfile').click()};
$('#kfile').onchange=async function(e){
 var f=e.target.files&&e.target.files[0]; if(!f)return;
 try{
  var j=JSON.parse(await f.text());
  Object.keys(j.keys||{}).forEach(function(k){
   var add=String(j.keys[k]||'').split(/[\s,;]+/).filter(Boolean);
   var have=keysOf(k);
   add.forEach(function(x){ if(have.indexOf(x)<0)have.push(x) });
   S.k[k]=have.join('\n');
  });
  (j.custom||[]).forEach(function(c){ if(c&&c.id&&!P[c.id]){S.custom.push(c);addProv(c)} });
  Object.keys(j.models||{}).forEach(function(k){ if(j.models[k])S.m[k]=j.models[k] });
  sv(); fillProv(); openSet(); st('تم استيراد المفاتيح');
 }catch(err){ st('الملف مش صالح: '+err.message) }
 e.target.value='';
};
fillProv();render();
chBoot();
if(!Object.keys(P).some(function(k){return anyKeys(k).length}))st('لسه مفيش مفتاح — من ⋮ افتح الإعدادات وحط مفتاحك');
