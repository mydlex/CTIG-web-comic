/**
 * Subtle procedural Web Audio synthesizer for realistic comic-paper page turning.
 * Requires zero external audio assets and gracefully no-ops if muted or blocked.
 */
class PaperSoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.noiseBuffer = null;
    this.lastPlayedAt = 0;
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
  }

  isEnabled() {
    return this.enabled;
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = Math.floor(this.ctx.sampleRate * 0.45);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      // Soft pink-ish paper grain noise
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  playTurn(isCover = false) {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPlayedAt < 140) return;
    this.lastPlayedAt = nowMs;

    const ctx = this._ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const t0 = ctx.currentTime;
    const duration = isCover ? 0.34 : 0.24;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    // Bandpass sweep simulating paper lifting & settling
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(isCover ? 1.1 : 1.6, t0);
    filter.frequency.setValueAtTime(isCover ? 420 : 750, t0);
    filter.frequency.exponentialRampToValueAtTime(isCover ? 1150 : 2100, t0 + duration * 0.45);
    filter.frequency.exponentialRampToValueAtTime(isCover ? 340 : 620, t0 + duration);

    const gain = ctx.createGain();
    const peak = isCover ? 0.22 : 0.14;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + duration * 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }
}

export const paperSound = new PaperSoundEngine();
