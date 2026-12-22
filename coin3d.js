// ===========================
// コイントスの 3D のコイン。候補が「表・裏」の時だけ main.js が import() で読む（派手に発表の盤の場面でも同じ物を使う）
// 表か裏かは pick.js が先に決める。コインはその面を上にして止まるように投げるだけ
// 図柄は、実在の貨幣に似せない（日本の貨幣の「表」は花の面、「裏」は年の面だが、ここでは字で示す）
// ===========================
import * as THREE from './happyo/vendor/three/three.module.min.js';

export const TOSS_MS = 1500;    // 手を離れてから、台に当たるまで
const HOP_MS = 300;             // 当たって小さく跳ねる
const ROCK_MS = 750;            // 縁で揺れて、寝る
const TURNS = 7;                // 宙で回る数
const HEIGHT = 3.3;             // いちばん高い所（コインの半径 1）
const THICK = 0.13;

/** 面 side（0 = 表、1 = 裏）が上を向く角度（ラジアン。横の軸のまわり） */
export const angleOf = (side) => side * Math.PI;

/** 今 from（0 か 1）の面が上のコインを、TURNS 回まわして side の面で止める時の、回す量 */
export function sweep(from, side) { return TURNS * 2 * Math.PI + angleOf(side) - angleOf(from); }

/** 投げてから ms の時の、高さ・回った割合・傾き・傾きの向き。最後は高さも傾きも 0 */
export function pose(ms) {
  if (ms < TOSS_MS) { const u = ms / TOSS_MS; return { y: 4 * HEIGHT * u * (1 - u), turn: u, tilt: 0, dir: 0 }; }
  const h = ms - TOSS_MS;
  if (h < HOP_MS) { const u = h / HOP_MS; return { y: 0.9 * u * (1 - u), turn: 1, tilt: 0.3 * u, dir: 0.6 }; }
  const u = Math.min(1, (h - HOP_MS) / ROCK_MS);
  const tilt = 0.3 * Math.pow(1 - u, 1.6);
  return { y: 0, turn: 1, tilt, dir: 0.6 + 9 * u + 9 * u * u };
}

/** 面の絵。色の絵と、凹凸の絵（白いほど高い）を同じ形から描く */
function face(side, bump) {
  const S = 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), m = S / 2;
  g.fillStyle = bump ? '#555' : side ? '#cfd4da' : '#e3b04b'; g.fillRect(0, 0, S, S);
  const ink = bump ? '#fff' : side ? '#59616b' : '#7a4a08';
  g.translate(m, m); g.strokeStyle = g.fillStyle = ink; g.lineCap = 'round';
  g.lineWidth = 26; g.beginPath(); g.arc(0, 0, m - 26, 0, 7); g.stroke();
  for (let i = 0; i < 72; i++) { const a = i / 72 * 2 * Math.PI; g.beginPath(); g.arc(Math.cos(a) * (m - 72), Math.sin(a) * (m - 72), 8, 0, 7); g.fill(); }
  // 表は日の光、裏は波
  if (!side) {
    for (let i = 0; i < 24; i++) {
      g.save(); g.rotate(i / 24 * 2 * Math.PI); g.beginPath(); g.moveTo(-15, -300); g.lineTo(0, i % 2 ? -375 : -405); g.lineTo(15, -300); g.fill(); g.restore();
    }
    g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 278, 0, 7); g.stroke();
  } else {
    g.save(); g.beginPath(); g.arc(0, 0, m - 100, 0, 7); g.clip(); g.lineWidth = 10;
    for (let r = 0; r < 9; r++) for (let x = -5; x <= 5; x++) for (const w of [84, 56, 28]) {
      const y = 460 - r * 44, dx = x * 176 + (r % 2 ? 88 : 0);
      g.fillStyle = bump ? '#555' : '#cfd4da'; if (w === 84) { g.beginPath(); g.arc(dx, y, w, Math.PI, 0); g.fill(); }
      g.beginPath(); g.arc(dx, y, w, Math.PI, 0); g.stroke();
    }
    g.restore();
    g.fillStyle = bump ? '#555' : '#cfd4da'; g.beginPath(); g.arc(0, -30, 292, 0, 7); g.fill();
    g.lineWidth = 12; g.beginPath(); g.arc(0, -30, 278, 0, 7); g.stroke();
  }
  g.fillStyle = ink; g.font = '900 380px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(side ? '裏' : '表', 0, side ? -18 : 12);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  if (!bump) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 縁のぎざぎざ（凹凸の絵） */
