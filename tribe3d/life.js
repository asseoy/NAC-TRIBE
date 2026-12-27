// Life around the model (2026-12-24): time of day (day / sunset / night), lamps, sound, small scout things, waving flags, a guided tour (its texts are in tour.json)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchShader, U, SKY, captureFar } from './realism.js';
const HERE = new URL('./', import.meta.url).href, HQ = HERE + 'hq/';
const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t;

// ================= time of day =================
const MODES = {
  day:   { sun: '#fff0da', si: 3.75, hemi: .10, amb: [1, 1, 1], bnc: [1, 1, 1], fog: '#c8d5e2', night: 0, win: 0, eve: 0, ngt: 0, env: .80 },
  eve:   { sun: '#ff9048', si: 3.9, hemi: .25, amb: [.60, .46, .50], bnc: [.60, .34, .22], fog: '#d9a583', night: .45, win: .5, eve: 1, ngt: 0, env: .80 },
  night: { sun: '#8fb0ff', si: .42, hemi: 1.0, amb: [.062, .080, .130], bnc: [.05, .065, .10], fog: '#26262d', night: 1, win: 1, eve: 0, ngt: 1, env: .80 } };
const ORDER = ['day', 'eve', 'night'], EVE = V(-.86, .30, .42).normalize();
export async function initLife(o) {
  const { scene, camera, renderer, sun, hemi, touch, root } = o, tl = new THREE.TextureLoader();
  const tex = f => tl.loadAsync(HQ + f).then(t => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; });
  const [lm, lh, LJ] = await Promise.all([tex('lamps.webp'), tex('lamps_h.png'), fetch(HQ + 'lamps.json').then(r => r.json())]); U.rLamp.value = lm; U.rLampH.value = lh; lh.minFilter = lh.magFilter = THREE.NearestFilter;
  const day = sun.position.clone().normalize(), num = m => ({ ...m, sun: new THREE.Color(m.sun), fog: new THREE.Color(m.fog) }), M = Object.fromEntries(Object.entries(MODES).map(([k, m]) => [k, num(m)]));
  let mode = 'day', from = M.day, k = 1, swapped = true; const cur = num(MODES.day), dirOf = m => m === 'eve' ? EVE : day;
  function put(t) {
    const a = from, b = M[mode]; for (const p of ['si', 'hemi', 'night', 'win', 'eve', 'ngt', 'env']) cur[p] = lerp(a[p], b[p], t); cur.sun.lerpColors(a.sun, b.sun, t); cur.fog.lerpColors(a.fog, b.fog, t); for (const p of ['amb', 'bnc']) cur[p] = a[p].map((x, i) => lerp(x, b[p][i], t));
    const dirMoves = from.eve !== b.eve, dip = dirMoves ? Math.min(1, Math.abs(t - .5) * 2.4) : 1;       // the sun fades out, moves, and comes back: shadows never jump
    if (dirMoves && t >= .5 && !swapped) { swapped = true; const L = sun.position.length(); sun.position.copy(dirOf(mode)).multiplyScalar(L); U.rSun.value.copy(sun.position).normalize(); captureFar({ renderer, scene, camera, sun, touch }); }
    sun.color.copy(cur.sun); sun.intensity = cur.si * dip; hemi.intensity = cur.hemi; scene.environmentIntensity = cur.env; scene.fog.color.copy(cur.fog); U.rAmb.value.fromArray(cur.amb); U.rBnc.value.fromArray(cur.bnc); U.rNight.value = cur.night; U.rWin.value = cur.win; SKY.eve.value = cur.eve; SKY.ngt.value = cur.ngt; window.__night = cur.night;
    if (glow) { glow.visible = cur.night > .02; glow.material.uniforms.k.value = cur.night; }
  }
  function setTime(m, now) { if (!M[m] || m === mode && k === 1) return; from = num({ ...cur, sun: cur.sun, fog: cur.fog }); from.amb = [...cur.amb]; from.bnc = [...cur.bnc]; from.eve = Math.round(cur.eve); swapped = false; mode = m; k = now ? 1 : 0; if (now) { put(1); } else put(0); if (T.onmode) T.onmode(m); }
  SKY.sd.value.copy(EVE); SKY.md.value.copy(day);

  // glow around every lamp, and the tribe's own fixtures
  let glow = null; const P = [], S = []; for (const [x, y, z] of LJ.street) { P.push(x, y - .05, z); S.push(1.5); } for (const [x, y, z, pw, kd] of LJ.own) { P.push(x, y, z); S.push([0, .55, 1.3, .9, .3, 1.5][kd]); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('sz', new THREE.Float32BufferAttribute(S, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, h: { value: 700 } }, vertexShader: 'attribute float sz; uniform float h; varying float a; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); p.z += .35; gl_Position = projectionMatrix * p; float d = -p.z; gl_PointSize = clamp(sz * h / d * 1.3, 2.5, 420.); a = exp(-d * .0032) * min(1., d * .25); }',
      fragmentShader: 'uniform float k; varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; float g = pow(max(0., 1. - r), 2.6) * .42 + smoothstep(.13, .05, r) * 1.0; gl_FragColor = vec4(vec3(1., .74, .43) * g * k * a, 1.); }' });
    glow = new THREE.Points(g, m); glow.frustumCulled = false; glow.visible = false; glow.renderOrder = 5; glow.raycast = () => {}; scene.add(glow); }
  const std = (opt, po = {}) => { const m = new THREE.MeshStandardMaterial(opt); m.onBeforeCompile = sh => { patchShader(sh, po); if (po.vs) po.vs(sh); }; m.customProgramCacheKey = () => 'life' + (po.key || '') + (po.glow || '') + !!opt.map; return m; };
  const add = (g, m, x = 0, y = 0, z = 0, ry = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.y = ry; q.castShadow = q.receiveShadow = true; q.raycast = () => {}; scene.add(q); return q; };
  const tint = (g, c) => { const q = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) q.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
  const box = (w, h, d, c, x = 0, y = 0, z = 0, r = 0) => tint((r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d)).translate(x, y, z), c), cyl = (r, h, c, x = 0, y = 0, z = 0, rt = r, n = 14) => tint(new THREE.CylinderGeometry(rt, r, h, n).translate(x, y, z), c);
  const G = [], at = (g, x, y, z, ry = 0, rx = 0, rz = 0) => { G.push(g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1)))); };
  const lampG = [];
  for (const [x, y, z, , kd, nx, nz] of LJ.own) { const f = Math.atan2(nx, nz || 1e-6);
    if (kd === 1) { at(box(.16, .22, .14, '#1d1e20', 0, .04, -.05), x, y, z, f); lampG.push(new THREE.BoxGeometry(.12, .03, .12).translate(x, y - .085, z)); }
    if (kd === 2) { at(box(.5, .08, .34, '#26282a'), x, y + .09, z); at(box(.04, .9, .04, '#26282a'), x, y + .55, z); lampG.push(new THREE.BoxGeometry(.44, .02, .28).translate(x, y + .04, z)); }
    if (kd === 5) { at(cyl(.075, 6.9, '#4d5257', 0, 3.45, 0, .045), x, 0, z - 1.25); at(cyl(.12, .5, '#4d5257', 0, .25, 0), x, 0, z - 1.25); at(box(.06, .06, 1.3, '#4d5257'), x, 6.9, z - .62); at(box(.24, .09, .62, '#4d5257'), x, 6.93, z); lampG.push(new THREE.BoxGeometry(.17, .02, .5).translate(x, 6.87, z)); }
    if (kd === 3) lampG.push(new THREE.SphereGeometry(.13, 14, 10).translate(x, y, z)); if (kd === 4) { at(cyl(.05, .4, '#1d1e20'), x, y - .22, z); lampG.push(new THREE.CylinderGeometry(.045, .045, .05, 10).translate(x, y, z)); } }
  add(mergeGeometries(lampG.map(g => (g = g.toNonIndexed(), g.deleteAttribute('uv'), g))), std({ color: '#d8d6cf', roughness: .4 }, { noGao: true, glow: 'lamp' })).castShadow = false;

  // ================= small things that belong to a scout tribe =================
  let sd = 5; const rnd = (a = 1, b) => { sd = (sd * 16807) % 2147483647; const t = sd / 2147483647; return b === undefined ? t * a : a + t * (b - a); };
  const pack = c => { const d = new THREE.Color(c).multiplyScalar(.62).getStyle(), L = [box(.34, .46, .20, c, 0, .24, 0, .07), box(.27, .24, .09, d, 0, .16, .13, .035), box(.35, .12, .22, d, 0, .43, .012, .05), box(.05, .30, .06, d, -.185, .20, .02, .02), box(.05, .30, .06, d, .185, .20, .02, .02)];
    for (const s of [-1, 1]) L.push(tint(new THREE.TorusGeometry(.15, .016, 6, 14, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2).scale(1, 1.1, .75).translate(s * .09, .25, -.09), d)); L.push(tint(new THREE.TorusGeometry(.04, .009, 6, 10).translate(0, .50, -.05), d)); return mergeGeometries(L); };
  const PC = ['#4c5a35', '#23324d', '#8d1f1f', '#1f2022', '#6a6f73', '#a07b45', '#2f5a57'];
  for (const [x, z, n, a] of [[-20.25, 13.0, 5, 1.57], [24.2, .6, 3, .3], [9.1, 9.6, 3, 1.2], [-10.9, 9.2, 4, -1.57], [30.2, -4.6, 2, 2]]) for (let i = 0; i < n; i++) { const t = (i - (n - 1) / 2) * .44; at(pack(PC[(i * 2 + n + Math.floor(rnd(2))) % PC.length]), x + Math.sin(a + 1.57) * t + rnd(-.05, .05), 0, z + Math.cos(a + 1.57) * t + rnd(-.05, .05), a + rnd(-.3, .3), rnd() < .25 ? -1.35 : -.10); }
  const coil = (R, n, c) => { const L = []; for (let i = 0; i < n; i++) L.push(tint(new THREE.TorusGeometry(R + rnd(-.02, .02), .017, 6, 26).rotateX(Math.PI / 2 + rnd(-.05, .05)).translate(rnd(-.012, .012), .018 + (i % 5) * .026, rnd(-.012, .012)), c)); return mergeGeometries(L); };
  at(coil(.19, 9, '#b89a68'), 25.0, .77, -8.9); at(coil(.16, 7, '#c9b083'), 19.1, .77, -4.0); at(coil(.22, 10, '#b08f5c'), 21.2, 0, -28.2); for (const z of [2.95, 3.4]) at(coil(.17, 8, '#b89a68'), -20.72, 1.55, z, 0, 0, Math.PI / 2 - .05);
  const pole = (L, r, x, y, z, ry, rz) => { const g = new THREE.CylinderGeometry(r * .8, r, L, 9, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + Math.sin(p.getY(i) * 1.3 + r * 90) * .018, p.getY(i), p.getZ(i) + Math.cos(p.getY(i) * 1.7 + r * 50) * .015); at(tint(g, new THREE.Color('#8a6a45').offsetHSL(rnd(-.01, .01), 0, rnd(-.06, .05)).getStyle()), x, y, z, ry, 0, rz); };
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - r; i++) pole(rnd(2.7, 3.3), rnd(.052, .068), 24.0 + rnd(-.12, .12), .065 + r * .112, -28.4 + (i + r * .5) * .135, 0, Math.PI / 2);            // sanadot, stacked
  for (const x of [22.9, 25.1]) for (const s of [-1, 1]) at(cyl(.035, .75, '#6a5033'), x, .37, -28.06 + s * .47);
  { const cx = 28.2, cz = 12.6, H = 2.75; for (let i = 0; i < 3; i++) { const a = i * 2.094 + .4, R = 1.05, tx = -Math.cos(a) * .16, tz = Math.sin(a) * .16, dx = tx - Math.cos(a) * -R, L = 3.05; const top = V(cx + tx, H + .15, cz + tz), bot = V(cx + Math.cos(a) * R, -.05, cz - Math.sin(a) * R), d = top.clone().sub(bot), g = tint(new THREE.CylinderGeometry(.045, .058, d.length(), 9), '#8a6a45'); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); at(g, (top.x + bot.x) / 2, (top.y + bot.y) / 2, (top.z + bot.z) / 2); }
    for (let i = 0; i < 7; i++) at(tint(new THREE.TorusGeometry(.115 + rnd(.02), .014, 6, 18).rotateX(Math.PI / 2 + rnd(-.3, .3)), '#d3bd92'), cx, 2.44 + i * .026, cz); }     // a lashed tripod of sanadot
  for (const [x, z, c, a] of [[-30.0, 16.2, '#2b62a8', .2], [-30.0, 16.62, '#2b62a8', -.1], [-29.6, 16.35, '#d9d9d2', .6]]) at(mergeGeometries([box(.20, .40, .32, c, 0, .20, 0, .04), box(.05, .05, .20, c, 0, .435, 0, .015), cyl(.03, .05, '#c33', 0, .425, .125)]), x, 0, z, a);
  at(mergeGeometries([box(.62, .36, .38, '#c22a22', 0, .18, 0, .04), box(.64, .08, .40, '#ece9e2', 0, .39, 0, .03)]), 11.0, .77, 7.2, 1.57); for (let i = 0; i < 5; i++) at(cyl(.033, .1, '#f1efe8', 0, .05, 0, .04), 10.75 + rnd(.12), .77, 7.75 + i * .1);
  for (const q of G) { for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(a)) q.deleteAttribute(a); }
  add(mergeGeometries(G.map(g => g.index ? g.toNonIndexed() : g)), std({ vertexColors: true, roughness: .82 }, { noGao: true, key: 'prop' })).name = 'props';
  const can = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const bb = can(512, 256, (g, w, h) => { g.fillStyle = '#c4622a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? 'rgba(80,30,10,.16)' : 'rgba(255,170,110,.12)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } g.strokeStyle = '#161210'; g.lineWidth = 5; for (const x of [0, w / 4, w / 2, w * .75, w]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); });
  const sb = can(512, 256, (g, w, h) => { const d = g.createImageData(w, h), t = (1 + Math.sqrt(5)) / 2, I = []; for (const a of [-1, 1]) for (const b of [-t, t]) I.push([0, a, b], [a, b, 0], [b, 0, a]); const N = I.map(v => v.map(x => x / Math.hypot(1, t))); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = x / w * 6.283, e = (y + .5) / h * 3.1416, v = [Math.cos(f) * Math.sin(e), Math.cos(e), Math.sin(f) * Math.sin(e)], m = Math.max(...N.map(n => n[0] * v[0] + n[1] * v[1] + n[2] * v[2])), c = m > .935 ? 24 : m > .925 ? 120 : 236, o = (y * w + x) * 4; d.data[o] = d.data[o + 1] = c; d.data[o + 2] = c - 6; d.data[o + 3] = 255; } g.putImageData(d, 0, 0); });
  const bM = std({ map: bb, roughness: .75 }, { noGao: true }), sM = std({ map: sb, roughness: .5 }, { noGao: true }), ball = new THREE.SphereGeometry(1, 28, 18);
  for (const [m, r, x, z] of [[bM, .12, -9.6, -3.9], [bM, .12, 4.9, -7.2], [bM, .12, 13.2, -1.0], [sM, .11, -4.1, -21.2], [sM, .11, 6.6, -18.6], [sM, .11, 24.6, 4.9]]) { const b = add(ball, m, x, r + .01, z, rnd(6)); b.scale.setScalar(r); b.rotation.x = rnd(3); }

  // ================= flags in the wind =================
  const wave = (L, H, pin) => sh => { sh.uniforms.rTime = U.rTime; sh.vertexShader = 'uniform float rTime;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', `float fu = uv.x, fw = fu * (.55 + .45 * fu), ph = position.x * 5.2 - rTime * 5.4; vec3 objectNormal = normalize(vec3(-cos(ph + uv.y * .9) * .75 * fw - cos(ph * 1.9 + 1.) * .25 * fw, -.12, 1.));`)
    .replace('#include <begin_vertex>', `vec3 transformed = position; transformed.z += (sin(ph + uv.y * .9) * .105 + sin(ph * 1.9 + 1.) * .030) * fw * ${L.toFixed(2)}; transformed.y -= fu * fu * ${(H * .16).toFixed(3)} + sin(rTime * 1.1) * fu * .03; transformed.x *= .955;`); };
  const flag = (L, H, map, x, y, z, ry) => { const g = new THREE.PlaneGeometry(L, H, 26, 10).translate(L / 2, -H / 2, 0), m = std({ map, roughness: .85, side: THREE.DoubleSide }, { noGao: true, key: 'flag' + L, vs: wave(L, H) }); const f = add(g, m, x, y, z, ry); f.castShadow = false; f.frustumCulled = false; return f; };
  const israel = can(660, 480, (g, w, h) => { g.fillStyle = '#f4f4f1'; g.fillRect(0, 0, w, h); g.fillStyle = '#0a3aa5'; g.fillRect(0, 45, w, 75); g.fillRect(0, h - 120, w, 75); g.strokeStyle = '#0a3aa5'; g.lineWidth = 17; for (const s of [-1, 1]) { g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * 2.0944 - 1.5708 * s; g[i ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * 82, h / 2 + Math.sin(a) * 82); } g.closePath(); g.stroke(); } });
  let em = null; root.traverse(q => { if (!q.isMesh) return; const n = [].concat(q.material)[0].name; if (/^tribe_emblem/.test(n) && !em) em = [].concat(q.material)[0].map; });
  const tribe = can(660, 480, (g, w, h) => { g.fillStyle = '#b3141a'; g.fillRect(0, 0, w, h); g.fillStyle = '#141213'; g.fillRect(0, 0, w, 70); g.fillRect(0, h - 70, w, 70); if (em && em.image) { try { const s = 300; g.save(); g.translate(w / 2, h / 2); if (em.flipY === false) g.scale(1, 1); g.drawImage(em.image, -s / 2, -s / 2, s, s); g.restore(); } catch (e) { } } });
  const poleG = []; for (const [x, z] of [[-1.5, 32.5], [.7, 32.5]]) { poleG.push(cyl(.055, 7.2, '#d9dbdc', x, 3.6, z, .035), tint(new THREE.SphereGeometry(.075, 12, 8).translate(x, 7.24, z), '#c9a227'), cyl(.16, .14, '#8f8b84', x, .07, z)); }
  add(mergeGeometries(poleG.map(g => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; })), std({ vertexColors: true, roughness: .35, metalness: .3 }, { noGao: true, key: 'prop' }));
  flag(1.75, 1.25, israel, -1.46, 7.05, 32.5, -.35); flag(1.75, 1.25, tribe, .74, 7.05, 32.5, -.35);
  { const bx = new THREE.Box3(); let has = 0; root.traverse(q => { if (q.isMesh && /^flag_/.test([].concat(q.material)[0].name)) { bx.expandByObject(q); q.visible = false; has = 1; } });      // the school's flag: same place and size, now cloth
    if (has) { const s = bx.getSize(V()), L = Math.max(s.x, s.z); flag(L, s.y, israel, s.x > s.z ? bx.min.x : bx.min.x, bx.max.y, s.x > s.z ? (bx.min.z + bx.max.z) / 2 : bx.min.z, s.x > s.z ? 0 : -Math.PI / 2); } }
  { const Q = [], C = [], Nn = [], Uv = []; const red = new THREE.Color('#c0181c'), blk = new THREE.Color('#161415'), wh = new THREE.Color('#e9e6df');            // pennants over the plaza
    for (const [a, b] of [[V(-20.85, 4.25, 4.5), V(-12.7, 2.95, 7.2)], [V(-20.85, 4.25, 18.2), V(-12.7, 2.95, 15.6)], [V(-20.85, 4.25, 18.4), V(-12.7, 2.95, 22.6)]]) { const n = 26, f = t => { const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * .55; return p; };
      for (let i = 0; i < n; i++) { const p = f((i + .1) / n), q = f((i + .9) / n), m = p.clone().add(q).multiplyScalar(.5); m.y -= .34; const c = [red, blk, wh][i % 3]; for (const [w, k] of [[p, 0], [q, 0], [m, 1]]) { Q.push(w.x, w.y, w.z); C.push(c.r, c.g, c.b); Nn.push(0, .3, 1); Uv.push(i / n, k); } }
      for (let i = 0; i < 40; i++) { const p = f(i / 40), q = f((i + 1) / 40); for (const [w, d] of [[p, 0], [q, 0], [q, .012], [p, 0], [q, .012], [p, .012]]) { Q.push(w.x, w.y + d, w.z); C.push(.6, .58, .52); Nn.push(0, .3, 1); Uv.push(0, 0); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
    add(g, std({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }, { noGao: true, key: 'pen', vs: sh => { sh.uniforms.rTime = U.rTime; sh.vertexShader = 'uniform float rTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; { float p_ = position.x * 2.1 + position.z * 1.3; transformed.z += uv.y * (.10 * sin(rTime * 3.1 + p_) + .05 * sin(rTime * 5.7 + p_ * 2.)); transformed.y += uv.y * .02 * sin(rTime * 4.3 + p_); }'); } })); }

  const T = { setTime, get mode() { return mode; }, onmode: null, next() { setTime(ORDER[(ORDER.indexOf(mode) + 1) % 3]); }, sound: makeSound(camera), tour: null,
    update(dt) { if (k < 1) { k = Math.min(1, k + dt / 2.6); put(k * k * (3 - 2 * k)); } SKY.tm.value += dt; if (glow.visible) glow.material.uniforms.h.value = renderer.domElement.height / Math.tan(camera.fov * Math.PI / 360) * .5; T.sound.update(dt, cur); if (T.tour) T.tour.update(dt); } };
  return T;
}

// ================= sound: made here, no recordings =================
function makeSound(camera) {
  let ac = null, on = false, out, N = {}, tb = 1, tc = 0, to = 3, th = 0; const cars = [];
  const noise = (sec, k) => { const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0); let l = 0, p = [0, 0, 0]; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (k === 2) { l = (l + .02 * w) / 1.02; d[i] = l * 3.4; } else { p[0] = .99765 * p[0] + w * .099; p[1] = .963 * p[1] + w * .2965; p[2] = .57 * p[2] + w * 1.0527; d[i] = (p[0] + p[1] + p[2] + w * .1848) * .16; } } const f = Math.floor(ac.sampleRate * .4); for (let i = 0; i < f; i++) { const t = i / f; d[i] = d[i] * t + d[d.length - f + i] * (1 - t); } return b; };
  const src = (buf, type, f, q, to_ = out) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopEnd = buf.duration - .4; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); g.gain.value = 0; const p = ac.createStereoPanner(); s.connect(b).connect(g).connect(p).connect(to_); s.start(0, Math.random() * 2); return { b, g: g.gain, p: p.pan }; };
  function start() {
    ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = 0; const cp = ac.createDynamicsCompressor(); out.connect(cp).connect(ac.destination); const pk = noise(6, 1), br = noise(7, 2);
    N.wet = ac.createConvolver(); { const n = ac.sampleRate * 1.6, b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 900 ? i / 900 : 1); } N.wet.buffer = b; } N.wg = ac.createGain(); N.wg.gain.value = .5; N.wet.connect(N.wg).connect(out);
    N.wind = src(pk, 'bandpass', 320, .5); N.leaf = src(pk, 'highpass', 2600, .3); N.road = src(br, 'lowpass', 260, .4); N.road2 = src(pk, 'bandpass', 780, .5); N.air = src(pk, 'bandpass', 520, .6);
    for (let i = 0; i < 3; i++) cars.push({ lo: src(br, 'lowpass', 300, .6), hi: src(pk, 'bandpass', 1100, .5) });
  }
  const ping = (f0, f1, t0, d, vol, pan, type = 'sine', vib = 0) => { const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(), t = ac.currentTime + t0; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 28 + Math.random() * 12; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + d * .22); g.gain.exponentialRampToValueAtTime(Math.max(1e-4, vol * .02), t + d); p.pan.value = pan; o.connect(g).connect(p); p.connect(out); p.connect(N.wet); o.start(t); o.stop(t + d + .02); };
  const R = (a, b) => a + Math.random() * (b - a);
  function bird(v) { const pan = R(-.9, .9), far = R(.25, 1), k = v * far, w = Math.random();
    if (w < .42) { const n = 2 + Math.floor(R(0, 5)), f = R(3100, 4300); for (let i = 0; i < n; i++) ping(f * R(.95, 1.25), f * R(.72, .95), i * R(.13, .22), R(.05, .09), .05 * k, pan); }                       // sparrow
    else if (w < .74) { const f = R(1750, 2250), S = [[1, 1.18], [1.22, .98], [1.05, 1.32], [1.30, 1.02], [.96, .86]]; let t = 0; for (let i = 0, n = 3 + Math.floor(R(0, 3)); i < n; i++) { const d = R(.09, .15); ping(f * S[i % 5][0], f * S[i % 5][1], t, d, .050 * k, pan, 'sine', 20); t += d + R(.03, .07); } }      // bulbul
    else if (w < .90) { const f = R(560, 640); [[0, .10], [.17, .14], [.38, .22], [.68, .16], [.9, .14]].forEach(([t, d], i) => ping(f * (i === 2 ? 1.1 : 1), f * .93, t, d, .075 * k, pan)); }               // laughing dove
    else { const f = R(5200, 6400); for (let i = 0; i < 9; i++) ping(f, f * .8, i * .055, .035, .022 * k, pan); } }                                                                                    // sunbird
  const S = { get on() { return on; }, set(v) { on = v; if (v && !ac) { try { start(); } catch (e) { on = false; return; } } if (ac) { if (v) ac.resume(); out.gain.setTargetAtTime(v ? .9 : 0, ac.currentTime, .35); if (!v) setTimeout(() => { if (!on) ac.suspend(); }, 1600); } },
    update(dt, cur) { if (!on || !ac || ac.state !== 'running') return; const n = cur.ngt, p = camera.position; th += dt; tb -= dt; tc -= dt; to -= dt;
      if (tb < 0) { tb = n > .5 ? 99 : R(.5, 3.2) * (1 + cur.eve * .2); if (n < .5) bird(p.y > 40 ? .5 : 1); else tb = 1; }
      if (n > .4 || cur.eve > .6) { if (tc < 0) { tc = R(.45, .9); const f = 4150 + Math.floor(Math.random() * 3) * 330, pan = [-.7, .1, .8][Math.floor(Math.random() * 3)], v = .010 * (n > .4 ? 1 : .5) * (p.y > 30 ? .4 : 1); for (let i = 0; i < 4; i++) ping(f, f * .995, i * .058, .042, v, pan, 'triangle'); }
        if (n > .6 && to < 0) { to = R(2.9, 3.4); ping(1290, 1235, 0, .24, .020, .55); if (Math.random() < .12) to = R(12, 25); } }                              // crickets, and far away a scops owl
      if (th < .12) return; th = 0; const t = ac.currentTime, set = (a, v, c = .4) => a.setTargetAtTime(v, t, c), w = .5 + .5 * Math.sin(t * .23) * Math.sin(t * .071 + 1), high = Math.min(1, Math.max(0, p.y - 3) / 60);
      set(N.wind.g, .035 + .05 * w + high * .16); set(N.wind.b.frequency, 240 + 260 * w); set(N.leaf.g, (.006 + .016 * w) * (1 - high * .7)); const dm = Math.max(12, Math.abs(p.z - 105 + (p.x + 20) * .12)), rv = Math.min(1, 34 / dm) * (n > .5 ? .55 : 1); set(N.road.g, .06 + .34 * rv); set(N.road2.g, .004 + .035 * rv);
      const mv = window.__move || 0; set(N.air.g, Math.min(.22, mv * .012), .15); set(N.air.b.frequency, 380 + mv * 40, .2);
      const T = window.__traffic, L = []; if (T) for (const c of T.cars) { if (!c.moving || c.hidden) continue; const d = Math.hypot(c.x - p.x, -c.y - p.z, p.y); if (d < 45) L.push([d, c]); } L.sort((a, b) => a[0] - b[0]);
      const e = camera.matrixWorld.elements; cars.forEach((q, i) => { const c = L[i]; if (!c) { set(q.lo.g, 0, .3); set(q.hi.g, 0, .3); return; } const [d, o] = c, g = Math.min(1, 5 / d) * Math.max(0, 1 - d / 45), pan = Math.max(-1, Math.min(1, ((o.x - p.x) * e[0] + (-o.y - p.z) * e[2]) / d * .9)); set(q.lo.g, g * (.18 + o.v * .035), .12); set(q.lo.b.frequency, 160 + o.v * 26, .12); set(q.hi.g, g * o.v * .012, .12); set(q.lo.p, pan, .1); set(q.hi.p, pan, .1); }); } };
  return S;
}

