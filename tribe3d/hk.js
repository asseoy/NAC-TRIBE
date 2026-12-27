// חנוכיון 2026 : the three structures inside the tribe model (Yeti gate, the Nian, the Rhinoceros), their lights and their tour.
import * as THREE from 'three';
import { patchShader, U } from './realism.js';
import { Kit, V } from './hk/kit.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { yeti, tunnel } from './hk/yeti.js';
import { nian, base, warrior, rhino, ribbon, shrines, guys } from './hk/court.js';
const HERE = new URL('./', import.meta.url).href;
const HU = { hkArt: { value: null } };
// coloured floodlights: x, y, z, reach (m), colour, strength  (exactly 12: the shader loops over them)
export const LIGHTS = [
  [-19.2, .7, 38.9, 9, '#ffb25e', 4.0], [-23.6, .7, 37.6, 7.5, '#9a5cff', 4.0], [-15.7, 2.9, 32.6, 5.5, '#4fb4ff', 3.2], [-15.7, 2.9, 29.0, 5.5, '#3c8cff', 3.2], [-11.4, .6, 35.4, 6, '#6a5cff', 3.2],
  [-15.6, .9, -15.2, 11, '#ffa63c', 11], [-6.8, .4, -14.8, 10, '#ff3a20', 5.4], [-3.0, .4, -14.8, 10, '#ff6a2a', 4.7], [4.4, .7, -14.8, 10.5, '#ffb066', 7.5], [-5.0, 2.6, -22.4, 6, '#ff2410', 3.2], [-11.6, 2.2, -25.4, 9, '#ff2e6a', 3.2], [1.4, 2.2, -25.6, 9, '#4f8cff', 3.2] ];
const NL = LIGHTS.length;
const lightsF = `
  if (rNight > .01) { vec3 wn2 = normalize(vGN) * (gl_FrontFacing ? 1. : -1.); vec3 hs = vec3(0.); int i0 = vGW.z > 0. ? 0 : 5, i1 = vGW.z > 0. ? 5 : 12; for (int i = i0; i < i1; i++) { vec3 d_ = hkP[i].xyz - vGW; float l_ = length(d_), q_ = clamp(1. - pow(l_ / hkP[i].w, 2.), 0., 1.); if (q_ > 0.) { float nd = dot(wn2, d_ / l_); hs += hkC[i] * q_ * q_ / (1. + l_ * l_ * .32) * (max(nd, 0.) * .9 + .10 + HKT * max(-nd, 0.) * .55); } } reflectedLight.directDiffuse += hs * diffuseColor.rgb * RECIPROCAL_PI * rNight; }`;
