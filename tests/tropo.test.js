// Tropospheric scatter calibration (ITU-R P.452 median troposcatter) and long local paths on 6 m / 2 m / 70 cm
require('../js/nec.js'); require('../js/data.js'); require('../js/antennas.js'); require('../js/prop.js'); require('../js/terrain.js');
const P = HS.prop, home = P.gridToLatLon('EN50');
const flat = { terrain: 'flat', hour: 4, month: 7, ssn: 70 };
console.log('Basic path loss over smooth earth (dB): diffraction / troposcatter / combined');
for (const [f, h] of [[50.125, 10], [146, 10], [146, 3], [440, 10]]) {
  console.log(`  ${f} MHz, both antennas ${h} m:`, [50, 100, 160, 250, 400, 600].map(km => { const L = P.losCore(km, f, h, h, flat); return `${km} km ${L.lDiff.toFixed(0)}/${L.lSc.toFixed(0)}/${L.lBase.toFixed(0)}`; }).join('  '));
}
const st = (type, h, coax, extra = {}) => ({ loc: home, radio: 'ic9700', ground: 'average', noise: 'rural', elevFt: 700, ...extra,
  hf: { antenna: { type, height: h, endHeight: h, dir: type === 'dipole' ? 90 : 0, cutFor: 'auto', elements: 5, pol: 'h' }, coax, coaxFt: 60, match: type === 'yagi' ? 'hairpin' : 'choke', power: 100 },
  vu: { antenna: { type, height: h, endHeight: h, dir: type === 'dipole' ? 90 : 0, cutFor: 'auto', elements: 5, pol: 'h', sections: 2 }, coax, coaxFt: 60, match: type === 'yagi' ? 'hairpin' : 'ideal', power: 100 } });
// the far station sits due north and turns its beam back toward us (south)
const turn = sys => ({ ...sys, antenna: { ...sys.antenna, dir: sys.antenna.type === 'yagi' ? 180 : sys.antenna.dir } });
const at = (s, mi) => ({ ...s, hf: turn(s.hf), vu: turn(s.vu), loc: HS.terrain.dest(home, 0, mi / 0.6214) });
console.log('\nLong local paths (100 W, rural, smooth earth, beam headings north), SNR in dB and chance for CW / SSB / FT8:');
for (const [band, a, label] of [['2m', st('yagi', 40, 'lmr400'), '2 m, 5-el Yagis at 40 ft'], ['70cm', st('yagi', 40, 'lmr600'), '70 cm, 5-el Yagis at 40 ft'],
  ['6m', st('dipole', 25, 'lmr400', { radio: 'ic7300' }), '6 m, dipoles at 25 ft'], ['6m', st('yagi', 40, 'lmr400', { radio: 'ic7300' }), '6 m, 5-el Yagis at 40 ft']]) {
  const c = P.chain(a, band), row = [50, 100, 150, 200, 300, 400].map(mi => {
    const b = at(a, mi), L = P.link(a, b, null, flat, c, P.chain(b, band));
    return `${mi}mi ${L.snr >= 0 ? '+' : ''}${L.snr.toFixed(0)} (${Math.round(100 * L.rel.cw)}/${Math.round(100 * L.rel.ssb)}/${Math.round(100 * L.rel.ft8)}%)`;
  });
  console.log('  ' + label.padEnd(28), row.join('  '));
}
