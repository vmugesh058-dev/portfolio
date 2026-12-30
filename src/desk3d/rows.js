/* One composed 4K still per capability row: same light rig, same palette, same
   finish as the desk scene, a different subject for each row. Rendered offscreen
   by a script, never mounted on the page. */
import * as T from 'three';

const PAL = { wall: 0xbfa084, wood: 0x2c1c11, paper: 0xe9e1d2, ink: 0x1b2330, accent: 0x2f6bff, warm: 0xffd9a0 };

function cv(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

/* ---- paper textures: the same paper stock for every row ---- */
const sheetTex = (lines, tone) => cv(600, 800, (c, w, h) => {
  c.fillStyle = '#e9e1d2'; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(60,50,40,.10)';
  for (let i = 0; i < 400; i++) c.fillRect(Math.random() * w, Math.random() * h, 2, 1);
  c.fillStyle = tone || '#3a4351';
  let y = 90;
  if (lines === 'table') {
    for (let r = 0; r < 12; r++) { c.fillRect(50, y, 500, 2); y += 56; }
    c.fillRect(230, 40, 2, 700);
  } else if (lines === 'wire') {
    c.strokeStyle = tone || '#3a4351'; c.lineWidth = 3;
    [[50, 60, 200, 120], [280, 60, 270, 120], [50, 210, 500, 90], [50, 330, 240, 180], [320, 330, 230, 180]].forEach(r => c.strokeRect(...r));
    y = 0;
  } else if (lines === 'run') {
    c.strokeStyle = tone || '#3a4351'; c.lineWidth = 3;
    [[40, 80, 160, 80], [250, 80, 160, 80], [460, 80, 100, 80], [140, 260, 160, 80], [360, 260, 160, 80]].forEach(r => c.strokeRect(...r));
    c.beginPath(); c.moveTo(200, 120); c.lineTo(250, 120); c.moveTo(410, 120); c.lineTo(460, 120);
    c.moveTo(220, 160); c.lineTo(220, 260); c.moveTo(440, 160); c.lineTo(440, 260); c.stroke();
  } else {
    for (let r = 0; r < 14; r++) { c.fillRect(50, y, 380 + (r % 3) * 50, 8); y += 46; }
  }
});

function rig(scene, warm) {
  scene.background = new T.Color(0x120c08);
  const amb = new T.AmbientLight(0xffe2c0, 0.34); scene.add(amb);
  const key = new T.PointLight(warm ? 0xffc98f : 0xffe0bd, 120, 0, 2);
  key.position.set(3.4, 7.2, 5.2); scene.add(key);
  const rim = new T.PointLight(0xffb877, 46, 0, 2);
  rim.position.set(-4.6, 4.2, -2.4); scene.add(rim);
  const fill = new T.PointLight(0x9fc0ff, 14, 0, 2);
  fill.position.set(-6, 3.0, 4.2); scene.add(fill);
  const spot = new T.SpotLight(0xffd9ae, 90, 30, 0.8, 0.6, 1.6);
  spot.position.set(0.5, 12, 6); spot.target.position.set(0, 0, 0);
  scene.add(spot); scene.add(spot.target);
  const desk = new T.Mesh(new T.BoxGeometry(26, 0.6, 14), new T.MeshStandardMaterial({ color: PAL.wood, roughness: 0.9 }));
  desk.position.set(0, -0.3, 0); scene.add(desk);
  const wallTex = cv(256, 256, (c, w, h) => {
    c.fillStyle = '#bfa084'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { c.fillStyle = 'rgba(' + (150 + Math.random() * 60 | 0) + ',' + (110 + Math.random() * 40 | 0) + ',70,' + (Math.random() * 0.07).toFixed(3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
  wallTex.wrapS = wallTex.wrapT = T.RepeatWrapping; wallTex.repeat.set(2, 1.4);
  const wall = new T.Mesh(new T.PlaneGeometry(26, 16), new T.MeshStandardMaterial({ map: wallTex, roughness: 1 }));
  wall.position.set(0, 7.4, -3.2); scene.add(wall);
}


/* a soft contact shadow so nothing floats: a dark radial blob just above the surface */
const blobTex = () => cv(128, 128, (c, w, h) => {
  const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.55, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
});
let BLOB = null;
function shadowBlob(scene, x, y, z, rx, rz) {
  if (!BLOB) BLOB = blobTex();
  const m = new T.Mesh(new T.PlaneGeometry(rx, rz), new T.MeshBasicMaterial({ map: BLOB, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m);
  return m;
}

const paper = (tex, w, h) => new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex, roughness: 0.92 }));

function subject(name, scene) {
  const add = o => scene.add(o);
  if (name === 'assistant') {
    /* the phone, face up on the desk, warm light across it */
    const body = new T.Mesh(new T.BoxGeometry(3.1, 0.22, 6.2), new T.MeshStandardMaterial({ color: 0x14181f, roughness: 0.35, metalness: 0.4 }));
    body.position.set(0, 0.11, 0); body.rotation.y = 0.22; add(body);
    const glow = new T.Mesh(new T.PlaneGeometry(2.7, 5.7), new T.MeshBasicMaterial({
      map: cv(300, 640, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#12203a'); g.addColorStop(1, '#0a1220');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.fillStyle = '#2f6bff'; c.fillRect(30, h - 190, 180, 46);
        c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(30, h - 300, 240, 34);
      }), toneMapped: false
    }));
    glow.rotation.x = -Math.PI / 2; glow.rotation.z = 0.22; glow.position.set(0, 0.23, 0); add(glow);
    const cup = new T.Mesh(new T.CylinderGeometry(1.1, 0.95, 1.7, 24), new T.MeshStandardMaterial({ color: 0xf0e6d6, roughness: 0.85 }));
    cup.position.set(-3.4, 0.85, 1.2); add(cup);
  } else if (name === 'controlroom') {
    /* a place, not a prop: a plinth, the tower on it, desks around it, figures at work */
    const floorTex = cv(512, 512, (c, w, h) => {
      c.fillStyle = '#2b2118'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { c.fillStyle = 'rgba(' + (120 + Math.random() * 60 | 0) + ',' + (90 + Math.random() * 40 | 0) + ',60,' + (Math.random() * 0.05).toFixed(3) + ')'; c.fillRect(Math.random() * w, Math.random() * h, 3, 2); }
      c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 2;
      for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(0, i * 58); c.lineTo(w, i * 58); c.stroke(); }
    });
    floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping; floorTex.repeat.set(3, 2);
    const floor = new T.Mesh(new T.BoxGeometry(30, 0.4, 22), new T.MeshStandardMaterial({ map: floorTex, color: 0xffffff, roughness: 0.95 }));
    floor.position.set(0, -0.2, 0); add(floor);
    const plinth = new T.Mesh(new T.BoxGeometry(9, 0.5, 9), new T.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.85 }));
    plinth.position.set(0, 0.25, 0); add(plinth);
    const litFor = f => cv(256, 40, (c, w, h) => {
      c.fillStyle = '#0f1720'; c.fillRect(0, 0, w, h);
      let seed = 7 + f * 31;
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      for (let i = 0; i < 30; i++) {
        const r = rnd();
        c.fillStyle = r > 0.82 ? '#8fb8ff' : r > 0.28 ? '#ffcf8a' : '#1b2634';
        c.fillRect(5 + i * 8.4, 12, 5, 18);
      }
    });
    for (let f = 0; f < 12; f++) {
      const w = 5.2 - f * 0.14;
      const floorSlab = new T.Mesh(new T.BoxGeometry(w, 0.26, w), new T.MeshStandardMaterial({ color: 0x323a46, roughness: 0.65 }));
      floorSlab.position.set(0, 0.6 + f * 0.52, 0); add(floorSlab);
      for (const [dx, dz, ry] of [[0, w / 2 + 0.02, 0], [0, -w / 2 - 0.02, Math.PI], [w / 2 + 0.02, 0, Math.PI / 2], [-w / 2 - 0.02, 0, -Math.PI / 2]]) {
        const band = new T.Mesh(new T.PlaneGeometry(w * 0.94, 0.26), new T.MeshBasicMaterial({ map: litFor(f), toneMapped: false }));
        band.position.set(dx, 0.6 + f * 0.52, dz); band.rotation.y = ry; add(band);
      }
    }
    /* desks and figures around the plinth */
    const wood = new T.MeshStandardMaterial({ color: 0x4a3320, roughness: 0.85 });
    const skin = new T.MeshStandardMaterial({ color: 0xe8cfae, roughness: 0.7 });
    const cloth = [0x6b7f9e, 0x8a5f4a, 0x5f7a63, 0x7a6b8e];
    const spots = [[-8, 2.5], [-7, -3], [7.5, 3], [8, -2.5], [-1.5, 7.5], [2, -7.5]];
    const paperMat = new T.MeshStandardMaterial({ color: 0xe9e1d2, roughness: 0.9 });
    const chairMat = new T.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.85 });
    spots.forEach(([x, z], i) => {
      const ry = Math.atan2(-x, -z);
      const top = new T.Mesh(new T.BoxGeometry(2.6, 0.16, 1.5), wood);
      top.position.set(x, 1.5, z); top.rotation.y = ry; add(top);
      [[-1.1, -0.6], [1.1, -0.6], [-1.1, 0.6], [1.1, 0.6]].forEach(([ox, oz]) => {
        const leg = new T.Mesh(new T.BoxGeometry(0.16, 1.45, 0.16), wood);
        leg.position.set(x + ox * Math.cos(ry) - oz * Math.sin(ry), 0.72, z + ox * Math.sin(ry) + oz * Math.cos(ry)); add(leg);
      });
      /* a sheet on the desk and a small lamp */
      const sheet = new T.Mesh(new T.PlaneGeometry(0.9, 1.2), paperMat);
      sheet.rotation.x = -Math.PI / 2; sheet.rotation.z = ry + 0.2; sheet.position.set(x - 0.6, 1.6, z); add(sheet);
      const lampArm = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.9, 8), chairMat);
      lampArm.position.set(x + 0.9, 1.95, z - 0.3); add(lampArm);
      const lampHead = new T.Mesh(new T.ConeGeometry(0.34, 0.4, 14), chairMat);
      lampHead.position.set(x + 0.9, 2.45, z - 0.3); lampHead.rotation.x = 0.5; add(lampHead);
      /* chair behind the desk */
      const seat = new T.Mesh(new T.BoxGeometry(1.1, 0.14, 1.1), chairMat);
      seat.position.set(x, 1.15, z + 1.15); seat.rotation.y = ry; add(seat);
      const back = new T.Mesh(new T.BoxGeometry(1.1, 1.1, 0.12), chairMat);
      back.position.set(x, 1.7, z + 1.68); back.rotation.y = ry; add(back);
      /* a figure: body, shoulders, arms, neck, head */
      const bodyMat = new T.MeshStandardMaterial({ color: cloth[i % cloth.length], roughness: 0.8 });
      const torso = new T.Mesh(new T.CylinderGeometry(0.38, 0.46, 1.1, 16), bodyMat);
      torso.position.set(x, 2.0, z + 1.2); add(torso);
      const shoulders = new T.Mesh(new T.SphereGeometry(0.44, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat);
      shoulders.position.set(x, 2.55, z + 1.2); shoulders.scale.set(1, 0.62, 0.8); add(shoulders);
      [-1, 1].forEach(sg => {
        const arm = new T.Mesh(new T.CylinderGeometry(0.1, 0.09, 0.95, 10), bodyMat);
        arm.position.set(x + sg * 0.44, 2.15, z + 1.2); arm.rotation.z = sg * 0.22; add(arm);
      });
      const neck = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.16, 10), skin);
      neck.position.set(x, 2.72, z + 1.2); add(neck);
      const head = new T.Mesh(new T.SphereGeometry(0.33, 20, 16), skin);
      head.position.set(x, 3.02, z + 1.2); head.scale.set(1, 1.08, 1); add(head);
      shadowBlob(scene, x, 0.03, z, 4.2, 3.4);
    });
  } else if (name === 'design') {
    const s = paper(sheetTex('wire'), 7, 9); s.rotation.x = -Math.PI / 2 + 0.12; s.position.set(0, 0.06, 0); add(s);
    const pencil = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 5.2, 12), new T.MeshStandardMaterial({ color: 0xd9a34a, roughness: 0.6 }));
    pencil.rotation.z = Math.PI / 2; pencil.rotation.y = 0.4; pencil.position.set(1.6, 0.2, 2.4); add(pencil);
  } else if (name === 'automation') {
    for (let i = 0; i < 6; i++) {
      const s = paper(sheetTex('lines'), 5.4, 7.2);
      s.rotation.x = -Math.PI / 2; s.rotation.z = 0.06 * i;
      s.position.set(0.12 * i, 0.02 + i * 0.03, 0.1 * i); add(s);
    }
  } else if (name === 'accounting') {
    const calc = new T.Mesh(new T.BoxGeometry(3.4, 0.4, 4.6), new T.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.5 }));
    calc.position.set(-1.4, 0.2, 0); calc.rotation.y = -0.3; add(calc);
    const keys = new T.Mesh(new T.PlaneGeometry(2.9, 3.6), new T.MeshBasicMaterial({
      map: cv(300, 380, (c, w, h) => {
        c.fillStyle = '#20252c'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#e9e1d2';
        for (let r = 0; r < 5; r++) for (let k = 0; k < 4; k++) c.fillRect(18 + k * 70, 18 + r * 70, 56, 56);
      }), toneMapped: false
    }));
    keys.rotation.x = -Math.PI / 2; keys.rotation.z = -0.3; keys.position.set(-1.4, 0.41, 0); add(keys);
    for (let i = 0; i < 3; i++) {
      const r = paper(sheetTex('lines'), 1.6, 5.6);
      r.rotation.x = -Math.PI / 2; r.rotation.z = 0.5 + i * 0.1;
      r.position.set(2.4 + i * 0.12, 0.03 + i * 0.01, 0.6 + i * 0.1); add(r);
    }
  } else if (name === 'orchestration') {
    const d = paper(sheetTex('run'), 8, 6.2); d.position.set(0, 4.6, -3.1); add(d);
    const pin = new T.Mesh(new T.SphereGeometry(0.16, 12, 12), new T.MeshStandardMaterial({ color: 0xd94a3d, roughness: 0.5 }));
    pin.position.set(0, 7.6, -3.0); add(pin);
  } else if (name === 'erp') {
    const folder = new T.Mesh(new T.BoxGeometry(6.2, 0.5, 8.4), new T.MeshStandardMaterial({ color: 0xb98a4e, roughness: 0.85 }));
    folder.position.set(0, 0.25, 0); folder.rotation.y = 0.16; add(folder);
    const s = paper(sheetTex('table'), 5.2, 7); s.rotation.x = -Math.PI / 2; s.rotation.z = 0.16;
    s.position.set(0, 0.53, 0); add(s);
  }
}

