/* RFLab signal map colours. The map itself is drawn on the globe (js/globe.js); this file holds the
 * colour scales: one hue from dim to bright for signal strength (stronger reads lighter on the dark
 * globe), and a two-hue diverging scale around grey for "change vs setup A". */
(function (root) {
  'use strict';
  const HS = root.HS = root.HS || {};
  // stops in S-units (S1 = -121 dBm on HF, -141 dBm above 30 MHz; S9+20 = 11.33)
  const RAMP = [[1, [62, 38, 16]], [3, [104, 62, 18]], [5, [150, 88, 18]], [7, [200, 118, 24]], [9, [238, 160, 56]], [10.67, [252, 196, 110]], [12.67, [255, 232, 186]]];
  const sUnits = (dbm, vu) => ((vu ? dbm + 20 : dbm) + 127) / 6;
  function lerpStops(stops, v) {
    v = Math.max(stops[0][0], Math.min(stops[stops.length - 1][0], v));
    let i = 0; while (i < stops.length - 2 && v > stops[i + 1][0]) i++;
    const [a0, c0] = stops[i], [a1, c1] = stops[i + 1], t = (v - a0) / (a1 - a0);
    return c0.map((x, j) => Math.round(x + (c1[j] - x) * t));
  }
  const rampRGB = (dbm, vu) => lerpStops(RAMP, sUnits(dbm, vu));
  const DIFF = [[-10, [226, 77, 77]], [-6, [196, 84, 82]], [-3, [140, 76, 78]], [0, [64, 70, 78]], [3, [52, 96, 150]], [6, [51, 122, 205]], [10, [96, 166, 245]]];
  const divergeRGB = d => lerpStops(DIFF, d);
  const RAMP_CSS = 'linear-gradient(90deg,' + RAMP.map(([sv, c]) => `rgb(${c.join(',')}) ${((sv - 1) / 11.67 * 100).toFixed(1)}%`).join(',') + ')';
  const DIFF_CSS = 'linear-gradient(90deg,' + DIFF.map(([v, c]) => `rgb(${c.join(',')}) ${((v + 10) * 5).toFixed(0)}%`).join(',') + ')';
  const WEAK_RGB = [170, 190, 210], WEAK = 'rgba(170, 190, 210, 0.3)';
  HS.signalmap = { rampRGB, divergeRGB, RAMP_CSS, DIFF_CSS, WEAK, WEAK_RGB };
})(typeof window !== 'undefined' ? window : globalThis);
