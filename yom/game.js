// יום בשבט הנשיא — walk around the tribe model, shoot hoops, score goals, find tribe emblems, build a structure.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH, StaticGeometryGenerator } from 'three-mesh-bvh';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const B = (x, y, z = 0) => new THREE.Vector3(x, z, -y);          // Blender coords (x, y, up) -> three
const $ = s => document.querySelector(s);
const touch = matchMedia('(pointer:coarse)').matches; if (touch) document.body.classList.add('touch');

/* ---------------- renderer / scene ---------------- */
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' });
let PR = Math.min(devicePixelRatio, 1.25); renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 420);
const hemi = new THREE.HemisphereLight('#dcecff', '#8a6a4a', 1.0); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1dc', 2.6); sun.castShadow = true;
sun.shadow.mapSize.set(touch ? 1024 : 1536, touch ? 1024 : 1536);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 140 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color('#5d9be0') }, bot: { value: new THREE.Color('#dbe9f5') } },
  vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 p; void main(){ gl_FragColor = vec4(mix(bot, top, pow(max(p.y,0.),.55)),1.); }' });
scene.add(new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), skyMat));
scene.fog = new THREE.Fog('#cfe0ee', 70, 360);

/* ---------------- audio (synthesized) ---------------- */
let AC = null;
function tone(f, d = .15, type = 'sine', vol = .2, slide = 0) {
  if (!AC) return; const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + .02);
}
const sfx = {
  bounce: v => tone(120, .12, 'sine', Math.min(.35, v * .05), -60), pick: () => { tone(880, .1, 'triangle', .15); setTimeout(() => tone(1320, .14, 'triangle', .12), 80); },
  score: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, .22, 'triangle', .16), i * 90)),
  kick: () => tone(90, .1, 'square', .12, -40), step: () => tone(60 + Math.random() * 20, .05, 'triangle', .04), talk: () => tone(420 + Math.random() * 120, .05, 'square', .03),
  build: () => { tone(200, .08, 'square', .1); setTimeout(() => tone(150, .1, 'square', .1), 90); },
};

/* ---------------- HUD / missions ---------------- */
const M = {
  hoops: { t: 'קלע 3 סלים במגרש הכדורסל', n: 0, need: 3 },
  goal: { t: 'הבקע גול במגרש הכדורגל', n: 0, need: 1 },
  badges: { t: 'מצא 8 סמלי שבט שהתפזרו', n: 0, need: 8 },
  build: { t: 'בנה עם רוני מתקן מ-5 ענפים', n: 0, need: 5, locked: true },
  talk: { t: 'דבר עם שלושת המדריכים', n: 0, need: 3 },
};
function renderMissions() {
  $('#mlist').innerHTML = Object.values(M).map(m => `<li class="${m.n >= m.need ? 'done' : ''}">${m.t}${m.need > 1 ? ` (${Math.min(m.n, m.need)}/${m.need})` : ''}</li>`).join('');
}
let finished = false;
function progress(key, amt = 1) {
  const m = M[key]; if (m.n >= m.need) return; m.n += amt; renderMissions();
  if (m.n >= m.need) toast('משימה הושלמה!');
  if (!finished && Object.values(M).every(x => x.n >= x.need)) { finished = true; setTimeout(() => { $('#donetxt').textContent = 'קלעת, הבקעת, מצאת את כל הסמלים ובנית מתקן. השבט שלך.'; $('#done').style.display = 'flex'; sfx.score(); }, 1800); }
}
let toastT; function toast(s, ms = 1600) { const t = $('#toast'); t.textContent = s; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', ms); }
const promptEl = $('#prompt');
function setPrompt(s) { if (!s) { promptEl.style.display = 'none'; return; } promptEl.innerHTML = touch ? s : `${s}<kbd>E</kbd>`; promptEl.style.display = 'block'; }
$('#again').onclick = () => $('#done').style.display = 'none';

/* dialog */
let dialogQueue = [], dialogCb = null;
function say(who, lines, cb) { dialogQueue = lines.slice(); dialogCb = cb || null; $('#dialog .who').textContent = who; nextLine(); $('#dialog').style.display = 'block'; }
function nextLine() {
  if (!dialogQueue.length) { $('#dialog').style.display = 'none'; const c = dialogCb; dialogCb = null; c && c(); return; }
  $('#dialog .txt').textContent = dialogQueue.shift(); sfx.talk();
}
$('#dialog button').onclick = nextLine;
const dialogOpen = () => $('#dialog').style.display === 'block';

/* ---------------- characters: mannequin with real animations ---------------- */
let charSrc = null, realSrc = null;
const charReady = Promise.all([
  new Promise(res => new GLTFLoader().load('chars/Xbot.glb?v=4', g => { charSrc = g; res(); }, undefined, () => res())),
  new Promise(res => new GLTFLoader().load('chars/Michelle.glb?v=4', g => { realSrc = g; res(); }, undefined, () => res())),
]);
let realClips = null;
function clipsNoPos() {   // adapt the mannequin's animations to the realistic body: correct each bone for its different rest pose
  if (realClips) return realClips;
  const rest = (scene_) => { const m = {}; scene_.traverse(o => { if (o.isBone) m[o.name] = o.quaternion.clone(); }); return m; };
  const rs = rest(charSrc.scene), rt = rest(realSrc.scene), q = new THREE.Quaternion(), c = new THREE.Quaternion();
  realClips = charSrc.animations.filter(k => ['idle', 'walk', 'run', 'agree'].includes(k.name)).map(k => {
    const clip = k.clone();
    clip.tracks = clip.tracks.filter(t => t.name.endsWith('.quaternion')).map(t => {
      const bone = t.name.split('.')[0]; if (!rs[bone] || !rt[bone]) return t;
      c.copy(rt[bone]).multiply(rs[bone].clone().invert());
      const v = t.values.slice();
      for (let i = 0; i < v.length; i += 4) { q.fromArray(v, i); q.premultiply(c); q.toArray(v, i); }
      return new THREE.QuaternionKeyframeTrack(t.name, t.times, v);
    });
    return clip;
  });
  return realClips;
}
function makeChar(c) {
  if (!charSrc) return makePerson(c);
  const real = c.real && realSrc;
  const root = SkeletonUtils.clone(real ? realSrc.scene : charSrc.scene), g = new THREE.Group(); g.add(root);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), h = box.max.y - box.min.y, s = (c.height || 1.74) / h;
  root.scale.setScalar(s); root.position.y = -box.min.y * s;
  root.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; o.frustumCulled = false;
    if (real) { o.material = o.material.clone(); o.material.roughness = .8; if (c.tint) o.material.color.set(c.tint); return; }
    const joints = /Joints/i.test(o.material.name);
    o.material = new THREE.MeshStandardMaterial({ color: joints ? (c.joints || '#1d1d22') : (c.shirt || '#24407a'), roughness: joints ? .5 : .75, metalness: joints ? .2 : 0 });
  });
  let neck = null, hand = null; root.traverse(o => { if (/Neck$/.test(o.name)) neck = o; if (/RightHand$/.test(o.name)) hand = o; });
  if (neck) {
    const sc = new THREE.Mesh(new THREE.ConeGeometry(.09, .18, 3), new THREE.MeshStandardMaterial({ color: c.scarf || '#c8141e', roughness: .8 }));
    sc.scale.setScalar(1 / s); sc.rotation.x = Math.PI; sc.position.set(0, -.03 / s, .085 / s); neck.add(sc);
  }
  const mixer = new THREE.AnimationMixer(root), acts = {};
  for (const clip of (real ? clipsNoPos() : charSrc.animations)) acts[clip.name] = mixer.clipAction(clip);
  ['idle', 'walk', 'run'].forEach(n => { const a = acts[n]; if (a) { a.play(); a.setEffectiveWeight(n === 'idle' ? 1 : 0); } });
  g.userData = { mixer, acts, hand, w: { idle: 1, walk: 0, run: 0 }, rig: true };
  return g;
}
function animateChar(p, speed, dt) {
  const u = p.userData; if (!u.rig) return animatePerson(p, speed, dt);
  const want = speed < .2 ? 'idle' : speed < 4.6 ? 'walk' : 'run';
  for (const n of ['idle', 'walk', 'run']) { u.w[n] += ((n === want ? 1 : 0) - u.w[n]) * Math.min(1, dt * 8); u.acts[n]?.setEffectiveWeight(u.w[n]); }
  if (u.acts.walk) u.acts.walk.timeScale = THREE.MathUtils.clamp(speed / 1.6, .7, 1.6);
  if (u.acts.run) u.acts.run.timeScale = THREE.MathUtils.clamp(speed / 5.5, .8, 1.3);
  u.mixer.update(dt);
}
function gesture(p, name) {
  const u = p.userData; if (!u.rig || !u.acts[name]) return; const a = u.acts[name];
  a.reset(); a.setLoop(THREE.LoopOnce, 1); a.setEffectiveWeight(1); a.fadeIn(.2); a.play(); setTimeout(() => a.fadeOut(.3), 1400);
}

