# RFLab

Build ham radio stations, see their antenna patterns in 3D, and predict coverage between them on 40, 30, 20, 17, 15, 12, 10 and 6 m, 2 m and 70 cm. Runs in the browser with no install and no build step.

## Run it

Open `index.html` in Chrome or Edge, or serve the folder:

```bash
python -m http.server 8765
```

Everything it needs (Three.js, coastlines and US state borders included) ships in this folder. Outside requests: elevation tiles from `s3.amazonaws.com` (2 m / 70 cm only) and Google Fonts. Without them it falls back to a smooth earth and system fonts.

## What it models

- **Antennas** (`js/nec.js`, `js/antennas.js`): a thin-wire method-of-moments solver (NEC-style EFIE, Galerkin, triangle basis) over real ground. Currents are solved with perfect-ground images; the far field uses Fresnel reflection for the chosen soil (the MININEC approach). Includes copper skin-effect loss, and lumped loads on the wires: loading coils (with a Q that sets their loss), capacitors and parallel traps, with the power each one burns reported. Antennas are auto-trimmed like you would trim them in the yard: dipoles, loops and verticals to resonance, the EFHW for lowest SWR through its 49:1, fan-dipole legs in place.
  HF types: half-wave dipole / inverted-V, fan dipole (40+20), full-wave doublet, EFHW, horizontal loop, delta loop, ground-mounted quarter-wave vertical (radial count sets ground loss), elevated ground plane, 2–5 element Yagi.
  Coil-loaded short vertical: a short whip (base or center coil, chosen coil Q) on raised radials, with the coil tuned to resonance automatically.
  VHF/UHF types: J-pole, stacked collinear (X50/X200 style, several in-phase feeds), elevated ground plane, mobile whip on a car roof, handheld rubber duck, dipole, Yagi (horizontal or vertical). VHF/UHF antennas are solved in free space, since the line-of-sight model brings in the ground.
