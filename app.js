'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const today=()=>new Date().toLocaleDateString('sv');
const eur=n=>(+n||0).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
const num=v=>{const n=parseFloat(String(v).trim().replace(',','.'));return isFinite(n)&&n>=0?n:null};
const fdate=d=>d?d.split('-').reverse().join('/'):'';
const CATS=['Alimentación','Frescos','Bebidas','Limpieza','Higiene','Mascotas','Hogar','Otros'];
const CTYPES=['Mantenimiento','Reparación','ITV','Seguro','Neumáticos','Combustible','Impuestos','Otros'];
const HSTAT=['Pendiente','En curso','Resuelto'];
const blank=()=>({v:1,stores:['Mercadona','Gadis','Eroski','Froiz','Xelo (Abegondo)'],store:'Mercadona',products:[],list:[],purchases:[],cars:[],car:[],home:[]});
let S=blank(),tab='lista',q='',cat='',carSel='';

/* Almacenamiento: IndexedDB (admite muchas más fotos que localStorage) */
let db;
const openDB=()=>new Promise((ok,ko)=>{const r=indexedDB.open('casa',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)});
const dbGet=()=>new Promise((ok,ko)=>{const r=db.transaction('kv').objectStore('kv').get('state');r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)});
function save(){if(!db)return;const t=db.transaction('kv','readwrite');t.objectStore('kv').put(S,'state');t.onerror=t.onabort=()=>alert('No se pudo guardar. Exporta una copia desde Ajustes.')}
const commit=()=>{save();render()};

const prod=id=>S.products.find(p=>p.id===id);
const last=(p,st)=>{const h=p.prices[st];return h&&h.length?h[h.length-1]:null};
const best=p=>S.stores.map(s=>({s,...last(p,s)})).filter(x=>x.p!=null).sort((a,b)=>a.p-b.p)[0];
function setPrice(p,st,v){if(v==null)return;const h=p.prices[st]||(p.prices[st]=[]),l=h[h.length-1];if(l&&l.date===today())l.p=v;else if(!l||l.p!==v)h.push({p:v,date:today()})}
const img=(src,cls='')=>src?`<img class="ph ${cls}" src="${esc(src)}" alt="" loading="lazy">`:`<div class="ph ${cls}">🛒</div>`;
const opts=(a,sel)=>a.map(x=>`<option ${x===sel?'selected':''}>${esc(x)}</option>`).join('');
const storeSel=()=>`<select id="store">${opts(S.stores,S.store)}</select>`;

