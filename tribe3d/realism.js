// Realism layer for the tribe model (2026-12-23). It never changes the model: it only changes how surfaces, light and plants LOOK.
//  1. real scanned ground / wall textures laid over the model's own colours (world space, no visible tiling)
//  2. baked sky light: a 3D map of how much sky every spot sees + the light that bounces off sunlit ground and walls (build: Blender-free, see hq/README.txt)
//  3. sun shadows for the whole neighbourhood: a second, wide shadow map drawn once (the sharp one still covers the tribe)
//  4. grass blades on the lawns and dry grass on the open ground around the visitor
//  5. film-like tone curve, sharper sky
// If a file in hq/ is missing the page falls back to the plain look of that part.
import * as THREE from 'three';

const BASE = new URL('./hq/', import.meta.url).href;
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
const v3d = new THREE.Data3DTexture(new Uint8Array([90, 90, 80, 255]), 1, 1, 1); v3d.format = THREE.RGBAFormat; v3d.needsUpdate = true;
const arr0 = () => { const t = new THREE.DataArrayTexture(new Uint8Array([188, 188, 188, 255]), 1, 1, 1); t.format = THREE.RGBAFormat; t.needsUpdate = true; return t; };
// ---- uniforms shared by every patched material ----
export const U = {
  rFar: { value: white }, rFarM: { value: new THREE.Matrix4() }, rFarOn: { value: 0 }, rFarPx: { value: 1 / 4096 },
  rVol: { value: v3d }, rVolOn: { value: 0 }, rC: { value: arr0() }, rN: { value: arr0() }, rDet: { value: 0 },
  rAmb: { value: new THREE.Vector3(1, 1, 1) }, rBnc: { value: new THREE.Vector3(1, 1, 1) }, rNight: { value: 0 }, rLamp: { value: white }, rLampH: { value: white }, rWin: { value: 0 },      // time of day (life.js)
  hkP: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, -99, 0, 1)) }, hkC: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) },      // floodlights of the Hanukkah structures (hk.js)
  rNz: { value: (() => { const N = 256, a = new Uint8Array(N * N), fr = v => v - Math.floor(v); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i < 128 ? i : i - N, y = j < 128 ? j : j - N; let q = [fr(x * .1031), fr(y * .1031), fr(x * .1031)]; const d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33); q = q.map(v => v + d); a[j * N + i] = Math.round(fr((q[0] + q[1]) * q[2]) * 255); } const t = new THREE.DataTexture(a, N, N, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; })() },
  rSH: { value: [[0.5433,0.5916,0.7192],[0.5649,0.5852,0.6187],[0.2837,0.3004,0.3191],[0.4565,0.4874,0.5292],[0.7467,0.7603,0.7426],[0.4664,0.4725,0.4569],[-0.0847,-0.0859,-0.0836],[0.418,0.4318,0.4429],[-0.1031,-0.0953,-0.076]].map(c => new THREE.Vector3(...c)) }, rSHon: { value: 1 },      // measured from sky.hdr (sh.mjs)
  rTime: { value: 0 }, rSun: { value: new THREE.Vector3(.55, .74, .38) },
  gaoMap: { value: null }, gaoP: { value: new THREE.Vector3(-110, -110, 220) } };

// ---- what each material is made of ----
// l: texture layer, s: size of one tile in metres, k: 1 = the scanned texture replaces the drawn one (same mean colour), n: bump strength, r: roughness range, two: blend two rotated copies (big grounds)
const LAY = { asphalt: 0, dirt: 1, lawn: 2, ground: 3, concrete: 4, stucco: 5 };
const RULES = [
  [/^(env_road|asphalt|rail_bed)$/, { l: 'asphalt', s: 2.6, k: 1, m: [.075, .075, .077], n: 1.1, two: 1, mac: .30 }],
  [/^bike_path$/, { l: 'asphalt', s: 2.6, k: 1, m: [.075, .075, .077], n: .8, mac: .12 }],
  [/^(dirt|tree_pit)$/, { l: 'dirt', s: 3.4, k: 1, m: [.33, .205, .108], n: 1.4, two: 1, mac: .30 }],
  [/^gravel$/, { l: 'dirt', s: 1.1, k: 0, a: .35, n: .8, mac: .15 }],
  [/^env_ground$/, { l: 'ground', s: 3.0, k: 1, m: [.185, .175, .080], n: 1.2, two: 1, mac: .55, green: 1 }],
  [/^grass$/, { l: 'lawn', s: 2.2, k: 1, m: [.088, .150, .018], n: 1.0, two: 1, mac: .28 }],
  [/^(white_plaster|villa_white|school_plaster|store_wall|trash_wall|fac_\w+)$/, { l: 'stucco', s: 2.4, k: 0, a: .55, n: .55, mac: .07, wall: .20 }],
  [/^(concrete|curb|env_barrier|fountain_concrete|school_base|stone_light|ra_white|ra_red|curb_red)$/, { l: 'concrete', s: 2.8, k: 0, a: .55, n: .6, mac: .12, wall: .16 }],
  [/^(city|school_roof|school_yard_m|school_front_m|store_floor|kiosk_floor|dimgray|star_tile)$/, { l: 'concrete', s: 3.2, k: 0, a: .5, n: .45, mac: .12 }],
  [/^(paving|sidewalk|stone)$/, { l: 'concrete', s: 5.2, k: 0, a: .38, n: 0, mac: .16 }],
  [/^roof_flat$/, { l: 'concrete', s: 3.6, k: 1, m: [.55, .54, .51], n: .7, mac: .16 }],
  [/^(line_red|line_black|key_red|tribe_emblem|road_white|bike_mark)$/, { l: 'asphalt', s: 2.6, k: 0, a: .45, n: .5, mac: .12 }],   // paint on asphalt / court: worn like the ground under it
  [/^(red_planks|wood_red|black_planks|wood|villa_deck|villa_slat|canopy_rb|villa_black)$/, { l: 'stucco', s: 4.1, k: 0, a: .5, n: .15, mac: .14, wall: .15 }],
  [/^(red_paint|maint_red|container_red|cont_frame|bench_red|stool_red|store_crate|black_paint|bench_black|wc_door|school_fence|green_pole|bin_green|fence_galv|solar_frame|lamp_pole|pole_grey|school_frame|steel)$/, { l: 'concrete', s: 1.9, k: 0, a: .30, n: .08, mac: .10, wall: .10 }],
  [/^mural_/, { l: 'stucco', s: 2.4, k: 0, a: .28, n: .45, mac: 0 }],
];
const ruleOf = n => { n = n.replace(/\.\d+$/, ''); for (const [re, r] of RULES) if (re.test(n)) return r; return null; };
const GROUND = /^(env_ground|env_road|rail_bed|asphalt|city|key_red|dirt|grass|gravel|paving|sidewalk|concrete|curb|curb_red|villa_deck|school_base|school_yard_m|school_front_m|line_red|line_black|tribe_emblem|store_floor|star_tile|kiosk_floor|wc_tile|stone_light|dimgray)(\.\d+)?$/;

