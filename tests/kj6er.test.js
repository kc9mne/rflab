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
