/** Quello che hanno in comune il tavolo e il personaggio di prova: disegno, luci, riflessi, camera, sgabello. */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Oltre questi pixel il dettaglio in più non si nota, la lentezza sì (una TV 4K ne ha otto milioni). */
const MAX_PIXELS = 2.6e6;

export interface View {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Luce di tutta la stanza: forte per guardare un personaggio, bassa al tavolo, dove c'è la lampada. */
  light: (k: "forte" | "bassa") => void;
  /** Pixel disegnati per punto dello schermo, al massimo. */
  sharpness: number;
  /** Rifà misure e proporzioni. */
  resize: () => void;
  dispose: () => void;
}

/** Riempie `el`. Lancia un errore se il WebGL non c'è. */
export function createView(el: HTMLElement, onResize: () => void): View {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0f1524");
  // Riflessi morbidi su plastica, raso e metallo.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = 0.35;
  const sky = new THREE.HemisphereLight("#ffffff", "#8a7f90");
  const sun = new THREE.DirectionalLight("#fff1dd");
  sun.position.set(1.5, 3, 3);
  scene.add(sky, sun);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);

  const view: View = {
    renderer, scene, camera,
    light(k) {
      sky.intensity = k === "forte" ? 1.9 : 0.85;
      sun.intensity = k === "forte" ? 1.9 : 0.7;
    },
    sharpness: 2,
    resize() {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(view.sharpness, window.devicePixelRatio, Math.sqrt(MAX_PIXELS / (w * h))));
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      onResize();
    },
    dispose() {
      ro.disconnect();
      env.dispose();
      renderer.dispose();
      // Il browser tiene pochi contesti WebGL alla volta: questo si restituisce subito.
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
  const ro = new ResizeObserver(view.resize);
  ro.observe(el);
  view.light("forte");
  return view;
}

/** Sgabello: seduta imbottita, quattro gambe e un anello. Le parti sono in comune, `dispose` alla fine. */
export function createStools() {
  const { MeshStandardMaterial: Mat, Vector2 } = THREE;
  const seat = new THREE.LatheGeometry([[0, 0.455], [0.15, 0.452], [0.185, 0.435], [0.19, 0.41], [0.175, 0.395], [0, 0.39]].map(([x, y]) => new Vector2(x, y)), 32);
  const bar = new THREE.TorusGeometry(0.155, 0.009, 8, 32).rotateX(Math.PI / 2).translate(0, 0.16, 0);
  const leg = new THREE.CylinderGeometry(0.016, 0.012, 0.42, 10);
  const [leather, brass, wood] = ["#7a2a24", "#b98a35", "#4a2d1a"].map((color) => new Mat({ color, roughness: 0.85 }));
  return {
    make() {
      const s = new THREE.Group();
      s.add(new THREE.Mesh(seat, leather), new THREE.Mesh(bar, brass));
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2, m = new THREE.Mesh(leg, wood);
        m.position.set(Math.cos(a) * 0.15, 0.2, Math.sin(a) * 0.15);
        m.rotation.set(Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14);
        s.add(m);
      }
      return castShadows(s);
    },
    dispose: () => [seat, bar, leg, leather, brass, wood].forEach((x) => x.dispose()),
  };
}

export function castShadows<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  return root;
}