/* ---------------- fallback blocky people ---------------- */
function makePerson(c) {
  const g = new THREE.Group(), m = col => new THREE.MeshStandardMaterial({ color: col, roughness: .8 });
  const skin = m(c.skin || '#e0b48a'), shirt = m(c.shirt || '#24407a'), pants = m(c.pants || '#3a3a40'), hair = m(c.hair || '#2a1a10');
  const box = (w, h, d, mat) => { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); me.castShadow = true; return me; };
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * .12, .82, 0); const leg = box(.17, .8, .2, pants); leg.position.y = -.4; pivot.add(leg);
    const shoe = box(.19, .1, .28, m('#f2f2f2')); shoe.position.set(0, -.78, .04); pivot.add(shoe); g.add(pivot); legs.push(pivot);
    const ap = new THREE.Group(); ap.position.set(s * .32, 1.42, 0); const arm = box(.14, .62, .16, shirt); arm.position.y = -.3; ap.add(arm);
    const hand = box(.13, .13, .14, skin); hand.position.y = -.66; ap.add(hand); g.add(ap); arms.push(ap);
  }
  const torso = box(.5, .64, .28, shirt); torso.position.y = 1.15; g.add(torso);
  const scarf = new THREE.Mesh(new THREE.ConeGeometry(.16, .3, 3), m(c.scarf || '#c8141e')); scarf.rotation.x = Math.PI; scarf.position.set(0, 1.33, .15); g.add(scarf);
  const head = box(.36, .38, .34, skin); head.position.y = 1.68; g.add(head);
  const hr = box(.38, .13, .36, hair); hr.position.y = 1.86; g.add(hr);
  const back = box(.38, .25, .08, hair); back.position.set(0, 1.74, -.15); g.add(back);
  for (const s of [-1, 1]) { const e = box(.05, .06, .02, m('#111')); e.position.set(s * .08, 1.71, .175); g.add(e); }
  g.userData = { legs, arms, phase: 0 };
  return g;
}
function animatePerson(p, speed, dt) {
  const u = p.userData; u.phase += dt * (4 + speed * 1.6) * (speed > .1 ? 1 : 0);
  const a = speed > .1 ? Math.sin(u.phase) * Math.min(.9, .25 + speed * .1) : 0;
  u.legs[0].rotation.x = THREE.MathUtils.lerp(u.legs[0].rotation.x, a, .3); u.legs[1].rotation.x = THREE.MathUtils.lerp(u.legs[1].rotation.x, -a, .3);
  if (!u.holding) { u.arms[0].rotation.x = THREE.MathUtils.lerp(u.arms[0].rotation.x, -a * .8, .3); u.arms[1].rotation.x = THREE.MathUtils.lerp(u.arms[1].rotation.x, a * .8, .3); }
  else { u.arms[0].rotation.x = u.arms[1].rotation.x = -1.1; }
}
function label(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = 'rgba(17,17,17,.82)'; x.fillRect(0, 8, 256, 48); x.fillStyle = '#c8141e'; x.fillRect(250, 8, 6, 48);
  x.font = '700 30px Rubik, Arial'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(text, 128, 43);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.set(1.1, .28, 1); s.renderOrder = 9; return s;
}

