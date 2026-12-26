/**
 * Il premio finale: la moto in palio, in esposizione fra la band e la ballerina. Sta su un piedistallo con il piatto che
 * gira piano, sotto un fascio di luce con qualche scintilla.
 */
import * as THREE from "three";
import { brighten } from "./band";
import { box, Kit, rod, spot } from "./kit";
import { createMoto } from "./moto";

const PLACE = { z: -4.7, size: 1.04 };
/** Piedistallo (metri, prima di `size`): raggio del piatto e altezza. */
const R = 1.02, H = 0.56;
/** Secondi per un giro del piatto. */
const TURN = 26;
const PAINTS = {
  legno: { color: "#2a1712", roughness: 0.55 },
  ottone: { color: "#e0ab3c", roughness: 0.25, metalness: 0.8 },
  piatto: { color: "#14151c", roughness: 0.18, metalness: 0.5 },
  luce: { color: "#ffdf9a", emissive: "#ffc65a", emissiveIntensity: 1.5 },
} satisfies Record<string, THREE.MeshStandardMaterialParameters>;

export type Prize = ReturnType<typeof createPrize>;
export function createPrize(environment: THREE.Texture | null) {
  const own: { dispose: () => void }[] = [], group = new THREE.Group(), plate = new THREE.Group(), kit = new Kit(PAINTS);
  group.position.z = PLACE.z;
  group.scale.setScalar(PLACE.size);
  kit.add("legno", rod(R + 0.12, 0.12, R + 0.1, 72), spot(0, 0.06, 0));
  kit.add("legno", rod(R - 0.06, H - 0.14, R - 0.06, 72), spot(0, 0.12 + (H - 0.14) / 2, 0));
  for (const [r, y] of [[R + 0.1, 0.12], [R - 0.05, 0.16], [R, H - 0.02]] as const) kit.add("ottone", new THREE.TorusGeometry(r, 0.014, 6, 96).rotateX(Math.PI / 2), spot(0, y, 0));
  kit.add("luce", new THREE.TorusGeometry(R - 0.045, 0.012, 6, 96).rotateX(Math.PI / 2), spot(0, H - 0.06, 0));
  group.add(...kit.build(own));

  const top = new Kit(PAINTS);
  top.add("piatto", rod(R, 0.03, R, 72), spot(0, -0.015, 0));
  // Cavalletto sotto la pancia: tiene la moto dritta.
  top.add("piatto", box(0.3, 0.1, 0.05), spot(-0.1, 0.05, 0));
  plate.position.y = H;
  plate.add(...top.build(own), createMoto(own));
  group.add(plate);
  brighten(group, environment, own);

  const add = (o: THREE.Mesh | THREE.Points, m: THREE.Material) => { own.push(o.geometry, m); group.add(o); };
  const beam = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: "varying float h; varying float e; void main(){ h = uv.y; vec3 n = normalize(normalMatrix*normal); e = abs(n.z); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying float h; varying float e; void main(){ gl_FragColor = vec4(1., .87, .6, .13*smoothstep(0.,.35,h)*e*e); }",
  });
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.25, R, 3, 64, 1, true).translate(0, H + 1.5, 0), beam), beam);

  // Scintille: ognuna si accende un attimo, in un punto attorno alla moto.
  const N = 16, points = new Float32Array(N * 3), when = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = i * 2.4, r = 0.45 + 0.5 * ((i * 0.618) % 1);
    points.set([Math.cos(a) * r, H + 0.25 + 1.05 * ((i * 0.37) % 1), Math.sin(a) * r], i * 3);
    when[i] = (i * 0.731) % 1;
  }
  const glints = new THREE.BufferGeometry(), sparkle = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, px: { value: 30 } },
    vertexShader: "attribute float when; uniform float t; uniform float px; varying float k; void main(){ float f = fract(t*.22+when); k = smoothstep(0.,.05,f)*(1.-smoothstep(.05,.16,f)); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize = px*k; }",
    fragmentShader: "varying float k; void main(){ vec2 p = abs(gl_PointCoord-.5)*2.; float s = max(0., 1.-pow(p.x,.5)-pow(p.y,.5)) + .5*max(0.,.35-length(p)); gl_FragColor = vec4(1.,.95,.8, s*k*1.6); }",
  });
  glints.setAttribute("position", new THREE.BufferAttribute(points, 3));
  glints.setAttribute("when", new THREE.BufferAttribute(when, 1));
  add(new THREE.Points(glints, sparkle), sparkle);

  let time = 0;
  return {
    group,
    /** Sempre in mezzo. */
    place() {},
    update(dt: number) {
      time += dt;
      // Parte di tre quarti, dal lato in cui si legge la scritta.
      plate.rotation.y = -0.5 + (time / TURN) * Math.PI * 2;
      sparkle.uniforms.t.value = time;
    },
    dispose() {
      group.removeFromParent();
      own.forEach((x) => x.dispose());
    },
  };
}
