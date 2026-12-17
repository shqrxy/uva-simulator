// Terrain heightfield from data/terrain.json (AWS Terrarium / USGS 3DEP, resampled to a local meter grid by tools/bake.mjs).
import * as THREE from 'three';
import { groundTex } from './textures.js';

export class Terrain {
  constructor(t) {
    this.x0 = t.x0; this.z0 = t.z0; this.w = t.w; this.h = t.h; this.step = t.step;
    const bin = atob(t.b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const raw = new Int16Array(u8.buffer);
    this.base = t.originElev; // the Rotunda's ground is y = 0
    this.H = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) this.H[i] = raw[i] / 10 - this.base;
    this.x1 = this.x0 + (this.w - 1) * this.step; this.z1 = this.z0 + (this.h - 1) * this.step;
  }
  heightAt(x, z) {
    const fx = Math.min(this.w - 1.001, Math.max(0, (x - this.x0) / this.step));
    const fz = Math.min(this.h - 1.001, Math.max(0, (z - this.z0) / this.step));
    const i = Math.floor(fx), j = Math.floor(fz), ax = fx - i, az = fz - j, W = this.w, H = this.H;
    const a = H[j * W + i], b = H[j * W + i + 1], c = H[(j + 1) * W + i], d = H[(j + 1) * W + i + 1];
    // split each cell along the same diagonal the mesh uses so the player stands exactly on the surface
    if (ax + az <= 1) return a + (b - a) * ax + (c - a) * az;
    return d + (c - d) * (1 - ax) + (b - d) * (1 - az);
  }
  contains(x, z) { return x > this.x0 && x < this.x1 && z > this.z0 && z < this.z1; }
  // build chunked mesh; stride 1 = full 5 m grid
  build(stride = 1, mat = null) {
    const group = new THREE.Group(); group.name = 'terrain';
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ map: groundTex('grass'), roughness: 1, metalness: 0, vertexColors: true });
      mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = (modelMatrix * vec4(position,1.0)).xz / 9.0;'); };
      mat.customProgramCacheKey = () => 'terrainUV';
    }
    const C = 64; // cells per chunk side
    for (let cj = 0; cj < this.h - 1; cj += C * stride) for (let ci = 0; ci < this.w - 1; ci += C * stride) {
      const nx = Math.min(C, Math.floor((this.w - 1 - ci) / stride)), nz = Math.min(C, Math.floor((this.h - 1 - cj) / stride));
      if (nx < 1 || nz < 1) continue;
      const pos = new Float32Array((nx + 1) * (nz + 1) * 3), col = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2);
      let p = 0;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, p++) {
        const gi = ci + i * stride, gj = cj + j * stride, x = this.x0 + gi * this.step, z = this.z0 + gj * this.step, y = this.H[gj * this.w + gi];
        pos[p * 3] = x; pos[p * 3 + 1] = y; pos[p * 3 + 2] = z;
        // slope + height tint: steeper = browner, low = lusher
        const sx = this.heightAt(x + 3, z) - this.heightAt(x - 3, z), sz = this.heightAt(x, z + 3) - this.heightAt(x, z - 3);
        const slope = Math.min(1, Math.hypot(sx, sz) / 2.8);
        const n = (Math.sin(x * 0.013) * Math.cos(z * 0.017) + Math.sin(x * 0.051 + z * 0.037)) * 0.05;
        // A mild sun-warmed tint makes the DEM's ridges and cut banks legible from the ground.
        col[p * 3] = 0.91 + slope * 0.16 + n; col[p * 3 + 1] = 0.94 - slope * 0.13 + n; col[p * 3 + 2] = 0.84 - slope * 0.09 + n;
      }
      const idx = [];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false;
      group.add(m);
    }
    // a skirt ring of far hills so the edge of the map isn't a cliff into the void
    const ring = new THREE.Mesh(new THREE.RingGeometry(2600, 9000, 64, 1), new THREE.MeshStandardMaterial({ color: 0x5a7044, roughness: 1 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set((this.x0 + this.x1) / 2, -25, (this.z0 + this.z1) / 2); group.add(ring);
    return group;
  }
}
