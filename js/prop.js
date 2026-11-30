/* SkyHop propagation + station chain.
 *
 * HF sky-wave model, simplified from the ideas behind VOACAP / ITU-R P.533:
 *  - hops off an F2 layer whose critical frequency follows the sun at each reflection point
 *  - curved-earth hop geometry -> takeoff angle and MUF (secant law)
 *  - D-layer absorption (George/Piggott form), free-space spreading, ground-reflection and excess loss
 *  - ITU-R P.372 man-made noise; reliability from day-to-day MUF and fading spread
 * It is a teaching model: relative differences between setups are its strong suit. */
(function (root) {
  'use strict';
  const HS = root.HS = root.HS || {};
  const RE = 6371;
  const D2R = Math.PI / 180;

  /* ---------- Maidenhead grid ---------- */
  function gridToLatLon(g) {
    g = (g || '').trim();
    if (!/^[A-Ra-r]{2}[0-9]{2}([A-Xa-x]{2})?$/.test(g)) return null;
    const G = g.toUpperCase();
    let lon = (G.charCodeAt(0) - 65) * 20 - 180 + (+G[2]) * 2;
    let lat = (G.charCodeAt(1) - 65) * 10 - 90 + (+G[3]);
    if (G.length === 6) {
      lon += (G.charCodeAt(4) - 65) * (2 / 24) + 1 / 24;
      lat += (G.charCodeAt(5) - 65) * (1 / 24) + 0.5 / 24;
    } else { lon += 1; lat += 0.5; }
    return { lat, lon };
  }
  function latLonToGrid(lat, lon) {
    lon += 180; lat += 90;
    const A = i => String.fromCharCode(65 + i), a = i => String.fromCharCode(97 + i);
    return A(Math.floor(lon / 20)) + A(Math.floor(lat / 10)) + Math.floor((lon % 20) / 2) + Math.floor(lat % 10) +
      a(Math.floor((lon % 2) * 12)) + a(Math.floor((lat % 1) * 24));
  }

  function distBearing(a, b) {
    const p1 = a.lat * D2R, p2 = b.lat * D2R, dl = (b.lon - a.lon) * D2R;
    const c = Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl);
    const ang = Math.acos(Math.min(1, Math.max(-1, c)));
    const y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return { km: ang * RE, ang, brg: (Math.atan2(y, x) / D2R + 360) % 360 };
  }
  // point at fraction t along the great circle a->b
  function gcPoint(a, b, t) {
    const p1 = a.lat * D2R, l1 = a.lon * D2R, p2 = b.lat * D2R, l2 = b.lon * D2R;
    const d = distBearing(a, b).ang;
    if (d < 1e-9) return { lat: a.lat, lon: a.lon };
    const A = Math.sin((1 - t) * d) / Math.sin(d), B = Math.sin(t * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    return { lat: Math.atan2(z, Math.sqrt(x * x + y * y)) / D2R, lon: Math.atan2(y, x) / D2R };
  }

  /* ---------- ionosphere ---------- */
  function cosZenith(pt, hourUTC, month) {
    const doy = (month - 0.5) * 30.4;
    const dec = 23.44 * Math.sin(2 * Math.PI * (doy - 81) / 365) * D2R;
    const H = ((hourUTC * 15 + pt.lon) - 180) * D2R;
    const lat = pt.lat * D2R;
    return Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  }
  function layer(pt, hourUTC, month, ssn) {
    const cz = cosZenith(pt, hourUTC, month);
    const day = Math.pow(Math.max(0, (cz + 0.12) / 1.12), 0.5);
    // daytime F2 runs higher in local winter at mid-latitudes (the "winter anomaly")
    const winter = Math.cos(2 * Math.PI * (month - 1) / 12) * Math.sign(pt.lat) * Math.min(1, Math.abs(pt.lat) / 30);
    const foDay = (6 + 0.05 * ssn) * (1 + 0.15 * winter), foNight = 2.6 + 0.022 * ssn;
    // higher latitudes run a little lower
    const latF = 1 - 0.15 * Math.max(0, (Math.abs(pt.lat) - 40) / 30);
    return { foF2: (foNight + (foDay - foNight) * day) * latF, h: 300 + 60 * (1 - day), cz };
  }

  function hopGeom(hopKm, h) {
    const th = hopKm / (2 * RE);
    const el = Math.atan((Math.cos(th) - RE / (RE + h)) / Math.sin(th));
    const sinPhi = RE * Math.cos(el) / (RE + h);
    const slant = Math.sqrt(RE * RE + (RE + h) ** 2 - 2 * RE * (RE + h) * Math.cos(th));
    const sinI100 = RE * Math.cos(el) / (RE + 100);
    return { el: el / D2R, secPhi: 1 / Math.sqrt(1 - sinPhi * sinPhi), slant: 2 * slant, secI100: 1 / Math.sqrt(1 - sinI100 * sinI100) };
  }

  const normCdf = z => 0.5 * (1 + erf(z / Math.SQRT2));
  function erf(x) { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }

  /* Path geometry and loss for a frequency between two points (no antennas). Returns candidate modes. */
  function skyModes(a, b, fMHz, cond) {
    const db = distBearing(a, b);
    const out = [];
    if (db.km < 1) return { db, modes: out };
    const nMin = Math.max(1, Math.ceil(db.km / 3800));
    for (let n = nMin; n <= nMin + 2; n++) {
      const hopKm = db.km / n;
      // control points: middle of each hop
      let muf = Infinity, absorb = 0, hSum = 0, ctrl = [];
      for (let i = 0; i < n; i++) {
        const pt = gcPoint(a, b, (i + 0.5) / n);
        const L = layer(pt, cond.hour, cond.month, cond.ssn);
        ctrl.push({ ...pt, foF2: L.foF2, h: L.h });
        hSum += L.h;
      }
      const h = hSum / n;
      const g = hopGeom(hopKm, h);
      if (g.el < 3) continue;
      ctrl.forEach(c => { muf = Math.min(muf, c.foF2 * hopGeom(hopKm, c.h).secPhi); });
      // absorption where each hop goes up and comes down through the D layer
      for (let i = 0; i < n; i++) {
        [i / n + 0.15 / n, (i + 1) / n - 0.15 / n].forEach(t => {
          const cz = cosZenith(gcPoint(a, b, t), cond.hour, cond.month);
          const I = (1 + 0.0037 * cond.ssn) * Math.pow(Math.max(0, Math.cos(0.881 * Math.acos(Math.max(-1, Math.min(1, cz))))), 1.3);
          absorb += 0.5 * 677.2 * I * g.secI100 / (Math.pow(fMHz + 1.4, 1.98) + 10.2);
        });
      }
      const fspl = 32.45 + 20 * Math.log10(fMHz) + 20 * Math.log10(g.slant);
      const overMuf = fMHz > muf ? Math.min(60, 100 * (fMHz / muf - 1)) : 0;
      const loss = fspl + absorb + 2 * (n - 1) + 8 + overMuf;
      const pOpen = normCdf((muf - fMHz) / (0.15 * muf));
      out.push({ hops: n, el: g.el, h, muf, absorb, fspl, overMuf, loss, pOpen, ctrl, km: db.km });
    }
    return { db, modes: out };
  }

  /* ---------- sporadic-E ----------
   * Thin, dense patches of the E layer (~105 km up) that come and go in minutes to hours. Mid-latitude
   * Es is a summer daytime affair (peak May-Aug, a small Dec-Jan season), busiest late morning and early
   * evening. Model: at a hop's midpoint, the chance that the patch's critical frequency foEs exceeds f is
   * A * exp(-(f - 4) / 4), with A set by season, local time and latitude. A hop needs foEs >= fMHz / sec(φ). */
  const ES_SEASON = [0.3, 0.15, 0.1, 0.25, 0.75, 1, 1, 0.65, 0.25, 0.12, 0.12, 0.35]; // Jan..Dec, northern hemisphere
  function esStrength(pt, cond) {
    const m = cond.month - 1, season = pt.lat >= 0 ? ES_SEASON[m] : ES_SEASON[(m + 6) % 12];
    const al = Math.abs(pt.lat), latF = al > 60 ? 0.4 : al < 10 ? 0.8 : 1;
    const lst = (((cond.hour + pt.lon / 15) % 24) + 24) % 24;
    const g = (x, mu, sd) => Math.exp(-0.5 * ((x - mu) / sd) ** 2);
    const diurnal = 0.2 + 0.8 * Math.max(g(lst, 11, 2.5), 0.85 * g(lst, 19, 2.2));
    return 0.6 * season * diurnal * latF;
  }
  const esChance = (A, foEs) => Math.min(1, A * Math.exp(-(foEs - 4) / 4));
  function esModes(a, b, fMHz, cond) {
    if (fMHz < 21) return [];
    const km = distBearing(a, b).km, out = [];
    for (let n = 1; n <= 2; n++) {
      const hopKm = km / n;
      if (hopKm < 300 || hopKm > 2300) continue;
      const g = hopGeom(hopKm, 105);
      if (g.el < 1) continue;
      const need = fMHz / g.secPhi;
      let pOpen = 1;
      for (let i = 0; i < n; i++) pOpen *= esChance(esStrength(gcPoint(a, b, (i + 0.5) / n), cond), need);
      const fspl = 32.45 + 20 * Math.log10(fMHz) + 20 * Math.log10(g.slant * n);
      out.push({ mode: 'Es', hops: n, el: g.el, h: 105, needFoEs: need, muf: need * g.secPhi, absorb: 0, fspl, overMuf: 0, loss: fspl + 4 + 2 * (n - 1), pOpen, km });
    }
    return out;
  }
  // VHF-style line of sight for 6 m: the same antennas solved in free space, since that model adds the ground itself
  const freeCache = new Map();
  function freeChain(c) {
    const k = JSON.stringify([c.sys.antenna, c.band.id]);
    if (!freeCache.has(k)) freeCache.set(k, HS.antennas.analyze(c.sys.antenna, c.band.id, 'free'));
    return { ...c, ana: freeCache.get(k) };
  }

  /* ---------- station chain ---------- */
  function cabs(r, x) { return Math.sqrt(r * r + x * x); }
  function gammaMag(r, x, z0) { return cabs(r - z0, x) / cabs(r + z0, x); }
  const swrOf = g => g >= 0.999 ? 999 : (1 + g) / (1 - g);

  // a station keeps one antenna system per band group: st.hf and st.vu = {antenna, coax, coaxFt, match, power}
  function chain(st, bandId) {
    const D = HS.data, band = D.BANDS[bandId];
    const sys = st[band.group] || st;
    const radio = D.RADIOS[st.radio];
    const maxW = radio.power[bandId];
    const watts = maxW ? Math.min(sys.power || maxW, maxW) : 0;
    const ana = HS.antennas.analyze(sys.antenna, bandId, st.ground);
    const wz = []; ana.model.wires.forEach(w => wz.push(w.p1[2], w.p2[2]));
    const hAnt = Math.max(0.5, wz.reduce((a, b) => a + b, 0) / wz.length);
    const z = ana.sol.z;
    const M = D.MATCH[sys.match] || D.MATCH.none;
    const coax = D.COAX[sys.coax];
    const z0 = coax.z0;
    let rl = z.r, xl = z.x;
    if (M.ideal) { rl = z0; xl = 0; } else { rl /= M.ratio; xl /= M.ratio; }
    const swrAnt50 = swrOf(gammaMag(rl, xl, 50));
    const rho = gammaMag(rl, xl, z0);
    const ml = D.coaxLoss(sys.coax, band.f, sys.coaxFt);
    const a = Math.pow(10, ml / 10);
    const lineLoss = 10 * Math.log10((a * a - rho * rho) / (a * (1 - rho * rho)));
    const rhoIn = rho / a;
    const swrLine = swrOf(rho), swrRadio = swrOf(rhoIn);
    let tuner = 'none', tunerLoss = 0, warn = [];
    if (coax.balanced) { tuner = 'external balanced tuner'; tunerLoss = 0.5 + Math.min(1.5, 0.05 * Math.max(0, swrRadio - 3)); }
    else if (swrRadio <= 1.5) tuner = 'none';
    else if (radio.atu && band.group === 'hf' && swrRadio <= radio.atu) { tuner = 'built-in tuner'; tunerLoss = 0.2; }
    else if (swrRadio <= 2) { tuner = 'none (radio may fold back power)'; }
    else {
      tuner = 'external tuner needed'; tunerLoss = Math.min(3, 0.5 + 0.15 * (swrRadio - 3));
      warn.push(`SWR at the radio is ${swrRadio.toFixed(1)}:1, beyond the ${radio.atu && band.group === 'hf' ? 'built-in tuner (' + radio.atu + ':1)' : 'radio (no built-in tuner on this band)'}. Assuming an external tuner.`);
    }
    if (swrLine > 10 && !coax.balanced) warn.push(`SWR on the coax is ${swrLine > 99 ? '99+' : swrLine.toFixed(0)}:1. Ladder line or a matching device at the antenna would cut the loss.`);
    if (!maxW) warn.push(`${radio.name} does not cover ${band.label}.`);
    const antLoss = ana.extraLoss || 0;
    if (antLoss) warn.push(`A rubber duck throws away about ${antLoss} dB on ${band.label} compared with a full-size antenna.`);
    // a repeater's duplexer sits between radio and feedline on both transmit and receive
    const dupLoss = st.kind === 'repeater' ? ((D.DUPLEX[st.duplexer] || D.DUPLEX.cavity).loss) : 0;
    const totalLoss = lineLoss + M.loss + tunerLoss + antLoss + dupLoss;
    const ptxDbm = watts ? 10 * Math.log10(watts * 1000) : -Infinity;
    // noise at the receiver input (2500 Hz)
    const N = D.NOISE[st.noise];
    const fa = N.c - N.d * Math.log10(band.f);
    const eff = Math.min(0, ana.avgGainDb);
    const nExt = fa - 174 + 34 + eff - totalLoss;
    const nInt = -174 + 34 + radio.nf;
    const nTot = 10 * Math.log10(Math.pow(10, nExt / 10) + Math.pow(10, nInt / 10));
    return {
      band, radio, watts, ana, z, hAnt, antLoss, dupLoss, sys, zAntenna: ana.sol.zAntenna, match: M, coax, swrAnt50, swrLine, swrRadio,
      matchedLoss: ml, lineLoss, mismatchLoss: lineLoss - ml, tuner, tunerLoss, totalLoss,
      ptxDbm, perpDbm: ptxDbm - totalLoss, nExt, nInt, noiseDbm: nTot, warn
    };
  }

  // IARU S-meter: S9 = -73 dBm below 30 MHz, -93 dBm above; 6 dB per S-unit
  function sMeter(dbm, vu) {
    const s9 = vu ? -93 : -73, s = (dbm - s9) / 6 + 9;
    if (s < 1) return 'below S1';
    if (s <= 9) return 'S' + Math.floor(s);
    return 'S9+' + Math.round(dbm - s9);
  }

  /* ---------- VHF/UHF line of sight ----------
   * Smooth earth with a 4/3 effective radius: plane-earth (two-ray) loss inside the radio horizon,
   * ITU-R P.526 spherical-earth diffraction beyond it, a rough tropospheric-scatter floor for long paths,
   * plus terrain roughness, local clutter (trees, buildings) and polarisation mismatch. */
  const AE = 8495; // km
  function p526(dKm, fMHz, h1, h2) {
    const X = 2.188 * Math.cbrt(fMHz) * Math.pow(AE, -2 / 3) * dKm;
    const Yk = 9.575e-3 * Math.pow(fMHz, 2 / 3) * Math.pow(AE, -1 / 3);
    const F = X >= 1.6 ? 11 + 10 * Math.log10(X) - 17.6 * X : -20 * Math.log10(X) - 5.6488 * Math.pow(X, 1.425);
    const G = h => { const B = Yk * h; const g = B > 2 ? 17.6 * Math.sqrt(B - 1.1) - 5 * Math.log10(B - 1.1) - 8 : 20 * Math.log10(B + 0.1 * B * B * B); return Math.max(g, -38); };
    return -(F + G(h1) + G(h2)); // dB below free space
  }
  // smooth-earth excess loss over free space for effective antenna heights h1, h2 (m)
  function smoothExcess(dk, fMHz, h1, h2) {
    const dm = dk * 1000;
    const fspl = 32.45 + 20 * Math.log10(fMHz) + 20 * Math.log10(dk);
    const dLos = Math.sqrt(2 * AE * h1 / 1000) + Math.sqrt(2 * AE * h2 / 1000);
    const aPe = Math.max(0, 40 * Math.log10(dm) - 20 * Math.log10(h1 * h2) - fspl);
    const aDf = Math.max(0, p526(dk, fMHz, h1, h2));
    let a;
    if (dk <= 0.8 * dLos) a = aPe;
    else if (dk >= 1.2 * dLos) a = aDf;
    else { const t = (dk - 0.8 * dLos) / (0.4 * dLos); a = aPe * (1 - t) + aDf * t; }
    return { a, dLos, fspl };
  }
  const J = nu => nu > -0.78 ? 6.9 + 20 * Math.log10(Math.sqrt((nu - 0.1) ** 2 + 1) + nu - 0.1) : 0;
  /* ITU-R P.526 Bullington diffraction over a profile (d km, h m above sea level),
   * terminals hts/hrs m above sea level, wavelength lam m. */
  function bullington(d, h, hts, hrs, lam) {
    const N = d.length, D = d[N - 1], Ce = 1 / AE;
    let Stim = -Infinity, iTim = -1;
    for (let i = 1; i < N - 1; i++) {
      const s = (h[i] + 500 * Ce * d[i] * (D - d[i]) - hts) / d[i];
      if (s > Stim) { Stim = s; iTim = i; }
    }
    const Str = (hrs - hts) / D;
    let nu, idx = iTim, clear;
    if (N < 3) { return { L: 0, nu: -9, idx: -1, clear: true, Stim: Str }; }
    if (Stim < Str) {
      clear = true; nu = -Infinity;
      for (let i = 1; i < N - 1; i++) {
        const v = (h[i] + 500 * Ce * d[i] * (D - d[i]) - (hts * (D - d[i]) + hrs * d[i]) / D) * Math.sqrt(0.002 * D / (lam * d[i] * (D - d[i])));
        if (v > nu) { nu = v; idx = i; }
      }
    } else {
      clear = false;
      let Srim = -Infinity;
      for (let i = 1; i < N - 1; i++) Srim = Math.max(Srim, (h[i] + 500 * Ce * d[i] * (D - d[i]) - hrs) / (D - d[i]));
      const dbp = (hrs - hts + Srim * D) / (Stim + Srim);
      nu = (hts + Stim * dbp - (hts * (D - dbp) + hrs * dbp) / D) * Math.sqrt(0.002 * D / (lam * dbp * (D - dbp)));
    }
    const Luc = J(nu);
    return { L: Luc + (1 - Math.exp(-Luc / 6)) * (10 + 0.02 * D), nu, idx, clear, Stim };
  }
  // least-squares smooth earth through a profile: surface height (m) at each end
  function smoothFit(d, h) {
    let v1 = 0, v2 = 0; const D = d[d.length - 1];
    for (let i = 1; i < d.length; i++) {
      const dd = d[i] - d[i - 1];
      v1 += dd * (h[i] + h[i - 1]);
      v2 += dd * (h[i] * (2 * d[i] + d[i - 1]) + h[i - 1] * (d[i] + 2 * d[i - 1]));
    }
    return { hst: (2 * v1 * D - v2) / (D * D), hsr: (v2 - v1 * D) / (D * D) };
  }
  const reverseProfile = p => ({ d: p.d.map(x => p.km - x).reverse(), h: p.h.slice().reverse(), km: p.km });

  /* Path loss between antennas h1, h2 (m). Without a profile, h1/h2 are heights above the lower site and the
   * ground is a smooth earth (plus the statistical Terrain setting). With a profile {d,h}, h1/h2 are heights
   * above local ground and the delta-Bullington method of ITU-R P.526 adds the real terrain. */
  /* ---------- lower-atmosphere weather: refractivity, night-time layering, ducts ---------- */
  const localHour = (pt, cond) => ((((cond.hour ?? 12) + pt.lon / 15) % 24) + 24) % 24;
  // 1 before dawn, 0 mid-afternoon: calm, layered air forms overnight and burns off by afternoon
  const nightness = lst => 0.5 + 0.5 * Math.cos(2 * Math.PI * (lst - 5) / 24);
  // surface refractivity N0: higher in warm humid seasons (ITU-R P.453 mid-latitude land is roughly 305 in winter to 340 in summer)
  function refractivity(pt, cond) {
    const m = cond.month ?? 7, phase = Math.cos(2 * Math.PI * (m - 7.5) / 12) * (pt.lat >= 0 ? 1 : -1);
    const al = Math.abs(pt.lat);
    return (al < 20 ? 350 : 322) + 18 * phase * Math.min(1, al / 30);
  }
  /* land / sea / lake lookup from the precomputed grid (js/water.js); 0 land, 1 sea, 2 lake */
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const waterRows = new Map();
  function waterAt(lat, lon) {
    const W = HS.WATER; if (!W) return 0;
    const y = Math.floor((lat - W.lat0) / W.cell);
    if (y < 0 || y >= W.ny) return lat > 0 ? 1 : 0;   // arctic ocean / antarctica
    let row = waterRows.get(y);
    if (!row) {
      row = new Uint8Array(W.nx);
      const enc = W.rows[y]; let x = 0, v = 0, sh = 0;
      for (let i = 0; i < enc.length; i++) {
        const d = B64.indexOf(enc[i]); v |= (d & 31) << sh;
        if (d & 32) { sh += 5; continue; }
        const len = Math.floor(v / 3), c = v % 3; row.fill(c, x, x + len); x += len; v = 0; sh = 0;
      }
      waterRows.set(y, row);
    }
    const x = ((Math.floor((lon + 180) / W.cell) % W.nx) + W.nx) % W.nx;
    return row[x];
  }
  // how much of a path crosses sea or lake, and whether each end is near open water (within ~60 km)
  const pathCache = new Map();
  function pathWater(a, b) {
    const k = a.lat.toFixed(2) + ',' + a.lon.toFixed(2) + '>' + b.lat.toFixed(2) + ',' + b.lon.toFixed(2);
    if (pathCache.has(k)) return pathCache.get(k);
    const N = 48; let sea = 0, lake = 0;
    for (let i = 1; i < N; i++) { const p = gcPoint(a, b, i / N), c = waterAt(p.lat, p.lon); if (c === 1) sea++; else if (c === 2) lake++; }
    const near = pt => {
      if (waterAt(pt.lat, pt.lon)) return true;
      for (const km of [20, 40, 60]) for (let br = 0; br < 360; br += 45) {
        const d = km / 6371, la = pt.lat * D2R, lo = pt.lon * D2R, b2 = br * D2R;
        const lat = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b2));
        const lon = lo + Math.atan2(Math.sin(b2) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(lat));
        if (waterAt(lat / D2R, lon / D2R)) return true;
      }
      return false;
    };
    const out = { frac: (sea + lake) / (N - 1), sea: sea / (N - 1), lake: lake / (N - 1), coastA: near(a), coastB: near(b) };
    pathCache.set(k, out);
    if (pathCache.size > 20000) pathCache.clear();
    return out;
  }

  const DUCT_SEASON = [0.25, 0.25, 0.35, 0.5, 0.75, 0.9, 1, 1, 0.95, 0.8, 0.5, 0.3]; // northern hemisphere, Jan..Dec
  /* chance of a tropospheric duct or strong inversion carrying the path this hour, and the loss while it lasts.
   * Ducts trap UHF more readily than VHF (a 6 m wave needs a very thick duct), favour summer and autumn nights
   * and mornings, and rarely stay unbroken past ~1,000 km over land. */
  /* Over water: warm air over cooler sea or lake water makes ducts far more often, they last through the day,
   * and they hold together much farther (Gulf of Mexico, Great Lakes, California coast openings). A station
   * well inland couples into a water duct less readily than one on the shore. */
  function duct(dKm, fMHz, cond, mid, wp) {
    if (dKm < 80) return null;
    const w = wp ? wp.frac : 0;
    const coastal = wp ? ((wp.coastA ? 1 : 0.5) * (wp.coastB ? 1 : 0.5)) : 1;
    const m = (cond.month ?? 7) - 1, season = mid.lat >= 0 ? DUCT_SEASON[m] : DUCT_SEASON[(m + 6) % 12];
    const night = nightness(localHour(mid, cond));
    const diurnal = (1 - w) * (0.35 + 0.65 * night) + w * (0.7 + 0.3 * night);
    const fF = Math.min(1.4, Math.max(0.15, 0.15 + 1.25 * Math.log10(fMHz / 50) / Math.log10(440 / 50)));
    // a water duct holds together to ~1,500 km and then thins out; very long ones (California-Hawaii) are rare events
    const reach = 500 + 1000 * w, decay = 800 + 400 * w;
    const dist = Math.exp(-Math.max(0, dKm - reach) / decay);
    const waterBoost = 1 + 2 * w * (w > 0.15 ? coastal : 0.3);
    const p = Math.min(0.5, 0.1 * season * diurnal * fF * dist * waterBoost);
    const gamma = (fMHz < 100 ? 0.06 : fMHz < 300 ? 0.03 : 0.02) * (1 - 0.6 * w);   // dB/km leaking out of the duct
    const coupling = 15 - 3 * w * coastal;
    const loss = 32.45 + 20 * Math.log10(fMHz) + 20 * Math.log10(dKm) + coupling + gamma * dKm;
    return { p, loss, water: w };
  }

  function losCore(dKm, fMHz, h1, h2, cond, prof) {
    const D = HS.data;
    const dk = Math.max(dKm, 0.05);
    let a, dLos, he1 = h1, he2 = h2, terr = null;
    const fspl = 32.45 + 20 * Math.log10(fMHz) + 20 * Math.log10(dk);
    if (prof && prof.d.length >= 3) {
      const n = prof.d.length, lam = 299.792458 / fMHz;
      const hts = prof.h[0] + h1, hrs = prof.h[n - 1] + h2;
      const fit = smoothFit(prof.d, prof.h);
      he1 = Math.max(h1, hts - fit.hst); he2 = Math.max(h2, hrs - fit.hsr);
      const zero = prof.d.map(() => 0);
      const Lb = bullington(prof.d, prof.h, hts, hrs, lam);
      const Ls = bullington(prof.d, zero, he1, he2, lam);
      const sm = smoothExcess(dk, fMHz, he1, he2);
      a = Lb.L + Math.max(0, sm.a - Ls.L);
      dLos = sm.dLos;
      terr = { ...Lb, hts, hrs, he1, he2, terrainLoss: Math.max(0, a - smoothExcess(dk, fMHz, h1, h2).a) };
    } else {
      const sm = smoothExcess(dk, fMHz, h1, h2);
      a = sm.a; dLos = sm.dLos;
    }
    const lDiff = fspl + a;
    // troposcatter (ITU-R P.452 median): grows with distance and with the scatter angle θ, which is the
    // earth's curvature plus each end's horizon elevation. Hills near a station raise θ; a high site lowers it.
    let tht, thr;
    if (prof && prof.d.length >= 3) {
      const n = prof.d.length, D = prof.d[n - 1], hts = prof.h[0] + h1, hrs = prof.h[n - 1] + h2;
      tht = -Infinity; thr = -Infinity;   // mrad: m of rise per km, less the earth's curve
      for (let i = 1; i < n; i++) {
        const hi = i === n - 1 ? hrs : prof.h[i];
        tht = Math.max(tht, (hi - hts) / prof.d[i] - 1000 * prof.d[i] / (2 * AE));
      }
      for (let i = n - 2; i >= 0; i--) {
        const hi = i === 0 ? hts : prof.h[i], dr = D - prof.d[i];
        thr = Math.max(thr, (hi - hrs) / dr - 1000 * dr / (2 * AE));
      }
    } else {
      tht = -1000 * Math.sqrt(2 * Math.max(h1, 0.5) / (AE * 1000));
      thr = -1000 * Math.sqrt(2 * Math.max(h2, 0.5) / (AE * 1000));
    }
    const theta = Math.max(0.1, 1000 * dk / AE + tht + thr);
    const fG = fMHz / 1000, Lf = 25 * Math.log10(fG) - 2.5 * Math.log10(fG / 2) ** 2;
    const mid = cond.mid || { lat: 40, lon: -90 };
    const N0 = refractivity(mid, cond), Lc = 0.07;
    // scatter is a little stronger in the layered air of night and early morning
    const lSc = 190 + Lf + 20 * Math.log10(dk) + 0.573 * theta - 0.15 * N0 + Lc - 3 * (nightness(localHour(mid, cond)) - 0.5);
    const lBase = -10 * Math.log10(Math.pow(10, -lDiff / 10) + Math.pow(10, -lSc / 10));
    const T = D.TERRAIN[cond.terrain] || D.TERRAIN.flat;
    const terrain = terr ? 0 : T.loss * (1 - Math.exp(-dk / 30));
    const scatter = lSc < lDiff;
    // troposcatter fades more from hour to hour than a diffracted signal does
    const sigma = scatter ? Math.max(8, terr ? 6 : T.sigma) : (terr ? 6 : T.sigma);
    return { fspl, dLos, a, lDiff, lSc, lBase, terrain, sigma, scatter: scatter && dk > 50, theta, N0, terr, duct: duct(dk, fMHz, cond, mid, cond.water) };
  }
  function clutterLoss(st, c) {
    const hc = HS.data.CLUTTER[st.noise] ?? 6;
    if (c.hAnt >= hc) return 0;
    return Math.min(20, 4 + (hc - c.hAnt)) * (c.band.f > 300 ? 1.2 : 1);
  }
  // signal for a VHF/UHF path at distance dKm (lets the chart sweep distance with the same stations)
  function losBudget(tx, rx, txC, rxC, dKm, brg, back, cond, prof) {
    if (tx.loc && rx.loc) cond = { ...cond, mid: gcPoint(tx.loc, rx.loc, 0.5), water: dKm >= 80 ? pathWater(tx.loc, rx.loc) : null };
    const FT = 0.3048;
    let h1, h2, L;
    const dm = Math.max(dKm, 0.05) * 1000, aeM = AE * 1000;
    let elT, elR;
    if (prof) {
      h1 = txC.hAnt; h2 = rxC.hAnt;
      L = losCore(dKm, txC.band.f, h1, h2, cond, prof);
      const t = L.terr;
      if (t.clear) {
        elT = (Math.atan((t.hrs - t.hts) / dm) - dm / (2 * aeM)) * 180 / Math.PI;
        elR = (Math.atan((t.hts - t.hrs) / dm) - dm / (2 * aeM)) * 180 / Math.PI;
      } else {
        // aim at the terrain edge that blocks the path
        elT = Math.atan(t.Stim / 1000) * 180 / Math.PI;
        const rp = reverseProfile(prof), r = bullington(rp.d, rp.h, t.hrs, t.hts, 299.792458 / txC.band.f);
        elR = Math.atan(r.Stim / 1000) * 180 / Math.PI;
      }
    } else {
      const e1 = (tx.elevFt ?? 650) * FT, e2 = (rx.elevFt ?? 650) * FT, base = Math.min(e1, e2);
      h1 = txC.hAnt + e1 - base; h2 = rxC.hAnt + e2 - base;
      L = losCore(dKm, txC.band.f, h1, h2, cond);
      elT = (Math.atan((h2 - h1) / dm) - dm / (2 * aeM)) * 180 / Math.PI;
      elR = (Math.atan((h1 - h2) / dm) - dm / (2 * aeM)) * 180 / Math.PI;
    }
    elT = Math.max(-10, Math.min(30, elT)); elR = Math.max(-10, Math.min(30, elR));
    const gt = HS.nec.lookup(txC.ana.pat, brg, elT), gr = HS.nec.lookup(rxC.ana.pat, back, elR);
    const vt = HS.nec.vertFrac(txC.ana.pat, brg, elT), vr = HS.nec.vertFrac(rxC.ana.pat, back, elR);
    const polLoss = -10 * Math.log10(Math.max(0.01, vt * vr + (1 - vt) * (1 - vr)));
    const clutter = clutterLoss(tx, txC) + clutterLoss(rx, rxC);
    const loss = L.lBase + L.terrain + clutter + polLoss;
    const sig = txC.perpDbm + gt - loss + gr - rxC.totalLoss;
    const los = L.terr ? L.terr.clear : dKm <= L.dLos;
    // while a duct is up the antennas still couple through local clutter and polarization
    const dc = L.duct && L.duct.p > 0.001 ? (() => { const sd = txC.perpDbm + gt - (L.duct.loss + clutter + polLoss) + gr - rxC.totalLoss; return { p: L.duct.p, sig: sd, snr: sd - rxC.noiseDbm, water: L.duct.water }; })() : null;
    return { ...L, h1, h2, el: elT, gt, gr, polLoss, clutter, loss, sig, snr: sig - rxC.noiseDbm, los, ductC: dc };
  }

  function link(tx, rx, ctx, cond, txC, rxC) {
    const f = txC.band.f;
    if (txC.band.group === 'vu') {
      const db = distBearing(tx.loc, rx.loc), back = distBearing(rx.loc, tx.loc).brg;
      if (!txC.watts) return { km: db.km, brg: db.brg, back, ok: false, reason: 'Radio cannot transmit on this band', rel: {} };
      if (!rxC.radio.power[txC.band.id]) return { km: db.km, brg: db.brg, back, ok: false, reason: 'Their radio is not on this band', rel: {} };
      const b = losBudget(tx, rx, txC, rxC, db.km, db.brg, back, cond, ctx && ctx.prof);
      const rel = {};
      Object.entries(HS.data.MODES).forEach(([k, md]) => {
        const norm = normCdf((b.snr - md.snr) / b.sigma), dd = b.ductC ? b.ductC.p * normCdf((b.ductC.snr - md.snr) / 6) : 0;
        rel[k] = 1 - (1 - norm) * (1 - dd);
      });
      const ductInfo = b.ductC && b.ductC.snr > b.snr + 3 ? { ductChance: b.ductC.p, ductSig: b.ductC.sig, ductSnr: b.ductC.snr, ductS: sMeter(b.ductC.sig, true), ductWater: b.ductC.water } : {};
      return { km: db.km, brg: db.brg, back, ok: true, vu: true, hops: 0, h: 0, ...b, ...ductInfo, s: sMeter(b.sig, true), rel };
    }
    const { db, modes } = skyModes(tx.loc, rx.loc, f, cond);
    const back = distBearing(rx.loc, tx.loc).brg;
    // several hop paths can carry the signal at once: pick the one most likely to deliver it,
    // and count the band open if any of them is open
    const cands = [...modes.map(m => ({ ...m, mode: 'F2' })), ...esModes(tx.loc, rx.loc, f, cond)].map(m => {
      const gt = HS.nec.lookup(txC.ana.pat, db.brg, m.el);
      const gr = HS.nec.lookup(rxC.ana.pat, back, m.el);
      const sig = txC.perpDbm + gt - m.loss + gr - rxC.totalLoss;
      return { ...m, gt, gr, sig, snr: sig - rxC.noiseDbm };
    });
    if (f > 30 && db.km < 800 && txC.watts) {
      const lb = losBudget(tx, rx, freeChain(txC), freeChain(rxC), db.km, db.brg, back, cond, null);
      cands.push({ mode: 'LOS', hops: 0, el: lb.el, gt: lb.gt, gr: lb.gr, sig: lb.sig, snr: lb.snr, loss: lb.loss, pOpen: 1, los: lb.los, dLos: lb.dLos, scatter: lb.scatter, polLoss: lb.polLoss, clutter: lb.clutter, km: db.km });
      if (lb.ductC) cands.push({ mode: 'Duct', hops: 0, el: lb.el, gt: lb.gt, gr: lb.gr, sig: lb.ductC.sig, snr: lb.ductC.snr, pOpen: lb.ductC.p, loss: lb.duct.loss, km: db.km });
    }
    let best = null;
    cands.forEach(c => { c.score = c.pOpen * normCdf(c.snr / 7); if (!best || c.score > best.score) best = c; });
    if (!best || !txC.watts || !rxC.radio.power[txC.band.id]) return { km: db.km, brg: db.brg, back, ok: false, reason: !txC.watts ? 'Radio cannot transmit on this band' : !rxC.radio.power[txC.band.id] ? 'Their radio is not on this band' : 'Too close for a sky-wave hop', rel: {} };
    const rel = {};
    Object.entries(HS.data.MODES).forEach(([k, md]) => {
      rel[k] = 1 - cands.reduce((q, c) => q * (1 - c.pOpen * normCdf((c.snr - md.snr) / 7)), 1);
    });
    const pOpenAny = 1 - cands.reduce((q, c) => q * (1 - c.pOpen), 1);
    return { km: db.km, brg: db.brg, back, ok: true, ...best, pOpen: pOpenAny, pOpenBest: best.pOpen, paths: cands.length, s: sMeter(best.sig, f > 30), rel, esChance: 1 - cands.filter(c => c.mode === 'Es').reduce((q, c) => q * (1 - c.pOpen), 1), ductChance: (cands.find(c => c.mode === 'Duct') || {}).pOpen || 0 };
  }

  HS.prop = { waterAt, pathWater, refractivity, duct, esStrength, esChance, esModes, gridToLatLon, latLonToGrid, distBearing, gcPoint, skyModes, chain, link, sMeter, layer, swrOf, losCore, losBudget, bullington, smoothFit, reverseProfile, AE };
})(typeof window !== 'undefined' ? window : globalThis);
