// 3D glowing route ribbon, moving chevrons, and destination beacon for "My Classes" (Phase 4).
import * as THREE from 'three';

export const LEG_COLORS = ['#E57200', '#F28C28', '#E0B262', '#7C9ED9', '#4D72B0', '#2E4372'];
export const legColor = i => LEG_COLORS[i % LEG_COLORS.length];

const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createRouteView(scene, terrain) {
  const group = new THREE.Group();
  group.name = 'my-classes-route';
  scene.add(group);

  let ribbonMesh = null;
  let beaconMesh = null;
  let ribbonMat = null;
  let activeLeg = null;
  let lastCueIdx = 0;

  function disposeMesh(m) {
    if (!m) return;
    group.remove(m);
    m.geometry?.dispose?.();
    if (Array.isArray(m.material)) m.material.forEach(x => x.dispose());
    else m.material?.dispose?.();
  }

  function clear() {
    disposeMesh(ribbonMesh);
    disposeMesh(beaconMesh);
    ribbonMesh = null;
    beaconMesh = null;
    ribbonMat = null;
    activeLeg = null;
    lastCueIdx = 0;
  }

  // Subdivide [x, z, x, z, ...] into evenly spaced 3D points draped over terrain
  function subdivide(pts, step = 4.0) {
    const out = [];
    let acc = 0;
    for (let i = 0; i < pts.length - 2; i += 2) {
      const ax = pts[i], az = pts[i + 1];
      const bx = pts[i + 2], bz = pts[i + 3];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const n = Math.max(1, Math.ceil(len / step));
      for (let s = 0; s < n; s++) {
        const f = s / n;
        const x = ax + dx * f, z = az + dz * f;
        out.push({ x, y: terrain.heightAt(x, z) + 0.30, z, d: acc + len * f });
      }
      acc += len;
    }
    const n = pts.length;
    if (n >= 2) {
      const x = pts[n - 2], z = pts[n - 1];
      out.push({ x, y: terrain.heightAt(x, z) + 0.30, z, d: acc });
    }
    return out;
  }

  function setLeg(leg, colorHex = '#E57200') {
    clear();
    if (!leg?.route?.points || leg.route.points.length < 4) return;
    activeLeg = leg;
    lastCueIdx = 0;

    const samples = subdivide(leg.route.points, 4.0);
    if (samples.length < 2) return;

    const halfW = 0.9;
    const pos = [];
    const uv = [];
    const idx = [];

    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      const pPrev = samples[Math.max(0, i - 1)];
      const pNext = samples[Math.min(samples.length - 1, i + 1)];
      let tx = pNext.x - pPrev.x, tz = pNext.z - pPrev.z;
      const L = Math.hypot(tx, tz) || 1;
      tx /= L; tz /= L;
      const nx = -tz, nz = tx;

      pos.push(p.x + nx * halfW, p.y, p.z + nz * halfW);
      pos.push(p.x - nx * halfW, p.y, p.z - nz * halfW);
      uv.push(0, p.d * 0.25);
      uv.push(1, p.d * 0.25);

      if (i < samples.length - 1) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);

    const col = new THREE.Color(colorHex);
    ribbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: col },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
          float cx = abs(vUv.x - 0.5) * 2.0;
          float chev = fract(vUv.y - uTime - cx * 0.55);
          float pulse = smoothstep(0.0, 0.14, chev) * smoothstep(0.42, 0.20, chev);
          float alpha = (0.34 + 0.52 * pulse) * edge;
          vec3 c = mix(uColor, vec3(1.0, 0.96, 0.88), pulse * 0.55);
          gl_FragColor = vec4(c, alpha);
        }
      `,
    });

    ribbonMesh = new THREE.Mesh(geo, ribbonMat);
    ribbonMesh.renderOrder = 5;
    group.add(ribbonMesh);

    // Destination vertical beacon beam
    const end = samples[samples.length - 1];
    const beamGeo = new THREE.CylinderGeometry(0.45, 1.35, 36, 12, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    beaconMesh = new THREE.Mesh(beamGeo, beamMat);
    beaconMesh.position.set(end.x, end.y + 18, end.z);
    beaconMesh.renderOrder = 6;
    group.add(beaconMesh);
  }

  function update(t, playerPos) {
    if (!activeLeg || !ribbonMat) return null;
    if (!reducedMotion) {
      ribbonMat.uniforms.uTime.value = t * 1.15;
      if (beaconMesh) {
        beaconMesh.material.opacity = 0.20 + 0.12 * Math.sin(t * 2.6);
      }
    }
    // Find current upcoming instruction relative to playerPos
    const cues = activeLeg.route.instructions || [];
    if (!cues.length || !playerPos) return null;
    while (lastCueIdx < cues.length - 1) {
      const c = cues[lastCueIdx];
      const d = Math.hypot(c.x - playerPos.x, c.z - playerPos.z);
      if (d < 16 && lastCueIdx < cues.length - 1) lastCueIdx++;
      else break;
    }
    const cue = cues[lastCueIdx];
    const endPt = activeLeg.route.points;
    const distRem = endPt.length >= 2
      ? Math.hypot(endPt[endPt.length - 2] - playerPos.x, endPt[endPt.length - 1] - playerPos.z)
      : 0;
    const distToCue = Math.hypot(cue.x - playerPos.x, cue.z - playerPos.z);
    return {
      text: cue.text,
      distToCue: Math.round(distToCue),
      distRem: Math.round(distRem),
      arrived: distRem < 18,
    };
  }

  return { setLeg, clear, update, get activeLeg() { return activeLeg; } };
}