// ---- shader pieces ----
const VS_HEAD = 'varying vec3 vGW; varying vec3 vGN;\n';
const VS_END = '\n#ifdef USE_INSTANCING\n vGW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vGN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);\n#else\n vGW = (modelMatrix * vec4(transformed, 1.0)).xyz; vGN = normalize(mat3(modelMatrix) * objectNormal);\n#endif\n';
const FS_HEAD = `varying vec3 vGW; varying vec3 vGN;
uniform sampler2D rNz; uniform sampler2D rFar; uniform mat4 rFarM; uniform float rFarOn, rFarPx, rVolOn, rDet, rTime; uniform highp sampler3D rVol; uniform sampler2D gaoMap; uniform vec3 gaoP, rSun, rAmb, rBnc; uniform float rNight, rWin; uniform vec4 hkP[12]; uniform vec3 hkC[12]; uniform sampler2D rLamp, rLampH; vec3 rGlow = vec3(0.);
float rShad = 1.0;
float rh(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float rnz(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return textureLod(rNz, (i + f + .5) / 256., 0.).r; }      // 2026-12-27: the same noise, read from a small ready-made picture (one lookup instead of ~40 operations)
float rfb(vec2 p) { return rnz(p) * .5 + rnz(p * 2.13 + 7.1) * .3 + rnz(p * 4.7 + 3.3) * .2; }
#ifdef USE_SHADOWMAP
float rCmp(vec2 uv, float z) { vec2 t = uv / rFarPx - .5, f = fract(t); vec2 b = (floor(t) + .5) * rFarPx; vec4 s = vec4(texture2DCompare(rFar, b, z), texture2DCompare(rFar, b + vec2(rFarPx, 0.), z), texture2DCompare(rFar, b + vec2(0., rFarPx), z), texture2DCompare(rFar, b + rFarPx, z)); return mix(mix(s.x, s.y, f.x), mix(s.z, s.w, f.x), f.y); }
float rFarShadow() {
  vec4 c = rFarM * vec4(vGW + vGN * sign(dot(vGN, rSun)) * .34, 1.0); c.xyz /= c.w; vec2 e = abs(c.xy - .5) * 2.; float m = max(e.x, e.y); if (m > .995 || c.z > 1.) return 1.0;
  float z = c.z - .0009; float s = rCmp(c.xy, z) * .5 + .25 * (rCmp(c.xy + vec2(rFarPx * .9, rFarPx * .5), z) + rCmp(c.xy - vec2(rFarPx * .9, rFarPx * .5), z));
  return mix(s, 1.0, smoothstep(.9, .99, m));
}
float rSunShadow(float near, vec4 c) { vec3 q = c.xyz / c.w; vec2 e = abs(q.xy - .5) * 2.; float o = rFarOn * smoothstep(.93, .99, max(e.x, e.y)); if (o <= 0.) return near; return min(near, mix(1.0, rFarShadow(), o)); }
#endif
// light of the street lamps and the tribe's lamps, baked on a map from above (build: lamps.py): r = light, gb = direction to the lamp, height of the lamp in a second map
vec3 rLamps(vec3 p, vec3 n) { if (rNight < .01) return vec3(0.); vec2 u = (p.xz + n.xz * .55 + 270.) / 540.; if (max(abs(u.x - .5), abs(u.y - .5)) > .498) return vec3(0.); u.y = 1. - u.y; vec3 t = texture2D(rLamp, u).rgb; float h = texture2D(rLampH, u).r * 10.; vec3 L = normalize(vec3((t.g * 2. - 1.) * 32., h - p.y, (t.b * 2. - 1.) * 32.));
  return vec3(1., .74, .44) * (t.r * t.r * 15. * (max(dot(n, L), 0.) * .85 + .15) * smoothstep(h + .7, h - .5, p.y) * rNight); }
vec3 rFlood(vec3 p, vec3 n) { vec3 s = vec3(0.); if (p.x < -31. || p.x > 16. || p.z > 49. || p.z < -37. || (p.z > -3. && p.z < 23.) || (p.z > 0. && p.x > -4.)) return s; int i0 = p.z > 0. ? 0 : 5, i1 = p.z > 0. ? 5 : 12; for (int i = i0; i < i1; i++) { vec3 d = hkP[i].xyz - p; float l = length(d), q = clamp(1. - l * l / (hkP[i].w * hkP[i].w), 0., 1.); if (q > 0.) s += hkC[i] * (q * q / (1. + l * l * .32) * (max(dot(n, d / l), 0.) * .88 + (p.y < 2.2 ? .20 : 0.))); } return s * rNight; }
// a window at night: which rooms are lit is decided per room, always the same
vec3 rRoom(vec2 id, float y01) { float k = rh(id * 1.37 + 3.1); if (k > .44) return vec3(.010, .012, .018) * rWin; float w = rh(id.yx * 2.11 + 9.); vec3 c = w < .62 ? vec3(1., .62, .30) : w < .90 ? vec3(1., .84, .62) : vec3(.35, .52, 1.); return c * (.35 + .9 * rh(id + 17.)) * mix(.55, 1.15, y01) * rWin; }
vec4 rLight(vec3 p, vec3 n) {      // rgb: bounced light, a: how much sky is seen
  if (rVolOn < .5) return vec4(0., 0., 0., 1.);
  p += n * vec3(.55, .30, .55); vec3 q = vec3((p.x + 110.) / 220., (p.z + 110.) / 220., (pow(clamp(p.y, .12, 20.) / 20., .625) * 15. + .5) / 16.);
  vec4 t = texture(rVol, q); t.rgb = t.rgb * t.rgb * 1.2;
  vec2 e = abs(q.xy - .5) * 2.; float o = max(smoothstep(.88, 1., max(e.x, e.y)), smoothstep(20., 26., p.y));
  return mix(t, vec4(.17, .155, .115, mix(.72, 1., clamp(p.y / 14., 0., 1.))), o);
}
`;
const FS_DET = `uniform sampler2DArray rC, rN;
vec3 rNw; float rRg; float rHasN = 0.;
void rAx(vec3 w, vec3 n, out vec2 uv, out vec3 T, out vec3 B) { vec3 a = abs(n);
  if (a.y >= max(a.x, a.z) * .75) { uv = vec2(w.x, -w.z); T = vec3(1., 0., 0.); B = vec3(0., 0., -1.); }
  else if (a.x > a.z) { uv = vec2(w.z, w.y); T = vec3(0., 0., 1.); B = vec3(0., 1., 0.); } else { uv = vec2(w.x, w.y); T = vec3(1., 0., 0.); B = vec3(0., 1., 0.); } }
`;
const sunLine = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]*vDirectionalShadowCoord\[ i \] \)) : 1\.0;/;
let lfb = THREE.ShaderChunk.lights_fragment_begin; const ok = sunLine.test(lfb);
lfb = lfb.replace(sunLine, (m, g) => `rShad = ( directLight.visible && receiveShadow ) ? rSunShadow( ${g}, vDirectionalShadowCoord[ i ] ) : 1.0; directLight.color *= rShad;`);
if (!ok) console.warn('realism: shadow line not found');

