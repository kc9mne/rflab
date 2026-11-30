/* RFLab app: state, station builder form, results and views.
 * Each station has one radio and two antenna systems: st.hf (40 m / 20 m) and st.vu (2 m / 70 cm). */
(function () {
  'use strict';
  const { data: D, antennas: A, prop: P } = HS;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'rflab.v1';
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const KM_MI = 0.621371;
  const mi = km => { const m = km * KM_MI; return m < 10 ? m.toFixed(1) : m.toFixed(0); };

  const ant = (type, o = {}) => ({ type, height: 35, endHeight: 35, dir: 90, cutFor: 'auto', radials: 16, gpRadials: 4, elements: 3, sections: 2, pol: 'h', span: 90, whip: '17', whipFt: 7, coilPos: 'base', coilQ: 150, ...o });
  const sysOf = (antenna, coax, coaxFt, match, power) => ({ antenna, coax, coaxFt, match, power });
  const stn = (id, name, grid, radio, noise, hf, vu, o = {}) => ({ id, name, grid, radio, ground: 'average', noise, elevFt: 650, elevAuto: true, hf, vu, ...o });
  const vuDefault = () => sysOf(ant('collinear', { height: 30, sections: 2 }), 'lmr400', 50, 'ideal', 50);
  const hfDefault = () => sysOf(ant('dipole', { height: 30, endHeight: 30 }), 'rg213', 50, 'choke', 100);

  function defaults() {
    return {
      band: '40m', hour: 17, month: new Date().getMonth() + 1, solar: 'mid', mode: 'ssb', terrain: 'real', coverage: false, sel: 'home', focus: { hf: 'r2', vu: 'v2' },
      home: stn('home', 'My station', 'EN50', 'ft991a', 'residential',
        sysOf(ant('efhw', { height: 14, endHeight: 20, dir: 90 }), 'rg8x', 60, '49to1', 100),
        sysOf(ant('jpole', { height: 25 }), 'rg8x', 50, 'ideal', 50)),
      remotes: [   // hidden: true = kept in the list but left off the cards and maps (toggle with the eye)
        stn('r1', 'Next state over', 'EN40', 'ic7300', 'residential', sysOf(ant('dipole', { height: 30, endHeight: 30, dir: 0 }), 'rg213', 50, 'choke', 100), vuDefault(), { hidden: true }),
        stn('r2', 'Down south', 'EM55', 'ftdx10', 'rural', sysOf(ant('vertical', { radials: 8 }), 'lmr400', 25, 'none', 100), vuDefault()),
        stn('r3', 'East coast', 'FN20', 'ft891', 'residential', sysOf(ant('doublet', { height: 40, endHeight: 30, dir: 0, cutFor: '40m' }), 'ladder', 80, 'none', 100), vuDefault(), { hidden: true }),
        stn('r4', 'Colorado contester', 'DM79', 'flex8400', 'quiet', sysOf(ant('yagi', { height: 55, dir: 75, elements: 3 }), 'lmr600', 120, 'hairpin', 100), vuDefault(), { ground: 'poor' }),
        stn('r5', 'London', 'IO91', 'ic7300', 'city', sysOf(ant('dipole', { height: 30, endHeight: 20, dir: 0 }), 'lmr400', 50, 'choke', 100), vuDefault()),
        stn('r6', 'Park activator (PERformer)', 'FM18', 'g90', 'quiet', sysOf(ant('performer', { span: 90, dir: 285 }), 'rg8x', 25, 'choke', 20), vuDefault(), { ground: 'good', hidden: true }),
        stn('v1', 'Handheld across town', 'EN50nm', 'uv5r', 'residential', hfDefault(), sysOf(ant('duck', { height: 5 }), 'rg58', 0, 'none', 4)),
        stn('v2', 'Mobile up the highway', 'EN50mt', 'ic2730a', 'rural', hfDefault(), sysOf(ant('mobile'), 'rg58', 15, 'none', 50)),
        stn('v3', 'Club station', 'EN50bk', 'ic9700', 'rural', hfDefault(), sysOf(ant('yagi', { height: 50, dir: 85, elements: 5, pol: 'h' }), 'lmr400', 100, 'hairpin', 100), { hidden: true }),
        stn('v4', 'Tower station', 'EM69aq', 'ts2000', 'rural', hfDefault(), sysOf(ant('collinear', { height: 100, sections: 3 }), 'ldf5', 130, 'ideal', 100), { hidden: true })
      ],
      repeaters: [rptDefault('p1', 'County repeater', 'EN50ip', '2m', '146.940', '−', '103.5', 150, 4, 'ldf5', 180, 50),
        rptDefault('p2', 'UHF repeater', 'EN50qk', '70cm', '444.250', '+', '107.2', 120, 4, 'ldf4', 140, 40)],
      via: { '2m': 'p1', '70cm': 'none' },
      pinA: null
    };
  }
  function rptDefault(id, name, grid, band, freq, offset, tone, towerFt, sections, coax, coaxFt, watts) {
    return stn(id, name, grid, 'rpt', 'rural', hfDefault(), sysOf(ant('collinear', { height: towerFt, sections }), coax, coaxFt, 'ideal', watts),
      { kind: 'repeater', band, freq, offset, tone, duplexer: 'cavity' });
  }
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  if (!S || !S.home || !S.home.hf || !S.remotes) S = defaults();
  if (!S.repeaters) { S.repeaters = defaults().repeaters; S.via = { '2m': 'p1', '70cm': 'none' }; }
  S.via = S.via || { '2m': 'none', '70cm': 'none' };
  S.sig = S.sig || { range: { hf: 4800, vu: 160 }, ref: { hf: null, vu: null }, el: 'auto' };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S, (k, v) => k === 'loc' ? undefined : v)); } catch (e) { /* storage is optional */ } };

  const grp = () => D.BANDS[S.band].group;
  const bandsIn = g => Object.values(D.BANDS).filter(b => b.group === g);
  const radioIn = (st, g) => bandsIn(g).some(b => D.RADIOS[st.radio].power[b.id]);
  const groupRemotes = () => S.remotes.filter(r => radioIn(r, grp()));
  const shownRemotes = () => groupRemotes().filter(r => !r.hidden);
  const css = getComputedStyle(document.documentElement);
  const colorOf = st => st.kind === 'repeater' ? css.getPropertyValue('--rpt').trim() : st.id === 'home' ? css.getPropertyValue('--accent').trim()
    : css.getPropertyValue('--s' + (1 + (Math.max(0, groupRemotes().indexOf(st)) % 8))).trim();
  const bandRepeaters = () => grp() === 'vu' ? S.repeaters.filter(r => r.band === S.band) : [];
  const viaRpt = () => { const r = bandRepeaters().find(x => x.id === S.via[S.band]); return r || null; };
  const RPT_COLOR = '#c9d6e2';
  const stations = () => [S.home, ...groupRemotes(), ...bandRepeaters()];
  const byId = id => [S.home, ...S.remotes, ...S.repeaters].find(s => s.id === id);
  const isRpt = st => st && st.kind === 'repeater';
  const rptLabel = r => `${r.freq || ''} ${r.offset || ''}${r.tone ? ' · PL ' + r.tone : ''}`.trim();
  const locOf = st => P.gridToLatLon(st.grid) || { lat: 0, lon: 0 };
  const focusId = () => S.focus[grp()];
  const FT = 0.3048;
  const normCdf = z => { const t = 1 / (1 + 0.3275911 * Math.abs(z / Math.SQRT2)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2); return 0.5 * (1 + (z >= 0 ? y : -y)); };

  /* ---------- terrain loading ---------- */
  const TR = HS.terrain;
  const realTerrain = () => grp() === 'vu' && S.terrain === 'real';
  let terrainTimer = null;
  function want(points) {
    if (TR.ready(points)) return true;
    TR.ensure(points).then(() => { clearTimeout(terrainTimer); terrainTimer = setTimeout(() => compute(true), 60); });
    return false;
  }
  const profCache = new Map();
  function profileFor(a, b) {
    const k = a.grid + '>' + b.grid;
    if (profCache.has(k)) return profCache.get(k);
    const pts = TR.pathPoints(a.loc, b.loc, P.distBearing(a.loc, b.loc).km);
    if (!want(pts)) return null;
    const p = TR.profile(a.loc, b.loc);
    if (p) profCache.set(k, p);
    return p;
  }
  // ground profile from a point along a bearing, sampled n+1 times out to km
  function profileAlong(a, brg, km, n) {
    const pts = []; for (let i = 0; i <= n; i++) pts.push(TR.dest(a, brg, km * i / n));
    if (!want(pts)) return null;
    const h = pts.map(p => TR.elev(p.lat, p.lon));
    if (h.some(v => v == null)) return null;
    return { d: pts.map((p, i) => km * i / n), h, km };
  }
  const sub = (p, k) => ({ d: p.d.slice(0, k + 1), h: p.h.slice(0, k + 1), km: p.d[k] });
  const terrainDown = () => { const t = TR.status(); return t.failures > 0 && t.successes === 0; };

  /* ---------- top bar ---------- */
  function initTop() {
    $('#bandSeg').innerHTML = Object.values(D.BANDS).map(b => `<button type="button" role="radio" data-band="${b.id}" aria-checked="${b.id === S.band}">${b.label}</button>`).join('');
    $('#month').innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}" ${i + 1 === S.month ? 'selected' : ''}>${m}</option>`).join('');
    $('#solar').innerHTML = Object.entries(D.SOLAR).map(([k, v]) => `<option value="${k}" ${k === S.solar ? 'selected' : ''}>${v.label}</option>`).join('');
    $('#mode').innerHTML = Object.entries(D.MODES).map(([k, v]) => `<option value="${k}" ${k === S.mode ? 'selected' : ''}>${v.label}</option>`).join('');
    $('#terrain').innerHTML = Object.entries(D.TERRAIN).map(([k, v]) => `<option value="${k}" ${k === S.terrain ? 'selected' : ''}>${v.label}</option>`).join('');
    $('#via').innerHTML = `<option value="none">Simplex (direct)</option>` + bandRepeaters().map(r => `<option value="${r.id}" ${S.via[S.band] === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
    $('#viaWrap').hidden = grp() !== 'vu';
    $('#hour').value = S.hour; $('#hourOut').textContent = String(S.hour).padStart(2, '0') + ':00Z';
    document.querySelectorAll('.hf-only').forEach(e => { e.hidden = grp() !== 'hf'; });
    document.querySelectorAll('.vu-only').forEach(e => { e.hidden = grp() !== 'vu'; });
    $('#covBtn').hidden = !(typeof view !== 'undefined' && view === 'map' && grp() === 'vu');
    $('#covBtn').setAttribute('aria-pressed', !!S.coverage); $('#covBtn').textContent = S.coverage ? 'Hide coverage' : 'Show coverage';
  }
  $('#bandSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const was = grp(); S.band = b.dataset.band;
    if (grp() !== was) S.mode = grp() === 'vu' ? 'fm' : 'ssb';
    if (!stations().includes(byId(S.sel))) S.sel = 'home';   // e.g. a 2 m repeater while on 70 cm
    initTop(); renderTabs(); renderForm(); compute();
  });
  $('#hour').addEventListener('input', e => { S.hour = +e.target.value; $('#hourOut').textContent = String(S.hour).padStart(2, '0') + ':00Z'; compute(true); });
  $('#month').addEventListener('change', e => { S.month = +e.target.value; compute(); });
  $('#solar').addEventListener('change', e => { S.solar = e.target.value; compute(); });
  $('#mode').addEventListener('change', e => { S.mode = e.target.value; compute(true); });
  $('#via').addEventListener('change', e => { S.via[S.band] = e.target.value; compute(true); });
  $('#terrain').addEventListener('change', e => { S.terrain = e.target.value; renderForm(); compute(true); });

  /* ---------- station tabs + form ---------- */
  function renderTabs() {
    const hidden = S.remotes.length - groupRemotes().length;
    const eye = st => `<button type="button" class="eye" data-eye="${st.id}" aria-pressed="${!st.hidden}" aria-label="${st.hidden ? 'Show' : 'Hide'} ${esc(st.name)} on cards and maps" title="${st.hidden ? 'Show on cards and maps' : 'Hide from cards and maps'}"><svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M1.5 10S5 4 10 4s8.5 6 8.5 6-3.5 6-8.5 6S1.5 10 1.5 10Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.6" fill="currentColor"/>${st.hidden ? '<path d="M3 17 17 3" stroke="currentColor" stroke-width="1.8"/>' : ''}</svg></button>`;
    const nShown = shownRemotes().length, nAll = groupRemotes().length;
    $('#stationTabs').innerHTML = stations().map(st => {
      const tab = `<button type="button" role="tab" class="stab${isRpt(st) ? ' rpt' : ''}${st.hidden ? ' off' : ''}" data-id="${st.id}" aria-selected="${st.id === S.sel}">${isRpt(st) ? '<span class="rbadge" aria-hidden="true">R</span>' : `<span class="dot" style="background:${colorOf(st)}"></span>`}${esc(st.name)}</button>`;
      return st.id === 'home' || isRpt(st) ? tab : `<span class="stab-item">${tab}${eye(st)}</span>`;
    }).join('') +
      (S.remotes.length < 12 ? `<button type="button" class="stab add" id="addStation">+ Add station</button>` : '') +
      (grp() === 'vu' && S.repeaters.length < 8 ? `<button type="button" class="stab add" id="addRepeater">+ Add repeater</button>` : '') +
      `<p class="hint tabs-note">${nAll ? `${nShown} of ${nAll} stations shown: <button type="button" class="linkbtn plain" id="showAll">Show all</button> · <button type="button" class="linkbtn plain" id="hideAll">Hide all</button>. ` : ''}${hidden ? `${hidden} more ${hidden > 1 ? 'have' : 'has'} ${grp() === 'vu' ? 'an HF-only' : 'a VHF/UHF-only'} radio.` : ''}</p>`;
  }
  $('#stationTabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.eye) { const st = byId(b.dataset.eye); st.hidden = !st.hidden; renderTabs(); if (S.sel === st.id) renderForm(); compute(true); return; }
    if (b.id === 'showAll' || b.id === 'hideAll') { groupRemotes().forEach(r => { r.hidden = b.id === 'hideAll'; }); renderTabs(); renderForm(); compute(true); return; }
    if (b.id === 'addRepeater') {
      const id = 'p' + Date.now().toString(36);
      S.repeaters.push(rptDefault(id, 'New repeater', 'EN50lm', S.band, S.band === '2m' ? '147.000' : '443.000', '+', '', 100, 3, 'ldf4', 120, 50));
      S.sel = id; renderTabs(); renderForm(); initTop(); compute(); return;
    }
    if (b.id === 'addStation') {
      const id = 'r' + Date.now().toString(36);
      const vu = grp() === 'vu';
      S.remotes.push(stn(id, 'New station', vu ? 'EN50pp' : 'EM79', vu ? 'ic2730a' : 'ic7300', 'residential', hfDefault(), vuDefault()));
      S.sel = id; S.focus[grp()] = id;
    } else { S.sel = b.dataset.id; if (S.sel !== 'home' && !isRpt(byId(S.sel))) S.focus[grp()] = S.sel; }
    renderTabs(); renderForm(); compute();
  });

  const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(label)}</option>`;
  const compass = d => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((d % 360) + 360) % 360 / 45) % 8];

  function renderForm() {
    const st = byId(S.sel) || S.home, g = grp(), sys = st[g];
    const T = A.TYPES[sys.antenna.type];
    const radio = D.RADIOS[st.radio];
    const maxW = radio.power[S.band] || 0;
    const hl = T.heightLabels || {};
    const coaxGroups = {};
    Object.entries(D.COAX).forEach(([k, c]) => (coaxGroups[c.group] = coaxGroups[c.group] || []).push([k, c]));
    const has = (r, gg) => bandsIn(gg).some(b => r.power[b.id]);
    const rg = { both: [], hf: [], vu: [] };
    Object.entries(D.RADIOS).filter(([, r]) => !r.repeater).forEach(([k, r]) => rg[has(r, 'hf') && has(r, 'vu') ? 'both' : has(r, 'hf') ? 'hf' : 'vu'].push([k, r]));
    const range = (id, label, val, min, max, step, unit, fmt) => `<label class="field"><span>${label}</span><span class="rv"><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output for="${id}">${fmt ? fmt(val) : val + ' ' + unit}</output></span></label>`;
    const p = sys.antenna, ty = p.type;
    let antFields = '';
    if (T.params.includes('height')) antFields += range('a-height', hl.height || (ty === 'yagi' ? 'Boom height' : ty === 'gp' ? 'Base height' : 'Center height'), p.height, ty === 'duck' ? 2 : 3, ty === 'duck' ? 30 : 150, 1, 'ft');
    if (T.params.includes('endHeight')) antFields += range('a-endHeight', hl.endHeight || 'Wire end height', p.endHeight, 3, 150, 1, 'ft');
    if (T.params.includes('dir')) antFields += range('a-dir', T.dirLabel || (ty === 'efhw' ? 'Wire runs toward' : (ty === 'hloop' || ty === 'delta') ? 'Orientation' : 'Wire runs'), p.dir, 0, 359, 1, '°', v => `${v}° ${compass(v)}`);
    if (T.params.includes('span')) antFields += `<label class="field"><span>Radial span</span><select id="a-span">${opt(90, '90° apart (directional)', p.span || 90)}${opt(180, '180° apart (omni)', p.span || 90)}</select></label>`;
    if (T.params.includes('whip')) antFields += `<label class="field"><span>Whip</span><select id="a-whip">${opt('full', 'Full length from the plan', p.whip)}${opt('25', '25 ft whip, base coil when short', p.whip)}${opt('17', '17 ft whip, base coil when short', p.whip)}</select></label>`;
    if (T.params.includes('whipFt')) antFields += `<label class="field"><span>Whip length</span><select id="a-whipFt">${[4, 5, 7, 10, 13, 17, 25].map(n => opt(n, n + ' ft', p.whipFt)).join('')}</select></label>`;
    if (T.params.includes('coilPos')) antFields += `<label class="field"><span>Coil position</span><select id="a-coilPos">${opt('base', 'Base', p.coilPos)}${opt('center', 'Center of the whip', p.coilPos)}</select></label>`;
    if (T.params.includes('coilQ')) antFields += `<label class="field"><span>Coil quality (Q)</span><select id="a-coilQ">${[[50, 'Q 50: molded mobile stick'], [100, 'Q 100: small portable coil'], [200, 'Q 200: good air-wound coil'], [400, 'Q 400: large air-wound coil']].map(([q, l]) => opt(q, l, p.coilQ)).join('')}</select></label>`;
    if (T.params.includes('elements')) antFields += `<label class="field"><span>Elements</span><select id="a-elements">${[2, 3, 4, 5].map(n => opt(n, n + ' elements', p.elements)).join('')}</select></label>`;
    if (T.params.includes('pol') && g === 'vu') antFields += `<label class="field"><span>Polarization</span><select id="a-pol">${opt('h', 'Horizontal (SSB, CW)', p.pol)}${opt('v', 'Vertical (FM)', p.pol)}</select></label>`;
    if (T.params.includes('sections')) antFields += `<label class="field"><span>Stacked sections</span><select id="a-sections">${[2, 3, 4].map(n => opt(n, n + ' × λ/2', p.sections)).join('')}</select></label>`;
    if (T.params.includes('radials')) antFields += `<label class="field"><span>Buried radials</span><select id="a-radials">${[[1, 'Ground rod only'], [4, '4 radials'], [8, '8 radials'], [16, '16 radials'], [32, '32 radials'], [64, '64 radials']].map(([n, l]) => opt(n, l, p.radials)).join('')}</select></label>`;
    if (T.params.includes('gpRadials')) antFields += `<label class="field"><span>Raised radials</span><select id="a-gpRadials">${[2, 3, 4].map(n => opt(n, n + ' radials', p.gpRadials)).join('')}</select></label>`;
    if (T.params.includes('cutFor')) antFields += `<label class="field"><span>Cut for</span><select id="a-cutFor">${opt('auto', 'Operating band', p.cutFor)}${bandsIn(g).map(b => opt(b.id, b.label, p.cutFor)).join('')}</select></label>`;
    let aim = '';
    if (ty === 'yagi') {
      const others = stations().filter(o => o.id !== st.id);
      aim = `<div class="field wide"><span>Aim at</span><div class="aim">${others.map(o => `<button type="button" data-aim="${o.id}">${esc(o.name)}</button>`).join('')}</div></div>`;
    }
    const avail = Object.entries(A.TYPES).filter(([, t]) => t.groups.includes(g));
    const fams = [...new Set(avail.map(([, t]) => t.family || 'Standard antennas'))];
    const typeOpts = fams.map(f => `<optgroup label="${esc(f)}">${avail.filter(([, t]) => (t.family || 'Standard antennas') === f).map(([k, t]) => opt(k, t.name, ty)).join('')}</optgroup>`).join('');
    const cr = T.credit;
    const credit = cr ? `<p class="hint credit">Design by ${esc(cr.by)}. Free plans and build details at <a href="${cr.site}" target="_blank" rel="noopener">kj6er.net</a> (<a href="${cr.plan}" target="_blank" rel="noopener">${esc(T.name.split(' ')[0])} plan PDF</a>). RFLab models it from the published dimensions.</p>` : '';

    const rpt = isRpt(st);
    $('#stationForm').innerHTML = `
      <div class="fgroup">
        <div class="fgroup-title">${rpt ? 'Repeater' : 'Station'} ${st.id !== 'home' ? '<button type="button" class="linkbtn" id="delStation">Remove</button>' : ''}</div>
        <div class="frow">
          <label class="field"><span>Name</span><input id="f-name" value="${esc(st.name)}" maxlength="28"></label>
          <label class="field"><span>Grid square</span><input id="f-grid" value="${esc(st.grid)}" maxlength="6" spellcheck="false" aria-describedby="gridHelp"></label>
        </div>
        ${st.id !== 'home' && !rpt ? `<label class="check"><input type="checkbox" id="f-shown" ${st.hidden ? '' : 'checked'}> Show on cards and maps</label>` : ''}
        <p class="hint" id="gridHelp">${P.gridToLatLon(st.grid) ? (g === 'vu' ? 'Use 6 characters (like EN50nm) for local stations.' : '') : 'Enter a 4 or 6 character grid, like EN50 or EN50wb.'}</p>
        ${g === 'vu' ? `<div class="frow"><div class="field"><label for="f-elevFt">Ground elevation (ft above sea level)</label><input id="f-elevFt" type="number" min="-200" max="29000" step="10" value="${st.elevFt ?? 650}" ${S.terrain === 'real' && st.elevAuto !== false ? 'disabled' : ''}>
          ${S.terrain === 'real' ? `<label class="check"><input type="checkbox" id="f-elevAuto" ${st.elevAuto !== false ? 'checked' : ''}> From elevation data</label>` : ''}</div>
          <label class="field"><span>Local noise</span><select id="f-noise">${Object.entries(D.NOISE).map(([k, n]) => opt(k, n.label, st.noise)).join('')}</select></label></div>
          <p class="hint">Local noise also sets how tall the trees and buildings around the antenna are.</p>` : ''}
      </div>
      ${rpt ? `<div class="fgroup">
        <div class="fgroup-title">Repeater settings</div>
        <div class="frow">
          <label class="field"><span>Band</span><select id="f-rband">${bandsIn('vu').map(b => opt(b.id, b.label, st.band)).join('')}</select></label>
          <label class="field"><span>Output (MHz)</span><input id="f-freq" value="${esc(st.freq || '')}" maxlength="9" inputmode="decimal"></label>
          <label class="field"><span>Offset</span><select id="f-offset">${opt('−', '− ' + D.RPT_OFFSET[st.band], st.offset)}${opt('+', '+ ' + D.RPT_OFFSET[st.band], st.offset)}</select></label>
          <label class="field"><span>Tone (PL, Hz)</span><input id="f-tone" value="${esc(st.tone || '')}" maxlength="6" inputmode="decimal"></label>
        </div>
        <label class="field"><span>Duplexer</span><select id="f-duplexer">${Object.entries(D.DUPLEX).map(([k, d]) => opt(k, `${d.name} (${d.loss} dB)`, st.duplexer)).join('')}</select></label>
        ${range('s-power', 'Transmitter power', Math.min(sys.power || 50, 100), 5, 100, 5, 'W')}
        <p class="hint">Frequency, offset and tone are labels for you; the model uses band, power, receiver and duplexer loss.</p>
      </div>` : `<div class="fgroup">
        <div class="fgroup-title">Radio</div>
        <label class="field"><span>Transceiver</span><select id="f-radio">
          <optgroup label="HF + VHF/UHF">${rg.both.map(([k, r]) => opt(k, r.name, st.radio)).join('')}</optgroup>
          <optgroup label="HF">${rg.hf.map(([k, r]) => opt(k, r.name, st.radio)).join('')}</optgroup>
          <optgroup label="VHF / UHF">${rg.vu.map(([k, r]) => opt(k, r.name, st.radio)).join('')}</optgroup>
        </select></label>
        ${maxW ? range('s-power', 'Power', Math.min(sys.power || maxW, maxW), 1, maxW, 1, 'W') : `<p class="warn">${esc(radio.name)} does not transmit on ${D.BANDS[S.band].label}.</p>`}
      </div>`}
      <div class="fgroup">
        <div class="fgroup-title">${g === 'vu' ? 'VHF/UHF' : 'HF'} feedline</div>
        <div class="frow">
          <label class="field"><span>Cable</span><select id="s-coax">${Object.entries(coaxGroups).map(([gn, list]) => `<optgroup label="${gn}">${list.map(([k, c]) => opt(k, c.name, sys.coax)).join('')}</optgroup>`).join('')}</select></label>
          <label class="field"><span>Length (ft)</span><input id="s-coaxFt" type="number" min="0" max="1000" step="1" value="${sys.coaxFt}"></label>
        </div>
      </div>
      <div class="fgroup">
        <div class="fgroup-title">${g === 'vu' ? 'VHF/UHF' : 'HF'} antenna</div>
        <label class="field"><span>Type</span><select id="a-type">${typeOpts}</select></label>
        <p class="hint">${esc(T.hint)}</p>
        ${credit}
        <div class="frow">${antFields}</div>
        ${aim}
        <div class="frow">
          <label class="field"><span>At the feedpoint</span><select id="s-match">${Object.entries(D.MATCH).filter(([k]) => (k !== 'hairpin' || ty === 'yagi') && (k !== 'ideal' || T.match === 'ideal')).map(([k, m]) => opt(k, m.name, sys.match)).join('')}</select></label>
          ${g === 'hf' ? `<label class="field"><span>Ground</span><select id="f-ground">${Object.entries(D.GROUNDS).map(([k, gr]) => opt(k, gr.label, st.ground)).join('')}</select></label>` : ''}
        </div>
        ${g === 'hf' ? `<label class="field"><span>Local noise</span><select id="f-noise">${Object.entries(D.NOISE).map(([k, n]) => opt(k, n.label, st.noise)).join('')}</select></label>` : ''}
      </div>`;
  }

  const form = $('#stationForm');
  form.addEventListener('input', e => {
    const st = byId(S.sel), sys = st[grp()]; const t = e.target; if (!t.id) return;
    const [kind, key] = t.id.split('-');
    const out = t.parentElement.querySelector('output');
    if (t.type === 'range' && out) out.textContent = key === 'dir' ? `${t.value}° ${compass(+t.value)}` : `${t.value} ${key === 'power' ? 'W' : 'ft'}`;
    if (t.tagName === 'SELECT' || t.type === 'checkbox') return; // handled on change
    if (kind === 'f') {
      if (key === 'name') { st.name = t.value || 'Station'; renderTabs(); }
      else if (key === 'grid') {
        const gv = t.value.trim();
        const ok = !!P.gridToLatLon(gv);
        $('#gridHelp').textContent = ok ? '' : 'Enter a 4 or 6 character grid, like EN50 or EN50wb.';
        if (ok) st.grid = gv.slice(0, 2).toUpperCase() + gv.slice(2, 4) + gv.slice(4).toLowerCase(); else return;
      } else if (key === 'elevFt') { if (t.value === '' || isNaN(+t.value)) return; st.elevFt = +t.value; }
      else if (key === 'freq' || key === 'tone') { st[key] = t.value.trim(); renderCards(); return; }
    } else if (kind === 's') {
      if (key === 'power') sys.power = +t.value;
      else if (key === 'coaxFt') { if (t.value === '' || !(+t.value >= 0)) return; sys.coaxFt = Math.min(1000, +t.value); }
    } else if (kind === 'a') sys.antenna[key] = +t.value;
    compute(key === 'name');
  });
  form.addEventListener('change', e => {
    const st = byId(S.sel), sys = st[grp()]; const t = e.target;
    if (t.id === 'f-elevAuto') { st.elevAuto = t.checked; renderForm(); compute(); return; }
    if (t.id === 'f-shown') { st.hidden = !t.checked; renderTabs(); compute(true); return; }
    if (t.tagName !== 'SELECT') return;
    const [kind, key] = t.id.split('-');
    if (kind === 'f' && key === 'rband') {
      st.band = t.value; S.band = t.value; initTop(); renderTabs(); renderForm(); compute(); return;
    }
    if (kind === 'f') {
      st[key] = t.value;
      if (key === 'radio') {
        ['hf', 'vu'].forEach(g => { const m = Math.max(0, ...bandsIn(g).map(b => D.RADIOS[t.value].power[b.id] || 0)); if (m) st[g].power = m; });
        if (st.id !== 'home' && !radioIn(st, grp())) { S.sel = 'home'; renderTabs(); }
        renderForm(); renderTabs();
      }
    } else if (kind === 's') {
      sys[key] = t.value;
      if (key === 'coax' && D.COAX[t.value].balanced && sys.match !== 'none') { sys.match = 'none'; renderForm(); }
    } else if (key === 'type') {
      sys.antenna.type = t.value; sys.match = A.TYPES[t.value].match;
      if (D.COAX[sys.coax].balanced) sys.match = 'none';
      if (t.value === 'duck') { sys.antenna.height = 5; sys.coaxFt = 0; }
      renderForm();
    } else sys.antenna[key] = (key === 'cutFor' || key === 'pol' || key === 'whip' || key === 'coilPos') ? t.value : +t.value;
    compute();
  });
  form.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'delStation') {
      S.remotes = S.remotes.filter(r => r.id !== S.sel); S.repeaters = S.repeaters.filter(r => r.id !== S.sel); S.sel = 'home';
      Object.keys(S.via).forEach(k => { if (!byId(S.via[k])) S.via[k] = 'none'; }); initTop();
      ['hf', 'vu'].forEach(g => { if (!byId(S.focus[g])) S.focus[g] = (S.remotes[0] || {}).id; });
      renderTabs(); renderForm(); compute(); return;
    }
    if (b.dataset.aim) {
      const st = byId(S.sel), o = byId(b.dataset.aim);
      st[grp()].antenna.dir = Math.round(P.distBearing(locOf(st), locOf(o)).brg) % 360;
      renderForm(); compute();
    }
  });

  /* ---------- compute + render ---------- */
  let view3d, globe, sigmap, view = 'antenna', timer = null, last = null;
  function compute(fast) {
    clearTimeout(timer);
    const run = () => doCompute();
    if (fast) { timer = setTimeout(run, 0); return; }
    $('#busy').textContent = 'Solving antenna…'; $('#busy').hidden = false;
    timer = setTimeout(run, 30);
  }

  function doCompute() {
    if (!stations().includes(byId(S.sel))) { S.sel = 'home'; renderTabs(); renderForm(); }
    save();
    const vu = grp() === 'vu';
    const cond = { hour: S.hour, month: S.month, ssn: D.SOLAR[S.solar].ssn, terrain: S.terrain };
    const all = stations();
    all.forEach(st => { st.loc = locOf(st); });
    if (realTerrain()) all.forEach(st => {
      if (st.elevAuto === false || !want([st.loc])) return;
      const e = TR.elev(st.loc.lat, st.loc.lon);
      if (e != null) {
        st.elevFt = Math.round(e / FT);
        const f = $('#f-elevFt'); if (f && st.id === S.sel && document.activeElement !== f) f.value = st.elevFt;
      }
    });
    const ch = {}; all.forEach(st => { ch[st.id] = P.chain(st, S.band); });
    if (!byId(focusId()) || !shownRemotes().includes(byId(focusId()))) S.focus[grp()] = (shownRemotes()[0] || {}).id;
    const res = shownRemotes().map(r => {
      const prof = realTerrain() ? profileFor(S.home, r) : null;
      const out = P.link(S.home, r, prof ? { prof } : null, cond, ch.home, ch[r.id]);
      const back = P.link(r, S.home, prof ? { prof: P.reverseProfile(prof) } : null, cond, ch[r.id], ch.home);
      let day = null;
      if (!vu) {
        day = [];
        const six = D.BANDS[S.band].f > 30;
        for (let h = 0; h < 24; h++) { const L = P.link(S.home, r, null, { ...cond, hour: h }, ch.home, ch[r.id]); day.push(six ? (L.ok ? 100 * L.rel[S.mode] : 0) : L.snr); }
      }
      return { st: r, out, back, day, prof, color: colorOf(r) };
    });
    // repeaters: can each one hear you, and can you hear it?
    const rpts = bandRepeaters().map(R => {
      const prof = realTerrain() ? profileFor(S.home, R) : null;
      return { st: R, prof,
        up: P.link(S.home, R, prof ? { prof } : null, cond, ch.home, ch[R.id]),
        down: P.link(R, S.home, prof ? { prof: P.reverseProfile(prof) } : null, cond, ch[R.id], ch.home) };
    });
    const V = viaRpt(), vr = V && rpts.find(x => x.st.id === V.id);
    if (vr) res.forEach(r => {
      const prof = realTerrain() ? profileFor(r.st, V) : null;
      const theirUp = P.link(r.st, V, prof ? { prof } : null, cond, ch[r.st.id], ch[V.id]);
      const theirDown = P.link(V, r.st, prof ? { prof: P.reverseProfile(prof) } : null, cond, ch[V.id], ch[r.st.id]);
      r.simplex = { out: r.out, back: r.back }; r.theirUp = theirUp; r.theirDown = theirDown;
      r.out = viaLink(vr.up, theirDown, r.out, V); r.back = viaLink(theirUp, vr.down, r.back, V);
    });
    let A_ = null;
    if (S.pinA && D.BANDS[S.pinA.band] && D.BANDS[S.pinA.band].group === grp()) {
      const st = { ...JSON.parse(JSON.stringify(S.pinA.home)), id: 'home', loc: S.home.loc };
      const cA = P.chain(st, S.band);
      let upA = null, downA = null;
      if (vr) { upA = P.link(st, V, vr.prof ? { prof: vr.prof } : null, cond, cA, ch[V.id]); downA = P.link(V, st, vr.prof ? { prof: P.reverseProfile(vr.prof) } : null, cond, ch[V.id], cA); }
      A_ = { st, chain: cA, res: res.map(r => vr
        ? { out: viaLink(upA, r.theirDown, r.out, V), back: viaLink(r.theirUp, downA, r.back, V) }
        : { out: P.link(st, r.st, r.prof ? { prof: r.prof } : null, cond, cA, ch[r.st.id]), back: P.link(r.st, st, r.prof ? { prof: P.reverseProfile(r.prof) } : null, cond, ch[r.st.id], cA) }) };
    }
    last = { cond, ch, res, A: A_, vu, rpts, via: vr || null };
    last.coverage = vu && S.coverage && view === 'map' ? coverage() : null;
    last.signal = view === 'signal' ? signalGrid() : null;
    renderSystem(); renderCards(); renderViews(); renderSignal(); renderPlots(); renderProfile(); renderCaveats();
    const ts = TR.status();
    $('#busy').hidden = !(realTerrain() && ts.loading);
    $('#busy').textContent = 'Loading elevation data…';
    $('#restoreA').hidden = $('#clearA').hidden = !S.pinA;
    $('#pinA').textContent = S.pinA ? 'Save my setup as A again' : 'Save my setup as A';
  }

  // a contact through a repeater: the signal has to make both legs; the weaker leg decides
  function viaLink(a, b, direct, R) {
    const base = { km: direct.km, brg: direct.brg, back: direct.back, via: R, legs: [a, b], vu: true };
    if (!a.ok || !b.ok) return { ...base, ok: false, reason: !a.ok ? a.reason : b.reason, rel: {} };
    const rel = {}; Object.keys(D.MODES).forEach(k => { rel[k] = (a.rel[k] || 0) * (b.rel[k] || 0); });
    const weak = a.snr <= b.snr ? 0 : 1;
    return { ...base, ok: true, sig: b.sig, s: b.s, snr: Math.min(a.snr, b.snr), rel, weak, gt: a.gt, gr: b.gr, el: a.el, h: 0, hops: 0 };
  }

  const fmtW = w => w >= 10 ? w.toFixed(0) : w.toFixed(1);
  function renderSystem() {
    const st = byId(S.sel) || S.home, c = last.ch[st.id];
    const z = c.zAntenna, pct = x => Math.max(0, x * 100);
    const W = c.watts, pAnt = W * Math.pow(10, -c.totalLoss / 10);
    const lossW = db => W * (1 - Math.pow(10, -db / 10));
    const coaxW = lossW(c.matchedLoss), misW = Math.max(0, lossW(c.lineLoss) - coaxW);
    const duckW = Math.max(0, W * Math.pow(10, -(c.totalLoss - c.antLoss) / 10) - pAnt);
    const devW = Math.max(0, W - pAnt - coaxW - misW - duckW);
    // power the loading coil (or other lumped load) turns into heat comes out of what reaches the antenna
    const coilFrac = Math.min(1, (c.ana.sol.loads || []).reduce((a, l) => a + l.lossFrac, 0));
    const coilW = pAnt * coilFrac, antW = duckW + coilW, pRad = pAnt - coilW;
    const pk = c.ana.pat;
    const swr = v => v > 50 ? '50+:1' : v.toFixed(2) + ':1';
    const multiFeed = !!c.ana.model.feeds;
    $('#system').innerHTML = `
      <h3>${esc(st.name)} on ${c.band.label}</h3>
      ${W ? `<div class="budget">
        <div class="budget-bar" role="img" aria-label="${fmtW(pRad)} of ${W} watts radiated">
          <span class="b-out" style="width:${pct(pRad / W)}%"></span><span class="b-coax" style="width:${pct(coaxW / W)}%"></span><span class="b-mis" style="width:${pct(misW / W)}%"></span><span class="b-dev" style="width:${pct(devW / W)}%"></span><span class="b-ant" style="width:${pct(antW / W)}%"></span>
        </div>
        <div class="budget-key"><span><i class="b-out"></i>${fmtW(pRad)} W ${antW > 0.05 ? 'radiated' : 'reach the antenna'}</span>${coaxW > 0.05 ? `<span><i class="b-coax"></i>coax ${fmtW(coaxW)} W</span>` : ''}${misW > 0.05 ? `<span><i class="b-mis"></i>SWR loss ${fmtW(misW)} W</span>` : ''}${devW > 0.05 ? `<span><i class="b-dev"></i>${c.dupLoss ? 'duplexer' : 'balun / tuner'} ${fmtW(devW)} W</span>` : ''}${antW > 0.05 ? `<span><i class="b-ant"></i>${coilW > duckW ? 'heat in the coil' : 'lost in the antenna'} ${fmtW(antW)} W</span>` : ''}</div>
      </div>` : ''}
      <dl class="kv">
        <dt>Feedpoint impedance</dt><dd>${multiFeed ? 'matched (phasing network)' : `${z.r.toFixed(0)} ${z.x < 0 ? '−' : '+'} j${Math.abs(z.x).toFixed(0)} Ω`}</dd>
        ${c.match.ideal && !multiFeed ? `<dt>After ${esc(c.match.name.toLowerCase())}</dt><dd>50 Ω</dd>` : ''}
        ${c.z.r - z.r > 0.5 ? `<dt>Ground loss resistance</dt><dd>${(c.z.r - z.r).toFixed(1)} Ω</dd>` : ''}
        <dt>SWR on the line</dt><dd>${swr(c.swrLine)}${c.coax.z0 !== 50 ? ` (${c.coax.z0} Ω)` : ''}</dd>
        <dt>SWR at the radio</dt><dd>${swr(c.swrRadio)}</dd>
        <dt>Tuner</dt><dd>${esc(c.tuner)}</dd>
        <dt>Coax loss (matched)</dt><dd>${c.matchedLoss.toFixed(2)} dB</dd>
        <dt>Extra loss from SWR</dt><dd>${c.mismatchLoss.toFixed(2)} dB</dd>
        ${c.dupLoss ? `<dt>Duplexer loss</dt><dd>${c.dupLoss.toFixed(1)} dB each way</dd>` : ''}
        <dt>Total system loss</dt><dd>${c.totalLoss.toFixed(2)} dB</dd>
        ${(c.ana.sol.loads || []).map(ld => `<dt>${esc(ld.name || 'Load')}</dt><dd>${ld.L ? ld.L.toFixed(2) + ' µH' : ''}${ld.C ? ' ' + ld.C.toFixed(0) + ' pF' : ''}${ld.Q ? ', Q ' + ld.Q : ''}</dd>
          <dt>Heat in the ${ld.L && !ld.C ? 'coil' : 'load'}</dt><dd>${(100 * ld.lossFrac).toFixed(0)}% (${(10 * Math.log10(Math.max(1e-6, 1 - ld.lossFrac))).toFixed(1)} dB)</dd>`).join('')}
        <dt>Peak gain</dt><dd>${pk.max.toFixed(1)} dBi at ${pk.maxEl}°</dd>
        ${last.vu ? `<dt>Antenna height</dt><dd>${(c.hAnt / A.FT).toFixed(0)} ft</dd>` : ''}
        <dt>Receive noise floor</dt><dd>${P.sMeter(c.noiseDbm, last.vu || c.band.f > 30)} (${c.noiseDbm.toFixed(0)} dBm)</dd>
      </dl>
      ${c.warn.map(w => `<p class="warn">${esc(w)}</p>`).join('')}`;
  }

  function relPill(rel) {
    const p = rel ?? 0, cls = p >= 0.8 ? 'good' : p >= 0.4 ? 'fair' : 'poor', word = p >= 0.8 ? 'Good' : p >= 0.4 ? 'Fair' : 'Unlikely';
    return `<span class="pill ${cls}">${D.MODES[S.mode].label} ${word} · ${Math.round(p * 100)}%</span>`;
  }
  function dirBlock(label, L) {
    if (!L.ok) return `<div class="dir"><span class="dir-label">${label}</span><span class="smeter">—</span><span class="snr">${esc(L.reason)}</span></div>`;
    return `<div class="dir"><span class="dir-label">${label}</span><span class="smeter">${L.s}</span><span class="snr">SNR ${L.snr > 0 ? '+' : ''}${L.snr.toFixed(0)} dB</span>${relPill(L.rel[S.mode])}</div>`;
  }
  const sg = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);
  function pathText(o, r) {
    if (o.via) {
      const [a, b] = o.legs, rn = esc(o.via.name);
      if (!o.ok) return `Through ${rn}: ${!a.ok ? 'your signal' : 'its signal'} can't make the trip.`;
      const leg = (L, lab) => `${lab} ${L.s}, SNR ${L.snr > 0 ? '+' : ''}${L.snr.toFixed(0)} dB`;
      const simp = r && r.simplex && r.simplex.out.ok ? `<br>Simplex instead: ${r.simplex.out.s}, ${D.MODES[S.mode].label} ${Math.round(r.simplex.out.rel[S.mode] * 100)}%` : '';
      const bk = r && r.back && r.back.via && r.back.ok ? r.back : null;
      const backNote = bk && bk.snr < o.snr - 3 ? `<br>Replies are weaker: ${bk.weak === 0 ? 'their signal into the repeater' : 'the repeater\u2019s signal to you'} is the weak leg (SNR ${bk.snr > 0 ? '+' : ''}${bk.snr.toFixed(0)} dB)` : '';
      return `Through ${rn}: ${leg(a, 'in')} · ${leg(b, 'out')}<br>Limited by the ${o.weak === 0 ? 'leg into the repeater' : 'leg out of the repeater'}${backNote}${simp}`;
    }
    if (!o.ok) return '';
    if (o.vu) {
      const parts = o.terr
        ? [o.terr.clear ? 'Clear line of sight over the terrain' : `Beyond line of sight, by ${o.scatter ? 'troposcatter' : 'diffraction'}`]
        : [o.los ? `Line of sight (radio horizon ${mi(o.dLos)} mi)` : `Past the radio horizon (${mi(o.dLos)} mi), by ${o.scatter ? 'troposcatter' : 'diffraction'}`];
      if (o.terr && o.terr.terrainLoss > 1) parts.push(`hills −${o.terr.terrainLoss.toFixed(0)} dB`);
      if (o.clutter > 0.5) parts.push(`trees and buildings −${o.clutter.toFixed(0)} dB`);
      if (o.polLoss > 3) parts.push(`polarization mismatch −${o.polLoss.toFixed(0)} dB`);
      const wet = o.ductWater >= 0.15 ? ` (path ${Math.round(100 * o.ductWater)}% over water, where ducts form more often)` : '';
      const duct = o.ductChance ? `<br>Tropo duct${wet}: about ${Math.max(1, Math.round(100 * o.ductChance))}% chance this hour; ${o.ductS} (SNR ${o.ductSnr > 0 ? '+' : ''}${o.ductSnr.toFixed(0)} dB) while it lasts` : '';
      return parts.join(' · ') + duct + `<br>Your antenna ${sg(o.gt)} dBi toward them; theirs ${sg(o.gr)} dBi`;
    }
    const gains = `<br>Your antenna ${sg(o.gt)} dBi there; theirs ${sg(o.gr)} dBi`;
    if (o.mode === 'Es') return `Sporadic-E, ${o.hops} hop${o.hops > 1 ? 's' : ''} off a patch ~65 mi up · takeoff ${o.el.toFixed(0)}° · needs foEs ≥ ${o.needFoEs.toFixed(1)} MHz<br>About ${Math.round(100 * o.esChance)}% chance of an opening this hour; the S-meter shows the signal while it is open` + gains;
    if (o.mode === 'Duct') return `Tropospheric duct: about ${Math.max(1, Math.round(100 * o.pOpen))}% chance this hour; the S-meter shows the signal while the duct lasts` + gains;
    if (o.mode === 'LOS') {
      const extra = [o.clutter > 0.5 ? `trees and buildings −${o.clutter.toFixed(0)} dB` : '', o.polLoss > 3 ? `polarization mismatch −${o.polLoss.toFixed(0)} dB` : ''].filter(Boolean).join(' · ');
      return `Local path: ${o.los ? 'line of sight' : o.scatter ? 'tropospheric scatter beyond the horizon' : 'over the horizon by diffraction'}, no ionosphere needed${extra ? ' · ' + extra : ''}` + gains;
    }
    return `${D.BANDS[S.band].f > 30 ? 'F2, ' : ''}${o.hops} hop${o.hops > 1 ? 's' : ''} · takeoff ${o.el.toFixed(0)}° · MUF ${o.muf.toFixed(1)} MHz${o.overMuf > 0 ? ' · band skips this path' : ''}${o.esChance > 0.01 ? ` · ${Math.round(100 * o.esChance)}% chance of sporadic-E` : ''}` + gains;
  }
  function renderCards() {
    const rcards = (last.rpts || []).map(x => {
      const R = x.st, u = x.up, d = x.down, isVia = last.via && last.via.st.id === R.id;
      const terr = u.ok && u.terr ? (u.terr.clear ? 'Clear line of sight to the tower' : 'Terrain or the earth\u2019s curve is in the way') : '';
      return `<div class="card rpt-card" role="button" tabindex="0" data-rpt="${R.id}" aria-pressed="${S.sel === R.id}">
        <div class="card-head"><span class="rbadge" aria-hidden="true">R</span><span class="nm">${esc(R.name)}</span><span class="dist">${esc(rptLabel(R))} · ${mi(u.km)} mi</span></div>
        <div class="dirs">${dirBlock('It hears you', u)}${dirBlock('You hear it', d)}</div>
        <p class="path">${isVia ? 'Contacts below go through this repeater. ' : 'Pick it under Via to talk through it. '}${terr}${u.ok && d.ok && d.snr - u.snr > 10 ? '<br>You hear it far better than it hears you: typical of a big repeater and a small station.' : ''}</p>
      </div>`;
    }).join('');
    const anyHidden = groupRemotes().some(r => r.hidden);
    $('#cards').innerHTML = rcards + last.res.map((r, i) => {
      const o = r.out;
      let delta = '';
      if (last.A && o.ok && last.A.res[i].out.ok && r.back.ok && last.A.res[i].back.ok) {
        const d1 = o.snr - last.A.res[i].out.snr, d2 = r.back.snr - last.A.res[i].back.snr;
        const cls = (d1 + d2) > 0.2 ? 'up' : (d1 + d2) < -0.2 ? 'down' : '';
        delta = `<p class="delta ${cls}">vs A: ${sg(d1)} dB out · ${sg(d2)} dB back</p>`;
      }
      return `<div class="card" role="button" tabindex="0" data-id="${r.st.id}" aria-pressed="${r.st.id === focusId()}">
        <div class="card-head"><span class="dot" style="background:${r.color}"></span><span class="nm">${esc(r.st.name)}</span><span class="dist">${esc(r.st.grid)} · ${mi(o.km)} mi · ${o.brg.toFixed(0)}°</span></div>
        <div class="dirs">${dirBlock('You → them', o)}${dirBlock('Them → you', r.back)}</div>
        <p class="path">${pathText(o, r)}</p>${delta}
      </div>`;
    }).join('') || `<p class="hint">${anyHidden ? 'All stations are hidden. Use the eye next to a station, or Show all, to bring them back.' : 'Add a station to see who you can work.'}</p>`;
  }
  $('#cards').addEventListener('click', e => {
    const c = e.target.closest('.card'); if (!c) return;
    if (c.dataset.rpt) { S.sel = c.dataset.rpt; renderTabs(); renderForm(); compute(true); return; }
    S.focus[grp()] = c.dataset.id; renderCards(); renderViews(); renderPlots(); renderProfile(); });
  $('#cards').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('card')) { e.preventDefault(); e.target.click(); } });

  function renderViews() {
    const st = byId(S.sel) || S.home, c = last.ch[st.id];
    let rays;
    if (st.id === 'home') rays = last.res.filter(r => r.out.ok).map(r => ({ brg: r.out.brg, el: r.out.el, color: r.color, label: r.st.name, gain: r.out.gt, selected: r.st.id === focusId() }));
    else if (isRpt(st)) {
      const x = (last.rpts || []).find(q => q.st.id === st.id);
      rays = x && x.down.ok ? [{ brg: x.down.brg, el: x.down.el, color: colorOf(S.home), label: S.home.name, gain: x.down.gt, selected: true }] : [];
    } else {
      const r = last.res.find(x => x.st.id === st.id);
      const bk = r && (r.simplex ? r.simplex.back : r.back);
      rays = bk && bk.ok ? [{ brg: bk.brg, el: bk.el, color: colorOf(S.home), label: S.home.name, gain: bk.gt, selected: true }] : [];
    }
    if (view3d) view3d.update({ model: c.ana.model, pat: c.ana.pat, patA: st.id === 'home' && last.A ? last.A.chain.ana.pat : null, rays, type: st[grp()].antenna.type, freeSpace: c.ana.freeSpace });
    $('#gainLegend').innerHTML = `<span>${esc(st.name)} · ${esc(A.TYPES[st[grp()].antenna.type].name)}${c.ana.freeSpace ? ' · free space' : ''}</span><div class="ramp"></div><div class="ends"><span>${(c.ana.pat.max - 30).toFixed(0)}</span><span>${c.ana.pat.max.toFixed(1)} dBi</span></div>${st.id === 'home' && last.A ? '<span>White mesh: setup A</span>' : ''}`;
    if (globe) {
      const span = Math.max(1, ...last.res.map(r => r.out.km));
      const hc = last.ch.home;
      const cv = last.coverage;
      const col = n => new THREE.Color(css.getPropertyValue(n).trim());
      $('#covLegend').hidden = !(cv && view === 'map');
      if (cv) $('#covLegend').innerHTML = cv.loading ? 'Loading elevation data for the coverage map…'
        : `Two-way ${esc(D.MODES[S.mode].label)} with a station set up like ${esc(cv.ref.st.name)}${cv.real ? '' : ' (smooth earth)'}: <span><i style="background:var(--good)"></i>Good</span><span><i style="background:var(--fair)"></i>Fair</span><span><i style="background:var(--poor)"></i>Marginal</span>`;
      globe.update({
        coverage: cv && !cv.loading ? { ...cv, colors: { good: col('--good'), fair: col('--fair'), poor: col('--poor') } } : null,
        cond: last.cond, span: cv && !cv.loading ? Math.max(cv.R, span) : span,
        horizonKm: last.vu ? Math.sqrt(2 * P.AE * hc.hAnt / 1000) + Math.sqrt(2 * P.AE * 9.1 / 1000) : 0,
        home: { ...S.home, color: colorOf(S.home) },
        repeaters: (last.rpts || []).map(x => ({ loc: x.st.loc, name: x.st.name, color: RPT_COLOR })),
        links: last.res.map(r => ({ st: r.st, color: r.color, link: r.out, via: r.out.via ? r.out.via.loc : null, rel: r.out.ok ? r.out.rel[S.mode] : 0, selected: r.st.id === focusId(), text: r.out.ok ? r.out.s : '' }))
      });
    }
  }

  function renderPlots() {
    const st = byId(S.sel) || S.home, c = last.ch[st.id];
    let target, L;
    if (st.id === 'home') { const r = last.res.find(x => x.st.id === focusId()) || last.res[0]; target = r && r.st; L = r && r.out; }
    else { const r = last.res.find(x => x.st.id === st.id); target = S.home; L = r && r.back; }
    const brg = L ? L.brg : 0;
    $('#elevTitle').textContent = `Elevation pattern toward ${target ? target.name : 'north'}`;
    $('#elevSub').textContent = L && L.ok
      ? (last.vu ? `${st.name} → ${target.name}: the signal leaves almost flat (${L.el.toFixed(1)}°), so what counts is gain at the horizon: ${L.gt.toFixed(1)} dBi.`
        : `${st.name} → ${target.name}: the path needs a ${L.el.toFixed(0)}° takeoff angle on ${D.BANDS[S.band].label}. Your antenna gives ${L.gt.toFixed(1)} dBi there.`)
      : 'Pick a station card to see its takeoff angle.';
    const series = [{ pat: c.ana.pat, color: colorOf(st), name: 'Current' }];
    if (st.id === 'home' && last.A) series.push({ pat: last.A.chain.ana.pat, color: css.getPropertyValue('--ink-2').trim(), dash: true, name: 'Setup A' });
    HS.plots.elevation($('#elevPlot'), brg, series, L && L.ok ? [{ el: Math.max(0, L.el), color: target.id === 'home' ? colorOf(S.home) : colorOf(target) }] : []);
    const thr = { snr: D.MODES[S.mode].snr, label: D.MODES[S.mode].label };
    if (!last.vu) {
      const six = D.BANDS[S.band].f > 30;
      $('#dayTitle').textContent = six ? 'Chance of a contact through the day' : 'Signal-to-noise through the day';
      $('#dayChartSub').textContent = `From ${S.home.name} on ${D.BANDS[S.band].label}, ${MONTHS[S.month - 1]}, ${D.SOLAR[S.solar].label.toLowerCase()}. Hover for values.`;
      HS.plots.dayChart($('#dayChart'), last.res.map(r => ({ name: r.st.name, color: r.color, values: r.day, selected: r.st.id === focusId() })), thr, S.hour, six ? { percent: true } : {});
      return;
    }
    // VHF/UHF: SNR against distance between you and the focused station's setup
    const r = last.res.find(x => x.st.id === focusId()) || last.res[0];
    $('#dayTitle').textContent = 'How far does it reach?';
    const dOut = r && (r.simplex ? r.simplex.out : r.out), dBack = r && (r.simplex ? r.simplex.back : r.back);
    if (!r || !dOut.ok || !dBack.ok) { $('#dayChartSub').textContent = 'Pick a station whose radio is on this band.'; $('#dayChart').innerHTML = ''; return; }
    const hc = last.ch.home, rc = last.ch[r.st.id];
    const maxMi = Math.max(10, dOut.km * KM_MI * 1.8, dOut.dLos * KM_MI * 1.6);
    const ptsOut = [], ptsBack = [], NS = 160;
    const along = realTerrain() ? profileAlong(S.home.loc, dOut.brg, maxMi / KM_MI, NS) : null;
    for (let k = 2; k <= NS; k++) {
      const m = maxMi * k / NS, km = m / KM_MI, sp = along ? sub(along, k) : null;
      ptsOut.push({ x: m, v: P.losBudget(S.home, r.st, hc, rc, km, dOut.brg, dOut.back, last.cond, sp).snr });
      ptsBack.push({ x: m, v: P.losBudget(r.st, S.home, rc, hc, km, dOut.back, dOut.brg, last.cond, sp && P.reverseProfile(sp)).snr });
    }
    $('#dayChartSub').textContent = along
      ? `${r.st.name}'s setup moved out from you along the ${dOut.brg.toFixed(0)}° bearing, over the real terrain in that direction. Hover for values.`
      : `${S.home.name} and ${r.st.name}'s setups, moved apart along the same bearing over a ${D.TERRAIN[S.terrain === 'real' ? 'flat' : S.terrain].label.toLowerCase()}. Hover for values.`;
    HS.plots.distChart($('#dayChart'), [
      { name: `You → ${r.st.name}`, color: colorOf(S.home), values: ptsOut },
      { name: `${r.st.name} → you`, color: r.color, values: ptsBack, dash: true }
    ], thr, [{ x: dOut.km * KM_MI, label: r.st.name, color: r.color, points: [dOut.snr, dBack.snr] }], { x: dOut.dLos * KM_MI, label: 'radio horizon' }, 'mi');
  }

  function renderCaveats() {
    const notes = last.vu
      ? [S.terrain === 'real'
          ? (terrainDown() ? 'Elevation data could not be loaded here, so paths use a smooth earth with each station’s typed-in ground elevation.' : 'Elevation data is about 235 m (770 ft) per sample: it sees hills and ridges, but not buildings or individual trees.')
          : 'Smooth-earth mode: hills between stations come from the Terrain setting and each station’s ground elevation.',
        'Tropo uses the month and hour: scatter is a few dB better in summer and before dawn, and ducts (chance shown on cards and faded on the signal map) favor summer and autumn nights and mornings, and UHF over VHF. Real ducts depend on the weather that day.',
        'Repeaters are modeled as two independent links (in and out) through the chosen site. Receiver desense, capture effect, intermod, tone squelch, timeouts and linked systems are not modeled. Ducting and sporadic-E are not modeled yet.']
      : [D.BANDS[S.band].f > 30 ? 'Local 6 m paths use the same line-of-sight model as 2 m, over a smooth earth.' : 'Ground wave is not modeled yet, so short contacts (under about 50 miles) read low.',
        'End-fed half-waves read a higher SWR here than most real ones, because the model has no transformer or coax losses at the feed to soften the impedance peak.'];
    if (!last.vu && stations().some(st => A.TYPES[st.hf.antenna.type].credit))
      notes.push('KJ6ER designs: compared with KJ6ER\u2019s own 4NEC2 models, RFLab matches the takeoff angle and front-to-back closely but reads about 1 dB more gain, because its solver treats the ground right under the antenna as a perfect conductor. Radials only a few feet up feel real ground loss that this misses.');
    if (!last.vu && D.BANDS[S.band].f >= 21) notes.push('Sporadic-E is modeled statistically: the chances are for a typical day in that month and hour. Real openings come in bursts lasting minutes to hours and move around. Above 30 MHz the S-meter uses the VHF scale (S9 = −93 dBm).');
    notes.push('Commercial antennas are represented by the generic design they are built on.');
    $('#caveats').textContent = notes.join(' ');
  }

  /* ---------- terrain profile panel ---------- */
  function renderProfile() {
    const panel = $('#profilePanel');
    panel.hidden = !last.vu;
    if (!last.vu) return;
    const r = last.res.find(x => x.st.id === focusId()) || last.res[0];
    if (!r) { panel.hidden = true; return; }
    $('#profTitle').textContent = `Path profile: ${S.home.name} to ${r.st.name}`;
    const dOut = r.simplex ? r.simplex.out : r.out;
    if (!r.prof || !dOut.ok || !dOut.terr) {
      $('#profPlot').innerHTML = '';
      $('#profSub').textContent = S.terrain !== 'real' ? 'Switch Terrain to “Real elevation data” to see the ground between you.'
        : terrainDown() ? 'Elevation data could not be loaded, so there is no profile to show.' : 'Loading elevation data…';
      return;
    }
    const t = dOut.terr, hc = last.ch.home, rc = last.ch[r.st.id];
    const info = HS.plots.profileChart($('#profPlot'), { prof: r.prof, hts: t.hts, hrs: t.hrs, fMHz: hc.band.f, from: S.home.name, to: r.st.name, colorFrom: colorOf(S.home), colorTo: r.color });
    const at = (info.worstAt * KM_MI).toFixed(1);
    $('#profSub').textContent = t.clear
      ? (info.worstClearance >= 0.6
        ? `Clear line of sight: the ground stays out of the first Fresnel zone (the shaded band) all the way. Antennas at ${Math.round(hc.hAnt / FT)} ft and ${Math.round(rc.hAnt / FT)} ft above ground.`
        : `Line of sight, but the ground reaches into the Fresnel zone ${at} mi from you, costing about ${t.terrainLoss.toFixed(0)} dB. A taller antenna would clear it.`)
      : (t.terrainLoss >= 1
        ? `The direct path is blocked. The worst obstruction is ${at} mi from you, and these hills cost about ${t.terrainLoss.toFixed(0)} dB more than a smooth earth would. Red marks show ground inside the Fresnel zone.`
        : `The direct path is blocked, mostly by the curve of the earth: these hills cost little more than a smooth earth would. Red marks show ground inside the Fresnel zone.`);
  }

  /* ---------- coverage map (VHF/UHF, real terrain) ---------- */
  const covCache = new Map();
  function coverage() {
    const r = last.res.find(x => x.st.id === focusId()) || last.res[0];
    if (!r || !r.out.ok) return null;
    const hc = last.ch.home, rc = last.ch[r.st.id], cond = last.cond;
    const horizon = Math.sqrt(2 * P.AE * hc.hAnt / 1000) + Math.sqrt(2 * P.AE * rc.hAnt / 1000);
    const far = Math.max(...last.res.map(x => x.out.km));
    const R = Math.min(160, Math.max(20, 1.3 * far, 2.5 * horizon));
    const NR = 90, NSt = 60;
    const key = JSON.stringify([S.home.grid, S.home.vu, S.home.radio, S.home.noise, r.st.vu, r.st.radio, r.st.noise, S.band, S.mode, S.terrain, R, cond.hour, cond.month]);
    if (covCache.has(key)) return covCache.get(key);
    const real = realTerrain() && !terrainDown();
    let grid = null;
    if (real) {
      const pts = [];
      for (let i = 0; i < NR; i++) for (let k = 0; k <= NSt; k += 4) pts.push(TR.dest(S.home.loc, i * 360 / NR, R * k / NSt));
      if (!want(pts)) return { loading: true, ref: r };
      grid = [];
      for (let i = 0; i < NR; i++) { const pr = profileAlong(S.home.loc, i * 360 / NR, R, NSt); if (!pr) return { loading: true, ref: r }; grid.push(pr); }
    }
    const req = D.MODES[S.mode].snr, rel = new Float32Array(NR * NSt);
    for (let i = 0; i < NR; i++) {
      const brg = i * 360 / NR, back = (brg + 180) % 360;
      for (let k = 1; k <= NSt; k++) {
        const km = R * k / NSt, sp = grid && k >= 2 ? sub(grid[i], k) : null;
        const cell = { ...r.st, loc: TR.dest(S.home.loc, brg, km) };
        const o = P.losBudget(S.home, cell, hc, rc, km, brg, back, cond, sp);
        const b = P.losBudget(cell, S.home, rc, hc, km, back, brg, cond, sp && P.reverseProfile(sp));
        rel[i * NSt + k - 1] = normCdf((Math.min(o.snr, b.snr) - req) / o.sigma);
      }
    }
    const out = { center: S.home.loc, R, radials: NR, steps: NSt, rel, ref: r, real };
    covCache.set(key, out);
    return out;
  }
  /* ---------- signal map: your signal everywhere, as heard by a reference station ---------- */
  const sigCache = new Map();
  const sigRef = () => byId(S.sig.ref[grp()]) && groupRemotes().includes(byId(S.sig.ref[grp()])) ? byId(S.sig.ref[grp()]) : (byId(focusId()) || groupRemotes()[0]);
  function signalGrid(alt) {
    const ref = sigRef(); if (!ref) return null;
    const home = alt ? alt.st : S.home;
    const hc = alt ? alt.chain : last.ch.home, rc = last.ch[ref.id] || P.chain(ref, S.band), cond = last.cond, vu = last.vu;
    const R = S.sig.range[grp()], NR = 90, NSt = vu ? 60 : 70, req = D.MODES[S.mode].snr;
    const key = JSON.stringify([home.grid, home[grp()], home.radio, home.noise, home.ground, ref.id, ref[grp()], ref.radio, ref.noise, ref.ground, S.band, S.mode, S.terrain, R, cond.hour, cond.month, cond.ssn]);
    if (sigCache.has(key)) return sigCache.get(key);
    let grid = null, real = false;
    if (vu && realTerrain() && !terrainDown() && R <= 260) {
      const pts = [];
      for (let i = 0; i < NR; i++) for (let k = 0; k <= NSt; k += 4) pts.push(TR.dest(S.home.loc, i * 360 / NR, R * k / NSt));
      if (!want(pts)) return { loading: true, ref };
      grid = [];
      for (let i = 0; i < NR; i++) { const pr = profileAlong(S.home.loc, i * 360 / NR, R, NSt); if (!pr) return { loading: true, ref }; grid.push(pr); }
      real = true;
    }
    const n = NR * NSt, sig = new Float32Array(n).fill(NaN), ok = new Uint8Array(n), info = new Array(n), chance = new Float32Array(n);
    for (let i = 0; i < NR; i++) {
      const brg = i * 360 / NR;
      for (let k = 0; k < NSt; k++) {
        const km = R * (k + 0.5) / NSt, idx = i * NSt + k;
        if (vu) {
          const sp = grid && k >= 1 ? sub(grid[i], k + 1) : null;
          const L = P.losBudget({ ...home, loc: S.home.loc }, { ...ref, loc: TR.dest(S.home.loc, brg, km) }, hc, rc, km, brg, (brg + 180) % 360, cond, sp);
          const dOk = L.ductC && L.ductC.p >= 0.01 && L.ductC.snr >= req;
          if (L.snr >= req) { sig[idx] = L.sig; ok[idx] = 1; }
          else if (dOk) { sig[idx] = L.ductC.sig; ok[idx] = 2; chance[idx] = L.ductC.p; }
          else { sig[idx] = L.sig; ok[idx] = 0; }
          info[idx] = { vu: true, snr: L.snr, sig: L.sig, gt: L.gt, el: L.el, los: L.los, scatter: L.scatter, duct: L.ductC, rel: normCdf((L.snr - req) / L.sigma) };
        } else {
          const L = P.link({ ...home, loc: S.home.loc }, { ...ref, loc: TR.dest(S.home.loc, brg, km) }, null, cond, hc, rc);
          if (L.ok && L.pOpen >= 0.5) { sig[idx] = L.sig; ok[idx] = L.snr >= req ? 1 : 0; }
          else if (L.ok && (L.mode === 'Es' || L.mode === 'Duct') && L.pOpen >= 0.01) { sig[idx] = L.sig; ok[idx] = L.snr >= req ? 2 : 0; chance[idx] = L.pOpen; }
          info[idx] = L.ok ? { mode: L.mode, ductChance: L.ductChance, scatter: L.scatter, hops: L.hops, el: L.el, muf: L.muf, needFoEs: L.needFoEs, esChance: L.esChance, los: L.los, gt: L.gt, snr: L.snr, sig: L.sig, pOpen: L.pOpen, rel: L.rel[S.mode] } : { closed: true };
        }
      }
    }
    const out = { radials: NR, steps: NSt, sig, ok, info, chance, R, ref, real };
    sigCache.set(key, out);
    if (sigCache.size > 30) sigCache.delete(sigCache.keys().next().value);
    return out;
  }
  function sigControls() {
    const g = grp();
    const ranges = g === 'vu' ? [[40, '25 mi'], [80, '50 mi'], [160, '100 mi'], [240, '150 mi'], [480, '300 mi (smooth earth)'], [960, '600 mi (smooth earth)']] : [[1600, '1,000 mi'], [3200, '2,000 mi'], [4800, '3,000 mi'], [8000, '5,000 mi'], [12800, '8,000 mi'], [20000, 'Whole world']];
    if (!ranges.some(r => r[0] === S.sig.range[g])) S.sig.range[g] = ranges[g === 'vu' ? 2 : 2][0];
    $('#sigRange').innerHTML = ranges.map(([v, l]) => `<option value="${v}" ${v === S.sig.range[g] ? 'selected' : ''}>${l}</option>`).join('');
    const ref = sigRef();
    $('#sigRef').innerHTML = groupRemotes().map(r => `<option value="${r.id}" ${ref && r.id === ref.id ? 'selected' : ''}>A station like ${esc(r.name)}</option>`).join('');
    const rptOpt = bandRepeaters().length ? `<option value="rpt" ${S.sig.show === 'rpt' ? 'selected' : ''}>Repeater coverage</option>` : '';
    if (S.sig.show === 'rpt' && !rptOpt) S.sig.show = 'signal';
    $('#sigShow').innerHTML = `<option value="signal">Signal strength</option><option value="diff" ${S.sig.show === 'diff' && last.A ? 'selected' : ''} ${last.A ? '' : 'disabled'}>Change vs setup A${last.A ? '' : ' (save A first)'}</option>` + rptOpt;
    const els = ['auto', 0, 5, 10, 15, 20, 30, 45, 60, 75];
    $('#sigEl').innerHTML = els.map(e => `<option value="${e}" ${String(e) === String(S.sig.el) ? 'selected' : ''}>${e === 'auto' ? 'Auto angle' : e + '° up'}</option>`).join('');
  }
  $('#sigRange').addEventListener('change', e => { S.sig.range[grp()] = +e.target.value; compute(true); });
  $('#sigRef').addEventListener('change', e => { S.sig.ref[grp()] = e.target.value; compute(true); });
  $('#lblBtn').addEventListener('click', () => {
    S.labels = S.labels === false; save();
    $('#lblBtn').setAttribute('aria-pressed', S.labels); $('#lblBtn').textContent = S.labels ? 'Hide labels' : 'Show labels';
    globe && globe.setLabels(S.labels); sigmap && sigmap.setLabels(S.labels);
  });
  $('#sigShow').addEventListener('change', e => { S.sig.show = e.target.value; compute(true); });
  $('#sigEl').addEventListener('change', e => { S.sig.el = e.target.value === 'auto' ? 'auto' : +e.target.value; compute(true); });

  /* who can use a repeater: centred on the repeater, a station like the reference one at every spot */
  const rptCache = new Map();
  function rptGrid(R) {
    const ref = sigRef(); if (!ref) return null;
    const rc = last.ch[R.id], fc = last.ch[ref.id], cond = last.cond, req = D.MODES[S.mode].snr;
    const Rk = S.sig.range.vu, NR = 90, NSt = 60;
    R.loc = R.loc || locOf(R);
    const key = JSON.stringify([R.grid, R.vu, R.duplexer, R.noise, R.elevFt, ref.id, ref.vu, ref.radio, ref.noise, S.band, S.mode, S.terrain, Rk, cond.hour, cond.month]);
    if (rptCache.has(key)) return rptCache.get(key);
    let grid = null, real = false;
    if (realTerrain() && !terrainDown()) {
      const pts = [];
      for (let i = 0; i < NR; i++) for (let k = 0; k <= NSt; k += 4) pts.push(TR.dest(R.loc, i * 360 / NR, Rk * k / NSt));
      if (!want(pts)) return { loading: true, ref };
      grid = [];
      for (let i = 0; i < NR; i++) { const pr = profileAlong(R.loc, i * 360 / NR, Rk, NSt); if (!pr) return { loading: true, ref }; grid.push(pr); }
      real = true;
    }
    const n = NR * NSt, sig = new Float32Array(n).fill(NaN), ok = new Uint8Array(n), info = new Array(n);
    let both = 0, hearOnly = 0;
    for (let i = 0; i < NR; i++) {
      const brg = i * 360 / NR, back = (brg + 180) % 360;
      for (let k = 0; k < NSt; k++) {
        const km = Rk * (k + 0.5) / NSt, idx = i * NSt + k, sp = grid && k >= 1 ? sub(grid[i], k + 1) : null;
        const cell = { ...ref, loc: TR.dest(R.loc, brg, km) };
        const down = P.losBudget(R, cell, rc, fc, km, brg, back, cond, sp);
        const up = P.losBudget(cell, R, fc, rc, km, back, brg, cond, sp && P.reverseProfile(sp));
        const dOk = down.snr >= req, uOk = up.snr >= req;
        if (dOk || uOk) { sig[idx] = down.sig; ok[idx] = dOk && uOk ? 1 : 0; }
        if (dOk && uOk) both++; else if (dOk) hearOnly++;
        info[idx] = { down, up, dOk, uOk };
      }
    }
    const out = { radials: NR, steps: NSt, sig, ok, info, R: Rk, ref, real, both, hearOnly, rpt: R };
    rptCache.set(key, out);
    if (rptCache.size > 20) rptCache.delete(rptCache.keys().next().value);
    return out;
  }

  /* draw a signal grid on the signal-map globe, with a compact scale in the control bar */
  function drawSignalGlobe(o) {
    const G = o.G, ready = G && !G.loading;
    $('#sigScale').innerHTML = !G ? `<span class="sig-msg">${esc(o.empty)}</span>` : G.loading ? '<span class="sig-msg">Loading elevation data…</span>'
      : `<span class="bar" style="background:${o.diff ? HS.signalmap.DIFF_CSS : HS.signalmap.RAMP_CSS}"></span><span class="ticks">${o.diff ? '<span>−10 dB</span><span>same</span><span>+10 dB</span>' : '<span>S1</span><span>S9</span><span>S9+20</span>'}</span><span class="sig-q" tabindex="0" title="${esc(o.help)}" aria-label="${esc(o.help)}">?</span>`;
    sigmap.update({
      cond: last.cond, span: o.km,
      home: { loc: o.center, name: o.centerName, color: o.centerColor },
      stations: o.stations,
      signal: ready ? { center: o.center, R: o.km, radials: G.radials, steps: G.steps, sig: G.sig, ok: G.ok, chance: G.chance, diff: o.diff, meterVu: o.meterVu } : null,
      pattern: { ...o.pattern, center: o.center, km: o.km },
      frame: { center: o.center, km: o.km },
      hover: (lat, lon) => {
        if (!ready) return null;
        const db = P.distBearing(o.center, { lat, lon });
        if (db.km > o.km) return null;
        const i = Math.round(db.brg / (360 / G.radials)) % G.radials, k = Math.min(G.steps - 1, Math.floor(db.km / o.km * G.steps));
        return o.describe(i, k, db.brg, db.km);
      }
    });
  }

  function renderRepeaterMap() {
    const R = viaRpt() || bandRepeaters()[0];
    const G = rptGrid(R), rc = last.ch[R.id];
    const fmtDb = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);
    drawSignalGlobe({
      G, empty: 'Add a station on this band to use as the user.', center: R.loc, km: S.sig.range.vu, meterVu: true,
      centerName: R.name, centerColor: RPT_COLOR,
      help: `Who can use ${R.name} (${rptLabel(R)}): a station like ${G && G.ref ? G.ref.name : 'the one under Heard by'} at each spot${G && G.real ? ', over real terrain' : ''}. Shaded: works both ways (the repeater's signal is shown). Faint grey: hears the repeater but can't get into it. White line: the repeater's antenna pattern at the horizon.`,
      pattern: { pat: rc.ana.pat, patA: null, el: 0 },
      stations: [{ loc: S.home.loc, name: S.home.name, color: colorOf(S.home) }, ...shownRemotes().map(r => ({ loc: r.loc || locOf(r), name: r.name, color: colorOf(r) })),
        ...bandRepeaters().filter(x => x.id !== R.id).map(x => ({ loc: x.loc || locOf(x), name: x.name, color: RPT_COLOR }))],
      describe(i, k, brg, km) {
        const c = G && G.info && G.info[i * G.steps + k];
        const h = `<b>${mi(km)} mi from ${esc(R.name)}, ${Math.round(brg)}° ${compass(brg)}</b><br>`;
        if (!c) return h;
        return h + `Repeater → them: ${P.sMeter(c.down.sig, true)}, SNR ${fmtDb(c.down.snr)} dB ${c.dOk ? '✓' : '✗'}<br>Them → repeater: ${P.sMeter(c.up.sig, true)}, SNR ${fmtDb(c.up.snr)} dB ${c.uOk ? '✓' : '✗'}<br>`
          + (c.dOk && c.uOk ? 'Can use the repeater' : c.dOk ? 'Hears it, but the repeater can’t hear them' : c.uOk ? 'The repeater hears them, but they can’t hear it' : 'Out of range');
      }
    });
  }

  function renderSignal() {
    if (!sigmap || view !== 'signal') return;
    sigControls();
    if (S.sig.show === 'rpt' && bandRepeaters().length) { renderRepeaterMap(); return; }
    const G = last.signal, hc = last.ch.home, vu = last.vu, m6 = D.BANDS[S.band].f > 30;
    // the azimuth cut is taken at the angle most of the map needs (the one-hop takeoff angle for half the range)
    let el = S.sig.el;
    if (el === 'auto') {
      const d = Math.min(S.sig.range[grp()] / 2, 3000), th = d / (2 * 6371), h = 300;
      el = vu ? 0 : Math.max(3, Math.round(Math.atan((Math.cos(th) - 6371 / (6371 + h)) / Math.sin(th)) * 180 / Math.PI));
    }
    const showDiff = S.sig.show === 'diff' && last.A && G && !G.loading;
    let diff = null, GA = null;
    if (showDiff) {
      GA = signalGrid({ st: { ...last.A.st, loc: S.home.loc }, chain: last.A.chain });
      if (GA && !GA.loading) {
        diff = new Float32Array(G.sig.length);
        for (let i = 0; i < diff.length; i++) {
          const now = isFinite(G.sig[i]) && G.ok[i], was = isFinite(GA.sig[i]) && GA.ok[i];
          diff[i] = now && was ? G.sig[i] - GA.sig[i] : now ? 99 : was ? -99 : NaN;
        }
      }
    }
    const mode = D.MODES[S.mode].label;
    const opening = vu ? 'a tropo duct' : m6 ? 'sporadic-E or a tropo duct' : D.BANDS[S.band].f >= 21 ? 'a sporadic-E opening' : '';
    const help = diff
      ? `Change from setup A where ${mode} works with both: blue is stronger now, red is weaker. Full blue or red: reachable with only one of the two setups. White line: your pattern at ${el}°; dashed: setup A.`
      : `Your ${D.BANDS[S.band].label} signal as heard by a station like ${G && G.ref ? G.ref.name : 'the one under Heard by'}${vu ? (G && G.real ? ', over real terrain' : ', smooth earth') : `, ${String(S.hour).padStart(2, '0')}:00Z`}. Brighter is stronger. Faint grey: heard, but too weak for ${mode}.${vu ? '' : ' Empty: the band skips or is closed.'}${opening ? ` Faded: only during ${opening}; a stronger fade is likelier.` : ''} White line: your antenna pattern at ${el}° above the horizon${last.A ? '; dashed: setup A' : ''}.`;
    const fmtDb = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);
    drawSignalGlobe({
      G, diff, help, empty: 'Add a station on this band to use as the receiver.',
      center: S.home.loc, km: S.sig.range[grp()], meterVu: vu || m6,
      centerName: S.home.name, centerColor: colorOf(S.home),
      pattern: { pat: hc.ana.pat, patA: last.A ? last.A.chain.ana.pat : null, el },
      stations: shownRemotes().map(r => ({ loc: r.loc || locOf(r), name: r.name, color: colorOf(r) })),
      describe(i, k, brg, km) {
        const c = G && G.info && G.info[i * G.steps + k];
        let h = `<b>${mi(km)} mi at ${Math.round(brg)}° ${compass(brg)}</b><br>`;
        if (diff) {
          const ca = GA.info[i * G.steps + k], dv = diff[i * G.steps + k];
          const line = (lab, x) => !x || x.closed || (!x.vu && x.pOpen < 0.5) ? `${lab}: band closed or skips` : `${lab}: ${P.sMeter(x.sig, vu || m6)}, SNR ${fmtDb(x.snr)} dB, gain ${fmtDb(x.gt)} dBi`;
          return h + line('Now', c) + '<br>' + line('Setup A', ca) + (isFinite(dv) && Math.abs(dv) < 90 ? `<br><b>${fmtDb(dv)} dB</b> vs A` : '');
        }
        if (!c) return h;
        if (c.closed) return h + 'Too close for a sky-wave hop';
        if (c.mode === 'Duct') return h + `Tropospheric duct: ${Math.max(1, Math.round(100 * c.pOpen))}% chance this hour<br>While it lasts: ${P.sMeter(c.sig, m6)} · SNR ${fmtDb(c.snr)} dB`;
        if (c.mode === 'Es') return h + `Sporadic-E, ${c.hops} hop${c.hops > 1 ? 's' : ''} · takeoff ${Math.round(c.el)}° · needs foEs ≥ ${c.needFoEs.toFixed(1)} MHz<br>${Math.round(100 * c.esChance)}% chance of an opening this hour<br>While open: ${P.sMeter(c.sig, m6)} · SNR ${fmtDb(c.snr)} dB · your antenna ${fmtDb(c.gt)} dBi`;
        if (c.mode === 'LOS') return h + `Local path (${c.los ? 'line of sight' : c.scatter ? 'troposcatter' : 'diffraction'})<br>Your antenna ${fmtDb(c.gt)} dBi that way<br>${P.sMeter(c.sig, m6)} · SNR ${fmtDb(c.snr)} dB<br>${mode}: ${Math.round(c.rel * 100)}% chance`;
        if (c.vu) return h + `${c.los ? 'Line of sight' : c.scatter ? 'Troposcatter' : 'Beyond line of sight'}<br>Your antenna ${fmtDb(c.gt)} dBi that way<br>${P.sMeter(c.sig, true)} · SNR ${fmtDb(c.snr)} dB<br>${mode}: ${Math.round(c.rel * 100)}% chance`
          + (c.duct && c.duct.p >= 0.005 ? `<br>Tropo duct${c.duct.water >= 0.15 ? ` (${Math.round(100 * c.duct.water)}% over water)` : ''}: ${Math.max(1, Math.round(100 * c.duct.p))}% chance; ${P.sMeter(c.duct.sig, true)} while it lasts` : '');
        if (c.pOpen < 0.5) return h + `${c.hops} hop${c.hops > 1 ? 's' : ''} at ${Math.round(c.el)}°, but the band skips here (MUF ${c.muf.toFixed(1)} MHz)`;
        return h + `${c.hops} hop${c.hops > 1 ? 's' : ''} · takeoff ${Math.round(c.el)}° · MUF ${c.muf.toFixed(1)} MHz<br>Your antenna ${fmtDb(c.gt)} dBi at that angle<br>${P.sMeter(c.sig, m6)} · SNR ${fmtDb(c.snr)} dB<br>${mode}: ${Math.round(c.rel * 100)}% chance`;
      }
    });
  }

  $('#covBtn').addEventListener('click', () => {
    S.coverage = !S.coverage;
    $('#covBtn').setAttribute('aria-pressed', S.coverage);
    $('#covBtn').textContent = S.coverage ? 'Hide coverage' : 'Show coverage';
    if (S.coverage) { $('#busy').textContent = 'Working out coverage…'; $('#busy').hidden = false; }
    compute(true);
  });

  /* ---------- compare ---------- */
  $('#pinA').addEventListener('click', () => { S.pinA = { band: S.band, home: JSON.parse(JSON.stringify({ ...S.home, loc: undefined })) }; compute(); });
  $('#clearA').addEventListener('click', () => { S.pinA = null; compute(); });
  $('#restoreA').addEventListener('click', () => {
    if (!S.pinA) return;
    S.home = JSON.parse(JSON.stringify({ ...S.pinA.home, id: 'home' }));
    S.band = S.pinA.band; S.sel = 'home';
    initTop(); renderTabs(); renderForm(); compute();
  });

  /* ---------- views ---------- */
  document.querySelectorAll('.vt[data-view]').forEach(b => b.addEventListener('click', () => {
    view = b.dataset.view;
    document.querySelectorAll('.vt[data-view]').forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-selected', x === b); });
    $('#view-antenna').hidden = view !== 'antenna'; $('#view-map').hidden = view !== 'map'; $('#view-signal').hidden = view !== 'signal';
    $('#sigControls').hidden = view !== 'signal';
    $('#lblBtn').hidden = view === 'antenna';
    $('#gainLegend').hidden = view !== 'antenna';
    $('#covBtn').hidden = !(view === 'map' && grp() === 'vu');
    $('#covLegend').hidden = true;
    if (view === 'map' && S.coverage) compute(true);
    $('#viewHint').textContent = view === 'antenna' ? 'Drag to orbit · scroll to zoom' : view === 'signal' ? 'Drag to spin · scroll to zoom · hover for the prediction' : (grp() === 'vu' ? 'Drag to spin · scroll to zoom · dashed ring: your radio horizon' : 'Drag to spin · ionosphere height shown 3× · day/night from the hour');
    (view === 'antenna' ? view3d : view === 'map' ? globe : sigmap)?.resize();
    if (view === 'signal') compute(true);
  }));

  initTop(); renderTabs(); renderForm();
  try {
    view3d = HS.view3d.init($('#view-antenna'));
    globe = HS.globe.init($('#view-map'));
    sigmap = HS.globe.init($('#view-signal'));
    globe.setLabels(S.labels !== false); sigmap.setLabels(S.labels !== false);
    $('#lblBtn').setAttribute('aria-pressed', S.labels !== false); $('#lblBtn').textContent = S.labels !== false ? 'Hide labels' : 'Show labels';
  } catch (e) {
    $('#canvasWrap').innerHTML = '<p class="warn" style="margin:16px">The 3D view needs WebGL, which is turned off in this browser. The predictions below still work.</p>';
  }
  compute();
  requestAnimationFrame(() => { view3d && view3d.resize(); globe && globe.resize(); });
  new ResizeObserver(() => { view3d && view3d.resize(); globe && globe.resize(); sigmap && view === 'signal' && sigmap.resize(); }).observe($('#canvasWrap'));
})();
