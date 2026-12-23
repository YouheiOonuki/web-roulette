// ===========================
// 3D のじゃんけんの手。候補が「グー・チョキ・パー」の時だけ main.js が import() で読む（演出つきで発表の盤の場面でも同じ物を使う）。舞台は stage3d.js
// 出す手は pick.js が先に決める。手は、グーで 2 回振ってから、その形に開く
// 手のひらと指は 1 枚のなめらかな面（骨のまわりの距離から作る）。指は 3 つの関節で、関節の近くの面を少しずつ回して曲げる
// 右手。座標は、手首が 0・指の先が +y・手のひらの向きが +z・親指の側が +x（1 = およそ 5cm）
// ===========================
import { THREE, mount, smooth } from './stage3d.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- 骨（開いた手） ----------
const rad = (d) => d * Math.PI / 180;
function finger(x, y, z, lean, l1, l2, l3, r) {
  const d = V(Math.sin(rad(lean)), Math.cos(rad(lean)), 0), at = (s) => V(x, y, z).addScaledVector(d, s);
  return { joints: [at(0), at(l1), at(l1 + l2)], tip: at(l1 + l2 + l3), radius: [r * 1.08, r * 1.02, r * 0.94, r * 0.83], root: V(x * 0.55, 0.15, 0) };
}
/** 人さし指・中指・薬指・小指・親指 */
export const DIGITS = [
  finger(0.57, 1.78, 0, 7, 0.86, 0.5, 0.33, 0.2),
  finger(0.18, 1.87, -0.03, 1, 0.95, 0.56, 0.36, 0.205),
  finger(-0.21, 1.79, -0.01, -5, 0.88, 0.52, 0.35, 0.195),
  finger(-0.57, 1.62, 0.04, -13, 0.7, 0.38, 0.3, 0.17),
  { joints: [V(0.36, 0.42, 0.1), V(0.84, 0.98, 0.2), V(1.14, 1.5, 0.26)], tip: V(1.31, 1.91, 0.28), radius: [0.27, 0.23, 0.215, 0.175], root: V(0.2, 0.2, 0.05) },
];
const THUMB = 4;
const PADS = [[V(0.42, 0.5, 0.14), V(0.62, 1.0, 0.13), 0.27], [V(-0.42, 0.4, 0.09), V(-0.5, 1.05, 0.08), 0.27], [V(-0.4, 1.45, 0.05), V(0.45, 1.55, 0.05), 0.2]];   // 親指のつけ根・小指の側・指のつけ根のふくらみ
const WRIST = [[V(-0.17, -0.5, 0), V(-0.17, 0.3, 0), 0.27], [V(0.17, -0.5, 0), V(0.17, 0.3, 0), 0.27]];

// ---------- 形（骨からの距離） ----------
const AB = V(), AP = V();
function rod(p, a, b, ra, rb) {
  AB.subVectors(b, a); AP.subVectors(p, a);
  const t = Math.min(1, Math.max(0, AP.dot(AB) / AB.lengthSq()));
  return AP.addScaledVector(AB, -t).length() - ra - (rb - ra) * t;
}
const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
/** 指 1 本（つけ根から先まで） */
function digit(p, d) {
  const [a, b, c] = d.joints, r = d.radius;
  return Math.min(rod(p, a, b, r[0], r[1]), rod(p, b, c, r[1], r[2]), rod(p, c, d.tip, r[2], r[3]));
}
const bone = (p, d) => rod(p, d.root, d.joints[0], 0.25, 0.22);
function palm(p) {
  let v = 9;
  for (let i = 0; i < THUMB; i++) v = melt(v, bone(p, DIGITS[i]), 0.2);
  for (const [a, b, r] of PADS) v = melt(v, rod(p, a, b, r, r), 0.22);
  for (const [a, b, r] of WRIST) v = melt(v, rod(p, a, b, r, r), 0.3);
  return v;
}
function skin(p) {
  let f = 9;
  for (let i = 0; i < THUMB; i++) f = melt(f, digit(p, DIGITS[i]), 0.05);
  return melt(melt(palm(p), f, 0.14), digit(p, DIGITS[THUMB]), 0.26);
}

