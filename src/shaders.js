// Shared pieces. Colours here are what you see on screen, so there is no colour conversion at the end.
export const common = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.7; a *= 0.5; }
    return v;
  }
  // The room the gold reflects: a softbox overhead, two strip lights, and your pointer
  vec3 goldRoom(vec3 r, vec3 light, float night) {
    float v = mix(0.02, 0.5, smoothstep(-0.9, 0.7, r.y));
    v += 0.62 * smoothstep(0.35, 0.95, r.y);
    v += 0.6 * smoothstep(0.2, 0.0, abs(r.x + 0.52) - 0.1) * smoothstep(-0.7, 0.5, r.y);
    v += 0.42 * smoothstep(0.16, 0.0, abs(r.x - 0.74) - 0.05);
    v *= mix(1.0, 0.72, night);
    v += 1.15 * pow(max(dot(r, light), 0.0), 14.0);
    vec3 c = mix(vec3(0.13, 0.05, 0.008), vec3(0.80, 0.47, 0.11), smoothstep(0.0, 0.48, v));
    c = mix(c, vec3(1.0, 0.80, 0.38), smoothstep(0.42, 0.95, v));
    return mix(c, vec3(1.0, 0.97, 0.84), smoothstep(0.95, 1.7, v));
  }
`;

// Maps are a 2x2 sheet: normal x, normal y, gold arrival time, depth
const maps = /* glsl */ `
  uniform sampler2D uMaps;
  float tile(vec2 uv, vec2 cell) { return texture2D(uMaps, (clamp(uv, 0.002, 0.998) + cell) * 0.5).r; }