/* ---------------- world loading ---------------- */
let collider = null, bvh = null;
const loadEl = $('#load');
new GLTFLoader().load('tribe.glb?v=4', g => {
  loadEl.textContent = 'מכין את השבט…';
  setTimeout(() => buildWorld(g.scene), 30);
}, e => { if (e.total) loadEl.textContent = `טוען את השבט ${Math.round(e.loaded / e.total * 100)}%`; }, err => { loadEl.textContent = 'השבט לא נטען. בודקים את החיבור לאינטרנט ומרעננים.'; console.error(err); });

function buildWorld(root) {
  root.updateMatrixWorld(true);
  // collision: one BVH over all static geometry
  const gen = new StaticGeometryGenerator(root); gen.attributes = ['position'];
  const cg = gen.generate(); bvh = new MeshBVH(cg); cg.boundsTree = bvh;
  collider = new THREE.Mesh(cg); collider.visible = false;
  // rendering: merge meshes per material (far fewer draw calls)
  const groups = new Map();
  root.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.length > 1) return;
    const mat = mats[0]; let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (geo.index) geo = geo.toNonIndexed();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const keep = mat.map ? ['position', 'normal', 'uv'] : ['position', 'normal'];
    for (const k of Object.keys(geo.attributes)) if (!keep.includes(k)) geo.deleteAttribute(k);
    if (mat.map && !geo.attributes.uv) return;
    const key = mat.uuid; if (!groups.has(key)) groups.set(key, { mat, geos: [] }); groups.get(key).geos.push(geo);
  });
  for (const { mat, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    mat.side = THREE.DoubleSide; if (mat.map) mat.map.anisotropy = 4;
    const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
  }
  addGameObjects().then(() => { buildMinimap(); renderMissions(); });
  const go = $('#go'); go.disabled = false; go.textContent = 'יוצאים לשבט'; loadEl.textContent = '';
  go.onclick = () => { $('#start').style.display = 'none'; AC = AC || new (window.AudioContext || window.webkitAudioContext)(); started = true; setTimeout(() => say('נועה', ['ברוך הבא לשבט! היום יש לנו מלא מה לעשות.', 'תסתכל על רשימת המשימות למעלה. רוני מחכה ליד ערימת הענפים, ושירה במגרש.']), 600); };
  if (!touch) $('#keys').style.display = 'block'; else $('#keys').textContent = 'ג׳ויסטיק משמאל ללכת · גוררים בצד ימין כדי להסתובב';
}

/* ---------------- game objects ---------------- */
const player = new THREE.Group(); let body = new THREE.Group(); player.add(body); body.position.y = -1.45; scene.add(player);
player.position.copy(B(-17.5, -30.5, 1.5)); let yaw = 0, pitch = .2, camDist = 4.3;   // facing north (into the tribe)
const cap = { r: .35, seg: new THREE.Line3(new THREE.Vector3(), new THREE.Vector3(0, -1.1, 0)) };
const vel = new THREE.Vector3(); let onGround = false, started = false;

const npcs = [];
function addNPC(name, pos, look, lines, c) {
  const p = makeChar(c); p.position.copy(pos); p.rotation.y = look; scene.add(p);
  const l = label(name); l.position.y = 2.1; p.add(l); npcs.push({ name, p, lines, talked: false }); return npcs[npcs.length - 1];
}
const balls = [];
function makeBall(kind, pos) {
  const r = kind === 'basket' ? .12 : .11, tex = document.createElement('canvas'); tex.width = 128; tex.height = 64; const x = tex.getContext('2d');
  if (kind === 'basket') { x.fillStyle = '#d4691e'; x.fillRect(0, 0, 128, 64); x.strokeStyle = '#2a1408'; x.lineWidth = 3; [[0, 32, 128, 32], [32, 0, 32, 64], [96, 0, 96, 64]].forEach(([a, b, c2, d]) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c2, d); x.stroke(); }); }
  else { x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#111'; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(10 + i * 22, i % 2 ? 18 : 46, 8, 0, 7); x.fill(); } }
  const m = new THREE.Mesh(new THREE.SphereGeometry(kind === 'basket' ? .12 : .11, 20, 14), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(tex), roughness: .7 }));
  m.scale.setScalar(kind === 'basket' ? 1 : 1.0); m.castShadow = true; m.position.copy(pos); scene.add(m);
  const b = { kind, m, r: kind === 'basket' ? .12 : .11, v: new THREE.Vector3(), home: pos.clone(), held: false, lastScore: 0, prevY: pos.y };
  b.r = kind === 'basket' ? .12 : .11; balls.push(b); return b;
}
// basketball rims (on top of the hoops from the SketchUp map) and soccer goals
const rims = [B(-13.47, 5.8, 3.12), B(6.54, 5.8, 3.12)];   // in front of the backboards measured in the model (x -13.854 / 6.919)
function addRim(c, dir) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.23, .018, 8, 28), new THREE.MeshStandardMaterial({ color: '#e05a1a', metalness: .5, roughness: .4 }));
  ring.rotation.x = Math.PI / 2; ring.position.copy(c); scene.add(ring);
  const net = new THREE.Mesh(new THREE.CylinderGeometry(.23, .15, .4, 14, 3, true), new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: .7 }));
  net.position.copy(c).add(new THREE.Vector3(0, -.2, 0)); scene.add(net);
  const board = new THREE.Mesh(new THREE.BoxGeometry(.05, 1.05, 1.8), new THREE.MeshStandardMaterial({ color: '#f2f2f0', roughness: .4 }));
  board.position.copy(c).add(new THREE.Vector3(-dir * .38, .5, 0));   // invisible: the model already has the board
    return { c, net, boardX: board.position.x, dir };
}
const rimObjs = [addRim(rims[0], 1), addRim(rims[1], -1)];
const goals = [{ x: -18.15, dir: 1 }, { x: 7.75, dir: -1 }];   // blender x of goal lines; soccer centre y 22.9

