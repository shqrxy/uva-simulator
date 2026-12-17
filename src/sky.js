// Sky, sun, moon, stars, fog and the Blue Ridge on the western horizon. Sun position is real astronomy for Charlottesville.
import * as THREE from 'three';

const LAT = 38.0356, LON = -78.5034;
export const GAME_DATE = { y: 2026, m: 10, d: 24 }; // Saturday 24 October 2026, Eastern Daylight Time (UTC-4)

export function sunPosition(hour) { // hour = local EDT clock hours (0..24); returns {alt, az} in radians, az from north clockwise
  const { y, m, d } = GAME_DATE;
  const utc = Date.UTC(y, m - 1, d, 0, 0, 0) + (hour + 4) * 3600e3;
  const jd = utc / 86400e3 + 2440587.5, n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * Math.PI / 180;
  const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * Math.PI / 180, eps = (23.439 - 0.0000004 * n) * Math.PI / 180;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24, lst = (gmst + LON / 15) * 15 * Math.PI / 180;
  const ha = lst - ra, lat = LAT * Math.PI / 180;
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(ha));
  return { alt, az: (az + 2 * Math.PI) % (2 * Math.PI) };
}

export class Sky {
  constructor(scene, quality) {
    this.scene = scene;
    this.uniforms = {
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uMoon: { value: new THREE.Vector3(0, 0.5, 0.86) },
      uDay: { value: 1 },
      uGold: { value: 0 },
      uTime: { value: 0 },
      uTop: { value: new THREE.Color() },
      uHor: { value: new THREE.Color() },
      uSunCol: { value: new THREE.Color() }
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize((modelMatrix*vec4(position,1.0)).xyz - cameraPosition); gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `uniform vec3 uSun; uniform vec3 uMoon; uniform float uDay; uniform float uGold; uniform float uTime; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunCol; varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        float noise(vec2 p){
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1.0, 0.0)), u.x),
                     mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float fbm(vec2 p){
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.1, 31.7); a *= 0.5; }
          return v;
        }
        void main(){
          vec3 d = normalize(vD); float y = max(d.y, -0.2);
          vec3 c = mix(uHor, uTop, pow(clamp(y,0.0,1.0), 0.55));
          // smooth golden-hour & twilight horizon band
          float horGlow = exp(-max(y, 0.0) * 6.5) * uGold;
          c += vec3(0.95, 0.44, 0.16) * horGlow * 0.42;
          float sd = max(dot(d, uSun), 0.0);
          c += uSunCol * (pow(sd, 900.0) * 6.0 + pow(sd, 24.0) * 0.35 + pow(sd, 4.0) * 0.14 * (1.0 - clamp(y, 0.0, 1.0)));
          // visible moon disk & subtle halo at night/twilight
          float nightVis = smoothstep(0.65, 0.05, uDay);
          if (nightVis > 0.01 && uMoon.y > -0.05) {
            float md = max(dot(d, uMoon), 0.0);
            float moonDisk = smoothstep(0.99945, 0.99972, md);
            float moonHalo = pow(md, 96.0) * 0.22 + pow(md, 14.0) * 0.05;
            c += vec3(0.86, 0.91, 1.0) * (moonDisk * 1.45 + moonHalo) * nightVis;
          }
          // stars
          if (uDay < 0.35) { vec2 g = floor(d.xz / (d.y + 1.2) * 420.0); float s = step(0.9975, h(g)) * (0.35 - uDay) * 3.0 * smoothstep(0.0, 0.25, d.y); c += vec3(s); }
          // gently drifting layered wispy clouds
          vec2 drift = vec2(uTime * 0.0045, -uTime * 0.0018);
          vec2 uv = d.xz / (max(d.y, 0.02) + 0.28) * 1.45 + drift;
          float n = fbm(uv + vec2(0.4, -0.2));
          float cl = smoothstep(0.48, 0.82, n) * smoothstep(0.02, 0.28, d.y) * 0.32;
          vec3 cloudCol = mix(vec3(0.24, 0.28, 0.38), mix(vec3(1.0, 0.96, 0.92), uSunCol * 0.35 + vec3(0.72), 0.35), uDay);
          cloudCol = mix(cloudCol, vec3(1.0, 0.72, 0.48), uGold * 0.55);
          c = mix(c, cloudCol, cl);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 16), mat); this.dome.renderOrder = -10; this.dome.frustumCulled = false; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    const S = quality === 'high' ? 4096 : quality === 'medium' ? 2048 : 1024;
    this.sun.castShadow = quality !== 'low'; this.sun.shadow.mapSize.set(S, S);
    const cam = this.sun.shadow.camera; cam.left = cam.bottom = -170; cam.right = cam.top = 170; cam.near = 10; cam.far = 1600;
    this.sun.shadow.bias = -0.00025; this.sun.shadow.normalBias = 0.12;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd6ff, 0x5c5240, 1.0); scene.add(this.hemi);
    scene.fog = new THREE.Fog(0xc9d6e6, 400, 3600);
    this.mountains = blueRidge(); scene.add(this.mountains);
    this.night = 0;

    // Pre-allocated scratch objects (zero per-frame heap allocations)
    this._dir = new THREE.Vector3();
    this._moon = new THREE.Vector3();
    this._top = new THREE.Color();
    this._hor = new THREE.Color();
    this._cNightTop = new THREE.Color(0x0b1530);
    this._cDayTop = new THREE.Color(0x3d78c4);
    this._cNightHor = new THREE.Color(0x1c2440);
    this._cDayHor = new THREE.Color(0xc4d7ea);
    this._cGoldHor = new THREE.Color(0xf0a868);
    this._cWhite = new THREE.Color(0xffffff);
    this._cMtn = new THREE.Color(0x3f5a78);
  }
  update(hour, focus, tAll = 0) {
    const { alt, az } = sunPosition(hour);
    const cosAlt = Math.cos(alt);
    this._dir.set(Math.sin(az) * cosAlt, Math.sin(alt), -Math.cos(az) * cosAlt); // north = -z
    this._moon.set(-this._dir.x, Math.max(0.28, -this._dir.y * 0.85 + 0.15), -this._dir.z).normalize();
    const day = THREE.MathUtils.smoothstep(alt, -0.14, 0.14);
    const gold = Math.max(0, 1 - Math.abs(alt) / 0.34) * THREE.MathUtils.smoothstep(alt, -0.16, 0.02);
    this.night = 1 - day;

    this.uniforms.uSun.value.copy(this._dir);
    this.uniforms.uMoon.value.copy(this._moon);
    this.uniforms.uDay.value = day;
    this.uniforms.uGold.value = gold;
    this.uniforms.uTime.value = tAll;

    this._top.copy(this._cNightTop).lerp(this._cDayTop, day);
    this._hor.copy(this._cNightHor).lerp(this._cDayHor, day).lerp(this._cGoldHor, gold * 0.78);
    this.uniforms.uTop.value.copy(this._top);
    this.uniforms.uHor.value.copy(this._hor);
    this.uniforms.uSunCol.value.setRGB(1, 0.85 - gold * 0.3, 0.65 - gold * 0.4).multiplyScalar(day);

    // when the sun is down, the moon lights the scene softly
    const light = alt > -0.05 ? this._dir : this._moon;
    this.sun.position.copy(focus).addScaledVector(light, 700);
    this.sun.target.position.copy(focus);
    this.sun.intensity = alt > -0.05 ? 3.2 * THREE.MathUtils.smoothstep(alt, -0.05, 0.25) + 0.05 : 0.28;
    if (alt <= -0.05) this.sun.color.setRGB(0.62, 0.72, 1.0);
    else this.sun.color.setRGB(1, 0.93 - gold * 0.3, 0.84 - gold * 0.45);

    this.hemi.intensity = 0.25 + day * 0.95;
    this.hemi.color.copy(this._top).lerp(this._cWhite, 0.4);
    this.hemi.groundColor.setRGB(0.36 * (0.3 + day), 0.32 * (0.3 + day), 0.25 * (0.3 + day));
    this.scene.fog.color.copy(this._hor);
    this.dome.position.copy(focus);
    this.mountains.position.set(focus.x, 0, focus.z);
    this.mountains.material.color.copy(this._hor).lerp(this._cMtn, 0.45 + 0.2 * day).multiplyScalar(0.75 + 0.25 * day);
    return { alt, az, day, gold };
  }
}
// distant ridge silhouette, mostly to the west (the Blue Ridge) with low hills elsewhere
function blueRidge() {
  const seg = 180, pos = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, west = Math.max(0, -Math.sin(a)); // a from north clockwise: west is a=3π/2
    const h = 40 + west * 260 + Math.sin(a * 7) * 25 + Math.sin(a * 23 + 1) * 14 * (0.5 + west) + Math.sin(a * 51) * 6;
    const r = 6000; const x = Math.sin(a) * r, z = -Math.cos(a) * r;
    pos.push(x, -40, z, x, h, z);
    if (i < seg) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x51698a, side: THREE.DoubleSide, fog: false })); m.renderOrder = -9; m.frustumCulled = false;
  return m;
}