const CAM = {
  assistant: { p: [1.4, 6.6, 7.6], t: [-0.4, 0.6, 0], fov: 32 },
  controlroom: { p: [13.5, 9.5, 17.5], t: [0, 3.2, 0], fov: 34 },
  design: { p: [0.8, 9.2, 5.6], t: [0, 0.2, 0.6], fov: 36 },
  automation: { p: [6.2, 6.9, 8.8], t: [0.2, 0.4, 0.2], fov: 32 },
  accounting: { p: [5.4, 7.4, 7.8], t: [-0.4, 0.4, 0], fov: 32 },
  orchestration: { p: [0.5, 5.4, 10.6], t: [0, 4.6, -3], fov: 32 },
  erp: { p: [4.4, 8.2, 8.2], t: [0, 0.4, 0], fov: 32 }
};

export function shoot(name, w, h) {
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h, false);
  renderer.setPixelRatio(1);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  const scene = new T.Scene();
  rig(scene);
  subject(name, scene);
  const c = CAM[name];
  const cam = new T.PerspectiveCamera(c.fov, w / h, 0.1, 200);
  cam.position.set(...c.p);
  cam.lookAt(new T.Vector3(...c.t));
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  renderer.dispose();
  return url;
}

if (typeof window !== 'undefined') window.__rows = { shoot, names: Object.keys(CAM) };