/** 距離が 0 の所に面を張る（升目ごとに頂点 1 つ） */
function surface() {
  const S = 0.045, lo = V(-1.1, -0.45, -0.42), n = [60, 100, 24], idx = (i, j, k) => i + n[0] * (j + n[1] * k);
  const f = new Float32Array(n[0] * n[1] * n[2]), p = V();
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) f[idx(i, j, k)] = skin(p.set(lo.x + i * S, lo.y + j * S, lo.z + k * S));
  const cell = new Int32Array(f.length).fill(-1), pos = [], nor = [], index = [];
  const slope = (q, g) => {
    const e = 0.004, x = q.x, y = q.y, z = q.z;
    g.x = skin(q.set(x + e, y, z)) - skin(q.set(x - e, y, z)); g.y = skin(q.set(x, y + e, z)) - skin(q.set(x, y - e, z)); g.z = skin(q.set(x, y, z + e)) - skin(q.set(x, y, z - e));
    q.set(x, y, z); return g.normalize();
  };
  const g = V();
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let m = 0; const s = V();
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, u = e & 1, w = e >> 1 & 1, a = [i, j, k], b = [i, j, k];
      a[(ax + 1) % 3] += u; b[(ax + 1) % 3] += u; a[(ax + 2) % 3] += w; b[(ax + 2) % 3] += w; b[ax]++;
      const fa = f[idx(...a)], fb = f[idx(...b)];
      if (fa < 0 === fb < 0) continue;
      const t = fa / (fa - fb); m++;
      s.x += a[0] + (b[0] - a[0]) * t; s.y += a[1] + (b[1] - a[1]) * t; s.z += a[2] + (b[2] - a[2]) * t;
    }
    if (!m) continue;
    s.multiplyScalar(S / m).add(lo);
    for (let r = 0; r < 2; r++) { slope(s, g); s.addScaledVector(g, -skin(s)); }
    slope(s, g);
    cell[idx(i, j, k)] = pos.length / 3; pos.push(s.x, s.y, s.z); nor.push(g.x, g.y, g.z);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let ax = 0; ax < 3; ax++) {
    const a = [i, j, k], b = [i, j, k]; b[ax]++;
    const inA = f[idx(...a)] < 0, inB = f[idx(...b)] < 0;
    if (inA === inB) continue;
    const at = (u, w) => { const c = [i, j, k]; c[(ax + 1) % 3] -= u; c[(ax + 2) % 3] -= w; return cell[idx(...c)]; };
    const q = [at(1, 1), at(0, 1), at(0, 0), at(1, 0)];
    if (q.includes(-1)) continue;
    if (inA) index.push(q[0], q[1], q[2], q[0], q[2], q[3]); else index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), index };
}

// ---------- 曲げる ----------
/** 頂点 p が、どの指のどの関節から先に在るか。[指, 重み, 関節 1〜3 の効き方] を、効く指だけ */
function weigh(p) {
  const near = DIGITS.map((d, i) => (i === THUMB ? digit(p, d) : Math.min(digit(p, d), bone(p, d)))), four = near.slice(0, THUMB), own = Math.min(...four);
  // 親指のつけ根は、手のひらとの境を広く取って、ひと続きに動かす
  const thumb = smooth(-0.34, 0.34, Math.min(own, palm(p)) - near[THUMB]);
  const part = four.map((v) => Math.exp((own - v) / 0.035)), sum = part.reduce((s, v) => s + v, 0);
  const w = [...part.map((v) => v / sum * (1 - thumb)), thumb];
  const out = [];
  DIGITS.forEach((d, i) => {
    if (w[i] < 0.005) return;
    const chain = [...d.joints, d.tip], turn = d.joints.map((j, m) => {
      const dir = chain[m + 1].clone().sub(j).normalize().add(j.clone().sub(m ? chain[m - 1] : d.root).normalize()).normalize();
      const half = i === THUMB ? [0.38, 0.2, 0.17][m] : [0.22, 0.17, 0.14][m];
      return smooth(-half, half, p.clone().sub(j).dot(dir));
    });
    out.push([i, w[i], ...turn]);
  });
  return out;
}

