// ===========================
// 3D の映像の舞台（コイン coin3d.js・サイコロ dice3d.js・じゃんけんの手 hand3d.js が載る）
// カメラ・光・影・映り込み・大きさの追従・片づけと、toss / rest / skip / dispose の口を持つ。載せる物は「何 ms の時にどこに在るか」だけを決める
// どれが出るかは pick.js が先に決める。舞台はその結果へ向けて動かすだけ
// ===========================
import * as THREE from './happyo/vendor/three/three.module.min.js';

export { THREE };

/** 0〜1 に丸めた、なめらかな立ち上がり */
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** canvas に描いた絵を貼る物にする。color は色の絵（凹凸の絵は false） */
export function picture(w, h, color, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 映り込む部屋（明るい窓 3 つと、暗い床） */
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
  scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) { for (const k of ['map', 'bumpMap']) if (m[k]) m[k].dispose(); m.dispose(); }
  });
}

/**
 * box の中に舞台を作り、act を載せる。描けない時は throw
 * act: { ms（動きの長さ）, sounds（[{ at, beep }]）, light（光の位置）, metal（金属の階調にするか）, env（映り込みの強さ）, build(scene) → draw(from, to, ms, camera) }
 *   draw は、from が出ている所から to へ向かう動きの ms の時の形に置く。ms が act.ms の時は、to で止まった形
 * 返りの toss(i) は動いて止まると解ける Promise、rest(i) は動かさずに置く、skip() は止まった所まで飛ばす、dispose() は片づける
 * onSound(beep) は音の鳴る時点ごと（音を鳴らす側が使う）
 */
export function mount(box, act, onSound) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = act.metal ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  box.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.environment = room(renderer); scene.environmentIntensity = act.env || 1;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const key = new THREE.DirectionalLight(0xfff4dd, 2.2);
  key.position.set(...act.light); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.normalBias = 0.05;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  scene.add(key);
  if (!act.metal) scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 1.3));   // 金属は映り込みだけで足りる
  const table = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.38 }));
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true; scene.add(table);
  const draw = act.build(scene);

  let now = 0, raf = 0, end = null;
  function show(from, to, ms) { draw(from, to, ms, camera); renderer.render(scene, camera); }
  function rest(i) { now = i; show(i, i, act.ms); }
  function fit() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = 2 * Math.atan(Math.tan(Math.PI / 12) * Math.max(1, h / w)) * 180 / Math.PI;   // 縦長でも、横に入る幅は同じ
    camera.updateProjectionMatrix();
    if (!end) rest(now);
  }
  const watch = new ResizeObserver(fit); watch.observe(box); fit();

  function toss(to) {
    const from = now;
    let t0 = null, heard = 0;
    return new Promise((resolve) => {
      end = () => { cancelAnimationFrame(raf); end = null; rest(to); resolve(); };
      const frame = (time) => {
        if (t0 === null) t0 = time;
        const ms = time - t0;
        for (; heard < act.sounds.length && ms >= act.sounds[heard].at; heard++) if (onSound) onSound(act.sounds[heard].beep);
        if (ms >= act.ms) { end(); return; }
        show(from, to, ms);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
  }
  function dispose() { if (end) end(); watch.disconnect(); clear(scene); scene.environment.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); }
  return { toss, rest, skip: () => { if (end) end(); }, dispose };
}
