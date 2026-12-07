'use strict';
function attachLocationForm(form,cityId,oldPlaceId){
 const zh=()=>lang==='zh',tr=(a,b)=>zh()?a:b;
 const old=document.getElementById(oldPlaceId);old.closest('label').hidden=true;old.closest('label').style.display='none';
 const section=document.createElement('fieldset');section.className='location-fields';
 section.innerHTML=`<legend>${tr('活动地址与集合点','Address & meeting point')}</legend><label>${tr('详细地址（必填，需从列表选择）','Full address (required, choose from the list)')}<input name="address" required minlength="12" maxlength="240" placeholder="${tr('输入地址，再从下方列表选择真实地址','Type an address, then choose a real one from the list')}"></label><small>${tr('地址会向有权浏览该活动的人展示，请使用公共场所或获授权商家地址。','This address is visible to people who can view the activity. Use a public venue or authorised business address.')}</small><label>${tr('集合点说明（选填）','Meeting instructions (optional)')}<textarea name="meetingNotes" maxlength="600" placeholder="${tr('例如：公园南入口旁、咖啡馆门口；补充停车或无障碍路线','For example: south entrance or café door; parking/accessibility notes')}"></textarea></label><a class="map-link address-check" target="_blank" rel="noopener">${tr('用 Google 地图查找填写的地址','Find this address in Google Maps')}</a><p>${tr('点击下方地图标出集合点，可拖动图钉调整。输入地址不会自动移动图钉。','Click the map to pin the meeting point; drag to adjust. Typing an address does not move the pin automatically.')}</p><div class="location-picker" aria-label="${tr('选择活动集合点','Choose meeting point')}"></div><p class="pin-status" role="status">${tr('尚未标点','No pin selected')}</p><input type="hidden" name="lat"><input type="hidden" name="lng"><label class="check"><input type="checkbox" name="locationConfirmed" required>${tr('我已核对详细地址与地图标点一致。','I have checked that the address and map pin match.')}</label>`;
 old.closest('label').before(section);
 const address=section.querySelector('[name=address]'),link=section.querySelector('.address-check'),confirmation=section.querySelector('[name=locationConfirmed]');
 function updateLink(){link.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address.value.trim()||cities[document.getElementById(cityId).value].places[0][0]);confirmation.checked=false}address.addEventListener('input',updateLink);updateLink();
 if(!window.L){section.querySelector('.pin-status').textContent=tr('地图未能加载，请刷新后重试。','Map failed to load. Refresh and try again.');form.addEventListener('submit',ev=>{ev.preventDefault();toast(tr('地图尚未加载，无法确认集合点。','Map unavailable; cannot confirm meeting point.'))},true);return}
 const picker=L.map(section.querySelector('.location-picker'),{scrollWheelZoom:true}).setView([cities[document.getElementById(cityId).value].places[0][1],cities[document.getElementById(cityId).value].places[0][2]],12);
 {const st=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(picker);const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Imagery © Esri, Maxar, Earthstar Geographics'});L.control.layers({'地图 / Map':st,'卫星 / Satellite':sat},null,{position:'topright',collapsed:false}).addTo(picker);}
 let marker=null;
 function pin(latlng){section.querySelector('[name=lat]').value=latlng.lat.toFixed(6);section.querySelector('[name=lng]').value=latlng.lng.toFixed(6);confirmation.checked=false;section.querySelector('.pin-status').textContent=tr('已标点：','Pin selected: ')+latlng.lat.toFixed(5)+', '+latlng.lng.toFixed(5);if(!marker){marker=L.marker(latlng,{draggable:true}).addTo(picker);marker.on('dragend',()=>pin(marker.getLatLng()))}else marker.setLatLng(latlng)}
 picker.on('click',ev=>pin(ev.latlng));

 // 地址联想:输入时下方给出澳洲境内的地址选项,点选后自动填入地址并在地图上标点
 const box=document.createElement('ul');box.className='addr-suggest';box.hidden=true;box.setAttribute('role','listbox');address.closest('label').after(box);
 let timer=null,ctl=null,lastQ='',verified=null;
 const hide=()=>{box.hidden=true;box.innerHTML=''};
 const AB={Victoria:'VIC','New South Wales':'NSW',Queensland:'QLD','South Australia':'SA','Western Australia':'WA',Tasmania:'TAS','Australian Capital Territory':'ACT','Northern Territory':'NT'};
 const fmt=p=>{const street=[p.housenumber,p.street].filter(Boolean).join(' ');const head=p.name&&p.name!==p.street?p.name:'';const area=p.district||p.locality||p.city||p.county||'';const tail=[AB[p.state]||p.state,p.postcode].filter(Boolean).join(' ');return [head,street,area,tail].filter(Boolean).join(', ')};
 async function search(q){
  if(ctl)ctl.abort();ctl=new AbortController();
  const c=cities[document.getElementById(cityId).value].places[0];
  try{
   const r=await fetch('https://photon.komoot.io/api/?lang=en&limit=8&bbox=112,-44,154,-10&lat='+c[1]+'&lon='+c[2]+'&q='+encodeURIComponent(q),{signal:ctl.signal});
   if(!r.ok)return hide();
   const rows=((await r.json()).features||[]).filter(f=>f.properties&&f.properties.countrycode==='AU');
   const seen=new Set(),items=[];
   rows.forEach(f=>{const text=fmt(f.properties);if(text&&!seen.has(text)){seen.add(text);items.push({text,p:f.properties,lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0]})}});
   if(!items.length){box.innerHTML='<li class="none">'+tr('没有找到匹配的地址，请继续补充，或直接在地图上点选。','No matching address. Keep typing or pin the point on the map.')+'</li>';box.hidden=false;return}
   box.innerHTML=items.map((it,i)=>'<li role="option" tabindex="0" data-i="'+i+'"></li>').join('')+'<li class="credit">'+tr('地址联想由 OpenStreetMap 提供','Address suggestions by OpenStreetMap')+'</li>';
   [...box.querySelectorAll('[data-i]')].forEach(li=>{const it=items[li.dataset.i];li.textContent=it.text;const pick=async()=>{address.value=it.text;lastQ=it.text;verified={text:it.text,lat:it.lat,lng:it.lng};hide();pin({lat:it.lat,lng:it.lng});picker.setView([it.lat,it.lng],16);updateLink();if(!it.p.postcode||!(it.p.street||it.p.name!==it.p.district)){try{const rv=await fetch('https://photon.komoot.io/reverse?lang=en&limit=5&radius=1&lat='+it.lat+'&lon='+it.lng).then(r=>r.json());const near=(rv.features||[]).map(f=>f.properties).find(q=>q.countrycode==='AU'&&q.postcode&&(q.street||q.type==='street'));if(near&&address.value===it.text){const text=fmt({...it.p,street:it.p.street||(near.type==='street'?near.name:near.street),postcode:it.p.postcode||near.postcode,district:it.p.district||near.district});address.value=text;lastQ=text;verified={text,lat:it.lat,lng:it.lng};updateLink()}}catch(e){}}};li.addEventListener('mousedown',e=>{e.preventDefault();pick()});li.addEventListener('keydown',e=>{if(e.key==='Enter')pick()})});
   box.hidden=false;
  }catch(e){if(e.name!=='AbortError')hide()}
 }
 address.setAttribute('autocomplete','off');
 address.addEventListener('input',()=>{if(verified&&address.value!==verified.text)verified=null;const q=address.value.trim();clearTimeout(timer);if(q.length<3||q===lastQ){hide();return}lastQ=q;timer=setTimeout(()=>search(q),350)});
 address.addEventListener('blur',()=>setTimeout(hide,150));
 address.addEventListener('keydown',e=>{if(e.key==='Escape')hide();if(e.key==='ArrowDown'){const f=box.querySelector('[data-i]');if(f){e.preventDefault();f.focus()}}});
 document.getElementById(cityId).addEventListener('change',()=>{const p=cities[document.getElementById(cityId).value].places[0];picker.setView([p[1],p[2]],12);if(marker){picker.removeLayer(marker);marker=null}section.querySelector('[name=lat]').value='';section.querySelector('[name=lng]').value='';section.querySelector('.pin-status').textContent=tr('尚未标点','No pin selected');updateLink()});
 form.addEventListener('submit',ev=>{
  const block=m=>{ev.preventDefault();ev.stopImmediatePropagation();toast(m);address.focus()};
  if(!verified||address.value!==verified.text)return block(tr('请输入地址后，从下方列表里选择一个真实地址。','Type the address and choose a real address from the list below.'));
  const la=parseFloat(section.querySelector('[name=lat]').value),lo=parseFloat(section.querySelector('[name=lng]').value);
  if(isFinite(la)&&isFinite(lo)){const R=6371000,rad=x=>x*Math.PI/180,dLa=rad(la-verified.lat),dLo=rad(lo-verified.lng),h=Math.sin(dLa/2)**2+Math.cos(rad(verified.lat))*Math.cos(rad(la))*Math.sin(dLo/2)**2,dist=2*R*Math.asin(Math.sqrt(h));if(dist>1000)return block(tr('地图标点离所选地址太远（超过 1 公里），请把图钉移到该地址的集合点。','The pin is more than 1 km from the selected address. Move the pin to the meeting point at that address.'))}
 },true);
 form.addEventListener('submit',ev=>{if(!section.querySelector('[name=lat]').value||!section.querySelector('[name=lng]').value){ev.preventDefault();ev.stopImmediatePropagation();toast(tr('请先在地图上标出集合点。','Please pin the meeting point first.'))}},true);
 const modal=document.getElementById('modal');modal.addEventListener('close',()=>picker.remove(),{once:true});requestAnimationFrame(()=>picker.invalidateSize());
}