// tribe emblems
const badges = [];
function makeBadge(pos) {
  const g = new THREE.Group(), sh = new THREE.Shape(); sh.moveTo(0, .32); sh.lineTo(.3, -.2); sh.lineTo(-.3, -.2); sh.closePath();
  const tri = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: '#c8141e', roughness: .5 }));
  tri.position.z = -.03; g.add(tri);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(.05, .34, .08), new THREE.MeshStandardMaterial({ color: '#1e8a3c' })); leaf.position.y = -.02; g.add(leaf);
  const edge = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .07, bevelEnabled: false }), new THREE.MeshBasicMaterial({ color: '#ffd23f', wireframe: true })); edge.position.z = -.035; g.add(edge);
  g.position.copy(pos); g.traverse(o => o.castShadow = true); scene.add(g); badges.push({ g, got: false, base: pos.y });
}
// branch quest
const pile = B(17.5, 28), buildSpot = B(25.0, 19.8);
let carrying = null, structure = null, questOn = false;
const ringMark = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.9, 40), new THREE.MeshBasicMaterial({ color: '#c8141e', transparent: true, opacity: .0, side: THREE.DoubleSide }));
ringMark.rotation.x = -Math.PI / 2; ringMark.position.copy(buildSpot).add(new THREE.Vector3(0, .03, 0)); scene.add(ringMark);
const woodMat = new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: .9 });
function pole(len, r = .075) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 7), woodMat); m.castShadow = true; return m; }
function growStructure(step) {
  if (!structure) { structure = new THREE.Group(); structure.position.copy(buildSpot); scene.add(structure); }
  const H = 3.6, S = 1.35;
  if (step <= 4) {   // four leaning legs of a lashed tower
    const sx = [1, -1, -1, 1][step - 1], sz = [1, 1, -1, -1][step - 1];
    const p = pole(H + .3); p.position.set(sx * S * .8, H / 2, sz * S * .8); p.rotation.set(sz * -.12, 0, sx * .12); structure.add(p);
    const lash = new THREE.Mesh(new THREE.TorusGeometry(.07, .02, 6, 10), new THREE.MeshStandardMaterial({ color: '#d8c79a' })); lash.position.set(sx * S * .62, H * .55, sz * S * .62); lash.rotation.x = Math.PI / 2; structure.add(lash);
  } else {           // platform, rails and the tribe flag
    for (let i = 0; i < 6; i++) { const b = pole(1.9, .045); b.rotation.z = Math.PI / 2; b.position.set(0, H * .62, -.75 + i * .3); structure.add(b); }
    for (const s of [-1, 1]) { const r = pole(2.0, .04); r.rotation.z = Math.PI / 2; r.position.set(0, H * .95, s * .85); structure.add(r); }
    const mast = pole(2.2, .04); mast.position.set(.6, H + .9, .6); structure.add(mast);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(.9, .55), new THREE.MeshStandardMaterial({ color: '#c8141e', side: THREE.DoubleSide })); fl.position.set(1.05, H + 1.7, .6); structure.add(fl); structure.userData.flag = fl;
  }
}

async function addGameObjects() {
  scene.add(collider);
  await charReady;
  player.remove(body); body = makeChar({ real: true, height: 1.72 }); body.position.y = -1.45; player.add(body);
  makeBall('basket', B(-5.2, 3.2, .5)); makeBall('basket', B(-9, 8.5, .5)); makeBall('soccer', B(-5.2, 22.9, .5));
  [[-25, 13.2], [-32.3, -12], [5, -22], [28, -25], [29.6, 31.2], [-10, 33.2], [0, -8], [22.6, -11]].forEach(([x, y]) => makeBadge(B(x, y, 1.1)));
  addNPC('נועה', B(-15.2, -21.5), Math.PI * .85, null, { real: true, height: 1.66, tint: '#f0e4dc' });
  addNPC('שירה', B(10.6, -2.8), -Math.PI / 2, null, { real: true, height: 1.64, tint: '#fff0e0' });
  addNPC('רוני', B(21.2, 25.6), Math.PI * .2, null, { real: true, height: 1.68, tint: '#e6eef8' });
  npcs.forEach(n => n.p.position.y = 0);
}

