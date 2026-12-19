import {gramsFromLength} from './gcode.js';

const materialDensities={PLA:1.24,PETG:1.27,ABS:1.04,ASA:1.07,TPU:1.21,PA:1.14};
const positive=value=>value!==''&&value!=null&&Number.isFinite(Number(value))&&Number(value)>0;
export function plateValues(plate,profile){
 const m=plate.meta??{};
 const material=m.material?.trim().toUpperCase();
 const distinctMaterial=material&&material!==profile.material?.trim().toUpperCase();
 const density=m.density||(distinctMaterial?materialDensities[material]:null)||Number(profile.density);
 const diameter=m.diameter||Number(profile.diameter);
 const grams=plate.gramsOverride!==undefined?plate.gramsOverride:
   positive(m.grams)?m.grams:positive(m.lengthMm)&&positive(density)&&positive(diameter)?gramsFromLength(m.lengthMm,density,diameter):'';
 const hours=plate.hoursOverride!==undefined?plate.hoursOverride:positive(m.seconds)?m.seconds/3600:'';
 return {grams,hours};
}
export function aggregatePlates(plates,profile){
 const values=plates.map(p=>plateValues(p,profile));
 const ready=plates.length>0&&plates.every((p,i)=>p.status==='ready'&&positive(values[i].grams)&&positive(values[i].hours));
 const sum=key=>plates.length&&plates.every((p,i)=>p.status==='ready'&&positive(values[i][key]))?values.reduce((a,v)=>a+Number(v[key]),0):'';
 const materials=[...new Set(plates.map(p=>p.meta?.material?.trim().toUpperCase()).filter(Boolean))];
 return {grams:sum('grams'),hours:sum('hours'),plateCount:plates.length||1,ready,materials};
}
