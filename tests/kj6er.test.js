// PERformer against the numbers published in KJ6ER's plan (4NEC2): 20 m, 14.175 MHz
require('../js/nec.js'); require('../js/data.js'); require('../js/antennas.js');
const A = HS.antennas, N = HS.nec;
for (const band of ['20m', '15m', '40m', '10m']) for (const span of [90, 180]) {
  const t0 = Date.now();
  const r = A.analyze({ type: 'performer', span, dir: 0, cutFor: 'auto' }, band, 'average');
  const p = r.pat;
  const fwd = N.lookup(p, 0, p.maxEl), back = N.lookup(p, 180, p.maxEl);
  console.log(band, String(span).padStart(3) + '°', 'Z', r.sol.z.r.toFixed(1), r.sol.z.x.toFixed(1), ' whip scale', r.scale.toFixed(3),
    ' max', p.max.toFixed(2), 'dBi @', p.maxEl + '°', ' F/B', (fwd - back).toFixed(2), ' @24°', N.lookup(p, 0, 24).toFixed(2), ' eff', (100 * Math.pow(10, r.avgGainDb / 10)).toFixed(0) + '%', (Date.now() - t0) + 'ms');
}
console.log('KJ6ER published (20 m): 90° span 0.00 dBi @ 26°, F/B 3.78 dB; 180° span -0.99 dBi; SWR 1.00:1; >90% efficient');
console.log('KJ6ER published (15 m): 90° +0.31 dBi @ 24°, F/B 3.37 dB; 180° -0.67 dBi @ 24°');

// 40 m and 30 m the way the plan builds them: a shorter whip with a base coil vs. a full-size radiator
for (const band of ['40m', '30m']) for (const whip of ['full', '25', '17']) {
  const r = A.analyze({ type: 'performer', span: 90, dir: 0, whip }, band, 'average');
  const ld = r.sol.loads[0];
  console.log(band, ('whip ' + whip).padEnd(9), 'Z', r.sol.z.r.toFixed(1), r.sol.z.x.toFixed(1), ' max', r.pat.max.toFixed(2), 'dBi @', r.pat.maxEl + '°',
    ld ? ` coil ${ld.L.toFixed(2)} µH (Q ${ld.Q}) burns ${(100 * ld.lossFrac).toFixed(0)}%` : '  no coil');
}
// generic coil-loaded verticals: a 7 ft Hamstick-style whip, base vs. center coil, coil Q
for (const band of ['40m', '20m']) for (const [pos, Q] of [['base', 50], ['base', 200], ['center', 200]]) {
  const r = A.analyze({ type: 'loaded', height: 8, whipFt: 7, coilPos: pos, coilQ: Q, gpRadials: 4, cutFor: 'auto' }, band, 'average');
  const ld = r.sol.loads[0];
  console.log(band, '7 ft whip', pos.padEnd(6), 'Q', String(Q).padEnd(3), 'Z', r.sol.z.r.toFixed(1), r.sol.z.x.toFixed(1), ' max', r.pat.max.toFixed(2), 'dBi', ` coil ${ld.L.toFixed(1)} µH burns ${(100 * ld.lossFrac).toFixed(0)}%`);
}
