'use strict';
/* Importación de tickets: PDF (texto) o foto (OCR en el propio móvil) */
const abs=p=>new URL(p,location.href).href;
function loadScript(src){return new Promise((ok,ko)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();ko(new Error('No se pudo cargar '+src))};document.head.appendChild(s)})}

const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9%]+/g,' ').trim();
const money=s=>parseFloat(s.replace(/\s/g,'').replace(',','.'));
const round=n=>Math.round(n*100)/100;
const P='(-?\\s?\\d{1,4}\\s?[.,]\\s?\\d{2})(?!\\d)';

function parseTicket(text){
  const lines=text.split('\n').map(l=>l.replace(/[|€]/g,' ').replace(/\bEUR\b/gi,' ').replace(/\s+/g,' ').trim()).filter(Boolean);
  const all=norm(text);
  const key=[['mercadona','mercadona'],['gadis','gadis'],['vegalsa','eroski'],['eroski','eroski'],['froiz','froiz'],['xelo','xelo']].find(([k])=>all.includes(k));
  const store=key?S.stores.find(s=>norm(s).includes(key[1])):'';
  const m=text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2}|\d{2})\b/);
  let date='';
  if(m){const y=m[3].length===2?'20'+m[3]:m[3],d=`${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;if(!isNaN(Date.parse(d))&&new Date(d).toISOString().startsWith(d))date=d}
  const items=[];let total=null,pending='';
  const weight=new RegExp('^(.*?)\\s*(\\d+[.,]\\d{1,3})\\s*kg\\s*[x*]?\\s*'+P+'\\s*(?:/\\s*kg)?(?:\\s+'+P+')?','i');
  const units=new RegExp('^(\\d{1,3})\\s*(?:ud?s?\\.?\\s*)?[x*]\\s*'+P+'(?:\\s+'+P+')?$','i');
  const tail=new RegExp('^(.*?)\\s+'+P+'(?:\\s+'+P+')?(?:\\s+[A-D*])?$');
  const stop=/^(total(?!\s*(dto|desc|ahorr))|importe total|a pagar|suma total)\b/i;
  const skip=/^(sub ?total|iva\b|base\b|cuota|tarjeta|efectivo|cambio|entrega|visa|master)/i;
  for(const l of lines){
    if(stop.test(l)){const v=l.match(new RegExp(P,'g'));if(v)total=money(v[v.length-1]);if(items.length)break;continue}
    if(skip.test(l)||/descripci[oó]n|p\.\s*unit/i.test(l)){pending='';continue}
    let x;
    if(x=l.match(weight)){
      const name=(x[1].replace(/^1\s+/,'')||pending).trim(),qty=money(x[2]),price=money(x[3]);
      if(name){items.push({name,qty,price,amount:x[4]?money(x[4]):round(qty*price),kg:true});pending='';continue}
    }
    if(x=l.match(units)){
      const qty=+x[1],price=money(x[2]),amount=x[3]?money(x[3]):round(qty*price),prev=items[items.length-1];
      if(pending){items.push({name:pending,qty,price,amount});pending=''}
      else if(prev&&Math.abs(prev.amount-amount)<.015){prev.qty=qty;prev.price=price}
      continue;
    }
    if(x=l.match(tail)){
      let name=x[1].trim(),a=money(x[2]),b=x[3]?money(x[3]):null,qty=1;
      const amount=b??a;
      if(amount<0||/^(dto|dcto|descuento|promoci|ahorro|vale|cup[oó]n)/i.test(name)){const prev=items[items.length-1];if(prev){prev.amount=round(prev.amount-Math.abs(amount));prev.price=round(prev.amount/prev.qty)}continue}
      const q=name.match(/^(\d{1,2})\s+(?=\D)/);
      if(q&&!/^\d+\s+(l|g|gr|kg|ml|cl|ud|uds)\b/i.test(name)){qty=+q[1]||1;name=name.slice(q[0].length)}
      if(!/[a-záéíóúñ]{2}/i.test(name))continue;
      const price=b!=null?a:round(a/qty);
      items.push({name,qty,price,amount});pending='';continue;
    }
    pending=/[a-záéíóúñ]{3}/i.test(l)?l.replace(/^1\s+/,''):'';
  }
  return{store,date,total,items};
}

async function readPDF(file,say){
  const pdfjs=await import(abs('vendor/pdf.min.mjs'));
  pdfjs.GlobalWorkerOptions.workerSrc=abs('vendor/pdf.worker.min.mjs');
  const doc=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;
  let out='';
  for(let n=1;n<=doc.numPages;n++){
    const page=await doc.getPage(n),c=await page.getTextContent(),rows=[];
    for(const it of c.items){if(!it.str.trim())continue;const y=it.transform[5];let r=rows.find(r=>Math.abs(r.y-y)<3);if(!r)rows.push(r={y,c:[]});r.c.push({x:it.transform[4],s:it.str})}
    let text=rows.sort((a,b)=>b.y-a.y).map(r=>r.c.sort((a,b)=>a.x-b.x).map(i=>i.s).join(' ')).join('\n');
    if(text.replace(/\s/g,'').length<20){ /* PDF escaneado, sin texto */
      const v=page.getViewport({scale:Math.min(3,1500/page.getViewport({scale:1}).width)}),cv=document.createElement('canvas');cv.width=v.width;cv.height=v.height;
      await page.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;text=await ocr(cv,say);
    }
    out+=text+'\n';
  }
  return out;
}
async function prepare(file){
  const bmp=await new Promise((ok,ko)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=ko;i.src=u});
  const k=Math.min(2,1600/bmp.width,6000/bmp.height),c=document.createElement('canvas');
  c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
  const x=c.getContext('2d');x.drawImage(bmp,0,0,c.width,c.height);
  const d=x.getImageData(0,0,c.width,c.height),a=d.data;
  for(let i=0;i<a.length;i+=4){const g=.299*a[i]+.587*a[i+1]+.114*a[i+2],v=Math.max(0,Math.min(255,(g-128)*1.35+135));a[i]=a[i+1]=a[i+2]=v}
  x.putImageData(d,0,0);return c;
}
async function ocr(canvas,say){
  if(!window.Tesseract)await loadScript(abs('vendor/tesseract.min.js'));
  const w=await Tesseract.createWorker('spa',1,{workerPath:abs('vendor/worker.min.js'),corePath:abs('vendor/core'),langPath:abs('vendor'),
    logger:m=>say(m.status==='recognizing text'?`Leyendo el ticket… ${Math.round(m.progress*100)} %`:'Preparando el lector (la primera vez tarda más)…')});
  try{await w.setParameters({tessedit_pageseg_mode:'4',preserve_interword_spaces:'1'});return(await w.recognize(canvas)).data.text}
  finally{await w.terminate()}
}

function ticket(){
  modal(`<h2>Importar ticket</h2><p class="m">PDF del ticket digital o fotos (recto, con buena luz). Si es largo, elige varias fotos en orden y sin solaparlas.</p>
  <input type="file" id="tk" accept="image/*,application/pdf" multiple><div id="msg" class="m" style="margin:10px 0"></div><button class="s" data-a="close">Cancelar</button>`);
  const msg=$('#msg');
  $('#tk').onchange=async e=>{
    const files=[...e.target.files];if(!files.length)return;e.target.disabled=true;
    const say=t=>{msg.textContent=t};
    try{let text='';for(const f of files){say('Abriendo '+f.name+'…');text+=(f.type==='application/pdf'||/\.pdf$/i.test(f.name)?await readPDF(f,say):await ocr(await prepare(f),say))+'\n'}
      if(msg.isConnected&&$('#dlg').open)review(parseTicket(text),text)}
    catch(err){console.error(err);say('No se pudo leer el archivo. Comprueba la conexión (la primera vez) o prueba con otra foto.');e.target.disabled=false}
  };
}

const aliasKey=(store,name)=>norm(store)+'|'+norm(name);
const match=(store,name)=>S.products.find(p=>p.alias?.includes(aliasKey(store,name)))||S.products.find(p=>norm(p.name)===norm(name));

function review(t,text){
  const store=t.store||S.store;
  const row=(i={name:'',qty:1,price:'',amount:''})=>`<div class="card tr" data-kg="${i.kg?1:''}">
    <div class="row"><input type="checkbox" class="chk ok" checked><input class="g n" value="${esc(i.name)}" placeholder="Producto"></div>
    <div class="row"><div class="g"><label>${i.kg?'Kg':'Cant.'}</label><input class="c" inputmode="decimal" value="${esc(i.qty)}"></div><div class="g"><label>${i.kg?'€/kg':'€/ud'}</label><input class="u" inputmode="decimal" value="${esc(i.price)}"></div><div class="g"><label>Importe €</label><input class="i" inputmode="decimal" value="${esc(i.amount)}"></div></div>
    <select class="p"></select></div>`;
  modal(`<h2>Revisar ticket</h2><label>Supermercado ${t.store?'':'(no reconocido: elígelo)'}</label><select id="ts">${opts(S.stores,store)}</select>
  <label>Fecha ${t.date?'':'(no leída: compruébala)'}</label><input type="date" id="td" value="${t.date||today()}">
  <label>Total del ticket (€) ${t.total==null?'(no leído)':''}</label><input id="tt" inputmode="decimal" value="${t.total??''}">
  <div id="rows">${t.items.map(row).join('')}</div>${t.items.length?'':'<p class="m">No se han reconocido productos. Corrige el texto leído y pulsa «Volver a analizar».</p>'}
  <button class="s" id="addRow">+ Línea</button><div id="sum" class="card"></div>
  <details><summary class="m">Texto leído</summary><textarea id="raw" rows="10">${esc(text)}</textarea><div class="row"><button class="s" id="re">Volver a analizar</button><button class="s" id="cp">Copiar texto</button></div></details>
  <div class="row"><button class="s" data-a="close">Cancelar</button><span class="g"></span><button class="b" id="ok">Guardar compra</button></div>`);
  const rows=()=>[...document.querySelectorAll('#rows .tr')];
  const sum=()=>{const s=round(rows().filter(r=>r.querySelector('.ok').checked).reduce((a,r)=>a+(num(r.querySelector('.i').value)||0),0)),tt=num($('#tt').value);
    $('#sum').innerHTML=`Suma de líneas: <b>${eur(s)}</b>`+(tt==null?'':Math.abs(s-tt)<.015?' · <span style="color:#1b7f3b">cuadra con el total</span>':` · <span style="color:#b3261e">diferencia ${eur(tt-s)}: revisa las líneas</span>`)};
  const link=r=>{const p=match($('#ts').value,r.querySelector('.n').value);r.querySelector('.p').innerHTML='<option value="">Producto nuevo</option>'+[...S.products].sort((a,b)=>a.name.localeCompare(b.name,'es')).map(x=>`<option value="${x.id}" ${p===x?'selected':''}>Es: ${esc(x.name)}</option>`).join('')};
  rows().forEach(link);sum();
  const box=$('#rows');
  box.oninput=e=>{const r=e.target.closest('.tr');if(e.target.matches('.c,.u')){const c=num(r.querySelector('.c').value),u=num(r.querySelector('.u').value);if(c!=null&&u!=null)r.querySelector('.i').value=round(c*u)}sum()};
  box.onchange=e=>{if(e.target.matches('.n'))link(e.target.closest('.tr'));sum()};
  $('#tt').oninput=sum;$('#ts').onchange=()=>rows().forEach(link);
  $('#addRow').onclick=()=>{box.insertAdjacentHTML('beforeend',row());link(box.lastElementChild);sum()};
  $('#re').onclick=()=>review(parseTicket($('#raw').value),$('#raw').value);
  $('#cp').onclick=()=>navigator.clipboard?.writeText($('#raw').value);
  $('#ok').onclick=()=>{
    const st=$('#ts').value,date=$('#td').value;if(!date){alert('Falta la fecha.');return}
    const data=[];
    for(const r of rows()){if(!r.querySelector('.ok').checked)continue;const name=r.querySelector('.n').value.trim(),qty=num(r.querySelector('.c').value),price=num(r.querySelector('.u').value),amount=num(r.querySelector('.i').value);
      if(!name||!qty||price==null||amount==null){alert('Revisa la línea «'+(name||'sin nombre')+'»: faltan datos.');r.scrollIntoView();return}
      data.push({name,qty,price,amount,kg:!!r.dataset.kg,pid:r.querySelector('.p').value})}
    if(!data.length){alert('No hay líneas para guardar.');return}
    const total=num($('#tt').value)??round(data.reduce((a,i)=>a+i.amount,0));
    if(S.purchases.some(p=>p.store===st&&p.date===date&&Math.abs(p.total-total)<.015)&&!confirm('Ya hay una compra de ese súper, fecha e importe. ¿Guardar otra vez?'))return;
    const bought=new Set();
    for(const i of data){
      let p=i.pid?prod(i.pid):match(st,i.name);
      if(!p){p={id:uid(),name:i.name,brand:i.kg?'Precio por kg':'',barcode:'',cat:i.kg?'Frescos':CATS[0],photo:'',prices:{}};S.products.push(p)}
      const k=aliasKey(st,i.name);p.alias=[...new Set([...(p.alias||[]),k])];
      setPriceAt(p,st,i.price,date);bought.add(p.id);i.label=p.name;
    }
    S.purchases.push({id:uid(),date,store:st,total,items:data.map(i=>({name:i.label,qty:i.qty,price:i.price,amount:i.amount}))});
    S.purchases.sort((a,b)=>a.date.localeCompare(b.date));
    if(S.list.some(l=>bought.has(l.pid))&&confirm('¿Quitar de la lista los productos que aparecen en el ticket?'))S.list=S.list.filter(l=>!bought.has(l.pid));
    S.store=st;close();tab='gasto';commit();
  };
}
function setPriceAt(p,st,v,date){const h=p.prices[st]||(p.prices[st]=[]),x=h.find(e=>e.date===date);if(x)x.p=v;else{h.push({p:v,date});h.sort((a,b)=>a.date.localeCompare(b.date))}}
