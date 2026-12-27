// Real trees for the tribe model (2026-12-23). Every smooth crown blob of tribe.glb is found (position, height, width, species) and a real
// tree is drawn in exactly the same place and size: branches grown towards the light, twigs made of photographed leaves (Poly Haven, CC0).
//  near  (< ~50 m): full tree, ~6000 triangles   middle (< ~150 m): light version   far: one picture per tree, lit like the rest
// The original blobs stay in the model (invisible) so flying / walking / clicking behave exactly as before.
import * as THREE from 'three';
import { patchShader, U } from './realism.js';
const BASE = new URL('./hq/', import.meta.url).href;
const KIND = { leaf_ficus: 'ficus', leaf_pine: 'pine', leaf_euc: 'euc', leaf_bush: 'bush', leaf_hedge: 'cyp' };
const hash = (x, y, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

// ---- find the trees in the model ----
function parts(o) {            // connected pieces of a mesh, as world boxes
  const g = o.geometry, p = g.attributes.position, ix = g.index, n = p.count, id = new Int32Array(n), map = new Map(), v = new THREE.Vector3(), W = new Float32Array(n * 3); let u = 0;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; const k = Math.round(v.x * 200) * 73856093 ^ Math.round(v.y * 200) * 19349663 ^ Math.round(v.z * 200) * 83492791; let q = map.get(k); if (q === undefined) map.set(k, q = u++); id[i] = q; }
  const par = new Int32Array(u).map((_, i) => i), find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const m = ix ? ix.count : n; for (let i = 0; i < m; i += 3) { const a = find(id[ix ? ix.getX(i) : i]), b = find(id[ix ? ix.getX(i + 1) : i + 1]), c = find(id[ix ? ix.getX(i + 2) : i + 2]); par[b] = a; par[find(c)] = find(a); }
  const B = new Map(); for (let i = 0; i < n; i++) { const r = find(id[i]); let b = B.get(r); if (!b) B.set(r, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let k = 0; k < 3; k++) { const x = W[i * 3 + k]; if (x < b[k]) b[k] = x; if (x > b[k + 3]) b[k + 3] = x; } }
  return [...B.values()];
}
const join = L => L.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])]);
export function findTrees(root) {
  root.updateMatrixWorld(true); const crowns = [], bark = [], shells = [];
  root.traverse(o => { if (!o.isMesh || Array.isArray(o.material)) return; const n = o.material.name.replace(/\.\d+$/, '');
    if (/^bark_(pine|euc)$/.test(n)) bark.push(o); else if (/^leaf_/.test(n)) crowns.push([o, n]); });
  const trunk = new Map(), key = (x, z) => Math.floor(x / 6) + ',' + Math.floor(z / 6);
  for (const o of bark) { for (const b of parts(o)) { const h = b[4] - b[1], w = Math.max(b[3] - b[0], b[5] - b[2]); if (h < .5 || w > .7 * h) continue; const t = { x: (b[0] + b[3]) / 2, z: (b[2] + b[5]) / 2, y: b[1], top: b[4] }; const k = key(t.x, t.z); (trunk.get(k) || trunk.set(k, []).get(k)).push(t); } o.visible = false; o.userData.hq = 1; }
  const near = (x, z, bot) => { let best = null, bd = 6; const i = Math.floor(x / 6), j = Math.floor(z / 6); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const t of trunk.get((i + a) + ',' + (j + b)) || []) { const d = Math.hypot(t.x - x, t.z - z) + Math.max(0, t.y - bot + .3) * 6 + Math.max(0, t.y - 1.2) * .8; if (d < bd) { bd = d; best = t; } } return best; };
  const T = [], add = (kind, b, t) => { const base = t ? t.y : b[1]; T.push({ kind, x: t ? (t.x * .4 + (b[0] + b[3]) * .3) : (b[0] + b[3]) / 2, z: t ? (t.z * .4 + (b[2] + b[5]) * .3) : (b[2] + b[5]) / 2, y: base, H: b[4] - base, bot: b[1] - base, rx: (b[3] - b[0]) / 2, rz: (b[5] - b[2]) / 2 }); };
  for (const [o, n] of crowns) {
    const kind = KIND[n]; if (!kind) { shells.push([o, n]); continue; }
    const P = parts(o);
    if (kind === 'cyp') { const up = P.filter(b => b[4] - b[1] > 4 && b[4] - b[1] > 1.6 * Math.max(b[3] - b[0], b[5] - b[2])); if (up.length < P.length) { shells.push([o, n]); if (!up.length) continue; if (/^env_/.test(o.name)) { up.forEach(b => add('cyp', b)); continue; } continue; } up.forEach(b => add('cyp', b)); }
    else if (/^crown_/.test(o.name)) { const b = join(P); add(kind, b, kind === 'bush' ? null : near((b[0] + b[3]) / 2, (b[2] + b[5]) / 2, b[1])); }
    else if (/^env_/.test(o.name)) { for (const b of P) add(kind, b, kind === 'bush' ? null : near((b[0] + b[3]) / 2, (b[2] + b[5]) / 2, b[1])); }
    else { const G = new Map(); for (const b of P) { const t = near((b[0] + b[3]) / 2, (b[2] + b[5]) / 2, b[1]); const k = t || 'x'; (G.get(k) || G.set(k, []).get(k)).push(b); } for (const [t, L] of G) if (t !== 'x') add(kind, join(L), t); else L.forEach(b => add(kind, b)); }
    o.visible = false; o.userData.hq = 1;
  }
  for (const t of T) { t.r = Math.max(t.rx, t.rz); t.s = hash(t.x, t.z); t.rot = hash(t.z, t.x, 3) * 6.283; }
  return { trees: T.filter(t => t.H > .5 && t.r > .3), shells };
}

