"""Generate crawlable pages from the restaurant's menu and delivery snapshot."""
import html
import re
import json
import math
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs"
menu = json.loads((ROOT / "data/menu.json").read_text())
delivery = json.loads((ROOT / "data/delivery.json").read_text())
groups = dict(sets="Наборы", rolls="Роллы", sushi="Суши", pizza="Пицца", wok="WOK", hots="Горячее", desserts="Десерты")
zones = sorted(delivery["zones"], key=lambda z: z["name"].casefold())
official = delivery["sources"]
maplink = official["deliveryMap"].replace("map-widget/v1/", "maps/").replace("source=constructor","source=constructorLink")
origin = (ROOT / 'site-url.txt').read_text().strip().rstrip('/')

def write_page(dest, markup):
    # Keep links under the project prefix, including on nested dish pages.
    prefix = '../' * len(dest.parent.relative_to(OUT).parts) or './'
    markup = re.sub(r'(href="|src="|srcset="|;url=)/(?!/)', lambda m: m[1]+prefix, markup)
    if not origin:
        markup = re.sub(r'<link rel="canonical"[^>]+>|<meta property="og:image"[^>]+>', '', markup)
    dest.write_text(markup)

pages = []
esc = html.escape
def rub(v):
    return f'{v:,}'.replace(',', ' ') + ' ₽'
def link(url, name, cls=''):
    return f'<a class="{cls}" href="{esc(url)}">{esc(name)}</a>'
def catpath(group):
    return '/#'+group
def itempath(d):
    return '/menu/'+d['id']+'.html'
def card(d):
    price= ' · '.join(filter(None,[d['weight'],d.get('variant')]))
    return f'''<article class="product"><div class="photo-frame"><a class="photo" href="{itempath(d)}" data-product="{d['id']}" aria-label="Состав блюда — {esc(d['name'])}"><img loading="lazy" src="/img/{d['id']}.webp" alt=""></a>
    <div data-control="{d['id']}"></div></div><div class="product-meta"><strong>{rub(d['price'])}</strong><span>{esc(price)}</span></div>
    <h3>{link(itempath(d),d['name'])}</h3><p>{esc(d.get('condition') or d['short'])}</p></article>'''
def cardgrid(items):
    return '<div class="grid">' + ''.join(card(d) for d in items)+'</div>'
def catnav(active=None):
    return '<nav class="filters" aria-label="Категории блюд">' + ''.join(f'<a href="{url}" '+('aria-current="page"' if key==active else '')+'>'+name+'</a>' for key,name,url in [('all','Все блюда','/catalog.html')]+[(g,n,catpath(g)) for g,n in groups.items()])+'</nav>'
def brand():
    return '<a class="brand" href="/" aria-label="Tenno Sushi, главная"><picture><source media="(max-width:700px)" srcset="/img/small-logo-2026.png"><img alt="Tenno Sushi" src="/img/logo-2026.png" width="326" height="86"></picture></a>'
def footcol(name,links):
    return '<div class="footcol"><h2>'+name+'</h2>'+''.join(link(url,label) for url,label in links)+'</div>'
footer='<footer><div class="wrap footmain"><div class="footbrand">'+brand()+'<p>Суши и роллы в Иркутске<br>и Шелехове</p>'+link('tel:+73952434180','+7 (3952) 43-41-80','phone')+'</div>'+footcol('Меню',[('/#menu','Все блюда'),(catpath('sets'),'Наборы'),(catpath('rolls'),'Роллы'),('/#offers','Акции')])+footcol('Покупателям',[('/delivery.html','Зоны доставки'),('/pickup.html','Точки самовывоза'),('/payment.html','Оплата и возврат'),('/faq.html','Частые вопросы')])+footcol('Tenno Sushi',[('/contacts.html','Контакты и реквизиты'),(official['quality'],'Оценка качества'),(official['telegram'],'Telegram'),(official['vk'],'ВКонтакте')])+'</div><div class="wrap footbase"><span>Tenno Sushi · Концепт сайта</span>'+link(official['policy'],'Политика ресторана')+link(official['official'],'Официальный сайт')+'</div></footer>'
dock=(ROOT/'tools/dock.html').read_text()
def nav_icon(key):
    shapes={
        'pin':'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.25"/>',
        'person':'<circle cx="12" cy="7.5" r="3.5"/><path d="M4.6 20c.45-4 3.35-6.1 7.4-6.1s6.95 2.1 7.4 6.1"/>',
        'basket':'<path d="m6.8 9 4.1-5.2M17.2 9l-4.1-5.2M2.8 9h18.4M4.1 9.2l1.8 9.15a1.8 1.8 0 0 0 1.77 1.45h8.66a1.8 1.8 0 0 0 1.77-1.45l1.8-9.15M9.5 12.35l.4 4.1m4.6-4.1-.4 4.1"/>'
    }
    return '<svg class="nav-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+shapes[key]+'</svg>'
