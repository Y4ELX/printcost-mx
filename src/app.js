import {calculate,defaults} from './cost.js';
import {gramsFromLength,parseGcode} from './gcode.js';
const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n);
const fmt=(n,d=2)=>Number(n).toLocaleString('es-MX',{maximumFractionDigits:d});
let state={...defaults}, meta=null, result=null, filename='', worker=null;
const storageKey='printcost-mx-v1';
const transient=['grams','hours','pieces','waste','measuredKwh','custom'];
try {const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');for(const key of Object.keys(defaults))if(!transient.includes(key)&&key in saved)state[key]=saved[key];}catch{}
const groups={
 job:[['grams','Consumo total de filamento (g)'],['hours','Tiempo total de impresión (h)'],['pieces','Piezas que contiene este archivo'],['waste','Filamento extra no incluido (g)']],
 profile:[['printer','Impresora','text'],['material','Material','text'],['rollPrice','Precio del rollo (MXN)'],['rollWeight','Peso neto del rollo (g)'],['density','Densidad (g/cm³)'],['diameter','Diámetro (mm)']],
 energy:[['rate','Costo CFE (MXN/kWh)'],['watts','Potencia promedio (W)'],['accessoryWatts','Accesorios en uso (W)'],['warmupWh','Precalentamiento extra (Wh)'],['measuredKwh','Consumo real (kWh)','number','Opcional; sustituye la potencia estimada.'],['printerPrice','Precio de la impresora (MXN)'],['residual','Valor residual (MXN)'],['life','Vida útil estimada (h)'],['maintenance','Mantenimiento (MXN/h)'],['overheadRate','Gastos generales (MXN/h)']],
 work:[['laborRate','Tu mano de obra (MXN/h)'],['prep','Preparación activa (min)'],['finish','Acabado y empaquetado (min)'],['design','Diseño / modificación (min)'],['retryLabor','Trabajo repetible por intento (min)'],['failure','Probabilidad de fallo (%)'],['consumables','Consumibles por pedido (MXN)'],['packaging','Empaque por pedido (MXN)'],['license','Licencia por pedido (MXN)'],['shipping','Envío por pedido (MXN)']],
 policy:[['margin','Margen objetivo (%)'],['machineProfit','Utilidad mínima por hora máquina (MXN)'],['minProfit','Utilidad mínima por pedido (MXN)'],['rounding','Redondeo hacia arriba (MXN)'],['fee','Comisión del cobro (%)'],['fixedFee','Comisión fija (MXN)'],['tax','IVA de la venta (%)','number','0 para simulación sin IVA; 16 tasa general.']],
 'custom-field':[['custom','Tu precio final al cliente (MXN)','number','Vacío = precio recomendado.']]
};
for(const [section,fields] of Object.entries(groups)){
 for(const [key,label,type='number',hint] of fields){
  const container=document.createElement('div');container.className='field';
  const l=document.createElement('label');l.htmlFor=key;l.textContent=label;
  const input=document.createElement('input');input.id=key;input.type=type;input.value=state[key];if(type==='number'){input.min=key==='pieces'?1:0;input.step=key==='pieces'?1:'any';if(['margin','failure','fee'].includes(key))input.max=99.99;input.inputMode='decimal';}
  input.addEventListener('input',()=>{state[key]=input.value;if(key==='grams')$('source').textContent='Peso editado manualmente.';if(['density','diameter'].includes(key)&&meta?.grams==null&&meta?.lengthMm>0){updateConverted();}save();render();});
  container.append(l,input);if(hint){const small=document.createElement('small');small.textContent=hint;container.append(small);}$(section).append(container);
 }
}
function set(key,value){state[key]=value;$(key).value=value;}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(Object.fromEntries(Object.entries(state).filter(([k])=>!transient.includes(k)))));}catch{}}
const labels={material:['Filamento','#8ca655'],electricity:['Electricidad','#5f9db8'],depreciation:['Desgaste','#857db9'],maintenance:['Mantenimiento','#a8aa82'],overhead:['Gastos generales','#7f8d91'],repeatedLabor:['Trabajo repetible','#d3a166'],labor:['Trabajo activo','#d0a55d'],consumables:['Consumibles','#8f9b9c'],packaging:['Empaque','#acb4a6'],license:['Licencia','#957f99'],shipping:['Envío','#79a0a0'],risk:['Reserva por fallos','#d28065']};
function render(){
  try{result=calculate(state);}catch(e){result=null;$('alert').textContent=(state.grams===''||state.hours==='')?'Importa un G-code o introduce sus gramos y duración manualmente.':e.message;$('alert').className='warning';}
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
function updateConverted(){
 if(!meta?.lengthMm)return;
 const density=Number(state.density),diameter=Number(state.diameter);
 if(density>0&&diameter>0){set('grams',Number(gramsFromLength(meta.lengthMm,density,diameter).toFixed(3)));$('source').textContent='Peso estimado a partir de '+fmt(meta.lengthMm/1000,3)+' m de filamento, diámetro y densidad editables.';}
 else set('grams','');
}
function applyMeta(m,name){
 meta=m;filename=name;$('file-title').textContent=name;$('file-sub').textContent='Archivo analizado · elige otro para reemplazarlo';
 $('metadata').hidden=false;$('metadata').textContent=[m.slicer,m.layers?m.layers+' capas':null,m.layerHeight?m.layerHeight+' mm de capa':null,m.material].filter(Boolean).join(' · ');
 set('grams','');set('hours',m.seconds?Number((m.seconds/3600).toFixed(6)):'');set('custom','');set('pieces',1);set('waste',0);set('measuredKwh','');
 if(m.material)set('material',m.material);
 if(m.density)set('density',m.density);
 else if(m.material){const density={PLA:1.24,PETG:1.27,ABS:1.04,ASA:1.07,TPU:1.21,PA:1.14};const guessed=density[m.material.toUpperCase()];if(guessed)set('density',guessed);}
 if(m.diameter)set('diameter',m.diameter);
 if(m.grams>0){set('grams',m.grams);$('source').textContent='Peso y duración según metadatos del slicer; verifica con tu laminador.';}
 else if(m.lengthMm>0)updateConverted();else $('source').textContent='Completa el consumo manualmente.';
 $('status').textContent=m.warnings.length?m.warnings.join(' '):'Metadatos importados. Confirma el precio de tu filamento y la tarifa eléctrica.';
 $('status').className=m.warnings.length?'warning':'subtle';render();
}
function upload(file){
 if(!file)return;
 if(file.size>150*1024*1024){$('status').textContent='El archivo supera el límite de 150 MB.';$('status').className='warning';return;}
 if(worker)worker.terminate();meta=null;filename='';set('grams','');set('hours','');set('custom','');set('measuredKwh','');$('metadata').hidden=true;$('source').textContent='';render();
 $('status').textContent='Analizando '+file.name+'…';$('status').className='subtle';$('file-title').textContent=file.name;
 worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
 worker.onmessage=({data})=>{if(data.error){$('status').textContent=data.error;$('status').className='warning';}else applyMeta(data.meta,file.name);worker.terminate();worker=null;};
 worker.onerror=()=>{$('status').textContent='No se pudo leer el archivo. Introduce los datos manualmente.';$('status').className='warning';worker?.terminate();worker=null;};worker.postMessage(file);
}
$('file').addEventListener('change',e=>{upload(e.target.files[0]);e.target.value='';});
$('drop').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click();}});
for(const ev of ['dragover','dragenter'])$('drop').addEventListener(ev,e=>{e.preventDefault();$('drop').classList.add('dragging');});
$('drop').addEventListener('dragleave',()=>$('drop').classList.remove('dragging'));
$('drop').addEventListener('drop',e=>{e.preventDefault();$('drop').classList.remove('dragging');upload(e.dataTransfer.files[0]);});
$('demo').addEventListener('click',()=>{worker?.terminate();worker=null;applyMeta(parseGcode('; generated by OrcaSlicer\n; total filament used [g] = 120\n; estimated printing time (normal mode) = 5h\n; filament_type = PLA\n; filament_density = 1.24\n; layer_height = 0.2\n; total layers count = 360'),'Ejemplo — 120 g, 5 h');});
$('use').addEventListener('click',()=>{if(result){set('custom',Number(result.suggestion.final.toFixed(2)));render();}});
$('reset').addEventListener('click',()=>{if(!confirm('¿Restablecer la cotización y los valores guardados?'))return;worker?.terminate();worker=null;meta=null;filename='';for(const [k,v] of Object.entries(defaults))set(k,v);save();$('file-title').textContent='Arrastra tu archivo G-code';$('file-sub').textContent='o haz clic para elegirlo · hasta 150 MB';$('metadata').hidden=true;$('source').textContent='';$('status').textContent='El archivo se analiza en tu dispositivo; no se envía a un servidor.';$('status').className='subtle';render();});
$('export').addEventListener('click',()=>{if(!result)return;const q=result.custom;const rows=[['Cotización PrintCost MX','MXN'],['Archivo',filename||'Manual'],['Piezas',state.pieces],['Gramos',state.grams],['Horas',state.hours],...Object.entries(result.costs).map(([k,v])=>[labels[k][0],v.toFixed(2)]),['Costo total',result.cost.toFixed(2)],['Precio recomendado',result.suggestion.final.toFixed(2)],['Precio elegido',q.final.toFixed(2)],['IVA',q.tax.toFixed(2)],['Comisiones',q.commission.toFixed(2)],['Utilidad antes de ISR',q.profit.toFixed(2)]];
 const csv=rows.map(row=>row.map(v=>{let s=String(v);if(/^[=+@\-]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download='cotizacion-printcost-mx.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
render();