/* ---------------- minimap ---------------- */
let mapBase = null;
function buildMinimap() {
  const rt = new THREE.WebGLRenderTarget(300, 300), oc = new THREE.OrthographicCamera(-37, 37, 37, -37, 1, 200);
  oc.position.set(0, 100, 0); oc.up.set(0, 0, -1); oc.lookAt(0, 0, 0);
  const fog = scene.fog; scene.fog = null; player.visible = false;
  renderer.setRenderTarget(rt); renderer.render(scene, oc); renderer.setRenderTarget(null);
  scene.fog = fog; player.visible = true;
  const px = new Uint8Array(300 * 300 * 4); renderer.readRenderTargetPixels(rt, 0, 0, 300, 300, px);
  const img = new ImageData(300, 300);
  for (let y = 0; y < 300; y++) img.data.set(px.subarray((299 - y) * 1200, (300 - y) * 1200), y * 1200);
  mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = 300; mapBase.getContext('2d').putImageData(img, 0, 0);
}
const mctx = $('#map').getContext('2d');
const toMap = v => [(v.x + 37) / 74 * 300, (v.z + 37) / 74 * 300];
function drawMap() {
  if (!mapBase) return; mctx.drawImage(mapBase, 0, 0); mctx.fillStyle = 'rgba(0,0,0,.18)'; mctx.fillRect(0, 0, 300, 300);
  const dot = (v, col, r = 5) => { const [x, y] = toMap(v); mctx.fillStyle = col; mctx.beginPath(); mctx.arc(x, y, r, 0, 7); mctx.fill(); mctx.lineWidth = 2; mctx.strokeStyle = '#000'; mctx.stroke(); };
  badges.forEach(b => !b.got && dot(b.g.position, '#ffd23f', 4));
  npcs.forEach(n => dot(n.p.position, '#2f6fff', 5));
  if (questOn && M.build.n < 5) dot(carrying ? buildSpot : pile, '#c8141e', 6);
  const [x, y] = toMap(player.position); mctx.save(); mctx.translate(x, y); mctx.rotate(-yaw + Math.PI);
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#000'; mctx.lineWidth = 2; mctx.beginPath(); mctx.moveTo(0, -10); mctx.lineTo(7, 7); mctx.lineTo(0, 3); mctx.lineTo(-7, 7); mctx.closePath(); mctx.fill(); mctx.stroke(); mctx.restore();
}

/* ---------------- input ---------------- */
const keys = {};
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyE' && !e.repeat) actionDown(); if (e.code === 'Space') { e.preventDefault(); jump(); } if ((e.code === 'Enter' || e.code === 'Space') && dialogOpen()) nextLine(); });
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyE') actionUp(); });
let drag = null;
canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!drag) return; yaw -= (e.clientX - drag.x) * .005; pitch = THREE.MathUtils.clamp(pitch + (e.clientY - drag.y) * .004, -.15, 1.2); drag = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', () => drag = null);
addEventListener('wheel', e => camDist = THREE.MathUtils.clamp(camDist + e.deltaY * .005, 2.5, 14));
// touch: joystick + look area + buttons
const joy = { x: 0, y: 0, id: null }, joyEl = $('#joy'), knob = joyEl.querySelector('i'); let look = null;
joyEl.addEventListener('touchstart', e => { const t = e.changedTouches[0]; joy.id = t.identifier; e.preventDefault(); }, { passive: false });
addEventListener('touchmove', e => {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) { const r = joyEl.getBoundingClientRect(); let dx = (t.clientX - r.left - r.width / 2) / (r.width / 2), dy = (t.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } joy.x = dx; joy.y = dy; knob.style.transform = `translate(${dx * 38}px,${dy * 38}px)`; }
    else if (look && t.identifier === look.id) { yaw -= (t.clientX - look.x) * .007; pitch = THREE.MathUtils.clamp(pitch + (t.clientY - look.y) * .005, -.15, 1.2); look.x = t.clientX; look.y = t.clientY; }
  }
}, { passive: true });
addEventListener('touchend', e => { for (const t of e.changedTouches) { if (t.identifier === joy.id) { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; } if (look && t.identifier === look.id) look = null; } });
canvas.addEventListener('touchstart', e => { const t = e.changedTouches[0]; if (t.clientX > innerWidth * .4) look = { id: t.identifier, x: t.clientX, y: t.clientY }; }, { passive: true });
$('#bAct').addEventListener('touchstart', e => { e.preventDefault(); actionDown(); }, { passive: false });
$('#bAct').addEventListener('touchend', e => { e.preventDefault(); actionUp(); }, { passive: false });
$('#bJump').addEventListener('touchstart', e => { e.preventDefault(); jump(); }, { passive: false });
let evening = false;
$('#bTime').onclick = () => { evening = !evening; $('#bTime').textContent = evening ? 'יום' : 'ערב'; setTime(); };
$('#bView').onclick = () => { camDist = camDist > 3.5 ? 2.6 : camDist > 2.2 ? 7 : 4.3; };
function setTime() {
  if (evening) { sun.color.set('#ffb070'); sun.intensity = 2.1; hemi.intensity = .85; hemi.color.set('#9fb4e8'); skyMat.uniforms.top.value.set('#2a3b78'); skyMat.uniforms.bot.value.set('#f0a070'); scene.fog.color.set('#c99a80'); renderer.toneMappingExposure = 1.3; }
  else { sun.color.set('#fff1dc'); sun.intensity = 2.6; hemi.intensity = 1.0; hemi.color.set('#dcecff'); skyMat.uniforms.top.value.set('#5d9be0'); skyMat.uniforms.bot.value.set('#dbe9f5'); scene.fog.color.set('#cfe0ee'); renderer.toneMappingExposure = 1; }
}
function jump() { if (dialogOpen()) return; if (onGround) { vel.y = 6.2; onGround = false; } }