// soft sky light from 9 numbers instead of many reads of the environment picture (matte surfaces only; glass, cars and metal keep the real reflection)
const ENVP = `
#ifdef USE_ENVMAP
#ifdef ENVMAP_TYPE_CUBE_UV
uniform vec3 rSH[9]; uniform float rSHon;
vec3 rShE(vec3 n) { return max(rSH[0] + rSH[1] * n.y + rSH[2] * n.z + rSH[3] * n.x + rSH[4] * (n.x * n.y) + rSH[5] * (n.y * n.z) + rSH[6] * (3. * n.z * n.z - 1.) + rSH[7] * (n.x * n.z) + rSH[8] * (n.x * n.x - n.y * n.y), vec3(0.)); }
#endif
vec3 getIBLIrradiance(const in vec3 normal) {
  #ifdef ENVMAP_TYPE_CUBE_UV
  vec3 w = inverseTransformDirection(normal, viewMatrix); if (rSHon > .5) return PI * rShE(w) * envMapIntensity; return PI * textureCubeUV(envMap, envMapRotation * w, 1.0).rgb * envMapIntensity;
  #else
  return vec3(0.);
  #endif
}
vec3 getIBLRadiance(const in vec3 viewDir, const in vec3 normal, const in float roughness) {
  #ifdef ENVMAP_TYPE_CUBE_UV
  vec3 w = reflect(-viewDir, normal); w = normalize(mix(w, normal, roughness * roughness)); w = inverseTransformDirection(w, viewMatrix); 
  #ifdef R_SOFT
  return rShE(w) * envMapIntensity;
  #else
  return textureCubeUV(envMap, envMapRotation * w, roughness).rgb * envMapIntensity;
  #endif
  #else
  return vec3(0.);
  #endif
}
#endif
`;
// opt: { rule, ground, wall, noGao, extraV, extraF: fn(fs), key }
export function patchShader(sh, opt = {}) {
  Object.assign(sh.uniforms, U); if (!sh.uniforms.gaoMap.value) sh.uniforms.gaoMap = { get value() { return U.gaoMap.value || white; } };
  sh.vertexShader = VS_HEAD + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>' + VS_END);
  let f = sh.fragmentShader; const R = opt.rule;
  f = f.replace('#include <common>', '#include <common>\n').replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + FS_HEAD + (R ? FS_DET : ''));
  f = f.replace('#include <lights_fragment_begin>', lfb).replace('#include <envmap_physical_pars_fragment>', (opt.leaf || opt.soft || opt.sh ? '#define R_SOFT\n' : '') + ENVP);
  if (R) {
    const L = LAY[R.l].toFixed(1), s = (1 / R.s).toFixed(4), col = R.m ? `vec3(${R.m.map(x => x.toFixed(4)).join(',')})` : 'vec3(1.)';
    f = f.replace('#include <map_fragment>', `vec3 rBase = diffuseColor.rgb;\n#include <map_fragment>
      if (rDet > .5) {
        vec3 T_, B_; vec2 uv_; vec3 gn = normalize(vGN); rAx(vGW, gn, uv_, T_, B_); float dist_ = length(vGW - cameraPosition);
        vec2 q = uv_ * ${s}; vec3 c_ = texture(rC, vec3(q, ${L})).rgb * 2.; float fr_ = smoothstep(22., 75., dist_); if (fr_ > 0.) { vec3 cf = texture(rC, vec3(mat2(.6, .8, -.8, .6) * q * .19 + .31, ${L})).rgb * 2.; c_ = mix(c_, mix(vec3(1.), c_, .35) * mix(vec3(1.), cf, .55), fr_); } vec3 n_ = texture(rN, vec3(q, ${L})).xyz;
        ${R.two ? `{ vec2 q2 = mat2(.8, .6, -.6, .8) * q * .71 + 3.7; float k2 = smoothstep(.38, .62, rnz(uv_ * .23) * .6 + rnz(uv_ * .9) * .4); vec3 c2 = texture(rC, vec3(q2, ${L})).rgb * 2., n2 = texture(rN, vec3(q2, ${L})).xyz; n2.xy = mat2(.8, -.6, .6, .8) * (n2.xy - .5) + .5; c_ = mix(c_, c2, k2 * (1. - fr_)); n_ = mix(n_, n2, k2); }` : ''}
        float mac = rfb(uv_ * .13 + 1.7) * .45 + rfb(uv_.yx * .037 + rnz(uv_ * .05) * .8) * .55;
        ${R.k ? `diffuseColor.rgb = rBase * ${col} * c_;` : `diffuseColor.rgb *= mix(vec3(1.), c_, ${R.a.toFixed(2)});`}
        ${R.mac ? `diffuseColor.rgb *= 1. + (mac - .5) * ${(R.mac * 2).toFixed(2)};` : ''}
        ${R.green ? `{ float gg = smoothstep(.40, .62, rfb(uv_ * .055 + 9.)); diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.14, 1.0, .92), diffuseColor.rgb * vec3(.66, .90, .58), gg); }` : ''}
        ${R.wall ? `if (abs(gn.y) < .5) { float st = (rnz(vec2(uv_.x * 1.9, uv_.y * .22)) * .6 + rnz(vec2(uv_.x * 6., uv_.y * .5)) * .4) * (.55 + .6 * rnz(uv_ * vec2(.33, .6) + 5.)); diffuseColor.rgb *= 1. - ${R.wall.toFixed(2)} * smoothstep(.45, .85, st);
          float sp = smoothstep(.75, .0, vGW.y + (rnz(uv_ * vec2(1.7, .6)) - .5) * .5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .22, .15) * (.5 + .5 * dot(diffuseColor.rgb, vec3(.333))), sp * ${(R.wall * 1.5).toFixed(2)}); }
        else if (gn.y > .5) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .30, .23), ${(R.wall * .9).toFixed(2)} * smoothstep(.35, .8, mac)); }` : ''}
        rRg = n_.z; float ns = ${R.n.toFixed(2)} * (1. - smoothstep(25., 90., dist_)); vec2 nxy = (n_.xy * 2. - 1.) * ns; rNw = normalize(gn + T_ * nxy.x + B_ * nxy.y); rHasN = step(.001, ns); if (dot(rNw, gn) < 0.) rNw = gn;
      }`);
    const fac = opt.facade;
    f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      if (rDet > .5) roughnessFactor = clamp(mix(roughnessFactor, rRg, ${R.k ? '.9' : '.35'}), .04, 1.);
      ${fac ? `{ vec3 tc = diffuseColor.rgb; float gl = smoothstep(.02, -.005, tc.r - tc.b * .92) * smoothstep(.22, .12, tc.g); roughnessFactor = mix(roughnessFactor, .05, gl); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .35, gl);
        if (rWin > .01) rGlow += gl * rRoom(floor(vMapUv * vec2(2., 1.) + vec2(0., 1e-3)) + vec2(floor(dot(vGW, normalize(vGN)) * .5 + .25) * 7., floor(vGN.x * 3. + .5)), 1. - fract(vMapUv.y)); }` : ''}`);
    if (R.n) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (rHasN > .5) { vec3 dw = normalize((viewMatrix * vec4(rNw - normalize(vGN), 0.)).xyz + vec3(1e-6)) * length(rNw - normalize(vGN)); normal = normalize(normal + dw); }`);
  }
  if (opt.glow === 'win') f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      if (rWin > .01) { vec3 gn = normalize(vGN); vec2 q = abs(gn.x) > abs(gn.z) ? vec2(vGW.z, vGW.y) : vec2(vGW.x, vGW.y); rGlow += rRoom(floor(q / vec2(2.6, 3.25) + vec2(.54, 0.)) + vec2(floor(dot(vGW, gn) * .25 + .2) * 5., 0.), fract(q.y / 3.25)) * .8 * (.62 + .38 * smoothstep(-.2, .5, sin(q.x * 19. + sin(q.x * 3.) * 2.) + (rnz(vec2(q.x * .7, 3.)) - .5) * 3.)) * mix(.35 + .65 * rnz(vec2(q.x * 2.6, floor(q.y / 3.25) * 5.)), 1., smoothstep(.30, .42, fract(q.y / 3.25))); }`);
  if (opt.glow === 'lamp') f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n rGlow += vec3(1., .80, .52) * 5. * rNight;');
  if (opt.extraF) f = opt.extraF(f);
  const w = opt.noGao ? null : opt.ground ? 'float w = 1.0;' : 'float w = (1.0 - smoothstep(0.0, 1.3, vGW.y)) * 0.85;';
  f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
    {
      vec3 wn_ = normalize(vGN); ${opt.leaf ? '' : 'wn_ *= sign(dot(wn_, cameraPosition - vGW) + 1e-5);'} vec4 rl = rLight(vGW, wn_); float sky_ = mix(.10, 1.0, rl.a);
      reflectedLight.indirectDiffuse *= sky_ * rAmb; reflectedLight.indirectSpecular *= mix(.12, 1.0, smoothstep(.05, .75, rl.a)) * rAmb;
      ${opt.soft ? 'reflectedLight.indirectSpecular *= .30; reflectedLight.directSpecular *= .4;' : ''}
      reflectedLight.indirectDiffuse += rl.rgb * rBnc * RECIPROCAL_PI * diffuseColor.rgb * (1. - metalnessFactor) * ${(opt.bounce ?? 1.15).toFixed(2)};
      ${w ? `vec3 gp = vGW + vec3(vGN.x, 0.0, vGN.z) * ${opt.ground ? '0.0' : '0.3'}; vec2 gUv = vec2((gp.x - gaoP.x) / gaoP.z, (-gp.z - gaoP.y) / gaoP.z);
      float g = (gUv.x > 0.0 && gUv.x < 1.0 && gUv.y > 0.0 && gUv.y < 1.0) ? texture2D(gaoMap, gUv).r : 1.0; g = pow(g, 1.5); ${w} g = mix(1.0, g, w);
      reflectedLight.indirectDiffuse *= g; reflectedLight.indirectSpecular *= g; reflectedLight.directDiffuse *= mix(1.0, g, 0.35);` : ''}
      if (rNight > .01) reflectedLight.directDiffuse += rLamps(vGW, wn_) * diffuseColor.rgb * (1. - metalnessFactor * .7) * RECIPROCAL_PI${opt.leaf ? ' * .8' : ''};
      ${opt.hk ? '' : 'if (rNight > .01) reflectedLight.directDiffuse += rFlood(vGW, wn_) * diffuseColor.rgb * RECIPROCAL_PI;'}
      reflectedLight.directDiffuse += rGlow;
    }`);
  sh.fragmentShader = f;
}
export function patch(m) {
  if (m.userData.ao || !m.isMeshStandardMaterial || /^leaf|sky/.test(m.name)) return; m.userData.ao = 1;
  const rule = ruleOf(m.name), ground = GROUND.test(m.name), facade = /^fac_/.test(m.name), glass = /glass|win|pool|mirror/.test(m.name), glow = /^(villa_glass|school_glass)/.test(m.name) ? 'win' : /^lamp_head/.test(m.name) ? 'lamp' : '';
  const opt = { rule, soft: !!rule && /^(dirt|lawn|ground)$/.test(rule.l), ground, facade, glow, noGao: glass || /^mural/.test(m.name) };
  m.onBeforeCompile = sh => patchShader(sh, opt);
  const key = 'real|' + (rule ? RULES.findIndex(r => r[1] === rule) : '-') + ground + facade + opt.noGao + glow; m.customProgramCacheKey = () => key;
}

