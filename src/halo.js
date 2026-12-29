import * as THREE from "three";

const SIDES = 5;

// halo.bin holds one half of the tree as a list of joints: where each one is, which joint it grew
// from, how thick it is and when it appears. This wraps a five-sided tube around every branch.
export async function haloGeometry(url) {
  const raw = new Int16Array(await (await fetch(url)).arrayBuffer());
  const n = raw.length / 6;
  const column = (i, scale) => Float32Array.from(raw.subarray(i * n, (i + 1) * n), (v) => v / scale);
  const joints = [];
  const [x, y, z, , thick, at] = [column(0, 8000), column(1, 8000), column(2, 8000), 0, column(4, 400000), column(5, 30000)];
  for (let i = 0; i < n; i++) joints.push({ x: x[i], y: y[i], z: z[i], from: raw[3 * n + i], thick: thick[i], at: 0.12 + 0.88 * at[i] });

  // Three plain hoops for the branches to grow out of
  for (const [radius, width] of [[0.655, 0.0085], [0.625, 0.0032], [0.6, 0.0032]]) {
    for (let k = 0; k <= 90; k++) {
      const a = (k / 90) * Math.PI;
      joints.push({ x: Math.sin(a) * radius, y: Math.cos(a) * radius, z: 0, from: k ? joints.length - 1 : -1, thick: width, at: 0.16 * (k / 90) });
    }
  }

  const count = joints.length * SIDES;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  const aThick = new Float32Array(count), aAt = new Float32Array(count), index = [];
  const along = new THREE.Vector3(), out = new THREE.Vector3(0, 0, 1), side = new THREE.Vector3(), up = new THREE.Vector3();
  joints.forEach((j, i) => {
    const p = joints[j.from];
    if (p) along.set(j.x - p.x, j.y - p.y, j.z - p.z); else along.set(j.x, j.y, 0);
    along.normalize();
    side.crossVectors(along, out).normalize();
    up.crossVectors(side, along);
    for (let s = 0; s < SIDES; s++) {
      const a = (s / SIDES) * Math.PI * 2, v = i * SIDES + s;
      position.set([j.x, j.y, j.z], v * 3);
      normal.set([side.x * Math.cos(a) + up.x * Math.sin(a), side.y * Math.cos(a) + up.y * Math.sin(a), side.z * Math.cos(a) + up.z * Math.sin(a)], v * 3);
      aThick[v] = j.thick; aAt[v] = j.at;
      if (p) {
        const a0 = v, a1 = i * SIDES + ((s + 1) % SIDES), b0 = j.from * SIDES + s, b1 = j.from * SIDES + ((s + 1) % SIDES);
        index.push(a0, b0, a1, a1, b0, b1);
      }
    }
  });

  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setAttribute("aThick", new THREE.BufferAttribute(aThick, 1));
  g.setAttribute("aAt", new THREE.BufferAttribute(aAt, 1));
  g.setAttribute("aSide", new THREE.InstancedBufferAttribute(new Float32Array([1, -1]), 1)); // the other half is a mirror
  g.setIndex(index);
  g.instanceCount = 2;
  return g;
}
