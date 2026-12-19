// Synthesised Web Audio effects — no assets, no network.
export class SoundBank {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  tone(freq, dur = 0.12, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  shoot() { this.tone(520, 0.14, 'triangle', 0.06, 980); }
  bounce() { this.tone(240, 0.06, 'square', 0.025); }
  stick() { this.tone(330, 0.08, 'sine', 0.07, 220); }
  pop(combo = 1) {
    const base = 660 + Math.min(combo, 8) * 70;
    [0, 4, 7, 12].forEach((semi, i) =>
      this.tone(base * Math.pow(2, semi / 12), 0.16, 'sine', 0.07, null, i * 0.045));
  }
  drop() { this.tone(880, 0.25, 'triangle', 0.05, 300); }
  bomb() { this.tone(140, 0.4, 'sawtooth', 0.12, 45); this.tone(70, 0.5, 'sine', 0.14, 35, 0.03); }
  swap() { this.tone(440, 0.08, 'triangle', 0.05, 660); }
  descend() { this.tone(196, 0.3, 'square', 0.05, 147); }
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.08, null, i * 0.12)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.08, null, i * 0.14)); }
}