def page(path,title,description,content,active,crumb=None):
    canonical=origin+path
    area='<nav class="crumb" aria-label="Хлебные крошки">'+link('/','Главная')+'<span>/</span>'+crumb+'</nav>' if crumb else ''
    og_photo = path.split('/')[-1][:-5] if path.startswith('/menu/') else 'dragon'
    head=f'''<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#202c51"><title>{esc(title)}</title><meta name="description" content="{esc(description)}"><link rel="canonical" href="{canonical}"><meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(description)}"><meta property="og:type" content="website"><meta property="og:image" content="{origin}/img/{og_photo}.webp"><link rel="icon" href="/img/favicon-48x48.png"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/brand.css"><script defer src="/content.js"></script><script defer src="/app.js"></script></head>'''
    if active=='profile': head=head.replace('</head>','<meta name="robots" content="noindex"></head>')
    location='<button class="city plain" data-action="city" aria-haspopup="dialog"><span class="sr">Выбрать город — </span>'+nav_icon('pin')+'<span id="current-city">Иркутск</span><svg class="city-arrow" aria-hidden="true" focusable="false" width="12" height="12" viewBox="0 0 12 12"><path d="m2 4.5 4 3.2 4-3.2" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>'
    bag='<svg class="order-bag" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="M5.2 4.2h13.6c.8 0 1.4.6 1.5 1.4l1.1 13.1a2.6 2.6 0 0 1-2.6 2.8H5.2a2.6 2.6 0 0 1-2.6-2.8L3.7 5.6c.1-.8.7-1.4 1.5-1.4Zm2.7 1.5v2.1a4.1 4.1 0 0 0 8.2 0V5.7h-1.8v2.1a2.3 2.3 0 0 1-4.6 0V5.7Z" clip-rule="evenodd"/></svg>'
    cart_button='<button class="head-cart" data-action="cart" aria-haspopup="dialog">'+bag+'<span>Корзина</span><span id="head-count" aria-hidden="true" hidden></span></button>'
    profile_link='<button class="head-profile" data-action="account-access" aria-haspopup="dialog">Войти</button>'
    header='<header class="site-head"><div class="wrap head-inner">'+brand()+location+'<div class="desktop-actions">'+cart_button+profile_link+'</div></div></header>'

    s=head+f'<body id="top" data-page="{active}"><a class="skip" href="#main">К содержанию</a>'+header+'<main class="wrap" id="main">'+area+content+'</main>'+footer+dock
    dest=OUT/ ('index.html' if path=='/' else path[1:])
    dest.parent.mkdir(parents=True,exist_ok=True)
    write_page(dest, s)
    pages.append(path)
def zones_lookup():
    return '<div class="zone-picker"><label for="zone-name">Район, микрорайон или посёлок</label><input id="zone-name" list="zone-names" placeholder="Например, Бульвар Постышева" autocomplete="off"><datalist id="zone-names">'+''.join('<option value="'+esc(z['name'])+'"></option>' for z in zones)+'</datalist><div class="zone-result" id="zone-result" aria-live="polite">Выберите зону, чтобы увидеть условия.</div></div>'
def zone_map():
    # Project the operator's published polygons into a responsive overview.
    pts=[p for z in zones for ring in z['coordinates'] for p in ring]
    left,right=min(p[0] for p in pts),max(p[0] for p in pts)
    low,high=min(p[1] for p in pts),max(p[1] for p in pts)
    cos=math.cos(math.radians((high+low)/2))
    w,h=(right-left)*cos,high-low
    scale=min(510/w,268/h)
    def xy(p):
        return ((540-w*scale)/2+(p[0]-left)*cos*scale,(290-h*scale)/2+(high-p[1])*scale)
    shapes=[]
    for z in sorted(zones,key=lambda v:v['zIndex']):
        bits=[]
        for ring in z['coordinates']:
            coordinates=' '.join(f'{x:.1f},{y:.1f}' for x,y in map(xy,ring))
            bits.append('M'+coordinates+'Z')
        shapes.append(f'<path d="{" ".join(bits)}" fill="{z["color"]}" fill-rule="evenodd" stroke="white" stroke-width=".45"><title>{esc(z["name"])}</title></path>')
    (OUT/'img/zones.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 290">'+''.join(shapes)+'</svg>')
