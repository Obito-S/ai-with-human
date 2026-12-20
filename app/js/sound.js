// Subtle procedural Web Audio SFX for AI with Human (zero external audio files).

export class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, endFreq, duration, type = 'sine', gainPeak = 0.08, delay = 0) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  popPlace() {
    this._tone(340, 520, 0.09, 'triangle', 0.07);
  }

  popRemove() {
    this._tone(300, 150, 0.08, 'sine', 0.06);
  }

  jump() {
    this._tone(210, 420, 0.12, 'sine', 0.045);
  }

  codeInject() {
    // Soft sci-fi harmonic shimmer
    this._tone(523.25, 659.25, 0.22, 'sine', 0.06, 0.0);
    this._tone(659.25, 783.99, 0.24, 'triangle', 0.05, 0.06);
    this._tone(1046.5, 1046.5, 0.34, 'sine', 0.045, 0.12);
  }

  chatPing() {
    this._tone(660, 880, 0.12, 'sine', 0.04);
  }

  coin() {
    this._tone(880, 1320, 0.11, 'triangle', 0.065);
    this._tone(1320, 1760, 0.14, 'sine', 0.05, 0.06);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this._tone(n, n, 0.26, 'triangle', 0.06, i * 0.08));
  }

  click() {
    this._tone(520, 420, 0.05, 'sine', 0.035);
  }

  error() {
    this._tone(220, 160, 0.22, 'sawtooth', 0.045);
  }
}