`;

export const statueVertex = /* glsl */ `
  ${maps}
  uniform float uDepth;
  uniform vec2 uLean;
  varying vec2 vUv;
  varying vec3 vView;
  void main() {
    vUv = uv;
    float d = tile(uv, vec2(1, 0));
    vec3 p = position + vec3(uLean * (d - 0.5), d * uDepth);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

export const statueFragment = /* glsl */ `
  ${common} ${maps}
  uniform sampler2D uMap;
  uniform float uGold, uNight, uEyes, uTime, uAspect, uFadeSides, uFade, uFlat;
  uniform vec3 uLight;
  uniform vec4 uTouch[12];
  varying vec2 vUv;
  varying vec3 vView;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.01) discard;
    vec3 n; n.xy = vec2(tile(vUv, vec2(0, 1)), tile(vUv, vec2(1, 1))) * 2.0 - 1.0;
    n.z = sqrt(max(0.05, 1.0 - dot(n.xy, n.xy)));
    n = normalize(n);
    float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    vec2 q = vec2(vUv.x * uAspect, vUv.y);
    float grain = noise(q * 26.0) * 0.6 + noise(q * 70.0) * 0.4;

    // Where is it gold? The slow spread, plus wherever it was touched.
    float arrival = tile(vUv, vec2(0, 0)) + (grain - 0.5) * 0.05;
    float lead = uGold - arrival;
    float gold = smoothstep(0.0, 0.012, lead);
    float hot = smoothstep(-0.03, 0.0, lead) * smoothstep(0.035, 0.0, lead) * step(0.001, uGold) * step(uGold, 1.08);
    for (int i = 0; i < 12; i++) {
      vec4 t = uTouch[i];
      if (t.w <= 0.0) continue;
      float reach = t.z - distance(q, t.xy) - (grain - 0.5) * 0.05 - (0.62 - lum) * 0.03;
      gold = max(gold, smoothstep(0.0, 0.01, reach));
      hot = max(hot, smoothstep(-0.018, 0.0, reach) * smoothstep(0.02, 0.0, reach) * t.w);
    }

    vec3 v = uFlat > 0.5 ? vec3(0.0, 0.0, -1.0) : normalize(vView);
    vec3 r = reflect(v, n);
    float shade = smoothstep(0.18, 0.86, lum);

    // Porcelain: the photograph, cooled to a clean white, with a live highlight and a breath of pearl
    float lamp = max(dot(n, uLight), 0.0);
    vec3 white = pow(vec3(lum), vec3(0.92, 0.95, 0.99)) * 1.09;
    white += 0.35 * pow(max(dot(r, uLight), 0.0), 40.0) + 0.07 * (lamp - 0.6);
    float rim = pow(1.0 - n.z, 1.6);
    white += 0.07 * rim * cos(6.2831 * (n.x * 0.9 + n.y * 0.6 + vec3(0.0, 0.33, 0.67)));
    white = mix(white, white * vec3(0.44, 0.33, 0.2) + vec3(0.6, 0.36, 0.1) * rim, uNight * 0.85);

    // Gold: reflections over the same carving
    vec3 metal = goldRoom(r, uLight, uNight) * mix(0.3, 1.08, shade);
    metal += vec3(1.0, 0.86, 0.55) * pow(lum, 9.0) * 0.45;
    metal += vec3(1.0, 0.6, 0.18) * rim * uNight * 0.35;

    vec3 c = mix(white, metal, gold);
    c += vec3(1.0, 0.74, 0.3) * hot * mix(0.55, 1.4, uNight);

    // Light escaping under the eyelids
    if (uEyes > 0.0) {
      vec2 px = vUv * vec2(1024.0, 1536.0); px.y = 1536.0 - px.y;
      float e = 0.0, halo = 0.0;
      for (int i = 0; i < 2; i++) {
        vec2 o = (px - (i == 0 ? vec2(449.0, 319.0) : vec2(580.0, 319.0))) / vec2(1.0, 1.0);
        float side = i == 0 ? 1.0 : -1.0;
        float along = o.x * side;
        float curve = 4.0 + along * 0.17 - along * along * 0.0085;
        float within = smoothstep(41.0, 24.0, abs(along));
        e += within * exp(-pow((o.y - curve) / 2.6, 2.0));
        halo += exp(-dot(o / vec2(46.0, 20.0), o / vec2(46.0, 20.0)));
      }
      c += uEyes * (vec3(1.0, 0.93, 0.7) * e * 1.6 + vec3(1.0, 0.62, 0.2) * halo * 0.3);
    }

    // The photo stops at the cloak's edges, so let the cloth dissolve into the cloud
    float side = min(vUv.x, 1.0 - vUv.x) + (fbm(vUv * vec2(4.0, 6.0) + uTime * 0.03) - 0.5) * 0.16;
    float a = tex.a * mix(1.0, smoothstep(0.02, 0.17, side), uFadeSides * smoothstep(0.55, 0.45, vUv.y));
    a *= mix(1.0, smoothstep(0.0, 0.16, vUv.y + (fbm(vUv * 5.0 - uTime * 0.02) - 0.5) * 0.12), uFadeSides);
    gl_FragColor = vec4(c, a * uFade);
  }
`;

export const haloVertex = /* glsl */ `
  attribute float aThick, aAt, aSide;
  uniform float uGrow, uTime, uNight;
  varying vec3 vN, vView;
  varying float vTip;
  void main() {
    float up = uGrow * 1.08 - aAt;
    float grown = smoothstep(0.0, 0.09, up);
    vTip = smoothstep(0.1, 0.0, up) * step(0.0, up);
    vec3 side = vec3(aSide, 1.0, 1.0);
    vec3 p = position * side;
    float far = length(p.xy) - 0.6;
    p.z += 0.045 * far * sin(uTime * 0.7 + p.x * 2.6 + p.y * 1.7);
    p.xy *= 1.0 + 0.006 * sin(uTime * 0.5) * far;
    p += normal * side * aThick * grown * (1.0 + 0.25 * uNight);
    if (up <= 0.0) p = vec3(0.0, 0.0, -50.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = mv.xyz;
    vN = normalize(normalMatrix * (normal * side));
    gl_Position = projectionMatrix * mv;
  }
`;

export const haloFragment = /* glsl */ `
  ${common}
  uniform vec3 uLight;
  uniform float uNight, uFade;
  varying vec3 vN, vView;
  varying float vTip;
  void main() {
    vec3 n = normalize(vN), v = normalize(vView);
    vec3 c = goldRoom(reflect(v, n), uLight, uNight) * mix(0.62, 1.05, smoothstep(-0.8, 0.6, n.y));
    c = max(c, vec3(0.5, 0.29, 0.06));
    c += vec3(1.0, 0.7, 0.28) * (vTip * 0.7 + uNight * 0.32);
    gl_FragColor = vec4(c, uFade);
  }
`;

export const skyVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.999, 1.0); }
`;

export const skyFragment = /* glsl */ `
  ${common}
  uniform sampler2D uHall, uTree;
  uniform float uNight, uScreen, uTime;
  uniform vec3 uCam;
  varying vec2 vUv;
  vec3 cover(sampler2D t, vec2 uv, float zoom, vec2 shift) {
    float image = 1.5;
    vec2 s = uScreen > image ? vec2(1.0, image / uScreen) : vec2(uScreen / image, 1.0);
    return texture2D(t, clamp((uv - 0.5) * s / zoom + 0.5 + shift, 0.0, 1.0)).rgb;
  }
  void main() {
    vec2 near = vec2(uCam.x, uCam.y);
    float zoom = mix(1.3, 1.08, clamp((uCam.z - 1.5) / 2.0, 0.0, 1.0));
    vec3 hall = cover(uHall, vUv, zoom, near * vec2(0.03, 0.025));
    hall = mix(hall, vec3(0.985, 0.985, 0.98), 0.34);
    vec3 tree = cover(uTree, vUv, 1.12, near * vec2(0.03, 0.02));
    tree *= 0.92 + 0.12 * sin(uTime * 0.6 + tree.r * 9.0);
    // Night burns outward from behind the statue
    vec2 p = (vUv - vec2(0.5, 0.56)) * vec2(uScreen, 1.0);
    float d = length(p) / length(vec2(uScreen, 1.0) * 0.56) + (fbm(p * 7.0 + 3.0) - 0.5) * 0.34 + (noise(p * 60.0) - 0.5) * 0.02;
    float lead = uNight * 1.35 - 0.12 - d;
    float dark = smoothstep(0.0, 0.012, lead);
    float lit = step(0.001, uNight) * step(uNight, 0.995);
    float edge = smoothstep(-0.022, 0.0, lead) * smoothstep(0.03, 0.0, lead) * lit;
    float scorch = smoothstep(-0.16, 0.0, lead) * (1.0 - dark) * lit;
    vec3 c = mix(hall, tree, dark);
    c = mix(c, vec3(0.93, 0.74, 0.4), scorch * scorch * 0.55);
    c = mix(c, mix(vec3(0.8, 0.46, 0.1), vec3(1.0, 0.95, 0.75), edge), edge);
    gl_FragColor = vec4(c, 1.0);
  }