// ================= guided tour =================
export function makeTour({ camera, orbit, stops, el, onEnd }) {
  let i = -1, t = 0, a = null, b = null, play = true, look = V(0, 0, 0), wait = 0; const P = V(0, 0, 0), L = V(0, 0, 0), q = s => document.getElementById(s);
  const ease = x => x * x * x * (x * (6 * x - 15) + 10), HOLD = 5.5;
  function go(n) { if (n < 0) n = 0; if (n >= stops.length) return stop(); i = n; const s = stops[i]; a = { p: camera.position.clone(), l: look.clone() }; b = { p: V(...s.cam), l: V(...s.look), via: s.via }; const D = a.p.distanceTo(b.p); a.d = Math.min(4.6, 1.5 + D * .055); a.up = s.over ?? (D > 14 ? Math.min(16, 5 + D * .22) : 0); t = 0; wait = 0; q('tT').textContent = s.title; q('tX').textContent = s.text; q('tN').textContent = (i + 1) + ' / ' + stops.length; q('tPrev').disabled = i === 0; q('tNext').textContent = i === stops.length - 1 ? 'סיום' : 'הבא'; }
  function start() { look.copy(orbit.target); orbit.enabled = false; el.style.display = 'block'; document.body.classList.add('touring'); play = true; q('tPlay').textContent = '⏸ השהה'; go(0); }
  function stop() { if (i < 0) return; i = -1; el.style.display = 'none'; document.body.classList.remove('touring'); onEnd(); }
  q('tNext').onclick = () => go(i + 1); q('tPrev').onclick = () => go(i - 1); q('tEnd').onclick = () => stop(); q('tPlay').onclick = () => { play = !play; q('tPlay').textContent = play ? '⏸ השהה' : '▶ המשך'; };
  return { start, stop, get on() { return i >= 0; }, get i() { return i; }, go, update(dt) { if (i < 0) return; t += dt; const k = Math.min(1, t / a.d), e = ease(k); P.lerpVectors(a.p, b.p, e); P.y += Math.sin(Math.PI * e) * a.up; L.lerpVectors(a.l, b.l, ease(Math.min(1, k * 1.05)));
    if (k >= 1) { const s = stops[i], w = t - a.d; const d = V(...(s.drift || [0, 0, 0])); P.addScaledVector(d, (1 - Math.exp(-w * .26)) * 1); if (play && (wait += dt) > (s.hold || HOLD)) { if (i < stops.length - 1) go(i + 1); else { play = false; q('tPlay').textContent = '▶ המשך'; } } }
    look.copy(L); camera.position.copy(P); camera.lookAt(L); } };
}
