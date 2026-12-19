const numeric=/^[+]?\d+(?:\.\d+)?$/;
function list(value){
  const parts=value.trim().split(/\s*,\s*/);
  return parts.every(v=>numeric.test(v))?parts.map(Number):null;
}
const sum=a=>a?.reduce((s,n)=>s+n,0);
export function timeSeconds(value) {
  const v=value.trim();
  if(numeric.test(v)) return Number(v);
  if(/^\d+:\d{2}:\d{2}$/.test(v)){const [h,m,s]=v.split(':').map(Number);return h*3600+m*60+s;}
  let t=0, count=0;
  const units={d:86400,h:3600,m:60,s:1};
  for(const m of v.matchAll(/(\d+(?:\.\d+)?)\s*([dhms])(?:ays?|ours?|in(?:utes?)?|ec(?:onds?)?)?/gi)){t+=+m[1]*units[m[2].toLowerCase()];count++;}
  return count?t:null;
}
export function gramsFromLength(mm,density,diameter) {
  return mm*Math.PI*(diameter/2)**2*density/1000;
}
export function parseGcode(content) {
  if(typeof content!=='string'||content.includes('\0')) throw new Error('Solo se admite G-code de texto, no archivos binarios.');
  const meta={slicer:'No identificado',seconds:null,grams:null,lengthMm:null,material:null,density:null,diameter:null,layerHeight:null,layers:null,warnings:[],massSource:null,timeSource:null};
  let weightTotal=null,weights=null,lengthTotal=null,lengths=null,rank=0,commands=0,tools=new Set(),multiMaterial=false;
  for(const line of content.split(/\r?\n/)){
    const s=line.trim();
    if(!s.startsWith(';')) {
      if(/^(?:N\d+\s+)?[GMT]\d+\b/i.test(s)) commands++;
      const tool=s.match(/^T(\d+)\b/i);if(tool)tools.add(+tool[1]);
      continue;
    }
    if(meta.slicer==='No identificado'){
      const brand=s.match(/\b(OrcaSlicer|PrusaSlicer|BambuStudio|Bambu Studio|Creality Print|Creality_Print|Cura_SteamEngine|UltiMaker Cura|Cura|SuperSlicer)\b/i);
      if(brand)meta.slicer=brand[1].replaceAll('_',' ');
    }
    const pair=s.match(/^;\s*([^:=]+?)\s*[:=]\s*(.*?)\s*$/);
    if(!pair)continue;
    const k=pair[1].toLowerCase().replace(/\s+/g,' '), v=pair[2];
    if(/^(total estimated time|estimated printing time \(normal mode\)|estimated printing time|print time|time)$/.test(k)){
      const t=timeSeconds(v), r=k==='time'?1:2;
      if(t>0&&r>=rank){meta.seconds=t;meta.timeSource=pair[1];rank=r;}
    }
    if(/^(total filament (?:used|weight) \[g\]|filament (?:used|weight) \[g\])$/.test(k)){
      const a=list(v);if(a){if(a.length>1)multiMaterial=true;if(k.startsWith('total'))weightTotal=sum(a);else weights=a;}
    }
    if(/^(total filament (?:used|length) \[mm\]|filament (?:used|length) \[mm\])$/.test(k)){
      const a=list(v);if(a){if(a.length>1)multiMaterial=true;if(k.startsWith('total'))lengthTotal=sum(a);else lengths=a;}
    }
    if(k==='filament used'){
      const parsed=v.split(',').map(a=>a.trim().match(/^(\d+(?:\.\d+)?)\s*(mm|m|g)$/i));
      if(parsed.every(Boolean)&&parsed.length){if(parsed.length>1)multiMaterial=true;const units=parsed.map(a=>a[2].toLowerCase());if(units.every(u=>u==='g'))weights=parsed.map(a=>+a[1]);else if(units.every(u=>u==='mm'||u==='m'))lengths=parsed.map(a=>+a[1]*(a[2]==='m'?1000:1));}
    }
    if(k==='filament_type'||k==='material type'||k==='filament type') {meta.material=v.replace(/"/g,'');if(/[;,]/.test(v))multiMaterial=true;}
    if(k==='filament_density'||k==='filament_diameter'){const a=list(v);if(a?.length===1 && a[0]>0)meta[k==='filament_density'?'density':'diameter']=a[0];else if(a?.length>1)multiMaterial=true;}
    if(k==='layer height'||k==='layer_height')meta.layerHeight=Number(v)||null;
    if(['layer_count','total layers count','total layer number','total layer count'].includes(k))meta.layers=Number(v)||null;
  }
  if(!commands && !meta.seconds && !weightTotal && !weights && !lengthTotal && !lengths) throw new Error('No se encontraron instrucciones ni metadatos de impresión.');
  meta.grams=weightTotal??sum(weights)??null; meta.lengthMm=lengthTotal??sum(lengths)??null;
  if(meta.grams>0)meta.massSource='Peso del laminador';
  else if(meta.lengthMm>0)meta.massSource='Conversión de longitud y densidad';
  else meta.warnings.push('No hay consumo de filamento en los metadatos: introduce los gramos de tu slicer.');
  if(!meta.seconds)meta.warnings.push('No hay duración estimada: introduce las horas que indica tu slicer. No se infiere tiempo de movimientos.');
  if(multiMaterial||tools.size>1)meta.warnings.push('Posible impresión multicolor/multimaterial: revisa el costo; se usa un precio por gramo promedio ponderado.');
  return meta;
}