`;

export const mistFragment = /* glsl */ `
  ${common}
  uniform float uMist, uNight, uScreen, uTime;
  varying vec2 vUv;
  void main() {
    vec2 p = vec2(vUv.x * uScreen, vUv.y);
    float n = fbm(p * vec2(1.6, 2.6) + vec2(uTime * 0.02, -uTime * 0.012));
    n = fbm(p * vec2(2.4, 3.4) + n * 1.5 - uTime * 0.015);
    float a = smoothstep(0.62, 0.0, vUv.y + (0.5 - n) * 0.5 + (1.0 - uMist) * 0.45);
    vec3 c = mix(vec3(0.99, 0.988, 0.98) - (0.5 - n) * 0.05, vec3(0.13, 0.062, 0.014) * (0.3 + n), smoothstep(0.35, 0.8, uNight));
    gl_FragColor = vec4(c, a * mix(0.97, 0.93, uNight));
  }
`;

export const flecksVertex = /* glsl */ `
  attribute vec4 aSeed;
  attribute vec3 aFrom, aPush;
  attribute float aBorn;
  uniform float uTime, uPixel, uHeight;
  varying float vA, vSpin;
  void main() {
    vec3 p; float size = 0.006 + 0.012 * aSeed.w * aSeed.w;
    if (aBorn < -500.0) {
      // Always drifting up through the hall
      p = vec3((aSeed.x - 0.5) * 5.2, fract(aSeed.y + uTime * (0.006 + 0.012 * aSeed.z)) * 6.6 - 1.9, (aSeed.z - 0.45) * 2.4);
      p.x += 0.12 * sin(uTime * 0.4 + aSeed.w * 40.0);
      vA = 0.85;
    } else {
      // Knocked loose by a touch
      float age = uTime - aBorn, life = 1.6 + 1.8 * aSeed.x;
      float slow = 1.0 - exp(-age * 2.0);
      p = aFrom + aPush * slow + vec3(0.05 * sin(age * 3.0 + aSeed.y * 9.0), 0.1 * age - 0.05 * age * age, 0.0);
      vA = age < 0.0 || age > life ? 0.0 : smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.5, 1.0, age / life));
      size *= 0.85;
    }
    vSpin = aSeed.x * 6.28 + uTime * (0.6 + 2.4 * aSeed.y);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = max(1.5, size * projectionMatrix[1][1] * uHeight * 0.5 / -mv.z * uPixel);
    if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;