zone_map()
markers=delivery['pickupMapMarkers']
def pointview(m):
    lon,lat=m['coordinates']
    return (78+(lon-104.09)*1580, 237-(lat-52.21)*1420)
pins=[]
for m in markers:
    x,y=pointview(m)
    pins.append(f'<g transform="translate({x:.1f} {y:.1f})"><title>{esc(m["name"])}</title><path d="M0 0C-3 -5 -11 -12 -11 -19a11 11 0 1 1 22 0C11 -12 3 -5 0 0Z" fill="#202c51" stroke="white" stroke-width="2"/><circle cy="-19" r="3.5" fill="#f4bed7"/></g>')
(OUT/'img/pickup.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 290"><g fill="#4a5573" font-family="sans-serif" font-size="15" font-weight="bold"><text x="60" y="261">Шелехов</text><text x="326" y="75">Иркутск</text></g>'+''.join(pins)+'</svg>')

mapcard=f'<a class="mapcard" href="{esc(maplink)}" target="_blank" rel="noopener"><img src="/img/zones.svg" alt="Границы зон доставки Иркутска, Шелехова и окрестностей"><span>Открыть в Яндекс Картах ↗</span></a>'
def section_head(name, url,label):
    return '<div class="section-head"><h2>'+name+'</h2>'+link(url,label,'under')+'</div>'
featured_ids=['philadelphia','vygodny','sushi-ebi','ebi','wok-chicken','pepperoni','mochi-mango','shrimp-tempura']
featured=[next(d for d in menu if d['id']==key) for key in featured_ids]
hero=(ROOT/'tools/hero.html').read_text().replace('{{dragon_price}}',rub(next(d['price'] for d in menu if d['id']=='dragon')))
sections=[('featured','Подборка',featured[:4])]+[(g,n,[d for d in menu if d['group']==g]) for g,n in groups.items()]
rail='<nav class="menu-rail" aria-label="Категории блюд"><div class="rail-scroll">'+''.join(f'<a href="#{g}" data-jump="{g}"'+(' aria-current="location"' if g=='featured' else '')+'>'+n+'</a>' for g,n,_ in sections)+'</div></nav>'
menu_section='<section id="menu"><div class="section-head"><h2>Меню</h2></div>'+rail+''.join(f'<section class="menu-group" id="{g}" aria-labelledby="heading-{g}"><h3 id="heading-{g}">{n}</h3>'+cardgrid(items).replace('<h3>','<h4>').replace('</h3>','</h4>')+'</section>' for g,n,items in sections)+'</section>'
offers='''<section id="offers">'''+section_head('Акции','https://www.tenno-sushi.ru/shares','Все акции Tenno')+'''<div class="offers"><article class="offer pickup"><div><h3>Самовывоз<br>со скидкой 10%</h3><a class="btn ivory" href="/pickup.html">Выбрать точку</a></div></article><article class="offer gift"><div><h3>Цезарь тори<br>в подарок</h3><p>При заказе от 2 500 ₽</p><button class="btn ivory" data-action="gift">Условия акции</button></div></article></div></section>'''
legend='<ul class="tariff-key">'+''.join(f'<li><span style="--zone:{z["mapFill"]}"></span>от {rub(z["freeFrom"])}</li>' for z in delivery['legend'])+'</ul>'
service='<section id="locations">'+section_head('Доставка и самовывоз','/delivery.html','Все условия')+'<div class="service-frame"><div class="service-controls"><div class="switch" aria-label="Способ получения" role="group"><button data-service="delivery" aria-pressed="true">Доставка</button><button data-service="pickup" aria-pressed="false">Самовывоз</button></div><div id="service-delivery"><h3>Зоны доставки</h3><p>Цвет на карте показывает, от какой суммы доставка бесплатная.</p>'+legend+link('/delivery.html','Найти тариф по району','under')+'</div><div id="service-pickup" hidden><h3>Забрать заказ</h3><p>Скидка на самовывоз — 10%. Для акционных блюд есть ограничения.</p><div id="pickup-fields"></div><p id="pickup-hours" aria-live="polite"></p>'+link('/pickup.html','Все адреса и условия','under')+'</div></div><div class="live-map"><div class="map-stage"><img id="map-overview" src="/img/zones.svg" alt="Зоны доставки Tenno"><button type="button" class="map-activate" id="open-map">Включить карту</button></div><a id="map-external" href="'+esc(maplink)+'" target="_blank" rel="noopener">Открыть в Яндекс Картах</a></div></div></section>'
page('/','Tenno Sushi — суши и роллы с доставкой в Иркутске и Шелехове','Наборы, роллы, суши, пицца и WOK. Выберите блюда, проверьте зону доставки или найдите ближайшую точку самовывоза Tenno Sushi.',hero+menu_section+offers+service,'home')
def intro(title, sub=''):
    return '<div class="page-intro"><h1>'+esc(title)+'</h1>'+('<p>'+esc(sub)+'</p>' if sub else '')+'</div>'
