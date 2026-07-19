/**
 * Procedural audio via Web Audio API — no external files.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensure() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  _gain(volume = 0.15) {
    const g = this.ctx.createGain();
    g.gain.value = this.muted ? 0 : volume;
    g.connect(this.ctx.destination);
    return g;
  }

  bounce() {
    if (this.muted) return;
    this._ensure();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this._gain(0.12);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(500, t);
    osc.frequency.exponentialRampToValueAtTime(800, t + 0.08);
    osc.connect(g);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  scoreTick() {
    if (this.muted) return;
    this._ensure();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this._gain(0.1);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.setValueAtTime(1100, t + 0.04);
    osc.connect(g);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  gameOver() {
    if (this.muted) return;
    this._ensure();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this._gain(0.15);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(400, t);
    osc.frequency.exponentialRampToValueAtTime(100, t + 0.5);
    osc.connect(g);
    osc.start(t);
    osc.stop(t + 0.6);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
