// Traffic for the tribe model (user 2026-12-18: real cars that drive, smooth, very high level).
// Every car type is a few InstancedMeshes (paint / details / far LOD) + one shared wheel mesh -> ~20 draw calls for ~1200 cars.
// Driving: lane graph from OpenStreetMap (traffic.json), Intelligent Driver Model (keeps distance, brakes, slows for turns),
// yields at merges and at the roundabout, leaves / enters the world at the fog edge.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { patchShader } from './realism.js';
// v7 (2026-12-23): new bodies for every built type (hq/cars_hq.glb): real proportions, glass, panel lines, lamps, grilles, alloy wheels; cars now stand in the shade of trees and buildings

const TYPES = ['sedan', 'hatch', 'suv', 'van', 'bus', 'truck', 'sport'];
// v4 (2026-12-20): brand badges + Israeli plates (canvas atlas, 2 instanced quads meshes), per-driver behaviour, suspension springs, the red Ferrari every 3 minutes
const BR = ['toyota', 'hyundai', 'kia', 'skoda', 'mazda', 'vw', 'suzuki', 'mitsubishi', 'mercedes', 'ford', 'chevrolet', 'volvo', 'seat', 'isuzu', 'man', 'renault', 'nissan', 'bmw', 'byd', 'mg', 'ferrari'];
const BRAND_MIX = {      // roughly what drives on Israeli roads
  sedan: { toyota: 22, hyundai: 15, kia: 12, skoda: 12, mazda: 8, mitsubishi: 5, bmw: 4, mercedes: 4, chevrolet: 3, nissan: 5, renault: 3, seat: 2, vw: 3, byd: 3 },
  hatch: { kia: 16, hyundai: 15, toyota: 14, suzuki: 12, seat: 6, vw: 6, renault: 6, mazda: 5, skoda: 6, mg: 5, byd: 4, nissan: 3 },
  suv: { toyota: 15, hyundai: 14, kia: 13, mitsubishi: 8, skoda: 6, mazda: 6, nissan: 6, byd: 8, mg: 6, bmw: 4, mercedes: 4, vw: 4, suzuki: 4 },
  van: { mercedes: 25, ford: 20, vw: 15, renault: 12, toyota: 12, hyundai: 12 },
  truck: { volvo: 30, mercedes: 30, isuzu: 25, man: 15 }, bus: { mercedes: 30, volvo: 35, man: 20, byd: 15 }, sport: { ferrari: 1 } };
