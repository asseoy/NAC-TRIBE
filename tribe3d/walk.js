// Walking through the tribe: ground height and walls come from a small ready-made map (hk/nav.json, 20 cm cells), so there is nothing heavy to compute while walking.
import * as THREE from 'three';
const HERE = new URL('./', import.meta.url).href, X0 = -36, Z0 = -34, C = .2, NX = 350, NZ = 385;
// packed binary data inside a json file
export async function unpack(url) { const s = atob((await fetch(url).then(r => r.json())).z), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); }
export async function loadNav() {
  const a = new Uint8Array(await unpack(HERE + 'hk/nav.json')), N = NX * NZ, nav = { hk: true };
  const cell = (x, z) => { const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
  nav.ground = (x, z) => { const c = cell(x, z); return c < 0 ? .1 : a[c] / 100 - .4; };
  nav.free = (x, z) => { const c = cell(x, z); if (c < 0) return false; const f = a[N + c]; return !(f & 1) && !(nav.hk && f & 2); };
  nav.ok = (x, z, r = .16) => nav.free(x, z) && nav.free(x + r, z) && nav.free(x - r, z) && nav.free(x, z + r) && nav.free(x, z - r);
  return nav;
}
export function makeWalk({ camera, dom, nav, touch, keys, pad, joy, hint, onStart, onEnd }) {
  let on = false, yaw = 0, pitch = 0, ty = 0, tp = 0, vx = 0, vz = 0, y = 1.7, bob = 0, fov0 = 55, near0 = .1; const P = { x: 0, z: 0 }, ptr = new Map(); let stick = null, moved = 0;
  const knob = joy.querySelector('i'), S = { x: 0, y: 0 }, EYE = 1.66;
  const fit = () => { const f = Math.min(80, Math.max(62, 2 * Math.atan(Math.tan(31 * Math.PI / 180) * Math.min(1.6, 1.3 / camera.aspect)) * 180 / Math.PI)); if (Math.abs(camera.fov - f) > .01) { camera.fov = f; camera.updateProjectionMatrix(); } };
  const lock = () => { try { const r = dom.requestPointerLock && dom.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} };
  const locked = () => document.pointerLockElement === dom;
  function start(x = -15.7, z = 38.9, a = 0) {
    if (on) return; on = true; onStart(); P.x = x; P.z = z; yaw = ty = a; pitch = tp = .04; vx = vz = 0; y = nav.ground(x, z) + EYE; fov0 = camera.fov; near0 = camera.near; camera.near = .07; camera.updateProjectionMatrix(); fit(); for (const k in keys) keys[k] = false;
    hint(touch ? 'אצבע בצד שמאל: ללכת · אצבע בצד ימין: להסתכל' : pad.on ? 'סטיק שמאל: ללכת · סטיק ימין: להסתכל · R1: לרוץ · O: יציאה' : 'W A S D או חיצים ללכת · גוררים עם העכבר כדי להסתכל · Shift לרוץ · Esc ליציאה'); setTimeout(() => { if (on) hint(''); }, 9000); place(0);
  }
  function stop() { if (!on) return; on = false; ptr.clear(); drop(); hint(''); if (document.pointerLockElement) document.exitPointerLock(); camera.fov = fov0; camera.near = near0; camera.updateProjectionMatrix(); onEnd({ x: P.x, z: P.z, yaw }); }
  const drop = () => { stick = null; S.x = S.y = 0; joy.style.display = 'none'; knob.style.transform = ''; };
  dom.addEventListener('pointerdown', e => { if (!on) return; moved = 0; const left = e.pointerType !== 'mouse' && e.clientX < innerWidth / 2 && stick === null; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, left }); if (left) { stick = e.pointerId; joy.style.left = e.clientX + 'px'; joy.style.top = e.clientY + 'px'; joy.style.display = 'block'; } });
  addEventListener('pointermove', e => { if (!on) return; if (locked()) { const mx = e.movementX || 0, my = e.movementY || 0; if (Math.abs(mx) < 150 && Math.abs(my) < 150) { ty -= mx * .0023; tp -= my * .0023; } } else { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (p.left) { let a = p.x - p.sx, b = p.y - p.sy; const L = Math.hypot(a, b), M = 44; if (L > M) { a *= M / L; b *= M / L; } S.x = a / M; S.y = -b / M; knob.style.transform = `translate(${a}px,${b}px)`; } else { const k = e.pointerType === 'mouse' ? .0042 : .0062; ty -= dx * k; tp -= dy * k; } } tp = Math.max(-1.25, Math.min(1.25, tp)); });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); if (p.left) drop(); else if (on && n === 'pointerup' && e.pointerType === 'mouse' && e.button === 0 && moved < 4 && !locked()) lock(); });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; ptr.clear(); drop(); });
  addEventListener('keydown', e => { if (!on) return; if (e.code === 'Escape') stop(); if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); });
  function place(dt) { yaw += (ty - yaw) * (1 - Math.exp(-dt * 22)); pitch += (tp - pitch) * (1 - Math.exp(-dt * 22)); if (!dt) { yaw = ty; pitch = tp; } camera.position.set(P.x, y + Math.sin(bob) * .014, P.z); camera.rotation.set(pitch, yaw, 0, 'YXZ'); }
  return { start, stop, get on() { return on; }, P, look(a, b = 0) { ty = a; tp = b; }, update(dt) {
    if (!on) return; fit(); let mx = 0, mz = 0; if (keys.KeyW || keys.ArrowUp) mz += 1; if (keys.KeyS || keys.ArrowDown) mz -= 1; if (keys.KeyD) mx += 1; if (keys.KeyA) mx -= 1; if (keys.ArrowLeft || keys.KeyQ) ty += dt * 1.9; if (keys.ArrowRight || keys.KeyE) ty -= dt * 1.9;
    mx += S.x; mz += S.y; if (pad.on) { mx += pad.lx; mz -= pad.ly; ty -= pad.rx * 2.6 * dt; tp = Math.max(-1.25, Math.min(1.25, tp - pad.ry * 1.8 * dt)); } const L = Math.hypot(mx, mz); if (L > 1) { mx /= L; mz /= L; }
    const run = keys.ShiftLeft || keys.ShiftRight || pad.r1 > .5, sp = run ? 6.6 : 3.5, s = Math.sin(yaw), c = Math.cos(yaw), wx = (c * mx - s * mz) * sp, wz = (-s * mx - c * mz) * sp, k = 1 - Math.exp(-dt * 9); vx += (wx - vx) * k; vz += (wz - vz) * k;
    const n = Math.max(1, Math.ceil(Math.hypot(vx, vz) * dt / .09)); for (let i = 0; i < n; i++) { const dx = vx * dt / n, dz = vz * dt / n; if (nav.ok(P.x + dx, P.z + dz)) { P.x += dx; P.z += dz; } else if (nav.ok(P.x + dx, P.z)) { P.x += dx; vz *= .8; } else if (nav.ok(P.x, P.z + dz)) { P.z += dz; vx *= .8; } else if (nav.free(P.x + dx, P.z + dz) && !nav.ok(P.x, P.z)) { P.x += dx; P.z += dz; } else { vx *= .5; vz *= .5; } }
    const v = Math.hypot(vx, vz); bob += v * dt * 3.3; y += (nav.ground(P.x, P.z) + EYE - y) * (1 - Math.exp(-dt * 9)); place(dt); } };
}