export function hkMaterial(kind, tex, opt = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === 'cloth' ? .72 : .85, metalness: 0, side: kind === 'cloth' ? THREE.DoubleSide : THREE.FrontSide, envMapIntensity: kind === 'cloth' ? .6 : .5, ...opt });
  if (kind === 'cloth') { m.normalMap = tex.cloth; m.normalScale.set(.62, .62); }
  m.onBeforeCompile = sh => { patchShader(sh, { noGao: true, bounce: 1.2, hk: 1 }); Object.assign(sh.uniforms, HU);
    sh.vertexShader = 'attribute vec4 aux; attribute vec2 art; varying vec4 vAux; varying vec2 vArt;\n' + sh.vertexShader; sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = color.rgb * color.rgb;'); if (kind !== 'cloth') sh.vertexShader = sh.vertexShader.replace('attribute vec4 aux; attribute vec2 art;', '#define aux vec4(1.,.5,0.,0.)\n#define art vec2(-1.)\n'); sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n vAux = aux; vArt = art;');
    let f = 'uniform sampler2D hkArt; varying vec4 vAux; varying vec2 vArt;\n#define HKT ' + (kind === 'cloth' ? 'vAux.w' : '0.') + '\n' + sh.fragmentShader;
    if (kind === 'cloth') {
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
        if (vArt.x > -.5) { vec4 a_ = texture2D(hkArt, vArt); diffuseColor.rgb = mix(diffuseColor.rgb, a_.rgb, a_.a); }
        { float s_ = rfb(vNormalMapUv * .9 + vAux.y * 9.) * .6 + rfb(vNormalMapUv * vec2(4.3, 1.2)) * .4; diffuseColor.rgb *= .84 + .32 * s_; float e_ = smoothstep(.0, .055, vAux.x); diffuseColor.rgb *= mix(.66, 1., e_); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.80, .74, .66), smoothstep(1.2, .0, vGW.y) * .45 * s_ * 1.6); float w_ = sin(vNormalMapUv.x * 900.) * sin(vNormalMapUv.y * 900.); diffuseColor.rgb *= 1. + .035 * w_ * smoothstep(5., 1.5, length(vGW - cameraPosition)); }`);
      f = f.replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
        { vec3 L_ = directionalLights[0].direction; vec3 Ng = normalize((viewMatrix * vec4(vGN, 0.)).xyz) * (gl_FrontFacing ? 1. : -1.); float back = max(-dot(Ng, L_), 0.); float vis = rFarOn > .5 ? 1. : 1.; outgoingLight += diffuseColor.rgb * (diffuseColor.rgb * .5 + .5) * directionalLights[0].color * back * vAux.w * .16 * RECIPROCAL_PI * rLight(vGW, -normalize(vGN) * (gl_FrontFacing ? 1. : -1.)).a; }
        #endif
        outgoingLight += diffuseColor.rgb * vAux.z * (rNight * 3.2 + .10);
        #include <opaque_fragment>`);
    } else f = f.replace('#include <color_fragment>', `#include <color_fragment>
        ${kind === 'small' ? 'if (vUvK.x + vUvK.y > 0.) diffuseColor.rgb *= .80 + .28 * sin(vUvK.y * 260. + vUvK.x * 6.283);' : ''} diffuseColor.rgb *= .8 + .4 * rfb(vGW.xy * 3.1 + vGW.z * 2.7);`);
    if (kind === 'small') { sh.vertexShader = sh.vertexShader.replace('varying vec4 vAux;', 'varying vec4 vAux; varying vec2 vUvK;').replace(' vAux = aux;', ' vUvK = uv; vAux = aux;'); f = 'varying vec2 vUvK;\n' + f; }
    f = f.replace('reflectedLight.directDiffuse += rGlow;', 'reflectedLight.directDiffuse += rGlow;' + lightsF); sh.fragmentShader = f; };
  m.customProgramCacheKey = () => 'hk7' + kind; return m;
}

const LEDV = 'attribute vec3 tint; attribute vec2 sp; uniform float h, tm, k; varying vec3 vC; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); float run = .55 + .45 * sin(sp.y * .55 - tm * 5.); float tw = .82 + .18 * sin(tm * 7. + sp.y * 2.4); vC = tint * mix(run, 1., step(2., sp.x)) * tw * k; p.z += .06; gl_Position = projectionMatrix * p; gl_PointSize = clamp((sp.x > 1.5 ? sp.x * .42 : .25) * h / -p.z, 1.6, 240.); }';
const LEDF = 'varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; float g = pow(max(0., 1. - r), 2.4) * .55 + smoothstep(.26, .10, r) * 1.1; gl_FragColor = vec4(vC * g, 1.); }';
const BEAMV = 'varying vec3 vN; varying vec3 vP; varying float vT; void main(){ vT = uv.y; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }';
const BEAMF = 'uniform vec3 c; uniform float k; varying vec3 vN; varying vec3 vP; varying float vT; void main(){ vec3 v = normalize(cameraPosition - vP); float f = pow(abs(dot(normalize(vN), v)), 2.2); float near_ = smoothstep(.6, 3.5, length(cameraPosition - vP)); gl_FragColor = vec4(c * k * f * near_ * pow(1. - vT, 1.5) * smoothstep(0., .04, vT), 1.); }';

