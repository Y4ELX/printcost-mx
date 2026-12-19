import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregatePlates,plateValues} from '../src/plates.js';
import {calculate,defaults} from '../src/cost.js';
import {parseGcode,gramsFromLength} from '../src/gcode.js';
const plate=(g,h,material='PLA')=>({status:'ready',meta:parseGcode('; total filament used [g] = '+g+'\n; estimated printing time (normal mode) = '+h+'h\n; filament_type = '+material)});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
test('three plates combine into a single finished piece; deleting one recalculates',()=>{
 const plates=[plate(120,5),plate(65,3),plate(40,2)];
 const a=aggregatePlates(plates,defaults);
 assert.deepEqual(a,{grams:225,hours:10,plateCount:3,ready:true,materials:['PLA']});
 const quote=calculate({...defaults,...a,pieces:1,rollPrice:320,warmupWh:30,retryLabor:2,prep:10,finish:5,packaging:5});
 near(quote.costs.material,72);near(quote.kwh,1.09);near(quote.costs.depreciation,9);
 near(quote.costs.labor,35);near(quote.costs.repeatedLabor,6);near(quote.costs.packaging,5);
 near(quote.unitCost,quote.cost);
 plates.splice(1,1);const b=aggregatePlates(plates,defaults);assert.equal(b.grams,160);assert.equal(b.hours,7);assert.equal(b.plateCount,2);
});
test('incomplete or pending plates prevent showing incomplete totals',()=>{
 const plates=[plate(120,5),{status:'queued'}];let a=aggregatePlates(plates,defaults);assert.equal(a.ready,false);assert.equal(a.grams,'');assert.equal(a.hours,'');
 plates[1]={status:'ready',meta:parseGcode('G1 X30 E2')};
 a=aggregatePlates(plates,defaults);assert.equal(a.ready,false);
 plates[1].gramsOverride='40';plates[1].hoursOverride='2.5';
 a=aggregatePlates(plates,defaults);assert.equal(a.ready,true);assert.equal(a.grams,160);assert.equal(a.hours,7.5);
});
test('converts each length using its own metadata, supports manual correction and changing density',()=>{
 const p={status:'ready',meta:parseGcode(';TIME:3600\n;Filament used: 2m\n;filament_type = PLA\n;filament_diameter = 1.75')};
 near(plateValues(p,{...defaults,density:1.3}).grams,gramsFromLength(2000,1.3,1.75));
 p.gramsOverride='35';assert.equal(plateValues(p,defaults).grams,'35');
 const a=aggregatePlates([p,plate(11,2,'PETG')],defaults);assert.equal(a.grams,46);assert.deepEqual(a.materials,['PLA','PETG']);
});
test('measured power covers the whole job and does not repeat per-plate warmup',()=>{
 const a=aggregatePlates([plate(20,1),plate(20,1),plate(20,1)],defaults);
 const r=calculate({...defaults,...a,warmupWh:50,measuredKwh:.7});near(r.kwh,.7);
 assert.throws(()=>calculate({...defaults,...a,plateCount:0}));
});