def infobox(text):
    return '<div class="info-note">'+text+'</div>'
# Retain bookmarks while keeping the full catalogue exclusively on the home page.
for path,target in [('/catalog.html','/#menu')]+[('/catalog/'+g+'.html',catpath(g)) for g in groups]:
    dest=OUT/path[1:];dest.parent.mkdir(parents=True,exist_ok=True)
    write_page(dest, f'<!doctype html><html lang="ru"><meta charset="utf-8"><title>Меню Tenno Sushi</title><link rel="canonical" href="{origin}/"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url={target}"><a href="{target}">Перейти к меню</a></html>')
page('/profile.html','Профиль | Tenno Sushi','Любимый набор, адреса и сохранённые списки блюд.',(ROOT/'tools/profile.html').read_text(),'profile','Профиль')
for d in menu:
    content=f'<article class="dish-page"><img class="dish-portrait" src="/img/{d["id"]}.webp" alt="{esc(d["name"])}"><div>{intro(d["name"])}<p>{esc(d["details"])}</p><p class="dish-variant">{esc(" · ".join(filter(None,[d["weight"],d.get("variant"),d.get("condition")])) )}</p><div class="dish-bottom"><strong>{rub(d["price"])}</strong><div data-control="{d["id"]}"></div></div></div></article>'
    page(itempath(d),f'{d["name"]} — состав и цена | Tenno Sushi',f'{d["name"]}, {d["weight"]}, {rub(d["price"])}. {d["short"]}.',content,'menu',link(catpath(d['group']),groups[d['group']])+'<span>/</span>'+esc(d['name']))
rows=''.join(f'<li><span class="swatch" style="--swatch:{z["mapFill"]}"></span><b>От {rub(z["freeFrom"])}</b></li>' for z in delivery['legend'])
zone_table='<details class="faq-item"><summary>Все зоны и тарифы ('+str(len(zones))+')</summary><div class="table-scroll"><table><thead><tr><th>Зона</th><th>Бесплатно от</th><th>Доставка ниже порога</th></tr></thead><tbody>'+''.join('<tr><td>'+esc(z['name'])+'</td><td>'+rub(z['freeFrom'])+'</td><td>'+(rub(z['fee']) if z['fee'] is not None else 'Уточните у оператора')+'</td></tr>' for z in zones)+'</tbody></table></div></details>'
page('/delivery.html','Зоны и стоимость доставки в Иркутске и Шелехове | Tenno Sushi','Проверьте район по карте Tenno Sushi, стоимость доставки и минимальную сумму для бесплатной доставки.',intro('Условия доставки','Порог бесплатной доставки зависит от адреса. Найдите свою зону в списке или проверьте границу на карте Tenno.')+'<div class="delivery-box"><div class="service-main">'+zones_lookup()+'<ul class="map-key">'+rows+'</ul></div>'+mapcard+'</div>'+zone_table+infobox('На границе двух зон уточните условия у оператора '+link('tel:+73952434180','+7 (3952) 43-41-80')+'. '+link(official['delivery'],'Условия на сайте ресторана','under')),'locations','Доставка')
points=''
for city,items in delivery['pickup'].items():
    points+='<section class="addresses"><h2>'+city+'</h2><div class="points">'
    for p in items:
        hours='График уточните по телефону' if p.get('hoursConflict') else 'Ежедневно '+p['hours']
        points+='<article><h3>'+esc(p['address'])+'</h3><p>'+hours+'</p>'+link('https://yandex.ru/maps/?text='+quote('Tenno Sushi '+city+' '+p['address']),'На карте ↗','under')+'</article>'
    points+='</div></section>'
