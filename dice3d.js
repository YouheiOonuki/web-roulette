// ===========================
// 3D のサイコロ。候補が「1〜6」の時だけ main.js が import() で読む（演出つきで発表の盤の場面でも同じ物を使う）。舞台は stage3d.js
// 目は pick.js が先に決める。転がり方は決まっていて、その目を上にして止まる
// 目の並びは、日本で多い雌サイコロ（天一地六東五西二南三北四）: 1 を上、2 を手前にすると 3 が右。向かい合う目の和は 7
// ===========================
import { THREE, mount, picture } from './stage3d.js';

const HALF = 0.8, ROUND = 0.17;      // 1 辺の半分・角の丸み
const Q = Math.PI / 2;
// 投げてから止まるまで。to = 終わりの時、hop = 跳ねる高さ、left = 終わりに残っている回転（4 分の 1 回転が 1）
const LEGS = [
  { to: 880, hop: 2.5, left: 6.5 },
  { to: 1260, hop: 0.75, left: 3.4 },
  { to: 1500, hop: 0.2, left: 1.9 },
  { to: 1740, hop: 0, left: 1 },
];
const TURNS = 16;                    // はじめに残っている回転（4 の倍数 = ちょうど何回転か）
const TIP_MS = 420, ROCK_MS = 300;   // 縁で立ってから倒れる・倒れて小さく揺れる
const TIP_AT = LEGS[3].to;
export const MS = TIP_AT + TIP_MS + ROCK_MS;

/** 面の向き（[目, 外へ向く軸]）。並びは BoxGeometry の面の順 */
export const FACES = [[3, [1, 0, 0]], [4, [-1, 0, 0]], [1, [0, 1, 0]], [6, [0, -1, 0]], [2, [0, 0, 1]], [5, [0, 0, -1]]];

/** 候補 i（目は i + 1）を上にする向き */
export function upright(i) {
  const axis = FACES.find((f) => f[0] === i + 1)[1];
  if (axis[1] === -1) return new THREE.Quaternion(1, 0, 0, 0);
  return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...axis), new THREE.Vector3(0, 1, 0));
}

/** 向き q のサイコロの、中心からいちばん低い所まで */
export function reach(q) {
  const e = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;
  return (HALF - ROUND) * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) + ROUND;
}

/** 残っている回転と、跳ねている高さ */
function roll(ms) {
  let at = 0, left = TURNS;
  for (const l of LEGS) {
    if (ms < l.to) { const u = (ms - at) / (l.to - at); return { left: left + (l.left - left) * u, hop: 4 * l.hop * u * (1 - u) }; }
    at = l.to; left = l.left;
  }
  const u = (ms - TIP_AT) / TIP_MS;
  if (u < 1) return { left: 1 - u - 0.62 * Math.sin(2 * Math.PI * u) / (2 * Math.PI), hop: 0 };   // 縁の上で遅くなり、越えると倒れる
  const v = Math.min(1, (u - 1) * TIP_MS / ROCK_MS);
  return { left: -0.055 * Math.sin(2 * Math.PI * v) * (1 - v), hop: 0 };
}

const ROLL = new THREE.Vector3(0, 0, 1), TWIST = new THREE.Vector3(0.5, 0.8, 0.33).normalize();

/** from の目が上の所から、to の目が上で止まる動きの、ms の時の向き q・中心の高さ y・カメラより先へ出た分 x */
export function pose(from, to, ms) {
  const r = roll(ms), fly = Math.min(1, ms / LEGS[0].to), twist = Math.min(1, ms / LEGS[1].to);
  const q = new THREE.Quaternion().setFromAxisAngle(ROLL, r.left * Q)
    .multiply(new THREE.Quaternion().setFromAxisAngle(TWIST, 2 * Math.PI * (1 - Math.pow(1 - twist, 1.5))))
    .multiply(upright(from).slerp(upright(to), fly));
  const w = Math.min(1, ms / (TIP_AT + TIP_MS));
  return { q, y: reach(q) + r.hop, hop: r.hop, x: 0.6 * Math.sin(Math.PI * w) * (1 - w) * (w < 1 ? 1 : 0) };
}

