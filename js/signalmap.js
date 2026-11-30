/* RFLab signal map: an azimuthal-equidistant ("great circle") map centred on your station.
 * Straight lines from the centre are true bearings and distance from the centre is true distance,
 * so the antenna's azimuth pattern drawn at the centre lines up with where its lobes land.
 * Cells are shaded by predicted S-meter reading at a reference receiving station. */
(function (root) {
  'use strict';
  const HS = root.HS = root.HS || {};
  const D2R = Math.PI / 180, KM_MI = 0.621371;
  // one hue, dim to bright: stronger signals read lighter on the dark map. Stops are S-units (S9+20 = 11.33).
  const RAMP = [[1, [62, 38, 16]], [3, [104, 62, 18]], [5, [150, 88, 18]], [7, [200, 118, 24]], [9, [238, 160, 56]], [10.67, [252, 196, 110]], [12.67, [255, 232, 186]]];
  const sUnits = (dbm, vu) => ((vu ? dbm + 20 : dbm) + 127) / 6;   // S1 = -121 dBm on HF, -141 on VHF
  function ramp(dbm, vu) {
    const s = Math.max(RAMP[0][0], Math.min(RAMP[RAMP.length - 1][0], sUnits(dbm, vu)));
    let i = 0; while (i < RAMP.length - 2 && s > RAMP[i + 1][0]) i++;
    const [s0, c0] = RAMP[i], [s1, c1] = RAMP[i + 1], t = (s - s0) / (s1 - s0);
    return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * t)).join(',')})`;
  }
  const RAMP_CSS = 'linear-gradient(90deg,' + RAMP.map(([sv, c]) => `rgb(${c.join(',')}) ${((sv - 1) / 11.67 * 100).toFixed(1)}%`).join(',') + ')';
  const WEAK = 'rgba(170, 190, 210, 0.14)';
  // change vs setup A: two hues around a neutral grey; blue = stronger now, red = weaker now
  const DIFF = [[-10, [226, 77, 77]], [-6, [196, 84, 82]], [-3, [140, 76, 78]], [0, [64, 70, 78]], [3, [52, 96, 150]], [6, [51, 122, 205]], [10, [96, 166, 245]]];
  function diverge(d) {
    const v = Math.max(-10, Math.min(10, d));
    let i = 0; while (i < DIFF.length - 2 && v > DIFF[i + 1][0]) i++;
    const [a0, c0] = DIFF[i], [a1, c1] = DIFF[i + 1], t = (v - a0) / (a1 - a0);
    return `rgb(${c0.map((x, j) => Math.round(x + (c1[j] - x) * t)).join(',')})`;
  }
  const DIFF_CSS = 'linear-gradient(90deg,' + DIFF.map(([v, c]) => `rgb(${c.join(',')}) ${((v + 10) * 5).toFixed(0)}%`).join(',') + ')';

  function init(el) {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%;cursor:crosshair';
    el.appendChild(canvas);
    const g = canvas.getContext('2d');
    let data = null, geom = null, lineCache = { key: '', lines: [] }, hover = null;

    function layout() {
      const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(root.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // leave room on the left for the legend on wide screens
      const R = Math.max(40, Math.min(w, h) / 2 - 34);
      return { w, h, cx: w / 2, cy: h / 2 + 4, R };
    }
    // lat/lon -> canvas; null if beyond the map edge
    function project(lat, lon) {
      const db = HS.prop.distBearing(data.center, { lat, lon });
      if (db.km > data.maxKm * 1.001) return null;
      const r = db.km / data.maxKm * geom.R, b = db.brg * D2R;
      return [geom.cx + r * Math.sin(b), geom.cy - r * Math.cos(b)];
    }
    function projectLines() {
      const key = data.center.lat.toFixed(3) + ',' + data.center.lon.toFixed(3) + '|' + data.maxKm + '|' + geom.R + '|' + geom.cx + '|' + geom.cy;
      if (lineCache.key === key) return lineCache.lines;
      const out = [];
      [[HS.LAND || [], 'land'], [HS.LAKES || [], 'land'], [HS.STATES || [], 'state']].forEach(([set, kind]) => set.forEach(line => {
        let cur = [];
        line.forEach(([lon, lat]) => {
          const p = project(lat, lon);
          if (!p || (cur.length && Math.hypot(p[0] - cur[cur.length - 1][0], p[1] - cur[cur.length - 1][1]) > geom.R * 0.4)) {
            if (cur.length > 1) out.push({ kind, pts: cur }); cur = [];
            if (!p) return;
          }
          cur.push(p);
        });
        if (cur.length > 1) out.push({ kind, pts: cur });
      }));
      lineCache = { key, lines: out };
      return out;
    }

    function draw() {
      if (!data) return;
      geom = layout();
      const { w, h, cx, cy, R } = geom;
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#070d13'; g.fillRect(0, 0, w, h);
      g.save();
      g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.fillStyle = '#0c1824'; g.fill(); g.clip();

      // signal cells
      const C = data.cells;
      if (C) {
        const da = 2 * Math.PI / C.radials;
        for (let i = 0; i < C.radials; i++) for (let k = 0; k < C.steps; k++) {
          const idx = i * C.steps + k;
          let fill;
          if (data.diff) {
            const d = data.diff[idx]; if (!isFinite(d)) continue;
            fill = diverge(d);
          } else {
            const v = C.sig[idx]; if (!isFinite(v)) continue;
            const mv = data.meterVu ?? data.vu;
            // faded cells: only during an opening; opacity follows its chance (1% faint, 20%+ strong)
            const alpha = C.chance ? Math.min(0.8, 0.16 + 3 * (C.chance[idx] || 0)) : 0.42;
            fill = C.ok[idx] === 2 ? ramp(v, mv).replace('rgb(', 'rgba(').replace(')', `,${alpha.toFixed(2)})`) : C.ok[idx] ? ramp(v, mv) : WEAK;
          }
          const a0 = i * da - da / 2 - Math.PI / 2, a1 = a0 + da;
          const r0 = k / C.steps * R, r1 = (k + 1) / C.steps * R + 0.8;
          g.beginPath(); g.arc(cx, cy, r1, a0, a1 + 0.004); g.arc(cx, cy, r0, a1 + 0.004, a0, true); g.closePath();
          g.fillStyle = fill;
          g.fill();
        }
      }
      // coastlines and borders
      projectLines().forEach(l => {
        g.beginPath(); l.pts.forEach((p, j) => j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
        g.strokeStyle = l.kind === 'land' ? 'rgba(200, 220, 235, 0.75)' : 'rgba(170, 195, 215, 0.35)';
        g.lineWidth = l.kind === 'land' ? 1 : 0.7; g.stroke();
      });
      // range rings and bearing spokes
      g.strokeStyle = 'rgba(150, 175, 200, 0.22)'; g.lineWidth = 1; g.setLineDash([3, 4]);
      const ringMi = niceStep(data.maxKm * KM_MI / 4);
      for (let m = ringMi; m / KM_MI < data.maxKm; m += ringMi) { g.beginPath(); g.arc(cx, cy, m / KM_MI / data.maxKm * R, 0, 2 * Math.PI); g.stroke(); }
      for (let a = 0; a < 360; a += 30) { const b = a * D2R; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + R * Math.sin(b), cy - R * Math.cos(b)); g.stroke(); }
      g.setLineDash([]);
      g.restore();

      // map edge, ring and bearing labels
      g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.strokeStyle = 'rgba(150, 175, 200, 0.45)'; g.lineWidth = 1; g.stroke();
      g.font = '11px "IBM Plex Mono", ui-monospace, monospace'; g.fillStyle = 'rgba(200, 215, 230, 0.75)';
      g.textAlign = 'left';
      for (let m = ringMi; m / KM_MI < data.maxKm; m += ringMi) {
        const r = m / KM_MI / data.maxKm * R;
        g.fillText(m.toLocaleString() + ' mi', cx + 4, cy - r - 3);
      }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let a = 0; a < 360; a += 30) {
        const b = a * D2R, t = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] || a + '°';
        g.fillText(t, cx + (R + 15) * Math.sin(b), cy - (R + 15) * Math.cos(b));
      }
      g.textBaseline = 'alphabetic';

      // antenna azimuth pattern at the centre
      const Rp = R * 0.3;
      if (data.pattern) {
        const P = data.pattern, top = Math.max(P.pat.max, P.patA ? P.patA.max : -99);
        const rOf = gdb => Rp * Math.max(0, (gdb - (top - 30)) / 30);
        g.strokeStyle = 'rgba(255,255,255,0.18)'; g.setLineDash([2, 3]);
        [0, 10, 20].forEach(dd => { g.beginPath(); g.arc(cx, cy, rOf(top - dd), 0, 2 * Math.PI); g.stroke(); });
        g.setLineDash([]);
        const trace = (pat, dash, color, wdt) => {
          g.beginPath();
          for (let a = 0; a <= 360; a += 2) {
            const r = rOf(HS.nec.lookup(pat, a, P.el)), b = a * D2R;
            const x = cx + r * Math.sin(b), y = cy - r * Math.cos(b);
            a ? g.lineTo(x, y) : g.moveTo(x, y);
          }
          g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = wdt; g.stroke(); g.setLineDash([]);
        };
        if (P.patA) trace(P.patA, [5, 4], 'rgba(220, 230, 240, 0.7)', 1.5);
        g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 4;
        trace(P.pat, [], '#ffffff', 2.25);
        g.shadowBlur = 0;
      }
      // hover ray
      if (hover) {
        const b = hover.brg * D2R;
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + hover.r * Math.sin(b), cy - hover.r * Math.cos(b));
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.setLineDash([4, 3]); g.lineWidth = 1; g.stroke(); g.setLineDash([]);
      }
      // stations
      g.font = '11.5px "IBM Plex Mono", ui-monospace, monospace'; g.textAlign = 'left';
      const boxes = [];
      (data.stations || []).map(s => ({ s, p: project(s.loc.lat, s.loc.lon) })).filter(o => o.p).sort((a, b) => a.p[1] - b.p[1]).forEach(({ s, p }) => {
        g.beginPath(); g.arc(p[0], p[1], 4.5, 0, 2 * Math.PI); g.fillStyle = s.color; g.fill();
        g.lineWidth = 2; g.strokeStyle = '#070d13'; g.stroke();
        const label = s.name, tw = g.measureText(label).width + 8;
        let x = p[0] + 7, y = p[1] - 9;
        for (let n = 0; n < 12 && boxes.some(b => x < b.x + b.w && x + tw > b.x && y < b.y + 18 && y + 18 > b.y); n++) y += 18;
        boxes.push({ x, y, w: tw });
        if (y !== p[1] - 9) { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(x, y + 8); g.strokeStyle = 'rgba(232,238,244,0.4)'; g.lineWidth = 1; g.stroke(); }
        g.fillStyle = 'rgba(7, 13, 19, 0.78)'; g.fillRect(x, y, tw, 17);
        g.fillStyle = s.color; g.fillRect(x, y, 3, 17);
        g.fillStyle = '#e8eef4'; g.fillText(label, x + 6, y + 13);
      });
      // home
      g.beginPath(); g.arc(cx, cy, 5.5, 0, 2 * Math.PI); g.fillStyle = data.homeColor; g.fill();
      g.lineWidth = 2; g.strokeStyle = '#070d13'; g.stroke();
    }

    function niceStep(x) {
      const p = Math.pow(10, Math.floor(Math.log10(x))), m = x / p;
      return (m < 1.5 ? 1 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * p;
    }

    canvas.addEventListener('mousemove', e => {
      if (!data || !geom || !data.cells) return;
      const b = canvas.getBoundingClientRect(), x = e.clientX - b.left - geom.cx, y = e.clientY - b.top - geom.cy;
      const r = Math.hypot(x, y);
      const tip = document.getElementById('tooltip');
      if (r > geom.R) { hover = null; tip.hidden = true; draw(); return; }
      const brg = (Math.atan2(x, -y) / D2R + 360) % 360, km = r / geom.R * data.maxKm;
      const C = data.cells, i = Math.round(brg / (360 / C.radials)) % C.radials, k = Math.min(C.steps - 1, Math.floor(km / data.maxKm * C.steps));
      hover = { brg, r };
      draw();
      tip.innerHTML = data.describe(i, k, brg, km);
      tip.hidden = false;
      tip.style.left = Math.min(e.clientX + 14, root.innerWidth - tip.offsetWidth - 8) + 'px';
      tip.style.top = (e.clientY + 14) + 'px';
    });
    canvas.addEventListener('mouseleave', () => { hover = null; document.getElementById('tooltip').hidden = true; draw(); });

    return {
      update(d) { data = d; draw(); },
      resize() { lineCache.key = ''; draw(); }
    };
  }

  HS.signalmap = { init, RAMP_CSS, DIFF_CSS, WEAK };
})(typeof window !== 'undefined' ? window : globalThis);
