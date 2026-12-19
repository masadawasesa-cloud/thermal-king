// WebAudio synthesis only, no files: netto vario beeps, wind, pedal creak,
// stall buffet, ring chime, damage crack, landing thump. Starts on first input.
export class FlightAudio {
  constructor() { this.ctx = null; this.muted = false; this.beepAt = 0; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // wind: filtered noise, gain/cutoff follow airspeed in update()
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) ch[i] = Math.random() * 2 - 1;
    this.windSrc = this.ctx.createBufferSource(); this.windSrc.buffer = buf; this.windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter(); this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 500; this.windFilter.Q.value = 0.6;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);
    this.windSrc.start();
  }
  tone(freq, dur, type = 'sine', gain = 0.12, slide = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  update(f, now) {
    if (!this.ctx) return;
    const w = this.muted ? 0 : Math.min(0.30, Math.max(0, (f.speed - 24) / 260));
    this.windGain.gain.setTargetAtTime(w, this.ctx.currentTime, 0.15);
    this.windFilter.frequency.setTargetAtTime(380 + f.speed * 11, this.ctx.currentTime, 0.2);
    if (this.muted) return;
    // Vario: faster + higher beeps in lift, low continuous tone in strong sink.
    if (f.vario > 0.2 && now >= this.beepAt) {
      const rate = 1.6 + f.vario * 1.5;               // beeps per second
      this.beepAt = now + 1 / rate;
      this.tone(660 + Math.min(660, f.vario * 220), 0.09, 'sine', 0.07);
    } else if (f.vario < -2.5 && now >= this.beepAt) {
      this.beepAt = now + 0.55;
      this.tone(300, 0.42, 'triangle', 0.045);
    }
    if (f.buffet > 0.4 && now >= (this.buffetAt || 0)) {
      this.buffetAt = now + 0.14;
      this.tone(72, 0.11, 'sawtooth', 0.05);
    }
  }
  pedalStroke() { this.tone(190, 0.16, 'triangle', 0.05, -70); this.tone(880, 0.10, 'sine', 0.015, -300); }
  ring(clean, mandatory) {
    this.tone(mandatory ? 1046 : 880, 0.22, 'sine', 0.11);
    if (clean) setTimeout(() => this.tone(1568, 0.28, 'sine', 0.09), 90);
  }
  crack() { this.tone(140, 0.18, 'sawtooth', 0.10, -90); }
  thump(hard) { this.tone(hard ? 58 : 84, 0.3, 'sine', hard ? 0.22 : 0.12, -30); }
  click() { this.tone(620, 0.06, 'triangle', 0.06); }
}
