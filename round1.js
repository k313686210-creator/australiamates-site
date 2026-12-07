'use strict';
/* 第一轮优化:首页重排、筛选、详情增强、导航/页脚/关于我们。
   在 live.js 之后加载,通过包装全局函数生效,不改动数据层。 */
(()=>{
const tr=(a,b)=>lang==='zh'?a:b;
const ZONE=e=>cities[e.city]?.zone||'Australia/Sydney';
const nowIn=zone=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()).replace(/\s/g,' ');
const todayIn=zone=>nowIn(zone).slice(0,10);
const addDays=(ymd,n)=>{const d=new Date(ymd+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
window.AM_isPast=e=>(e.date+' '+e.time)<nowIn(ZONE(e));

/* ---------- 筛选状态 ---------- */
const F={date:'all',custom:'',open:false,sort:'soon'};
try{Object.assign(F,JSON.parse(sessionStorage.getItem('am-filters')||'{}'))}catch{}
const saveF=()=>{try{sessionStorage.setItem('am-filters',JSON.stringify(F))}catch{}};
try{view=sessionStorage.getItem('am-view')||'list'}catch{view='list'}

function inDate(e){
 if(F.date==='all')return true;
 const today=todayIn(ZONE(e));
 if(F.date==='today')return e.date===today;
 if(F.date==='7d')return e.date>=today&&e.date<=addDays(today,6);
 if(F.date==='weekend'){const d=new Date(today+'T00:00:00Z').getUTCDay();let s,en;
  if(d===6){s=today;en=addDays(today,1)}else if(d===0){s=today;en=today}else{s=addDays(today,6-d);en=addDays(today,7-d)}
  return e.date>=s&&e.date<=en}
 if(F.date==='custom')return !F.custom||e.date===F.custom;
 return true}

const prevFiltered=filtered;
filtered=function(){
 const list=[...new Map([...prevFiltered(),...sampleList()].map(e=>[e.id,e])).values()].filter(e=>!window.AM_isPast(e)&&inDate(e)&&(!F.open||e.capacity-e.joined>0));
 if(F.sort==='near'&&SS.pos)list.sort((a,b)=>hav(SS.pos.lat,SS.pos.lng,a.lat,a.lng)-hav(SS.pos.lat,SS.pos.lng,b.lat,b.lng));
 if(F.sort==='spots')list.sort((a,b)=>(b.capacity-b.joined)-(a.capacity-a.joined)||(a.date+a.time).localeCompare(b.date+b.time));
 return list};

const dateLabel=()=>({today:tr('今天','Today'),weekend:tr('本周末','This weekend'),'7d':tr('未来七天','Next 7 days'),custom:F.custom||tr('自选日期','Pick a date')})[F.date]||'';
function activeChips(){
 const out=[];
 if(city!=='all')out.push(['city',cityName(city)]);
 if(category!=='all')out.push(['cat',icon(category)+' '+catName(category)]);
 if(query.trim())out.push(['q','“'+query.trim()+'”']);
 if(F.date!=='all')out.push(['date',dateLabel()]);
 if(F.open)out.push(['open',tr('仅看有名额','Places left')]);
 return out}

function syncControls(){
 const c=$('#cityFilter');if(c)c.value=city;
 const s=$('#search');if(s&&s.value!==query)s.value=query;
 document.querySelectorAll('.categories [data-cat]').forEach(b=>b.classList.toggle('active',b.dataset.cat===category));
 document.querySelectorAll('[data-date]').forEach(b=>b.classList.toggle('active',b.dataset.date===F.date));
 const o=$('#openOnly');if(o){o.classList.toggle('active',F.open);o.setAttribute('aria-pressed',String(F.open))}
 const so=$('#sortBy');if(so)so.value=F.sort;
 const cd=$('#customDate');if(cd){cd.hidden=F.date!=='custom';cd.value=F.custom}
 saveF()}

function clearOne(k){
 if(k==='city')city='all';else if(k==='cat')category='all';else if(k==='q')query='';
 else if(k==='date'){F.date='all';F.custom=''}else if(k==='open')F.open=false;
 syncControls();updateResults()}
function clearAll(){city='all';category='all';query='';F.date='all';F.custom='';F.open=false;syncControls();updateResults()}

/* ---------- 结果区:已选条件 + 空状态 ---------- */
const prevUpdate=updateResults;
updateResults=function(){prevUpdate();decorate()};
function decorate(){
 const bar=$('#activeFilters');
 if(bar){const chips=activeChips();
  bar.innerHTML=chips.length?chips.map(([k,v])=>`<span class="af-chip">${esc(v)}<button type="button" data-clear="${k}" aria-label="${tr('移除条件','Remove filter')}">×</button></span>`).join('')+`<button type="button" class="af-clear" id="clearAll">${tr('清除全部','Clear all')}</button>`:'';
  bar.querySelectorAll('[data-clear]').forEach(b=>b.onclick=()=>clearOne(b.dataset.clear));
  const ca=$('#clearAll');if(ca)ca.onclick=clearAll}
 const empty=document.querySelector('#results .empty');
 if(empty){
  const any=activeChips().length>0;
  empty.innerHTML=any
   ?`<h3>${tr('没有符合条件的活动','No activities match')}</h3><p>${tr('放宽条件，或看看其他日期；也可以自己发起一场。','Loosen the filters, try other dates, or host one yourself.')}</p><div class="empty-actions"><button class="outline" id="emClear">${tr('清除全部条件','Clear filters')}</button>${F.date!=='all'?`<button class="outline" id="emDates">${tr('查看所有日期','Any date')}</button>`:''}<button class="primary" id="emHost">${tr('发起一场活动','Host an activity')}</button></div>`
   :`<h3>${tr('近期还没有活动','Nothing on yet')}</h3><p>${tr('这里会显示未来的活动。成为第一个发起的人吧。','Upcoming activities show here. Be the first to host one.')}</p><div class="empty-actions"><button class="primary" id="emHost">${tr('发起一场活动','Host an activity')}</button></div>`;
  const a=$('#emClear');if(a)a.onclick=clearAll;
  const b=$('#emDates');if(b)b.onclick=()=>{F.date='all';F.custom='';syncControls();updateResults()};
  const h=$('#emHost');if(h)h.onclick=()=>publish()}}

/* ---------- 卡片 ---------- */
card=function(e,row=false){
 const saved=state.saved.includes(e.id),left=e.capacity-e.joined,img=esc(e.cover||photo[e.image]||photo.forest);
 const tag=e.sample?`<span class="small-tag sample-tag">${tr('示例活动','Sample')}</span>`:`<span class="small-tag ${e.business?'sponsored':''}">${e.business?t('ad'):icon(e.cat)+' '+catName(e.cat)}</span>`;
 const spots=left<=0?`<strong class="spots-full">${tr('已满','Full')}</strong>`:`<span class="${left<=2?'spots-low':''}">${tr('还剩 '+left+' 个名额',left+' places left')}</span>`;
 const cost=e.cost?`<strong>${t(e.cost==='aa'?'aa':'free')}</strong>`:`<span class="muted-s">${tr('费用见详情','Cost: see details')}</span>`;
 const saveBtn=e.sample?'':`<button class="save ${saved?'saved':''}" data-save="${esc(e.id)}" aria-label="${saved?t('saved'):t('save')}">${saved?'♥':'♡'}</button>`;
 return `<article class="${row?'event-row':'event-card'}" data-id="${esc(e.id)}" tabindex="0" role="button" aria-label="${esc(loc(e.title))}">${row?`<img src="${img}" alt="" loading="lazy">`:`<div class="card-image"><img src="${img}" alt="" loading="lazy">${saveBtn}${tag}</div>`}<div class="${row?'':'card-info'}"><div class="event-date">${dateText(e)}</div><h3 class="event-title">${esc(loc(e.title))}</h3><div class="event-place">⌖ ${esc(cityName(e.city))} · ${esc(e.place)}${SS.pos&&e.lat!=null?` · <strong class="store-dist">${tr('距你 ','')}${kmText(hav(SS.pos.lat,SS.pos.lng,e.lat,e.lng))}${tr('',' away')}</strong>`:''}</div><div class="event-host">${tr('发起人','Host')} ${esc(e.host||'')}</div>${row?tag:''}<div class="card-bottom"><span>${spots}</span>${row?saveBtn:cost}</div></div></article>`};

/* ---------- 首页 ---------- */
function setView(v){view=v;try{sessionStorage.setItem('am-view',v)}catch{}
 $('#listView').classList.toggle('selected',v==='list');$('#mapView').classList.toggle('selected',v==='map');updateResults()}

renderDiscover=function(){
 const dateChips=[['all',tr('全部日期','Any date')],['today',tr('今天','Today')],['weekend',tr('本周末','This weekend')],['7d',tr('未来七天','Next 7 days')],['custom',tr('自选日期','Pick a date')]];
 $('#app').innerHTML=`<section class="hero hero-compact"><div class="hero-copy"><h1>${tr('发现全澳活动，<br>找到一起参加的人','Discover activities across Australia,<br>and people to join you')}</h1><p>${tr('徒步、咖啡、桌游、骑行……选一座城市，看看接下来有什么。','Hikes, coffee, board games, rides… pick a city and see what is coming up.')}</p><form class="hero-search" id="heroSearch" role="search"><div class="select-wrap"><select id="cityFilter" aria-label="${t('city')}">${cityOptions(city,true)}</select></div><label class="search"><span aria-hidden="true">⌕</span><input id="search" type="search" enterkeyhint="search" placeholder="${t('search')}" value="${esc(query)}" aria-label="${t('search')}"></label><button class="primary" type="submit">${tr('发现活动','Discover')}</button></form></div><div class="hero-photo" role="img" aria-label="Twelve Apostles at sunset, Great Ocean Road"><span class="photo-pill">${tr('氛围照片，非活动实拍','Mood photo, not from an activity')} · ${t('heroTag')}</span></div></section>
<section class="explore" id="explore"><div class="section-top"><div><h2>${tr('近期活动','Coming up')}</h2><p>${tr('按开始时间排列，已结束的不显示。','Sorted by start time. Finished activities are hidden.')}</p></div><div class="view-switch"><button id="listView" class="${view==='list'?'selected':''}">☷ ${t('list')}</button><button id="mapView" class="${view==='map'?'selected':''}">◫ ${t('map')}</button></div></div>
<div class="categories" role="group" aria-label="${tr('兴趣分类','Interests')}"><button class="chip ${category==='all'?'active':''}" data-cat="all">✳ ${t('all')}</button>${cats.map(c=>`<button class="chip ${category===c[0]?'active':''}" data-cat="${c[0]}">${c[1]} ${catName(c[0])}</button>`).join('')}</div>
<div class="filter-row" role="group" aria-label="${tr('日期与名额','Date and places')}">${dateChips.map(([k,v])=>`<button class="chip" data-date="${k}">${v}</button>`).join('')}<input type="date" id="customDate" hidden aria-label="${tr('选择日期','Choose a date')}"><button class="chip" id="openOnly" aria-pressed="false">${tr('仅看有名额','Places left only')}</button><label class="sort-wrap"><span>${tr('排序','Sort')}</span><select id="sortBy"><option value="soon">${tr('最近开始','Soonest')}</option><option value="spots">${tr('名额最多','Most places')}</option><option value="near">${tr('离我最近','Nearest to me')}</option></select></label></div>
<div class="active-filters" id="activeFilters" aria-live="polite"></div>
<div class="results-head"><span><strong id="resultCount"></strong> ${t('count')}</span></div><div id="results"></div></section>
<section class="merchant-banner host-banner"><div><h3>${tr('发起一场活动','Host an activity')}</h3><p>${tr('想去的地方、想做的事，写下来。审核通过后展示给全澳的人。','Write down where you want to go and what you want to do. It is shown to people across Australia after review.')}</p></div><button class="primary" id="hostBanner">${tr('发布活动','Host an activity')}</button></section>
<section class="how"><h2>${tr('怎么用','How it works')}</h2><div class="how-grid"><div class="how-card"><strong>${tr('1. 完善资料','1. Set up your profile')}</strong><p>${tr('用邮箱验证码登录，填昵称、城市，并声明已满 18 岁。','Sign in with an email code, add a name and city, and confirm you are 18+.')}</p></div><div class="how-card"><strong>${tr('2. 找活动，提交申请','2. Find one and request to join')}</strong><p>${tr('用城市、日期、兴趣筛选。申请后等发起人接纳，名额才算确认。','Filter by city, date and interest. A place is confirmed only after the host accepts.')}</p></div><div class="how-card"><strong>${tr('3. 聊一聊，再出发','3. Chat, then go')}</strong><p>${tr('被接纳后可在活动聊天里确认细节。费用和安排以发起人说明为准，目前不支持在线支付。','After acceptance, confirm details in the activity chat. Costs and plans are set by the host; online payment is not available yet.')}</p></div></div></section>`;
 $('#cityFilter').onchange=e=>{city=e.target.value;syncControls();updateResults()};
 $('#search').oninput=e=>{query=e.target.value;updateResults()};
 $('#heroSearch').onsubmit=ev=>{ev.preventDefault();updateResults();$('#explore').scrollIntoView({behavior:'smooth',block:'start'})};
 document.querySelectorAll('.categories [data-cat]').forEach(b=>b.onclick=()=>{category=b.dataset.cat;syncControls();updateResults()});
 document.querySelectorAll('[data-date]').forEach(b=>b.onclick=()=>{F.date=b.dataset.date;if(F.date!=='custom')F.custom='';syncControls();updateResults();if(F.date==='custom')$('#customDate').focus()});
 $('#customDate').onchange=e=>{F.custom=e.target.value;syncControls();updateResults()};
 $('#openOnly').onclick=()=>{F.open=!F.open;syncControls();updateResults()};
 $('#sortBy').onchange=e=>{F.sort=e.target.value;syncControls();updateResults();if(F.sort==='near'&&!SS.pos){if(!navigator.geolocation){toast(tr('这个浏览器不支持定位。','This browser does not support location.'));return}navigator.geolocation.getCurrentPosition(g=>{SS.pos={lat:g.coords.latitude,lng:g.coords.longitude};SS.state='ok';updateResults()},()=>{F.sort='soon';syncControls();updateResults();toast(tr('没有获取到位置，请在浏览器里允许定位。','Could not get your location. Allow location access in your browser.'))},{timeout:9000,maximumAge:300000})}};
 $('#listView').onclick=()=>setView('list');$('#mapView').onclick=()=>setView('map');
 $('#hostBanner').onclick=()=>publish();
 syncControls();updateResults()};

/* ---------- 详情增强 ---------- */
const prevDetails=details;
details=function(id){prevDetails(id);try{enhance(id)}catch(err){console.error(err)}};
function enhance(id){
 const e=all().find(x=>x.id===id);
 if(!e||!document.querySelector('#modalContent .detail-grid'))return;
 try{history.replaceState(null,'','#event='+id)}catch{}
 const items=[...document.querySelectorAll('#modalContent .detail-item')],left=e.capacity-e.joined;
 if(items[2])items[2].innerHTML=`<small>${tr('名额','Places')}</small>${left>0?tr('还剩 '+left+' 个',left+' left'):tr('已满','Full')}<br><small>${tr(e.joined+'/'+e.capacity+' 人已确认（含发起人）',e.joined+'/'+e.capacity+' confirmed, incl. host')}</small>`;
 if(items[3]&&!e.cost)items[3].innerHTML=`<small>${tr('费用','Cost')}</small>${tr('平台不收费','No platform fee')}<br><small>${tr('活动本身的费用、收款人和退款安排，以发起人在下方说明为准；本站不处理付款。','Any activity cost, payee and refund terms are set by the host below. We do not process payments.')}</small>`;
 try{eventMap(e)}catch(err){console.error(err)}
 const join=$('#detailJoin');
 if(e.sample&&join){join.disabled=true;join.textContent=tr('示例活动，不能报名','Sample activity – no sign-up');const n=document.querySelector('#modalContent .notice');if(n)n.insertAdjacentHTML('beforebegin',`<p class="notice sample-note">${tr('这是一场示例活动，用来展示活动发布后的样子，发起人和人数都是虚构的，不能报名。真实活动由会员发起、审核通过后才会显示。','This is a sample activity showing how a listing looks. The host and numbers are fictional and you cannot join. Real activities appear once members publish them and they are approved.')}</p>`)}
 if(join&&left<=0&&!join.disabled){join.disabled=true;join.textContent=tr('已满','Full')}
 const others=all().filter(x=>x.host===e.host&&x.id!==id&&x.status==='approved'&&!window.AM_isPast(x)).slice(0,3);
 const notice=document.querySelector('#modalContent .notice');
 if(notice){const box=document.createElement('div');box.className='host-box';
  box.innerHTML=`<h3>${tr('发起人','Host')}</h3><p class="detail-copy">${esc(e.host||'')}${others.length?` · ${tr('TA 的其他活动','More from this host')}`:''}</p>${others.length?`<ul class="host-others">${others.map(o=>`<li><button type="button" data-other="${esc(o.id)}">${esc(loc(o.title))} · ${esc(dateText(o))}</button></li>`).join('')}</ul>`:''}`;
  notice.before(box);box.querySelectorAll('[data-other]').forEach(b=>b.onclick=()=>details(b.dataset.other));
  if(e.ownerId&&window.AM_members){const line=document.createElement('div');line.className='member-line';box.querySelector('h3').after(line);
   window.AM_members([e.ownerId]).then(map=>{const m=map.get(e.ownerId);if(m&&line.isConnected){line.innerHTML=window.AM_memberLine(m);const old=box.querySelector('p.detail-copy');if(old&&!box.querySelector('.host-others'))old.remove()}})}}
 if(e.lat!=null&&notice&&!document.querySelector('.nearby-stores')){
  const pool=e.sample?allStores():realStores();
  const near=pool.map(x=>({...x,km:hav(e.lat,e.lng,x.lat,x.lng)})).filter(x=>x.km<=5).sort((a,b)=>((b.pro)-(a.pro))||a.km-b.km).slice(0,3);
  if(near.length){const box=document.createElement('div');box.className='nearby-stores';
   box.innerHTML=`<h3>${tr('活动附近的商家','Businesses nearby')}</h3><ul class="host-others">${near.map(x=>`<li><button type="button" data-nb="1">${x.emoji} ${esc(x.name)} · ${esc(loc(x.type))} · ${kmText(x.km)}${x.sample?' ('+tr('示例','sample')+')':x.pro?' · '+tr('商家推广','Promoted'):''}</button></li>`).join('')}</ul>`;
   notice.before(box);box.querySelectorAll('[data-nb]').forEach((b,i)=>b.onclick=()=>storeDetail(near[i].id))}}
 const actions=document.querySelector('#modalContent .modal-actions');
 if(actions&&!$('#copyLink')){const b=document.createElement('button');b.type='button';b.className='outline';b.id='copyLink';b.textContent=tr('复制链接','Copy link');
  b.onclick=async()=>{const url=location.origin+location.pathname+'#event='+id;try{await navigator.clipboard.writeText(url);toast(tr('链接已复制。','Link copied.'))}catch{toast(url)}};actions.prepend(b)}
 if(actions&&!$('#shareEv')){const sb=document.createElement('button');sb.type='button';sb.className='outline';sb.id='shareEv';sb.textContent=tr('分享','Share');
  sb.onclick=async()=>{const url=location.origin+location.pathname+'#event='+id,ttl=tr(e.title.zh||e.title,e.title.en||e.title),txt=ttl+' · '+dateText(e)+' · '+cityName(e.city)+'\n'+tr('来澳塔一起参加：','Join on Australia Mates: ')+url;
   if(navigator.share){try{await navigator.share({title:ttl,text:txt,url});return}catch(err){if(err&&err.name==='AbortError')return}}
   try{await navigator.clipboard.writeText(txt);toast(tr('分享文案已复制，可直接粘贴到微信或小红书。','Share text copied. Paste it into WeChat or RedNote.'))}catch{toast(txt)}};
  const pb=document.createElement('button');pb.type='button';pb.className='outline';pb.id='posterEv';pb.textContent=tr('保存海报','Save poster');pb.onclick=()=>makePoster(e);
  actions.prepend(sb);actions.prepend(pb)}}
function makePoster(e){
 const W=1080,H=1100,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 const grad=g.createLinearGradient(0,0,W,H);grad.addColorStop(0,'#1f5f46');grad.addColorStop(1,'#2f7d5b');g.fillStyle=grad;g.fillRect(0,0,W,H);
 g.fillStyle='#fff';g.fillRect(60,200,W-120,H-460);
 g.fillStyle='#fff';g.font='700 52px system-ui,sans-serif';g.fillText(tr('澳塔 · Australia Mates','Australia Mates'),60,120);
 g.font='400 30px system-ui,sans-serif';g.fillText(tr('在澳洲，找人一起去做想做的事','Find people to do things with, across Australia'),60,166);
 const ttl=String(tr(e.title.zh||e.title,e.title.en||e.title));g.fillStyle='#17332a';g.font='700 56px system-ui,sans-serif';
 let y=320,line='';for(const ch of ttl){if(g.measureText(line+ch).width>W-200){g.fillText(line,100,y);y+=76;line=ch}else line+=ch}g.fillText(line,100,y);
 g.font='400 38px system-ui,sans-serif';g.fillStyle='#456';y+=100;
 for(const t2 of [dateText(e),cityName(e.city),(e.place||e.address||'')+'',tr('名额 '+e.capacity+' 人','Places: '+e.capacity)].filter(Boolean)){g.fillText(String(t2).slice(0,30),100,y);y+=64}
 g.fillStyle='#fff';g.font='600 40px system-ui,sans-serif';g.fillText('australiamates.com.au',60,H-150);
 g.font='400 30px system-ui,sans-serif';g.fillText(tr('搜索活动，免费报名','Search the activity and request a place — free'),60,H-100);
 c.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='australia-mates-activity.png';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);toast(tr('海报已保存。','Poster saved.'))},'image/png')}