const TABS={lista:['📝','Lista'],catalogo:['🛒','Catálogo'],coche:['🚗','Coche'],hogar:['🔧','Imprevistos'],gasto:['📊','Gasto']};
function render(){
  $('#title').textContent=TABS[tab][1];
  $('#nav').innerHTML=Object.entries(TABS).map(([k,[i,n]])=>`<button data-tab="${k}" class="${k===tab?'on':''}"><span>${i}</span>${n}</button>`).join('');
  VIEWS[tab]();
}
const VIEWS={
lista(){
  const items=S.list.filter(i=>prod(i.pid));
  const total=st=>items.reduce((a,i)=>{const l=last(prod(i.pid),st);if(l){a.t+=l.p*i.qty;a.n++}return a},{t:0,n:0});
  const t=total(S.store),done=items.filter(i=>i.done);
  $('#main').innerHTML=`${storeSel()}
  <div class="row"><input id="quick" class="g" placeholder="Añadir a la lista…" list="dl"><button class="b" data-a="quick">Añadir</button></div>
  <datalist id="dl">${S.products.map(p=>`<option value="${esc(p.name)}">`).join('')}</datalist>
  ${items.length?items.map(i=>{const p=prod(i.pid),l=last(p,S.store);return `<div class="card row ${i.done?'done':''}">
   <input type="checkbox" class="chk" data-chk="${i.pid}" ${i.done?'checked':''}>
   <span data-a="detail" data-id="${p.id}">${img(p.photo,'th')}</span>
   <div class="g" data-a="detail" data-id="${p.id}"><div>${esc(p.name)}</div><div class="m">${l?eur(l.p)+' × '+i.qty+' = <b>'+eur(l.p*i.qty)+'</b>':'sin precio en este súper'}</div></div>
   <button class="s" data-a="qty" data-id="${p.id}" data-d="-1">−</button><b>${i.qty}</b><button class="s" data-a="qty" data-id="${p.id}" data-d="1">+</button></div>`}).join('')
  +`<div class="card"><div class="row"><div class="g">Total estimado<div class="m">${t.n} de ${items.length} productos con precio</div></div><span class="pr">${eur(t.t)}</span></div>
   ${done.length?`<button class="b" data-a="finish" style="width:100%">Finalizar compra (${done.length} marcados)</button>`:'<div class="m">Marca lo que metas en el carro para finalizar la compra.</div>'}</div>
  <div class="card"><b>Comparativa de esta lista</b>${S.stores.map(s=>{const x=total(s);return `<div class="row"><div class="g">${esc(s)} <span class="m">(${x.n}/${items.length})</span></div>${x.n?eur(x.t):'—'}</div>`}).join('')}<div class="m">Solo son comparables los súper con el mismo número de productos con precio.</div></div>`
  :'<div class="empty">La lista está vacía.</div>'}`;
},
catalogo(){
  $('#main').innerHTML=`${storeSel()}<div class="row"><input id="q" class="g" type="search" placeholder="Buscar producto o marca" value="${esc(q)}"><button class="b" data-a="new">+ Nuevo</button></div>
  <div class="row"><select id="cat" class="g"><option value="">Todas las categorías</option>${opts(CATS,cat)}</select><button class="s" data-a="off">Buscar en internet</button></div><div id="grid"></div>`;
  grid();
},
coche(){
  if(!S.cars.some(c=>c.id===carSel))carSel=S.cars[0]?.id||'';
  const c=S.cars.find(c=>c.id===carSel),rec=S.car.filter(r=>r.carId===carSel).sort((a,b)=>b.date.localeCompare(a.date));
  const due=rec.filter(r=>r.next).sort((a,b)=>a.next.localeCompare(b.next));
  $('#main').innerHTML=c?`<div class="row"><select id="carSel" class="g">${S.cars.map(x=>`<option value="${x.id}" ${x.id===carSel?'selected':''}>${esc(x.name)} ${esc(x.plate)}</option>`).join('')}</select><button class="s" data-a="car" data-id="${c.id}">Editar</button><button class="s" data-a="car">+</button></div>
  <button class="b" data-a="crec" style="width:100%">+ Anotar gasto o intervención</button>
  ${due.length?'<div class="card"><b>Próximos vencimientos</b>'+due.map(r=>`<div class="row"><div class="g">${esc(r.type)} · ${esc(r.desc)}</div><span style="color:${r.next<today()?'#b3261e':'inherit'}">${fdate(r.next)}</span></div>`).join('')+'</div>':''}
  ${rec.map(r=>`<div class="card row" data-a="crec" data-id="${r.id}"><div class="g"><b>${esc(r.type)}</b> ${esc(r.desc)}<div class="m">${fdate(r.date)}${r.km?' · '+esc(r.km)+' km':''}</div></div>${eur(r.cost)}</div>`).join('')||'<div class="empty">Sin anotaciones.</div>'}`
  :'<div class="empty">Da de alta tu vehículo.<br><br><button class="b" data-a="car">+ Vehículo</button></div>';
},
hogar(){
  const h=[...S.home].sort((a,b)=>HSTAT.indexOf(a.status)-HSTAT.indexOf(b.status)||b.date.localeCompare(a.date));
  $('#main').innerHTML=`<button class="b" data-a="hrec" style="width:100%">+ Nuevo imprevisto</button>`+(h.map(r=>`<div class="card row" data-a="hrec" data-id="${r.id}">${r.photo?img(r.photo,'th'):''}<div class="g"><b>${esc(r.title)}</b><div class="m">${esc(r.status)} · ${fdate(r.date)}${r.who?' · '+esc(r.who):''}</div></div>${eur(r.cost)}</div>`).join('')||'<div class="empty">Ningún imprevisto anotado.</div>');
},
gasto(){
  const all=[...S.purchases.map(p=>({date:p.date,area:'Súper',cost:p.total})),...S.car.map(r=>({date:r.date,area:'Coche',cost:r.cost})),...S.home.map(r=>({date:r.date,area:'Imprevistos',cost:r.cost}))].filter(x=>x.cost>0);
  const months={};all.forEach(x=>{const m=x.date.slice(0,7);(months[m]||(months[m]={}))[x.area]=(months[m][x.area]||0)+x.cost});
  const sum=o=>Object.values(o).reduce((a,b)=>a+b,0),max=Math.max(1,...Object.values(months).map(sum));
  $('#main').innerHTML=(Object.keys(months).sort().reverse().map(m=>`<div class="card"><div class="row"><b class="g">${new Date(m+'-15').toLocaleDateString('es-ES',{month:'long',year:'numeric'})}</b><span class="pr">${eur(sum(months[m]))}</span></div><div class="bar" style="width:${sum(months[m])/max*100}%"></div>${Object.entries(months[m]).map(([a,v])=>`<div class="row m"><div class="g">${a}</div>${eur(v)}</div>`).join('')}</div>`).join('')||'<div class="empty">Aún no hay gastos.</div>')
  +(S.purchases.length?'<h3>Compras</h3>'+[...S.purchases].reverse().map(p=>`<div class="card row" data-a="purchase" data-id="${p.id}"><div class="g">${esc(p.store)}<div class="m">${fdate(p.date)} · ${p.items.length} productos</div></div>${eur(p.total)}</div>`).join(''):'');
}};
function grid(){
  const f=q.toLowerCase(),l=S.products.filter(p=>(!cat||p.cat===cat)&&(p.name+' '+p.brand+' '+p.barcode).toLowerCase().includes(f)).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  $('#grid').className=l.length?'grid':'';
  $('#grid').innerHTML=l.map(p=>{const x=last(p,S.store),b=best(p);return `<div class="card" data-a="detail" data-id="${p.id}">${img(p.photo)}<div>${esc(p.name)}</div><div class="m">${esc(p.brand)}</div><div class="pr">${x?eur(x.p):'—'}</div>${b&&(!x||b.p<x.p)?`<div class="m">${eur(b.p)} en ${esc(b.s)}</div>`:''}</div>`}).join('')||'<div class="empty">No hay productos. Escanea un código o pulsa «+ Nuevo».</div>';
}

