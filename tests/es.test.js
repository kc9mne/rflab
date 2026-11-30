// 6 m: sporadic-E chances by month, hour and distance, plus local line of sight
require('../js/nec.js'); require('../js/data.js'); require('../js/antennas.js'); require('../js/prop.js'); require('../js/terrain.js');
const P = HS.prop, home = P.gridToLatLon('EN50');
const st = (h, type = 'dipole') => ({ loc: home, radio: 'ic7300', ground: 'average', noise: 'residential', elevFt: 700, hf: { antenna: { type, height: h, endHeight: h, dir: 0, cutFor: 'auto', elements: 5 }, coax: 'lmr400', coaxFt: 60, match: type === 'yagi' ? 'hairpin' : 'choke', power: 100 } });
const tx = st(25), rx = st(25), txC = P.chain(tx, '6m'), rxC = P.chain(rx, '6m');
console.log('6 m dipole at 25 ft: Z', txC.zAntenna.r.toFixed(0), txC.zAntenna.x.toFixed(0), 'peak', txC.ana.pat.max.toFixed(1), 'dBi @', txC.ana.pat.maxEl + '°');
const at = (mi, brg) => ({ ...rx, loc: HS.terrain.dest(home, brg, mi / 0.6214) });
console.log('\nChance of an Es opening (FT8 contact chance) at 18Z, by month and distance east:');
for (const month of [1, 3, 5, 6, 7, 8, 10, 12]) {
  console.log('  month', String(month).padStart(2), [100, 300, 600, 900, 1200, 1500, 2000, 2800].map(mi => {
    const L = P.link(tx, at(mi, 90), null, { hour: 18, month, ssn: 70 }, txC, rxC);
    return mi + 'mi:' + (L.ok ? Math.round(100 * L.rel.ft8) + '%' + (L.mode === 'LOS' ? 'L' : L.mode === 'Es' ? 'E' : 'F') : '-');
  }).join(' '));
}
console.log('\nJune, 1,000 mi, by UTC hour (FT8 chance / S-meter when open):');
console.log('  ' + [0, 3, 6, 9, 12, 14, 16, 18, 20, 22].map(h => { const L = P.link(tx, at(1000, 90), null, { hour: h, month: 6, ssn: 70 }, txC, rxC); return h + 'Z:' + Math.round(100 * L.rel.ft8) + '%/' + L.s; }).join(' '));
console.log('\nF2 on 6 m at solar max (SSN 200), January 18Z, 2,500 mi:', (() => { const L = P.link(tx, at(2500, 270), null, { hour: 18, month: 1, ssn: 200 }, txC, rxC); return L.mode + ' ' + Math.round(100 * L.rel.ft8) + '% MUF ' + (L.muf || 0).toFixed(1); })());
console.log('Local 6 m, 40 mi, July night (LOS):', (() => { const L = P.link(tx, at(40, 90), null, { hour: 4, month: 7, ssn: 70 }, txC, rxC); return L.mode + ' ' + L.s + ' SNR ' + L.snr.toFixed(0) + ' FM ' + Math.round(100 * L.rel.fm) + '%'; })());
const yC = P.chain(st(40, 'yagi'), '6m');
console.log('Local 6 m, 40 mi, 5-el Yagi at 40 ft both ends:', (() => { const L = P.link(st(40, 'yagi'), at(40, 0), null, { hour: 4, month: 7, ssn: 70 }, yC, yC); return L.mode + ' ' + L.s + ' SNR ' + L.snr.toFixed(0); })());