/** 手の形。curl = 4 本の指の [つけ根・第二関節・第一関節] の曲げ（度）、lean = 横へ寄せる角度（度）、thumb = 親指の 3 つの骨の向き */
export const SHAPES = [
  { // グー
    curl: [[84, 104, 62], [86, 106, 62], [87, 106, 62], [86, 104, 62]], lean: [-5, -1, 4, 9],
    thumb: [[0.45, 0.43, 0.41], [-0.08, 0.34, 0.54], [-0.42, 0.1, 0.15]], open: 0,
  },
  { // チョキ
    curl: [[4, 6, 4], [4, 6, 4], [84, 104, 62], [84, 102, 62]], lean: [9, -9, 6, 10],
    thumb: [[0.25, 0.45, 0.53], [-0.42, 0.2, 0.36], [-0.4, 0.1, 0.2]], open: 1,
  },
  { // パー
    curl: [[4, 7, 5], [1, 5, 4], [3, 6, 5], [6, 9, 6]], lean: [4, 1, -2, -5],
    thumb: [[0.68, 0.71, 0.16], [0.54, 0.84, 0.1], [0.42, 0.9, 0.04]], open: 1,
  },
];

const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : a + (b - a) * t);
/** 形 a から b へ t 進んだ形。開く時は親指が先に離れ、握る時は後から重なる */
export function between(a, b, t) {
  const first = b.open > a.open ? 1 : 0, early = smooth(0, 0.6, t), late = smooth(0.3, 1, t);
  const f = first ? late : early, h = first ? early : late;
  return { curl: mix(a.curl, b.curl, f), lean: mix(a.lean, b.lean, f), thumb: mix(a.thumb, b.thumb, h), open: mix(a.open, b.open, smooth(0, 1, t)) };
}

/** 形を、指ごとの 3 つの関節の [軸, 角度] に直す */
export function joints(shape) {
  return DIGITS.map((d, i) => {
    if (i !== THUMB) {
      const along = d.tip.clone().sub(d.joints[0]).normalize(), side = along.clone().cross(V(0, 0, 1)), [a, b, c] = shape.curl[i];
      const q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -rad(shape.lean[i])).multiply(new THREE.Quaternion().setFromAxisAngle(side, rad(a)));
      return [spin(q), [side, rad(b)], [side, rad(c)]];
    }
    const chain = [...d.joints, d.tip];
    let before = new THREE.Quaternion();
    return shape.thumb.map((to, m) => {
      const from = chain[m + 1].clone().sub(chain[m]).normalize();
      const all = new THREE.Quaternion().setFromUnitVectors(from, V(...to).normalize());
      const own = before.clone().invert().multiply(all);
      before = all;
      return spin(own);
    });
  });
}
function spin(q) {
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const s = Math.hypot(q.x, q.y, q.z);
  return s < 1e-9 ? [V(1, 0, 0), 0] : [V(q.x / s, q.y / s, q.z / s), 2 * Math.atan2(s, q.w)];
}

/** 頂点を曲げる。turn は weigh の 1 行、j は joints の返り。out に [x, y, z, 向き x, y, z] を足し込む */
function bend(p, n, turn, j, out) {
  const d = DIGITS[turn[0]].joints, rot = j[turn[0]];
  let x = p.x, y = p.y, z = p.z, a = n.x, b = n.y, c = n.z;
  for (let m = 2; m >= 0; m--) {
    const w = turn[2 + m];
    if (!w) continue;
    const [k, angle] = rot[m], o = d[m], C = Math.cos(angle * w), S = Math.sin(angle * w);
    x -= o.x; y -= o.y; z -= o.z;
    const e = (k.x * x + k.y * y + k.z * z) * (1 - C), h = (k.x * a + k.y * b + k.z * c) * (1 - C);
    [x, y, z] = [x * C + (k.y * z - k.z * y) * S + k.x * e + o.x, y * C + (k.z * x - k.x * z) * S + k.y * e + o.y, z * C + (k.x * y - k.y * x) * S + k.z * e + o.z];
    [a, b, c] = [a * C + (k.y * c - k.z * b) * S + k.x * h, b * C + (k.z * a - k.x * c) * S + k.y * h, c * C + (k.x * b - k.y * a) * S + k.z * h];
  }
  const w = turn[1];
  out[0] += x * w; out[1] += y * w; out[2] += z * w; out[3] += a * w; out[4] += b * w; out[5] += c * w;
}

/** 形 shape の時の、指 5 本の先の位置 */
export function tips(shape) {
  const j = joints(shape);
  return DIGITS.map((d, i) => { const o = [0, 0, 0, 0, 0, 0]; bend(d.tip, V(0, 0, 1), [i, 1, 1, 1, 1], j, o); return o.slice(0, 3); });
}

