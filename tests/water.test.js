// Land/sea/lake grid and over-water ducting
require('../js/nec.js'); require('../js/data.js'); require('../js/antennas.js'); require('../js/prop.js'); require('../js/water.js');
const P = HS.prop;
let ok = true; const check = (n, c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + n + ': ' + m); ok = ok && c; };
const pts = { 'Gulf of Mexico': [26, -90, 1], 'Atlantic': [35, -60, 1], 'Pacific off California': [33, -125, 1], 'Lake Michigan': [43.5, -87, 2], 'Lake Superior': [47.5, -87.5, 2], 'Lake Erie': [42.2, -81.5, 2],
  'Chicago': [41.85, -87.75, 0], 'Denver': [39.74, -104.99, 0], 'central Illinois': [40.5, -89, 0], 'London': [51.5, -0.12, 0], 'North Sea': [55, 3, 1] };
Object.entries(pts).forEach(([n, [la, lo, want]]) => check(n, P.waterAt(la, lo) === want, `class ${P.waterAt(la, lo)} (want ${want})`));
const mid = { lat: 40, lon: -88 }, cond = { month: 7, hour: 18 };
const route = (n, a, b) => { const w = P.pathWater(a, b), km = P.distBearing(a, b).km;
  const land = P.duct(km, 146, cond, P.gcPoint(a, b, 0.5), null), wet = P.duct(km, 146, cond, P.gcPoint(a, b, 0.5), w);
  console.log(`  ${n.padEnd(34)} ${(km * 0.6214).toFixed(0).padStart(4)} mi  water ${(100 * w.frac).toFixed(0).padStart(3)}%  coast ${w.coastA ? 'Y' : 'n'}/${w.coastB ? 'Y' : 'n'}  2 m duct chance ${(100 * land.p).toFixed(1)}% inland model -> ${(100 * wet.p).toFixed(1)}%  loss ${land.loss.toFixed(0)} -> ${wet.loss.toFixed(0)} dB`); return { w, land, wet }; };
console.log('\nJuly, 18Z (midday local):');
const chiMus = route('Chicago -> Muskegon (across L. Michigan)', { lat: 41.88, lon: -87.62 }, { lat: 43.23, lon: -86.25 });
const tampaNO = route('Tampa -> New Orleans (Gulf)', { lat: 27.95, lon: -82.46 }, { lat: 29.95, lon: -90.07 });
const inland = route('Springfield IL -> Indianapolis (land)', { lat: 39.8, lon: -89.65 }, { lat: 39.77, lon: -86.16 });
const sdHi = route('San Diego -> Honolulu', { lat: 32.72, lon: -117.16 }, { lat: 21.31, lon: -157.86 });
check('water path more ducting', chiMus.wet.p > 2 * chiMus.land.p && tampaNO.wet.p > 2 * tampaNO.land.p, 'over-water paths at least double the inland chance');
check('land path unchanged', Math.abs(inland.wet.p - inland.land.p) < 1e-9, 'an all-land path keeps the inland model');
check('California-Hawaii possible', sdHi.wet.p > 0.005 && sdHi.land.p < 0.001, `${(100 * sdHi.wet.p).toFixed(2)}% vs ${(100 * sdHi.land.p).toFixed(3)}% inland model`);
process.exitCode = ok ? 0 : 1;