/* Diálogos */
let scanner=null;
async function stopScan(){const s=scanner;scanner=null;if(s){try{await s.stop()}catch{}try{s.clear()}catch{}}}
function modal(html){stopScan();const d=$('#dlg');d.innerHTML=html;if(!d.open)d.showModal();d.scrollTop=0}
function close(){stopScan();$('#dlg').close()}
const foot=(del)=>`<div class="row"><button type="button" class="s" data-a="close">Cancelar</button><span class="g"></span>${del?'<button type="button" class="s d" id="del">Borrar</button>':''}<button class="b">Guardar</button></div>`;
const field=(n,t,v='',extra='')=>`<label>${t}</label><input name="${n}" value="${esc(v)}" ${extra}>`;
function form(title,body,onSave,onDel){
  modal(`<h2>${title}</h2><form>${body}${foot(onDel)}</form>`);
  const f=$('#dlg form');
  f.onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(f));const file=f.querySelector('input[type=file]')?.files[0];delete d.file;
    if(file){try{d.photo=await shrink(file)}catch{alert('No se pudo leer la foto.');return}}
    onSave(d);close();commit()};
  if(onDel)$('#del').onclick=()=>{if(confirm('¿Borrar definitivamente?')){onDel();close();commit()}};
}
const photoField=src=>`<label>Foto</label>${src?img(src,'th'):''}<input type="file" name="file" accept="image/*">`;
function shrink(file){return new Promise((ok,ko)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>{const k=Math.min(1,600/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=i.width*k;c.height=i.height*k;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',.75))};i.onerror=ko;i.src=u})}

function productForm(id,pre={}){
  const p=id?prod(id):{name:'',brand:'',barcode:'',cat:CATS[0],photo:'',prices:{},...pre};
  form(id?'Editar producto':'Nuevo producto',field('name','Nombre',p.name,'required')+field('brand','Marca o formato',p.brand)+field('barcode','Código de barras',p.barcode,'inputmode="numeric"')+`<label>Categoría</label><select name="cat">${opts(CATS,p.cat)}</select>`+photoField(p.photo)+
   S.stores.map((s,i)=>field('p'+i,'Precio en '+esc(s)+' (€)',last(p,s)?.p??'','inputmode="decimal"')).join('')+(id?'':'<label><input type="checkbox" name="add" style="width:auto"> Añadir a la lista</label>'),
  d=>{const o=id?p:{...p,id:uid()};Object.assign(o,{name:d.name.trim(),brand:d.brand.trim(),barcode:d.barcode.trim(),cat:d.cat});if(d.photo)o.photo=d.photo;
    S.stores.forEach((s,i)=>{const v=num(d['p'+i]);if(v!==(last(o,s)?.p??null))setPrice(o,s,v);if(d['p'+i].trim()==='')delete o.prices[s]});
    if(!id)S.products.push(o);if(d.add)addList(o.id)},
  id&&(()=>{S.products=S.products.filter(x=>x.id!==id);S.list=S.list.filter(x=>x.pid!==id)}));
}
function detail(id){
  const p=prod(id);
  modal(`<h2>${esc(p.name)}</h2><div style="max-width:260px;margin:auto">${img(p.photo)}</div><div class="m">${esc(p.brand)} ${p.barcode?'· '+esc(p.barcode):''}</div>
  ${S.stores.map(s=>{const h=p.prices[s]||[],l=h[h.length-1];return `<div class="card"><div class="row"><div class="g">${esc(s)}</div><span class="pr">${l?eur(l.p):'—'}</span></div>${l?`<div class="m">${h.slice(-4).reverse().map(x=>fdate(x.date)+': '+eur(x.p)).join(' · ')}</div>`:''}</div>`}).join('')}
  <div class="row"><button class="s" data-a="close">Cerrar</button><span class="g"></span><button class="s" data-a="edit" data-id="${id}">Editar</button><button class="b" data-a="add" data-id="${id}">A la lista</button></div>`);
}
function addList(pid){const i=S.list.find(x=>x.pid===pid);if(i){i.qty++;i.done=false}else S.list.push({pid,qty:1,done:false})}

/* Open Food Facts */
const OFF='https://world.openfoodfacts.org';
const fromOFF=(o,code)=>({name:o.product_name_es||o.product_name||'',brand:[o.brands,o.quantity].filter(Boolean).join(' · '),barcode:code||o.code||'',photo:o.image_front_url||o.image_front_small_url||''});
async function getJSON(u){const r=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!r.ok&&r.status!==404)throw new Error(r.status);return r.json()}
async function byCode(code){
  code=code.trim();if(!/^\d{6,14}$/.test(code)){alert('Código no válido.');return}
  const p=S.products.find(p=>p.barcode===code);if(p){detail(p.id);return}
  modal('<h2>Buscando '+esc(code)+'…</h2><button class="s" data-a="close">Cancelar</button>');
  const mine=$('#dlg').firstElementChild;let pre={barcode:code},msg='';
  try{const j=await getJSON(`${OFF}/api/v2/product/${code}.json?fields=product_name,product_name_es,brands,quantity,image_front_url`);if(j.status===1)pre=fromOFF(j.product,code);else msg='No está en Open Food Facts: complétalo tú.'}
  catch{msg='Sin respuesta de Open Food Facts: complétalo tú.'}
  if(!$('#dlg').open||!mine.isConnected)return;
  productForm(null,pre);if(msg)$('#dlg h2').insertAdjacentHTML('afterend',`<div class="m">${msg}</div>`);
}
async function searchOFF(){
  const t=q.trim();if(!t){alert('Escribe algo en el buscador.');return}
  modal('<h2>Buscando…</h2><button class="s" data-a="close">Cancelar</button>');const mine=$('#dlg').firstElementChild;
  try{const j=await getJSON(`${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(t)}&search_simple=1&action=process&json=1&page_size=20&fields=code,product_name,product_name_es,brands,quantity,image_front_url`);
    if(!mine.isConnected||!$('#dlg').open)return;
    const r=(j.products||[]).map(o=>fromOFF(o));
    modal(`<h2>Open Food Facts: ${esc(t)}</h2><div class="m">Trae foto y nombre; el precio lo anotas tú.</div>${r.map((p,i)=>`<div class="card row" data-i="${i}">${img(p.photo,'th')}<div class="g">${esc(p.name||'(sin nombre)')}<div class="m">${esc(p.brand)}</div></div></div>`).join('')||'<div class="empty">Sin resultados.</div>'}<button class="s" data-a="close">Cerrar</button>`);
    $('#dlg').querySelectorAll('[data-i]').forEach(e=>e.onclick=()=>{const p=r[e.dataset.i],x=S.products.find(y=>p.barcode&&y.barcode===p.barcode);x?detail(x.id):productForm(null,p)});
  }catch{if(mine.isConnected&&$('#dlg').open)modal('<h2>No se pudo buscar</h2><p class="m">Revisa la conexión o inténtalo en un minuto.</p><button class="s" data-a="close">Cerrar</button>')}
}
function scan(){
  modal(`<h2>Escanear código</h2><div id="reader"></div><div id="msg" class="m">Abriendo cámara…</div>
  <label>Desde una foto del código</label><input type="file" id="scanFile" accept="image/*"><div id="fileReader" hidden></div>
  <label>O escribe el número</label><div class="row"><input id="code" class="g" inputmode="numeric"><button class="b" id="go">Buscar</button></div><button class="s" data-a="close">Cerrar</button>`);
  $('#go').onclick=()=>byCode($('#code').value);
  $('#scanFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;await stopScan();try{byCode(await new Html5Qrcode('fileReader').scanFile(f,false))}catch{$('#msg').textContent='No se reconoce ningún código en la foto.'}};
  if(!window.Html5Qrcode){$('#msg').textContent='Lector no disponible.';return}
  const s=scanner=new Html5Qrcode('reader');let hit=false;
  s.start({facingMode:'environment'},{fps:10,qrbox:{width:250,height:140}},async code=>{if(hit)return;hit=true;await stopScan();byCode(code)})
   .then(()=>{if(scanner!==s){s.stop().catch(()=>{});return}$('#msg').textContent='Enfoca el código de barras.'})
   .catch(()=>{if(scanner===s){scanner=null;$('#msg').textContent='Cámara no disponible o sin permiso.'}});
}

function carForm(id){const c=S.cars.find(x=>x.id===id)||{name:'',plate:''};
  form('Vehículo',field('name','Marca y modelo',c.name,'required')+field('plate','Matrícula',c.plate),d=>{if(id)Object.assign(c,d);else{const n={id:uid(),...d};S.cars.push(n);carSel=n.id}},
  id&&(()=>{S.cars=S.cars.filter(x=>x.id!==id);S.car=S.car.filter(x=>x.carId!==id)}))}
function carRec(id){const r=S.car.find(x=>x.id===id)||{date:today(),type:CTYPES[0],desc:'',km:'',cost:'',next:''};
  form('Anotación del coche',field('date','Fecha',r.date,'type="date" required')+`<label>Tipo</label><select name="type">${opts(CTYPES,r.type)}</select>`+field('desc','Descripción',r.desc)+field('km','Kilómetros',r.km,'inputmode="numeric"')+field('cost','Importe (€)',r.cost,'inputmode="decimal"')+field('next','Próximo vencimiento (opcional)',r.next,'type="date"'),
  d=>{d.cost=num(d.cost)||0;if(id)Object.assign(r,d);else S.car.push({id:uid(),carId:carSel,...d})},id&&(()=>S.car=S.car.filter(x=>x.id!==id)))}
function homeRec(id){const r=S.home.find(x=>x.id===id)||{date:today(),title:'',status:HSTAT[0],who:'',cost:'',notes:'',photo:''};
  form('Imprevisto',field('title','Qué ha pasado',r.title,'required')+field('date','Fecha',r.date,'type="date" required')+`<label>Estado</label><select name="status">${opts(HSTAT,r.status)}</select>`+field('who','Profesional o tienda',r.who)+field('cost','Coste (€)',r.cost,'inputmode="decimal"')+`<label>Notas</label><textarea name="notes" rows="3">${esc(r.notes)}</textarea>`+photoField(r.photo),
  d=>{d.cost=num(d.cost)||0;if(id)Object.assign(r,d);else S.home.push({id:uid(),...d})},id&&(()=>S.home=S.home.filter(x=>x.id!==id)))}
function finish(){const done=S.list.filter(i=>i.done&&prod(i.pid)),est=done.reduce((a,i)=>a+(last(prod(i.pid),S.store)?.p||0)*i.qty,0);
  form('Finalizar compra en '+esc(S.store),field('date','Fecha',today(),'type="date" required')+field('total','Total del ticket (€)',est.toFixed(2),'inputmode="decimal" required'),
  d=>{S.purchases.push({id:uid(),date:d.date,store:S.store,total:num(d.total)??est,items:done.map(i=>({name:prod(i.pid).name,qty:i.qty,price:last(prod(i.pid),S.store)?.p??null}))});S.list=S.list.filter(i=>!i.done)})}
function purchase(id){const p=S.purchases.find(x=>x.id===id);
  form(esc(p.store)+' · '+fdate(p.date),p.items.map(i=>`<div class="row"><div class="g">${esc(i.qty)} × ${esc(i.name)}</div>${i.amount!=null?eur(i.amount):i.price!=null?eur(i.price*i.qty):'—'}</div>`).join('')+field('total','Total (€)',p.total,'inputmode="decimal"'),
  d=>p.total=num(d.total)??p.total,()=>S.purchases=S.purchases.filter(x=>x.id!==id))}
function settings(){
  modal(`<h2>Ajustes</h2><label>Supermercados (uno por línea)</label><textarea id="stores" rows="6">${esc(S.stores.join('\n'))}</textarea><button class="s" id="saveStores">Guardar súper</button>
  <label>Copia de seguridad (los datos solo están en este móvil)</label><div class="row"><button class="b" id="exp">Exportar</button></div>
  <label>Restaurar copia</label><input type="file" id="imp" accept=".json,application/json">
  <p class="m">Fotos y nombres de internet: Open Food Facts (ODbL; imágenes CC BY-SA).</p><button class="s" data-a="close">Cerrar</button>`);
  $('#saveStores').onclick=()=>{const n=[...new Set($('#stores').value.split('\n').map(x=>x.trim()).filter(Boolean))];if(!n.length)return;
    const gone=S.stores.filter(s=>!n.includes(s)&&S.products.some(p=>p.prices[s]));if(gone.length&&!confirm('Se ocultarán los precios de: '+gone.join(', ')+'. ¿Continuar?'))return;
    S.stores=n;if(!n.includes(S.store))S.store=n[0];close();commit()};
  $('#exp').onclick=async()=>{const f=new File([JSON.stringify(S)],`casa-${today()}.json`,{type:'application/json'});
    if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]})}catch{}return}
    const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click()};
  $('#imp').onchange=async e=>{try{const d=JSON.parse(await e.target.files[0].text());
    if(d.v!==1||!['stores','products','list','purchases','cars','car','home'].every(k=>Array.isArray(d[k])))throw 0;
    if(!confirm('Se sustituirán todos los datos actuales. ¿Continuar?'))return;
    const safe=x=>/^[a-z0-9]*$/i.test(x);if(![...d.products,...d.purchases,...d.cars,...d.car,...d.home].every(x=>safe(x.id))||!d.list.every(x=>safe(x.pid)&&Number.isInteger(x.qty)))throw 0;
    S=d;close();commit()}catch{alert('El archivo no es una copia válida.')}};
}