$('#modal').addEventListener('close',()=>{if(location.hash.startsWith('#event='))try{history.replaceState(null,'',location.pathname+location.search)}catch{}});

function openFromHash(){
 const m=location.hash.match(/^#event=([\w-]+)/);if(!m)return;let n=0;
 const iv=setInterval(()=>{n++;if(all().some(x=>x.id===m[1])){clearInterval(iv);details(m[1])}else if(n>40)clearInterval(iv)},500)}

/* ---------- 导航 / 页脚 / 底部标签栏 ---------- */
const POL=[['terms','用户条款','Terms of use'],['privacy','隐私政策','Privacy policy'],['community','社区规则','Community rules'],['host','活动发起人声明','Host declaration'],['participation','参加活动确认','Participation acknowledgement']];
const MAIL='support@australiamates.com.au';
const prevNav=nav;
nav=function(){
 prevNav();
 const top=$('#topnav');
 const admin=[...top.children].find(b=>b.textContent===tr('管理后台','Admin'));
 top.innerHTML='';
 [['discover',tr('发现活动','Discover')],['mine',tr('我的活动','My activities')],['about',tr('关于我们','About us')]].forEach(([p,label])=>{
  const b=document.createElement('button');b.textContent=label;b.dataset.page=p;b.className=page===p?'active':'';b.onclick=()=>navigate(p);top.append(b)});
 if(admin)top.append(admin);
 $('#publishTop').textContent='+ '+tr('发布活动','Host an activity');
 for(const [id,pg,zh,en] of [['bizTop','business','商家入驻','For businesses'],['storesTop','stores','本地商家','Local businesses']]){let b=document.getElementById(id);if(!b){b=document.createElement('button');b.id=id;b.className='language top-link';b.type='button';b.onclick=()=>navigate(pg);$('.header-actions').append(b)}b.textContent=tr(zh,en);b.classList.toggle('active',page===pg)}

 {let b=document.getElementById('inviteTop');if(!b){b=document.createElement('button');b.id='inviteTop';b.className='language top-link';b.type='button';b.onclick=async()=>{const url='https://australiamates.com.au/?ref=invite';const text=tr('我在用澳塔找活动搭子：徒步、咖啡、桌游、羽毛球，全澳洲都能找。免费，邮箱就能注册：','I use Australia Mates to find people for hikes, coffee, board games and sports across Australia. Free, sign up with just your email: ');try{if(navigator.share){await navigator.share({title:'澳塔 Australia Mates',text,url})}else{await navigator.clipboard.writeText(text+url);toast(tr('邀请文字和链接已复制，发给朋友吧。','Invite text and link copied. Send it to a friend.'))}}catch(_){}};$('.header-actions').append(b)}b.textContent=tr('邀请朋友','Invite a friend');const biz=document.getElementById('bizTop');if(biz&&b.nextElementSibling!==biz)biz.before(b)}
 tabbar();footer()};

function tabbar(){
 let bar=$('#tabbar');
 if(!bar){bar=document.createElement('nav');bar.id='tabbar';bar.setAttribute('aria-label',tr('主导航','Main'));document.body.append(bar)}
 const items=[['discover','◎',tr('发现','Discover')],['mine','☺',tr('我的','Mine')],['publish','＋',tr('发布','Host')],['about','ⓘ',tr('关于','About')]];
 bar.innerHTML=items.map(([p,i,l])=>`<button data-tab="${p}" class="${p===page?'active':''} ${p==='publish'?'tab-main':''}"><span aria-hidden="true">${i}</span>${l}</button>`).join('');
 bar.querySelectorAll('button').forEach(b=>b.onclick=()=>b.dataset.tab==='publish'?publish():navigate(b.dataset.tab))}

function footer(){
 $('#footer').innerHTML=`<div class="foot-grid"><div><strong>${tr('澳塔 · Australia Mates','Australia Mates')}</strong><p>${tr('运营公司','Operated by')}：K&amp;S INTERNATIONAL PTY LTD（ACN 167 019 801）as trustee for the Chen Family Trust · ABN 12 126 680 315</p><p>${tr('联系与投诉','Contact and complaints')}：<a href="mailto:${MAIL}">${MAIL}</a></p></div><div><b>${tr('了解','Learn')}</b><button type="button" data-fnav="about">${tr('关于我们','About us')}</button><button type="button" data-fnav="business">${tr('商家入驻','For businesses')}</button><button type="button" data-fnav="stores">${tr('本地商家','Local businesses')}</button><button type="button" data-fhelp>${tr('帮助','Help')}</button><a href="mailto:${MAIL}">${tr('联系我们','Contact us')}</a></div><div><b>${tr('规则与条款','Rules and terms')}</b>${POL.map(([k,zh,en])=>`<button type="button" data-fpol="${k}">${tr(zh,en)}</button>`).join('')}</div></div><div class="foot-note">${tr('仅限 18 岁以上 · 当前未开通在线支付 · 活动审核不等于安全认证 · 地图 © OpenStreetMap contributors','Adults 18+ only · Online payments not yet enabled · Activity review is not a safety certification · Maps © OpenStreetMap contributors')}</div>`;
 document.querySelectorAll('[data-fnav]').forEach(b=>b.onclick=()=>navigate(b.dataset.fnav));
 document.querySelectorAll('[data-fpol]').forEach(b=>b.onclick=()=>window.AM_showPolicy?.(b.dataset.fpol));
 document.querySelectorAll('[data-fhelp]').forEach(b=>b.onclick=()=>document.getElementById('supportLauncher')?.click())}

/* ---------- 关于我们 ---------- */
function renderAbout(){
 $('#app').innerHTML=`<section class="subpage about"><h1>${tr('关于澳塔','About Australia Mates')}</h1><p class="lede">${tr('澳塔帮助生活在澳洲的人，找到愿意一起参加活动的人：徒步、咖啡、桌游、骑行、学习小组……','Australia Mates helps people living in Australia find others to join activities with: hikes, coffee, board games, rides, study groups…')}</p>
<div class="about-grid">
<article><h3>${tr('我们是谁','Who we are')}</h3><p>${tr('澳塔由 K&S INTERNATIONAL PTY LTD（ACN 167 019 801）作为 Chen Family Trust 的受托人（ABN 12 126 680 315）运营。','Australia Mates is operated by K&S INTERNATIONAL PTY LTD (ACN 167 019 801) as trustee for the Chen Family Trust (ABN 12 126 680 315).')}</p><p>${tr('联系与投诉：','Contact and complaints: ')}<a href="mailto:${MAIL}">${MAIL}</a></p></article>
<article><h3>${tr('平台做什么','What the platform does')}</h3><p>${tr('提供发布、查找和申请加入活动的工具。活动由发起人组织，我们不替发起人承担组织责任，也不保证活动一定举行。','We provide tools to post, find and request to join activities. Hosts organise their own activities; we do not guarantee that an activity takes place.')}</p></article>
<article><h3>${tr('活动是谁办的','Who runs the activities')}</h3><p>${tr('目前站内活动均由用户或商家作为第三方发起，标注“商家活动”的由商家发起。我们暂无自营或联合举办的活动，日后出现会单独标注。','All activities here are run by users or businesses as third parties; “Business activity” marks those from businesses. We run none ourselves yet; if that changes it will be labelled.')}</p></article>
<article><h3>${tr('审核看什么','What review checks')}</h3><p>${tr('提交的活动会被人工查看：信息是否完整、集合地点是否是具体的公共地点、内容是否涉及违法、骚扰、歧视、收费诈骗或纯广告引流。','Submitted activities are reviewed by a person for completeness, a specific public meeting place, and content involving illegal acts, harassment, discrimination, payment scams or pure advertising.')}</p><p>${tr('审核不核实发起人的身份或资质，也不检查现场安全，通过不等于安全认证。','Review does not verify the host’s identity or qualifications or check safety on site. Approval is not a safety certification.')}</p></article>
<article><h3>${tr('费用与付款','Costs and payment')}</h3><p>${tr('目前没有在线支付，平台不收取用户费用。活动如有费用，收款人、金额、取消和退款规则由发起人在活动说明里写明，并自行与参加者处理。','There is no online payment and the platform charges users nothing. If an activity has a cost, the host states the payee, amount and cancellation and refund terms in the description and deals with participants directly.')}</p></article>
<article><h3>${tr('遇到问题','If something goes wrong')}</h3><p>${tr('可在活动详情里举报或屏蔽发起人，也可以发邮件给我们。紧急情况请直接拨打 000。','Report an activity or block a host from its details, or email us. In an emergency call 000.')}</p></article>
</div>
<h2>${tr('规则与条款','Rules and terms')}</h2><div class="about-links">${POL.map(([k,zh,en])=>`<button class="outline" data-apol="${k}">${tr(zh,en)}</button>`).join('')}</div>
<p class="notice">${tr('网站和条款仍在完善中，条款尚未经律师审阅。','The website and terms are still being refined; the terms have not been reviewed by a lawyer.')}</p></section>`;
 document.querySelectorAll('[data-apol]').forEach(b=>b.onclick=()=>window.AM_showPolicy?.(b.dataset.apol))}

const prevRender=render;
render=function(){
 if(page==='about'){if(map){map.remove();map=null}document.title=tr('关于我们 · 澳塔','About us · Australia Mates');nav();renderAbout();return}
 prevRender()};


/* ---------- 示例活动（真实活动不足时展示，明确标注） ---------- */
const prevAll=all;
const dayStr=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const SAMPLE_DEFS=[
 ['mel','hike',2,'09:00','Jells Park',-37.898,145.192,'forest',5,10,['湖畔慢徒步 · 周末早晨','A gentle lakeside walk · weekend morning'],['在公园公共区域集合，沿湖慢走约 5 公里，边走边认识新朋友。','Meet in a public area of the park and walk about 5 km around the lake, getting to know new people.']],
 ['syd','coffee',3,'10:00','Bondi Beach 周边 / nearby',-33.8915,151.2767,'coffee',4,8,['海边咖啡 · 周日慢聊','Seaside coffee · slow Sunday chat'],['先在公共区域碰面，再一起选附近的咖啡店。消费各自负担。','Meet in a public area, then choose a nearby café together. Everyone pays for their own order.']],
 ['bne','cycle',4,'07:30','South Bank Parklands',-27.478,153.022,'cycle',3,8,['河边休闲骑行 · 不赶路','Riverside cycling · no rush'],['休闲速度，路线和里程由发起人在群里确认。自备头盔、自行车和饮水。','Easy pace. The host confirms route and distance in chat. Bring your own helmet, bike and water.']],
 ['mel','games',5,'18:30','Federation Square 周边 / nearby',-37.816,144.966,'games',6,12,['桌游之夜 · 从一局开始认识','Board-game night · break the ice'],['新手友好，不需要自带桌游。费用各自负担。','Beginner friendly, no need to bring games. Everyone pays for their own food and drink.']],
 ['per','hike',6,'17:00','Kings Park',-31.960,115.832,'forest',4,10,['Kings Park · 日落散步','Kings Park · a sunset stroll'],['沿公园步道走一圈，在观景处看日落后解散。','Walk the park paths and watch the sunset from a lookout before finishing.']],
 ['adl','food',7,'18:30','Adelaide Botanic Garden 周边 / nearby',-34.917,138.612,'food',3,6,['认识一座城，从一起吃饭开始','Get to know the city over dinner'],['小范围聚餐，AA 制。','A small group dinner, split the bill.']],
 ['syd','learn',9,'18:00','Hyde Park 周边 / nearby',-33.873,151.211,'learn',4,8,['AI 学习小组 · 带上你的问题','AI study circle · bring your questions'],['每人带一个想解决的问题，一起交流经验。','Everyone brings one question to work through together.']],
 ['mel','camp',11,'14:00','Federation Square',-37.818,144.969,'camp',3,8,['露营行前交流 · 找到周末队友','Camping meetup · find your weekend crew'],['市区行前交流，聊装备、交通和想去的营地。不含露营本身。','A city-based planning meetup to talk gear, transport and campsites. Camping itself is not included.']]
];
const HOSTS=['示例 · Mia','示例 · Leo','示例 · Noah','示例 · Grace','示例 · Jack','示例 · Olivia','示例 · Ethan','示例 · Ava'];
const SAMPLES=SAMPLE_DEFS.map((d,i)=>({id:'sample-'+i,sample:true,status:'approved',city:d[0],cat:d[1],date:dayStr(d[2]),time:d[3],place:d[4],lat:d[5],lng:d[6],image:d[7],joined:d[8],capacity:d[9],title:{zh:d[10][0],en:d[10][1]},desc:{zh:d[11][0],en:d[11][1]},cost:i===5||i===3||i===1?'aa':'free',host:HOSTS[i]}));
function sampleList(){
 const real=prevAll().filter(e=>!e.sample&&e.status==='approved'&&!window.AM_isPast(e)).length;
 if(real>=8)return [];
 const q=query.trim().toLowerCase();
 return SAMPLES.filter(e=>(city==='all'||e.city===city)&&(category==='all'||e.cat===category)&&(!q||(loc(e.title)+' '+e.place).toLowerCase().includes(q)))}
all=function(){return [...prevAll(),...SAMPLES.filter(s=>!prevAll().some(x=>x.id===s.id))]};
const prevJoinForm=joinForm;joinForm=function(id){if(String(id).startsWith('sample-')){toast(tr('这是示例活动，不能报名。','This is a sample activity; you cannot join it.'));return}return prevJoinForm(id)};
const prevToggleSave=toggleSave;toggleSave=function(id){if(String(id).startsWith('sample-')){toast(tr('示例活动不能收藏。','Sample activities cannot be saved.'));return}return prevToggleSave(id)};
const prevUpdateResults2=updateResults;
updateResults=function(){prevUpdateResults2();
 const r=$('#results');if(r&&r.querySelector('.sample-tag')&&!r.querySelector('.sample-banner'))r.insertAdjacentHTML('afterbegin',`<p class="notice sample-banner">${tr('带“示例活动”标记的是用来展示效果的虚构活动，不能报名。真实活动由会员发起、审核通过后显示在这里。','Activities marked “Sample” are fictional and show how listings look; you cannot join them. Real activities appear here once members publish them and they are approved.')}</p>`);
 loadStores().then(()=>homeStores())};
let silentTried=false;
function silentLocate(){if(silentTried||SS.pos||!navigator.geolocation||!navigator.permissions)return;silentTried=true;
 navigator.permissions.query({name:'geolocation'}).then(p=>{if(p.state==='granted')navigator.geolocation.getCurrentPosition(g=>{SS.pos={lat:g.coords.latitude,lng:g.coords.longitude};SS.state='ok';if(page==='discover'){homeStrip();updateResults()}},()=>{},{timeout:6000,maximumAge:300000})}).catch(()=>{})}
function homeStrip(){
 if(page!=='discover')return;
 let sec=$('#homeStores');
 if(!sec){const anchor=document.querySelector('.host-banner');if(!anchor)return;sec=document.createElement('section');sec.id='homeStores';sec.className='home-stores';anchor.before(sec)}
 const ref=SS.pos||(city!=='all'&&cities[city]?{lat:cities[city].lat,lng:cities[city].lng}:null);
 let list=allStores().filter(s=>city==='all'||s.city===city);
 list.forEach(s=>s.km=ref?hav(ref.lat,ref.lng,s.lat,s.lng):null);
 list.sort((a,b)=>ref?(((b.pro&&b.km<=25)-(a.pro&&a.km<=25))||a.km-b.km):(b.pro-a.pro));
 list=list.slice(0,6);
 if(!list.length){sec.innerHTML='';return}
 sec.innerHTML=`<div class="section-top"><div><h2>${tr('本地商家','Local businesses')}</h2><p>${SS.pos?tr('离你最近的商家。','Closest to you.'):ref?tr('所选城市里的商家。','Businesses in the selected city.'):tr('各城市的商家。','Businesses across Australia.')}</p></div><button class="outline" id="allStores">${tr('查看全部和地图','See all and map')}</button></div><div class="store-hit-list">${list.map(s=>`<button type="button" class="store-hit" data-sid="${esc(s.id)}"><span class="store-emoji ${s.cover?'has-img':''}">${storeThumb(s)}</span><span><strong>${esc(s.name)}</strong> ${s.sample?`<em class="small-tag sample-tag">${tr('示例商家','Sample')}</em>`:s.pro?`<em class="small-tag sponsored">${tr('商家推广','Promoted')}</em>`:''}<br><small>${esc(loc(s.type))} · ${esc(cityName(s.city))}${s.km!=null?' · '+kmText(s.km):''}</small></span></button>`).join('')}</div>`;
 sec.querySelectorAll('.store-hit').forEach(b=>b.onclick=()=>storeDetail(b.dataset.sid));
 $('#allStores').onclick=()=>{SS.q='';navigate('stores')}}
function homeStores(){
 silentLocate();homeStrip();
 const r=$('#results');if(!r||page!=='discover')return;
 const q=query.trim();
 const hits=allStores().filter(s=>(city==='all'||s.city===city)&&storeMatch(s,q)).sort((x,y)=>(y.pro-x.pro));
 r.querySelector('.store-hits')?.remove();
 if(q&&hits.length){
  const rows=hits.slice(0,4).map(s=>`<button type="button" class="store-hit" data-sid="${esc(s.id)}"><span class="store-emoji ${s.cover?'has-img':''}">${storeThumb(s)}</span><span><strong>${esc(s.name)}</strong>${s.sample?` <em class="small-tag sample-tag">${tr('示例商家','Sample')}</em>`:''}<br><small>${esc(loc(s.type))} · ${esc(cityName(s.city))} · ${esc(loc(s.address))}</small></span></button>`).join('');
  r.insertAdjacentHTML('afterbegin',`<section class="store-hits"><h3>${tr('本地商家','Local businesses')} · ${hits.length}</h3><div class="store-hit-list">${rows}</div>${hits.length>4?`<button type="button" class="outline" id="moreStores">${tr('查看全部 '+hits.length+' 家','See all '+hits.length)}</button>`:''}</section>`);
  r.querySelectorAll('.store-hit').forEach(b=>b.onclick=()=>storeDetail(b.dataset.sid));
  const more=$('#moreStores');if(more)more.onclick=()=>{SS.q=q;navigate('stores')}}

 if(view==='map'&&map&&window.L&&!map._hasLocate){addLocateControl(map,()=>{homeStrip()});if(SS.pos)showMyDot(map,SS.pos)}
 if(view==='map'&&map&&window.L){
  allStores().filter(s=>(city==='all'||s.city===city)&&storeMatch(s,q)).forEach(s=>{const node=document.createElement('div');node.innerHTML=`<strong>${esc(s.name)}</strong>${s.sample?' ('+tr('示例','sample')+')':''}<br>${esc(loc(s.type))}<br>${esc(loc(s.address))}<br>`;const b=document.createElement('button');b.type='button';b.className='outline';b.textContent=tr('查看位置和距离','See location and distance');b.onclick=()=>storeDetail(s.id);node.appendChild(b);
   L.marker([s.lat,s.lng],{icon:L.divIcon({className:'pin-icon',html:`<div class="store-pin">${s.emoji}</div>`,iconSize:[36,36],iconAnchor:[18,18]})}).addTo(map).bindPopup(node)})}}


/* ---------- 本地商家：按位置排序的列表 / 地图 ---------- */
const STORE_SAMPLES=[
 ['Fern Social Café','mel','咖啡馆','Café','☕',-37.8068,144.9712,'Carlton Gardens 附近','Near Carlton Gardens','周末慢聊的咖啡馆，常有新朋友聚会。','A café for slow weekend chats and meetups.'],
 ['Weekend Outdoors','mel','户外用品','Outdoor gear','⛺',-37.8183,144.9671,'Flinders Street 附近','Near Flinders Street','露营和徒步装备租借与交流。','Camping and hiking gear hire and advice.'],
 ['Table & Co.','syd','桌游吧','Board-game bar','🎲',-33.8731,151.2113,'Hyde Park 附近','Near Hyde Park','新手友好的桌游吧，适合小组活动。','A beginner-friendly game bar for small groups.'],
 ['Bondi Surf Hire','syd','运动租赁','Sports hire','🏄',-33.8915,151.2767,'Bondi Beach 附近','Near Bondi Beach','冲浪板与沙滩用品租借。','Surfboard and beach gear hire.'],
 ['Riverside Bike Hire','bne','自行车租赁','Bike hire','🚲',-27.4750,153.0210,'South Bank 附近','Near South Bank','河边骑行租车，含头盔。','Riverside bike hire, helmets included.'],
 ['South Bank Kitchen','bne','餐厅','Restaurant','🍜',-27.4785,153.0215,'South Bank 附近','Near South Bank','适合小组聚餐的餐厅。','A restaurant that suits small group dinners.'],
 ['Kings Park Kiosk','per','咖啡亭','Kiosk','☕',-31.9610,115.8320,'Kings Park 附近','Near Kings Park','公园里的咖啡亭，日落散步后的好去处。','A park kiosk, a good stop after a sunset walk.'],
 ['Swan River Kayaks','per','皮划艇租赁','Kayak hire','🛶',-31.9630,115.8530,'Swan River 附近','Near the Swan River','河上皮划艇租借。','Kayak hire on the river.'],
 ['Botanic Dinner Club','adl','餐厅','Restaurant','🍽',-34.9170,138.6100,'Botanic Garden 附近','Near the Botanic Garden','AA 制小组聚餐的餐厅。','A restaurant for split-the-bill group dinners.'],
 ['Rundle Board Games','adl','桌游吧','Board-game bar','🎲',-34.9230,138.6030,'Rundle Mall 附近','Near Rundle Mall','市中心桌游吧。','A city-centre board-game bar.']
].map((d,i)=>({id:'sample-store-'+i,sample:true,name:d[0],city:d[1],type:{zh:d[2],en:d[3]},emoji:d[4],lat:d[5],lng:d[6],address:{zh:d[7],en:d[8]},desc:{zh:d[9],en:d[10]}}));
const SS={pos:null,state:'idle',city:'all',view:'list',real:[],q:'',loaded:false};
const typeEmoji=t=>/餐|咖啡|Food|café/i.test(t)?'☕':/户外|运动|Outdoor|sport/i.test(t)?'⛺':/桌游|娱乐|Games/i.test(t)?'🎲':/教育|培训|Education/i.test(t)?'📚':/旅行|住宿|Travel/i.test(t)?'🧳':/零售|门店|Retail/i.test(t)?'🛍':/服务|Services/i.test(t)?'🧰':'🏪';
const mUrl=p=>window.AM_mediaUrl?window.AM_mediaUrl(p):'';
const realStores=()=>SS.real.map(r=>({id:r.id,sample:false,pro:r.plan==='pro',name:r.name,city:r.city,type:{zh:r.type,en:r.type},emoji:typeEmoji(r.type),lat:r.lat,lng:r.lng,address:{zh:r.address,en:r.address},desc:r.intro?{zh:r.intro,en:r.intro}:null,cover:r.cover_path?mUrl(r.cover_path):'',photos:(r.photos||[]).map(mUrl)}));
const storeThumb=s=>s.cover?`<img class="store-thumb" src="${esc(s.cover)}" alt="" loading="lazy">`:s.emoji;
const allStores=()=>{const r=realStores();return r.length<8?r.concat(STORE_SAMPLES):r};
const storeMatch=(s,q)=>{q=(q||'').trim().toLowerCase();return !q||[s.name,loc(s.type),loc(s.address),cityName(s.city)].join(' ').toLowerCase().includes(q)};
function loadStores(){if(SS.loaded||!window.AM_stores)return Promise.resolve();SS.loaded=true;return window.AM_stores().then(r=>{SS.real=Array.isArray(r)?r:[]}).catch(()=>{SS.loaded=false})}
const hav=(a,b,c,d)=>{const R=6371,r=x=>x*Math.PI/180,dl=r(c-a),dn=r(d-b),x=Math.sin(dl/2)**2+Math.cos(r(a))*Math.cos(r(c))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
const kmText=k=>k<1?Math.round(k*1000)+' m':(k<10?k.toFixed(1):Math.round(k))+' km';
function storeList(){
 let list=allStores().filter(s=>storeMatch(s,SS.q));
 if(SS.city!=='all')list=list.filter(s=>s.city===SS.city);
 const ref=SS.pos||(SS.city!=='all'&&cities[SS.city]?{lat:cities[SS.city].lat,lng:cities[SS.city].lng}:null);
 list.forEach(s=>s.km=ref?hav(ref.lat,ref.lng,s.lat,s.lng):null);
 if(ref)list.sort((a,b)=>((b.pro&&b.km<=25)-(a.pro&&a.km<=25))||a.km-b.km);else list.sort((a,b)=>(b.pro-a.pro));
 return {list:list.slice(0,SS.view==='map'?40:24),ref}}
function storeCard(s,row){
 const tag=s.sample?`<span class="small-tag sample-tag">${tr('示例商家','Sample')}</span>`:s.pro?`<span class="small-tag sponsored">${tr('商家推广','Promoted')}</span>`:`<span class="small-tag sponsored">${tr('本地商家','Local business')}</span>`;
 const dist=s.km!=null?`<strong class="store-dist">${SS.pos?'':tr('距城市中心 ','From centre ')}${kmText(s.km)}</strong>`:'';
 return `<article class="store-item ${row?'row':''}" data-store-id="${esc(s.id)}" tabindex="0"><div class="store-emoji ${s.cover?'has-img':''}">${storeThumb(s)}</div><div class="store-body">${tag}<h3>${esc(s.name)}</h3><div class="event-place">${esc(loc(s.type))} · ${esc(cityName(s.city))}</div><div class="event-place">⌖ ${esc(loc(s.address))}</div>${s.desc?`<p>${esc(loc(s.desc))}</p>`:''}<div class="card-bottom">${dist}<button class="outline" data-acts="${esc(s.city)}">${tr('看这座城市的活动','Activities here')}</button></div></div></article>`}
function drawStores(){
 const box=$('#storeResults');if(!box)return;
 if(map){map.remove();map=null}
 const {list,ref}=storeList();
 const note=SS.state==='asking'?tr('正在获取你的位置…','Getting your location…'):SS.pos?tr('已按你当前位置排序，由近到远。位置只在你的浏览器里用来计算距离，不会上传或保存。','Sorted by distance from where you are. Your location stays in your browser and is not uploaded or stored.'):(SS.state==='denied'?tr('没有获取到你的位置，请在下方选择城市，或点“使用我的位置”并允许定位。','We could not get your location. Choose a city below or tap “Use my location” and allow access.'):tr('选择城市，或点“使用我的位置”按距离排序。','Choose a city, or tap “Use my location” to sort by distance.'));
 const sampleNote=list.some(s=>s.sample)?`<p class="notice sample-banner">${tr('带“示例商家”标记的是虚构商家，用来展示效果。真实商家审核通过后显示在这里。','Businesses marked “Sample” are fictional and show how the directory looks. Real businesses appear here once approved.')}</p>`:'';
 const empty=`<div class="empty"><h3>${tr('这里还没有商家','No businesses here yet')}</h3><p>${tr('换一座城市看看，或者申请成为第一家。','Try another city, or apply to be the first.')}</p></div>`;
 $('#storeNote').textContent=note;
 if(SS.view==='list'){box.innerHTML=sampleNote+`<div class="store-grid2">${list.length?list.map(s=>storeCard(s,false)).join(''):empty}</div>`}
 else{box.innerHTML=sampleNote+`<div class="map-layout"><div class="map-results">${list.length?list.map(s=>storeCard(s,true)).join(''):empty}</div><div class="map-wrap"><div id="map"></div></div></div>`}
 box.querySelectorAll('[data-acts]').forEach(b=>b.onclick=ev=>{ev.stopPropagation();city=b.dataset.acts;category='all';query='';navigate('discover')});
 box.querySelectorAll('.store-item').forEach(el=>{el.onclick=()=>storeDetail(el.dataset.storeId);el.onkeydown=ev=>{if(ev.key==='Enter')storeDetail(el.dataset.storeId)}});
 if(SS.view!=='map')return;
 if(!window.L){$('#map').innerHTML=`<div class="map-fallback">${t('mapFailed')}</div>`;return}
 const c0=ref||{lat:-27,lng:134};
 map=L.map('map',{scrollWheelZoom:true,zoomControl:false}).setView([c0.lat,c0.lng],ref?12:4);L.control.zoom({position:'bottomright'}).addTo(map);addLocateControl(map,()=>{drawStores();if(map&&SS.pos)map.setView([SS.pos.lat,SS.pos.lng],14)});
 const st=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
 const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Imagery &copy; Esri, Maxar, Earthstar Geographics'});
 L.control.layers({'地图 / Map':st,'卫星 / Satellite':sat},null,{position:'topright',collapsed:false}).addTo(map);
 const ms={};const pts=[];
 list.forEach(s=>{const m=L.marker([s.lat,s.lng],{icon:L.divIcon({className:'pin-icon',html:`<div class="store-pin">${s.emoji}</div>`,iconSize:[36,36],iconAnchor:[18,18]})}).addTo(map).bindPopup(`<strong>${esc(s.name)}</strong><br>${esc(loc(s.type))}<br>${esc(loc(s.address))}${s.km!=null?'<br>'+kmText(s.km):''}`);m.on('click',()=>{});ms[s.id]=m;pts.push([s.lat,s.lng])});
 if(SS.pos){showMyDot(map,SS.pos);pts.push([SS.pos.lat,SS.pos.lng])}
 all().filter(e=>e.lat!=null&&e.status==='approved'&&!window.AM_isPast(e)&&(SS.city==='all'||e.city===SS.city)).forEach(e=>{
  const node=document.createElement('div');node.innerHTML=`<strong>${esc(loc(e.title))}</strong>${e.sample?' ('+tr('示例','sample')+')':''}<br>${esc(cityName(e.city))} · ${esc(dateText(e))}<br>`;const b=document.createElement('button');b.type='button';b.className='outline';b.textContent=t('details');b.onclick=()=>details(e.id);node.appendChild(b);
  L.marker([e.lat,e.lng],{icon:L.divIcon({className:'pin-icon',html:`<div class="pin ${e.business?'ad':''}"><span>${icon(e.cat)}</span></div>`,iconSize:[40,40],iconAnchor:[20,40]})}).addTo(map).bindPopup(node)});
 $('.map-wrap')?.insertAdjacentHTML('beforeend',`<div class="map-legend"><span class="lg lg-ev"></span>${tr('活动','Activity')} <span class="lg lg-st"></span>${tr('商家','Business')} <span class="lg lg-me"></span>${tr('你的位置','You')}</div>`);
 if(pts.length>1){const near=pts.slice(0,Math.min(pts.length,6));map.fitBounds(near,{padding:[40,40],maxZoom:14})}
 box.querySelectorAll('.store-item').forEach(el=>el.onmouseenter=()=>{const m=ms[el.dataset.storeId];if(m)m.openPopup()})}
function locateMe(){
 if(!navigator.geolocation){SS.state='denied';drawStores();return}
 SS.state='asking';drawStores();
 navigator.geolocation.getCurrentPosition(p=>{SS.pos={lat:p.coords.latitude,lng:p.coords.longitude};SS.state='ok';SS.city='all';const sel=$('#storeCity');if(sel)sel.value='all';drawStores()},()=>{SS.state='denied';drawStores()},{enableHighAccuracy:false,timeout:9000,maximumAge:300000})}


/* ---------- 地图“定位到我的位置”按钮（和谷歌地图一样，在缩放按钮上方） ---------- */
function showMyDot(m,pos,acc){
 if(!m||!window.L)return;if(m._myLayer){m.removeLayer(m._myLayer);m._myLayer=null}
 const g=L.layerGroup();if(acc&&acc<5000)g.addLayer(L.circle([pos.lat,pos.lng],{radius:acc,color:'#2a7fff',weight:1,fillColor:'#2a7fff',fillOpacity:.12}));
 g.addLayer(L.circleMarker([pos.lat,pos.lng],{radius:8,color:'#fff',weight:3,fillColor:'#2a7fff',fillOpacity:1}).bindTooltip(tr('你的位置','You are here')));
 g.addTo(m);m._myLayer=g}
function addLocateControl(m,after){
 if(!window.L||!m||m._hasLocate)return;m._hasLocate=true;
 const C=L.Control.extend({options:{position:'topright'},onAdd(){
  const d=L.DomUtil.create('div','leaflet-bar locate-ctl'),a=L.DomUtil.create('a','',d);
  a.href='#';a.setAttribute('role','button');a.title=tr('定位到我的位置','Show my location');a.setAttribute('aria-label',a.title);
  a.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="#2a7fff"/><circle cx="12" cy="12" r="8" fill="none" stroke="#2a7fff" stroke-width="2"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4" stroke="#2a7fff" stroke-width="2"/></svg>';
  L.DomEvent.disableClickPropagation(d);
  a.onclick=ev=>{ev.preventDefault();
   if(!navigator.geolocation){toast(tr('这个浏览器不支持定位。','This browser does not support location.'));return}
   a.classList.add('busy');
   navigator.geolocation.getCurrentPosition(g=>{a.classList.remove('busy');const pos={lat:g.coords.latitude,lng:g.coords.longitude};SS.pos=pos;SS.state='ok';showMyDot(m,pos,g.coords.accuracy);m.setView([pos.lat,pos.lng],Math.max(m.getZoom(),15));if(after)after(pos)},()=>{a.classList.remove('busy');toast(tr('没有获取到位置，请在浏览器里允许定位。','Could not get your location. Allow location access in your browser.'))},{timeout:9000,maximumAge:60000})};
  return d}});
 new C().addTo(m)}


/* ---------- 活动详情：地图上显示活动位置和你的位置 ---------- */
let evMapObj=null;
$('#modal').addEventListener('close',()=>{if(evMapObj){evMapObj.remove();evMapObj=null}});
function eventMap(e){
 const grid=document.querySelector('#modalContent .detail-grid');if(!grid||e.lat==null||document.querySelector('#evMap'))return;
 const pos=SS.pos,km=pos?hav(pos.lat,pos.lng,e.lat,e.lng):null;
 grid.insertAdjacentHTML('afterend',`<div class="ev-map-wrap"><div id="evMap" class="store-map ev-map"></div><div class="store-where"><div><small>${tr('你的位置','Your location')}</small><strong>${pos?tr('已定位（蓝点）','Located (blue dot)'):tr('点地图右下角的定位按钮','Tap the locate button on the map')}</strong></div><div><small>${tr('到集合点直线距离','Straight-line distance to meeting point')}</small><strong>${km!=null?kmText(km):'—'}</strong></div></div></div>`);
 setTimeout(()=>{
  if(evMapObj){evMapObj.remove();evMapObj=null}
  const el=$('#evMap');if(!el)return;
  if(!window.L){el.innerHTML=`<div class="map-fallback">${t('mapFailed')}</div>`;return}
  const m=evMapObj=L.map('evMap',{scrollWheelZoom:true,zoomControl:false}).setView([e.lat,e.lng],15);L.control.zoom({position:'bottomright'}).addTo(m);
  addLocateControl(m,()=>{const q=document.querySelector('#evMap');const idd=e.id;details(idd)});
  const st=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(m);
  const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Imagery &copy; Esri, Maxar, Earthstar Geographics'});
  L.control.layers({'地图 / Map':st,'卫星 / Satellite':sat},null,{position:'topright',collapsed:true}).addTo(m);
  L.marker([e.lat,e.lng],{icon:L.divIcon({className:'pin-icon',html:`<div class="pin ${e.business?'ad':''}"><span>${icon(e.cat)}</span></div>`,iconSize:[40,40],iconAnchor:[20,40]})}).addTo(m).bindTooltip(tr('活动集合点（示意）','Meeting point (approx.)'),{direction:'top',offset:[0,-36]});
  const near=(e.sample?allStores():realStores()).map(x=>({...x,km:hav(e.lat,e.lng,x.lat,x.lng)})).filter(x=>x.km<=5);
  near.forEach(x=>L.marker([x.lat,x.lng],{icon:L.divIcon({className:'pin-icon',html:`<div class="store-pin">${x.emoji}</div>`,iconSize:[38,38],iconAnchor:[19,19]})}).addTo(m).bindTooltip(x.name));
  if(pos){showMyDot(m,pos);L.polyline([[pos.lat,pos.lng],[e.lat,e.lng]],{color:'#2a7fff',weight:3,dashArray:'6 8'}).addTo(m);m.fitBounds([[pos.lat,pos.lng],[e.lat,e.lng]],{padding:[50,50],maxZoom:16})}
  m.invalidateSize()},150)}

/* ---------- 商家详情：你的位置 + 商家位置 ---------- */
let storeMapObj=null;
$('#modal').addEventListener('close',()=>{if(storeMapObj){storeMapObj.remove();storeMapObj=null}});
function storeDetail(id){
 const s=allStores().find(x=>x.id===id);if(!s)return;
 const pos=SS.pos,km=pos?hav(pos.lat,pos.lng,s.lat,s.lng):null;
 const tag=s.sample?`<span class="small-tag sample-tag">${tr('示例商家','Sample')}</span>`:s.pro?`<span class="small-tag sponsored">${tr('商家推广','Promoted')}</span>`:`<span class="small-tag sponsored">${tr('本地商家','Local business')}</span>`;
 const dir='https://www.google.com/maps/dir/?api=1&destination='+s.lat+','+s.lng+(pos?'&origin='+pos.lat+','+pos.lng:'')+'&travelmode=driving';
 openModal(`<div class="modal-body store-detail">${s.cover?`<img class="store-hero" src="${esc(s.cover)}" alt="">`:''}<div id="storeMap" class="store-map"></div><div class="store-detail-body">${tag}<h2>${esc(s.name)}</h2><p class="event-place">${s.emoji} ${esc(loc(s.type))} · ${esc(cityName(s.city))}</p><p class="event-place">⌖ ${esc(loc(s.address))}</p>${s.desc?`<p class="detail-copy">${esc(loc(s.desc))}</p>`:''}${(s.photos||[]).length?`<div class="m-photos store-gallery">${s.photos.map(u=>`<a class="m-photo" href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" loading="lazy"></a>`).join('')}</div>`:''}<div class="store-where"><div><small>${tr('你的位置','Your location')}</small><strong>${pos?tr('已定位（蓝点）','Located (blue dot)'):tr('还没有定位','Not located yet')}</strong></div><div><small>${tr('直线距离','Straight-line distance')}</small><strong>${km!=null?kmText(km):'—'}</strong></div></div>${s.sample?`<p class="notice sample-note">${tr('这是示例商家，地址和位置是虚构的，仅用来展示效果。','This is a sample business. Its address and location are fictional and only show how listings look.')}</p>`:''}</div><div class="modal-actions">${pos?'':`<button type="button" class="outline" id="sdLoc">📍 ${tr('使用我的位置','Use my location')}</button>`}<button type="button" class="outline" id="sdActs">${tr('看这座城市的活动','Activities here')}</button>${s.sample?'':`<a class="primary link-btn" href="${dir}" target="_blank" rel="noopener">${tr('导航到这里','Directions')}</a>`}</div></div>`);
 $('#sdActs').onclick=()=>{$('#modal').close();city=s.city;category='all';query='';navigate('discover')};
 const lb=$('#sdLoc');if(lb)lb.onclick=()=>{if(!navigator.geolocation){toast(tr('这个浏览器不支持定位。','This browser does not support location.'));return}lb.disabled=true;navigator.geolocation.getCurrentPosition(p=>{SS.pos={lat:p.coords.latitude,lng:p.coords.longitude};SS.state='ok';storeDetail(id)},()=>{lb.disabled=false;toast(tr('没有获取到位置，请在浏览器里允许定位。','Could not get your location. Allow location access in your browser.'))},{timeout:9000,maximumAge:300000})};
 setTimeout(()=>{
  if(storeMapObj){storeMapObj.remove();storeMapObj=null}
  if(!window.L||!$('#storeMap')){const m=$('#storeMap');if(m)m.innerHTML=`<div class="map-fallback">${t('mapFailed')}</div>`;return}
  storeMapObj=L.map('storeMap',{scrollWheelZoom:true,zoomControl:false}).setView([s.lat,s.lng],15);L.control.zoom({position:'bottomright'}).addTo(storeMapObj);addLocateControl(storeMapObj,()=>storeDetail(id));
  const st=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(storeMapObj);
  const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Imagery &copy; Esri, Maxar, Earthstar Geographics'});
  L.control.layers({'地图 / Map':st,'卫星 / Satellite':sat},null,{position:'topright',collapsed:true}).addTo(storeMapObj);
  L.marker([s.lat,s.lng],{icon:L.divIcon({className:'pin-icon',html:`<div class="store-pin">${s.emoji}</div>`,iconSize:[38,38],iconAnchor:[19,19]})}).addTo(storeMapObj).bindTooltip(s.name,{permanent:false,direction:'top',offset:[0,-18]});
  if(pos){L.circleMarker([pos.lat,pos.lng],{radius:8,color:'#fff',weight:3,fillColor:'#2a7fff',fillOpacity:1}).addTo(storeMapObj).bindTooltip(tr('你的位置','You are here'));
   L.polyline([[pos.lat,pos.lng],[s.lat,s.lng]],{color:'#2a7fff',weight:3,dashArray:'6 8'}).addTo(storeMapObj);
   storeMapObj.fitBounds([[pos.lat,pos.lng],[s.lat,s.lng]],{padding:[50,50],maxZoom:16})}
  storeMapObj.invalidateSize()},120)}

renderStores=function(){
 $('#app').innerHTML=`<section class="subpage stores-page"><h1>${tr('本地商家','Local businesses')}</h1><p id="storeNote" class="muted-s"></p><div class="filter-row"><button class="chip" id="useLoc">📍 ${tr('使用我的位置','Use my location')}</button><input type="search" id="storeQ" class="store-q" placeholder="${tr('搜索商家名称、类型或地址','Search business name, type or address')}" value="${esc(SS.q)}"><select id="storeCity" aria-label="${tr('城市','City')}"><option value="all">${tr('全部城市','All cities')}</option>${Object.keys(cities).map(c=>`<option value="${c}">${cityName(c)}</option>`).join('')}</select><span class="view-switch"><button id="sList" class="${SS.view==='list'?'selected':''}">${tr('列表','List')}</button><button id="sMap" class="${SS.view==='map'?'selected':''}">${tr('地图','Map')}</button></span><button class="outline" id="storeApply">${t('applyMerchant')}</button></div><div id="storeResults"></div></section>`;
 $('#storeCity').value=SS.city;
 $('#storeCity').onchange=e=>{SS.city=e.target.value;if(SS.city!=='all')SS.pos=SS.pos;drawStores()};
 $('#storeQ').oninput=e=>{SS.q=e.target.value;drawStores()};
 $('#useLoc').onclick=locateMe;
 $('#sList').onclick=()=>{SS.view='list';$('#sList').classList.add('selected');$('#sMap').classList.remove('selected');drawStores()};
 $('#sMap').onclick=()=>{SS.view='map';$('#sMap').classList.add('selected');$('#sList').classList.remove('selected');drawStores()};
 $('#storeApply').onclick=()=>merchantForm('basic');
 drawStores();
 loadStores().then(()=>{if($('#storeResults'))drawStores()});
 if(!SS.pos&&SS.state==='idle')locateMe()};


const prevBiz=renderBusiness;
renderBusiness=function(){
 prevBiz();
 document.querySelectorAll('.plan').forEach((pl,i)=>{const pr=pl.querySelector('.price');if(pr){pr.innerHTML='A$'+(i?99:49)+' <small>/ '+tr('30 天','30 days')+'</small>';pr.insertAdjacentHTML('afterend','<p class="muted-s plan-year">'+tr('或 A$'+(i?990:490)+' / 365 天（相当于 10 个月）','or A$'+(i?990:490)+' / 365 days (10 months\' price)')+'</p>')}});
 const bd=document.querySelector('.pricing-intro .badge');if(bd)bd.textContent=tr('价格含 GST ｜ 一次性付款，没有订阅，不自动续费','Prices include GST | One-off payment, no subscription, no auto-renewal');
 const nc=[...document.querySelectorAll('.subpage > p')].find(e=>/演示不扣款|Demo only/.test(e.textContent));if(nc)nc.textContent=tr('先提交申请，审核通过后再在线付款开通。付款前会再显示完整价格并请你确认。','Apply first; once approved, pay online to go live. Full pricing is shown and confirmed before payment.');
 const intro=document.querySelector('.pricing-intro');if(!intro||document.querySelector('.exposure'))return;
 const items=[['📍',tr('本地商家页','Local businesses page'),tr('会员按自己的位置由近到远看到你的店，有列表和地图两种视图。','Members see your venue sorted by distance from them, in list and map views.')],['🗺',tr('活动地图','Activity map'),tr('首页地图和本地商家地图上都有你的图钉，样式和活动图钉不同，一眼能认出来。','Your pin appears on the home map and the businesses map, styled differently from activity pins.')],['🔎',tr('搜索结果','Search results'),tr('会员在首页搜索栏搜商家名、类型、地址或城市时，你会出现在结果最上方。','When members search by name, type, address or city, your business appears at the top of the results.')],['🧭',tr('活动详情页','Activity pages'),tr('活动地点 5 公里内的商家，会显示在这场活动的“附近商家”里。','Businesses within 5 km of an activity are listed as “Businesses nearby” on its page.')],['🏠',tr('首页推荐区','Home page'),tr('首页的“本地商家”区域展示离会员最近的商家；专业版优先，并标注“商家推广”。','The home page shows the closest businesses; Pro is placed first and clearly labelled “Promoted”.')]];
 intro.insertAdjacentHTML('afterend',`<section class="founding"><h2>${tr('创始商家计划（限前 20 家）','Founding business programme (first 20)')}</h2><p>${tr('澳塔刚起步，用户还在增长中。我们邀请愿意支持早期平台的商家成为创始商家：','Australia Mates is just starting and still growing. We invite early supporters to join as founding businesses:')}</p><ul><li>${tr('一次性付款 A$490，展示 365 天，不自动续费','One-off A$490, listed for 365 days, no auto-renewal')}</li><li>${tr('审核通过后升级为专业展示（同价），明年续费价格锁定','Upgraded to Pro placement at the same price after approval; renewal price locked')}</li><li>${tr('付款后 14 天内可申请退款（发邮件到 support@australiamates.com.au）','Refund on request within 14 days of payment (email support@australiamates.com.au)')}</li></ul><p class="notice">${tr('请注意：目前平台用户有限，我们不保证客流、销量或排名。付费展示会标明“推广”。','Please note: the platform currently has a limited number of users. We do not guarantee customers, sales or ranking. Paid placements are labelled as promoted.')}</p></section>`);
 intro.insertAdjacentHTML('afterend',`<section class="exposure"><h2>${tr('入驻后，你的商家会出现在这些地方','Where your business will be seen')}</h2><div class="exposure-grid">${items.map(i=>`<article><span class="store-emoji">${i[0]}</span><div><strong>${i[1]}</strong><p>${i[2]}</p></div></article>`).join('')}</div><p class="muted-s">${tr('以上是展示位置，不是客流或销量承诺。审核通过后才会显示，只公开店名、类型、地址和位置，不公开电话和邮箱。','These are placements, not a promise of customers or sales. Listings appear after approval and show only name, type, address and location, never phone or email.')}</p></section>`)};

render();
openFromHash();
})();
