// Building kit for the Hanukkah structures: lashed poles, cloth panels stretched on a frame, white rope at the seams, black rope lashings, guy ropes.
import * as THREE from 'three';
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const asV = p => p.isVector3 ? p : V(p[0], p[1], p[2]);
const col = new Map(); export const C = c => { let q = col.get(c); if (!q) col.set(c, q = new THREE.Color(c)); return q; };
class Buf { constructor(k) { this.k = k; this.n = 0; this.d = {}; for (const [a] of k) this.d[a] = []; } push(a, ...v) { const A = this.d[a]; for (const x of v) A.push(x); } geo() { const g = new THREE.BufferGeometry(); for (const [a, s, T] of this.k) { const A = this.d[a]; if (T === 'c') { const n = A.length / 3, u = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) u[i * 4 + j] = Math.max(0, Math.min(255, Math.round(Math.sqrt(A[i * 3 + j]) * 255))); u[i * 4 + 3] = 255; } g.setAttribute(a, new THREE.BufferAttribute(u, 4, true)); } else if (T === 'n') { const n = A.length / 3, u = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) u[i * 4 + j] = Math.max(-127, Math.min(127, Math.round(A[i * 3 + j] * 127))); g.setAttribute(a, new THREE.BufferAttribute(u, 4, true)); } else g.setAttribute(a, new THREE.Float32BufferAttribute(A, s)); this.d[a] = null; } g.computeBoundingSphere(); return g; } }