const ACT={
  close,new:()=>productForm(),detail,edit:id=>productForm(id),add:id=>{addList(id);close();commit()},off:searchOFF,finish,purchase,car:carForm,crec:carRec,hrec:homeRec,
  quick(){const n=$('#quick').value.trim();if(!n)return;let p=S.products.find(p=>p.name.toLowerCase()===n.toLowerCase());if(!p){p={id:uid(),name:n,brand:'',barcode:'',cat:CATS[0],photo:'',prices:{}};S.products.push(p)}addList(p.id);commit()},
  qty(id,el){const i=S.list.find(x=>x.pid===id);i.qty+=+el.dataset.d;if(i.qty<1)S.list=S.list.filter(x=>x!==i);commit()}
};
document.addEventListener('click',e=>{const t=e.target.closest('[data-tab]');if(t){tab=t.dataset.tab;render();scrollTo(0,0);return}
  const a=e.target.closest('[data-a]');if(a)ACT[a.dataset.a](a.dataset.id,a)});
document.addEventListener('change',e=>{const t=e.target;
  if(t.id==='store'){S.store=t.value;commit()}else if(t.id==='cat'){cat=t.value;grid()}else if(t.id==='carSel'){carSel=t.value;render()}
  else if(t.dataset.chk){S.list.find(x=>x.pid===t.dataset.chk).done=t.checked;commit()}});
document.addEventListener('input',e=>{if(e.target.id==='q'){q=e.target.value;grid()}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='quick')ACT.quick()});
$('#tkBtn').onclick=ticket;$('#scanBtn').onclick=scan;$('#cfgBtn').onclick=settings;
$('#dlg').addEventListener('cancel',()=>stopScan());

(async()=>{try{db=await openDB();const d=await dbGet();if(d)S={...blank(),...d}}catch{alert('No se puede acceder al almacenamiento: los cambios no se guardarán.')}
  render();navigator.storage?.persist?.();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js')})();