/* ---------------- actions ---------------- */
let held = null, charging = false, charge = 0, chargeDir = 1, current = null;
const fwd = () => new THREE.Vector3(Math.sin(body.rotation.y), 0, Math.cos(body.rotation.y));
function nearest() {
  const P = player.position, out = [];
  for (const n of npcs) out.push({ d: n.p.position.distanceTo(P.clone().setY(n.p.position.y)), type: 'npc', o: n, txt: `לדבר עם ${n.name}` });
  if (!held) for (const b of balls) if (!b.held) { const d = b.m.position.distanceTo(P.clone().setY(b.m.position.y)); if (b.kind === 'basket') out.push({ d: d + .1, type: 'ball', o: b, txt: 'להרים את הכדור' }); else out.push({ d, type: 'kick', o: b, txt: 'לבעוט' }); }
  if (questOn && !carrying && M.build.n < 5) out.push({ d: P.distanceTo(pile.clone().setY(P.y)) - 1.6, type: 'pile', txt: 'לקחת ענף' });
  if (carrying) out.push({ d: P.distanceTo(buildSpot.clone().setY(P.y)) - 1.4, type: 'build', txt: 'להניח את הענף במתקן' });
  if (held) out.push({ d: 0, type: 'shoot', txt: nearRim() ? 'להחזיק ולשחרר לזריקה לסל' : 'להחזיק ולשחרר לזריקה' });
  out.sort((a, b) => a.d - b.d); const n = out[0];
  return n && n.d < 1.9 ? n : null;
}
function nearRim() { let best = null; for (const r of rimObjs) { const d = r.c.distanceTo(player.position.clone().setY(r.c.y)); if (d < 9.5 && (!best || d < best.d)) best = { r, d }; } return best; }
function actionDown() {
  if (!started || finished && $('#done').style.display === 'flex') return;
  if (dialogOpen()) { nextLine(); return; }
  if (!current) return;
  const t = current.type;
  if (t === 'npc') talk(current.o);
  else if (t === 'ball') { held = current.o; held.held = true; body.userData.holding = true; sfx.pick(); }
  else if (t === 'kick') { const b = current.o, f = b.m.position.clone().sub(player.position).setY(0); if (f.lengthSq() < .01) f.copy(fwd()); f.normalize().lerp(fwd(), .35).normalize(); b.v.copy(f.multiplyScalar(13)).add(new THREE.Vector3(0, 3.2, 0)); sfx.kick(); }
  else if (t === 'shoot') { charging = true; charge = 0; chargeDir = 1; $('#power').style.display = 'block'; }
  else if (t === 'pile') { carrying = pole(2.4, .045); carrying.rotation.z = Math.PI / 2.3; carrying.position.set(0, -.15, -.05); player.add(carrying); sfx.pick(); toast('ענף על הכתף'); }
  else if (t === 'build') { player.remove(carrying); carrying = null; M.build.n++; renderMissions(); growStructure(M.build.n); sfx.build();
    if (M.build.n >= 5) { toast('המתקן עומד!'); progress('build', 0); setTimeout(() => say('רוני', ['וואו, תראה את זה! מתקן אמיתי, עם דגל של השבט.', 'תודה ענקית. בלעדיך זה היה לוקח לי עד הלילה.']), 700); }
    else toast(`${M.build.n} מתוך 5 ענפים`); }
}
function actionUp() {
  if (!charging || !held) return; charging = false; $('#power').style.display = 'none';
  const b = held; held = null; b.held = false; body.userData.holding = false;
  const start = player.position.clone().add(new THREE.Vector3(0, .35, 0)).add(fwd().multiplyScalar(.45)); b.m.position.copy(start);
  const nr = nearRim();
  if (nr) {
    const miss = Math.abs(charge - .67);              // sweet spot in the middle-right of the bar
    const target = nr.r.c.clone(), err = Math.max(0, miss - .1) * 4.0;
    const side = new THREE.Vector3(-(target.z - start.z), 0, target.x - start.x).normalize();
    target.addScaledVector(side, (Math.random() - .5) * err * 1.4).add(new THREE.Vector3(0, 0, 0));
    const along = target.clone().sub(start).setY(0).normalize(); target.addScaledVector(along, (charge - .67) * 2.2);
    const T = .78 + nr.d * .075, d = target.clone().sub(start);
    b.v.set(d.x / T, (d.y + .5 * 9.8 * T * T) / T, d.z / T);
  } else { b.v.copy(fwd().multiplyScalar(4 + charge * 9)).add(new THREE.Vector3(0, 3 + charge * 4, 0)); }
  sfx.kick();
}
function talk(n) {
  const first = !n.talked; gesture(n.p, 'agree');
  if (n.name === 'נועה') say('נועה', first ? ['היי! אני נועה, מדריכה בשכבה.', 'מישהו פיזר את סמלי השבט בכל המקום. יש 8 כאלה, אדומים עם עלה ירוק. המפה למעלה מראה איפה הם.'] : [M.badges.n >= 8 ? 'מצאת את כולם! אלוף.' : `מצאת כבר ${M.badges.n} מתוך 8. תמשיך לחפש, הם מסומנים בצהוב במפה.`]);
  else if (n.name === 'שירה') say('שירה', first ? ['מה קורה? בוא נראה אותך קולע.', 'תרים כדור במגרש הכדורסל, תעמוד מול הסל ותחזיק את הכפתור. משחררים כשהפס נכנס למסגרת האדומה.', 'ובמגרש הכדורגל יש כדור. אפשר פשוט ללכת לתוכו כדי לכדרר, או לבעוט חזק עם כפתור הפעולה.'] : [M.hoops.n >= 3 ? 'שלושה סלים! מקום בנבחרת השבט מובטח.' : `קלעת ${M.hoops.n}. עוד ${3 - M.hoops.n} וסיימת.`]);
  else if (n.name === 'רוני') {
    if (first) say('רוני', ['אני בונה מתקן לפעולה של מחר, ואין לי ידיים לכל הענפים.', 'תביא לי 5 ענפים מהערימה כאן, אחד אחד, ותניח אותם בעיגול האדום.'], () => { questOn = true; ringMark.material.opacity = .85; M.build.locked = false; renderMissions(); });
    else say('רוני', [M.build.n >= 5 ? 'המתקן מדהים. נראה אותך מטפס עליו.' : `עוד ${5 - M.build.n} ענפים ואנחנו מסיימים.`]);
  }
  if (first) { n.talked = true; progress('talk'); }
}