function reeds() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 1;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 8, 1); g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 1);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(120, 1);
  return t;
}

/** 金属に映り込む部屋（明るい窓 3 つと、暗い床） */
function room(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color('#5b5f68');
  const add = (w, h, x, y, z, power) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power * 0.94), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  add(7, 2, 0, 7, -9, 5); add(3, 6, -8, 4, 1, 3.5); add(3, 5, 8, 3, 3, 2.5); add(30, 30, 0, -8, 0, 0.55);
  const p = new THREE.PMREMGenerator(renderer), env = p.fromScene(s, 0.03).texture;
  p.dispose(); clear(s);
  return env;
}
function clear(scene) {
  scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const k of ['map', 'bumpMap']) if (o.material[k]) o.material[k].dispose(); o.material.dispose(); } });
}

/**
 * box の中にコインを置く。返りの toss(side) は投げて止まると解ける Promise、rest(side) は投げずに置く、dispose() は片づける。描けない時は throw
 * onLand は台に当たった時（音を鳴らす側が使う）
 */
export function create(box, onLand) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  box.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.environment = room(renderer);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const key = new THREE.DirectionalLight(0xfff4dd, 2.2);
  key.position.set(-2.5, 9, 2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  scene.add(key);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.38 }));
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true; scene.add(table);

  const coin = new THREE.Group(), rock = new THREE.Group();
  const metal = (o) => new THREE.MeshStandardMaterial({ metalness: 0.92, roughness: 0.3, ...o });
  for (const side of [0, 1]) {
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.97, 96), metal({ map: face(side, false), bumpMap: face(side, true), bumpScale: 5 }));
    f.rotation.x = side ? Math.PI / 2 : -Math.PI / 2;
    f.position.y = (side ? -1 : 1) * (THICK / 2 + 0.001);
    f.castShadow = true; coin.add(f);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.975, 0.025, 12, 128), metal({ color: side ? '#cfd4da' : '#e3b04b' }));
    lip.rotation.x = Math.PI / 2; lip.position.y = (side ? -1 : 1) * THICK / 2; coin.add(lip);
  }
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, THICK, 128, 1, true), metal({ color: '#d9b066', bumpMap: reeds(), bumpScale: 3 }));
  edge.castShadow = true; coin.add(edge);
  rock.add(coin); scene.add(rock);

  let up = 0, raf = 0, end = null;
  const axis = new THREE.Vector3();
  function place(p, angle) {
    coin.rotation.x = angle;
    axis.set(Math.cos(p.dir), 0, Math.sin(p.dir));
    rock.quaternion.setFromAxisAngle(axis, p.tilt);
    rock.position.y = p.y + THICK / 2 + Math.sin(p.tilt);
    // カメラは、上がったコインを追いながら引く
    camera.position.set(0, 4.9 + p.y * 0.95, 3.5 + p.y * 0.75); camera.lookAt(0, p.y * 0.72, 0);
    renderer.render(scene, camera);
  }
  const REST = { y: 0, tilt: 0, dir: 0 };
  function rest(side) { up = side; place(REST, angleOf(side)); }
  function fit() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w < h ? 30 * Math.min(1.7, h / w) : 30; camera.updateProjectionMatrix();
    if (!end) rest(up);
  }
  const watch = new ResizeObserver(fit); watch.observe(box); fit();

  function toss(side) {
    const from = up, total = sweep(from, side);
    let t0 = null, hit = false;
    return new Promise((resolve) => {
      end = () => { cancelAnimationFrame(raf); end = null; rest(side); resolve(); };
      const frame = (now) => {
        if (t0 === null) t0 = now;
        const ms = now - t0, p = pose(ms);
        if (!hit && ms >= TOSS_MS) { hit = true; if (onLand) onLand(); }
        if (ms >= TOSS_MS + HOP_MS + ROCK_MS) { end(); return; }
        place(p, angleOf(from) + total * p.turn);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
  }
  function dispose() { if (end) end(); watch.disconnect(); clear(scene); scene.environment.dispose(); renderer.dispose(); canvas.remove(); }
  return { toss, rest, skip: () => { if (end) end(); }, dispose };
}