export class Kit {
  constructor(seed = 7, low = false) { this.s = seed; this.low = low; this.M = new THREE.Matrix4(); this.edges = new Map(); this.faces = []; this.poles = []; this.lashes = []; this.ropes = []; this.knots = new Map(); this.boxes = []; this.leds = []; this.flakes = []; }
  rnd(a = 1, b) { this.s = (this.s * 16807) % 2147483647; const t = this.s / 2147483647; return b === undefined ? t * a : a + t * (b - a); }
  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { this.M.compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(s, s, s)); return this; }
  w(p) { return asV(p).clone().applyMatrix4(this.M); }
  key(p) { return Math.round(p.x * 45) + ',' + Math.round(p.y * 45) + ',' + Math.round(p.z * 45); }
  // one cloth panel. o.e: 's' thin sticks tied with white rope (default), 'p' thick poles, 0 none; o.uv: [[u,v],...] in the painted atlas; o.g: glow at night; o.k: jitter of the shade
  face(pts, c, o = {}) {
    const P = pts.map(p => this.w(p)); const j = 1 + (o.k ?? .07) * (this.rnd() * 2 - 1); const q = C(c); const f = { P, c: [q.r * j, q.g * j, q.b * j], uv: o.uv, g: o.g || 0, t: o.t ?? .5, seed: this.rnd(), rim: o.e === 0 ? 0 : 1 }; if (o.lift) { const n = this.nrm(P); for (const p of P) p.addScaledVector(n, o.lift); } this.faces.push(f);
    if (o.e !== 0) { const n = P.length; for (let i = 0; i < n; i++) if (!(o.skip && o.skip.includes(i))) this.edge(P[i], P[(i + 1) % n], o.e || 's', o.er); }
    return this;
  }
  nrm(P) { const n = V(0, 0, 0); for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); } return n.normalize(); }
  edge(a, b, t, r) { const ka = this.key(a), kb = this.key(b); if (ka === kb) return; const k = ka < kb ? ka + '|' + kb : kb + '|' + ka, e = this.edges.get(k); if (e) { if (t === 'p') { e.t = 'p'; e.r = r || e.r; } } else this.edges.set(k, { a, b, t, r }); }
  // a flat painted shape on top of a panel (no frame)
  patch(pts, c, lift = .012, o = {}) { return this.face(pts, c, { e: 0, lift, k: 0, ...o }); }
  // mesh drawn as one half: P = {name:[dx,y,d]}, faces = [[names...], colour, opt]; names starting with '-' take the mirrored point; map turns (dx,y,d) into metres
  sym(P, faces, map, mirror = true) {
    const g = (n, s) => { const m = n[0] === '-', p = P[m ? n.slice(1) : n]; if (!p) throw new Error('point ' + n); return map((m ? -s : s) * p[0], p[1], p[2]); };
    for (const [names, c, o = {}] of faces) { const L = names.split(' '); const mid = L.every(n => P[n.replace('-', '')][0] === 0) || o.one || L.some(n => n[0] === '-'); this.face(L.map(n => g(n, -1)), c, o); if (mirror && !mid) this.face(L.map(n => g(n, 1)).reverse(), typeof o.c2 === 'string' ? o.c2 : c, o.uv ? { ...o, uv: [...o.uv].reverse() } : o); }
  }
  // tube of panels: rings = [{p:[x,y,z], r:[a,b], n?, tw?}], N sides; fn(i ring, j side) -> colour | [colour, opt] | null
  loft(rings, N, fn, o = {}) {
    const R = rings.map((r, i) => { const p = asV(r.p), a = asV(rings[Math.max(0, i - 1)].p), b = asV(rings[Math.min(rings.length - 1, i + 1)].p); let d = r.d ? asV(r.d).clone() : b.clone().sub(a); d.normalize(); const up = Math.abs(d.y) > .92 ? V(0, 0, 1) : V(0, 1, 0); const x = up.clone().cross(d).normalize(), y = d.clone().cross(x).normalize(); const L = []; for (let j = 0; j < N; j++) { const t = (j + (r.tw ?? .5)) / N * Math.PI * 2, k = 1 + (o.j ?? .05) * (this.rnd() * 2 - 1); L.push(p.clone().addScaledVector(x, Math.cos(t) * r.r[0] * k).addScaledVector(y, Math.sin(t) * (r.r[1] ?? r.r[0]) * k)); } return L; });
    for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < N; j++) { const c = fn(i, j); if (!c) continue; const j1 = (j + 1) % N, Q = [R[i][j], R[i][j1], R[i + 1][j1], R[i + 1][j]]; Array.isArray(c) ? this.face(Q, c[0], c[1]) : this.face(Q, c, o); }
    if (o.cap0) this.face([...R[0]].reverse(), o.cap0, o); if (o.cap1) this.face(R[R.length - 1], o.cap1, o); return R;
  }
  // smooth net: G[row][col] of points, subdivided su x sv with a Catmull-Rom surface
  net(G, su, sv, fn, o = {}) {
    const cr = (p0, p1, p2, p3, t) => { const f = (a, b, c, d) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); return V(f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y), f(p0.z, p1.z, p2.z, p3.z)); };
    const A = G.map(r => r.map(asV)), nr = A.length, nc = A[0].length, cl = (i, n) => Math.max(0, Math.min(n - 1, i)); const S = (u, v) => { const i = Math.min(nr - 2, Math.floor(u)), j = Math.min(nc - 2, Math.floor(v)), fu = u - i, fv = v - j; const row = k => { const r = A[cl(k, nr)]; return cr(r[cl(j - 1, nc)], r[j], r[j + 1], r[cl(j + 2, nc)], fv); }; return cr(row(i - 1), row(i), row(i + 1), row(i + 2), fu); };
    const U = (nr - 1) * su, W = (nc - 1) * sv, Q = []; for (let i = 0; i <= U; i++) { Q.push([]); for (let j = 0; j <= W; j++) Q[i].push(S(i / su, j / sv)); }
    for (let i = 0; i < U; i++) for (let j = 0; j < W; j++) { const c = fn(i, j, U, W); if (!c) continue; const q = [Q[i][j], Q[i][j + 1], Q[i + 1][j + 1], Q[i + 1][j]]; Array.isArray(c) ? this.face(q, c[0], c[1]) : this.face(q, c, o); } return Q;
  }
  // a painted stroke on the cloth: a path in the local x,y plane, thrown on the panels made since face number 'from'
  stroke(path, wd, c, from, o = {}) {
    const N = o.n || 14, F = this.faces.slice(from).filter(f => f.rim), L = []; const at = t => { const u = t * (path.length - 1), i = Math.min(path.length - 2, Math.floor(u)), f = u - i; return [path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f]; };
    const dir = V(0, 0, -1).transformDirection(this.M), rc = new THREE.Ray(), h = V(0, 0, 0); const hit = (x, y) => { rc.set(this.w([x, y, 6]), dir); let b = null, bd = 1e9; for (const f of F) for (let i = 1; i + 1 < f.P.length; i++) if (rc.intersectTriangle(f.P[0], f.P[i], f.P[i + 1], false, h)) { const d = h.distanceTo(rc.origin); if (d < bd) { bd = d; b = h.clone(); } } return b && b.addScaledVector(dir, -.022); };
    for (let i = 0; i <= N; i++) { const t = i / N, p = at(t), q0 = at(Math.max(0, t - .03)), q1 = at(Math.min(1, t + .03)), l = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) || 1, nx = -(q1[1] - q0[1]) / l, ny = (q1[0] - q0[0]) / l, w = wd * (o.blunt ? 1 : Math.sin(Math.PI * Math.min(1, t * .92 + .08)) ** .7) / 2; L.push([hit(p[0] + nx * w, p[1] + ny * w), hit(p[0] - nx * w, p[1] - ny * w)]); }
    const M = this.M; this.M = new THREE.Matrix4(); for (let i = 0; i < N; i++) { const [a, b] = L[i], [d, e] = L[i + 1]; if (a && b && d && e && a.distanceTo(d) < .5) this.face([a, b, e, d], c, { e: 0, k: 0, ...o }); } this.M = M; return this;
  }
  pole(a, b, r = .05, o = {}) { const A = this.w(a), B = this.w(b); this.poles.push({ a: A, b: B, r, s: this.rnd(), c: o.c }); if (o.l !== 0) { const d = B.clone().sub(A).normalize(); if (!o.noA) this.lash(A, d, r); if (!o.noB) this.lash(B, d, r); } return this; }
  lash(p, d, r) { this.lashes.push({ p, d, r, s: this.rnd() }); }
  lashAt(p, d, r = .05) { this.lash(this.w(p), asV(d).clone().normalize(), r); }
  rope(a, b, sag = .1, r = .011, c = '#d8c9a4', o = {}) { this.ropes.push({ a: this.w(a), b: this.w(b), sag, r, c, n: o.n || 10 }); return this; }
  ropeW(a, b, sag, r, c) { this.ropes.push({ a: asV(a), b: asV(b), sag, r: r || .011, c: c || '#d8c9a4', n: 12 }); }
  knot(p, s = 1, c = '#e8e2d2') { this.knots.set(this.key(p) + 'k', { p, s, c }); }
  // square tower of lashed poles
  tower(x0, x1, z0, z1, H, r = .05, o = {}) {
    const q = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], top = H[H.length - 1]; q.forEach(([x, z]) => { const j = () => this.rnd(-.03, .03); this.pole([x + j(), H[0], z + j()], [x + j(), top + this.rnd(.05, .25), z + j()], r * 1.15, { noA: true, noB: true }); });
    for (let h = 0; h < H.length; h++) for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; if (h || o.floor) { const e = .12, dx = Math.sign(b[0] - a[0]) * e, dz = Math.sign(b[1] - a[1]) * e; this.pole([a[0] - dx, H[h] + this.rnd(-.05, .05), a[1] - dz], [b[0] + dx, H[h] + this.rnd(-.05, .05), b[1] + dz], r * .9, { l: 0 }); this.lashAt([a[0], H[h], a[1]], V(dx, 0, dz), r * 1.2); } if (h + 1 < H.length && !(o.open && o.open.includes(i))) { const s = (h + i) % 2; this.pole([s ? a[0] : b[0], H[h] + .06, s ? a[1] : b[1]], [s ? b[0] : a[0], H[h + 1] - .06, s ? b[1] : a[1]], r * .8); if (o.x) this.pole([s ? b[0] : a[0], H[h] + .06, s ? b[1] : a[1]], [s ? a[0] : b[0], H[h + 1] - .06, s ? a[1] : b[1]], r * .75, { l: 0 }); } }
    return this;
  }
  box(w, h, d, c, x, y, z, ry = 0, rx = 0, rz = 0) { const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1))).applyMatrix4(this.M); this.boxes.push([g, c]); return this; }
  geo(g, c) { this.boxes.push([g.applyMatrix4(this.M), c]); return this; }
  led(a, b, step = .16, c = '#ffb45a') { const A = this.w(a), B = this.w(b), n = Math.max(1, Math.round(A.distanceTo(B) / step)); for (let i = 0; i < n; i++) this.leds.push([A.clone().lerp(B, (i + .5) / n), c]); return this; }

  build() {
    // ---- cloth ----
    const F = new Buf([['position', 3], ['normal', 3, 'n'], ['color', 3, 'c'], ['uv', 2], ['art', 2], ['aux', 4]]); const t = V(0, 0, 0), b = V(0, 0, 0);
    for (const f of this.faces) { const P = f.P, n = P.length, N = this.nrm(P); const ce = V(0, 0, 0); P.forEach(p => ce.addScaledVector(p, 1 / n)); t.copy(P[1]).sub(P[0]).normalize(); b.crossVectors(N, t).normalize(); t.crossVectors(b, N); const ra = Math.floor(f.seed * 4) * 1.5708 + f.seed, ca = Math.cos(ra), sa = Math.sin(ra);
      const vn = P.map((p, i) => { const a = P[(i + n - 1) % n], c = P[(i + 1) % n]; const m = V(0, 0, 0); for (const [u, v] of [[a, p], [p, c]]) { const x = u.clone().sub(ce).cross(v.clone().sub(ce)); if (x.lengthSq() > 1e-12) m.add(x.normalize()); } if (m.dot(N) < 0) m.negate(); return m.lengthSq() ? m.normalize() : N.clone(); });
      let ed = 1e9; for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n], q = c.clone().sub(a), l = q.length(); if (l > 1e-6) ed = Math.min(ed, ce.clone().sub(a).cross(q).length() / l); }
      let cu = null; if (f.uv) cu = [f.uv.reduce((s, u) => s + u[0], 0) / n, f.uv.reduce((s, u) => s + u[1], 0) / n];
      const put = (p, nn, d, art) => { F.push('position', p.x, p.y, p.z); F.push('normal', nn.x, nn.y, nn.z); F.push('color', ...f.c); const x = p.dot(t), y = p.dot(b); F.push('uv', x * ca - y * sa + f.seed * 7.3, x * sa + y * ca + f.seed * 3.1); art ? F.push('art', art[0], art[1]) : F.push('art', -1, -1); F.push('aux', f.rim ? d : 1, f.seed, f.g, f.t); };
      if (n === 3) for (let i = 0; i < 3; i++) { const a = P[i], c = P[(i + 1) % 3]; put(a, N, 0, f.uv && f.uv[i]); put(c, N, 0, f.uv && f.uv[(i + 1) % 3]); put(ce, N, ed, cu); }
      else for (let i = 0; i < n; i++) { const k = (i + 1) % n; put(P[i], vn[i], 0, f.uv && f.uv[i]); put(P[k], vn[k], 0, f.uv && f.uv[k]); put(ce, N, ed, cu); } }
    // ---- sticks, ropes, knots, boxes (one mesh, vertex colours) ----
    const lo = this.low, S = new Buf([['position', 3], ['normal', 3, 'n'], ['color', 3, 'c'], ['uv', 2]]);
    const W = new Buf([['position', 3], ['normal', 3, 'n'], ['color', 3, 'c'], ['uv', 2]]);
    const tube = (B, pts, rad, sides, c, vs = 1) => { let u = null; const L = []; let len = 0; for (let i = 0; i < pts.length; i++) { const d = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); if (!u) u = (Math.abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0)).cross(d).normalize(); else u = u.sub(d.clone().multiplyScalar(u.dot(d))).normalize(); const v = d.clone().cross(u); if (i) len += pts[i].distanceTo(pts[i - 1]); const r = typeof rad === 'function' ? rad(i / (pts.length - 1)) : rad; const ring = []; for (let j = 0; j <= sides; j++) { const a = j / sides * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); ring.push([pts[i].clone().addScaledVector(n, r), n, j / sides, len * vs]); } L.push(ring); }
      const e = (q, k) => { B.push('position', q[0].x, q[0].y, q[0].z); B.push('normal', q[1].x, q[1].y, q[1].z); B.push('color', c.r * k, c.g * k, c.b * k); vs ? B.push('uv', q[2], q[3]) : B.push('uv', 0, 0); };
      for (let i = 0; i + 1 < L.length; i++) for (let j = 0; j < sides; j++) { const a = L[i][j], b_ = L[i][j + 1], c_ = L[i + 1][j + 1], d = L[i + 1][j]; for (const q of [a, b_, c_, a, c_, d]) e(q, 1); } };
    const blob = (p, r, c, sx = 1, sy = 1, sz = 1) => { const g = lo ? BLOB0 : BLOB, A = g.attributes.position; const q = this.rnd(6.28), cs = Math.cos(q), sn = Math.sin(q); for (let i = 0; i < A.count; i++) { const h = 1 + .22 * Math.sin(A.getX(i) * 9 + q * 3 + A.getY(i) * 7), x = A.getX(i) * sx, y = A.getY(i) * sy, z = A.getZ(i) * sz, nx = A.getX(i), nz = A.getZ(i); S.push('position', p.x + (x * cs - z * sn) * r * h, p.y + y * r * h, p.z + (x * sn + z * cs) * r * h); S.push('normal', nx * cs - nz * sn, A.getY(i), nx * sn + nz * cs); S.push('color', c.r, c.g, c.b); S.push('uv', 0, 0); } };
    const deg = new Map(), stick = ['#b79d74', '#a98f68', '#c4ab80', '#9c835c'];
    for (const e of this.edges.values()) { const L = e.a.distanceTo(e.b); if (e.t === 'p') { this.poles.push({ a: e.a, b: e.b, r: e.r || .04, s: this.rnd() }); const d = e.b.clone().sub(e.a).normalize(); this.lash(e.a, d, e.r || .04); this.lash(e.b, d, e.r || .04); continue; }
      const c = C(stick[Math.floor(this.rnd(4))]); const mid = e.a.clone().lerp(e.b, .5).add(V(this.rnd(-1, 1), this.rnd(-1, 1), this.rnd(-1, 1)).multiplyScalar(L * .007)); tube(S, L > .5 ? [e.a, mid, e.b] : [e.a, e.b], .0125, lo ? 3 : 4, c, 0); if (L > .42 && this.rnd() < .5) { const f = this.rnd(.25, .75), p = e.a.clone().lerp(e.b, f), d = e.b.clone().sub(e.a).multiplyScalar(.022 / L); tube(S, [p.clone().sub(d), p.clone().add(d)], .019, 5, C('#e9e3d4'), 0); }
      for (const [k, p] of [[this.key(e.a), e.a], [this.key(e.b), e.b]]) deg.set(k, p); }
    for (const p of deg.values()) { blob(p, this.rnd(.020, .032), C(this.rnd() < .8 ? '#ebe5d6' : '#d6cbb2')); if (this.rnd() < .22) { const q = p.clone().add(V(this.rnd(-.05, .05), -this.rnd(.05, .13), this.rnd(-.02, .06))); tube(S, [p, q], .005, 3, C('#e8e2d2')); } }
    for (const k of this.knots.values()) blob(k.p, .04 * k.s, C(k.c));
    for (const r of this.ropes) { const p = []; for (let i = 0; i <= r.n; i++) { const t_ = i / r.n, q = r.a.clone().lerp(r.b, t_); q.y -= Math.sin(t_ * Math.PI) * r.sag; p.push(q); } const c = C(r.c).clone().multiplyScalar(this.rnd(.82, 1.05)); tube(S, p, r.r, lo ? 3 : 5, c, 1); }
    for (const l of this.lashes) { const d = l.d, side = (Math.abs(d.y) > .8 ? V(1, 0, 0) : V(0, 1, 0)).cross(d).normalize(), h = l.r * 1.35 + .02, rr = l.r + .017; const c = C(l.s < .75 ? '#17130f' : '#2b221a'); for (const s of [-1, 1]) { const ax = d.clone().addScaledVector(side, s * .42).normalize(), a = l.p.clone().addScaledVector(ax, -h), b_ = l.p.clone().addScaledVector(ax, h), m = l.p.clone(); tube(S, [a, m, b_], t_ => rr * (t_ === .5 ? 1.06 : .93), lo ? 4 : 6, c); } if (l.s < .35) { const q = l.p.clone().add(V(this.rnd(-.08, .08), -this.rnd(.1, .28), this.rnd(-.08, .08))); tube(S, [l.p, l.p.clone().lerp(q, .5).add(V(.03, 0, .02)), q], .006, 3, c); } }
    for (const [g0, c] of this.boxes) { const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, q = C(c); for (let i = 0; i < p.count; i++) { S.push('position', p.getX(i), p.getY(i), p.getZ(i)); S.push('normal', n.getX(i), n.getY(i), n.getZ(i)); S.push('color', q.r, q.g, q.b); S.push('uv', u ? u.getX(i) * .02 : 0, 0); } }
    const wood = ['#8b7560', '#7a6552', '#9a836b', '#6d5a49'];
    for (const p of this.poles) { const L = p.a.distanceTo(p.b), n = Math.max(2, Math.min(9, Math.round(L / .55))), pts = [], d = p.b.clone().sub(p.a).normalize(), s1 = (Math.abs(d.y) > .8 ? V(1, 0, 0) : V(0, 1, 0)).cross(d).normalize(), s2 = d.clone().cross(s1), a = p.s * 40; for (let i = 0; i <= n; i++) { const q = i / n, w = Math.sin(q * Math.PI) * L * .011; pts.push(p.a.clone().lerp(p.b, q).addScaledVector(s1, Math.sin(q * 5 + a) * w + (i % n ? Math.sin(i * 2.3 + a) * .008 : 0)).addScaledVector(s2, Math.cos(q * 4 + a * 1.7) * w)); } const ext = Math.min(.10, L * .05); pts[0].addScaledVector(d, -ext); pts[n].addScaledVector(d, ext); const c = p.c ? C(p.c) : C(wood[Math.floor(p.s * 3.99)]); const flip = p.s < .5; tube(W, pts, t_ => p.r * (flip ? 1.1 - .26 * t_ : .84 + .26 * t_) * (1 + .06 * Math.sin(t_ * 9 + a)), lo ? 5 : 7, c, .8);
      for (const [q, s] of [[pts[0], -1], [pts[n], 1]]) { const rr = p.r * (flip === (s < 0) ? 1.1 : .84), u = s1, v = s2, cc = C('#c0a47c'); for (let j = 0; j < 7; j++) { const f = x => q.clone().addScaledVector(u, Math.cos(x / 7 * 6.283) * rr).addScaledVector(v, Math.sin(x / 7 * 6.283) * rr); for (const z of [q, f(j), f(j + 1)]) { S.push('position', z.x + d.x * s * .002, z.y + d.y * s * .002, z.z + d.z * s * .002); S.push('normal', d.x * s, d.y * s, d.z * s); S.push('color', cc.r, cc.g, cc.b); S.push('uv', 0, 0); } } } }
    return { cloth: F.geo(), small: S.geo(), wood: W.geo(), leds: this.leds };
  }
}
const BLOB0 = new THREE.OctahedronGeometry(1, 0), BLOB = new THREE.IcosahedronGeometry(1, 0);
