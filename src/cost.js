export const defaults = {
  printer:'Creality Ender-3 V3 SE', material:'PLA', rollPrice:350, rollWeight:1000,
  density:1.24, diameter:1.75, printerPrice:4500, residual:0, life:5000,
  maintenance:1, watts:100, warmupWh:0, accessoryWatts:0, rate:1.5,
  measuredKwh:'', grams:'', hours:'', plateCount:1, pieces:1, waste:0, laborRate:60,
  prep:10, finish:5, design:0, retryLabor:0, packaging:5, consumables:0,
  license:0, shipping:0, overheadRate:0, failure:10, fee:0, fixedFee:0,
  tax:0, margin:40, machineProfit:5, minProfit:20, rounding:5, custom:''
};
const nonnegative = (value,key) => {
  if (value === '' || value == null || !Number.isFinite(Number(value)) || +value < 0)
    throw new Error('Revisa el campo '+key+'.');
  return +value;
};
export function calculate(raw) {
  const x={...defaults,...raw}, p={};
  for (const key of Object.keys(defaults)) {
    if (typeof defaults[key]==='number'|| ['grams','hours'].includes(key)) p[key]=nonnegative(x[key],key);
  }
  if (!p.grams || !p.hours || !p.rollWeight || !p.life || !Number.isInteger(p.pieces) || p.pieces<1 || !Number.isInteger(p.plateCount) || p.plateCount<1)
    throw new Error('Indica gramos, horas, peso del rollo, vida útil y cantidad de piezas válidos.');
  if (p.residual>p.printerPrice || p.failure>=100 || p.margin>=100 || p.fee>=100 || p.tax>100)
    throw new Error('Revisa los porcentajes y valor residual.');
  const kwh=x.measuredKwh!=='' ? nonnegative(x.measuredKwh,'kWh medidos') :
    ((p.watts+p.accessoryWatts)*p.hours+p.warmupWh*p.plateCount)/1000;
  const costs={
    material:(p.grams+p.waste)*p.rollPrice/p.rollWeight,
    electricity:kwh*p.rate,
    depreciation:(p.printerPrice-p.residual)*p.hours/p.life,
    maintenance:p.maintenance*p.hours,
    overhead:p.overheadRate*p.hours,
    repeatedLabor:p.retryLabor*p.plateCount*p.laborRate/60,
    labor:(p.prep*p.plateCount+p.finish+p.design)*p.laborRate/60,
    consumables:p.consumables, packaging:p.packaging, license:p.license, shipping:p.shipping
  };
  const repeatable=costs.material+costs.electricity+costs.depreciation+costs.maintenance+costs.overhead+costs.repeatedLabor;
  costs.risk=repeatable*p.failure/(100-p.failure);
  const cost=Object.values(costs).reduce((a,b)=>a+b,0), vat=p.tax/100, fee=p.fee/100;
  // Fees charged on the final customer payment including tax; margin is on net revenue.
  const factor=1-fee*(1+vat);
  if(factor<=0 || factor-p.margin/100<=0) throw new Error('La comisión e IVA no permiten ese margen.');
  const quote=(net)=> {
    const subtotal=net, final=net*(1+vat), commission=final*fee+p.fixedFee;
    const profit=net-cost-commission;
    return {subtotal,final,commission,tax:final-net,profit,margin:net?profit/net*100:0,unit:final/p.pieces,profitPerHour:profit/p.hours};
  };
  const round=(n)=>p.rounding?Math.ceil((n-1e-9)/p.rounding)*p.rounding:n;
  const fromMargin=(m)=> (cost+p.fixedFee)/(factor-m/100);
  const breakeven=quote((cost+p.fixedFee)/factor);
  const targetProfit=Math.max(p.minProfit,p.machineProfit*p.hours);
  const suggestion=quote(round(Math.max(fromMargin(p.margin),(cost+p.fixedFee+targetProfit)/factor)*(1+vat))/(1+vat));
  const scenarios=[20,40,60].filter(m=>factor>m/100).map(m=>({label:m, ...quote(round(fromMargin(m)*(1+vat))/(1+vat))}));
  const custom=x.custom===''?suggestion:quote(nonnegative(x.custom,'precio final')/(1+vat));
  return {cost,costs,kwh,suggestion,breakeven,custom,scenarios,targetProfit,unitCost:cost/p.pieces};
}
