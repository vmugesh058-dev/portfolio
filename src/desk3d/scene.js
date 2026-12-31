/* The desk, built from Mugesh's own "Cozy desk in 3D" model: his geometry,
   his proportions, his warm palette. What changed here is what had to change to
   put it on the site: the monitor carries the panel's live app UI instead of the
   painted sunset, there is no orbit, the camera drifts slowly, and the materials,
   shadows and light balance were cleaned up so it reads at full-bleed and stays
   dark enough for the text column to sit over it. */

import * as THREE from 'three';

const TAU = Math.PI * 2;

/* ---------------------------------------------------------------- textures */
function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;

function grain(base, dark, light, fine) {
  const w = 512, h = 512, c = cv(w, h), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  const lines = fine ? 2200 : 900;
  for (let i = 0; i < lines; i++) {
    const y = Math.random() * h;
    x.strokeStyle = Math.random() > 0.5 ? dark : light;
    x.globalAlpha = 0.04 + Math.random() * 0.12;
    x.lineWidth = 0.5 + Math.random() * 1.5;
    x.beginPath();
    for (let px = 0; px <= w; px += 18) {
      const yy = y + Math.sin((px / w) * TAU * (1 + Math.random() * 0.03) + i) * (2 + Math.random() * 6);
      if (px === 0) x.moveTo(px, yy); else x.lineTo(px, yy);
    }
    x.stroke();
  }
  x.globalAlpha = 1;
  return c;
}

function plaster(base) {
  const w = 512, h = 512, c = cv(w, h), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 46000; i++) {
    x.fillStyle = Math.random() > 0.5 ? 'rgba(255,240,220,.04)' : 'rgba(30,20,14,.05)';
    x.fillRect(Math.random() * w, Math.random() * h, 1.2, 1.2);
  }
  return c;
}

function leafArt(a, b) {
  const s = 128, c = cv(s, s), x = c.getContext('2d');
  const g = x.createLinearGradient(0, s, s, 0);
  g.addColorStop(0, a); g.addColorStop(1, b);
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(s * 0.5, s * 0.97);
  x.bezierCurveTo(s * 0.07, s * 0.70, s * 0.11, s * 0.12, s * 0.5, s * 0.04);
  x.bezierCurveTo(s * 0.89, s * 0.12, s * 0.93, s * 0.70, s * 0.5, s * 0.97);
  x.fill();
  x.strokeStyle = 'rgba(255,255,255,.16)';
  x.lineWidth = 1.6;
  x.beginPath(); x.moveTo(s * 0.5, s * 0.94); x.lineTo(s * 0.5, s * 0.08); x.stroke();
  return c;
}

function map(canvas, rx, ry) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (rx) t.repeat.set(rx, ry || rx);
  t.anisotropy = 4;
  return t;
}

/* -------------------------------------------------------------------- scene */
const clockText = () => {
  if (typeof window !== 'undefined' && window.__blankClock) return '  :  ';
  const d = new Date();
  const sep = (typeof window !== 'undefined' && window.__colonOn === false) ? ' ' : ':';
  return String(d.getHours()).padStart(2, '0') + sep + String(d.getMinutes()).padStart(2, '0');
};

export class DeskScene {
  constructor(screenCanvas, opts) {
    opts = opts || {};
    this.mobile = !!opts.mobile;
    this.screenCanvas = screenCanvas;
    this.t = 0;
    this.reduceMotion = false;
    this.disposables = [];

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    this.canvas = canvas;

    const R = new THREE.WebGLRenderer({ canvas, antialias: !this.mobile, alpha: false, powerPreference: 'high-performance' });
    R.setPixelRatio(1);
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.toneMapping = THREE.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.0;
    R.shadowMap.enabled = !this.mobile;   /* phones skip the shadow pass entirely; the baked contact shadows carry it */
    R.shadowMap.type = this.mobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer = R;

    const S = new THREE.Scene();
    S.background = new THREE.Color(0x120b07);
    S.fog = new THREE.FogExp2(0x120b07, 0.0075);
    this.scene = S;

    /* his camera: from the chair, a little left of the desk and above it */
    this.camera = new THREE.PerspectiveCamera(38, 1.6, 0.5, 200);
    /* phones render without MSAA, so the long edges of the monitor stair-step.
       A single cheap FXAA pass over the final frame cleans them for one extra
       full-screen sample-free blit, and it is one flag to turn off. */
    if (this.mobile) {
      try {
        const composer = new EffectComposer(R);
        composer.addPass(new RenderPass(this.scene, this.camera));
        const fx = new ShaderPass(FXAAShader);
        composer.addPass(fx);
        this.fxaa = composer;
        this.fxaaPass = fx;
      } catch (e) { this.fxaa = null; }
    }

    this.target = new THREE.Vector3(0, 8.6, 0);
    this.base = new THREE.Vector3(-4, 12, 34);
    this.pan = 0;
    this.camera.position.copy(this.base);
    this.camera.lookAt(this.target);

    /* one vantage per feature: same room, a different place to watch it from */
    this.VANTAGE = [
      { p: [0, 0, 0], t: [0, 0, 0] },
      { p: [2.7, -0.55, -6.3], t: [1.9, -0.2, -0.8] },
      { p: [3.85, 0.55, -1.8], t: [1.35, 0.1, 0.65] },
      { p: [1.15, 2.6, -3.15], t: [0.8, -2.15, 1.25] },
      { p: [-1.35, -2.7, -1.35], t: [-0.55, 0.55, 0.35] }
    ];
    this.vIndex = 0;
    this.vFromP = this.camera.position.clone();
    this.vFromT = this.target.clone();
    this.vProg = 1;
    this.vDur = 0.82;
    this.curP = this.camera.position.clone();
    this.curT = this.target.clone();

    this.build();
  }