- **KJ6ER designs**: Greg Mihran, KJ6ER, publishes free plans for portable antennas at [kj6er.net](https://kj6er.net/). RFLab models them independently from the published dimensions and credits and links the original plans; no text or images from the plans are copied. So far: the PERformer elevated quarter-wave (radials 90° or 180° apart, whip trimmed to resonance the way it is tuned in the field, and on 40/30 m a 17 ft or 25 ft whip with a base coil as the plan builds it). Compared with KJ6ER's own 4NEC2 models it matches takeoff angle and front-to-back closely and reads about 1 dB more gain, because this solver treats the ground right under the antenna as perfect when solving currents.
- **Signal map** (drawn on the globe, colours in `js/signalmap.js`): a zoomable globe centred on your station, shaded by your predicted S-meter reading at a station set up like one you pick, with your azimuth pattern drawn at the centre so lobes line up with where they land. "Change vs setup A" shows where a change (height, inverted-V, antenna type) gains or loses, in dB. Ground-reflection lobes and nulls in the elevation pattern show up as stronger and weaker rings at the distances whose hops need those angles.
- **Repeaters** (2 m / 70 cm): a site with tower height, antenna, feedline, power, a commercial-grade receiver and duplexer loss. Choose "Via" a repeater and every contact becomes two links over real terrain (you to the repeater, the repeater to them); the weaker leg sets the result. Cards show whether the repeater hears you and you hear it, and the signal map's "Repeater coverage" shows where a station like one you pick can use it both ways, or can only hear it. Not modeled: desense, capture, intermod, tone squelch, linked systems.
- **Seasonal tropo and ducting** (6 m, 2 m, 70 cm): surface refractivity follows the season (about 305 N-units in winter to 340 in summer at mid-latitudes), so troposcatter is several dB better in summer and before dawn. Tropospheric ducts are modeled like sporadic-E: a chance per hour (summer and autumn nights and mornings, more often on UHF, rarely on 6 m, fading past ~1,000 km) and a near-free-space signal while the duct lasts. Cards show the duct chance and signal; the signal map fades areas reachable only through a duct, with ranges out to 600 mi (smooth earth past 160 mi).
- **Coastlines and over-water ducting**: a 0.1° land / sea / lake grid (`js/water.js`, built by `tools/build-water.js` from Natural Earth land and OpenStreetMap lakes) tells the ducting model how much of a path crosses sea or large lakes and whether each station is near the shore. Over-water paths duct far more often (Gulf of Mexico, Great Lakes, coasts), hold together farther and stay open through the day; inland stations couple into a water duct less readily. The signal map's faded areas are stronger where a duct is likelier, and large lakes are drawn on the maps.
- **Station visibility**: each remote station has an eye toggle (and Show all / Hide all) to keep it in your list but off the cards and maps.
- **Stations** have one radio and two antenna systems (HF and VHF/UHF), each with its own feedline, matching and power.
- **Feedline and matching** (`js/data.js`, `js/prop.js`): datasheet-fit coax loss for RG, LMR and Heliax lines plus 450 Ω window line, extra loss from SWR, balun/unun loss, built-in or external tuner.
- **Real terrain** (`js/terrain.js`): ground elevation from the free Terrarium tiles on AWS Open Data (Tilezen/Mapzen, built from SRTM, USGS NED, GMTED and others; about 235 m per sample at zoom 9). Tiles load in the browser as needed and are cached; no API key. If they can't load, the app falls back to a smooth earth. A folder `terrain/{z}/{x}/{y}.png` next to the page is used as a local fallback.
- **VHF/UHF line of sight** (`js/prop.js`): with terrain, the ITU-R P.526 delta-Bullington method (diffraction over the real profile plus the smooth-earth term for ground reflection and curvature). Without it, a smooth earth with a 4/3 effective radius. Two-ray (plane-earth) loss inside the radio horizon, ITU-R P.526 spherical-earth diffraction beyond it, ITU-R P.452 median troposcatter for long paths (scatter angle from the earth's curve and each end's horizon, taken from the terrain profile when available), a terrain-roughness setting, local clutter from each station's surroundings (trees, buildings) against antenna height, each station's ground elevation, and polarization mismatch from the solved patterns.
- **Sporadic-E** (15 m through 6 m): patches ~105 km up with a chance of opening that follows the season (May-Aug peak, small Dec-Jan season), local time (late morning and early evening) and latitude; a hop needs foEs ≥ f / sec(φ), so short skip needs intense patches. Cards and the map show the chance of an opening and the signal while open; on 6 m the 24-hour chart plots the chance of a contact. 6 m also gets local line-of-sight paths (free-space antenna patterns with the 2 m ground model) and F2 near solar maximum.
- **HF propagation** (`js/prop.js`): simplified sky-wave model with F2 hops, a MUF that follows the sun at each reflection point and the solar activity setting, D-layer absorption, ITU-R P.372 man-made noise at each end, and reliability from day-to-day MUF and fading spread.

## Tests

```bash
node tests/nec.test.js     # solver against textbook values (λ/2 dipole 2.15 dBi, λ/4 monopole 5.15 dBi, ...)
node tests/ant.test.js     # every antenna type on 40 m and 20 m
node tests/prop.test.js    # example HF stations through the full chain
node tests/vhf.test.js     # VHF/UHF antenna types on 2 m and 70 cm
node tests/los.test.js     # line-of-sight path loss and example VHF stations
node tests/kj6er.test.js   # PERformer vs. the designer's published 4NEC2 results, coil-loaded variants
node tests/loads.test.js   # coils, capacitors and traps against theory
node tests/es.test.js      # 6 m sporadic-E chances by month, hour and distance; local 6 m
node tests/tropo.test.js   # troposcatter calibration and long local paths on 6 m, 2 m and 70 cm
node tests/water.test.js   # land/sea/lake grid and over-water ducting
```

## Next up

80 m, 33 cm (Meshtastic), the rest of the KJ6ER family, higher-resolution terrain for short paths, repeater desense and linking, ground wave for short paths, VOACAP-grade propagation, shareable setup links.

## Data and licences

- Coastlines and land: Natural Earth (public domain), via world-atlas.
- US state borders: US Census Bureau (public domain), via us-atlas.
- Lakes (`js/water.js`, `js/lakes.js`): © OpenStreetMap contributors, available under the Open Database License (ODbL), via geo-maps earth-lakes-10km. These two generated files are derived databases and are available under the ODbL.
- Elevation tiles: Terrarium tiles on AWS Open Data (Tilezen / Mapzen), loaded at run time.
- KJ6ER antenna designs: © Greg Mihran, KJ6ER, free plans at kj6er.net; RFLab models them from the published dimensions.
