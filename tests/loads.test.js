// Lumped loads: exactness at the feed, a short base-loaded monopole, coil loss, and a trap
require('../js/nec.js');
const N = HS.nec, PEC = { er: 1, sigma: 1e7 };
const f = 7.15, lam = 299.792458 / f, w = 2 * Math.PI * f * 1e6;
const mono = (h, loads, extra = []) => ({ wires: [{ p1: [0, 0, 0], p2: [0, 0, 0.05], radius: 0.006 }, { p1: [0, 0, 0.05], p2: [0, 0, h], radius: 0.006 }, ...extra], feed: { wire: 0, at: 0 }, freqMHz: f, ground: PEC, loads });
let ok = true; const check = (name, cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + ': ' + msg); ok = ok && cond; };

// 1. a series capacitor right above the feed shifts the reactance by exactly -1/(wC)
const a = N.solve(mono(lam / 4)), C = 200;
const b = N.solve(mono(lam / 4, [{ wire: 1, at: 0, C }]));
const dx = b.z.x - a.z.x, want = -1 / (w * C * 1e-12);
// (the capacitor sits 5 cm above the gap, so allow 2%)
check('series C', Math.abs(dx - want) < 0.02 * Math.abs(want) && Math.abs(b.z.r - a.z.r) < 1, `ΔX ${dx.toFixed(1)} Ω (expected ${want.toFixed(1)}), R ${a.z.r.toFixed(1)} → ${b.z.r.toFixed(1)}`);

// 2. a 0.1λ whip base-loaded to resonance: R near 40π²(h/λ)², gain near 4.77 dBi with a lossless coil
const h = 0.1 * lam;
let L = -N.solve(mono(h)).z.x / w * 1e6;       // first guess, then tune like an antenna tuner would
for (let i = 0; i < 6; i++) L -= N.solve(mono(h, [{ wire: 1, at: 0, L }])).z.x / w * 1e6;
const c = N.solve(mono(h, [{ wire: 1, at: 0, L }])), Rr = 40 * Math.PI ** 2 * 0.01;
const g = N.pattern(c, 30, 2).max;
check('resonated short whip', Math.abs(c.z.x) < 2 && Math.abs(c.z.r - Rr) / Rr < 0.35, `L ${L.toFixed(2)} µH, Z ${c.z.r.toFixed(2)} ${c.z.x >= 0 ? '+' : '-'} j${Math.abs(c.z.x).toFixed(2)} Ω (theory Rr ≈ ${Rr.toFixed(2)} Ω)`);
check('short whip gain', Math.abs(g - 4.77) < 0.3, `${g.toFixed(2)} dBi (theory 4.77 dBi over perfect ground)`);

// 3. coil Q: efficiency should be Rr / (Rr + XL/Q)
const Q = 150, d = N.solve(mono(h, [{ wire: 1, at: 0, L, Q }])), gq = N.pattern(d, 30, 2).max;
const eff = c.z.r / (c.z.r + w * L * 1e-6 / Q), dg = 10 * Math.log10(eff);
check('coil loss', Math.abs((gq - g) - dg) < 0.3 && Math.abs(d.loads[0].lossFrac - (1 - eff)) < 0.03,
  `gain drops ${(gq - g).toFixed(2)} dB (expected ${dg.toFixed(2)}), coil burns ${(100 * d.loads[0].lossFrac).toFixed(0)}% (expected ${(100 * (1 - eff)).toFixed(0)}%)`);

// 4. center loading needs more inductance but gives higher radiation resistance than base loading
const mid = (Lc) => ({ wires: [{ p1: [0, 0, 0], p2: [0, 0, 0.05], radius: 0.006 }, { p1: [0, 0, 0.05], p2: [0, 0, h / 2], radius: 0.006 }, { p1: [0, 0, h / 2], p2: [0, 0, h], radius: 0.006 }], feed: { wire: 0, at: 0 }, freqMHz: f, ground: PEC, loads: Lc ? [{ wire: 2, at: 0, L: Lc }] : [] });
let lo = L, hi = L * 4; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; N.solve(mid(m)).z.x > 0 ? hi = m : lo = m; }
const e = N.solve(mid((lo + hi) / 2));
check('center loading', (lo + hi) / 2 > L && e.z.r > c.z.r, `center coil ${((lo + hi) / 2).toFixed(2)} µH vs base ${L.toFixed(2)} µH, R ${e.z.r.toFixed(2)} vs ${c.z.r.toFixed(2)} Ω`);

// 5. a trap resonant at f blocks current: the wire above it barely carries any
const Lt = 5, Ct = 1 / (w * w * Lt * 1e-6) * 1e12;
const t = N.solve({ wires: [{ p1: [0, 0, 0], p2: [0, 0, 0.05], radius: 0.006 }, { p1: [0, 0, 0.05], p2: [0, 0, lam / 8], radius: 0.006 }, { p1: [0, 0, lam / 8], p2: [0, 0, lam / 4], radius: 0.006 }], feed: { wire: 0, at: 0 }, freqMHz: f, ground: PEC, loads: [{ wire: 2, at: 0, type: 'trap', L: Lt, C: Ct, Q: 200 }] });
check('trap', t.loads[0].current < 0.1, `current through a resonant trap is ${(100 * t.loads[0].current).toFixed(1)}% of the feed current`);
process.exitCode = ok ? 0 : 1;
