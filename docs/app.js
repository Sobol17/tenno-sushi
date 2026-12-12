const siteRoot = new URL('./', document.currentScript.src).pathname;
const dishes = TENNO.dishes;
const products = new Map(dishes.map(d=>[d.id,d]));
const addresses = Object.fromEntries(Object.entries(TENNO.pickup).map(([city, points]) => [city, points.map(p => p.address)]));
const shapes={history:'M4 10a8 8 0 1 1 1.7 7.4M3 5v5h5m4-3v5l3 2',heart:'M12 20 4.1 12a5.1 5.1 0 0 1 7.9-6.3A5.1 5.1 0 0 1 19.9 12Z',sliders:'M3 7h8m4 0h6M3 17h3m4 0h11M11 4v6M7 14v6',exit:'M10 4H5v16h5m-1-8h12m-5-5 5 5-5 5',prev:'m14 5-7 7 7 7',next:'m10 5 7 7-7 7',roll:'M3 11c0-2 2.8-3.5 6-3.5s6 1.5 6 3.5-2.8 3.5-6 3.5S3 13 3 11Zm0 0v5c0 2 2.8 3.5 6 3.5s6-1.5 6-3.5v-5M8 11h2M12 8l8-6M15 10l7-5',profile:'M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',home:'m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',catalog:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',tag:'M3 4v7l9 9a2 2 0 0 0 3 0l6-6a2 2 0 0 0 0-3l-9-8H4a1 1 0 0 0-1 1ZM7 7h.01',plus:'M12 5v14M5 12h14',minus:'M5 12h14',bag:'M4 8h16l1 13H3L4 8ZM8 9V7a4 4 0 018 0v2',pin:'M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 1114 0ZM14 10a2 2 0 11-4 0 2 2 0 014 0Z',chev:'m7 10 5 5 5-5',x:'m6 6 12 12M18 6 6 18'};
const icon=k=>'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon));
const $=s=>document.querySelector(s);
const money=n=>new Intl.NumberFormat('ru-RU').format(n)+' ₽';
function load(key,fallback){try{return JSON.parse(localStorage.getItem('tenno-v2-'+key))??fallback}catch{return fallback}}
function save(key,val){try{localStorage.setItem('tenno-v2-'+key,JSON.stringify(val))}catch{}}
let city=load('city','Иркутск');
if(!Object.hasOwn(addresses,city))city='Иркутск';
const cart={};
for(const [id,n] of Object.entries(load('cart',{})||{})){if(products.has(id)&&Number.isInteger(n)&&n>0)cart[id]=Math.min(n,99)}

let mode = 'delivery';
let panel = '';
function savedPoint(c){const n=load('point-'+c,0);return Number.isInteger(n)&&addresses[c][n]?n:0}
let currentPoint=savedPoint(city);
let deliveryAddress = String(load('address-'+city,''));
let lastRemoved = null;
const dialog = $('#modal');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let closing = false;
let opener = null;

const photo = d => siteRoot + 'img/' + d.id + '.webp';
const entries = () => Object.entries(cart);
const total = () => entries().reduce((sum, [id, n]) => sum + products.get(id).price * n, 0);
const amount = () => Object.values(cart).reduce((sum,n) => sum+n, 0);
const portions = new Intl.PluralRules('ru');
function portionText(n) {
  return n+' '+({one:'порция',few:'порции',many:'порций'}[portions.select(n)] || 'порции');
}

// The rightmost button stays mounted and stationary throughout the transition.
function counter(d) {
  const n = cart[d.id] || 0;
  return `<div class="counter" data-counter="${d.id}" data-filled="${n>0}">
    <button class="decrease" data-sub="${d.id}" aria-label="Убрать одну порцию — ${d.name}" ${n?'':'disabled'}>${icon('minus')}</button>
    <span class="counter-value" aria-hidden="true">${n}</span>
    <button class="increase" data-add="${d.id}" aria-label="Добавить порцию — ${d.name}" ${n>=99?'disabled':''}>${icon('plus')}</button>
  </div>`;
}
function syncCounters() {
  document.querySelectorAll('[data-counter]').forEach(node => {
    const n = cart[node.dataset.counter] || 0;
    node.dataset.filled = String(n>0);
    node.querySelector('.decrease').disabled = n === 0;
    node.querySelector('.increase').disabled = n >= 99;
    node.querySelector('.counter-value').textContent = n;
  });
}
function choosePoint(next) {
  currentPoint=Number(next)||0;
  save('point-'+city,currentPoint);
  renderService();
}
// The input keeps DOM focus while the active list option moves with the arrow keys.
function field(root,key,label,items,index,onSelect,searchable=false) {
  const box=document.createElement('div');box.className='pick-field';
  box.innerHTML='<label for="'+key+'">'+label+'</label><div class="pick-input"><input id="'+key+'" role="combobox" aria-expanded="false" aria-haspopup="listbox" aria-controls="'+key+'-list" autocomplete="off" '+(searchable?'aria-autocomplete="list"':'readonly')+'><button type="button" class="pick-arrow" tabindex="-1" aria-label="Раскрыть список">'+icon('chev')+'</button></div><div class="options" id="'+key+'-list" role="listbox" aria-label="'+label+'" hidden></div>';
  root.append(box);const input=box.querySelector('input'),list=box.querySelector('[role=listbox]');
  input.value=items[index];let ids=[],pos=-1;
  function paint(){
    [...list.children].forEach((el,i)=>{el.classList.toggle('highlight',i===pos);el.setAttribute('aria-selected',String(ids[i]===index))});
    if(pos>=0){input.setAttribute('aria-activedescendant',key+'-o'+ids[pos]);list.children[pos]?.scrollIntoView({block:'nearest',behavior:'instant'})}else input.removeAttribute('aria-activedescendant');
  }
  function open(filter=''){
    ids=items.map((_,i)=>i).filter(i=>items[i].toLocaleLowerCase('ru').includes(filter.trim().toLocaleLowerCase('ru')));
    pos=filter?(ids.length?0:-1):ids.indexOf(index);
    list.replaceChildren();ids.forEach(i=>{const el=document.createElement('div');el.setAttribute('role','option');el.id=key+'-o'+i;el.dataset.option=i;el.textContent=items[i];list.append(el)});
    if(!ids.length){list.textContent='Адрес не найден'}
    list.hidden=false;input.setAttribute('aria-expanded','true');box.classList.add('opened');paint();
  }
  function close(){list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');input.value=items[index];box.classList.remove('opened')}
  function select(i){close();index=i;input.value=items[i];onSelect(i);document.getElementById(key)?.focus({preventScroll:true})}
  input.addEventListener('click',()=>{if(list.hidden){open();if(searchable)input.select()}else if(!searchable)close()});
  box.querySelector('button').addEventListener('mousedown',e=>e.preventDefault());
  box.querySelector('button').addEventListener('click',()=>{input.focus({preventScroll:true});if(list.hidden){open();if(searchable)input.select()}else close()});
  input.addEventListener('input',()=>open(input.value));
  input.addEventListener('keydown',e=>{
    if(e.key==='Escape'){if(!list.hidden){e.preventDefault();e.stopPropagation();close()}return}
    if(e.key==='Tab'){close();return}
    if(e.key==='Enter'||(e.key===' '&&!searchable)){e.preventDefault();if(list.hidden)open();else if(pos>=0)select(ids[pos]);return}
    if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
      if(searchable && list.hidden && ['Home','End'].includes(e.key))return;
      e.preventDefault();if(list.hidden){open();return}if(!ids.length)return;
      pos=e.key==='Home'?0:e.key==='End'?ids.length-1:Math.max(0,Math.min(ids.length-1,pos+(e.key==='ArrowDown'?1:-1)));paint();
    }
  });
  input.addEventListener('blur',close);list.addEventListener('mousedown',e=>e.preventDefault());
  list.addEventListener('click',e=>{const opt=e.target.closest('[data-option]');if(opt)select(Number(opt.dataset.option))});
}
let draftCity=city,draftPoint=currentPoint;
function buildFields(profile){
  const root=$(profile?'#profile-fields':'#pickup-fields');if(!root)return;
  root.replaceChildren();
  const c=profile?draftCity:city,p=profile?draftPoint:currentPoint,cities=Object.keys(addresses);
  field(root,profile?'pref-city':'pickup-city','Город',cities,cities.indexOf(c),i=>{
    if(profile){draftCity=cities[i];draftPoint=savedPoint(draftCity);if($('#guest-address'))$('#guest-address').value=String(load('address-'+draftCity,''));buildFields(true)}
    else changeCity(cities[i]);
  });
  field(root,profile?'pref-point':'pickup-point','Точка самовывоза',addresses[c],p,i=>{
    if(profile){draftPoint=i;buildFields(true)}else choosePoint(i)
  },true);
}
let currentMap='';
function renderService() {
  $('#current-city').textContent=city;
  document.querySelectorAll('[data-service]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.service===mode)));
  const ship=$('#service-delivery');if(!ship)return;
  const pickup=mode==='pickup';
  ship.hidden=pickup;$('#service-pickup').hidden=!pickup;
  if(pickup){buildFields(false);const p=TENNO.pickup[city][currentPoint];$('#pickup-hours').textContent=p.hoursConflict?'Часы работы уточните по телефону +7 (3952) 43-41-80.':'Ежедневно с '+p.hours.replace('–',' до ')}
  const link=$('#map-external');link.href=pickup?TENNO.pickupMap:TENNO.deliveryMap;
  const img=$('#map-overview');img.src=pickup?siteRoot + 'img/pickup.svg':siteRoot + 'img/zones.svg';img.alt=pickup?'Точки самовывоза в Иркутске и Шелехове':'Зоны доставки Tenno';
  if(currentMap!==mode){document.querySelector('.map-stage iframe')?.remove();$('#open-map').hidden=false;currentMap=mode}
}
function updateZone(input){
  const fold=s=>s.trim().toLocaleLowerCase('ru').replace(/ё/g,'е');
  const term=fold(input.value);
  const zone=TENNO.zones.find(z=>fold(z.name)===term);
  const result=$('#zone-result');
  if(zone){
    result.textContent='Бесплатно от '+money(zone.freeFrom)+'. '+(zone.fee===null?'Ниже этой суммы уточните стоимость у оператора.':'При меньшей сумме доставка '+money(zone.fee)+'.');
    result.classList.add('matched');return;
  }
  result.classList.remove('matched');
  const matches=term && TENNO.zones.filter(z=>fold(z.name).includes(term));
  result.textContent=!term?'Выберите зону, чтобы увидеть условия.':matches.length?'Выберите название из подсказок.':'Зона не найдена. Проверьте адрес на карте Tenno.';
}
function show(name,title,content,{drawer=false}={}) {
  if(closing)return;
  const changed=panel!==name;
  panel=name;
  dialog.classList.toggle('drawer',drawer);
  $('#modal-title').textContent=title;
  $('#modal-body').innerHTML=content;
  if(!dialog.open){
    opener=document.activeElement;
    document.documentElement.classList.add('modal-open');
    dialog.showModal();
  }else if(changed){$('#modal-title').focus({preventScroll:true})}
}
async function closePanel(after) {
  if(closing || !dialog.open)return;
  closing=true;
  dialog.classList.add('leaving');
  if(!reducedMotion.matches) {
    await Promise.race([Promise.allSettled(dialog.getAnimations().map(anim=>anim.finished)),new Promise(done=>setTimeout(done,360))]);
  }
  dialog.close();
  dialog.classList.remove('leaving','drawer');
  document.documentElement.classList.remove('modal-open');
  panel='';
  closing=false;
  opener?.focus({preventScroll:true});
  if(after)after();
}
function showDish(id) {
  const d=products.get(id);
  show(id,d.name,`<img class="modphoto" alt="" src="${photo(d)}"><p class="modalcopy">${d.details}</p><p class="dish-variant">${[d.variant,d.condition].filter(Boolean).join(" · ")}</p><a class="under" href="${siteRoot}menu/${d.id}.html">Страница блюда</a>
  <div class="dish-bottom"><div><strong>${money(d.price)}</strong><small>${d.weight}</small></div>${counter(d)}</div>`);
}
function cartRow(d,n) {
  return `<article class="bag-row" data-row="${d.id}"><img class="thumb" alt="" src="${photo(d)}">
    <div class="row-main"><h3>${d.name}</h3><small>${d.weight} · ${money(d.price)} за порцию</small>
    <div class="row-actions">${counter(d)}<strong class="row-sum">${money(d.price*n)}</strong></div></div>
    <button class="remove" data-remove="${d.id}" aria-label="Удалить из корзины — ${d.name}">${icon('x')}</button></article>`;
}
function undoMarkup() {
  return lastRemoved ? '<div class="undo"><span>Удалено · '+products.get(lastRemoved.id).name+'</span><button data-action="undo">Вернуть</button></div>' : '';
}
function showCart() {
  if(!amount()){
    show('cart','Корзина',`<div class="bag-empty"><div class="empty-icon">${icon('bag')}</div><h3>Корзина пока пуста</h3><p>Добавьте роллы или набор с помощью плюса на фотографии.</p><button class="btn red" data-action="menu">Выбрать блюда</button></div>${undoMarkup()}`,{drawer:true});
    return;
  }
  show('cart','Корзина',`<div class="bag-scroll"><div class="bag-label"><span data-portions>${portionText(amount())}</span></div>
    <div class="bag-items">${entries().map(([id,n])=>cartRow(products.get(id),n)).join('')}</div>${undoMarkup()}<button class="under save-set" data-member="save">${favorite().length?'Обновить мой набор из корзины':'Сохранить как мой набор'}</button></div>
    <div class="bag-bottom"><div class="total"><span>Сумма блюд</span><strong data-total>${money(total())}</strong></div>
    <button class="btn red full" data-action="checkout">К оформлению</button></div>`,{drawer:true});
}
function showCheckout() {
  const selection=Object.keys(addresses).map(c=>`<option ${c===city?'selected':''}>${c}</option>`).join('');
  const points=addresses[city].map((p,i)=>`<option value="${i}" ${i===currentPoint?'selected':''}>${p}</option>`).join('');
  show('checkout','Оформление',`<div class="bag-scroll checkout"><button class="under" data-action="cart">Вернуться в корзину</button>
    <form id="order-options"><h3>Как получить заказ?</h3>
    <div class="switch" role="group" aria-label="Способ получения заказа"><button type="button" aria-pressed="${mode==='delivery'}" data-cart-mode="delivery">Доставка</button><button type="button" aria-pressed="${mode==='pickup'}" data-cart-mode="pickup">Самовывоз</button></div>
    <label>Город<select id="order-city">${selection}</select></label>
    ${mode==='delivery'?'<label>Адрес доставки<input id="order-address" required maxlength="250" placeholder="Улица, дом, квартира" autocomplete="street-address"></label>':'<label>Точка самовывоза<select id="order-point">'+points+'</select></label>'}
    </form><p class="modalfoot">Подготовьте список блюд для оператора. Стоимость доставки и скидки уточнят при звонке.</p></div>
    <div class="bag-bottom"><div class="total"><span>Сумма блюд</span><strong>${money(total())}</strong></div><button class="btn red full" type="submit" form="order-options">Подготовить заказ</button></div>`,{drawer:true});
  if($('#order-address'))$('#order-address').value=deliveryAddress;
}
function orderText() {
  const lines=entries().map(([id,n])=>products.get(id).name+' × '+n+' — '+money(products.get(id).price*n));
  return [...lines,'Сумма блюд: '+money(total()),(mode==='delivery'?'Доставка':'Самовывоз')+': '+city+', '+(mode==='delivery'?deliveryAddress:addresses[city][currentPoint])].join('\n');
}
function prepareOrder() {
  storePrepared();
  show('review','Ваш заказ',`<div class="bag-scroll checkout"><button class="under" data-action="checkout">Изменить получение</button><h3>Список для оператора</h3>
    <p class="modalcopy">Скопируйте список или позвоните в Tenno Sushi, чтобы передать заказ.</p><pre id="order-text"></pre>
    <button class="btn soft" data-action="copy">Скопировать список</button><p id="copy-status" role="status"></p></div>
    <div class="bag-bottom"><a class="btn red full" href="tel:+73952434180">Позвонить в Tenno</a></div>`,{drawer:true});
  $('#order-text').textContent=orderText();
}
function refreshCount() {
  const n=amount();
  $('#count').textContent=n>99?'99+':n;
  $('#count').hidden=n===0;
  $('.dock-cart').setAttribute('aria-label','Корзина, '+portionText(n));
  $('#head-count').hidden=n===0;$('#head-count').textContent=n>99?'99+':n;$('.head-cart').setAttribute('aria-label','Корзина, '+portionText(n));
  const hero=$('.herobottom button');
  if(!hero)return;
  hero.lastElementChild.textContent=cart.dragon?'В корзине · '+cart.dragon:'В корзину';
  if(cart.dragon){hero.dataset.action='cart';delete hero.dataset.add}
  else {hero.dataset.add='dragon';delete hero.dataset.action}
}
function setQuantity(id,value) {
  if(!products.has(id))return;
  const previous=cart[id]||0;
  const next=Math.max(0,Math.min(99,value));
  if(!next){delete cart[id];lastRemoved=panel==='cart'?{id,n:previous}:null}
  else{cart[id]=next;lastRemoved=null}
  save('cart',cart);
  refreshCount();syncCounters();renderMember();
  if(panel==='cart'){
    const saveButton=dialog.querySelector('.save-set');if(saveButton){saveButton.disabled=false;saveButton.textContent=favorite().length?'Обновить мой набор из корзины':'Сохранить как мой набор'}
    const row=dialog.querySelector('[data-row="'+id+'"]');
    if(next && row){
      row.querySelector('.row-sum').textContent=money(products.get(id).price*next);
      dialog.querySelector('[data-portions]').textContent=portionText(amount());
      dialog.querySelector('[data-total]').textContent=money(total());
      dialog.querySelector('.undo')?.remove();
    }else{
      showCart();
      (dialog.querySelector('[data-action="undo"]')||dialog.querySelector('.increase')||dialog.querySelector('.square'))?.focus({preventScroll:true});
    }
  }
  $('#status').textContent=products.get(id).name+' в корзине: '+next;
}
function changeCity(nextCity) {
  if(!Object.hasOwn(addresses,nextCity))return;
  city=nextCity;save('city',city);currentPoint=savedPoint(city);deliveryAddress=String(load('address-'+city,''));renderService();renderMember();
}
function goToMenu() {
  closePanel(()=>{if(!$('#menu')){location.assign(siteRoot + '#menu');return}$('#menu').scrollIntoView();$('#menu [data-jump]').focus({preventScroll:true})});
}
async function copyOrder() {
  try {
    await navigator.clipboard.writeText(orderText());
    $('#copy-status').textContent='Список скопирован';
  }catch{
    const range=document.createRange();range.selectNodeContents($('#order-text'));
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    $('#copy-status').textContent='Список выделен. Выберите «Копировать».';
  }
}
document.addEventListener('click',e=>{
  const dishLink=e.target.closest('a[data-product]');
  if(dishLink && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey){e.preventDefault();showDish(dishLink.dataset.product);return}
  const button=e.target.closest('button');
  if(!button||closing)return;
  const {add,sub,remove,product,filter,action,service,place,cartMode}=button.dataset;
  if(add||sub){
    const id=add||sub;
    const owner=button.closest('[data-counter]');
    setQuantity(id,(cart[id]||0)+(add?1:-1));
    if(button.disabled && owner?.isConnected)owner.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    return;
  }
  if(remove){setQuantity(remove,0);return}
  if(product){showDish(product);return}
  if(service){mode=service;renderService();return}
  if(place){changeCity(place);closePanel();return}
  if(cartMode){mode=cartMode;renderService();showCheckout();dialog.querySelector('[data-cart-mode="'+mode+'"]').focus({preventScroll:true});return}
  switch(action){
    case 'account-access':
      if(load('local-entry',false)){location.assign(siteRoot + 'profile.html');break}
      show('local-entry','Войти в профиль','<p class="modalcopy">Это гостевой профиль. Ваши наборы и настройки сохраняются в этом браузере.</p><button class="btn red full" data-action="enter-guest">Продолжить как гость</button>');break;
    case 'enter-guest':save('local-entry',true);location.assign(siteRoot + 'profile.html');break;
    case 'city':show('city','Выберите город',Object.keys(addresses).map(c=>'<button class="choice" data-place="'+c+'" aria-pressed="'+(c===city)+'">'+c+'</button>').join(''));break;
    case 'cart':lastRemoved=null;showCart();break;
    case 'close':closePanel();break;
    case 'menu':goToMenu();break;
    case 'checkout':showCheckout();break;
    case 'copy':copyOrder();break;
    case 'undo':if(lastRemoved)setQuantity(lastRemoved.id,lastRemoved.n);break;
    case 'gift':show('gift','Цезарь Тори в подарок','<p class="modalcopy">При заказе от 2 500 ₽ оператор добавит ролл «Цезарь Тори». Предложение действует отдельно от других скидок и промокодов.</p><a class="under" href="https://www.tenno-sushi.ru/shares" target="_blank" rel="noopener">Акции на сайте Tenno</a>');break;
    case 'pickup':mode='pickup';renderService();$('#locations').scrollIntoView();$('#point').focus({preventScroll:true});break;
  }
});
document.addEventListener('change',e=>{
  if(e.target.id==='order-city'){changeCity(e.target.value);showCheckout();$('#order-city').focus();return}
  if(['point','order-point'].includes(e.target.id)){
    choosePoint(e.target.value);
    if(e.target.id==='point')$('#point').focus({preventScroll:true});
  }
});
document.addEventListener('input',e=>{if(e.target.id==='zone-name')updateZone(e.target);if(e.target.id==='order-address')deliveryAddress=e.target.value});
document.addEventListener('submit',e=>{
  if(e.target.id!=='order-options')return;
  e.preventDefault();
  if(mode==='delivery'&&!deliveryAddress.trim()){
    $('#order-address').value='';$('#order-address').reportValidity();return;
  }
  prepareOrder();
});
dialog.addEventListener('cancel',e=>{e.preventDefault();closePanel()});
dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel();
});
const rail=$('.rail-scroll'),sections=[...document.querySelectorAll('.menu-group')];
let scrollFrame=0,activeCategory='';
function markSection(){
  scrollFrame=0;headerState();if(!rail)return;
  const offset=Math.max($('.menu-rail').offsetHeight+18,parseFloat(getComputedStyle(sections[0]).scrollMarginTop)+parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop))+3;
  let active=sections[0]?.id;
  for(const s of sections){if(s.getBoundingClientRect().top<=offset)active=s.id;else break}
  if(activeCategory===active)return;activeCategory=active;
  for(const a of rail.querySelectorAll('a')){
    if(a.dataset.jump===active){
      a.setAttribute('aria-current','location');
      const b=a.getBoundingClientRect(),r=rail.getBoundingClientRect();
      if(b.left<r.left+5||b.right>r.right-5)rail.scrollTo({left:rail.scrollLeft+b.left-r.left-(rail.clientWidth-b.width)/2,behavior:reducedMotion.matches?'instant':'smooth'});
    }else a.removeAttribute('aria-current')
  }
}
function queueSection(){if(!scrollFrame)scrollFrame=requestAnimationFrame(markSection)}
window.addEventListener('scroll',queueSection,{passive:true});window.addEventListener('resize',queueSection);
const cur=document.body.dataset.page==='profile'?'profile':['home','menu'].includes(document.body.dataset.page)?'menu':null;
if(cur)document.querySelector('[data-dest="'+cur+'"]').setAttribute('aria-current','page');
$('#open-map')?.addEventListener('click',()=>{
  const f=document.createElement('iframe');f.title=mode==='pickup'?'Карта точек самовывоза Tenno':'Интерактивная карта зон доставки Tenno';
  f.src=mode==='pickup'?TENNO.pickupWidget:TENNO.deliveryWidget;f.referrerPolicy='strict-origin-when-cross-origin';$('.map-stage').append(f);$('#open-map').hidden=true;f.focus();
});
function validItems(list){
  return Array.isArray(list)?list.filter(x=>Array.isArray(x)&&products.has(x[0])&&Number.isInteger(x[1])&&x[1]>0&&x[1]<=99):[];
}
function favorite(){return validItems(load('favorite',[]))}
function historyLists(){const v=load('lists',[]);return Array.isArray(v)?v.filter(x=>x&&Number.isFinite(x.time)&&validItems(x.items).length).slice(0,8):[]}
function storePrepared(){
  const list=entries(),key=JSON.stringify(list);
  save('lists',[{time:Date.now(),items:list},...historyLists().filter(x=>JSON.stringify(x.items)!==key)].slice(0,8));renderMember()
}
function restoreSet(list){
  for(const [id,n] of validItems(list))cart[id]=Math.min(99,(cart[id]||0)+n);
  save('cart',cart);lastRemoved=null;refreshCount();syncCounters();showCart()
}
function renderMember(){
  if(!$('#member-title'))return;
  const name=String(load('guest','')).trim(),fav=favorite(),records=historyLists();
  $('#account-name').textContent=name||'Гость Tenno';
  $('#pickup-offer').textContent=city+', '+addresses[city][currentPoint]+'. Скидка действует на блюда вне акций.';
  $('#gift-offer').textContent=total()>=2500?'Сумма блюд в корзине достигла 2 500 ₽. Итог для акции считают после скидок.':total()?'До порога 2 500 ₽ ещё '+money(2500-total())+' без учёта скидок.':'Цезарь тори при заказе от 2 500 ₽ после скидок.';
  $('#set-summary').textContent=fav.length?fav.map(([id,n])=>products.get(id).name+(n>1?' × '+n:'')).join(', '):'Сохраните любимые блюда вместе, чтобы в следующий раз добавить их в корзину одним нажатием.';
  $('#set-actions').innerHTML=fav.length?'<button class="btn ivory" data-member="repeat">Добавить набор в корзину</button><button class="set-extra" data-member="forget">Убрать из профиля</button>':amount()?'<button class="btn ivory" data-member="save">Сохранить текущую корзину</button>':'<a class="btn ivory" href="' + siteRoot + '#menu">Собрать набор</a>';
  const list=$('#member-history');list.replaceChildren();
  if(!records.length){list.innerHTML='<p>Здесь появятся списки блюд, которые вы подготовили для оператора. Любой из них можно собрать снова.</p><a class="under" href="' + siteRoot + '#menu">Посмотреть меню</a>';return}
  for(const [i,rec] of records.entries()){
    const safe=validItems(rec.items),el=document.createElement('div');el.className='history-row';
    const day=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long'}).format(new Date(rec.time));
    el.innerHTML='<div><b>'+day+'</b><p></p></div><button class="under" data-repeat="'+i+'">Добавить в корзину</button>';
    el.querySelector('p').textContent=safe.map(([id,n])=>products.get(id).name+' × '+n).join(', ');list.append(el)
  }
  const hint=document.createElement('small');hint.textContent='Подготовленные списки для оператора';list.append(hint)
}
function switchMemberSection(key,focus=false){
  const nav=$('#account-links');if(!nav)return;
  const links=[...nav.querySelectorAll('a[data-section]')];const selected=links.find(a=>a.dataset.section===key)||links[0];
  const visible=selected.dataset.section;
  for(const a of links){if(a===selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
  for(const pane of document.querySelectorAll('[data-pane]'))pane.hidden=pane.dataset.pane!==visible;
  $('#side-current').textContent=selected.textContent;$('.side-toggle').setAttribute('aria-expanded','false');
  if(visible==='settings'){draftCity=city;draftPoint=currentPoint;buildFields(true);$('#guest-address').value=String(load('address-'+city,''))}
  if(visible==='personal')$('#guest-name').value=String(load('guest',''));
  if(focus)document.querySelector('[data-pane="'+visible+'"] h2').focus({preventScroll:true})
}
if($('#account-links')){
  switchMemberSection(location.hash.slice(1));
  window.addEventListener('popstate',()=>switchMemberSection(location.hash.slice(1)));
  window.addEventListener('hashchange',()=>switchMemberSection(location.hash.slice(1)));
  $('.side-toggle').addEventListener('click',e=>{const b=e.currentTarget;b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'))});
  document.addEventListener('click',e=>{const a=e.target.closest('a[data-section]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();if(a.hash!==location.hash)history.pushState(null,'',a.hash);switchMemberSection(a.dataset.section,true)});
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-member],[data-repeat]');if(!b||closing)return;
  if(b.hasAttribute('data-repeat')){const rec=historyLists()[Number(b.dataset.repeat)];if(rec)restoreSet(rec.items);return}
  switch(b.dataset.member){
    case 'exit':show('leave-profile','Выйти из профиля?','<p>Имя, сохранённые адреса, набор и история будут удалены с этого устройства. Блюда останутся в корзине.</p><div class="exit-actions"><button class="btn soft" data-action="close">Остаться</button><button class="btn red" data-member="confirm-exit">Выйти и очистить профиль</button></div>');break;
    case 'confirm-exit':
      for(const key of ['guest','favorite','lists','city','local-entry',...Object.keys(addresses).flatMap(c=>['address-'+c,'point-'+c])]){try{localStorage.removeItem('tenno-v2-'+key)}catch{}}
      location.assign(siteRoot);break;
    case 'repeat':if(favorite().length)restoreSet(favorite());break;
    case 'forget':save('favorite',[]);renderMember();$('#status').textContent='Набор убран из профиля';break;
    case 'save':if(amount()){save('favorite',entries());renderMember();if(panel==='cart'){b.textContent='Набор сохранён в профиле';b.disabled=true}$('#status').textContent='Мой набор сохранён'}break;
  }
});
document.addEventListener('submit',e=>{
  if(!['personal-form','delivery-prefs'].includes(e.target.id))return;e.preventDefault();
  if(e.target.id==='personal-form'){save('guest',$('#guest-name').value.trim());renderMember()}
  else{save('address-'+draftCity,$('#guest-address').value.trim());changeCity(draftCity);choosePoint(draftPoint);renderMember()}
  e.target.querySelector('.form-status').textContent='Изменения сохранены';

});
renderMember();

const root=document.documentElement;
let pastY=Math.max(0,window.scrollY),travel=0,sign=0;
function headerState(){
  const y=Math.max(0,window.scrollY),delta=y-pastY;
  root.classList.toggle('page-scrolled',y>3);
  if(!dialog.open&&delta){
    const d=Math.sign(delta);if(d!==sign){sign=d;travel=0}travel+=Math.abs(delta);
    if(y<16||(sign<0&&travel>7))root.classList.remove('head-away');
    else if(y>82&&sign>0&&travel>11&&!($('.site-head').contains(document.activeElement)&&root.classList.contains('keyboard')))root.classList.add('head-away');
  }
  pastY=y
}
$('.site-head').addEventListener('focusin',()=>{if(root.classList.contains('keyboard'))root.classList.remove('head-away')});
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#"]');if(!a||!rail||!a.hash||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const dest=document.getElementById(a.hash.slice(1));if(!dest?.classList.contains('menu-group'))return;
  e.preventDefault();const dy=dest.getBoundingClientRect().top,up=dy<$('.menu-rail').offsetHeight+($('.site-head').offsetHeight)+12;
  const y=window.scrollY+dy-$('.menu-rail').offsetHeight-12-(up?$('.site-head').offsetHeight:0);
  if(location.hash!==a.hash)history.pushState(null,'',a.hash);
  window.scrollTo({top:y,behavior:reducedMotion.matches?'instant':'smooth'});
});
const campaign=$('.campaign');
if(campaign){
  let index=0,start=null;const slides=[...campaign.querySelectorAll('[data-slide]')],dots=[...campaign.querySelectorAll('[data-index]')];
  function move(to){to=(to+slides.length)%slides.length;if(to===index)return;
    const wasFocused=slides[index].contains(document.activeElement);
    if(wasFocused)dots[to].focus({preventScroll:true});
    index=to;campaign.dataset.theme=String(index);
    slides.forEach((s,i)=>{s.classList.toggle('active',i===index);s.inert=i!==index;s.setAttribute('aria-hidden',String(i!==index))});
    dots.forEach((d,i)=>{if(i===index)d.setAttribute('aria-current','true');else d.removeAttribute('aria-current')});
    $('#slide-status').textContent=dots[index].getAttribute('aria-label')+', '+(index+1)+' из '+slides.length
  }
  campaign.addEventListener('click',e=>{const b=e.target.closest('[data-index],[data-step]');if(b)move(b.hasAttribute('data-index')?Number(b.dataset.index):index+Number(b.dataset.step))});
  campaign.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(index+(e.key==='ArrowRight'?1:-1));if(e.target.hasAttribute('data-index'))dots[index].focus({preventScroll:true})}});
  campaign.addEventListener('touchstart',e=>{start=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true});
  campaign.addEventListener('touchend',e=>{if(!start)return;const x=e.changedTouches[0].clientX-start[0],y=e.changedTouches[0].clientY-start[1];start=null;if(Math.abs(x)>46&&Math.abs(x)>Math.abs(y)*1.5)move(index+(x<0?1:-1))},{passive:true});
  campaign.addEventListener('touchcancel',()=>start=null)
}

document.addEventListener('keydown',()=>document.documentElement.classList.add('keyboard'));
document.addEventListener('pointerdown',()=>document.documentElement.classList.remove('keyboard'),{passive:true});
document.querySelectorAll('[data-control]').forEach(n=>{n.outerHTML=counter(products.get(n.dataset.control))});
refreshCount();renderService();markSection();

function updateAccountButton(){
  const button=$('.head-profile'),entered=load('local-entry',false);
  button.textContent=entered?'Профиль':'Войти';
  if(entered)button.removeAttribute('aria-haspopup');else button.setAttribute('aria-haspopup','dialog')
}
updateAccountButton();window.addEventListener('pageshow',updateAccountButton);
