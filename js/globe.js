/* RFLab globes: day/night earth, Maidenhead field lines, stations and the paths between them
 * (ionosphere height exaggerated 3x). The same module draws the signal map: shaded cells around a
 * centre, the antenna's azimuth pattern laid on the ground, and a hover readout. */
(function (root) {
  'use strict';
  const HS = root.HS = root.HS || {};
  const T = root.THREE;
  const D2R = Math.PI / 180;
  const EXAG = 3;
  const xyz = (lat, lon, r = 1) => new T.Vector3(
    r * Math.cos(lat * D2R) * Math.cos(lon * D2R), r * Math.sin(lat * D2R), -r * Math.cos(lat * D2R) * Math.sin(lon * D2R));

  function init(el) {
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x070d13);
    el.appendChild(renderer.domElement);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(40, 1, 0.01, 50);
    const controls = new T.OrbitControls(camera, renderer.domElement);
    controls.minDistance = 1.01; controls.maxDistance = 6; controls.enablePan = false; controls.rotateSpeed = 0.5;
    controls.addEventListener('change', render);

    const earth = new T.Mesh(new T.SphereGeometry(1, 96, 64), new T.MeshLambertMaterial({ color: 0x1b3550 }));
    scene.add(earth);
    scene.add(new T.AmbientLight(0x8aa4c8, 0.32));
    const sun = new T.DirectionalLight(0xfff4e0, 1.0); scene.add(sun);

    // coastlines
    const landMat = new T.LineBasicMaterial({ color: 0x9fb8cc, transparent: true, opacity: 0.75 });
    [...(HS.LAND || []), ...(HS.LAKES || [])].forEach(line => {
      const pts = line.map(([lon, lat]) => xyz(lat, lon, 1.001));
      scene.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), landMat));
    });
    const stateMat = new T.LineBasicMaterial({ color: 0x7d97ad, transparent: true, opacity: 0.45 });
    (HS.STATES || []).forEach(line => {
      const pts = line.map(([lon, lat]) => xyz(lat, lon, 1.0008));
      scene.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), stateMat));
    });
    // Maidenhead fields: 20° of longitude by 10° of latitude
    const gridMat = new T.LineBasicMaterial({ color: 0x5d7a94, transparent: true, opacity: 0.18 });
    for (let lon = -180; lon < 180; lon += 20) {
      const pts = []; for (let lat = -90; lat <= 90; lat += 3) pts.push(xyz(lat, lon, 1.0015));
      scene.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), gridMat));
    }
    for (let lat = -80; lat < 90; lat += 10) {
      const pts = []; for (let lon = -180; lon <= 180; lon += 3) pts.push(xyz(lat, lon, 1.0015));
      scene.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), gridMat));
    }

    const dyn = new T.Group(); scene.add(dyn);
    const labelLayer = document.createElement('div');
    labelLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
    el.appendChild(labelLayer);
    let labels = [], homeKey = '', hoverFn = null, showLabels = true;

    function clear() {
      while (dyn.children.length) { const o = dyn.children.pop(); o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); }
      labels.forEach(l => l.el.remove()); labels = [];
    }
    function label(pos, html, color) {
      const d = document.createElement('div'); d.className = 'label3d'; d.innerHTML = html; d.style.color = color;
      labelLayer.appendChild(d); labels.push({ el: d, pos });
    }

    function update(d) {
      clear();
      hoverFn = d.hover || null;
      d.links = d.links || [];
      // sun position from hour and month
      const doy = (d.cond.month - 0.5) * 30.4;
      const dec = 23.44 * Math.sin(2 * Math.PI * (doy - 81) / 365);
      sun.position.copy(xyz(dec, 180 - d.cond.hour * 15, 10));

      const ms = Math.max(0.01, Math.min(1, d.span / 4000));
      const mark = (loc, color, big) => {
        const m = new T.Mesh(new T.SphereGeometry((big ? 0.014 : 0.011) * ms, 16, 12), new T.MeshBasicMaterial({ color }));
        m.position.copy(xyz(loc.lat, loc.lon, 1.003)); dyn.add(m);
      };
      mark(d.home.loc, d.home.color, true);
      label(xyz(d.home.loc.lat, d.home.loc.lon, 1.01), `<b>${d.home.name}</b>${d.home.grid ? ' ' + d.home.grid : ''}`, d.home.color);
      (d.stations || []).forEach(st => { mark(st.loc, st.color); label(xyz(st.loc.lat, st.loc.lon, 1.01), `<b>${st.name}</b>`, st.color); });
      if (d.signal) drawSignal(d.signal);
      if (d.pattern) drawPattern(d.pattern);

      (d.repeaters || []).forEach(R => {
        const sz = Math.max(ms, 0.03);
        const m = new T.Mesh(new T.ConeGeometry(0.014 * sz, 0.04 * sz, 4), new T.MeshBasicMaterial({ color: R.color }));
        m.position.copy(xyz(R.loc.lat, R.loc.lon, 1.003 + 0.02 * sz));
        m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), m.position.clone().normalize());
        dyn.add(m);
        label(xyz(R.loc.lat, R.loc.lon, 1.01), `<b>${R.name}</b> (repeater)`, R.color);
      });
      d.links.forEach(L => {
        mark(L.st.loc, L.color);
        label(xyz(L.st.loc.lat, L.st.loc.lon, 1.01), `<b>${L.st.name}</b> ${L.text}`, L.color);
        if (!L.link.ok) return;
        if (L.link.vu || !L.link.hops) {
          // line of sight: a ground-level path (through the repeater when one is in use)
          const pts = [], legs = L.via ? [[d.home.loc, L.via], [L.via, L.st.loc]] : [[d.home.loc, L.st.loc]];
          legs.forEach(([a, b], li) => { for (let k = li ? 1 : 0; k <= 60; k++) { const p = HS.prop.gcPoint(a, b, k / 60); pts.push(xyz(p.lat, p.lon, 1.0012)); } });
          const w = (L.selected ? 0.0016 : 0.001) * Math.max(0.03, Math.min(1, d.span / 4000));
          dyn.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), pts.length, w, 6, false),
            new T.MeshBasicMaterial({ color: new T.Color(L.color), transparent: true, opacity: 0.25 + 0.75 * L.rel })));
          return;
        }
        const n = L.link.hops, h = L.link.h / 6371 * EXAG;
        const pts = [];
        const N = 40 * n;
        for (let k = 0; k <= N; k++) {
          const t = k / N, hop = Math.min(n - 1, Math.floor(t * n)), lt = t * n - hop;
          const p = HS.prop.gcPoint(d.home.loc, L.st.loc, t);
          // rays: straight up to the layer and back down (triangle), slightly rounded
          const alt = h * Math.pow(Math.sin(Math.PI * lt), 0.6);
          pts.push(xyz(p.lat, p.lon, 1.002 + alt));
        }
        const curve = new T.CatmullRomCurve3(pts);
        const rel = L.rel;
        const tube = new T.Mesh(new T.TubeGeometry(curve, pts.length * 2, L.selected ? 0.0045 : 0.003, 6, false),
          new T.MeshBasicMaterial({ color: new T.Color(L.color), transparent: true, opacity: 0.25 + 0.75 * rel }));
        dyn.add(tube);
        // reflection points
        for (let i = 0; i < n; i++) {
          const p = HS.prop.gcPoint(d.home.loc, L.st.loc, (i + 0.5) / n);
          const m = new T.Mesh(new T.SphereGeometry(0.006, 10, 8), new T.MeshBasicMaterial({ color: new T.Color(L.color), transparent: true, opacity: 0.4 + 0.6 * rel }));
          m.position.copy(xyz(p.lat, p.lon, 1.002 + h)); dyn.add(m);
        }
      });

      if (d.coverage) {
        // two-way coverage: polar grid around home, each cell coloured by reliability class
        const C = d.coverage, nr = C.radials, ns = C.steps;
        const pos = [], col = [];
        const P = (i, k) => { const p = HS.terrain.dest(C.center, (i % nr) * 360 / nr, C.R * k / ns); return xyz(p.lat, p.lon, 1.0007); };
        const cls = v => v >= 0.8 ? C.colors.good : v >= 0.4 ? C.colors.fair : v >= 0.1 ? C.colors.poor : null;
        for (let i = 0; i < nr; i++) for (let k = 0; k < ns; k++) {
          const v = Math.min(C.rel[i * ns + k], C.rel[((i + 1) % nr) * ns + k]);
          const c = cls(v); if (!c) continue;
          const a = P(i, k), b = P(i + 1, k), e = P(i, k + 1), f = P(i + 1, k + 1);
          [a, e, b, b, e, f].forEach(v3 => { pos.push(v3.x, v3.y, v3.z); col.push(c.r, c.g, c.b); });
        }
        if (pos.length) {
          const g = new T.BufferGeometry();
          g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
          g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
          dyn.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide })));
        }
      }
      if (d.horizonKm) {
        // radio horizon around home (to a typical 30 ft antenna)
        const pts = [], R = d.horizonKm / 6371, lat0 = d.home.loc.lat * D2R, lon0 = d.home.loc.lon * D2R;
        for (let k = 0; k <= 120; k++) {
          const b = k / 120 * 2 * Math.PI;
          const lat = Math.asin(Math.sin(lat0) * Math.cos(R) + Math.cos(lat0) * Math.sin(R) * Math.cos(b));
          const lon = lon0 + Math.atan2(Math.sin(b) * Math.sin(R) * Math.cos(lat0), Math.cos(R) - Math.sin(lat0) * Math.sin(lat));
          pts.push(xyz(lat / D2R, lon / D2R, 1.0011));
        }
        const ring = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineDashedMaterial({ color: new T.Color(d.home.color), dashSize: R * 0.05, gapSize: R * 0.04, transparent: true, opacity: 0.8 }));
        ring.computeLineDistances(); dyn.add(ring);
      }
      if (d.frame) {
        // signal map: centre on the map's middle, zoomed to its range
        const key = d.frame.center.lat.toFixed(3) + ',' + d.frame.center.lon.toFixed(3) + '|' + d.frame.km;
        if (key !== homeKey) {
          const km = d.frame.km, dist = Math.min(4.4, 1 + km / 6371 * 2.9);
          camera.position.copy(xyz(d.frame.center.lat - Math.min(25, km / 111 * 0.25), d.frame.center.lon, dist));
          controls.target.set(0, 0, 0); controls.update(); homeKey = key;
        }
        render(); return;
      }
      const key = d.home.grid + '|' + d.links.map(L => L.st.grid).join(',');
      if (key !== homeKey) {
        // frame home plus all stations
        let far = 0;
        d.links.forEach(L => { far = Math.max(far, HS.prop.distBearing(d.home.loc, L.st.loc).km); });
        const mid = d.links.length ? HS.prop.gcPoint(d.home.loc, d.links.reduce((a, L) => HS.prop.distBearing(d.home.loc, L.st.loc).km > HS.prop.distBearing(d.home.loc, a.st.loc).km ? L : a).st.loc, 0.35) : d.home.loc;
        const dist = far < 600 ? 1 + Math.max(far, 40) / 6371 * 3.2 : Math.min(4.2, 1.6 + far / 4000);
        camera.position.copy(xyz(mid.lat - (far < 600 ? 0.2 * far / 111 : 8), mid.lon, dist));
        controls.update(); homeKey = key;
      }
      render();
    }

    /* shaded cells on a polar grid around a centre. Cells are grouped by opacity so each group is one mesh:
     * solid (workable), faint grey (heard but too weak), and faded levels (only during an opening). */
    function drawSignal(C) {
      const nr = C.radials, ns = C.steps, groups = new Map();
      const P = (i, k) => { const p = HS.terrain.dest(C.center, (((i % nr) + nr) % nr) * 360 / nr - 180 / nr, C.R * k / ns); return xyz(p.lat, p.lon, 1.0009); };
      for (let i = 0; i < nr; i++) for (let k = 0; k < ns; k++) {
        const idx = i * ns + k; let rgb, alpha;
        if (C.diff) {
          const dv = C.diff[idx]; if (!isFinite(dv)) continue;
          rgb = HS.signalmap.divergeRGB(dv); alpha = 0.78;
        } else {
          const v = C.sig[idx]; if (!isFinite(v)) continue;
          const okv = C.ok[idx];
          if (okv === 1) { rgb = HS.signalmap.rampRGB(v, C.meterVu); alpha = 0.8; }
          else if (okv === 2) { rgb = HS.signalmap.rampRGB(v, C.meterVu); alpha = Math.min(0.75, 0.15 + 3 * ((C.chance && C.chance[idx]) || 0.1)); }
          else { rgb = HS.signalmap.WEAK_RGB; alpha = 0.1; }
        }
        const ak = Math.round(alpha * 20) / 20;
        if (!groups.has(ak)) groups.set(ak, { pos: [], col: [] });
        const G = groups.get(ak);
        const a = P(i, k), b = P(i + 1, k), e = P(i, k + 1), f = P(i + 1, k + 1);
        [a, e, b, b, e, f].forEach(v3 => { G.pos.push(v3.x, v3.y, v3.z); G.col.push(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255); });
      }
      groups.forEach((G, ak) => {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(G.pos, 3));
        g.setAttribute('color', new T.Float32BufferAttribute(G.col, 3));
        dyn.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: ak, depthWrite: false, side: T.DoubleSide })));
      });
      // outer edge of the map
      const edge = []; for (let a = 0; a <= 360; a += 2) { const p = HS.terrain.dest(C.center, a, C.R); edge.push(xyz(p.lat, p.lon, 1.0012)); }
      dyn.add(new T.Line(new T.BufferGeometry().setFromPoints(edge), new T.LineBasicMaterial({ color: 0x9fb8cc, transparent: true, opacity: 0.5 })));
    }
    // the azimuth pattern at one elevation, drawn on the ground around the centre (outer ring = peak gain)
    function drawPattern(Pt) {
      const top = Math.max(Pt.pat.max, Pt.patA ? Pt.patA.max : -99), Rp = Pt.km * 0.3;
      const trace = (pat, color, dashed) => {
        const pts = [];
        for (let a = 0; a <= 360; a += 2) {
          const f = Math.max(0.01, (HS.nec.lookup(pat, a, Pt.el) - (top - 30)) / 30);
          const p = HS.terrain.dest(Pt.center, a, Rp * f); pts.push(xyz(p.lat, p.lon, 1.0016));
        }
        const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), dashed
          ? new T.LineDashedMaterial({ color, dashSize: Rp / 6371 * 0.06, gapSize: Rp / 6371 * 0.04, transparent: true, opacity: 0.8 })
          : new T.LineBasicMaterial({ color }));
        if (dashed) line.computeLineDistances();
        dyn.add(line);
      };
      if (Pt.patA) trace(Pt.patA, 0xc8d4e0, true);
      trace(Pt.pat, 0xffffff, false);
    }

    // hover readout: find the point on the earth under the pointer
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    renderer.domElement.addEventListener('pointermove', e => {
      const tip = document.getElementById('tooltip');
      if (!hoverFn || e.buttons) { if (hoverFn) tip.hidden = true; return; }
      const b = renderer.domElement.getBoundingClientRect();
      ndc.set((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObject(earth)[0];
      const html = hit && hoverFn(Math.asin(Math.max(-1, Math.min(1, hit.point.y))) / D2R, Math.atan2(-hit.point.z, hit.point.x) / D2R);
      if (!html) { tip.hidden = true; return; }
      tip.innerHTML = html; tip.hidden = false;
      tip.style.left = Math.min(e.clientX + 14, root.innerWidth - tip.offsetWidth - 8) + 'px';
      tip.style.top = (e.clientY + 14) + 'px';
    });
    renderer.domElement.addEventListener('pointerleave', () => { if (hoverFn) document.getElementById('tooltip').hidden = true; });

    function setLabels(on) { showLabels = on; labelLayer.style.display = on ? '' : 'none'; render(); }

    function render() {
      renderer.render(scene, camera);
      if (!showLabels) return;
      const w = el.clientWidth, h = el.clientHeight;
      const camDir = camera.position.clone().normalize();
      labels.forEach(l => {
        const facing = l.pos.clone().normalize().dot(camDir) > 0.15;
        const p = l.pos.clone().project(camera);
        l.el.style.display = facing && p.z < 1 ? '' : 'none';
        l.el.style.left = ((p.x + 1) / 2 * w) + 'px';
        l.el.style.top = ((1 - p.y) / 2 * h) + 'px';
      });
      HS.declutter(labels);
    }
    function resize() {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); render();
    }
    root.addEventListener('resize', resize);
    return { update, resize, render, setLabels };
  }
  HS.globe = { init };
})(typeof window !== 'undefined' ? window : globalThis);