/** 目の位置（面の中心が 0、縁が ±1） */
const A = 0.5;
const PIPS = {
  1: [[0, 0]], 2: [[-A, -A], [A, A]], 3: [[-A, -A], [0, 0], [A, A]], 4: [[-A, -A], [A, -A], [-A, A], [A, A]],
  5: [[-A, -A], [A, -A], [0, 0], [-A, A], [A, A]], 6: [[-A, -A], [-A, 0], [-A, A], [A, -A], [A, 0], [A, A]],
};
const pipSize = (n) => (n === 1 ? 0.35 : 0.19);

/** 角の丸い立方体に、目のくぼみを彫る */
function body() {
  const g = new THREE.BoxGeometry(2, 2, 2, 90, 90, 90), P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv;
  const k = 1 - ROUND / HALF, p = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), per = P.count / 6;
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    c.set(...[p.x, p.y, p.z].map((v) => Math.min(k, Math.max(-k, v))));
    n.copy(p).sub(c).normalize();
    p.copy(c).addScaledVector(n, 1 - k);
    const [num, out] = FACES[Math.floor(i / per)], u = T.getX(i) * 2 - 1, v = T.getY(i) * 2 - 1, R = pipSize(num);
    for (const [a, b] of PIPS[num]) {
      const d = Math.hypot(u - a, v - b);
      if (d >= R) continue;
      const depth = R * 0.42, cut = 1 - (d * d) / (R * R), slope = 2 * depth * d / (R * R);
      p.addScaledVector(n.set(...out), -depth * cut);
      // くぼみの内側の向き: 面の中で (u - a, v - b) の向きへ、中心に向けて倒す
      const f = Math.floor(i / per), s = d ? slope / d : 0, U = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [1, 0, 0], [1, 0, 0], [-1, 0, 0]][f], V = [[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]][f];
      n.set(...out.map((o, j) => o - s * ((u - a) * U[j] + (v - b) * V[j]))).normalize();
    }
    P.setXYZ(i, p.x * HALF, p.y * HALF, p.z * HALF); N.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

/** 面の色。目だけを塗り、縁を暗くする（くぼみの影） */
const paint = (num) => picture(512, 512, true, (g) => {
  g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, 512, 512);
  const R = pipSize(num) * 256;
  for (const [a, b] of PIPS[num]) {
    const x = 256 + a * 256, y = 256 - b * 256, f = g.createRadialGradient(x, y, 0, x, y, R);
    const [mid, rim] = num === 1 ? ['#d8242c', '#a5131b'] : ['#2b2d33', '#101115'];
    f.addColorStop(0, mid); f.addColorStop(0.7, mid); f.addColorStop(1, rim);
    g.fillStyle = f; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
  }
});

function build(scene) {
  const die = new THREE.Mesh(body(), FACES.map(([num]) => new THREE.MeshPhysicalMaterial({ map: paint(num), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.18 })));
  die.castShadow = die.receiveShadow = true;
  const way = new THREE.Group(); way.rotation.y = -0.5; way.add(die); scene.add(way);
  return (from, to, ms, camera) => {
    const p = pose(from, to, ms);
    die.quaternion.copy(p.q); die.position.set(p.x, p.y, 0);
    camera.position.set(0, 5.5 + p.hop * 1.25, 4.7 + p.hop * 1.05); camera.lookAt(0, 0.62 + p.hop * 0.72, 0);
  };
}

const knock = (i, hz, power) => ({ at: LEGS[i].to, beep: [hz, 0.06, 'square', power] });
const ACT = {
  ms: MS, light: [-3, 8, 3], env: 0.6, build,
  sounds: [knock(0, 420, 0.08), knock(1, 380, 0.06), knock(2, 350, 0.04), { at: TIP_AT + TIP_MS, beep: [300, 0.08, 'square', 0.06] }],
};
export const create = (box, onSound) => mount(box, ACT, onSound);
