// Buildings around the tribe (2026-12-24): what stands out of the walls. Window frames, sills, shutter boxes, balconies, air conditioners, pipes, roof edges, water heaters,
// pergolas and terraces, placed on the walls and roofs the model already has (list: hq/blds.bin, made by build/blds.py). Drawn as boxes and cylinders, a few calls per 70 m square.
import * as THREE from 'three';
import { patchShader } from './realism.js';
const BASE = new URL('./hq/', import.meta.url).href;
export async function initTown({ scene, camera, touch }) {
  const [b, J] = await Promise.all([fetch(BASE + 'blds.bin').then(r => r.arrayBuffer()), fetch(BASE + 'blds.json').then(r => r.json())]);
  const A = new Int16Array(b), W = 10, n = A.length / W, pal = J.pal.map(c => c === 'glass' ? null : new THREE.Color(c)), CELL = 70, C = new Map();
  for (let i = 0; i < n; i++) { const o = i * W, g = pal[A[o + 9]] ? A[o] : 2, k = g + '|' + A[o + 1] + '|' + Math.floor(A[o + 2] / 100 / CELL) + '|' + Math.floor(A[o + 4] / 100 / CELL); (C.get(k) || C.set(k, []).get(k)).push(o); }
  const rule = { l: 'stucco', s: 2.4, k: 0, a: .35, n: .25, mac: .08, wall: .10 };
  const mat = new THREE.MeshStandardMaterial({ name: 'town', roughness: .72 }); mat.onBeforeCompile = sh => patchShader(sh, { rule, noGao: true }); mat.customProgramCacheKey = () => 'town';
  const gl = new THREE.MeshStandardMaterial({ name: 'townglass', color: '#0c1218', roughness: .06, metalness: .35, envMapIntensity: 1.6 }); gl.onBeforeCompile = sh => patchShader(sh, { noGao: true, glow: 'win' }); gl.customProgramCacheKey = () => 'townglass';
  const geo = [new THREE.BoxGeometry(1, 1, 1), new THREE.CylinderGeometry(.5, .5, 1, 14), null]; geo[2] = geo[0]; const tank = new THREE.CylinderGeometry(.5, .5, 1, 16).rotateZ(Math.PI / 2);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), out = [], root = new THREE.Group(); root.name = 'town'; let r = 77; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const shrub = o => /^#3f5[ac]2/.test(J.pal[A[o + 9]]), bush = new THREE.IcosahedronGeometry(.62, 3); { const P = bush.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + .13 * Math.sin(x * 17 + z * 9) * Math.sin(y * 15 + 1) + .09 * Math.sin(z * 31 + y * 23); P.setXYZ(i, x * k, y * k, z * k); } bush.computeVertexNormals(); }
  const lie = o => A[o] === 1 && A[o + 5] > A[o + 7] * 1.5;      // water tanks lie on their side
  for (const [k, L] of C) { const [g, fine] = k.split('|').map(Number); if (touch && fine) continue;
    for (const part of g === 1 ? [L.filter(lie), L.filter(o => !lie(o) && !shrub(o)), L.filter(shrub)] : [L]) { if (!part.length) continue; const im = new THREE.InstancedMesh(g === 1 && shrub(part[0]) ? bush : g === 1 && lie(part[0]) ? tank : geo[g], g === 2 ? gl : mat, part.length);
      part.forEach((o, i) => { m4.compose(p.set(A[o + 2] / 100, A[o + 3] / 100, A[o + 4] / 100), q.setFromAxisAngle(Y, A[o + 8] / 10000), s.set(Math.max(.01, A[o + 5] / 100), Math.max(.01, A[o + 6] / 100), Math.max(.01, A[o + 7] / 100))); im.setMatrixAt(i, m4); if (g < 2) im.setColorAt(i, _c.copy(pal[A[o + 9]]).multiplyScalar(.80 + .10 * rnd())); });
      im.castShadow = !fine; im.receiveShadow = true; im.computeBoundingSphere(); im.raycast = () => {}; root.add(im); out.push([im, fine]); } }
  scene.add(root);
  return { n, update() { const lv = window.__lvl ?? 2, F = [40, 80, 125][lv] * (camera.position.y < 6 && lv < 2 ? .65 : 1) * (touch ? .7 : 1); for (const [m, f] of out) if (f) m.visible = m.boundingSphere.distanceToPoint(camera.position) < F; } };
}
const _c = new THREE.Color();