// ---- small surface fixes that need no shader ----
export function tune(o, m, maxAniso) {
  const n = m.name;
  if (/^(red_planks|wood_red|canopy_rb|red_paint|maint_red|container_red)/.test(n)) { m.envMapIntensity = .55; if (!m.userData.sun) { m.userData.sun = 1; m.color.multiply(new THREE.Color(.90, .86, .84)); } }
  if (/^(white_plaster|villa_white|ra_white|road_white|store_white|fac_)/.test(n) && !m.userData.alb) { m.userData.alb = 1; m.color.multiplyScalar(.80); }   // real white walls reflect ~70-80%, not 100%
  if (/^(paving|sidewalk|curb|concrete)/.test(n) && !m.userData.alb) { m.userData.alb = 1; m.color.multiplyScalar(.74); }
  { const r = ruleOf(n); if (r && r.k && m.normalMap) m.normalMap = null; }     // these get the scanned relief instead of the drawn one
  if (m.normalMap) { m.normalMap.anisotropy = 4; m.normalScale.setScalar(1.25); }
  if (/^roof_tile/.test(n) && !m.userData.tile) { m.userData.tile = 1; const L = new THREE.TextureLoader(); const old = m.map;
    L.load(BASE + 'tiles_c.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; t.flipY = false; if (old) { t.repeat.copy(old.repeat).multiplyScalar(.75); } m.map = t; m.color.set('#ffd9c4');
      L.load(BASE + 'tiles_n.webp', q => { q.wrapS = q.wrapT = THREE.RepeatWrapping; q.flipY = false; q.repeat.copy(t.repeat); m.normalMap = q; m.normalScale.set(1.5, 1.5); m.needsUpdate = true; }); }); }
}