export async function initHK(o) {
  const { scene, camera, renderer, touch } = o, tl = new THREE.TextureLoader(), rep = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const [cloth, bark, barkN, art] = await Promise.all([tl.loadAsync(HERE + 'hk/hk_cloth.webp'), tl.loadAsync(HERE + 'hq/bark_euc.webp'), tl.loadAsync(HERE + 'hq/bark_euc_n.webp'), tl.loadAsync(HERE + 'hk/hk_art.webp')]); rep(cloth).repeat.set(1 / 2.2, 1 / 2.2); bark.colorSpace = THREE.SRGBColorSpace; rep(bark); rep(barkN); art.colorSpace = THREE.SRGBColorSpace; art.anisotropy = 8; art.flipY = false; HU.hkArt.value = art;
  const M = { cloth: hkMaterial('cloth', { cloth }), small: hkMaterial('small', {}), wood: hkMaterial('wood', {}, { map: bark, normalMap: barkN }) };
  const G = new THREE.Group(); G.name = 'hanukkah2026'; let tris = 0; const leds = [], solid = [], small = [];
  const add = async (name, seed, fns) => { const k = new Kit(seed, touch); for (const f of fns) { k.at(); f(k); } const b = k.build(); for (const n of ['cloth', 'small', 'wood']) { const q = new THREE.Mesh(b[n], M[n]); q.name = 'hk_' + name + '_' + n; q.castShadow = q.receiveShadow = true; q.matrixAutoUpdate = false; if (n === 'small') { q.raycast = () => {}; q.userData.c = { gate: [-18, 34, 34], nian: [-5, -20, 34], warrior: [-12, -21, 36], rhino: [5, -20, 36] }[name]; small.push(q); } else solid.push(q); G.add(q); tris += b[n].attributes.position.count / 3; } leds.push(...b.leds); await new Promise(r => setTimeout(r, 0)); };
  const t0 = performance.now(); const pg = o.progress || (() => {}); pg(.2); // 2026-12-27: all facilities come from the user's full map 'מפת חנוכיון 2026.skp' (hk/sk_map.glb); the hand-built kit pieces are off
  { const g = await new GLTFLoader().loadAsync(HERE + 'hk/sk_map_q.glb'); pg(.7); const MS = hkMaterial('small', {}, { side: THREE.DoubleSide }); const MF = hkMaterial('small', {}, { side: THREE.FrontSide }); const bb = new THREE.Box3(), cc = new THREE.Vector3();
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => { if (!o.isMesh) return; const geo = o.geometry, n = geo.attributes.position.count; let main = false;
      if (geo.attributes.uv) { if (!geo.attributes.color) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(.86), 3)); o.material = M.wood; }
      else { geo.setAttribute('uv', new THREE.BufferAttribute(new Uint8Array(n * 2), 2, true)); main = !geo.userData.sided; o.material = geo.userData.sided ? MF : MS; if (main) solid.push(o); else o.raycast = () => {}; }
      o.castShadow = o.receiveShadow = true; o.name = 'hk_sk_' + o.parent.name; tris += n / 3;
      if (!main && o.material !== M.wood) { bb.setFromObject(o).getCenter(cc); o.userData.c = [cc.x, cc.z, cc.z > 0 ? 34 : 36]; small.push(o); } });
    g.scene.traverse(o => { o.matrixAutoUpdate = false; }); G.add(g.scene); }
  for (const z of [33.4, 31.0, 28.8]) leds.push([V(-15.7, 3.2, z), '#bfe4ff', 3]);   // only the three ice lamps in the Yeti tunnel (the user removed the bulbs on the figures)
  console.log('hanukkah structures', Math.round(tris), 'triangles', Math.round(performance.now() - t0), 'ms');
  // ---- light bulbs and beams, only in the evening ----
  const lp = [], lc = [], ls = []; leds.forEach(([p, c, s], i) => { const q = new THREE.Color(c); lp.push(p.x, p.y, p.z); lc.push(q.r, q.g, q.b); ls.push(s || 1, i); }); const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('tint', new THREE.Float32BufferAttribute(lc, 3)); lg.setAttribute('sp', new THREE.Float32BufferAttribute(ls, 2));
  const lm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: { value: 700 }, tm: { value: 0 }, k: { value: 0 } }, vertexShader: LEDV, fragmentShader: LEDF }), LP = new THREE.Points(lg, lm); LP.frustumCulled = false; LP.renderOrder = 6; LP.raycast = () => {}; LP.visible = false; G.add(LP);
  const beams = []; for (const [a, b, c, w] of [[[-15.8, .25, -15.4], [-15.2, 9, -22], '#ffa63c', 1.5], [[-6.8, .25, -14.9], [-5.6, 9, -22], '#ff3a20', 1.6], [[-3, .25, -14.9], [-4.4, 9, -22], '#ff6a2a', 1.6], [[4.6, .25, -14.9], [4.4, 8, -22], '#ffb066', 1.5], [[-19.2, .3, 39.0], [-18.8, 7, 34], '#ffb25e', 1.3], [[-23.6, .3, 37.9], [-21.8, 7, 33.6], '#9a5cff', 1.3]]) { const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(), g = new THREE.CylinderGeometry(w, .10, L, 28, 1, true).translate(0, L / 2, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c) }, k: { value: 0 } }, vertexShader: BEAMV, fragmentShader: BEAMF }); const q = new THREE.Mesh(g, m); q.position.copy(A); q.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); q.raycast = () => {}; q.renderOrder = 4; q.visible = false; G.add(q); beams.push(q);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(.095, .075, .16, 14).translate(0, .02, 0), new THREE.MeshStandardMaterial({ color: '#17181a', roughness: .5 })); s.position.copy(A).setY(a[1] - .13); s.quaternion.copy(q.quaternion); s.raycast = () => {}; G.add(s); }
  G.userData.tris = tris; scene.add(G); let on = true;
  const setLights = () => LIGHTS.forEach((l, i) => { U.hkP.value[i].set(l[0], l[1], l[2], l[3]); const c = new THREE.Color(l[4]).multiplyScalar(on ? l[5] : 0); U.hkC.value[i].set(c.r, c.g, c.b); }); setLights();
  return { group: G, leds, tris, M, solid, get on() { return on; }, set(v) { on = v; G.visible = v; setLights(); }, tour: null, music: makeMusic(),
    update(dt) { const n = U.rNight.value; lm.uniforms.tm.value = (lm.uniforms.tm.value + dt) % 1000; LP.visible = n > .02; lm.uniforms.k.value = n; lm.uniforms.h.value = renderer.domElement.height / Math.tan(camera.fov * Math.PI / 360) * .5; for (const b of beams) { b.visible = n > .05; b.material.uniforms.k.value = .16 * n * n; } const p = camera.position; for (const q of small) { const c = q.userData.c, d = Math.hypot(p.x - c[0], p.z - c[1]); q.visible = d < c[2] * ((window.__lvl ?? 2) < 1 ? .75 : 1) && (p.y > 7 || (c[1] > 0 ? p.z > 19 : p.z < 14)); }
      if (this.tour) this.tour.update(dt); } };
}

