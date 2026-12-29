import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { haloGeometry } from "./halo.js";
import { LOOKS, PHONE } from "./looks.js";
import * as S from "./shaders.js";

const FOV = 28;
const FACE = { x: 511, y: 345 }; // the statue's face in god.webp's original 1024 x 1536 pixels
const FINGER = { x: 252 / 1536, y: 482 / 1024 }; // the fingertip in hand.webp
const TOUCHES = 12;
const KEYS = Object.keys(LOOKS.hero);

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const out = (v) => 1 - (1 - clamp(v)) ** 3;

export async function createScene(canvas, { still, full }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = false;

  const loader = new THREE.TextureLoader();
  const load = async (url, mips = true) => {
    const t = await loader.loadAsync(url);
    t.generateMipmaps = mips;
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    t.anisotropy = 4;
    return t;
  };
  const art = "assets/art/";
  const [god, godMaps, hall, haloGeo] = await Promise.all([
    load(art + "god.webp"), load(art + "god-maps.webp", false), load(art + "hall.webp"), haloGeometry(art + "halo.bin"),
  ]);

  const light = new THREE.Vector3(-0.3, 0.5, 0.8).normalize();
  const u = { uTime: { value: 0 }, uNight: { value: 0 }, uLight: { value: light }, uScreen: { value: 1 } };
  const shader = (vertexShader, fragmentShader, uniforms, more = {}) =>
    new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...u, ...uniforms }, transparent: true, ...more });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  const screenQuad = (material, order) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    m.frustumCulled = false; m.renderOrder = order; scene.add(m);
    return m;
  };

  const sky = shader(S.skyVertex, S.skyFragment, { uHall: { value: hall }, uTree: { value: hall }, uCam: { value: new THREE.Vector3() } }, { transparent: false, depthTest: false, depthWrite: false });
  screenQuad(sky, 0);

  const haloMat = shader(S.haloVertex, S.haloFragment, { uGrow: { value: 0 }, uFade: { value: 1 } }, { transparent: false, side: THREE.DoubleSide });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.frustumCulled = false; halo.renderOrder = 1;
  halo.position.set(0, 0.06, -0.3); halo.scale.setScalar(0.8);
  scene.add(halo);

  const touches = Array.from({ length: TOUCHES }, () => new THREE.Vector4());
  const statueMaterial = (map, maps, aspect, more) => shader(S.statueVertex, S.statueFragment, {
    uMap: { value: map }, uMaps: { value: maps }, uAspect: { value: aspect }, uGold: { value: 0 }, uEyes: { value: 0 },
    uDepth: { value: 0 }, uLean: { value: new THREE.Vector2() }, uFadeSides: { value: 0 }, uFade: { value: 1 }, uFlat: { value: 0 },
    uTouch: { value: Array.from({ length: TOUCHES }, () => new THREE.Vector4()) }, ...more,
  }, { depthWrite: false });

  const statueY = -(768 - FACE.y) / 512;
  const statueMat = statueMaterial(god, godMaps, 2 / 3, { uDepth: { value: 0.62 }, uFadeSides: { value: 1 }, uTouch: { value: touches } });
  const statue = new THREE.Mesh(new THREE.PlaneGeometry(2, 3, 150, 225), statueMat);
  statue.position.y = statueY; statue.renderOrder = 2;
  scene.add(statue);

  // Gold leaf: some always drifting, some waiting to be knocked loose
  const DRIFT = 260, LOOSE = 420, total = DRIFT + LOOSE;
  const flecks = new THREE.BufferGeometry();
  const seeds = new Float32Array(total * 4).map(() => Math.random());
  const from = new Float32Array(total * 3), push = new Float32Array(total * 3);
  const born = new Float32Array(total).map((_, i) => (i < DRIFT ? -1000 : -100));
  flecks.setAttribute("position", new THREE.BufferAttribute(from, 3));
  flecks.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  flecks.setAttribute("aFrom", new THREE.BufferAttribute(from, 3));
  flecks.setAttribute("aPush", new THREE.BufferAttribute(push, 3));
  flecks.setAttribute("aBorn", new THREE.BufferAttribute(born, 1));
  const flecksMat = shader(S.flecksVertex, S.flecksFragment, { uPixel: { value: 1 }, uHeight: { value: 1 }, uFade: { value: 1 } }, { depthWrite: false });
  const flecksMesh = new THREE.Points(flecks, flecksMat);
  flecksMesh.frustumCulled = false; flecksMesh.renderOrder = 4;
  scene.add(flecksMesh);

  const mist = shader(S.skyVertex, S.mistFragment, { uMist: { value: 1 } }, { depthTest: false, depthWrite: false });
  const mistMesh = screenQuad(mist, 3);

  // A second, flat world measured in screen pixels, for project pictures and the hand
  const page = new THREE.Scene();
  const flat = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000);
  const frames = [];
  let hand, handMat, tree;

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0, 0.65, 0.8);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);

  // The rest of the art isn't on the first screen, so it loads after it
  const later = (async () => {
    const [t, h, hMaps] = await Promise.all([load(art + "tree.webp"), load(art + "hand.webp"), load(art + "hand-maps.webp", false)]);
    tree = t; sky.uniforms.uTree.value = t;
    handMat = statueMaterial(h, hMaps, 1.5, { uFlat: { value: 1 } });
    handMat.depthTest = false;
    hand = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 90, 60), handMat);
    hand.renderOrder = 2; hand.visible = false; hand.frustumCulled = false;
    page.add(hand);
    await Promise.all([...document.querySelectorAll("[data-frame]")].map(async (el) => {
      const map = await load(el.querySelector("img").currentSrc || el.querySelector("img").src);
      const material = shader(S.frameVertex, S.frameFragment, {
        uMap: { value: map }, uSize: { value: new THREE.Vector2(1, 1) }, uCrop: { value: new THREE.Vector2(1, 1) }, uFrom: { value: new THREE.Vector2(0.95, 0.5) },
        uFront: { value: still ? 1.2 : 0 }, uShow: { value: 1 },
      }, { depthTest: false, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      mesh.renderOrder = 1; page.add(mesh);
      frames.push({ el, mesh, material, started: still ? -100 : null });
      el.classList.add("is-live");
    }));
  })();

  let width = 1, height = 1, stops = [], quality = 0, dirty = true, paused = still;
  const ratios = [Math.min(devicePixelRatio, 2), Math.min(devicePixelRatio, 1.4), 1, 0.75];
  function resize() {
    width = canvas.clientWidth; height = canvas.clientHeight;
    const ratio = ratios[quality];
    renderer.setPixelRatio(ratio); renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio); composer.setSize(width, height);
    camera.aspect = width / height; camera.updateProjectionMatrix();
    flat.right = width; flat.bottom = -height; flat.updateProjectionMatrix();
    u.uScreen.value = width / height;
    flecksMat.uniforms.uPixel.value = ratio; flecksMat.uniforms.uHeight.value = height;
    const phone = width / height < 0.85;
    stops = [...document.querySelectorAll("[data-look]")].map((el) => {
      const r = el.getBoundingClientRect(), top = r.top + scrollY, half = Math.min(innerHeight, r.height) / 2;
      const name = el.dataset.look;
      return { from: top + half, to: top + r.height - half, look: { ...LOOKS[name], ...(phone ? PHONE[name] : null) } };
    });
    dirty = true;
  }

  function lookAt(y) {
    let i = stops.findIndex((s) => y <= s.to);
    if (i < 0) return stops.at(-1).look;
    const b = stops[i], a = stops[i - 1];
    if (!a || y >= b.from) return b.look;
    const t = smooth((y - a.to) / (b.from - a.to));
    return Object.fromEntries(KEYS.map((k) => [k, a.look[k] + (b.look[k] - a.look[k]) * t]));
  }

  // Touching the statue
  const pointer = new THREE.Vector2(0, 0), ease = new THREE.Vector2(0, 0);
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.3), hit = new THREE.Vector3();
  const live = touches.map(() => ({ born: -100, size: 0 }));
  let nextTouch = 0, nextFleck = 0, last = new THREE.Vector3(9, 9, 9), touched = false;
  const sample = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  sample.canvas.width = 128; sample.canvas.height = 192;
  sample.drawImage(god.image, 0, 0, 128, 192);
  const solid = sample.getImageData(0, 0, 128, 192).data;

  function gild(p, size = 0.075) {
    const uvx = (p.x + 1) / 2, uvy = (p.y - statueY + 1.5) / 3;
    if (uvx < 0 || uvx > 1 || uvy < 0 || uvy > 1) return false;
    if (solid[(Math.floor((1 - uvy) * 191.9) * 128 + Math.floor(uvx * 127.9)) * 4 + 3] < 128) return false;
    if (last.distanceTo(p) < 0.07) return false;
    const now = u.uTime.value;
    touches[nextTouch].set(uvx * (2 / 3), uvy, 0, 1);
    live[nextTouch] = { born: now, size: size * (0.8 + Math.random() * 0.5) };
    nextTouch = (nextTouch + 1) % TOUCHES;
    for (let k = 0; k < 9; k++) {
      const i = DRIFT + nextFleck; nextFleck = (nextFleck + 1) % LOOSE;
      from.set([p.x + (Math.random() - 0.5) * 0.08, p.y + (Math.random() - 0.5) * 0.08, 0.5], i * 3);
      push.set([(Math.random() - 0.5) * 0.34, Math.random() * 0.22, Math.random() * 0.35], i * 3);
      born[i] = now;
    }
    flecks.attributes.aFrom.needsUpdate = flecks.attributes.aPush.needsUpdate = flecks.attributes.aBorn.needsUpdate = true;
    last.copy(p); dirty = true;
    return true;
  }
  function point(e) {
    pointer.set((e.clientX / width) * 2 - 1, 1 - (e.clientY / height) * 2);
    if (still && e.type === "pointermove") return;
    ray.setFromCamera(pointer, camera);
    if (!paused && ray.ray.intersectPlane(plane, hit) && gild(hit)) touched = true;
  }
  addEventListener("pointermove", point, { passive: true });
  addEventListener("pointerdown", point, { passive: true });
  addEventListener("scroll", () => { dirty = true; }, { passive: true });

  const now = { ...LOOKS.hero };
  let clock = 0, before = performance.now(), slow = 0, seen = 0, demo = null;

  function drawFrames(t) {
    let reaching = null;
    for (const f of frames) {
      const r = f.el.getBoundingClientRect();
      f.mesh.visible = r.bottom > -50 && r.top < height + 50;
      if (!f.mesh.visible) continue;
      f.mesh.position.set(r.left + r.width / 2, -(r.top + r.height / 2), 0);
      f.mesh.scale.set(r.width, r.height, 1);
      f.material.uniforms.uSize.value.set(r.width, r.height);
      const image = f.material.uniforms.uMap.value.image, box = r.width / r.height, pic = image.width / image.height;
      f.material.uniforms.uCrop.value.set(Math.min(1, box / pic), Math.min(1, pic / box));
      if (f.started === null && r.top + r.height * 0.5 < height * 0.72) f.started = t;
      if (f.started === null) continue;
      const age = t - f.started;
      f.material.uniforms.uFront.value = paused ? 1.2 : 1.2 * smooth((age - 1.15) / 2.3);
      if (age < 4.4 && !paused) reaching = { r, age };
    }
    if (!hand) return;
    hand.visible = Boolean(reaching);
    if (!reaching) return;
    const { r, age } = reaching;
    const w = clamp(width * 0.82, 560, 1500), h = w / 1.5;
    const near = out(age / 1.25) * (1 - smooth((age - 2.3) / 2.0));
    const tx = r.left + r.width * 0.95, ty = r.top + r.height * 0.5;
    const x = tx + (1 - near) * (width - tx + 60), y = ty + (1 - near) * 70 + Math.sin(t * 1.4) * 3 * (1 - near);
    hand.scale.set(w, h, 1);
    hand.position.set(x + w * (0.5 - FINGER.x), -(y + h * (0.5 - FINGER.y)), 0);
    handMat.uniforms.uLean.value.set(ease.x * 0.012, ease.y * 0.012);
    handMat.uniforms.uGold.value = 0.62 * smooth((age - 1.05) / 1.8);
  }

  function frame() {
    requestAnimationFrame(frame);
    if (document.hidden) { before = performance.now(); return; }
    const time = performance.now(), dt = Math.min(0.05, (time - before) / 1000), rawDt = time - before;
    before = time;
    if (paused && !dirty) return;
    dirty = false;
    clock += dt; if (!paused) u.uTime.value = clock;

    const goal = lookAt(scrollY + innerHeight / 2);
    const k = paused ? 1 : 1 - Math.exp(-dt * 5.5);
    let moving = 0;
    for (const key of KEYS) { const d = goal[key] - now[key]; moving += Math.abs(d); now[key] += d * k; }
    ease.lerp(paused ? pointer.clone().set(0, 0) : pointer, paused ? 1 : 1 - Math.exp(-dt * 3));

    const intro = paused ? 1 : out((clock - 0.2) / 3.4);
    const far = now.h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const sway = paused ? 0 : 1;
    camera.position.set(now.x + ease.x * 0.075 * far + 0.03 * sway * Math.sin(clock * 0.32), now.y + ease.y * 0.045 * far + 0.02 * sway * Math.sin(clock * 0.41), 0.3 + far * (1 + 0.1 * (1 - intro)));
    camera.lookAt(now.x, now.y, 0.3);
    light.set(ease.x * 0.95 - 0.12, ease.y * 0.8 + 0.3, 0.62).normalize();

    u.uNight.value = now.night;
    sky.uniforms.uCam.value.set(now.x + ease.x * 0.25, Math.min(now.y, 1.1) + ease.y * 0.2, now.h);
    haloMat.uniforms.uGrow.value = now.halo * intro;
    statueMat.uniforms.uGold.value = now.gold * intro;
    statueMat.uniforms.uEyes.value = now.eyes * (0.9 + 0.1 * Math.sin(clock * 1.7));
    mist.uniforms.uMist.value = now.mist;

    touches.forEach((v, i) => {
      const age = clock - live[i].born;
      v.z = live[i].size * out(age / 0.7) * (1 - smooth((age - 3.2) / 3.4));
      v.w = v.z > 0.001 ? 1 : 0;
    });

    // If nobody has tried it by the second section, show what a touch does
    if (!touched && !paused && !demo && Math.abs(scrollY + innerHeight / 2 - (stops[1]?.from ?? 0)) < innerHeight * 0.35) demo = clock;
    if (demo && !touched && clock - demo > 0.5 && clock - demo < 2) {
      const s = (clock - demo - 0.5) / 1.5;
      gild(hit.set(-0.2 + 0.42 * s, 0.24 - 0.34 * s + 0.08 * Math.sin(s * 5), 0.3), 0.06);
    }

    drawFrames(clock);
    bloom.strength = 0.4 * smooth((now.night - 0.5) * 2.2);
    renderer.clear();
    if (now.night > 0.02 && quality < 3) composer.render(dt); else renderer.render(scene, camera);
    renderer.clearDepth();
    if (frames.length) renderer.render(page, flat);
    if (paused && moving > 0.001) dirty = true;

    // Too slow? Draw fewer pixels.
    if (!full && !paused && clock > 4) {
      seen++; if (rawDt > 26) slow++;
      if (seen >= 70) { if (slow > 40 && quality < ratios.length - 1) { quality++; if (quality > 1) mistMesh.visible = true; resize(); } seen = slow = 0; }
    }
  }

  resize();
  addEventListener("resize", resize);
  new ResizeObserver(resize).observe(document.body);
  later.then(() => { dirty = true; }, (error) => console.warn("Some artwork didn't load", error));
  renderer.compile(scene, camera);
  requestAnimationFrame(frame);

  return {
    pause(value) { paused = value; dirty = true; for (const f of frames) if (value && f.started === null) f.started = clock - 100; },
  };
}