  build() {
    const T = THREE, S = this.scene;
    const D = this.disposables;
    const track = o => { D.push(o); return o; };

    const woodTex = map(grain('#5c3016', '#2c1408', '#8a5228', false), 4.5, 1.3);
    const darkTex = map(grain('#231a15', '#0e0906', '#3d2c21', true), 5, 5);
    const wallTex = map(plaster('#b08a63'), 3, 3);
    const leafTex = map(leafArt('#3f6b25', '#1f3d13'));
    const leafTex2 = map(leafArt('#88a536', '#4d6a1c'));
    D.push(woodTex, darkTex, wallTex, leafTex, leafTex2);

    const wood = track(new T.MeshStandardMaterial({ map: woodTex, color: 0xc9a882, roughness: 0.62, metalness: 0 }));
    const dark = track(new T.MeshStandardMaterial({ map: darkTex, color: 0xb8a99c, roughness: 0.55, metalness: 0.08 }));
    const white = track(new T.MeshStandardMaterial({ color: 0xe4d8c2, roughness: 0.4, metalness: 0 }));
    const leaf = track(new T.MeshStandardMaterial({
      map: leafTex, transparent: true, alphaTest: 0.4, side: T.DoubleSide,
      roughness: 0.85, metalness: 0, color: 0xdfe6cf
    }));
    const leaf2 = track(new T.MeshStandardMaterial({
      map: leafTex2, transparent: true, alphaTest: 0.4, side: T.DoubleSide,
      roughness: 0.85, metalness: 0, color: 0xe6ecd4
    }));
    const glow = track(new T.MeshStandardMaterial({ color: 0xffb45a, emissive: 0xff9a3c, emissiveIntensity: 1.1, roughness: 0.6 }));
    const leatherBump = map(grain('#808080', '#5a5a5a', '#a8a8a8', true), 6, 6);
    D.push(leatherBump);
    const leather = track(new T.MeshPhysicalMaterial({
      color: 0x74391a, roughness: 0.52, metalness: 0.02,
      clearcoat: 0.14, clearcoatRoughness: 0.75,
      bumpMap: leatherBump, bumpScale: 0.045
    }));
    const wall = track(new T.MeshStandardMaterial({ map: wallTex, color: 0xbfa084, roughness: 0.95, metalness: 0 }));
    const paper = track(new T.MeshStandardMaterial({ color: 0xe9e1d2, roughness: 0.9, metalness: 0 }));

    const add = (g, m, x, y, z, p) => {
      const o = new T.Mesh(g, m);
      o.position.set(x, y, z);
      const lit = !(m.emissiveIntensity > 0.5);
      o.castShadow = lit; o.receiveShadow = lit;
      (p || S).add(o);
      D.push(g);
      return o;
    };
    const box = (w, h, d, m, x, y, z, p) => add(new T.BoxGeometry(w, h, d), m, x, y, z, p);
    const cyl = (a, b, h, m, x, y, z, p) => add(new T.CylinderGeometry(a, b, h, 24), m, x, y, z, p);
    const ball = (r, m, x, y, z, p) => add(new T.SphereGeometry(r, 20, 14), m, x, y, z, p);
    const rod = (a, b, r, m) => {
      const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A);
      const o = cyl(r, r, d.length(), m, 0, 0, 0);
      o.position.copy(A).add(B).multiplyScalar(0.5);
      o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      return o;
    };

