// HauntBlock · 3D cold open: a lantern in the dark, the camera pulls back, the rift opens · arsii
import * as THREE from 'three';
import { HAUNT_UNIFORMS, HAUNT_FUNCS } from '../fx/haunt-glsl.js';
import { hauntUniforms } from '../fx/lens.js';
import { Creatures, creatureLights, CLIP } from './creatures.js';
import { paintedTexture, pal } from '../art/textures.js';
import { springStep, clamp, easeInOutCubic } from '../core/motion.js';
import { mulberry32 } from '../core/rng.js';

const portalFrag = /* glsl */ `
precision highp float;
${HAUNT_UNIFORMS}
${HAUNT_FUNCS}
varying vec2 vUv;
void main() {
  float halo;
  vec4 p = hauntPortal(vUv, uTime, halo);
  float fog = hauntFog(vUv, uTime) * 0.7;
  vec3 col = p.rgb * p.a + C_fog_violet * halo * 0.9 + mix(C_fog_violet, C_mist_lilac, 0.4) * fog;
  col += mix(C_bone_white, C_spirit_blue, 0.4) * hauntSparkle(vUv, uTime, max(fog, halo)) * 1.2;
  float a = clamp(p.a + halo * 0.85 + fog, 0.0, 1.0);
  gl_FragColor = vec4(col, a);
}
`;
const portalVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export class Intro {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(pal('void_black'));
    this.scene.fog = new THREE.FogExp2(pal('crypt_shadow'), 0.12);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.02, 80);
    this.u = hauntUniforms();
    this.u.uAspect.value = 1;
    this.u.uPortal.value.set(0.5, 0.46, 0.16);
    this.u.uFog.value = 1;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: portalVert, fragmentShader: portalFrag, transparent: true, depthWrite: false }),
    );
    plane.position.set(0, 0.2, -4);
    this.scene.add(plane);

    this.creatures = new Creatures({ size: 1, maxGloomlings: 1, moths: 1, seed: 3 });
    this.scene.add(creatureLights(), this.creatures.group);
    this.creatures.setPortal(new THREE.Vector3(0, -0.05, -3.9), new THREE.Vector3(0, -0.1, 1));
    this.creatures.bounds.min.set(-1.1, -0.35, -3.2);
    this.creatures.bounds.max.set(1.1, 0.5, -2.2);

    const rnd = mulberry32(42);
    this.wisps = [];
    const tex = paintedTexture('fog', 128);
    for (let i = 0; i < 18; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, color: new THREE.Color(pal(i % 2 ? 'fog_violet' : 'mist_lilac')), transparent: true, depthWrite: false, opacity: 0,
      }));
      const sc = 1.2 + rnd() * 1.6;
      s.scale.set(sc * 1.8, sc, 1);
      s.position.set((rnd() * 2 - 1) * 4, -1.1 + rnd() * 0.5, -4 + rnd() * 4.5);
      s.userData = { v: (0.04 + rnd() * 0.06) * (rnd() < 0.5 ? -1 : 1), o: 0.12 + rnd() * 0.12 };
      this.scene.add(s);
      this.wisps.push(s);
    }
    this.cam = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, z: { x: 0, v: 0 } };
    this.look = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.age = 0;
    this.diving = false;
    this.diveAge = 0;
    this.onDived = null;
    this.portalOpened = false;
    this.u.uPortalOpen.value = 0;
    // start right next to the lantern
    this.mothStart = new THREE.Vector3(0.0, 0.25, -1.4);
    this.cam.x.x = 0.03; this.cam.y.x = 0.42; this.cam.z.x = -0.95;
    this.cam.x.v = this.cam.y.v = this.cam.z.v = 0;
    this.creatures.mothTarget.copy(this.mothStart);
    this.creatures.portalOpen = false;
    this.creatures.clearGloomlings();
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 62 : 45;
    this.camera.updateProjectionMatrix();
  }

  /** start the dive into the rift; calls back when the camera is through */
  dive(cb) {
    this.diving = true;
    this.diveAge = 0;
    this.onDived = cb;
  }

  update(dt, t, hooks = {}) {
    this.age += dt;
    const a = this.age;
    this.u.uTime.value = t;
    CLIP[0].set(new THREE.Vector3(0, 0, -1), 1e6);
    if (a > 1.3 && !this.portalOpened) {
      this.portalOpened = true;
      hooks.onPortal?.();
    }
    this.u.uPortalOpen.value = easeInOutCubic(clamp((a - 1.3) / 1.8, 0, 1));
    if (a > 3.6) this.creatures.portalOpen = true;
    // the moth drifts out of the close-up into its figure eight in front of the rift
    const k = easeInOutCubic(clamp((a - 0.6) / 3, 0, 1));
    this.creatures.mothTarget.set(
      THREE.MathUtils.lerp(this.mothStart.x, -0.55, k),
      THREE.MathUtils.lerp(this.mothStart.y, 0.35, k),
      THREE.MathUtils.lerp(this.mothStart.z, -2.5, k),
    );
    this.creatures.update(dt, t);

    let goal = { x: 0, y: 0.15, z: 2.4 };
    let w = a < 0.5 ? 0.0001 : 1.6;
    if (this.diving) {
      this.diveAge += dt;
      goal = { x: 0, y: -0.04, z: -4.6 };
      w = 3.4;
      if (this.diveAge > 1.05 && this.onDived) {
        const cb = this.onDived;
        this.onDived = null;
        cb();
      }
    }
    this.cam.x = springStep(this.cam.x, goal.x, dt, w);
    this.cam.y = springStep(this.cam.y, goal.y, dt, w);
    this.cam.z = springStep(this.cam.z, goal.z, dt, w);
    this.camera.position.set(this.cam.x.x + Math.sin(t * 0.4) * 0.03, this.cam.y.x + Math.sin(t * 0.33) * 0.02, this.cam.z.x);
    const lk = a < 2 ? 1 - easeInOutCubic(clamp(a / 2, 0, 1)) : 0;
    this.look.set(0, 0.05, -4).lerp(this.mothStart, lk);
    this.camera.lookAt(this.look);

    for (const s of this.wisps) {
      s.position.x += s.userData.v * dt;
      if (s.position.x > 4.5) s.position.x = -4.5;
      if (s.position.x < -4.5) s.position.x = 4.5;
      s.material.opacity = s.userData.o * clamp((a - 0.8) / 2, 0, 1);
    }
  }
}