export const flecksFragment = /* glsl */ `
  varying float vA, vSpin;
  uniform float uNight, uFade;
  void main() {
    // A tumbling flake of leaf: a squashed diamond that flashes when it faces the light
    vec2 p = gl_PointCoord - 0.5;
    float c = cos(vSpin * 0.4), s = sin(vSpin * 0.4);
    p = mat2(c, -s, s, c) * p; p.x /= 0.25 + 0.75 * abs(cos(vSpin));
    float d = abs(p.x) + abs(p.y);
    float a = smoothstep(0.48, 0.34, d) * vA;
    if (a < 0.01) discard;
    float flash = pow(abs(cos(vSpin)), 6.0);
    vec3 col = mix(vec3(0.72, 0.45, 0.1), vec3(1.0, 0.92, 0.62), flash);
    gl_FragColor = vec4(col * mix(1.0, 1.25, uNight), a * uFade);
  }
`;

export const frameVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

// A project's picture: carved in porcelain until the hand touches it
export const frameFragment = /* glsl */ `
  ${common}
  uniform sampler2D uMap;
  uniform vec2 uSize, uFrom, uCrop;
  uniform float uFront, uShow;
  varying vec2 vUv;
  float height(vec2 uv) { return dot(texture2D(uMap, uv, 1.5).rgb, vec3(0.299, 0.587, 0.114)); }
  void main() {
    vec2 uv = (vUv - 0.5) * uCrop + 0.5;
    vec3 photo = texture2D(uMap, uv).rgb;
    vec2 e = 1.6 / uSize;
    float dx = height(uv + vec2(e.x, 0)) - height(uv - vec2(e.x, 0));
    float dy = height(uv + vec2(0, e.y)) - height(uv - vec2(0, e.y));
    float relief = clamp((dy - dx) * 0.95, -0.17, 0.16);
    vec3 clay = vec3(0.945, 0.943, 0.935) + relief + (height(uv) - 0.5) * 0.045;

    vec2 p = vUv * uSize / uSize.x, f = uFrom * uSize / uSize.x;
    float d = distance(p, f) + (fbm(p * 9.0) - 0.5) * 0.16 + (noise(p * 60.0) - 0.5) * 0.012;
    float lead = uFront * 1.5 - d;
    float on = smoothstep(0.0, 0.004, lead);
    float band = smoothstep(0.0, 0.006, lead) * smoothstep(0.075, 0.02, lead);
    vec3 n = normalize(vec3(-dx * 5.0 + (noise(p * 40.0) - 0.5) * 0.7, -dy * 5.0 + (noise(p * 40.0 + 9.0) - 0.5) * 0.7, 1.0));
    vec3 leaf = goldRoom(reflect(vec3(0.0, 0.0, -1.0), n), normalize(vec3(0.3, 0.5, 0.8)), 0.0);
    vec3 c = mix(mix(clay, photo, on), leaf, band);

    vec2 px = min(vUv, 1.0 - vUv) * uSize;
    float border = 1.0 - smoothstep(4.0, 5.0, min(px.x, px.y));
    vec3 rim = goldRoom(normalize(vec3(sin(vUv.x * 9.0), sin(vUv.y * 7.0 + vUv.x * 4.0), 0.7)), vec3(0.0, 0.6, 0.8), 0.0);
    c = mix(c, mix(vec3(0.99), rim, on), border);
    gl_FragColor = vec4(c, uShow);
  }
`;