// ---------- 動き ----------
const GRIP_MS = 260, BEAT_MS = 460, REST_MS = 480;
const DOWN = [0.5, 1.5, 2.5].map((b) => GRIP_MS + BEAT_MS * b);   // 下ろした時。1・2 回目は振るだけ、3 回目が「ぽん」
const PON = DOWN[2], OPEN = [PON - 110, PON + 90];                // 指が開く間
export const MS = PON + REST_MS;

/** from の手から to の手へ、ms の時の形・上がっている高さ（0〜1）・下りた後の揺れ */
export function pose(from, to, ms) {
  const lift = ms < GRIP_MS ? smooth(0, GRIP_MS, ms) : ms < PON ? Math.pow(Math.abs(Math.cos(Math.PI * (ms - GRIP_MS) / BEAT_MS)), 1.4) : 0;
  const s = Math.max(0, ms - PON) / 1000, sway = Math.sin(s * 20) * Math.exp(-s * 8) * (1 - smooth(MS - 150, MS, ms));
  const shape = ms < GRIP_MS ? between(SHAPES[from], SHAPES[0], ms / GRIP_MS) : between(SHAPES[0], SHAPES[to], (ms - OPEN[0]) / (OPEN[1] - OPEN[0]));
  return { shape, lift, sway };
}

let made = null;   // 面と、頂点ごとの重み。1 回だけ作る
function glove() {
  if (!made) { made = surface(); const p = V(); made.turn = Array.from({ length: made.pos.length / 3 }, (_, i) => weigh(p.fromArray(made.pos, i * 3))); }
  return made;
}

function build(scene) {
  const { pos, nor, index, turn } = glove();
  const g = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(pos.slice(), 3), N = new THREE.BufferAttribute(nor.slice(), 3);
  g.setAttribute('position', P); g.setAttribute('normal', N); g.setIndex(index);
  const hand = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: '#ffc21f', roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.4 }));
  hand.frustumCulled = false;
  const ring = (points, color) => {
    const m = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(48), 72), new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide }));
    m.scale.z = 0.8; return m;
  };
  const arm = new THREE.Group();
  arm.add(hand, ring([[0.44, -0.4], [0.5, -0.14], [0.56, -0.08], [0.62, -0.14], [0.63, -0.4], [0.62, -0.52], [0.5, -0.55]], '#ffffff'),
    ring([[0.5, -0.46], [0.64, -0.42], [0.7, -0.5], [0.72, -0.8], [0.74, -1.15], [0.68, -1.24], [0.3, -1.26], [0, -1.26]], '#2f55c9'));
  arm.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  scene.add(arm);

  const p = V(), n = V(), out = [0, 0, 0, 0, 0, 0];
  let last = '';
  function form(shape) {
    const key = JSON.stringify(shape);
    if (key === last) return;
    last = key;
    const j = joints(shape);
    for (let i = 0; i < turn.length; i++) {
      out.fill(0); p.fromArray(pos, i * 3); n.fromArray(nor, i * 3);
      for (const t of turn[i]) bend(p, n, t, j, out);
      P.setXYZ(i, out[0], out[1], out[2]); n.set(out[3], out[4], out[5]).normalize(); N.setXYZ(i, n.x, n.y, n.z);
    }
    P.needsUpdate = N.needsUpdate = true;
  }
  return (from, to, ms, camera) => {
    const { shape, lift, sway } = pose(from, to, ms);
    form(shape);
    arm.position.set(0, 1.42 + 0.66 * lift - 0.05 * sway, 0.12 * lift);
    arm.rotation.set(-0.08 - 0.3 * lift + 0.05 * sway, -0.28, 0);
    // グーは寄って、開いた手は指の先まで入れる
    const far = 8.9 + 3.1 * shape.open, y = 1.95 + 0.82 * shape.open + 0.3 * lift;
    camera.position.set(0, y + far * 0.2, far); camera.lookAt(0, y, 0);
  };
}

const beat = (at) => ({ at, beep: [330, 0.07, 'triangle', 0.09] });
const ACT = { ms: MS, light: [-3.2, 7, 5], env: 0.6, build, sounds: [beat(DOWN[0]), beat(DOWN[1]), { at: PON, beep: [660, 0.18, 'triangle', 0.1] }] };
export const create = (box, onSound) => mount(box, ACT, onSound);
