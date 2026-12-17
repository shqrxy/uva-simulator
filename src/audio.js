// Every sound is synthesized: wind, birds by day, crickets at night, footsteps by surface,
// and subtle distance-attenuated road traffic hum + occasional distant horn near busy streets.
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.8; this.amb = 1; this.honkTimer = 14; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx; this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    // wind: filtered noise with slow gusts
    const buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = buf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { b = b * 0.98 + (Math.random() * 2 - 1) * 0.02; d[i] = b * 6; }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    this.windGain = c.createGain(); this.windGain.gain.value = 0.18; src.connect(lp).connect(this.windGain).connect(this.master); src.start();
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 180; lfo.connect(lg).connect(lp.frequency); lfo.start();

    // subtle road traffic / tire hum (band-limited low rumble, attenuated by distance to busy roads)
    const tSrc = c.createBufferSource(); tSrc.buffer = buf; tSrc.loop = true;
    const tBp = c.createBiquadFilter(); tBp.type = 'bandpass'; tBp.frequency.value = 145; tBp.Q.value = 0.9;
    this.trafficGain = c.createGain(); this.trafficGain.gain.value = 0;
    tSrc.connect(tBp).connect(this.trafficGain).connect(this.master); tSrc.start(0, 0.7);

    this.noise = buf; this.next = 0;
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  chirp(night) {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
    if (night) { o.type = 'square'; o.frequency.value = 4200 + Math.random() * 300; g.gain.setValueAtTime(0, t); for (let k = 0; k < 3; k++) { g.gain.linearRampToValueAtTime(0.012 * this.amb, t + k * .06 + .01); g.gain.linearRampToValueAtTime(0, t + k * .06 + .035); } }
    else { o.type = 'sine'; const f = 2400 + Math.random() * 1800; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (Math.random() < .5 ? 1.5 : .7), t + .12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03 * this.amb, t + .02); g.gain.exponentialRampToValueAtTime(0.0001, t + .16); }
    if (p) { p.pan.value = Math.random() * 2 - 1; o.connect(g).connect(p).connect(this.master); } else o.connect(g).connect(this.master);
    o.start(t); o.stop(t + .3);
  }
  honk(prox) {
    if (!this.ctx || prox < 0.25) return;
    const c = this.ctx, t = c.currentTime;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 950;
    const g = c.createGain();
    const peak = 0.018 * prox * this.amb;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.025);
    g.gain.setValueAtTime(peak, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    const p = c.createStereoPanner ? c.createStereoPanner() : null;
    if (p) { p.pan.value = (Math.random() - 0.5) * 1.4; lp.connect(g).connect(p).connect(this.master); }
    else lp.connect(g).connect(this.master);
    // Two detuned sawtooth oscillators (classic dual-tone car horn, softened by lowpass)
    for (const f of [392, 493.88]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * (0.96 + Math.random() * 0.08);
      o.connect(lp); o.start(t); o.stop(t + 0.26);
    }
  }
  step(surface, run) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = surface === 'grass' ? 700 : surface === 'brick' ? 1500 : 1100; f.Q.value = 1.2;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(run ? .2 : .12, t + .005); g.gain.exponentialRampToValueAtTime(0.001, t + (surface === 'grass' ? .12 : .07));
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 2, .2);
  }
  update(dt, night, trafficProx = 0) {
    if (!this.ctx) return;
    this.next -= dt;
    if (this.next <= 0) { this.chirp(night > .6); this.next = night > .6 ? .3 + Math.random() * .8 : 0.6 + Math.random() * 3; }
    if (this.trafficGain) {
      const want = Math.max(0, Math.min(1, trafficProx)) * 0.14 * this.amb;
      const cur = this.trafficGain.gain.value;
      this.trafficGain.gain.value = cur + (want - cur) * Math.min(1, dt * 3.5);
    }
    if (trafficProx > 0.35) {
      this.honkTimer -= dt;
      if (this.honkTimer <= 0) {
        this.honk(trafficProx);
        this.honkTimer = 18 + Math.random() * 28;
      }
    }
  }
}