/* ---------------- physics ---------------- */
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpBox = new THREE.Box3(), seg = new THREE.Line3();
function movePlayer(dt) {
  let ix = 0, iz = 0;
  if (!dialogOpen()) {
    if (keys.KeyW || keys.ArrowUp) iz -= 1; if (keys.KeyS || keys.ArrowDown) iz += 1;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1; if (keys.KeyD || keys.ArrowRight) ix += 1;
    ix += joy.x; iz += joy.y;
  }
  const len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; }
  const run = keys.ShiftLeft || keys.ShiftRight || Math.hypot(joy.x, joy.y) > .92;
  const speed = (run ? 6.2 : 3.4) * Math.min(1, Math.hypot(ix, iz));
  const dir = new THREE.Vector3(ix, 0, iz).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  if (speed > .05) { dir.normalize(); player.position.addScaledVector(dir, speed * dt); const target = Math.atan2(dir.x, dir.z); let dy = target - body.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); body.rotation.y += dy * Math.min(1, dt * 12); }
  vel.y += onGround ? 0 : -18 * dt; player.position.addScaledVector(vel, dt);
  player.updateMatrixWorld();
  tmpBox.makeEmpty(); seg.copy(cap.seg); seg.start.applyMatrix4(player.matrixWorld); seg.end.applyMatrix4(player.matrixWorld);
  tmpBox.expandByPoint(seg.start); tmpBox.expandByPoint(seg.end); tmpBox.min.addScalar(-cap.r); tmpBox.max.addScalar(cap.r);
  bvh.shapecast({ intersectsBounds: box => box.intersectsBox(tmpBox), intersectsTriangle: tri => {
    const dist = tri.closestPointToSegment(seg, tmpV, tmpV2);
    if (dist < cap.r) { const depth = cap.r - dist, n = tmpV2.sub(tmpV).normalize(); seg.start.addScaledVector(n, depth); seg.end.addScaledVector(n, depth); }
  } });
  const delta = tmpV.copy(seg.start).sub(player.position);
  onGround = delta.y > Math.abs(dt * vel.y * .25);
  const off = Math.max(0, delta.length() - 1e-5); delta.normalize().multiplyScalar(off); player.position.add(delta);
  if (!onGround) { delta.normalize(); vel.addScaledVector(delta, -delta.dot(vel)); } else vel.set(0, 0, 0);
  if (player.position.y < -10) { player.position.copy(B(-17.5, -30.5, 1.5)); vel.set(0, 0, 0); }
  animateChar(body, onGround ? speed : 0, dt);
  if (speed > .5 && onGround) { stepT -= dt * speed; if (stepT < 0) { stepT = 1.3; sfx.step(); } }
  return speed;
}
let stepT = 0;
const cp = { point: new THREE.Vector3(), distance: 0 };
function stepBall(b, dt) {
  if (b.held) { const hd = body.userData.hand; if (hd) { hd.getWorldPosition(b.m.position); b.m.position.add(fwd().multiplyScalar(.1)); } else b.m.position.copy(player.position).add(new THREE.Vector3(0, -.15, 0)).add(fwd().multiplyScalar(.42)); b.v.set(0, 0, 0); return; }
  const n = 3; dt /= n;
  for (let k = 0; k < n; k++) {
    b.prevY = b.m.position.y;
    b.v.y -= 9.8 * dt; b.m.position.addScaledVector(b.v, dt);
    const nearHoop = rimObjs.some(r => Math.hypot(b.m.position.x - r.c.x, b.m.position.z - r.c.z) < 1.3 && b.m.position.y > 2.4);
    const hit = nearHoop ? null : bvh.closestPointToPoint(b.m.position, cp, 0, b.r);
    if (hit && hit.distance < b.r) {
      const nrm = tmpV.copy(b.m.position).sub(hit.point); if (nrm.lengthSq() < 1e-8) nrm.set(0, 1, 0); nrm.normalize();
      b.m.position.copy(hit.point).addScaledVector(nrm, b.r);
      const vn = b.v.dot(nrm);
      if (vn < 0) { b.v.addScaledVector(nrm, -(1 + (b.kind === 'basket' ? .72 : .55)) * vn); if (-vn > 1.2) sfx.bounce(-vn); if (nrm.y > .6) { b.v.x *= .985; b.v.z *= .985; } }
    }
    for (const r of rimObjs) {   // rim ring + backboard
      const c = r.c, h = tmpV2.set(b.m.position.x - c.x, 0, b.m.position.z - c.z), hl = h.length();
      const closest = c.clone().add(hl > 1e-6 ? h.multiplyScalar(.23 / hl) : new THREE.Vector3(.23, 0, 0));
      const d = b.m.position.distanceTo(closest);
      if (d < b.r + .02) { const nn = b.m.position.clone().sub(closest).normalize(); b.m.position.copy(closest).addScaledVector(nn, b.r + .02); const vn = b.v.dot(nn); if (vn < 0) b.v.addScaledVector(nn, -1.6 * vn); sfx.bounce(2); }
      if (Math.abs(b.m.position.x - r.boardX) < b.r + .03 && Math.abs(b.m.position.z - c.z) < .9 && b.m.position.y > c.y - .05 && b.m.position.y < c.y + 1.05) { b.m.position.x = r.boardX + r.dir * (b.r + .03); b.v.x = Math.abs(b.v.x) * r.dir * .6; sfx.bounce(3); }
      // score: falling through the ring
      if (b.kind === 'basket' && b.prevY >= c.y && b.m.position.y < c.y && Math.hypot(b.m.position.x - c.x, b.m.position.z - c.z) < .2 && performance.now() - b.lastScore > 1500) {
        b.lastScore = performance.now(); sfx.score(); toast('סל!'); progress('hoops'); gesture(body, 'agree'); r.net.scale.set(1.15, .8, 1.15); setTimeout(() => r.net.scale.set(1, 1, 1), 250);
      }
    }
  }
  if (b.kind === 'soccer') {
    const P = player.position, feet = P.clone().setY(P.y - 1.4), d = b.m.position.distanceTo(feet.setY(b.m.position.y));
    if (d < .55 && b.m.position.y < P.y - .9) { const push = b.m.position.clone().sub(P).setY(0).normalize(); b.v.x = push.x * 5.5; b.v.z = push.z * 5.5; }
    const bx = b.m.position.x, by = -b.m.position.z;   // blender coords
    for (const g of goals) if ((g.dir > 0 ? bx < g.x - .1 : bx > g.x + .1) && Math.abs(by - 22.9) < 1.45 && b.m.position.y < 2 && performance.now() - b.lastScore > 3000) {
      b.lastScore = performance.now(); sfx.score(); toast('גול!'); progress('goal');
      setTimeout(() => { b.m.position.copy(b.home); b.v.set(0, 0, 0); }, 1800);
    }
  }
  if (b.m.position.y < -5 || b.m.position.distanceTo(b.home) > 80) { b.m.position.copy(b.home); b.v.set(0, 0, 0); }
  b.m.rotation.x += b.v.z * dt * 3 * n; b.m.rotation.z -= b.v.x * dt * 3 * n;
}