const pickBrand = t => { const m = BRAND_MIX[t]; let r = Math.random() * Object.values(m).reduce((a, b) => a + b, 0); for (const k in m) if ((r -= m[k]) <= 0) return BR.indexOf(k); return BR.indexOf(Object.keys(m)[0]); };
const NPLATE = 44;
function makeAtlas() {          // 1024 x 1024: 3 rows of 128 px badges, then 44 Israeli plates (256 x 56)
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d');
  const chrome = (y0, y1) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#fbfcfd'); gr.addColorStop(.45, '#b4b9be'); gr.addColorStop(.55, '#8d9398'); gr.addColorStop(1, '#eef0f2'); return gr; };
  const ell = (x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2); };
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
  const text = (t, px, font = 'Arial', st = 'bold', y = 0) => { g.font = `${st} ${px}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, y); };
  const D = {
    toyota() { g.strokeStyle = chrome(-40, 40); g.lineWidth = 8; ell(0, 0, 54, 36); g.stroke(); ell(0, -13, 34, 15); g.stroke(); ell(0, 3, 13, 31); g.stroke(); },
    hyundai() { g.strokeStyle = chrome(-40, 40); g.lineWidth = 7; ell(0, 0, 57, 36, 0); g.stroke(); g.lineWidth = 11; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-31, 22); g.lineTo(-13, -22); g.moveTo(13, 22); g.lineTo(31, -22); g.moveTo(-24, 4); g.quadraticCurveTo(0, -12, 24, -4); g.stroke(); },
    kia() { g.fillStyle = chrome(-30, 30); g.save(); g.transform(1, 0, -.25, 1, 0, 0); text('KIA', 66, 'Arial Black, Arial', '900'); g.restore(); },
    skoda() { g.fillStyle = '#16191c'; ell(0, 0, 54, 54); g.fill(); g.strokeStyle = chrome(-54, 54); g.lineWidth = 8; g.stroke();
      g.fillStyle = '#4ba82e'; poly([[-30, 8], [-6, -26], [6, -18], [-6, -4], [34, -4], [20, 14], [-4, 14], [-14, 28]]); g.fill(); },
    mazda() { g.strokeStyle = chrome(-44, 44); g.lineWidth = 7; ell(0, 0, 56, 44); g.stroke(); g.lineWidth = 8; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-42, -8); g.quadraticCurveTo(-16, -6, 0, 26); g.quadraticCurveTo(16, -6, 42, -8); g.moveTo(-16, -4); g.quadraticCurveTo(0, -30, 16, -4); g.stroke(); },
    vw() { g.fillStyle = '#163a6e'; ell(0, 0, 54, 54); g.fill(); g.strokeStyle = chrome(-54, 54); g.lineWidth = 9; g.stroke(); g.save(); ell(0, 0, 50, 50); g.clip();
      g.lineWidth = 8; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(-28, -40); g.lineTo(0, 6); g.lineTo(28, -40); g.moveTo(-46, -8); g.lineTo(-22, 40); g.lineTo(0, 2); g.lineTo(22, 40); g.lineTo(46, -8); g.stroke(); g.restore(); },
    suzuki() { g.fillStyle = chrome(-48, 48); poly([[34, -48], [-28, -14], [6, 4], [-34, 26], [-34, 48], [28, 14], [-6, -4], [34, -26]]); g.fill(); },
    mitsubishi() { g.fillStyle = chrome(-50, 50); const dia = a => { const c = Math.cos(a), s = Math.sin(a), p = (u, v) => [u * c - v * s, u * s + v * c];
        poly([p(0, 0), p(23, -13), p(46, 0), p(23, 13)]); g.fill(); }; [-Math.PI / 2, Math.PI / 6, 5 * Math.PI / 6].forEach(dia); },
    mercedes() { g.strokeStyle = chrome(-52, 52); g.lineWidth = 6; ell(0, 0, 52, 52); g.stroke(); g.fillStyle = chrome(-48, 48);
      const P = []; for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + k * Math.PI / 3, r = k % 2 ? 7 : 49; P.push([r * Math.cos(a), r * Math.sin(a)]); } poly(P); g.fill(); },
    ford() { g.fillStyle = '#1b3f8f'; ell(0, 0, 58, 30); g.fill(); g.strokeStyle = chrome(-30, 30); g.lineWidth = 5; g.stroke(); g.fillStyle = '#fff'; text('Ford', 40, 'Georgia, serif', 'italic bold', 2); },
    chevrolet() { g.fillStyle = '#d9b23c'; g.strokeStyle = chrome(-30, 30); g.lineWidth = 4;
      poly([[-58, -11], [-20, -11], [-14, -27], [16, -27], [12, -11], [58, -11], [50, 11], [16, 11], [10, 27], [-20, 27], [-14, 11], [-58, 11]]); g.fill(); g.stroke(); },
    volvo() { g.strokeStyle = chrome(-48, 48); g.lineWidth = 9; ell(-4, 4, 42, 42); g.stroke(); g.lineWidth = 7; g.beginPath(); g.moveTo(24, -24); g.lineTo(46, -46); g.stroke();
      g.fillStyle = chrome(-56, -30); poly([[56, -56], [30, -52], [52, -30]]); g.fill(); g.fillStyle = chrome(-10, 14); g.save(); g.translate(-4, 4); text('VOLVO', 21); g.restore(); },
    seat() { g.fillStyle = chrome(-48, 48); poly([[30, -42], [-30, -42], [-38, -6], [14, -6], [10, 6], [-36, 6], [-30, 42], [30, 42], [38, 6], [-14, 6], [-10, -6], [36, -6]]); g.fill(); },
    isuzu() { g.fillStyle = '#d3112a'; text('ISUZU', 34, 'Arial Black, Arial', '900'); },
    man() { g.fillStyle = chrome(-26, 26); text('MAN', 50, 'Arial Black, Arial', '900'); },
    renault() { g.strokeStyle = chrome(-52, 52); g.lineWidth = 8; g.lineJoin = 'miter'; poly([[0, -52], [34, 0], [0, 52], [-34, 0]]); g.stroke(); poly([[0, -30], [19, 0], [0, 30], [-19, 0]]); g.stroke(); },
    nissan() { g.strokeStyle = chrome(-48, 48); g.lineWidth = 6; ell(0, 0, 46, 46); g.stroke(); g.fillStyle = '#1a1c1f'; g.fillRect(-60, -13, 120, 26); g.lineWidth = 3; g.strokeRect(-60, -13, 120, 26);
      g.fillStyle = chrome(-10, 10); text('NISSAN', 19); },
    bmw() { g.fillStyle = '#111'; ell(0, 0, 56, 56); g.fill(); g.strokeStyle = chrome(-56, 56); g.lineWidth = 4; g.stroke();
      for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#f4f4f4' : '#1c69d4'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 34, -Math.PI / 2 + k * Math.PI / 2, k * Math.PI / 2); g.closePath(); g.fill(); }
      g.fillStyle = '#e8e8e8'; g.font = 'bold 15px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; [['B', -.62], ['M', 0], ['W', .62]].forEach(([l, a]) => { g.save(); g.rotate(a); g.fillText(l, 0, -45); g.restore(); }); },
    byd() { g.strokeStyle = chrome(-30, 30); g.lineWidth = 5; ell(0, 0, 58, 30); g.stroke(); g.fillStyle = chrome(-22, 22); text('BYD', 44, 'Arial Black, Arial', '900', 2); },
    mg() { g.fillStyle = '#a3141c'; const P = []; for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; P.push([52 * Math.cos(a), 52 * Math.sin(a)]); } poly(P); g.fill();
      g.strokeStyle = chrome(-52, 52); g.lineWidth = 6; g.stroke(); g.fillStyle = chrome(-24, 24); text('MG', 48, 'Arial Black, Arial', '900', 2); },
    ferrari() {    // yellow shield, green-white-red band on top, black prancing horse
      poly([[-40, -54], [40, -54], [40, 18], [0, 56], [-40, 18]]); g.fillStyle = '#f6c800'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#2a2a2a'; g.stroke();
      [['#00923f', -40], ['#ffffff', -13.3], ['#d6001c', 13.3]].forEach(([c, x]) => { g.fillStyle = c; g.fillRect(x, -54, 26.7, 9); });
      g.fillStyle = g.strokeStyle = '#111'; g.lineCap = 'round'; g.lineJoin = 'round';
      ell(3, 6, 17, 8, -.6); g.fill(); g.lineWidth = 8; g.beginPath(); g.moveTo(-7, -2); g.lineTo(-14, -24); g.stroke(); ell(-19, -27, 8, 4.5, .5); g.fill();
      g.lineWidth = 4; g.beginPath(); g.moveTo(-8, -1); g.lineTo(-22, -8); g.lineTo(-27, -1); g.moveTo(-4, 3); g.lineTo(-19, 4); g.lineTo(-22, 11);
      g.moveTo(10, 12); g.lineTo(6, 26); g.lineTo(10, 38); g.moveTo(16, 9); g.lineTo(19, 26); g.lineTo(15, 38); g.stroke();
      g.lineWidth = 4; g.beginPath(); g.moveTo(17, 1); g.quadraticCurveTo(32, -10, 26, -30); g.stroke(); },
  };
  BR.forEach((b, i) => { g.save(); g.translate((i % 8) * 128 + 64, Math.floor(i / 8) * 128 + 64); D[b](); g.restore(); });
  for (let p = 0; p < NPLATE; p++) {
    const x = (p % 4) * 256, y = 384 + Math.floor(p / 4) * 58;
    g.save(); g.translate(x + 2, y + 2); const w = 252, h = 52;
    g.fillStyle = '#111'; g.beginPath(); g.roundRect(0, 0, w, h, 6); g.fill();
    g.fillStyle = '#f7c600'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 5); g.fill();
    g.fillStyle = '#0038a8'; g.beginPath(); g.roundRect(2, 2, 30, h - 4, [5, 0, 0, 5]); g.fill();
    g.fillStyle = '#fff'; g.fillRect(8, 8, 18, 13); g.fillStyle = '#0038a8'; g.fillRect(8, 10, 18, 2); g.fillRect(8, 17, 18, 2);
    g.fillStyle = '#fff'; g.font = 'bold 13px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('IL', 17, 36);
    const d = n => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
    const num = Math.random() < .7 ? `${d(3)}-${d(2)}-${d(3)}` : `${d(2)}-${d(3)}-${d(2)}`;
    g.fillStyle = '#111'; g.font = 'bold 42px Arial'; g.save(); g.translate(142, h / 2 + 2); g.scale(.82, 1); g.fillText(num, 0, 0); g.restore();
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; return t;
}
const badgeUV = i => [(i % 8) * 128 / 1024, 1 - (Math.floor(i / 8) * 128 + 128) / 1024, 128 / 1024, 128 / 1024];
const plateUV = p => [(p % 4) * 256 / 1024, 1 - (384 + Math.floor(p / 4) * 58 + 56) / 1024, 256 / 1024, 56 / 1024];
// real-world-ish paint mix on Israeli roads (sRGB)
const PAINT = [['#f2f2ef', 30], ['#b9bcbf', 16], ['#7d8186', 14], ['#2b2d31', 7], ['#121315', 9], ['#1f3557', 5], ['#3d5f8a', 3], ['#8e1d1f', 5],
  ['#c7b896', 3], ['#5a6b5a', 2], ['#6b4d36', 2], ['#d9d4c7', 4]];
const pickPaint = (() => { const tot = PAINT.reduce((a, p) => a + p[1], 0); return () => { let r = Math.random() * tot; for (const [c, w] of PAINT) { if ((r -= w) <= 0) return c; } return PAINT[0][0]; }; })();
// v6 (2026-12-20): real downloaded models (cars/real_build.py) take over part of the sedans / SUVs; the built bodies stay for the rest
const REAL = { elantra: 'sedan', ct5: 'sedan', phideon: 'sedan', fortuner: 'suv', lancia: 'sedan' };
const REAL_W = { sedan: [['elantra', .22], ['ct5', .12], ['phideon', .16], ['lancia', .025]], suv: [['fortuner', .55]] };
// v8 (2026-12-23): real car models on every road and parking spot (hq/cars_real.glb): Ford Mondeo / Fusion, BMW 3, Lincoln MKZ, Audi, Nissan Leaf, Lexus RX, Nissan Patrol, Ford F-150, a lorry and a city bus (sources and licences: hq/README.txt)
const RCLASS = { sedan: [['mondeo', .32], ['fusion', .24], ['bmw', .18], ['audi', .15], ['mkz', .11]], hatch: [['leaf', .55], ['mondeo', .15], ['audi', .15], ['bmw', .15]], suv: [['lexus', .55], ['patrol', .27], ['f150', .18]], truck: [['lorry', 1]], bus: [['citybus', 1]], van: [['f150', .35]] };
const DRACO = window.__dracoPath || 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';
let rOK = {}; const baseOf = {}; for (const c in RCLASS) for (const [k] of RCLASS[c]) if (!baseOf[k]) baseOf[k] = c;
let realOK = {};
const variant = t => { const w = REAL_W[t]; let r = Math.random(); if (w) for (const [k, p] of w) { if (realOK[k] && (r -= p) < 0) return k; } r = Math.random(); for (const [k, p] of RCLASS[t] || []) { if (rOK[k] && (r -= p) < 0) return k; } return t; };
const pickType0 = cls => { const r = Math.random(); if (cls === 0) return r < .5 ? 'sedan' : r < .68 ? 'hatch' : r < .8 ? 'suv' : r < .89 ? 'van' : r < .95 ? 'truck' : 'bus';
  return r < .48 ? 'sedan' : r < .74 ? 'hatch' : r < .9 ? 'suv' : r < .97 ? 'van' : r < .99 ? 'truck' : 'bus'; };
const pickType = cls => variant(pickType0(cls));

// v6: shadows = false by default: the viewer now draws the sun's shadow map ONCE (the tribe doesn't move); cars get their own moving sun shadow below (sunSh)
export async function initCars({ scene, camera, renderer, base = './', near = 150, maxDist = 680, shadows = false, touch = false }) {
  const [gltf, T, INFO] = await Promise.all([
    new Promise((res, rej) => new GLTFLoader().load(base + 'cars.glb', res, undefined, rej)),
    fetch(base + 'traffic.json').then(r => r.json()),
    fetch(base + 'cars_info.json').then(r => r.json())]);
  const G = {}; gltf.scene.traverse(o => { if (o.isMesh) G[o.name] = o.geometry; });
  // v5: the Ferrari is the real F40 model the user downloaded (f40.glb, 57k tris), replacing the built 'sport' body; falls back to it if missing
  try {
    const [fg, fi] = await Promise.all([new Promise((res, rej) => new GLTFLoader().load(base + 'f40.glb', res, undefined, rej)), fetch(base + 'f40_info.json').then(r => r.json())]);
    fg.scene.traverse(o => { if (o.isMesh) G[o.name] = o.geometry; }); INFO.sport = fi; INFO.sport.f40 = true;
  } catch (e) { console.warn('f40', e); }
  if (/[?&]realdir/.test(location.search)) await   /* 2026-12-27: there is no real/ folder in this build (the cars come from hq/cars_real), so don't ask for it */ Promise.all(Object.keys(REAL).map(async k => {
    try {
      const [rg, ri] = await Promise.all([new Promise((res, rej) => new GLTFLoader().load(base + 'real/' + k + '.glb', res, undefined, rej)), fetch(base + 'real/' + k + '.json').then(r => r.json())]);
      rg.scene.traverse(o => { if (o.isMesh) G[o.name] = o.geometry; }); INFO[k] = ri; realOK[k] = true; if (!TYPES.includes(k)) TYPES.push(k);
    } catch (e) { console.warn('real car', k, e); }
  }));
  const HQ = {};
  try {
    const [hg, hi] = await Promise.all([new Promise((res, rej) => new GLTFLoader().load(base + 'hq/cars_hq.glb', res, undefined, rej)), fetch(base + 'hq/cars_hq.json').then(r => r.json())]);
    const tl = new THREE.TextureLoader(), T_ = {}; await Promise.all(Object.keys(hi).map(async k => { const t = await tl.loadAsync(base + 'hq/car_' + k + '.webp'); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; T_[k] = t; }));
    hg.scene.traverse(o => { if (o.isMesh) G[o.name] = o.geometry; }); for (const k in hi) { INFO[k] = hi[k]; HQ[k] = T_[k]; }
  } catch (e) { console.warn('hq cars', e); }
  try {
    const dr = new DRACOLoader(); dr.setDecoderPath(DRACO); const gl = new GLTFLoader(); gl.setDRACOLoader(dr);
    const [rg, ri] = await Promise.all([new Promise((res, rej) => gl.load(base + 'hq/cars_real.glb', res, undefined, rej)), fetch(base + 'hq/cars_real.json').then(r => r.json())]);
    const tl = new THREE.TextureLoader(), T_ = {}; await Promise.all(Object.keys(ri).filter(k => ri[k].tex).map(async k => { const t = await tl.loadAsync(base + 'hq/real_' + k + '.webp'); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; T_[k] = t; }));
    rg.scene.traverse(o => { if (o.isMesh) G[o.name] = o.geometry; }); for (const k in ri) { INFO[k] = ri[k]; rOK[k] = T_[k] || true; if (!TYPES.includes(k)) TYPES.push(k); } dr.dispose();
  } catch (e) { console.warn('real cars', e); }
  if (touch) near = 90;
  const nearHQ = touch ? 16 : 32; const nearR = touch ? 32 : 55;        // full real-model detail only this close; beyond, the 2k-triangle version

  // ---------- materials ----------
  // v3 (2026-12-20): real car paint = coloured base under a clear coat (not metal: white cars stay white), reflective tinted glass, lamps lit per car
  const lit = (m, extraF, key = '') => { const old = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { patchShader(sh, { noGao: true, extraF, bounce: .9 }); }; m.customProgramCacheKey = () => 'carlit' + key; return m; };   // sky light, bounced light and tree / building shadows
  const paintM = lit(new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: .28, roughness: .32, clearcoat: 1, clearcoatRoughness: .04 }));
  const paintHQ = {}; for (const k in rOK) if (rOK[k] !== true) HQ[k] = rOK[k];
  for (const k in HQ) paintHQ[k] = lit(new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: HQ[k], vertexColors: true, metalness: .28, roughness: .32, clearcoat: 1, clearcoatRoughness: .04 }),
    f => f.replace('#include <map_fragment>', 'vec4 ov_ = texture2D(map, vMapUv);').replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb * vColor.rgb, ov_.rgb * min(1., .45 + .55 * vAo_), ov_.a);').replace('#include <common>', '#include <common>\nvarying float vAo_;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1. - ov_.a);'), 'P');
  for (const k in paintHQ) paintHQ[k].userData.hq = 1;
  for (const k in paintHQ) { const m = paintHQ[k], f0 = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { f0(sh, r); sh.vertexShader = 'varying float vAo_;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vAo_ = color.r;'); }; }
  const glassM = lit(new THREE.MeshPhysicalMaterial({ color: '#0d1216', metalness: 0, roughness: .04, envMapIntensity: 2.0, specularIntensity: 1, ior: 1.52 }));
  const lampM = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide });
  lampM.onBeforeCompile = sh => {      // instance colour = (brake, right indicator, left indicator); red lamp faces brake, amber ones blink by side (local +z = right)
    const body = `float on_ = color.g < .2 ? instanceColor.r : (position.z > 0.0 ? instanceColor.g : instanceColor.b); vec3 lc_ = color.rgb * mix(.4, 2.6, on_);`;
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `
#if defined( USE_COLOR_ALPHA )
  { ${body} vColor = vec4(lc_, 1.0); }
#elif defined( USE_COLOR )
  { ${body} vColor = lc_; }
#endif`);
  };
  // real models without a texture: vertex colours carry the baked shade; the light versions keep 'is this paint?' in the colour's alpha
  const paintR = lit(new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, metalness: .28, roughness: .32, clearcoat: 1, clearcoatRoughness: .04, side: THREE.DoubleSide }), undefined, 'R'); paintR.userData.hq = 1;
  const liteR = lit(new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, metalness: .2, roughness: .3, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide }), undefined, 'L'); liteR.userData.hq = 1;
  { const f0 = liteR.onBeforeCompile; liteR.onBeforeCompile = (sh, r) => { f0(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `
#if defined( USE_COLOR_ALPHA )
  vColor = vec4(color.rgb, 1.);
  #ifdef USE_INSTANCING_COLOR
    vColor.rgb *= mix(vec3(1.), instanceColor.rgb, color.a);
  #endif
#elif defined( USE_COLOR )
  vColor = color;
#endif`); }; }
  const lampHQ = lampM.clone(); lampHQ.transparent = true; lampHQ.blending = THREE.AdditiveBlending; lampHQ.depthWrite = false; lampHQ.polygonOffset = true; lampHQ.polygonOffsetFactor = -2;   // drawn lamps: this skin only adds the light when it is on
  { const f0 = lampM.onBeforeCompile; lampHQ.onBeforeCompile = sh => { f0(sh); sh.vertexShader = sh.vertexShader.split('mix(.4, 2.6, on_)').join('mix(0.0, 1.5, on_)'); }; lampHQ.customProgramCacheKey = () => 'lampHQ'; }
  const detM = lit(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .25, roughness: .16, side: THREE.DoubleSide }));
  const wheelM = lit(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .35, roughness: .55, side: THREE.DoubleSide }));   // spoke side walls face both ways
  const farM = lit(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .35, roughness: .4, side: THREE.DoubleSide }));
  // soft contact shadow under every car (grounds them; real shadow map only covers the tribe)
  const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(.55, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const blobM = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const blobG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  // ---------- road graph ----------
  const E = T.edges.map((e, i) => {
    const n = e.p.length, xs = new Float32Array(n), ys = new Float32Array(n), cum = new Float32Array(n), vlim = new Float32Array(n);
    for (let k = 0; k < n; k++) { xs[k] = e.p[k][0]; ys[k] = e.p[k][1]; if (k) cum[k] = cum[k - 1] + Math.hypot(xs[k] - xs[k - 1], ys[k] - ys[k - 1]); }
    for (let k = 0; k < n; k++) {        // speed limit from the bend at every vertex (lateral accel ~2.6 m/s2)
      if (k === 0 || k === n - 1) { vlim[k] = 99; continue; }
      const a1 = Math.atan2(ys[k] - ys[k - 1], xs[k] - xs[k - 1]), a2 = Math.atan2(ys[k + 1] - ys[k], xs[k + 1] - xs[k]);
      let d = Math.abs(a2 - a1); if (d > Math.PI) d = 2 * Math.PI - d;
      const R = Math.min(cum[k] - cum[k - 1], cum[k + 1] - cum[k]) / Math.max(d, 1e-3); vlim[k] = Math.max(4, Math.sqrt(2.6 * R));
    }
    return { i, a: e.a, b: e.b, v: e.v, c: e.c, k: e.k, n: e.n, xs, ys, cum, vlim, L: cum[n - 1], cars: [], entering: null };
  });
  const OUT = {}, IN = {};
  for (const e of E) { (OUT[e.a] = OUT[e.a] || []).push(e); (IN[e.b] = IN[e.b] || []).push(e); }
  const entries = E.filter(e => e.a[0] === 'B');
  function at(e, s, o) {              // position + heading on an edge at distance s
    const { xs, ys, cum } = e; let lo = 0, hi = cum.length - 1;
    if (s <= 0) lo = 0; else if (s >= e.L) lo = cum.length - 2; else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const L = cum[lo + 1] - cum[lo] || 1, t = Math.min(1, Math.max(0, (s - cum[lo]) / L));
    o.x = xs[lo] + (xs[lo + 1] - xs[lo]) * t; o.y = ys[lo] + (ys[lo + 1] - ys[lo]) * t; o.h = Math.atan2(ys[lo + 1] - ys[lo], xs[lo + 1] - xs[lo]); o.seg = lo; return o;
  }
  function chooseNext(e, car) {
    let c = OUT[e.b]; if (!c) return null;
    const rev = c.filter(x => x.b === e.a && x.k === e.k);
    let opts = c.filter(x => !(x.b === e.a));
    if (!opts.length) return rev[0] || c[0];                                                      // dead end: U-turn
    if (e.c === 0) {                                                                             // motorway: stay on it; only the right lane may take an exit (1 in 4)
      const mw = opts.filter(x => x.c === 0), ex = opts.filter(x => x.c === 1);
      if (mw.length && !(ex.length && car.lane >= e.n - 1 && Math.random() < .25)) opts = mw; else if (ex.length) opts = ex;
    } else if (e.c === 1) { const nn = opts.filter(x => x.c <= 1); if (nn.length) opts = nn; }
    if (e.c === 1 && opts.some(x => x.c === 0)) {                                                  // on-ramp joins the motorway: into its right lane
      const mw = opts.filter(x => x.c === 0); const nmax = Math.max(...mw.map(x => x.k)); return mw.find(x => x.k === nmax);
    }
    // lane continuity: prefer the lane with the same index (or the closest)
    if (e.c === 0 && opts.every(x => x.c === 0)) { let best = opts[0]; for (const x of opts) if (Math.abs(x.k - Math.min(car.lane, x.n - 1)) < Math.abs(best.k - Math.min(car.lane, best.n - 1))) best = x; return best; }
    const groups = {}; for (const x of opts) { const key = x.b + '|' + x.c; (groups[key] = groups[key] || []).push(x); }
    const keys = Object.keys(groups); let w = keys.map(k => { const g = groups[k][0]; return (g.c === e.c ? 1 : .55) * (g.c === 0 ? 1.5 : 1); });
    let r = Math.random() * w.reduce((a, b) => a + b, 0), gi = 0; for (; gi < keys.length - 1; gi++) if ((r -= w[gi]) <= 0) break;
    const g = groups[keys[gi]]; let best = g[0];
    for (const x of g) if (Math.abs(x.k - Math.min(car.lane, x.n - 1)) < Math.abs(best.k - Math.min(car.lane, best.n - 1))) best = x;
    return best;
  }
  const _p = {}, _q = {};
  function makeConn(car) {             // smooth cubic curve from the end of this lane to the start of the next
    const e = car.e, n = car.nx; at(e, e.L, _p); at(n, 0, _q);
    const d = Math.hypot(_q.x - _p.x, _q.y - _p.y), h = d < 1.5 ? d * .4 : Math.max(.6, d * .42);   // v6: lanes that meet at one point: no tiny back-and-forth loop (it spun cars round at every junction)
    const P = [_p.x, _p.y, _p.x + Math.cos(_p.h) * h, _p.y + Math.sin(_p.h) * h, _q.x - Math.cos(_q.h) * h, _q.y - Math.sin(_q.h) * h, _q.x, _q.y];
    let len = 0, px = P[0], py = P[1]; const tab = [0];
    for (let i = 1; i <= 12; i++) { const t = i / 12; bez(P, t, _p); len += Math.hypot(_p.x - px, _p.y - py); px = _p.x; py = _p.y; tab.push(len); }
    let sturn = _q.h - at(e, e.L, {}).h; if (sturn > Math.PI) sturn -= 2 * Math.PI; if (sturn < -Math.PI) sturn += 2 * Math.PI;   // + = left
    const turn = Math.abs(sturn);
    const vt = turn < .15 ? 99 : Math.max(3.2, Math.sqrt(2.4 * Math.max(1, len / turn)));
    return { P, len: Math.max(len, .05), tab, vt, sturn };
  }
  function bez(P, t, o) {
    const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    o.x = a * P[0] + b * P[2] + c * P[4] + d * P[6]; o.y = a * P[1] + b * P[3] + c * P[5] + d * P[7];
    const dx = 3 * u * u * (P[2] - P[0]) + 6 * u * t * (P[4] - P[2]) + 3 * t * t * (P[6] - P[4]), dy = 3 * u * u * (P[3] - P[1]) + 6 * u * t * (P[5] - P[3]) + 3 * t * t * (P[7] - P[5]);
    if (dx * dx + dy * dy > 1e-8) o.h = Math.atan2(dy, dx); return o;
  }
  function connAt(cn, s, o) { const tab = cn.tab; let i = 1; while (i < 12 && tab[i] < s) i++; const t = (i - 1 + Math.min(1, Math.max(0, (s - tab[i - 1]) / ((tab[i] - tab[i - 1]) || 1)))) / 12; return bez(cn.P, t, o); }

  // ---------- cars ----------
  const cars = [];
  function newCar(type, moving) {
    const I = INFO[type]; const c = { type, I, len: I.L, col: new THREE.Color(pickPaint()), moving, e: null, s: 0, v: 0, v0f: .86 + Math.random() * .24,
      nx: null, cn: null, lane: 0, x: 0, y: 0, h: 0, roll: 0, steer: 0, ph: 0,
      off: (Math.random() - .5) * .5, swA: .05 + Math.random() * .1, swF: .5 + Math.random() * .7, swP: Math.random() * 6.3, hs: null };
    if (['truck', 'bus'].includes(baseOf[type] || type)) c.v0f *= .82;
    if ((baseOf[type] || type) === 'bus') c.col.set('#eeeeea');
    // v4: every driver is a bit different (gentle / brisk), reacts with a short delay when the queue starts moving
    const heavy = ['truck', 'bus'].includes(baseOf[type] || type);
    c.a = heavy ? .75 + Math.random() * .35 : 1.1 + Math.random() * 1.0; c.b = 2.2 + Math.random() * 1.0; c.T = heavy ? 1.5 + Math.random() * .3 : 1.0 + Math.random() * .6;
    c.s0 = 2.0 + Math.random() * .8; c.react = .35 + Math.random() * .75; c.accS = 0; c.pitch = c.pv = c.rollA = c.rv = c.hz = c.hv = 0;
    c.brand = REAL[type] || rOK[type] ? 0 : pickBrand(type); c.plate = Math.floor(Math.random() * NPLATE);
    cars.push(c); return c;
  }
  function place(c, e, s) {
    c.e = e; c.s = s; c.lane = e.k; c.nx = c.route ? (c.route.shift() || null) : chooseNext(e, c); c.cn = null; c.v = Math.min(e.v * c.v0f, 8 + Math.random() * 10);
    e.cars.push(c); at(e, s, c);
  }
  // initial traffic: density by road class (motorway busy, streets calm)
  const DENS = [1 / 40, 1 / 110, 1 / 140, 1 / 90];     // streets are quiet in reality: about one car every 15-20 s past the tribe
  for (const e of E) {
    const n = Math.floor(e.L * DENS[e.c] * (touch ? .4 : 1) + Math.random());   // phones: fewer moving cars (the traffic sim was the heaviest part of a phone frame)
    for (let j = 0; j < n; j++) {
      let type = pickType(e.c); if ((['truck', 'bus'].includes(baseOf[type] || type)) && e.c === 0 && e.k < e.n - 1) type = variant('sedan');   // heavy vehicles stay in the right lane
      const c = newCar(type, true); place(c, e, (j + Math.random() * .6) / n * e.L);
    }
  }
  for (const [x, y, a] of T.parked) {        // parked cars along the streets (static)
    const r = Math.random(); let type = variant(r < .5 ? 'sedan' : r < .78 ? 'hatch' : r < .93 ? 'suv' : 'van'); if (rOK[type] && INFO[type].L > 5.05) type = 'mondeo';
    const c = newCar(type, false); c.x = x; c.y = y; c.h = a + (Math.random() < .5 ? Math.PI : 0);
  }
  // v8: some parking spots reach into the driving lane, so passing cars went through the parked ones: move those parked cars to the kerb (up to 1.25 m), and leave out the few that would still stand in the lane
  { const cell = new Map(), key = (x, y) => Math.round(x / 4) + ',' + Math.round(y / 4), t = {};
    for (const e of E) for (let q = 0; q <= e.L; q += .8) { at(e, Math.min(q, e.L), t); const k = key(t.x, t.y); if (!cell.has(k)) cell.set(k, []); cell.get(k).push([t.x, t.y]); }
    const st = { moved: 0, out: 0 };
    for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (c.moving) continue;
      const nx = -Math.sin(c.h), ny = Math.cos(c.h), hl = c.I.L / 2 + .3, need = c.I.W / 2 + 1.28; let lo = -99, hi = 99;   // lo / hi: how far the lanes on each side push this car
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const [x, y] of cell.get(key(c.x + a * 4, c.y + b * 4)) || []) {
        const dx = x - c.x, dy = y - c.y; if (Math.abs(dx * ny - dy * nx) > hl) continue; const l = dx * nx + dy * ny; if (l >= 0) hi = Math.min(hi, l - need); else lo = Math.max(lo, l + need); }
      const sh = lo > 0 ? lo : hi < 0 ? hi : 0; if (!sh) continue;
      if (Math.abs(sh) > 1.25 || (lo > 0 && hi < lo) || (hi < 0 && lo > hi)) { cars.splice(i, 1); st.out++; continue; }
      c.x += nx * sh; c.y += ny * sh; st.moved++; }
    window.__park = st; }
  // v4: the red Ferrari: hidden, every 3 minutes it drives along Refidim past the tribe gate, round the roundabout and away (direction alternates)
  const FER = newCar('sport', true); FER.col.set('#c20a10'); FER.special = true; FER.hidden = true;
  FER.a = 4.2; FER.b = 4.0; FER.T = .9; FER.s0 = 2.4; FER.react = .25; FER.v0f = 1.5;
  const byAB = (a, b) => E.find(e => e.a === a && e.b === b);
  const W_ = '(-303.98, -17.07)', E_ = '(146.54, -22.95)';
  // route = chain of nodes; works with the v2 roundabout (separate entry 'i' / exit 'o' nodes per arm) and the old one
  const chain = (...ns) => { const r = []; for (let i = 0; i + 1 < ns.length; i++) r.push(byAB(ns[i], ns[i + 1])); return r; };
  const FROUTES = [chain(W_, 'RA177i', 'RA-92o', 'RA-92i', 'RA4o', E_), chain(E_, 'RA4i', 'RA177o', W_)].filter(r => r.every(Boolean));
  if (!FROUTES.length) FROUTES.push(...[chain(W_, 'RA177', 'RA-92', 'RA4', E_), chain(E_, 'RA4', 'RA177', W_)].filter(r => r.every(Boolean)));
  let ferT = 30, ferDir = 0, ferPasses = 0;      // first pass 30 s after load, then every 180 s
  function ferrariTick(dt) {
    if (!FROUTES.length || !FER.hidden) return;
    if ((ferT -= dt) > 0) return;
    const r = FROUTES[ferDir % FROUTES.length]; if (r[0].cars.some(o => o.s < 18)) { ferT = 1; return; }
    FER.route = r.slice(1); FER.hidden = false; FER.hs = null; FER.wait = 0; FER.accS = 0; place(FER, r[0], 0); FER.v = r[0].v * 1.2;
    ferDir++; ferPasses++; ferT = 180;
  }
  function hideFer() { const i = FER.e ? FER.e.cars.indexOf(FER) : -1; if (i >= 0) FER.e.cars.splice(i, 1); if (FER.nx && FER.nx.entering === FER) FER.nx.entering = null; FER.hidden = true; FER.route = null; FER.cn = null; }
  const moving = cars.filter(c => c.moving);

  // ---------- instanced meshes ----------
  const cnt = {}; for (const c of cars) cnt[c.type] = (cnt[c.type] || 0) + 1;
  const M = {};
  const mk = (geo, mat, n, cast) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = cast && shadows; m.receiveShadow = !!(mat.isMeshStandardMaterial && !mat.map || mat.userData.hq); m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
  for (const t of TYPES) {
    const n = cnt[t] || 1;
    M[t] = { paint: mk(G[t + '_paint'], paintHQ[t] || paintM, n, true), det: mk(G[t + '_det'], detM, n, true), far: mk(G[t + '_far'], paintHQ[t] || farM, n, false),
      glass: mk(G[t + '_glass'], glassM, n, false), lamp: mk(G[t + '_lamp'], HQ[t] ? lampHQ : lampM, n, false) };
    if (rOK[t]) { const R = M[t]; for (const k of ['paint', 'far', 'lamp']) scene.remove(R[k]); R.paint = mk(G[t + '_paint'], paintHQ[t] || paintR, n, true); R.far = mk(G[t + '_far'], liteR, n, false); R.mid = mk(G[t + '_mid'], liteR, n, true); R.lamp = mk(G[t + '_lamp'], lampHQ, n, false); R.wheel = mk(G['wheel_' + t], wheelM, n * (INFO[t].axles.length * 2), true); R.hq = 1; }
    else if (HQ[t]) { M[t].mid = mk(G[t + '_mid'], paintHQ[t], n, true); M[t].hq = 1; }
    if (REAL[t] && !rOK[t]) { M[t].mid = mk(G[t + '_mid'], farM, n, true); M[t].wheel = mk(G['wheel_' + t], wheelM, n * 4, true); }
    for (const im of [M[t].paint, M[t].far, M[t].lamp, M[t].mid].filter(Boolean)) im.userData.cols = [0, 1].map(() => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); a.setUsage(THREE.DynamicDrawUsage); return a; });
  }
  const wheels = mk(G.wheel, wheelM, 1400, true);
  const wheelsHi = mk(G.wheel_hi || G.wheel, wheelM, 400, true);     // v3: alloy wheels only on cars near the camera
  const wheelsF = mk(G.wheel_f40 || G.wheel_hi || G.wheel, wheelM, 4, true);   // v5: the F40's own wheels
  const blobs = mk(blobG, blobM, cars.length, false); blobs.renderOrder = 1;
  // v6: the sun shadow of each car: a soft rectangle, the car's footprint swept along the sun direction by its height (the sun comes from the HDR sky)
  const shTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.filter = 'blur(15px)';
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(34, 34, 188, 60, 22); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t; })();
  const shM = new THREE.MeshBasicMaterial({ color: '#000', alphaMap: shTex, transparent: true, opacity: .46, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const sunSh = mk(blobG, shM, cars.length, false); sunSh.renderOrder = 1;
  const HT = { sedan: 1.45, hatch: 1.5, suv: 1.75, van: 1.95, sport: 1.15, bus: 3.1, truck: 3.3 };
  const sunL = scene.children.find(o => o.isDirectionalLight && o.castShadow) || scene.children.find(o => o.isDirectionalLight);
  const sunD = new THREE.Vector3(), shOff = new THREE.Vector3();
  // v4: badges (front / back, the Ferrari also on its wings) and Israeli plates: one quad per instance, the atlas cell per instance (attribute uvr)
  const atlas = makeAtlas();
  const uvInject = m => { m.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec4 uvr;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = uv * uvr.zw + uvr.xy;'); }; return m; };
  const badgeM = uvInject(new THREE.MeshStandardMaterial({ map: atlas, alphaTest: .5, metalness: .7, roughness: .22, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const plateM = uvInject(new THREE.MeshStandardMaterial({ map: atlas, metalness: 0, roughness: .42, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const quadG = () => new THREE.PlaneGeometry(1, 1);
  const badges = mk(quadG(), badgeM, 900, false), plates = mk(quadG(), plateM, 700, false);
  for (const im of [badges, plates]) { im.userData.uvrs = [0, 1].map(() => { const a = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; }); im.geometry.setAttribute('uvr', im.userData.uvrs[0]); }
  // where they sit on every body: rays shot at the paint (+ detail) mesh of each type
  const SL = {};
  {
    const rc = new THREE.Raycaster(), ZA = new THREE.Vector3(0, 0, 1);
    const SPEC = {   // [badge front y, badge back y, plate front y, plate back y, badge size, plate width]
      sedan: [HQ.sedan ? .60 : .68, .90, .49, .75, .10, .52], hatch: [HQ.hatch ? .60 : .68, .95, .52, .75, .10, .52], suv: [HQ.suv ? .77 : .82, HQ.suv ? 1.02 : 1.10, .57, .85, .11, .52], van: [HQ.van ? .78 : .84, HQ.van ? 1.08 : 1.15, .64, .75, .12, .52],
      bus: [1.05, 1.25, .55, .62, .24, .52], truck: [1.35, .95, .55, .75, .22, .52], sport: [.44, .58, .30, .53, .085, .52],
      mondeo: [.6, .9, .36, .80, .1, .52], fusion: [.6, .9, .36, .80, .1, .52], bmw: [.6, .9, .38, .78, .1, .52], mkz: [.6, .9, .36, .62, .1, .52], audi: [.6, .9, .40, .74, .1, .52], leaf: [.6, .9, .42, .78, .1, .52], lexus: [.6, .9, .46, .82, .1, .52],
      patrol: [.8, 1, .62, .74, .1, .52], f150: [.8, 1, .56, .62, .1, .52], lorry: [1, 1, .62, .62, .2, .52], citybus: [1, 1, .52, .70, .2, .52],
      elantra: [.6, .9, .38, .62, .1, .52], ct5: [.6, .9, .4, .62, .1, .52], phideon: [.6, .9, .42, .66, .1, .52], fortuner: [.8, 1.1, .5, .62, .1, .52], lancia: [.5, .7, .36, .62, .1, .52] };
    for (const t of TYPES) {
      const I = INFO[t]; if (!I || !G[t + '_paint']) continue;
      const tgt = [new THREE.Mesh(G[t + '_paint'], new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))]; if (G[t + '_det']) tgt.push(new THREE.Mesh(G[t + '_det'], tgt[0].material));
      const sp = SPEC[t], out = { badge: [], plate: [] };
      const shoot = (o, d) => { rc.set(o, d); rc.far = 30; const h = rc.intersectObjects(tgt, false)[0]; return h || null; };
      const put = (list, x, y, z, dir, size, w, lat) => {      // dir: unit ray direction (towards the body); lat: offsets across the slot to keep a flat plate out of a curved bumper
        const o = new THREE.Vector3(x, y, z).addScaledVector(dir, -3), c = shoot(o, dir); if (!c) return;
        const n = c.face.normal.clone(); if (n.dot(dir) > 0) n.negate();
        let p = c.point.clone(), out_ = 0;
        for (const l of lat) { const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(); const h2 = shoot(o.clone().addScaledVector(side, l), dir);
          if (h2) out_ = Math.max(out_, -h2.point.clone().sub(c.point).dot(dir)); }
        p.addScaledVector(dir, -(out_ + .012));
        const q = new THREE.Quaternion().setFromUnitVectors(ZA, rOK[t] ? dir.clone().negate() : n.clone().setY(n.y * .4).normalize());   // real bodies: plates stand straight, also over a grille
        list.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(w, size, 1)));
      };
      const fx = new THREE.Vector3(-1, 0, 0), bx = new THREE.Vector3(1, 0, 0), L = I.L;
      put(out.badge, L, sp[0], 0, fx, sp[4], sp[4], [-.04, .04]); put(out.badge, -L, sp[1], 0, bx, sp[4] * .9, sp[4] * .9, [-.04, .04]);
      put(out.plate, L, sp[2], 0, fx, .11, sp[5], [-.25, -.15, -.05, .05, .15, .25]); put(out.plate, -L, sp[3], 0, bx, .11, sp[5], [-.25, .25]);
      if ((t === 'sport' && I.f40) || REAL[t] || rOK[t]) out.badge.length = 0;                      // the F40 model carries its own badges
      else if (t === 'sport') for (const sg of [-1, 1]) put(out.badge, .78, .58, sg * I.W, new THREE.Vector3(0, 0, -sg), .075, .062, [-.03, .03]);   // Scuderia shields behind the front wheels
      SL[t] = out;
    }
  }
  const ALL = [...TYPES.flatMap(t => [M[t].paint, M[t].det, M[t].far, M[t].glass, M[t].lamp, M[t].mid, M[t].wheel].filter(Boolean)), wheels, wheelsHi, wheelsF, blobs, sunSh, badges, plates];
  // two GPU buffers per mesh, used on alternate frames: writing into the one the GPU drew two frames ago never makes it wait (ANGLE / D3D stalls otherwise)
  for (const im of ALL) { const n = im.instanceMatrix.count; im.userData.mats = [im.instanceMatrix, new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16)]; im.userData.mats[1].setUsage(THREE.DynamicDrawUsage); }
  let flip = 0;
  // v9: after dark: head and tail lights (glow points) and the light on the road in front of the car
  const NG = 900, gP = new Float32Array(NG * 3), gC = new Float32Array(NG * 4), gGeo = new THREE.BufferGeometry(); gGeo.setAttribute('position', new THREE.BufferAttribute(gP, 3).setUsage(THREE.DynamicDrawUsage)); gGeo.setAttribute('gc', new THREE.BufferAttribute(gC, 4).setUsage(THREE.DynamicDrawUsage));
  const glowM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, h: { value: 900 } }, vertexShader: 'attribute vec4 gc; uniform float h; varying vec3 c; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); p.z += .12; float d = -p.z; gl_Position = projectionMatrix * p; gl_PointSize = clamp(gc.a * h / d, 2., 260.); c = gc.rgb * exp(-d * .0035); }',
    fragmentShader: 'uniform float k; varying vec3 c; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * (pow(max(0., 1. - r), 2.8) * .55 + smoothstep(.24, .08, r)) * k, 1.); }' });
  const glows = new THREE.Points(gGeo, glowM); glows.frustumCulled = false; glows.visible = false; glows.renderOrder = 6; glows.raycast = () => {}; scene.add(glows);
  const beamT = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'), d = g.createImageData(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const f = x / 127, l = (y - 63.5) / 63.5; let v = 0; for (const s of [-.17, .17]) { const w = .16 + f * .72, q = (l - s * (1 + f * .35)) / w; v += Math.exp(-q * q * 2.2); } v *= Math.min(1, f * 9) * Math.pow(1 - f, 1.35) * 1.25; const o = (y * 128 + x) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = Math.min(255, v * 200); d.data[o + 3] = 255; } g.putImageData(d, 0, 0); return new THREE.CanvasTexture(c); })();
  const beams = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(.5, 0, 0), new THREE.MeshBasicMaterial({ map: beamT, color: '#fff1d6', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 160); beams.frustumCulled = false; beams.visible = false; beams.count = 0; beams.renderOrder = 3; beams.raycast = () => {}; scene.add(beams);

  // ---------- simulation ----------
  const IDM = { a: 1.5, b: 2.6, T: 1.25, s0: 2.3 };
  function leaderGap(c) {
    const e = c.e, list = e.cars; let best = null, gap = 1e9, vl = 0;
    for (const o of list) if (o !== c && o.s > c.s && o.s - c.s < gap) { gap = o.s - c.s; best = o; }
    if (best) { gap -= (best.len + c.len) / 2; vl = best.v; }
    else if (c.nx) {
      const rest = e.L - c.s;                                   // negative while on the connector (s keeps counting past the lane's end)
      const toNx = c.cn ? e.L + c.cn.len - c.s : rest + 3;
      let first = null, fs = 1e9; for (const o of c.nx.cars) if (!o.cn && o.s < fs) { fs = o.s; first = o; }
      if (first) { gap = toNx + fs - (first.len + c.len) / 2; vl = first.v; }
      // someone else is already turning into the same lane: wait for them
      const yieldOk = !(c.wait > 7);
      const en = c.nx.entering; if (yieldOk && en && en !== c && en.cn && en.nx === c.nx && !c.cn && rest < 14) { const g2 = rest - 1; if (g2 < gap) { gap = g2; vl = 0; } }
      // roundabout: give way to the ring
      if (yieldOk && !c.cn && c.nx.c === 3 && c.e.c !== 3 && rest < 12) for (const r of IN[c.e.b] || []) if (r.c === 3) for (const o of r.cars) if (o.nx === c.nx && o.v > .5 && (o.cn || r.L - o.s < 7)) { const g2 = rest - 1.2; if (g2 < gap) { gap = g2; vl = 0; } }
    }
    return [gap, vl];
  }
  function vTarget(c) {
    const e = c.e; let v0 = e.v * c.v0f;
    if (c.cn) return Math.min(v0, c.cn.vt);
    const { cum, vlim } = e; at(e, c.s, _p);
    for (let k = _p.seg + 1; k < cum.length - 1; k++) { const d = cum[k] - c.s; if (d > 60) break; v0 = Math.min(v0, Math.sqrt(vlim[k] * vlim[k] + 2 * 2.2 * Math.max(0, d))); }
    if (c.nx) { const d = e.L - c.s, vt = c.nxVt ?? 99; v0 = Math.min(v0, Math.sqrt(vt * vt + 2 * 2.2 * Math.max(0, d))); }
    return Math.max(v0, 1.2);
  }
  function respawn(c) {
    claims.delete(c); c.from = null;
    if (c.special) { hideFer(); return; }
    const i = c.e.cars.indexOf(c); if (i >= 0) c.e.cars.splice(i, 1);
    for (let t = 0; t < 8; t++) {
      const w = entries.map(e => e.c === 0 ? 5 : e.c === 1 ? .6 : .35); let r = Math.random() * w.reduce((a, b) => a + b, 0), k = 0; for (; k < entries.length - 1; k++) if ((r -= w[k]) <= 0) break;
      const e = entries[k]; if (e.cars.some(o => o.s < 14)) continue;
      place(c, e, 0); c.v = e.v * c.v0f * .9; c.nxVt = undefined; return;
    }
    c.e.cars.includes(c) || c.e.cars.push(c);
  }
  // v9: junctions. Before, two cars from different lanes could cross or merge at the same moment and drive through each other. Now a car claims its path through the junction
  // before it reaches the line, and waits at the line while another car holds a path that touches it (first come, first served)
  // (lanes often meet in one point, so the crossing begins before the lane ends: pre / post = how many metres of a lane near its end / start touch another lane)
  const claims = new Set(), nearSeg = (P, x, y) => { let m = 1e9; for (let i = 0; i < P.length - 1; i++) { const ax = P[i][0], ay = P[i][1], bx = P[i + 1][0] - ax, by = P[i + 1][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by + 1e-6))), d = (ax + bx * t - x) ** 2 + (ay + by * t - y) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  { const part = (e, s0, s1) => { const P = [], o = {}; for (let i = 0; i <= 6; i++) { at(e, Math.max(0, Math.min(e.L, s0 + (s1 - s0) * i / 6)), o); P.push([o.x, o.y]); } return P; }, o = {};
    for (const e of E) { const lim = Math.min(15, e.L * .45); e.pre = e.post = 0;
      const A = [...(IN[e.b] || []).filter(x => x !== e).map(x => part(x, x.L - 18, x.L)), ...(OUT[e.b] || []).map(x => part(x, 0, 18))], B = [...(OUT[e.a] || []).filter(x => x !== e).map(x => part(x, 0, 18)), ...(IN[e.a] || []).map(x => part(x, x.L - 18, x.L))];
      for (let d = .5; d <= lim; d += .75) { at(e, e.L - d, o); if (A.some(P => nearSeg(P, o.x, o.y) < 2.35)) e.pre = d; at(e, d, o); if (B.some(P => nearSeg(P, o.x, o.y) < 2.35)) e.post = d; } } }
  function pathOf(c) { const P = [], o = {}, e = c.e, n = c.nx, q = c.cn || makeConn(c), add = d => P.push([o.x, o.y, d]); for (let i = 0; i <= 3; i++) { const d = e.pre * (1 - i / 3); at(e, e.L - d, o); add(-d); } if (q.len > 1) for (let i = 1; i < 5; i++) { connAt(q, q.len * i / 5, o); add(q.len * i / 5); } for (let i = 0; i <= 3; i++) { at(n, n.post * i / 3, o); add(q.len + n.post * i / 3); } c.cl = q.len; return P; }
  const along = o => o.e === o.from ? o.s - o.e.L : o.cl + o.s;           // where a claiming car is on its own path
  function mayGo(c, force) {
    const P = pathOf(c), M = P[P.length >> 1];
    if (!force && c.nx.c !== 3) for (const o of c.nx.cars) if (!o.cn && o !== c && o.v < 2 && o.s - o.len / 2 < c.nx.post + c.len + .5) return false;      // no room behind the junction: do not block it
    for (const o of claims) { if (o === c || o.from === c.e || Math.abs(o.x - M[0]) > 60 || Math.abs(o.y - M[1]) > 60) continue; const w = (c.I.W + o.I.W) / 2 + .3, tail = along(o) - o.len / 2;
      const Q = o.path.filter((q, i) => q[2] >= tail - .5 || (o.path[i + 1] && o.path[i + 1][2] >= tail)); if (Q.some(q => nearSeg(P, q[0], q[1]) < w) || (Q.length > 1 && P.some(q => nearSeg(Q, q[0], q[1]) < w))) return false; }
    c.path = P; c.from = c.e; claims.add(c); return true;
  }
  // lanes that lie on top of each other for a long stretch (ramps beside the motorway): follow whoever is ahead, also when the map says it is another lane
  const cells = new Map(), CS = 16, ck = (x, y) => Math.round(x / CS) * 4096 + Math.round(y / CS);
  function beside(c, gap, vl) {
    if (c.e.c < 2) return [gap, vl];                       // the motorway keeps its flow
    const ch = Math.cos(c.h), sh = Math.sin(c.h), bx = Math.round(c.x / CS), by = Math.round(c.y / CS);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const o of cells.get((bx + a) * 4096 + by + b) || []) {
      if (o === c || (o.e === c.e && !o.cn && !c.cn) || o.e.c < 2) continue; const dx = o.x - c.x, dy = o.y - c.y, f = dx * ch + dy * sh; if (f <= 0 || f > 28 || (f === 0)) continue;
      if (Math.cos(o.h - c.h) < .9 || Math.abs(dy * ch - dx * sh) > (c.I.W + o.I.W) / 2 + .15) continue; const g = Math.max(.1, f - (c.len + o.len) / 2); if (g < gap) { gap = g; vl = o.v; } }
    return [gap, vl];
  }
  function junction(c, gap, vl) {
    if (claims.has(c)) { if (c.hidden || (c.e !== c.from && c.s - c.len / 2 > c.e.post)) { claims.delete(c); c.from = null; } else return [gap, vl]; }
    if (c.cn || !c.nx || c.e.c < 2 || c.nx.c < 2) return [gap, vl]; const rest = c.e.L - c.e.pre - c.s - c.len / 2; if (rest > 4 + c.v * c.v / 7 || rest < -c.len * .5 - c.e.pre) return [gap, vl];
    if (!mayGo(c, c.wait > 9)) { const g = Math.max(.1, rest); if (g + 1.6 < gap) { gap = g + 1.6; vl = 0; } }
    return [gap, vl];
  }
  function step(dt) {
    cells.clear(); for (const c of moving) if (!c.hidden) { const k = ck(c.x, c.y), L = cells.get(k); L ? L.push(c) : cells.set(k, [c]); }
    for (const c of moving) {
      if (c.hidden) continue;
      let [gap, vl] = leaderGap(c); [gap, vl] = junction(c, gap, vl); [gap, vl] = beside(c, gap, vl); const v0 = vTarget(c), v = c.v;
      const ss = c.s0 + Math.max(0, v * c.T + v * (v - vl) / (2 * Math.sqrt(c.a * c.b)));
      let acc = c.a * (1 - Math.pow(v / v0, 4) - Math.pow(ss / Math.max(gap, .1), 2));
      acc = Math.max(-9, Math.min(acc, c.a));
      // v4: a driver does not move off the instant the car ahead does, and pedals are pressed smoothly (limited jerk; hard braking still immediate)
      if (c.v < .1 && acc > 0) { c.rt = (c.rt ?? c.react) - dt; if (c.rt > 0) acc = Math.min(acc, 0); } else if (c.v > .6) c.rt = undefined;
      const dA = acc - c.accS; c.accS += dA > 0 ? Math.min(dA, 2.8 * dt) : Math.max(dA, -(dA < -2 ? 35 : 9) * dt);
      if (c.accS > 0 && acc <= 0) c.accS = Math.min(c.accS, Math.max(acc, 0) + .2);
      c.acc = c.accS; c.v = Math.max(0, v + c.accS * dt); if (gap < .4) c.v = 0;
      if (c.v === 0 && c.accS < 0) c.accS = 0;
      c.wait = c.v < .3 ? (c.wait || 0) + dt : Math.max(0, (c.wait || 0) - dt * 3);
      if (c.wait > 12) {                       // locked in a circle at a dense junction: far from the camera it quietly leaves the map, near it creeps through
        if (Math.hypot(c.x - camera.position.x, -c.y - camera.position.z) > 140) { respawn(c); c.wait = 0; continue; }
        c.v = Math.max(c.v, 2.2); if (c.wait > 16) c.wait = 0;
      }
    }
    for (const c of moving) {
      if (c.hidden) continue;
      const ds = c.v * dt; c.s += ds; c.ph += ds;
      const e = c.e;
      if (!c.cn && c.s >= e.L) {
        if (!c.nx || c.nx.b === undefined) { respawn(c); continue; }
        c.cn = makeConn(c); c.nx.entering = c;
      }
      if (c.cn && c.s - e.L >= c.cn.len) {
        const n = c.nx, rest = c.s - e.L - c.cn.len; const i = e.cars.indexOf(c); if (i >= 0) e.cars.splice(i, 1);
        if (n.entering === c) n.entering = null;
        c.e = n; c.s = rest; c.cn = null; n.cars.push(c); c.lane = n.k;
        if (c.route) c.nx = c.route.shift() || null; else if (n.b[0] === 'B') c.nx = null; else c.nx = chooseNext(n, c);
        c.nxVt = undefined; c.nxTurn = undefined;
      }
      if (!c.cn && c.nx && c.nxVt === undefined && c.e.L - c.s < 40) { const tmp = makeConn(c); c.nxVt = tmp.vt; c.nxTurn = tmp.sturn; }
      // lamps: brake while slowing hard or standing; indicator ~35 m before a turn and through it
      c.brk = (c.acc || 0) < -.9 || c.v < .25;
      const sig = c.cn ? c.cn.sturn : (c.nx && c.nxTurn !== undefined && c.e.L - c.s < 35 ? c.nxTurn : 0);
      c.ind = Math.abs(sig) > .35 ? Math.sign(sig) : 0;
      if (!c.cn && !c.nx && c.s >= c.e.L - .5) { respawn(c); continue; }
      const h0 = c.hs ?? c.h;
      if (c.cn) connAt(c.cn, c.s - c.e.L, c);
      else { at(c.e, Math.min(c.e.L, c.s + 2.2), _q); at(c.e, Math.max(0, c.s - 1.2), _p); at(c.e, c.s, c); if (c.e.L > 4) c.h = Math.atan2(_q.y - _p.y, _q.x - _p.x); }
      // heading eases towards the path direction (no snapping at joints); car sits a little off the exact lane line and sways slowly
      if (c.hs == null) c.hs = c.h; let dd = c.h - c.hs; if (dd > Math.PI) dd -= 2 * Math.PI; if (dd < -Math.PI) dd += 2 * Math.PI;
      c.hs += dd * Math.min(1, dt * (6 + c.v * .7)); c.h = c.hs;
      // v6: in and around the roundabout the car keeps to its exact line (the ring is tight beside the tribe's sidewalk); eased, so it never jumps sideways
      const ringy = c.e.c === 3 || (c.cn && c.nx && c.nx.c === 3) || (c.nx && c.nx.c === 3 && c.e.L - c.s < 14);
      c.latK = (c.latK ?? 1) + ((ringy ? .1 : 1) - (c.latK ?? 1)) * Math.min(1, dt * 1.6);
      c.tsw = (c.tsw || 0) + dt; const lat = (c.off + c.swA * Math.sin(c.tsw * c.swF + c.swP) * Math.min(1, c.v / 6)) * c.latK;
      c.x += -Math.sin(c.h) * lat; c.y += Math.cos(c.h) * lat;
      let dh = c.h - h0; if (dh > Math.PI) dh -= 2 * Math.PI; if (dh < -Math.PI) dh += 2 * Math.PI;
      const wb = c.I.axles[0] - c.I.axles[c.I.axles.length - 1];
      const st = ds > 1e-4 ? Math.atan(wb * dh / ds) : c.steer; c.steer += (Math.max(-.55, Math.min(.55, st)) - c.steer) * Math.min(1, dt * 8);
      // v4 suspension: pitch / roll / heave are damped springs (dips when braking, squats when pulling away, leans out of bends and settles with a small overshoot, little road bumps)
      const heavy = ['truck', 'bus'].includes(baseOf[c.type] || c.type), soft = c.type === 'sport' ? .45 : heavy ? 1.25 : 1;
      const tp = Math.max(-.04, Math.min(.04, -c.accS * .0085 * soft));
      const tr = Math.max(-.05, Math.min(.05, c.v * c.v * (dh / Math.max(ds, 1e-3)) * .011 * soft));
      const wP = heavy ? 6.5 : 9, wR = heavy ? 5.5 : 8;
      c.pv += (wP * wP * (tp - c.pitch) - 2 * .42 * wP * c.pv) * dt; c.pitch += c.pv * dt;
      c.rv += (wR * wR * (tr - c.rollA) - 2 * .38 * wR * c.rv) * dt; c.rollA += c.rv * dt;
      if (Math.random() < ds / 22) c.hv += (Math.random() - .5) * .22 * Math.min(1, c.v / 8) * (c.type === 'sport' ? .5 : 1);
      c.hv += (-121 * c.hz - 2 * .35 * 11 * c.hv) * dt; c.hz += c.hv * dt;
    }
  }

  // ---------- per-frame instance update ----------
  const m4 = new THREE.Matrix4(), mw = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1);
  const lampC = new THREE.Color(); let clock = 0;
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
  const yAx = new THREE.Vector3(0, 1, 0), zAx = new THREE.Vector3(0, 0, 1), baseM = new THREE.Matrix4(), qq = new THREE.Quaternion(), qs = new THREE.Quaternion(), wp = new THREE.Vector3(), ws = new THREE.Vector3();
  function draw() {
    const lvK = [.5, .75, 1][window.__lvl ?? 2];
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    flip ^= 1;
    for (const im of ALL) { im.instanceMatrix = im.userData.mats[flip]; if (im.userData.cols) im.instanceColor = im.userData.cols[flip]; }
    for (const t of TYPES) { M[t].paint.count = M[t].det.count = M[t].far.count = M[t].glass.count = M[t].lamp.count = 0; if (M[t].mid) { M[t].mid.count = 0; if (M[t].wheel) M[t].wheel.count = 0; } } wheelsF.count = 0;
    const blink = (clock % .72) < .38;
    let wn = 0, wh = 0, bn = 0, sn = 0, nb = 0, np = 0; const cx = camera.position.x, cz = camera.position.z;
    if (sunL) sunD.copy(sunL.position).sub(sunL.target.position).normalize(); else sunD.set(-.4, .8, .3).normalize();
    const shK = Math.min(2.2, Math.hypot(sunD.x, sunD.z) / Math.max(.2, sunD.y)), shX = -sunD.x / (Math.hypot(sunD.x, sunD.z) || 1), shZ = -sunD.z / (Math.hypot(sunD.x, sunD.z) || 1);
    const ub = badges.userData.uvrs[flip].array, up = plates.userData.uvrs[flip].array, NB = badges.instanceMatrix.count, NP = plates.instanceMatrix.count;
    kT = 3; const ngt = window.__night || 0, lit_ = ngt > .15; let ng = 0, nb_ = 0; sunSh.material.opacity = (sunSh.userData.o0 ??= sunSh.material.opacity) * (ngt > .9 ? .35 : ngt > .15 ? .8 : 1);
    for (const c of cars) {
      if (c.hidden) continue;
      const X = c.x, Z = -c.y, d = Math.hypot(X - cx, Z - cz);
      if (d > maxDist) continue;
      sph.center.set(X, 1, Z); sph.radius = c.len * .6 + 1; if (!fr.intersectsSphere(sph)) continue;
      if (!c.moving && !c.fit && d < 60 && kT > 0) { kT--; kerbFit(c); }
      const I = c.I, m = M[c.type], body = c.type === 'truck' ? (I.cx || 0) : 0;
      e3.set(c.rollA || 0, c.h, c.pitch || 0, 'YXZ'); q.setFromEuler(e3); v3.set(X, .03 + (d < near ? c.hz : 0) + (c.fitY || 0), Z); mw.compose(v3, q, s3); v3.y = .03;
      if (d < 75 && SL[c.type]) {        // badges + plates only where they can be seen
        const sl = SL[c.type], bu = badgeUV(c.brand), pu = plateUV(c.plate);
        for (const lm of sl.badge) { if (nb >= NB) break; m4.multiplyMatrices(mw, lm); badges.setMatrixAt(nb, m4); ub.set(bu, nb * 4); nb++; }
        for (const lm of sl.plate) { if (np >= NP) break; m4.multiplyMatrices(mw, lm); plates.setMatrixAt(np, m4); up.set(pu, np * 4); np++; }
      }
      const real = !!m.mid, full = !real || d < (m.hq ? nearHQ * lvK : nearR * lvK);
      if (d < near && !full) { const k = m.mid.count++; m.mid.setMatrixAt(k, mw); m.mid.setColorAt(k, c.col); }
      if (d < near) {
        if (full) {
        let k = m.paint.count++; m.paint.setMatrixAt(k, mw); m.paint.setColorAt(k, c.col); m.det.setMatrixAt(m.det.count++, mw); m.glass.setMatrixAt(m.glass.count++, mw);
        k = m.lamp.count++; m.lamp.setMatrixAt(k, mw);
        lampC.setRGB(c.moving && c.brk ? 1 : 0, c.ind < 0 && blink ? 1 : 0, c.ind > 0 && blink ? 1 : 0, THREE.LinearSRGBColorSpace); m.lamp.setColorAt(k, lampC);
        }
        // wheels: steer the front axle, roll with the distance driven
        e3.set(0, c.h, 0, 'YXZ'); q.setFromEuler(e3); if (c.fit) baseM.copy(mw); else baseM.compose(v3, q, s3);
        const hiW = d < (m.hq ? nearHQ * lvK : 45), fw = c.type === 'sport' && I.f40, ow = real && full && !!m.wheel; let wf = 0;
        I.axles.forEach((ax, ai) => {
          for (const sd of [-1, 1]) {
            if (!fw && !ow && (hiW ? wh >= wheelsHi.instanceMatrix.count : wn >= wheels.instanceMatrix.count)) return;
            const spin = c.ph / I.rw;
            qq.setFromAxisAngle(yAx, (ai === 0 ? c.steer : 0) + (sd > 0 ? Math.PI : 0)); qs.setFromAxisAngle(zAx, sd > 0 ? spin : -spin); qq.multiply(qs);
            m4.compose(wp.set(ax, I.rw, sd * I.track), qq, ws.set(I.rw, I.rw, I.ww)); m4.premultiply(baseM);
            if (ow) m.wheel.setMatrixAt(m.wheel.count++, m4); else if (fw) { if (wf < 4) wheelsF.setMatrixAt(wf++, m4); } else if (hiW) wheelsHi.setMatrixAt(wh++, m4); else wheels.setMatrixAt(wn++, m4);
          }
        });
        if (fw) wheelsF.count = wf;
      } else { const k = m.far.count++; m.far.setMatrixAt(k, mw); m.far.setColorAt(k, c.col); }
      if (lit_ && c.moving && d < 420) { const ch = Math.cos(c.h), sh = -Math.sin(c.h), hy = (c.I.H || 1.45) * (c.len > 7 ? .26 : .45), hw = I.W * .37, hl = c.len * .485;
        for (const f of [1, -1]) for (const s of [1, -1]) { if (ng >= NG) break; gP[ng * 3] = X + ch * hl * f - sh * hw * s; gP[ng * 3 + 1] = hy; gP[ng * 3 + 2] = Z + sh * hl * f + ch * hw * s; const see = ((cx - X) * ch + (cz - Z) * sh) * f; const vis = see > 0 ? Math.min(1, see / Math.max(2, d) * 1.6 + .1) : 0, o = ng * 4; if (f > 0) { gC[o] = 1.0 * vis; gC[o + 1] = .93 * vis; gC[o + 2] = .78 * vis; gC[o + 3] = 1.15; } else { const b = (c.brk ? 1.5 : .6) * vis; gC[o] = b; gC[o + 1] = .05 * b; gC[o + 2] = .03 * b; gC[o + 3] = .62; } ng++; }
        if (d < 170 && nb_ < 160) { m4.compose(v3.set(X + ch * hl, .058, Z + sh * hl), q.setFromAxisAngle(yAx, c.h), ws.set(15, 1, 7.5)); beams.setMatrixAt(nb_++, m4); } }
      if (d < 320) { m4.compose(v3.set(X, .045, Z), q.setFromAxisAngle(yAx, c.h), ws.set(c.len * 1.12, 1, I.W * 1.35)); blobs.setMatrixAt(bn++, m4); }
      if (d < 260) {      // sun shadow: footprint + the same footprint moved by (height x sun slope), as one soft rectangle in the car's own frame
        const sl = (I.H ? I.H * .85 : HT[c.type] || 1.5) * shK, ox = shX * sl, oz = shZ * sl, fx = Math.cos(c.h), fz = -Math.sin(c.h);
        const a = Math.abs(ox * fx + oz * fz), b = Math.abs(ox * fz - oz * fx);
        m4.compose(v3.set(X + ox * .5, .05, Z + oz * .5), q.setFromAxisAngle(yAx, c.h), ws.set((c.len * .98 + a) * 1.24, 1, (I.W * .92 + b) * 1.45)); sunSh.setMatrixAt(sn++, m4);
      }
    }
    glows.visible = lit_; beams.visible = lit_; if (lit_) { gGeo.setDrawRange(0, ng); gGeo.attributes.position.needsUpdate = gGeo.attributes.gc.needsUpdate = true; beams.count = nb_; beams.instanceMatrix.needsUpdate = true; const kk = Math.min(1, ngt * 1.3); glowM.uniforms.k.value = kk; glowM.uniforms.h.value = renderer.domElement.height / Math.tan(camera.fov * Math.PI / 360) * .5; beams.material.color.setRGB(.36 * kk, .32 * kk, .25 * kk); }
    wheels.count = wn; wheelsHi.count = wh;  blobs.count = bn; sunSh.count = sn; badges.count = nb; plates.count = np;
    for (const [im, n] of [[badges, nb], [plates, np]]) { const a = im.userData.uvrs[flip]; im.geometry.setAttribute('uvr', a); if (n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
    if (window.__trExp === 'noupload') return;
    for (const im of ALL) {             // upload only the slots in use (a full-buffer upload every frame stalls the GPU)
      if (!im.count) continue;
      const a = im.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, im.count * 16); a.needsUpdate = true;
      if (im.instanceColor) { const c = im.instanceColor; c.clearUpdateRanges(); c.addUpdateRange(0, im.count * 3); c.needsUpdate = true; }
    }
  }
  // v8: parked cars near the viewer stand on what is really under each wheel (two wheels on the kerb = the car leans); a few rays per frame, once per car
  const kRay = new THREE.Raycaster(); kRay.firstHitOnly = true; const kD = new THREE.Vector3(0, -1, 0), kO = new THREE.Vector3(); let kM = null, kT = 0;
  function kerbFit(c) {
    if (!kM) { kM = []; scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.geometry.boundsTree && !o.material.transparent && !o.material.alphaTest) kM.push(o); }); if (kM.length < 50) { kM = null; return; } }
    const I = c.I, ch = Math.cos(c.h), sh = Math.sin(c.h), y = [0, 0], fr_ = [I.axles[0], I.axles[I.axles.length - 1]];
    for (const k of [0, 1]) for (const ax of fr_) { const z = (k ? 1 : -1) * I.track; kO.set(c.x + ch * ax + sh * z, .55, -c.y - sh * ax + ch * z); kRay.set(kO, kD); kRay.far = .6; const h = kRay.intersectObjects(kM, false)[0]; y[k] += Math.max(0, Math.min(.3, h ? h.point.y : .03)) / 2; }
    c.fit = 1; c.fitY = Math.max(0, (y[0] + y[1]) / 2 - .03); c.rollA = -Math.atan((y[1] - y[0]) / (2 * I.track));
  }
  let seen = true, simAcc = 0;
  function update(dt) {
    dt = Math.min(dt, .05);              // one sim step per rendered frame: smooth motion at any frame rate
    clock += dt;
    // phones: while the street is out of sight (deep inside the tribe) the traffic is simulated in 0.1 s steps instead of every frame
    if (dt > 0 && window.__trExp !== 'nosim') { simAcc += dt; if (!touch || seen || simAcc >= .1) { const d = Math.min(simAcc, .1); simAcc = 0; ferrariTick(d); step(d); } }
    { const p = camera.position, see = p.z > 13 || p.y > 6.5 || Math.abs(p.x) > 36 || p.z < -36; if (see !== seen) { seen = see; for (const m of ALL) m.visible = see; if (!see) glows.visible = beams.visible = false; } if (see && window.__trExp !== 'nodraw') { draw(); for (const m of ALL) m.visible = m.count > 0; } }      // deep inside the tribe the road is behind the buildings
  }
  return { update, cars, E, leaderGap, IN, OUT, FER, ferrariNow: () => { ferT = 0; }, SL, atlas,
    stats: () => ({ real: Object.fromEntries(Object.keys(REAL).map(k => [k, cars.filter(c => c.type === k).length])), total: cars.length, moving: moving.length, wheels: wheels.count, badges: badges.count, plates: plates.count, ferrari: FER.hidden ? `next in ${Math.round(ferT)} s` : 'driving', ferPasses, routes: FROUTES.length }) };
}

export { makeAtlas, badgeUV, plateUV, BR };
