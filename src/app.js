import {calculate,defaults} from './cost.js';
import {parseGcode} from './gcode.js';
import {plateValues,aggregatePlates} from './plates.js';
const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n);
const fmt=(n,d=2)=>Number(n).toLocaleString('es-MX',{maximumFractionDigits:d});
let state={...defaults}, result=null, worker=null, activePlate=null, plates=[], nextId=1;
const storageKey='printcost-mx-v1';
const transient=['grams','hours','pieces','plateCount','waste','measuredKwh','custom'];
try {const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');for(const key of Object.keys(defaults))if(!transient.includes(key)&&key in saved)state[key]=saved[key];}catch{}
const groups={
 job:[['grams','Consumo total de filamento (g)'],['hours','Tiempo total de impresión (h)'],['pieces','Piezas finales del pedido'],['waste','Filamento extra no incluido (g)']],
 profile:[['printer','Impresora','text'],['material','Material','text'],['rollPrice','Precio del rollo (MXN)'],['rollWeight','Peso neto del rollo (g)'],['density','Densidad (g/cm³)'],['diameter','Diámetro (mm)']],
 energy:[['rate','Costo CFE (MXN/kWh)'],['watts','Potencia promedio (W)'],['accessoryWatts','Accesorios en uso (W)'],['warmupWh','Precalentamiento extra por placa (Wh)'],['measuredKwh','Consumo real (kWh)','number','Total de todas las placas; sustituye la potencia estimada.'],['printerPrice','Precio de la impresora (MXN)'],['residual','Valor residual (MXN)'],['life','Vida útil estimada (h)'],['maintenance','Mantenimiento (MXN/h)'],['overheadRate','Gastos generales (MXN/h)']],
 work:[['laborRate','Tu mano de obra (MXN/h)'],['prep','Preparación por placa (min)'],['finish','Acabado y empaquetado del pedido (min)'],['design','Diseño / modificación (min)'],['retryLabor','Trabajo repetible por placa e intento (min)'],['failure','Probabilidad de fallo (%)'],['consumables','Consumibles por pedido (MXN)'],['packaging','Empaque por pedido (MXN)'],['license','Licencia por pedido (MXN)'],['shipping','Envío por pedido (MXN)']],
 policy:[['margin','Margen objetivo (%)'],['machineProfit','Utilidad mínima por hora máquina (MXN)'],['minProfit','Utilidad mínima por pedido (MXN)'],['rounding','Redondeo hacia arriba (MXN)'],['fee','Comisión del cobro (%)'],['fixedFee','Comisión fija (MXN)'],['tax','IVA de la venta (%)','number','0 para simulación sin IVA; 16 tasa general.']],
 'custom-field':[['custom','Tu precio final al cliente (MXN)','number','Vacío = precio recomendado.']]
};
for(const [section,fields] of Object.entries(groups)){
 for(const [key,label,type='number',hint] of fields){
  const container=document.createElement('div');container.className='field';
  const l=document.createElement('label');l.htmlFor=key;l.textContent=label;
  const input=document.createElement('input');input.id=key;input.type=type;input.value=state[key];if(type==='number'){input.min=key==='pieces'?1:0;input.step=key==='pieces'?1:'any';if(['margin','failure','fee'].includes(key))input.max=99.99;input.inputMode='decimal';}
  input.addEventListener('input',()=>{state[key]=input.value;if(key==='grams')$('source').textContent='Peso editado manualmente.';if(['density','diameter','material'].includes(key)&&plates.length){renderPlates();syncTotals();}save();render();});
  container.append(l,input);if(hint){const small=document.createElement('small');small.textContent=hint;container.append(small);}$(section).append(container);
 }
}
function set(key,value){state[key]=value;if($(key))$(key).value=value;}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(Object.fromEntries(Object.entries(state).filter(([k])=>!transient.includes(k)))));}catch{}}
const labels={material:['Filamento','#8ca655'],electricity:['Electricidad','#5f9db8'],depreciation:['Desgaste','#857db9'],maintenance:['Mantenimiento','#a8aa82'],overhead:['Gastos generales','#7f8d91'],repeatedLabor:['Trabajo repetible','#d3a166'],labor:['Trabajo activo','#d0a55d'],consumables:['Consumibles','#8f9b9c'],packaging:['Empaque','#acb4a6'],license:['Licencia','#957f99'],shipping:['Envío','#79a0a0'],risk:['Reserva por fallos','#d28065']};
function render(){
  try{if(plates.length&&!aggregatePlates(plates,state).ready)throw new Error('Completa los gramos y horas de todas las placas o elimina las que no necesites.');result=calculate(state);}catch(e){result=null;$('alert').textContent=(!plates.length&&(state.grams===''||state.hours===''))?'Importa un G-code o introduce sus gramos y duración manualmente.':e.message;$('alert').className='warning';}
  const map={cost:result?.cost,'unit-cost':result?.unitCost,kwh:result?.kwh,breakeven:result?.breakeven.final,suggested:result?.suggestion.final,'suggested-profit':result?.suggestion.profit,'suggested-hour':result?.suggestion.profitPerHour,profit:result?.custom.profit,margin:result?.custom.margin};
  for(const [id,value] of Object.entries(map))$(id).textContent=value==null?'—':id==='margin'?fmt(value,1)+'%':id==='kwh'?fmt(value,3)+' kWh':id==='unit-cost'?money(value)+' / pieza':money(value);
  $('legend').replaceChildren();$('breakdown').replaceChildren();$('scenarios').replaceChildren();
  $('export').disabled=$('use').disabled=!result;
  if(!result){$('why').textContent='';$('price-info').textContent='';return;}
  for(const [key,value] of Object.entries(result.costs)){
    if(!value)continue;const [label,color]=labels[key];const row=document.createElement('div');row.className='legend-row';
    const span=document.createElement('span'), swatch=document.createElement('i'), amount=document.createElement('b');swatch.className='swatch';swatch.style.background=color;span.append(swatch,label);amount.textContent=money(value);row.append(span,amount);$('legend').append(row);
    const bar=document.createElement('div');bar.style.width=(value/result.cost*100)+'%';bar.style.background=color;$('breakdown').append(bar);
  }
  $('why').textContent='Objetivo: '+state.margin+'% de margen y al menos '+money(result.targetProfit)+' de utilidad, según horas de máquina y mínimo por pedido.';
  for(const scenario of result.scenarios){const b=document.createElement('button');b.className='secondary';b.textContent=money(scenario.final);const title=document.createElement('span');title.textContent=scenario.label+'% objetivo';b.append(title);b.addEventListener('click',()=>{set('custom',Number(scenario.final.toFixed(2)));render();});$('scenarios').append(b);}
  const q=result.custom;$('price-info').textContent='Subtotal '+money(q.subtotal)+' · IVA '+money(q.tax)+' · Comisión '+money(q.commission)+' · '+money(q.unit)+' por pieza';
  $('alert').textContent=q.profit < -0.005?'Estás cobrando por debajo de tu costo y comisiones.':q.profit+0.005<result.targetProfit?'La utilidad no cubre tu objetivo mínimo por pedido y hora de máquina.':'';
  $('alert').className=$('alert').textContent?'warning':'';
}
function syncTotals(){
 const a=aggregatePlates(plates,state);
 set('plateCount',a.plateCount);
 if(plates.length){set('grams',a.grams===''?'':Number(a.grams.toFixed(4)));set('hours',a.hours===''?'':Number(a.hours.toFixed(6)));}
 else {set('grams','');set('hours','');}
 $('grams').readOnly=$('hours').readOnly=plates.length>0;
 $('source').textContent=plates.length?'Totales de las placas; edita el peso y tiempo individual arriba. Una placa no equivale necesariamente a una pieza final.':'';
 $('plate-count').textContent=plates.length?plates.length+' '+(plates.length===1?'placa':'placas'):'G-code';
 $('file-title').textContent=plates.length?'Añadir más G-code':'Añade tus archivos G-code';
 $('plate-warning').hidden=a.materials.length<2;
 $('plate-warning').textContent=a.materials.length>1?'Materiales distintos ('+a.materials.join(', ')+'). Usa un precio por gramo promedio ponderado para todo el pedido.':'';
}
function invalidateJobPrice(){
 set('custom','');set('measuredKwh','');
}
function renderPlates(){
 $('plates').replaceChildren();
 plates.forEach((plate,index)=>{
  const row=document.createElement('article');row.className='plate';
  const heading=document.createElement('div');heading.className='plate-heading';
  const info=document.createElement('div'),title=document.createElement('strong'),desc=document.createElement('small');
  title.textContent='Placa '+(index+1)+' · '+plate.name;
  desc.textContent=plate.status==='queued'?'En cola…':plate.status==='processing'?'Analizando…':plate.error?'No se pudo analizar; completa los datos manualmente.':[plate.meta?.slicer,plate.meta?.material,plate.meta?.layers?plate.meta.layers+' capas':null].filter(Boolean).join(' · ')||'Datos manuales';
  info.append(title,desc);
  const remove=document.createElement('button');remove.type='button';remove.className='secondary plate-remove';remove.textContent='Quitar';remove.setAttribute('aria-label','Quitar placa '+(index+1));
  remove.addEventListener('click',()=>{if(activePlate===plate){worker?.terminate();worker=null;activePlate=null;}plates=plates.filter(p=>p!==plate);invalidateJobPrice();renderPlates();syncTotals();render();processQueue();});
  heading.append(info,remove);row.append(heading);
  if(plate.status==='ready'){
   const fields=document.createElement('div');fields.className='fields plate-fields';const vals=plateValues(plate,state);
   for(const [key,label] of [['grams','Filamento (g)'],['hours','Duración (h)']]){
    const field=document.createElement('div');field.className='field';const l=document.createElement('label');const input=document.createElement('input');
    input.id='plate-'+plate.id+'-'+key;input.type='number';input.min='0';input.step='any';input.inputMode='decimal';input.value=vals[key]===''?'':Number(Number(vals[key]).toFixed(key==='grams'?4:6));l.htmlFor=input.id;l.textContent=label;
    input.addEventListener('input',()=>{plate[key+'Override']=input.value;invalidateJobPrice();syncTotals();render();});field.append(l,input);fields.append(field);
   }
   row.append(fields);
   const warnings=[plate.error,...(plate.meta?.warnings??[])].filter(Boolean);
   if(warnings.length){const note=document.createElement('p');note.className='subtle';note.textContent=warnings.join(' ');row.append(note);}
  }
  $('plates').append(row);
 });
 const pending=plates.filter(p=>p.status!=='ready').length;
 $('status').textContent=pending?'Analizando '+pending+' '+(pending===1?'archivo':'archivos')+'…':plates.length?'Revisa los valores de cada placa. Los archivos no salen de tu dispositivo.':'Los archivos se analizan en tu dispositivo; no se envían a un servidor.';
 $('status').className='subtle';
}
function completePlate(plate,m,error){
 if(activePlate!==plate)return;
 worker?.terminate();worker=null;activePlate=null;plate.status='ready';plate.meta=m;plate.error=error;delete plate.file;
 if(m&&plates[0]===plate){if(m.material)set('material',m.material);if(m.density)set('density',m.density);if(m.diameter)set('diameter',m.diameter);}
 renderPlates();syncTotals();render();processQueue();
}
function processQueue(){
 if(activePlate)return;
 const plate=plates.find(p=>p.status==='queued');if(!plate)return;
 activePlate=plate;plate.status='processing';renderPlates();
 try{
  worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  worker.onmessage=({data})=>completePlate(plate,data.meta??null,data.error??'');
  worker.onerror=()=>completePlate(plate,null,'No se pudo leer el archivo.');
  worker.postMessage(plate.file);
 }catch{completePlate(plate,null,'No se pudo iniciar el análisis.');}
}
function upload(files){
 const incoming=Array.from(files);if(!incoming.length)return;
 const rejected=[];
 for(const file of incoming){
  if(file.size>150*1024*1024){rejected.push(file.name);continue;}
  plates.push({id:nextId++,name:file.name,file,status:'queued'});
 }
 if(incoming.length!==rejected.length){invalidateJobPrice();renderPlates();syncTotals();render();processQueue();}
 if(rejected.length){$('status').textContent='No se añadieron archivos de más de 150 MB: '+rejected.join(', ');$('status').className='warning';}
}
function clearPlates(){
 worker?.terminate();worker=null;activePlate=null;plates=[];renderPlates();syncTotals();
}
$('file').addEventListener('change',e=>{upload(e.target.files);e.target.value='';});
$('drop').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click();}});
for(const ev of ['dragover','dragenter'])$('drop').addEventListener(ev,e=>{e.preventDefault();$('drop').classList.add('dragging');});
$('drop').addEventListener('dragleave',()=>$('drop').classList.remove('dragging'));
$('drop').addEventListener('drop',e=>{e.preventDefault();$('drop').classList.remove('dragging');upload(e.dataTransfer.files);});
$('demo').addEventListener('click',()=>{clearPlates();invalidateJobPrice();for(const [name,grams,hours] of [['Ejemplo A.gcode',120,5],['Ejemplo B.gcode',65,3],['Ejemplo C.gcode',40,2]])plates.push({id:nextId++,name,status:'ready',meta:parseGcode('; generated by OrcaSlicer\n; total filament used [g] = '+grams+'\n; estimated printing time (normal mode) = '+hours+'h\n; filament_type = PLA\n; filament_density = 1.24')});renderPlates();syncTotals();render();});
$('use').addEventListener('click',()=>{if(result){set('custom',Number(result.suggestion.final.toFixed(2)));render();}});
$('reset').addEventListener('click',()=>{if(!confirm('¿Restablecer la cotización y los valores guardados?'))return;clearPlates();for(const [k,v] of Object.entries(defaults))set(k,v);save();render();});
$('export').addEventListener('click',()=>{if(!result)return;const q=result.custom;const rows=[['Cotización PrintCost MX','MXN'],['Placas',state.plateCount],...plates.flatMap((plate,i)=>{const v=plateValues(plate,state);return [['Placa '+(i+1),plate.name],['Gramos placa '+(i+1),v.grams],['Horas placa '+(i+1),v.hours]];}),['Piezas',state.pieces],['Gramos',state.grams],['Horas',state.hours],...Object.entries(result.costs).map(([k,v])=>[labels[k][0],v.toFixed(2)]),['Costo total',result.cost.toFixed(2)],['Precio recomendado',result.suggestion.final.toFixed(2)],['Precio elegido',q.final.toFixed(2)],['IVA',q.tax.toFixed(2)],['Comisiones',q.commission.toFixed(2)],['Utilidad antes de ISR',q.profit.toFixed(2)]];
 const csv=rows.map(row=>row.map(v=>{let s=String(v);if(/^[=+@\-]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download='cotizacion-printcost-mx.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
render();