/* ---------------- camera ---------------- */
const ray = new THREE.Raycaster();
function updateCamera(dt) {
  const target = player.position.clone().add(new THREE.Vector3(0, -.05, 0));
  const off = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  let dist = camDist; ray.set(target, off); ray.far = camDist;
  const hit = collider ? bvh.raycastFirst(ray.ray, THREE.DoubleSide) : null;
  if (hit && hit.distance < camDist) dist = Math.max(1.2, hit.distance - .25);
  const want = target.clone().addScaledVector(off, dist);
  camera.position.lerp(want, Math.min(1, dt * 14)); camera.lookAt(target);
}

/* ---------------- loop ---------------- */
const clock = new THREE.Clock(); let t0 = 0;
let fpsAcc = 0, fpsN = 0;
function adapt(dt) {
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 1.5) { const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
    const np = fps < 40 ? Math.max(.6, PR - .15) : fps > 57 ? Math.min(Math.min(devicePixelRatio, 1.25), PR + .1) : PR;
    if (np !== PR) { PR = np; renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight); } }
}
function loop() {
  const dt = Math.min(clock.getDelta(), .05); t0 += dt; adapt(dt);
  if (bvh) {
    if (started) movePlayer(dt);
    for (const b of balls) stepBall(b, dt);
    for (const bd of badges) {
      if (bd.got) continue; bd.g.rotation.y += dt * 1.8; bd.g.position.y = bd.base + Math.sin(t0 * 2 + bd.g.position.x) * .12;
      if (bd.g.position.distanceTo(player.position.clone().add(new THREE.Vector3(0, -.4, 0))) < 1.2) { bd.got = true; scene.remove(bd.g); sfx.pick(); progress('badges'); if (M.badges.n < 8) toast(`סמל ${M.badges.n} מתוך 8`); }
    }
    for (const n of npcs) {   // turn toward the player when close, idle bob
      const d = n.p.position.distanceTo(player.position.clone().setY(0));
      if (d < 4) { const a = Math.atan2(player.position.x - n.p.position.x, player.position.z - n.p.position.z); let dy = a - n.p.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); n.p.rotation.y += dy * Math.min(1, dt * 5); }
      animateChar(n.p, 0, dt);
    }
    if (charging) { charge += dt * 1.25 * chargeDir; if (charge > 1) { charge = 1; chargeDir = -1; } if (charge < 0) { charge = 0; chargeDir = 1; } $('#power i').style.width = (charge * 100) + '%'; }
    if (structure?.userData.flag) structure.userData.flag.rotation.y = Math.sin(t0 * 3) * .25;
    if (questOn && M.build.n < 5) ringMark.material.opacity = .5 + Math.sin(t0 * 4) * .35;
    current = started && !dialogOpen() ? nearest() : null; setPrompt(charging ? '' : current?.txt);
    sun.position.copy(player.position).add(evening ? new THREE.Vector3(-40, 22, 18) : new THREE.Vector3(-30, 60, 24)); sun.target.position.copy(player.position);
    updateCamera(dt); drawMap();
  } else { camera.position.set(-60, 50, 70); camera.lookAt(0, 0, 0); }
  renderer.render(scene, camera); requestAnimationFrame(loop);
}
loop();
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
window.__game = { player, M, balls, rimObjs, npcs, badges, B, setYaw: v => yaw = v, probe: (x, y, z, dx) => { const r = new THREE.Ray(B(x, y, z), new THREE.Vector3(dx, 0, 0)); const h = bvh.raycastFirst(r, THREE.DoubleSide); return h ? h.point.x : null; } };