    /* foliage: his clusters, as leaf cards instead of squashed spheres, so a
       plant reads as leaves at full size instead of as green blobs */
    const leafGeo = new T.PlaneGeometry(0.62, 0.5);
    D.push(leafGeo);
    const leaves = (x, y, z, n, w, h, m) => {
      const cnt = this.mobile ? Math.max(4, Math.round(n * 0.6)) : n;
      const inst = new T.InstancedMesh(leafGeo, m, cnt);
      const dummy = new T.Object3D();
      for (let i = 0; i < cnt; i++) {
        dummy.position.set(x + rnd() * w, y + rnd() * h, z + rnd() * 1.1);
        dummy.rotation.set(rnd() * 3, rnd() * 6, rnd() * 3);
        dummy.scale.setScalar(0.7 + Math.random() * 0.7);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = false;
      inst.receiveShadow = true;
      S.add(inst);
      D.push(inst);
    };
    const pot = (x, y, z, r, m) => cyl(r, r * 0.75, r * 1.6, m, x, y + r * 0.8, z);
    const bonsai = (x, y, z) => {
      pot(x, y, z, 0.55, dark);
      rod([x, y + 0.8, z], [x - 0.35, y + 1.6, z], 0.13, wood);
      rod([x - 0.35, y + 1.6, z], [x + 0.25, y + 2.3, z], 0.1, wood);
      [[-0.6, 1.9], [0.3, 2.5], [0.6, 1.7]].forEach(a => leaves(x + a[0], y + a[1], z, 22, 1, 0.4, leaf));
    };

    const tex = (w, h, f, lit) => {
      const c = cv(w, h);
      f(c.getContext('2d'));
      const t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      D.push(t);
      const m = lit
        ? new T.MeshStandardMaterial({ map: t, roughness: 0.88, metalness: 0, emissive: 0xffe8cc, emissiveIntensity: 0.06,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
        : new T.MeshBasicMaterial({ map: t, toneMapped: false,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      D.push(m);
      return m;
    };
    const frame = (x, y, z, w, h, art, f, ry) => {
      const g = new T.Group();
      g.position.set(x, y, z);
      g.rotation.y = ry || 0;
      S.add(g);
      box(w, h, 0.2, f || dark, 0, 0, 0, g);
      add(new T.PlaneGeometry(w - 0.3, h - 0.3), art, 0, 0, 0.17, g);
    };

    const ink = tex(256, 384, c => {
      c.fillStyle = '#e9e1d2'; c.fillRect(0, 0, 256, 384);
      for (let i = 0; i < 45; i++) {
        c.strokeStyle = `rgba(25,20,18,${0.15 + Math.random() * 0.5})`;
        c.lineWidth = 1 + Math.random() * 9;
        c.beginPath();
        c.moveTo(40 + Math.random() * 60, 370);
        c.bezierCurveTo(Math.random() * 256, 250, Math.random() * 256, 120, 90 + Math.random() * 130, 30 + Math.random() * 90);
        c.stroke();
      }
    }, true);

    const sign = tex(200, 280, c => {
      c.fillStyle = '#231b17'; c.fillRect(0, 0, 200, 280);
      c.fillStyle = '#f3dfc4'; c.font = 'italic 46px Georgia, serif'; c.textAlign = 'center';
      ['Good', 'Vibes', 'Only'].forEach((s, i) => c.fillText(s, 100, 80 + i * 65));
    }, true);

    const hills = tex(512, 300, c => {
      const g = c.createLinearGradient(0, 0, 0, 300);
      g.addColorStop(0, '#2b2a5e'); g.addColorStop(1, '#f29a63');
      c.fillStyle = g; c.fillRect(0, 0, 512, 300);
      c.fillStyle = '#ffd99a';
      c.beginPath(); c.arc(370, 170, 45, 0, 7); c.fill();
      ['#6b4a6e', '#3b2b4a'].forEach((k, j) => {
        c.fillStyle = k; c.beginPath(); c.moveTo(0, 300);
        for (let x = 0; x <= 512; x += 64) c.lineTo(x, 190 + j * 45 + (x % 128 ? -30 : 15));
        c.lineTo(512, 300); c.fill();
      });
    }, true);

    let clockCanvas = null;
    const clock = tex(256, 80, c => {
      clockCanvas = c.canvas;   /* the draw callback gets the 2d context, not the canvas */
      c.fillStyle = '#0c0c0c'; c.fillRect(0, 0, 256, 80);
      c.fillStyle = '#fff'; c.font = '56px ui-monospace, monospace'; c.textAlign = 'center';
      c.fillText(clockText(), 128, 60);
    }, false);
    /* tex() returns the material, so the texture is its map */
    this.clockTex = clock.map || clock;
    this.clockMat = clock;
    this.clockCanvas = clockCanvas;

    /* ---- room, desk, chair (his layout) ---- */
    box(16, 22, 0.4, wall, 0, 9, -2.4);
    box(0.4, 22, 9, wall, 7.4, 9, 1.8);
    box(18, 0.3, 14, track(new T.MeshStandardMaterial({ color: 0x2c1c11, roughness: 0.9 })), 0, -2, 2);
    for (let i = 0; i < 6; i++) box(0.3, 9, 0.35, wood, -7.7 + i * 0.55, 15, -2.1);
    box(14.6, 0.45, 5, wood, 0, 3, 0.3);
    /* the desk's end panels: same wood, tinted down so they stop reading as pale slabs */
    const endPanel = track(new T.MeshStandardMaterial({ map: darkTex, color: 0x6a5240, roughness: 0.9, metalness: 0.02 }));
    [-6.3, 6.3].forEach(x => box(1, 4.8, 4, endPanel, x, 0.4, 0));
    box(10, 0.3, 1.8, wood, 0, 4.2, -1);
    [-4.6, 0, 4.6].forEach(x => box(0.3, 0.9, 1.5, dark, x, 3.65, -1));
    box(9.5, 0.06, 2.7, track(new T.MeshStandardMaterial({ color: 0x33302d, roughness: 0.95 })), 0.2, 3.27, 1.2);
    box(5, 0.3, 1.5, wood, -0.1, 3.45, 1.2);
    {
      const keyGeo = new T.BoxGeometry(0.26, 0.16, 0.21);
      const keys = new T.InstancedMesh(keyGeo, dark, 75);
      const kd = new T.Object3D();
      let ki = 0;
      for (let r = 0; r < 5; r++) {
        for (let k = 0; k < 15; k++) {
          kd.position.set(-2.35 + k * 0.32, 3.68, 0.68 + r * 0.26);
          kd.updateMatrix();
          keys.setMatrixAt(ki++, kd.matrix);
        }
      }
      keys.instanceMatrix.needsUpdate = true;
      keys.castShadow = false;
      keys.receiveShadow = true;
      S.add(keys);
      D.push(keys, keyGeo);
    }
    ball(0.4, dark, 3.3, 3.45, 1.3).scale.set(0.8, 0.55, 1.2);
    box(3.6, 0.7, 3, leather, 1.2, 0.9, 4.4);
    box(3.8, 3.2, 0.7, leather, 1.3, 2.2, 5.9).rotation.x = 0.15;
    [-1, 3.5].forEach(x => box(0.5, 0.45, 2.8, leather, x, 1.9, 4.5));
    cyl(0.2, 0.2, 2.4, dark, 1.2, -0.5, 4.4);
    box(3, 0.2, 0.4, dark, 1.2, -1.6, 4.4);
    box(0.4, 0.2, 3, dark, 1.2, -1.6, 4.4);

    /* soft contact shadows so nothing on the desk or the shelves floats */
    const shadowCv = cv(128, 128);
    (() => {
      const x = shadowCv.getContext('2d');
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(0,0,0,.85)');
      g.addColorStop(0.5, 'rgba(0,0,0,.32)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    })();
    const shadowMap = map(shadowCv);
    D.push(shadowMap);
    const shadowMat = track(new T.MeshBasicMaterial({
      map: shadowMap, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false
    }));
    const contact = (x, z, w, d, o, y) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, d), shadowMat.clone());
      m.material.opacity = o == null ? 0.62 : o;
      D.push(m.material, m.geometry);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y == null ? 3.232 : y, z);
      m.renderOrder = 1;
      S.add(m);
    };
    contact(0, -0.62, 3.4, 1.5, 0.5);
    contact(0, 1.2, 5.6, 2.2, 0.34);
    contact(-5, 1, 1.5, 1.5, 0.5);
    contact(-6.3, 0.2, 1.3, 1.3, 0.45);
    contact(5.7, 0.4, 1.4, 1.4, 0.45);
    contact(-4.2, -1, 2.1, 1.7, 0.42);
    contact(4.2, -1, 2.1, 1.7, 0.42);
    contact(-0.9, -1.6, 2.6, 1.2, 0.4, 10.24);
    contact(1.1, -1.1, 1.6, 1.6, 0.42, 10.24);
    contact(3.2, -1.3, 1.9, 1.5, 0.34, 10.24);
    contact(-5, -1, 1.4, 1.4, 0.4, 10.24);

    /* ---- monitor: his bezel, the panel's own screen in it ---- */
    box(7, 4.42, 0.25, dark, 0, 6.9, -1.6);
    this.screenMat = track(new T.MeshBasicMaterial({ map: new T.CanvasTexture(this.screenCanvas), toneMapped: false }));
    this.screenMat.map.colorSpace = T.SRGBColorSpace;
    this.screenMat.map.minFilter = T.LinearMipmapLinearFilter;
    this.screenMat.map.magFilter = T.LinearFilter;
    this.screenMat.map.generateMipmaps = true;
    this.screenMat.map.anisotropy = (this.renderer && this.renderer.capabilities && this.renderer.capabilities.getMaxAnisotropy) ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy()) : 4;
    D.push(this.screenMat.map);
    const screenGeo = new T.PlaneGeometry(6.8, 4.25);
    const screenMesh = new T.Mesh(screenGeo, this.screenMat);
    this.screenMesh = screenMesh;
    this.screenMesh = screenMesh;
    screenMesh.position.set(0, 6.9, -1.46);
    screenMesh.castShadow = false;
    screenMesh.receiveShadow = false;
    S.add(screenMesh);
    box(0.5, 1, 0.3, dark, 0, 4.7, -1.7);
    box(4.6, 0.18, 0.4, dark, 0, 9.35, -1.4);

    /* speakers */
    [-4.2, 4.2].forEach(x => {
      box(1.7, 2.5, 1.4, wood, x, 5.6, -1);
      [[5, 0.55], [6.2, 0.3]].forEach(a => {
        cyl(a[1], a[1], 0.1, dark, x, a[0], -0.25).rotation.x = Math.PI / 2;
        cyl(a[1] * 0.4, a[1] * 0.4, 0.12, track(new T.MeshStandardMaterial({ color: 0x4a453f, roughness: 0.5, metalness: 0.5 })), x, a[0], -0.2).rotation.x = Math.PI / 2;
      });
    });

    /* desk clutter */
    box(2.2, 0.75, 0.6, dark, 0, 4.75, -0.6);
    add(new T.PlaneGeometry(2, 0.62), clock, 0, 4.75, -0.29);
    [-2.7, -1.7].forEach(x => { pot(x, 4.35, -0.6, 0.28, white); leaves(x, 5, -0.6, 10, 0.4, 0.4, leaf2); });
    cyl(0.5, 0.45, 1, white, -5, 3.75, 1);
    add(new T.TorusGeometry(0.3, 0.08, 8, 20), white, -5.55, 3.75, 1);
    cyl(0.7, 0.7, 0.12, wood, -5, 3.25, 1);
    box(0.8, 1.4, 0.12, dark, 6, 4.05, 1.3).rotation.x = -0.3;
    box(1, 0.25, 0.7, wood, 6, 3.35, 1.3);
    pot(-6.3, 3.2, 0.2, 0.45, wood);
    for (let i = 0; i < 7; i++) rod([-6.3, 3.6, 0.2], [-6.3 + rnd(), 5, 0.2 + rnd() * 0.6], 0.05, i % 2 ? dark : glow);

    /* lamps and lantern */
    cyl(0.6, 0.6, 0.25, dark, 6, 3.35, -0.8);
    rod([6, 3.4, -0.8], [6, 9, -1], 0.09, dark);
    rod([6, 9, -1], [4.6, 10, -0.6], 0.09, dark);
    cyl(0.3, 0.8, 1, dark, 4.4, 9.6, -0.5).rotation.z = -0.4;
    ball(0.3, glow, 4.25, 9.15, -0.5);
    cyl(0.3, 0.75, 1, dark, -5, 13, 0).rotation.z = 0.6;
    ball(0.28, glow, -4.75, 12.6, 0);
    cyl(0.55, 0.6, 0.4, wood, 5.7, 4.6, 0.4);
    ball(0.2, glow, 5.7, 5.3, 0.4);
    add(new T.CylinderGeometry(0.45, 0.45, 1.4, 20),
      track(new T.MeshStandardMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.18, roughness: 0.3 })), 5.7, 5.5, 0.4);

    /* shelves */
    [10.4, 14.2].forEach(y => {
      box(11.6, 0.35, 1.9, wood, -0.2, y, -1.3);
      box(11, 0.08, 0.15, glow, -0.2, y - 0.22, -1.8);
      [-5.3, 4.9].forEach(x => box(0.2, 0.8, 1.4, dark, x, y - 0.5, -1.5));
    });
    [0xa8322a, 0xd8c6a0, 0x2f5f78, 0x7a2830, 0x222222, 0xb8482a].forEach((c, i) =>
      box(0.33, 2.2 - (i % 3) * 0.15, 1.2, track(new T.MeshStandardMaterial({ color: c, roughness: 0.85 })), -4 + i * 0.37, 11.65 - (i % 3) * 0.075, -1.3));
    [0, 1, 2].forEach(i => box(2.8, 0.35, 1.3, i % 2 ? wood : dark, -4.3, 14.55 + i * 0.36, -1.3));
    box(2, 1.7, 0.3, dark, -0.9, 11.4, -1.9);
    cyl(1, 1, 0.3, dark, -0.9, 12.25, -1.9).rotation.x = Math.PI / 2;
    for (let i = 0; i < 5; i++) cyl(0, 0.2, 0.5 + (i === 2) * 0.5, track(new T.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.5, emissive: 0x8a4a12, emissiveIntensity: 0.35 })), -1.5 + i * 0.3, 11.1, -1.4);
    pot(1.1, 10.55, -1.1, 0.65, white);
    leaves(1.1, 12.5, -1.1, 40, 2.2, 1.6, leaf);
    frame(3.2, 11.9, -1.3, 1.7, 2.5, sign);

    const doll = (x, y, c) => {
      cyl(0.2, 0.4, 0.9, track(new T.MeshStandardMaterial({ color: c, roughness: 0.8 })), x, y + 0.45, -1);
      ball(0.36, track(new T.MeshStandardMaterial({ color: 0xd9a179, roughness: 0.75 })), x, y + 1.2, -1);
      ball(0.38, dark, x, y + 1.4, -1.08);
    };
    doll(-5, 10.55, 0x2e6f6a);
    doll(4.8, 10.55, 0x7b4fa0);
    frame(-0.7, 18.1, -2, 5, 7.4, ink);

    /* the lamp shade with a lit bulb inside */
    const shadeLight = ball(0.65, track(new T.MeshStandardMaterial({ color: 0x6d6055, roughness: 0.6 })), 2.2, 15.1, -1);
    shadeLight.castShadow = false;
    ball(0.42, track(new T.MeshStandardMaterial({ color: 0x6d6055, roughness: 0.6 })), 2.2, 15.9, -1);
    [-0.28, 0.28].forEach(x => cyl(0, 0.14, 0.4, dark, 2.2 + x, 16.35, -1));

    /* lantern on the top shelf */
    box(1, 1.5, 0.8, glow, 4, 15.15, -1.2);
    [-0.5, 0, 0.5].forEach(x => box(0.08, 1.6, 0.85, dark, 4 + x, 15.15, -1.2));
    box(1.15, 0.12, 0.95, dark, 4, 15.95, -1.2);
    for (let i = 0; i < 6; i++) rod([3.1, 15, -1.4], [2.8 + i * 0.13, 17.7, -1.4], 0.03, dark);

    /* plants */
    pot(-4.9, 15.6, -1.2, 0.8, white);
    leaves(-5.1, 17.5, -1, 70, 3, 2, leaf);
    for (let i = 0; i < 100; i++) {
      const y = 17 - i * 0.07;
      leaves(-6.3 + Math.sin(i * 0.3) * 0.35, y, 0, 1, 0.5, 0.2, i % 3 ? leaf : leaf2);
    }
    box(1.8, 1, 1.4, wood, -5.7, 3.7, -1);
    pot(-5.6, 4.2, -1, 0.8, white);
    leaves(-5.6, 6.9, -1, 60, 3, 2.4, leaf);
    bonsai(5.3, 14.4, -1.2);
    bonsai(4.3, 6.85, -1);

    /* side wall */
    box(0.2, 7, 3.6, track(new T.MeshStandardMaterial({ color: 0x7a4a29, roughness: 0.85 })), 7.1, 9, 0.2);
    [7.4, 11.8].forEach(y => {
      box(1.1, 0.2, 2, wood, 6.6, y, 0.2);
      box(0.7, 0.9, 1.3, dark, 6.6, y + 0.55, 0.2);
      cyl(0.33, 0.33, 0.4, track(new T.MeshStandardMaterial({ color: 0x5a5550, roughness: 0.45, metalness: 0.5 })), 6.1, y + 0.55, 0.2).rotation.z = Math.PI / 2;
    });
    leaves(6.5, 13, 0.4, 26, 0.8, 1.4, leaf);
    frame(6.98, 9.6, 2.6, 2.4, 2.8, hills, wood, -Math.PI / 2);
    frame(6.98, 5, 1.4, 2, 2, ink, wood, -Math.PI / 2);
    frame(6.98, 16, 1, 1.8, 2.4, sign, track(new T.MeshStandardMaterial({ color: 0x8e1d1a, roughness: 0.75 })), -Math.PI / 2);

    /* ---- light: his rig, balanced darker so the copy sits over it ---- */
    S.add(new T.HemisphereLight(0xe8eefc, 0x241a16, 0.62));
    const sun = new T.DirectionalLight(0xffeede, 0.78);
    sun.position.set(-8, 18, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(this.mobile ? 1024 : 2048, this.mobile ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 22, bottom: -8, near: 1, far: 60 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0009;
    sun.shadow.normalBias = 0.14;
    S.add(sun);

    /* warm pools, his positions, retuned for the current light model */
    const pools = this.mobile
      ? [[0, 13.6, -0.9, 46], [0, 9.8, -0.9, 40], [4.2, 9, 0, 40]]
      : [[0, 13.6, -0.9, 34], [0, 9.8, -0.9, 30], [0, 4, -0.1, 14], [4.2, 9, 0, 34], [-4.7, 12.3, 0.4, 16], [4, 15.3, 0, 16]];
    pools.forEach(a => {
      const l = new T.PointLight(0xffb673, a[3] * 0.86, 22, 2);
      l.position.set(a[0], a[1], a[2]);
      S.add(l);
    });
    /* a soft spill from the screen onto the desk and keyboard */
    const screenSpill = new T.PointLight(0xcfe2ff, 32, 16, 2);
    screenSpill.position.set(0, 6.4, -0.2);
    S.add(screenSpill);
    /* a dim fill from behind him so the chair has a shape */
    const fill = new T.PointLight(0xdce8ff, 7, 18, 2);
    fill.position.set(0.6, 8.2, 7.5);
    S.add(fill);
  }

  /* what is actually under a point of the frame: name, position, material colour */
  probe(nx, ny) {
    const T = THREE;
    const rc = new T.Raycaster();
    rc.setFromCamera(new T.Vector2(nx, ny), this.camera);
    const hits = rc.intersectObjects(this.scene.children, true);
    return hits.slice(0, 6).map(h => ({
      name: h.object.name || '(unnamed)',
      geo: h.object.geometry && h.object.geometry.type,
      pos: h.object.position.toArray().map(n => +n.toFixed(2)),
      scale: h.object.scale.toArray().map(n => +n.toFixed(2)),
      color: h.object.material && h.object.material.color ? '#' + h.object.material.color.getHexString() : null,
      dist: +h.distance.toFixed(2)
    }));
  }

  /* once a minute: repaint just the little desk clock, not the whole screen */
  tickClock() {
    const cv = this.clockCanvas || (this.clockTex && this.clockTex.image);
    if (!cv || !cv.getContext) return;
    const c = cv.getContext('2d');
    c.fillStyle = '#0c0c0c'; c.fillRect(0, 0, 256, 80);
    c.fillStyle = '#fff'; c.font = '56px ui-monospace, monospace'; c.textAlign = 'center';
    c.fillText(clockText(), 128, 60);
    if (this.clockTex) { this.clockTex.needsUpdate = true; }
  }

  /* for the row stills: the monitor goes dark so a sliver of it never carries
     readable text in an image that is not the assistant row */
  dimScreen(on) {
    if (!this.screenMesh || !this.screenMat) return;
    if (!this._darkMat) this._darkMat = new T.MeshBasicMaterial({ color: 0x0b0f15, toneMapped: false });
    this.screenMesh.material = on ? this._darkMat : this.screenMat;
  }

  setScreenTextureDirty() {
    this.screenMat.map.needsUpdate = true;
  }

  /* his camera, framed for a full-bleed panel: the monitor sits right of centre
     on a wide screen so the copy column has room on the left */
  fitView(width, height) {
    const aspect = width / Math.max(1, height);
    if (this.override) {
      const o = this.override;
      this.camera.aspect = aspect;
      this.camera.fov = o.fov || 38;
      this.base.set(o.x, o.y, o.z);
      this.target.set(o.tx, o.ty, 0);
      this.camera.position.copy(this.base);
      this.camera.lookAt(this.target);
      this.camera.updateProjectionMatrix();
      return;
    }
    this.camera.aspect = aspect;
    const wide = aspect > 1.15;
    if (wide) {
      this.camera.fov = 36;
      this.base.set(-6.7, 12.55, 24.5);
      this.target.set(-2.4, 7.75, 0);
    } else {
      this.camera.fov = 44;
      this.base.set(0, 10.8, 11.9);
      this.target.set(0, 8.3, 0);
    }
    this.camera.position.copy(this.base);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    this.vProg = 1;
    this.applyVantage();
  }

  setVantage(i, immediate) {
    const n = this.VANTAGE.length;
    const k = ((i % n) + n) % n;
    if (k === this.vIndex && !immediate) return;   /* re-clicking does not jump */
    this.vIndex = k;
    this.vFromP.copy(this.curP);
    this.vFromT.copy(this.curT);
    this.vProg = immediate ? 1 : 0;
    if (immediate) this.applyVantage();
  }

  vantagePoint(v, out) {
    return out.set(this.base.x + v.p[0], this.base.y + v.p[1], this.base.z + v.p[2]);
  }
  vantageTarget(v, out) {
    return out.set(this.target.x + v.t[0], this.target.y + v.t[1], this.target.z + v.t[2]);
  }
  applyVantage() {
    const v = this.VANTAGE[this.vIndex];
    this.curP.copy(this.vantagePoint(v, new THREE.Vector3()));
    this.curT.copy(this.vantageTarget(v, new THREE.Vector3()));
  }

  update(dt) {
    this.t += dt;
    const t = this.t;
    const v = this.VANTAGE[this.vIndex];
    if (!this._toP) { this._toP = new THREE.Vector3(); this._toT = new THREE.Vector3(); }
    const toP = this.vantagePoint(v, this._toP);
    const toT = this.vantageTarget(v, this._toT);
    if (this.vProg < 1) {
      this.vProg = Math.min(1, this.vProg + dt / this.vDur);
      const e = this.vProg < 0.5
        ? 4 * this.vProg * this.vProg * this.vProg
        : 1 - Math.pow(-2 * this.vProg + 2, 3) / 2;
      this.curP.lerpVectors(this.vFromP, toP, e);
      this.curT.lerpVectors(this.vFromT, toT, e);
    } else {
      this.curP.copy(toP);
      this.curT.copy(toT);
    }
    let dx = 0, dy = 0, dz = 0;
    if (!this.reduceMotion) {
      dx = Math.sin(t * 0.16) * 0.30 + Math.sin(t * 0.061) * 0.14;
      dy = Math.sin(t * 0.11 + 1.2) * 0.10;
      dz = Math.cos(t * 0.09) * 0.22;
    }
    this.camera.position.set(this.curP.x + dx, this.curP.y + dy, this.curP.z + dz);
    this.camera.lookAt(this.curT.x + dx * 0.35, this.curT.y + dy * 0.4, this.curT.z);
  }

  render() {
    if (this.fxaa) { this.fxaa.render(); }
    else this.renderer.render(this.scene, this.camera);
  }

  /* where the monitor's screen lands in the rendered frame, as 0..1 fractions */
  screenQuad() {
    const m = this.screenMesh;
    if (!m) return null;
    m.updateWorldMatrix(true, false);
    m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox;
    const v = new THREE.Vector3();
    let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z);
      v.applyMatrix4(m.matrixWorld).project(this.camera);
      const px = v.x * 0.5 + 0.5, py = -v.y * 0.5 + 0.5;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px);
      y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    return { x0: +x0.toFixed(4), x1: +x1.toFixed(4), y0: +y0.toFixed(4), y1: +y1.toFixed(4) };
  }

  stats() {
    const r = this.renderer.info.render;
    return { calls: r.calls, triangles: r.triangles, points: r.points, lines: r.lines };
  }

  setSize(width, height, pixelRatio) {
    this.renderer.setPixelRatio(pixelRatio);
    if (this.fxaa) {
      this.fxaa.setSize(width, height);
      if (this.fxaaPass && this.fxaaPass.material && this.fxaaPass.material.uniforms.resolution) {
        const pr = this.renderer.getPixelRatio();
        this.fxaaPass.material.uniforms.resolution.value.set(1 / (width * pr), 1 / (height * pr));
      }
    }
    this.renderer.setSize(width, height, false);
    this.canvas.style.width = width + 'px';
    this.canvas.style.height = height + 'px';
    this.fitView(width, height);
  }

  dispose() {
    this.disposables.forEach(d => { try { d.dispose(); } catch (e) { } });
    this.renderer.dispose();
  }
}