// drums and strings made for the tour (no recordings); plays only during the tour, with its own button
function makeMusic() { let ac = null, g = null, src = null, want = false, loading = null, vol = .5; const load = () => loading ||= fetch(HERE + 'hk/hk_music.mp3').then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)); return { on: true, async play() { want = true; if (!this.on) return; try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const b = await load(); if (!want || !this.on || src) return; g = ac.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(vol, ac.currentTime + 1.6); src = ac.createBufferSource(); src.buffer = b; src.loop = true; src.connect(g).connect(ac.destination); src.start(); } catch (e) { console.warn('music', e); } }, stop() { want = false; if (!src) return; const s = src; src = null; g.gain.cancelScheduledValues(ac.currentTime); g.gain.setValueAtTime(g.gain.value, ac.currentTime); g.gain.linearRampToValueAtTime(0, ac.currentTime + .9); s.stop(ac.currentTime + 1); }, set(v) { this.on = v; if (v) this.play(); else { const w = want; this.stop(); want = w; } } }; }

// ================= the tour: the camera travels, stops, and can be turned by dragging =================
export function makeHKTour({ camera, orbit, dom, el, stops, setTime, music, onStart, onEnd }) {
  const q = s => el.querySelector(s), ease = x => x * x * (3 - 2 * x), soft = x => x; let i = -1, t = 0, phase = 0, play = true, dur = 1, curveP, curveL; const look = V(0, 0, 0), P = V(0, 0, 0), L = V(0, 0, 0), P1 = V(0, 0, 0), P2 = V(0, 0, 0), L1 = V(0, 0, 0), L2 = V(0, 0, 0), off = { x: 0, y: 0, held: false, idle: 9 };
  const crv = a => a.length > 1 ? new THREE.CatmullRomCurve3(a.map(p => p.isVector3 ? p : V(...p)), false, 'centripetal') : { getPointAt: (u, r) => r.copy(a[0].isVector3 ? a[0] : V(...a[0])) };
  const bar = q('.hkbar'); bar.innerHTML = stops.map((s, n) => `<button type="button" aria-label="${n + 1}. ${s.t}"><i></i></button>`).join(''); const seg = [...bar.children]; seg.forEach((b, n) => b.onclick = () => go(n));
  function fill() { const s = stops[i]; q('.hkk').textContent = s.k; q('.hkt').textContent = s.t; q('.hkx').textContent = s.x; const ph = q('.hkph'); ph.hidden = !s.ph; if (s.ph) { q('.hkph img').src = HERE + 'hk/ph_' + s.ph + '.webp'; q('.hkph img').alt = 'צילום אמיתי מהחנוכיון: ' + s.t; } seg.forEach((b, n) => { b.className = n < i ? 'd' : n === i ? 'c' : ''; b.firstChild.style.transform = ''; }); q('.hkprev').disabled = i === 0; q('.hknext').textContent = i === stops.length - 1 ? 'סיום' : 'הבא'; }
  function go(n) { if (n < 0) return; if (n >= stops.length) return stop(); const jump = n !== i + 1; i = n; const s = stops[i]; for (let j = n; j >= 0; j--) if (stops[j].m) { setTime(stops[j].m); break; } const a = P.lengthSq() ? P.clone() : camera.position.clone(), e = V(...s.p[0]), D = a.distanceTo(e); const via = !jump && s.via ? s.via.map(p => V(...p)) : []; if (!via.length && D > 16) { const m = a.clone().lerp(e, .5); m.y = Math.max(a.y, e.y, 12) + D * .10; via.push(m); }
    curveP = D > .3 ? crv([a, ...via, e]) : crv([e]); const LL = [L.lengthSq() ? L.clone() : look.clone(), ...(!jump && s.vl ? s.vl.map(p => V(...p)) : []), V(...s.l[0])]; curveL = LL[0].distanceTo(LL[LL.length - 1]) > .2 || LL.length > 2 ? crv(LL) : crv([V(...s.l[0])]); const len = curveP.getLength ? curveP.getLength() : 0; dur = Math.min(5.6, 1.1 + len * (len > 25 ? .082 : .13)); t = 0; phase = 0; off.x = off.y = 0; el.classList.add('mv'); fill(); }
  let fov0 = 55; const fit = () => { const f = Math.min(78, Math.max(fov0, 2 * Math.atan(Math.tan(fov0 * Math.PI / 360) * Math.min(1.7, 1.35 / camera.aspect)) * 180 / Math.PI)); if (Math.abs(camera.fov - f) > .01) { camera.fov = f; camera.updateProjectionMatrix(); } };
  function start() { fov0 = camera.fov; onStart(); P.set(0, 0, 0); L.set(0, 0, 0); const d = V(0, 0, 0); camera.getWorldDirection(d); look.copy(camera.position).addScaledVector(d, 20); P1.copy(camera.position); P2.copy(P1); L1.copy(look); L2.copy(look); orbit.enabled = false; el.hidden = false; document.body.classList.add('touring'); setPlay(true); music.play(); i = -1; go(0); q('.hknext').focus({ preventScroll: true }); }
  function stop() { if (i < 0) return; i = -1; el.hidden = true; document.body.classList.remove('touring'); big(false); music.stop(); camera.fov = fov0; camera.updateProjectionMatrix(); onEnd(); }
  const setPlay = v => { play = v; q('.hkplay').textContent = v ? 'השהה' : 'המשך'; }; const big = v => { q('.hkbig').hidden = !v; if (v) q('.hkbig img').src = q('.hkph img').src; };
  q('.hknext').onclick = () => go(i + 1); q('.hkprev').onclick = () => go(i - 1); q('.hkend').onclick = () => stop(); q('.hkplay').onclick = () => setPlay(!play); q('.hkph').onclick = () => { setPlay(false); big(true); }; q('.hkbig').onclick = () => big(false); const mb = q('.hkmus'), ml = () => { mb.textContent = music.on ? '🔊' : '🔇'; mb.setAttribute('aria-pressed', music.on); }; mb.onclick = () => { music.set(!music.on); ml(); }; ml();
  let dn = null; dom.addEventListener('pointerdown', e => { if (i < 0) return; dn = [e.clientX, e.clientY, off.x, off.y]; off.held = true; }); addEventListener('pointermove', e => { if (!dn) return; off.x = dn[2] + (e.clientX - dn[0]) * .0036; off.y = Math.max(-.7, Math.min(.7, dn[3] + (e.clientY - dn[1]) * .0030)); off.idle = 0; }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { dn = null; off.held = false; });
  addEventListener('keydown', e => { if (i < 0) return; if (e.code === 'Escape') { if (!q('.hkbig').hidden) big(false); else stop(); } if (e.code === 'ArrowLeft') go(i + 1); if (e.code === 'ArrowRight') go(i - 1); if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setPlay(!play); } });
  const sph = new THREE.Spherical(), dv = V(0, 0, 0);
  return { start, stop, go, get on() { return i >= 0; }, get i() { return i; }, get phase() { return phase; }, update(dt) { if (i < 0) return; fit(); const s = stops[i];
    if (phase === 0) { t += dt; const k = Math.min(1, t / dur), e = ease(k); curveP.getPointAt(e, P); curveL.getPointAt(Math.min(1, ease(Math.min(1, k * 1.04))), L); if (k >= 1) { phase = 1; t = 0; curveP = crv(s.p); curveL = crv(s.l); el.classList.remove('mv'); } }
    else { const D = s.d || 10; if (play && !off.held && off.idle > .8) t += dt; const k = Math.min(1, t / D), e = soft(k); curveP.getPointAt(e, P); curveL.getPointAt(e, L); seg[i].firstChild.style.transform = `scaleX(${k})`; if (k >= 1 && play && !off.held) { if (i < stops.length - 1) go(i + 1); else setPlay(false); } }
    off.idle += dt; if (!off.held && off.idle > 3) { const f = Math.exp(-dt * 1.6); off.x *= f; off.y *= f; }
    { const f = 1 - Math.exp(-dt * 6.5); P1.lerp(P, f); P2.lerp(P1, f); L1.lerp(L, f); L2.lerp(L1, f); }      // two soft followers: the camera never starts or stops with a jerk
    look.copy(L2); camera.position.copy(P2); dv.copy(L2).sub(P2); sph.setFromVector3(dv); sph.theta += off.x; sph.phi = Math.max(.15, Math.min(2.6, sph.phi - off.y)); dv.setFromSpherical(sph); camera.lookAt(dv.add(P)); } };
}