// ---- files ----
const img = async f => { const r = await fetch(BASE + f); if (!r.ok) throw new Error(f + ' ' + r.status); const b = await r.blob(); try { return await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch (e) { return createImageBitmap(b); } };
function px(b, w = b.width, h = b.height) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; }
const idle = () => new Promise(r => setTimeout(r, 0));
async function layers(sfx, S, srgb) {
  const N = Object.keys(LAY).length, out = new Uint8Array(S * S * 4 * N); let i = 0;
  for (const k of Object.keys(LAY)) { out.set(px(await img(k + sfx), S, S), S * S * 4 * i++); await idle(); }
  const t = new THREE.DataArrayTexture(out, S, S, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export async function loadDetail(touch) { try { const S = touch ? 512 : 1024; const [c, n] = [await layers('_c.webp', S, true), await layers('_n.webp', S, false)]; U.rC.value = c; U.rN.value = n; U.rDet.value = 1; } catch (e) { console.warn('detail', e); } }
export async function loadLight() {
  try { const [b, v] = await Promise.all([img('light_b.webp'), img('light_v.webp')]); const B = px(b), V = px(v), N = 256, D = 16, out = new Uint8Array(N * N * D * 4);
    for (let k = 0; k < D; k++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const s = (((k >> 2) * N + y) * 1024 + (k & 3) * N + x) * 4, d = ((k * N + y) * N + x) * 4; out[d] = B[s]; out[d + 1] = B[s + 1]; out[d + 2] = B[s + 2]; out[d + 3] = V[s]; }
    const t = new THREE.Data3DTexture(out, N, N, D); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
    U.rVol.value = t; U.rVolOn.value = 1; } catch (e) { console.warn('light', e); }
}

// ---- wide sun shadow, drawn once ----
// (has to run inside renderer.render, so it hooks the next shadow update)
let farTodo = false, farHook = false;
export function captureFar(o) { const sm = o.renderer.shadowMap; farTodo = true; if (!farHook) { farHook = true; const r0 = sm.render; sm.render = function (l, s, c) { if (farTodo && sm.needsUpdate) { farTodo = false; doFar(o, (a, b, d) => r0.call(sm, a, b, d)); sm.needsUpdate = true; } return r0.call(sm, l, s, c); }; } sm.needsUpdate = true; }
function doFar({ renderer, scene, camera, sun, touch }, draw) {
  const S = sun.shadow, c = S.camera, keep = { l: c.left, r: c.right, t: c.top, b: c.bottom, n: c.near, f: c.far, sz: S.mapSize.x, map: S.map, p: sun.position.clone() };
  const sm = renderer.shadowMap, R = 270, N = Math.min(touch ? 2048 : 4096, renderer.capabilities.maxTextureSize);
  Object.assign(c, { left: -R, right: R, top: R, bottom: -R, near: 20, far: 1100 }); c.updateProjectionMatrix(); S.mapSize.set(N, N); S.map = null; sun.position.setLength(520); sun.updateMatrixWorld();
  const old = U.rFar.value; let done = false;
  try { sm.needsUpdate = true; draw([sun], scene, camera); if (S.map) { if (U.rFar.rt) U.rFar.rt.dispose(); U.rFar.rt = S.map; U.rFar.value = S.map.texture; U.rFarM.value.copy(S.matrix); U.rFarPx.value = 1 / N; U.rFarOn.value = 1; done = true; } } catch (e) { console.warn('far shadow', e); U.rFar.value = old; }
  Object.assign(c, { left: keep.l, right: keep.r, top: keep.t, bottom: keep.b, near: keep.n, far: keep.f }); c.updateProjectionMatrix(); S.mapSize.set(keep.sz, keep.sz); S.map = keep.map; sun.position.copy(keep.p); sun.updateMatrixWorld(); sm.needsUpdate = true; return done;
}

// ---- sky: the same sky, twice as sharp, with fine cloud detail ----
export const SKY = { t: { value: null }, eve: { value: 0 }, ngt: { value: 0 }, sd: { value: new THREE.Vector3(-1, .2, .3).normalize() }, md: { value: new THREE.Vector3(.55, .74, .38).normalize() }, tm: { value: 0 } };
export function skyDome(scene) {
  const u = SKY;
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: u, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D t; uniform float eve, ngt, tm; uniform vec3 sd, md;
      float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      vec3 s(vec3 v){ vec2 q = vec2(atan(v.z, v.x) * .15915494 + .5, asin(clamp(v.y, -1., 1.)) * .31830989 + .5); vec3 c = textureLod(t, q, 0.).rgb; c = min(c, .985); return c / (1. - c); }
      void main(){ vec3 v = normalize(d); vec3 a = v * 70., b = v * 190.; vec3 w = vec3(n(a), n(a + 31.), n(a + 57.)) - .5, w2 = vec3(n(b), n(b + 31.), n(b + 57.)) - .5; vec3 p = normalize(v + w * .010 + w2 * .005);
        vec3 c = s(p), o = s(normalize(v + w.yzx * .016)); c = clamp(c + (c - o) * .5, min(c, o) * .92, max(c, o) * 1.08);
        float e = smoothstep(.16, -.02, v.y); c = mix(c, vec3(.80, .86, .93) * 1.0, e * .62);
        if (eve + ngt > .001) {
          float cl = smoothstep(.62, 1.05, c.r / max(c.b, 1e-3)) * smoothstep(-.02, .10, v.y), y = max(v.y, 0.);      // how much cloud is here
          float az = dot(normalize(v.xz + 1e-5), normalize(sd.xz)) * .5 + .5, near_ = pow(az, 3.);
          vec3 lo = mix(vec3(.62, .36, .40), vec3(1.15, .50, .24), near_), mid = mix(vec3(.36, .33, .52), vec3(.95, .52, .36), near_), hi = vec3(.13, .21, .46);
          vec3 e1 = mix(lo, mid, smoothstep(0., .16, y)); e1 = mix(e1, hi, smoothstep(.10, .62, y)); float sun = max(dot(v, sd), 0.);
          e1 += vec3(1.6, .75, .28) * (pow(sun, 14.) * .5 + pow(sun, 120.) * .9) + vec3(9., 5.2, 2.4) * smoothstep(.99955, .99985, sun);
          vec3 cc = mix(mix(vec3(.50, .30, .40), vec3(1.35, .50, .26), near_), vec3(.60, .40, .48), smoothstep(.15, .7, y)); e1 = mix(e1, cc * (.65 + .5 * c.g), cl * .82);
          vec3 n1 = mix(vec3(.022, .022, .029), vec3(.0065, .010, .025), smoothstep(0., .5, y)) + vec3(.012, .008, .004) * exp(-y * 11.);
          vec3 g_ = v * 210.; vec3 gi = floor(g_), gf = fract(g_) - .5; float hs = h(gi), st = step(.9925, hs) * smoothstep(.34, .0, length(gf + (vec3(h(gi + 3.), h(gi + 5.), h(gi + 9.)) - .5) * .5)); st *= .5 + .5 * sin(tm * (1.5 + 4. * h(gi + 1.)) + hs * 900.) * .6 + .2;
          n1 += st * vec3(.85, .92, 1.1) * .85 * smoothstep(.02, .30, y) * (1. - cl * .95); float mo = dot(v, md); vec3 mp = (v - md) * 60.; float disk = smoothstep(.99974, .99982, mo);
          n1 = mix(n1, vec3(.020, .024, .036) * (.6 + c.g) + vec3(.05, .058, .075) * pow(max(mo, 0.), 24.), cl * .85); n1 += vec3(.10, .12, .16) * pow(max(mo, 0.), 90.) * .5; n1 = mix(n1, vec3(1.5, 1.45, 1.3) * (.72 + .5 * n(mp * 1.7 + 4.)), disk);
          c = mix(mix(c, e1, eve), n1, ngt);
        }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m); o.frustumCulled = false; o.renderOrder = 50; o.name = 'skydome'; o.raycast = () => {}; o.visible = false; scene.add(o);
  new THREE.TextureLoader().load(BASE + 'sky.webp', t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; u.t.value = t; o.visible = true; scene.background = null; }, undefined, e => console.warn('sky', e));
  return o;
}

// ---- grass: real blades near the visitor ----
export async function initGrass({ scene, camera, touch }) {
  const [sb, hb] = await Promise.all([img('surf.webp'), img('surf_h.png')]); const N = 1024, s = px(sb), h = px(hb), d = new Float32Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { d[i * 4] = s[i * 4] / 255; d[i * 4 + 1] = s[i * 4 + 1] / 255; d[i * 4 + 2] = s[i * 4 + 2] / 255; d[i * 4 + 3] = (h[i * 4] * 256 + h[i * 4 + 1]) / 65535 * 12 - 2; }
  const half = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) half[i] = THREE.DataUtils.toHalfFloat(d[i]);
  const tex = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const out = []; const lawn = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < N * N; i++) if (d[i * 4] > .5) { const x = (i % N) / N * 220 - 110, z = Math.floor(i / N) / N * 220 - 110; lawn[0] = Math.min(lawn[0], x); lawn[1] = Math.min(lawn[1], z); lawn[2] = Math.max(lawn[2], x); lawn[3] = Math.max(lawn[3], z); }
  // kind 0: dense short lawn. kind 1: sparse taller dry tufts on open soil and at the edges of the sand
  for (const K of [{ k: 0, R: touch ? 9 : 17, n: touch ? 9000 : 42000, blades: 5, w: .0085, h: .075, sp: .055 }, { k: 1, R: touch ? 22 : 46, n: touch ? 2200 : 9500, blades: 7, w: .0075, h: .27, sp: .15 }]) {
    const g = new THREE.InstancedBufferGeometry(), P = [], C = [], I = [], seg = K.k ? 2 : 1; let r = 1234 + K.k; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let b = 0; b < K.blades; b++) { const a = rnd() * 6.283, q = Math.sqrt(rnd()) * K.sp, lx = Math.cos(a) * q, lz = Math.sin(a) * q, f = rnd() * 6.283, ln = .25 + rnd() * .6, hh = .6 + rnd() * .5, o = P.length / 3, cx = Math.cos(f), cz = Math.sin(f), la = a + (rnd() - .5) * 1.5;
      for (let i = 0; i <= seg; i++) { const t = i / seg, w = K.w * (1 - t * .92) * (.8 + rnd() * .4), bx = Math.cos(la) * ln * t * t, bz = Math.sin(la) * ln * t * t; P.push(lx + bx * K.h - cx * w, t * hh, lz + bz * K.h - cz * w, lx + bx * K.h + cx * w, t * hh, lz + bz * K.h + cz * w); const cc = rnd(); C.push(t, cc, t, cc); if (i < seg) { const p = o + i * 2; I.push(p, p + 1, p + 2); if (i < seg - 1) I.push(p + 1, p + 3, p + 2); } } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('bl', new THREE.Float32BufferAttribute(C, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I);
    const off = new Float32Array(K.n * 4); for (let i = 0; i < K.n; i++) { off[i * 4] = rnd(); off[i * 4 + 1] = rnd(); off[i * 4 + 2] = rnd(); off[i * 4 + 3] = rnd(); }
    g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = K.n;
    const uC = { value: new THREE.Vector3() }, m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8, side: THREE.DoubleSide, envMapIntensity: .8 }); m.name = 'grassblades';
    m.onBeforeCompile = sh => {
      patchShader(sh, { noGao: true, leaf: true, soft: 1, extraF: f => f.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = vGc;').replace('#include <common>', '#include <common>\nvarying vec3 vGc;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') });
      sh.uniforms.gS = { value: tex }; sh.uniforms.gC = uC;
      sh.vertexShader = `uniform sampler2D gS; uniform vec3 gC; attribute vec2 bl; attribute vec4 off; uniform float rTime; varying vec3 vGc;\n` + sh.vertexShader.replace('#include <begin_vertex>', `
        float R_ = ${K.R.toFixed(1)}; vec2 o_ = off.xy * 2. * R_; vec2 xz = mod(o_ - gC.xz + R_, 2. * R_) - R_ + gC.xz; float ds = length(xz - gC.xz);
        vec4 sf = textureLod(gS, (xz + 110.) / 220., 0.); float nz = sin(xz.x * .37 + sin(xz.y * .23) * 2.) * .5 + .5, nz2 = fract(sin(dot(floor(xz * 1.3), vec2(12.98, 78.2))) * 43758.5);
        float want = ${K.k ? 'max(sf.g * (.18 + .62 * nz * nz2), sf.b * .030 * step(.6, nz2))' : 'sf.r'}; float keep = step(off.z, want) * step(ds, R_ * .98) * step(max(abs(xz.x), abs(xz.y)), 109.);
        float gr = (1. - smoothstep(R_ * .62, R_ * .97, ds)) * keep; float hg = ${K.h.toFixed(3)} * (.65 + .7 * off.w) * ${K.k ? '(.55 + .75 * nz2)' : '1.'} * gr; float an = off.w * 6.283; mat2 ro = mat2(cos(an), -sin(an), sin(an), cos(an));
        vec2 bp = ro * position.xz * gr * step(.001, keep) * (1. + ds * ${K.k ? '.035' : '.10'}); vec3 transformed = vec3(xz.x + bp.x, sf.a + position.y * hg - .004, xz.y + bp.y);
        float wv = sin(rTime * 1.9 + xz.x * .7 + xz.y * .5) + .5 * sin(rTime * 3.7 + xz.x * 1.9); transformed.xz += vec2(.05, .03) * wv * position.y * position.y * hg * 1.6;
        ${K.k ? 'vec3 dry = mix(vec3(.40, .31, .15), vec3(.13, .17, .045), smoothstep(.35, .75, nz) * off.w * 1.2); vGc = dry * mix(.45, 1.15, bl.x) * (.75 + .5 * bl.y);' : 'vGc = mix(vec3(.030, .065, .010), mix(vec3(.095, .185, .030), vec3(.19, .21, .065), step(.86, bl.y)), bl.x) * (.75 + .5 * off.w);'}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3((bl.y - .5) * .5, 1., (off.w - .5) * .5));');
    };
    m.customProgramCacheKey = () => 'grass' + K.k;
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.raycast = () => {}; o.name = 'grass' + K.k; scene.add(o); out.push([o, uC, K]);
  }
  return { update() { const y = camera.position.y, lv = window.__lvl ?? 2; for (const [o, , K] of out) o.geometry.instanceCount = Math.floor(K.n * [0, .32, 1][lv]); for (const [o, c, K] of out) { const p = camera.position; o.visible = y < (K.k ? 26 : 12) && (K.k > 0 || Math.hypot(Math.max(0, lawn[0] - p.x, p.x - lawn[2]), Math.max(0, lawn[1] - p.z, p.z - lawn[3])) < K.R); c.value.set(camera.position.x, 0, camera.position.z); const f = _f.set(0, 0, -1).applyQuaternion(camera.quaternion); f.y = 0; f.normalize(); c.value.addScaledVector(f, K.R * .72); } }, meshes: out.map(x => x[0]) };
}
const _f = new THREE.Vector3();