page('/pickup.html','Самовывоз Tenno Sushi — адреса и часы работы','Шесть точек Tenno Sushi в Иркутске и одна в Шелехове. Адреса, график и карты проезда.',intro('Точки самовывоза','Скидка на самовывоз — 10%. На акционные блюда есть ограничения. Скидки не суммируются.')+points+infobox(link(official['pickup'],'Самовывоз на сайте Tenno','under')),'locations','Самовывоз')
page('/payment.html','Оплата и возврат | Tenno Sushi','Способы оплаты заказа при получении и контакты по вопросам возврата.',intro('Оплата и возврат')+'<div class="info-grid"><article><h2>При получении</h2><p>В форме заказа ресторана доступны наличные и оплата картой курьеру. Способ оплаты можно согласовать с оператором.</p></article><article><h2>Возврат и отмена</h2><p>Позвоните в Tenno, назовите состав заказа, время и способ оплаты. Для оплаты картой на сайте ресторан публикует отдельные условия возврата.</p>'+link(official['delivery'],'Официальные условия','under')+'</article></div>'+infobox('По вопросам заказа '+link('tel:+73952434180','+7 (3952) 43-41-80')),'info','Оплата и возврат')
page('/contacts.html','Контакты и реквизиты Tenno Sushi','Телефоны приёма заказов и службы качества, адреса самовывоза и реквизиты организаций.',intro('Контакты')+'<div class="info-grid"><article><h2>Заказы и справки</h2>'+link('tel:+73952434180','+7 (3952) 43-41-80','contact-phone')+link('/pickup.html','Адреса точек','under')+'</article><article><h2>Служба качества</h2>'+link('tel:+73952737370','+7 (3952) 73-73-70','contact-phone')+link(official['quality'],'Оставить обращение','under')+'</article></div><section class="addresses"><h2>Реквизиты</h2><div class="points"><article><h3>ООО «Тэнно»</h3><p>ИНН 3812137163<br>ОГРН 1113850053393<br>КПП 381201001</p></article><article><h3>ООО «ФрешФуд»</h3><p>ИНН 3812158043<br>ОГРН 1143850042401<br>КПП 381201001</p></article></div></section>','info','Контакты')
faq=[('Как проверить доставку по адресу?','Найдите район в списке и сверьте границу на официальной карте. Для адресов на границе уточните тариф у оператора.','/delivery.html','Зоны и тарифы'),('Где забрать заказ самостоятельно?','У Tenno шесть точек в Иркутске и одна в Шелехове. На странице самовывоза есть адреса и ссылки на карту.','/pickup.html','Выбрать точку'),('Как оплатить заказ?','При оформлении у ресторана можно выбрать наличные или карту при получении.','/payment.html','Условия оплаты'),('Как узнать состав блюда?','Откройте карточку блюда. Если нужно уточнить алергены или возможность замены ингредиентов, свяжитесь с рестораном.','/#menu','Меню блюд'),('Как передать заказ ресторану?','В этом концепте корзина готовит список блюд. Передайте его оператору по телефону или оформите заказ на действующем сайте Tenno.',official['official'],'Перейти на сайт ресторана')]
page('/faq.html','Частые вопросы о заказе | Tenno Sushi','Ответы о доставке, самовывозе, оплате и составе блюд.',intro('Частые вопросы')+''.join('<details class="faq-item"><summary>'+q+'</summary><p>'+answer.replace('алергены','аллергены')+' '+link(url,label,'under')+'</p></details>' for q,answer,url,label in faq),'info','Частые вопросы')
data=dict(deliveryWidget=official['deliveryMap'],pickupWidget=official['pickupMap'],pickupMap=official['pickupMapsLink'],deliveryMap=maplink,dishes=menu,featured=featured_ids,pickup=delivery['pickup'],zones=[{k:z[k] for k in ('name','freeFrom','fee')} for z in zones])
(OUT/'content.js').write_text('const TENNO = '+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
if origin:
    (OUT/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+origin+p+'</loc></url>' for p in pages if p!='/profile.html')+'</urlset>')
    (OUT/'robots.txt').write_text('User-agent: *\nAllow: /\nSitemap: '+origin+'/sitemap.xml\n')
else:
    (OUT/'sitemap.xml').unlink(missing_ok=True)
    (OUT/'robots.txt').unlink(missing_ok=True)