export async function initFoliage({ root, scene, camera, renderer, touch, found }) {
  const F = found || findTrees(root), tl = new THREE.TextureLoader(), tx = (f, s) => tl.loadAsync(BASE + f).then(t => { if (s) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
  const [buf, J, map, nor, imp, impN, ...bk] = await Promise.all([fetch(BASE + 'trees.bin').then(r => r.arrayBuffer()), fetch(BASE + 'trees.json').then(r => r.json()), tx('leaves.webp', 1), tx('leaves_n.webp'),
    tx('imp.webp', 1).catch(() => null), tx('imp_n.webp').catch(() => null), ...['pine', 'ficus', 'euc'].flatMap(k => [tx(`bark_${k}.webp`, 1), tx(`bark_${k}_n.webp`)])]);
  for (const t of bk) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  const D0 = touch ? 26 : 48, D1 = imp ? (touch ? 85 : 150) : 400, FADE = 10, wind = U.rTime;

  // ---- materials ----
  const SWAY = `{ vec3 wp = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz; float ph = wp.x * .35 + wp.z * .27, a = ext.z; vec3 dv = vec3(sin(rTime * 1.7 + ph), .3 * sin(rTime * 2.3 + ph * 2.), cos(rTime * 1.3 + ph * 1.3)) * a * .055 + vec3(sin(rTime * 5.1 + ph * 6.), 0., cos(rTime * 4.3 + ph * 5.)) * a * .012; transformed += dv / vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); }`;
  const BAY = `float rBay(vec2 p) { return fract(52.9829189 * fract(.06711056 * p.x + .00583715 * p.y)); }\n`;
  const leafFix = f => f.replace('#include <common>', '#include <common>\nvarying vec4 vE; varying vec3 vTint; varying float vFd;\n' + BAY)
    .replace('#include <map_fragment>', `if (vFd > 0. && rBay(gl_FragCoord.xy) < vFd) discard;\n#include <map_fragment>
      { float mipk = 1. + .16 * max(0., log2(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 2048.)); diffuseColor.a *= mipk;
        float ml_ = log2(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 2048.), kn = smoothstep(.8, 2.6, ml_); vec2 lc = vMapUv * vec2(2048., 1024.) / 17.; float ln = rh(floor(lc) + floor(vE.y * 64.)), l2 = rh(floor(lc * .5) + 7. + floor(vE.y * 64.));   // smaller than a pixel the leaves would melt into a solid patch: keep leaf-sized holes and leaf-sized light and dark
        diffuseColor.a -= kn * (ln * .42 + step(.72, l2) * .30); diffuseColor.rgb *= vTint * (.80 + .40 * vE.y) * mix(1., .62 + .72 * ln, kn); }`)
    .replace('#include <normal_fragment_begin>', `float faceDirection = 1.; vec3 normal = normalize(vNormal);
      #ifdef USE_NORMALMAP_TANGENTSPACE
        mat3 tbn = getTangentFrame(- vViewPosition, normal, vNormalMapUv);
      #endif
      vec3 nonPerturbedNormal = normal;`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 Ls = normalize((viewMatrix * vec4(rSun, 0.)).xyz), V_ = normalize(vViewPosition); float ao = vE.x;
        reflectedLight.directDiffuse *= mix(.45, 1., ao);
        #if NUM_DIR_LIGHTS > 0
        float thr = pow(clamp(dot(V_, -Ls), 0., 1.), 3.) * .85 + clamp(-dot(normal, Ls), 0., 1.) * .38; reflectedLight.directDiffuse += directionalLights[0].color * rShad * thr * ao * RECIPROCAL_PI * diffuseColor.rgb * vec3(1.35, 1.45, .55);
        #endif
        reflectedLight.indirectDiffuse *= ao * ao * 1.1 + .05; reflectedLight.indirectSpecular *= ao * .5; reflectedLight.directSpecular *= ao * .6; }`);
  const leafV = (sh, sway = SWAY) => { sh.vertexShader = 'attribute vec4 ext; attribute vec4 tnt; varying vec4 vE; varying vec3 vTint; varying float vFd; uniform float rTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vE = ext; vTint = tnt.rgb; vFd = tnt.a > .5 ? smoothstep(${(D1 - FADE).toFixed(1)}, ${D1.toFixed(1)}, length(instanceMatrix[3].xz - cameraPosition.xz)) : 0.;\n` + sway); };
  const leafM = new THREE.MeshStandardMaterial({ name: 'leafcards', map, normalMap: nor, normalScale: new THREE.Vector2(.8, .8), alphaTest: .42, side: THREE.DoubleSide, roughness: .62, metalness: 0, envMapIntensity: 1 });
  leafM.onBeforeCompile = sh => { patchShader(sh, { noGao: true, leaf: true, extraF: leafFix }); leafV(sh); }; leafM.customProgramCacheKey = () => 'leafcards3';
  const barkM = {}; ['pine', 'ficus', 'euc'].forEach((k, i) => { const m = barkM[k] = new THREE.MeshStandardMaterial({ name: 'bark2', map: bk[i * 2], normalMap: bk[i * 2 + 1], normalScale: new THREE.Vector2(1.6, 1.6), roughness: .95 });
    m.onBeforeCompile = sh => { patchShader(sh, { noGao: true, extraF: f => f.replace('#include <common>', '#include <common>\nvarying vec4 vE; varying float vFd;\n' + BAY).replace('#include <map_fragment>', 'if (vFd > 0. && rBay(gl_FragCoord.xy) < vFd) discard;\n#include <map_fragment>\n diffuseColor.rgb *= mix(.4, 1., vE.x);') });
      sh.vertexShader = 'attribute vec4 ext; attribute vec4 tnt; varying vec4 vE; varying float vFd; uniform float rTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vE = ext; vFd = tnt.a > .5 ? smoothstep(${(D1 - FADE).toFixed(1)}, ${D1.toFixed(1)}, length(instanceMatrix[3].xz - cameraPosition.xz)) : 0.;\n` + SWAY); }; m.customProgramCacheKey = () => 'bark2'; });
  barkM.bush = barkM.ficus; barkM.cyp = barkM.pine;

  // ---- geometry ----
  const at = (o, k, A, c, nz) => new THREE.BufferAttribute(new A(buf, o[k], o.n * c), c, nz);
  const geo = (o, leaf) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', at(o, 'p', Int16Array, 4, true)); g.setAttribute('normal', at(o, 'nn', Int8Array, 4, true)); g.setAttribute('uv', leaf ? at(o, 'u', Uint16Array, 2, true) : at(o, 'u', Float32Array, 2, false)); g.setAttribute('ext', at(o, 'c', Uint8Array, 4, true)); g.setIndex(new THREE.BufferAttribute(new (o.i32 ? Uint32Array : Uint16Array)(buf, o.i, o.t * 3), 1)); return g; };
  const V = J.map((t, i) => ({ ...t, i, list: [], lods: t.lod.map(q => ({ wood: geo(q.wood, 0), leaf: geo(q.leaf, 1), ws: q.wood.s, ls: q.leaf.s })) })), by = {}; V.forEach(v => (by[v.kind] || (by[v.kind] = [])).push(v));
  const q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const t of F.trees) { const L = by[t.kind]; const v = L[Math.floor(t.s * L.length) % L.length]; t.v = v.i; const sx = t.rx / v.rx * (t.kind === 'bush' ? 1.0 : .97), sz = t.rz / v.rx * (t.kind === 'bush' ? 1.0 : .97); let sy = t.H / v.H, dy = 0;
    // keep the crown between the same heights as in the model, whatever the trunk length
    if (v.b > .02) { const want = t.H - t.bot, have = v.H * (1 - v.b); const k = want / have; if (k > sy * 1.35) { sy = Math.min(k, sy * 1.5); dy = t.H - v.H * sy; } }
    const c = Math.cos(t.rot), sn = Math.sin(t.rot), a = Math.abs(c) * sx + Math.abs(sn) * sz, b = Math.abs(sn) * sx + Math.abs(c) * sz; t.sx = a; t.sy = sy; t.sz = b; t.by = t.y + Math.min(0, dy) - (t.kind === 'bush' ? .05 : .08);
    q.setFromAxisAngle(Y, t.rot); t.m = new THREE.Matrix4().compose(p.set(t.x, t.by, t.z), q, s.set(a, sy, b)); const w = hash(t.x, t.z, 9), y = hash(t.z, t.x, 5); t.t = [.86 + .30 * w + .10 * y, .90 + .22 * w, .82 + .30 * y * w]; if (t.kind === 'pine') t.t = t.t.map((x, i) => x * [.98, 1.0, .92][i]); if (t.kind === 'ficus') t.t = t.t.map((x, i) => x * [1.12, .96, .78][i]); if (t.kind === 'bush') t.t = t.t.map((x, i) => x * [.74, .74, .80][i]);
    t.cy = t.by + t.H * .55; t.R = Math.max(t.H * .55, t.r) * 1.2; v.list.push(t); }
  const root3 = new THREE.Group(); root3.name = 'trees'; scene.add(root3);
  const mk = (g, mat, n, sc, cast) => { const gg = new THREE.InstancedBufferGeometry(); gg.index = g.index; for (const k in g.attributes) gg.setAttribute(k, g.attributes[k]); const tn = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); tn.setUsage(THREE.DynamicDrawUsage); gg.setAttribute('tnt', tn);
    const m = new THREE.InstancedMesh(gg, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.receiveShadow = !cast; m.castShadow = !!cast; m.raycast = () => {}; m.userData.sc = new THREE.Matrix4().makeScale(sc, sc, sc); m.userData.t = tn; if (!cast) m.renderOrder = 1; root3.add(m); return m; };      // trees after the buildings, nearest first: hidden leaves are not computed
  const M4 = new THREE.Matrix4(), put = (m, t, f) => { const i = m.count++; m.setMatrixAt(i, M4.multiplyMatrices(t.m, m.userData.sc)); const a = m.userData.t.array; a[i * 4] = t.t[0]; a[i * 4 + 1] = t.t[1]; a[i * 4 + 2] = t.t[2]; a[i * 4 + 3] = f; };
  const flush = m => { m.visible = m.count > 0; if (!m.count) return; for (const [a, k] of [[m.instanceMatrix, 16], [m.userData.t, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.count * k); a.needsUpdate = true; } };
  const casters = [];
  for (const v of V) { if (!v.list.length) continue; const n0 = Math.min(v.list.length, 90), n1 = Math.min(v.list.length, 700);
    v.d = [n0, n1].map((n, l) => [mk(v.lods[l].wood, barkM[v.kind], n, v.lods[l].ws), mk(v.lods[l].leaf, leafM, n, v.lods[l].ls)]);
    // shadow casters: fixed, only drawn while a shadow map is being drawn
    const S = v.list.filter(t => Math.hypot(t.x, t.z) < 285);
    [S.filter(t => Math.hypot(t.x, t.z) < 66), S.filter(t => Math.hypot(t.x, t.z) >= 66)].forEach((L, l) => { if (L.length) for (const k of ['wood', 'leaf']) { const m = mk(v.lods[l][k], k === 'leaf' ? leafM : barkM[v.kind], L.length, v.lods[l][k === 'leaf' ? 'ls' : 'ws'], true); L.forEach(t => put(m, t, 0)); flush(m); m.visible = false; casters.push(m); } }); }

  // ---- hedges and the creeper on the fences: their own shape stays, real twigs grow out of it ----
  const shellG = V.find(v => v.kind === 'bush'); let nsh = 0;
  { const cg = new THREE.BufferGeometry(); const y0 = 1 - 2 * .5; const mkUV = cell => { const x = (cell % 4) * .25 + .002, y = 1 - (Math.floor(cell / 4) + 1) * .5 + .004; return [x, y, x + .246, y, x, y + .246, x + .246, y + .246, x, y + .492, x + .246, y + .492]; };
    cg.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, .5, .08, .5, .5, .08, -.5, 1, 0, .5, 1, 0], 3)); cg.setAttribute('normal', new THREE.Float32BufferAttribute([0, .3, 1, 0, .3, 1, 0, .4, 1, 0, .4, 1, 0, .6, .8, 0, .6, .8], 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(mkUV(6), 2)); cg.setAttribute('ext', new THREE.Float32BufferAttribute([.45, .5, 0, 0, .45, .5, 0, 0, .8, .5, .3, 0, .8, .5, .3, 0, 1, .5, .5, 0, 1, .5, .5, 0], 4)); cg.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), Up = new THREE.Vector3(), Rt = new THREE.Vector3(), P = new THREE.Vector3(), Nn = new THREE.Vector3(), MM = [], ma = new THREE.Matrix4();
    const cap = touch ? 3500 : 12000; let area = 0; const tri = [];
    for (const [o, n] of F.shells) { const g = o.geometry, pa = g.attributes.position, na = g.attributes.normal, ix = g.index, nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld), m = ix ? ix.count : pa.count; const sz = /fencebush/.test(n) ? .42 : .55; const mm = [].concat(o.material)[0]; if (!mm.userData.hd) { mm.userData.hd = 1; mm.color.multiplyScalar(.42); }
      for (let i = 0; i < m; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2; A.fromBufferAttribute(pa, a).applyMatrix4(o.matrixWorld); if (Math.hypot(A.x, A.z) > 120) continue; B.fromBufferAttribute(pa, b).applyMatrix4(o.matrixWorld); C.fromBufferAttribute(pa, c).applyMatrix4(o.matrixWorld); const ar = e1.subVectors(B, A).cross(e2.subVectors(C, A)).length() / 2; if (ar < 1e-5) continue; N.fromBufferAttribute(na, a).applyMatrix3(nm).normalize(); area += ar / (sz * sz); tri.push([A.toArray(), B.toArray(), C.toArray(), N.toArray(), ar / (sz * sz), sz]); } }
    const dens = Math.min(5.5, cap / Math.max(1, area)); let ac = .5;
    for (const [a, b, c, n, ar, sz] of tri) { ac += ar * dens; while (ac > 1) { ac -= 1; let r1 = hash(ac * 91, a[0], nsh), r2 = hash(a[2], ac * 57, nsh + 3); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; } for (let k = 0; k < 3; k++) P.setComponent(k, a[k] + (b[k] - a[k]) * r1 + (c[k] - a[k]) * r2); N.fromArray(n); if (N.y < -.5) continue;
      Nn.set(hash(P.x, P.y, 1) - .5, hash(P.y, P.z, 2) - .5, hash(P.z, P.x, 3) - .5).multiplyScalar(1.1).add(N).normalize(); Up.set(hash(P.x, P.z, 4) - .5, .55, hash(P.y, P.x, 5) - .5).multiplyScalar(1.0).addScaledVector(N, .8).addScaledVector(Nn, 0); Up.addScaledVector(Nn, -Up.dot(Nn)).normalize(); Rt.crossVectors(Up, Nn); const S_ = sz * (.75 + .6 * hash(P.x, P.y, 7)); P.addScaledVector(Up, -S_ * .45).addScaledVector(N, S_ * .05);
      ma.makeBasis(Rt.multiplyScalar(S_), Up.multiplyScalar(S_), Nn.multiplyScalar(S_)).setPosition(P); MM.push(ma.clone()); nsh++; } }
    if (MM.length) { const m = mk(cg, leafM, MM.length, 1); MM.forEach((x, i) => { m.setMatrixAt(i, x); const w = hash(i, 3), a = m.userData.t.array; a[i * 4] = .62 + .25 * w; a[i * 4 + 1] = .66 + .2 * w; a[i * 4 + 2] = .6; a[i * 4 + 3] = 0; }); m.count = MM.length; flush(m); m.castShadow = true; m.userData.fixed = 1; m.name = 'hedgetwigs'; } }

  // ---- far trees: one picture each (8 directions would not be seen; 4 turns x 3 heights are) ----
  let far = null;
  if (imp && impN) {
    imp.anisotropy = impN.anisotropy = 2; const L = F.trees, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 1, 3, 2]);
    const a = new Float32Array(L.length * 4), b = new Float32Array(L.length * 4), c = new Float32Array(L.length * 3); L.forEach((t, i) => { a.set([t.x, t.by, t.z, t.rot], i * 4); b.set([(t.sx + t.sz) / 2, t.sy, t.v, 0], i * 4); c.set(t.t, i * 3); });
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = L.length;
    const box = V.map(v => new THREE.Vector4(v.imp ? v.imp[0] : Math.max(v.rx, v.H / 2) * 1.12, v.H / 2, v.rx, v.H)); while (box.length < 16) box.push(new THREE.Vector4());
    const m = new THREE.MeshStandardMaterial({ name: 'fartrees', map: imp, alphaTest: .35, roughness: .9, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      patchShader(sh, { noGao: true, leaf: true, extraF: f => f.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vFd; varying vec2 vR; uniform sampler2D iN;\n' + BAY)
        .replace('#include <map_fragment>', 'if (rBay(gl_FragCoord.xy) >= vFd) discard;\n#include <map_fragment>\n vec4 im_ = texture2D(iN, vMapUv); diffuseColor.rgb *= vTint; ')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 wn = im_.xyz * 2. - 1.; wn.xz = vec2(wn.x * vR.x + wn.z * vR.y, -wn.x * vR.y + wn.z * vR.x); vec3 normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= .92; reflectedLight.indirectDiffuse *= .62; reflectedLight.indirectSpecular *= .2;') });
      sh.uniforms.iN = { value: impN }; sh.uniforms.iX = { value: box };
      sh.vertexShader = 'attribute vec4 iA, iB; attribute vec3 iC; uniform vec4 iX[16]; varying vec3 vTint; varying float vFd; varying vec2 vR;\n' + sh.vertexShader
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vec4 X_ = iX[int(iB.z)]; vec3 C_ = iA.xyz + vec3(0., X_.y * iB.y, 0.); vec3 V_ = cameraPosition - C_; float ds = length(V_.xz); vTint = iC; vFd = smoothstep(${(D1 - FADE).toFixed(1)}, ${D1.toFixed(1)}, length(iA.xz - cameraPosition.xz));
          float el = atan(V_.y, ds), eb = el < .22 ? 0. : el < .75 ? 1. : 2.; float ea = eb * .5; float az = atan(V_.x, V_.z) - iA.w; float ai = mod(floor(az / 1.5707963 + .5), 4.); float cell = iB.z * 12. + eb * 4. + ai; vec2 ce = vec2(mod(cell, 16.), floor(cell / 16.));
          vMapUv = vec2((ce.x + .01 + .98 * uv.x) / 16., 1. - (ce.y + 1. - .01 - .98 * uv.y) / 12.); vR = vec2(cos(iA.w), sin(iA.w));`)
        .replace('#include <begin_vertex>', `vec3 F_ = normalize(vec3(V_.x, 0., V_.z)), R_ = vec3(F_.z, 0., -F_.x), U_ = vec3(0., cos(ea), 0.) - F_ * sin(ea); vec3 transformed = C_ + (R_ * position.x * iB.x + U_ * position.y * mix(iB.y, iB.x, sin(ea))) * X_.x; if (vFd <= 0. || length(V_) > 760.) transformed = vec3(0., -50., 0.);`);
    };
    m.customProgramCacheKey = () => 'fartrees'; far = new THREE.Mesh(g, m); far.frustumCulled = false; far.receiveShadow = true; far.raycast = () => {}; far.name = 'fartrees'; root3.add(far);
  }

  // ---- which trees are drawn how: refreshed when the camera moves ----
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere(), last = new THREE.Matrix4(); let stat = {}, lastL = -1, sx = 1e9, sz = 1e9;
  function refresh() {
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const lv = window.__lvl ?? 2, DN = D0 * [.35, .5, 1][lv]; if (pm.equals(last) && lv === lastL) return; last.copy(pm); lastL = lv; fr.setFromProjectionMatrix(pm);
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z; stat = { n0: 0, n1: 0 };
    for (const v of V) { if (!v.d) continue; for (const l of v.d) for (const m of l) m.count = 0;
      for (const t of v.list) t.dh = Math.hypot(t.x - cx, t.z - cz); if (Math.hypot(cx - sx, cz - sz) > 4) v.list.sort((a, b) => a.dh - b.dh); for (const t of v.list) { const dh = t.dh; if (dh > D1 + 1) break; sp.center.set(t.x, t.cy, t.z); sp.radius = t.R; if (!fr.intersectsSphere(sp)) continue; const d = Math.hypot(dh, Math.max(0, cy - t.H)), k = t.kind === 'bush' ? .55 : 1;
        const l = d < DN * k && v.d[0][0].count < v.d[0][0].instanceMatrix.count ? 0 : 1; if (l && v.d[1][0].count >= v.d[1][0].instanceMatrix.count) continue; stat['n' + l]++; put(v.d[l][0], t, l); put(v.d[l][1], t, l); }
      for (const l of v.d) for (const m of l) flush(m); }
    if (Math.hypot(cx - sx, cz - sz) > 4) { sx = cx; sz = cz; }
  }
  const sm = renderer.shadowMap, r0 = sm.render;       // the casters only exist while shadows are drawn
  sm.render = function (l, sc, c) { if (sm.needsUpdate || sm.autoUpdate) { const vis = root3.children.map(o => o.visible); root3.children.forEach(o => { o.visible = o.userData.fixed || casters.includes(o); }); try { r0.call(this, l, sc, c); } finally { root3.children.forEach((o, i) => { o.visible = vis[i]; }); } } else r0.call(this, l, sc, c); };
  console.log('trees', F.trees.length, 'hedge twigs', nsh); refresh();
  return { update(dt) { wind.value += dt; refresh(); }, trees: F.trees, stats: () => ({ trees: F.trees.length, ...stat, twigs: nsh }), D0, D1 };
}
