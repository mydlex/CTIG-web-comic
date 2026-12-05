/**
 * Audio engines for "The Legend of Maleu":
 *  1. paperSound  — Subtle procedural Web Audio page-turn SFX (independently mutable)
 *  2. bgmPlayer   — Seamless looping OST player with smooth fade-in/out & autoplay unlock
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

class BackgroundMusicPlayer {
  constructor(src, targetVolume = 0.36) {
    this.src = src;
    this.targetVolume = targetVolume;
    this.enabled = true;
    this.audio = null;
    this.fadeRaf = null;
    this.awaitingGesture = false;
    this._onChange = null;
    this._unlockHandler = this._handleFirstGesture.bind(this);
  }

  init(onChange) {
    this._onChange = onChange;
    this.audio = new Audio(this.src);
    this.audio.loop = true;
    this.audio.preload = 'auto';
    this.audio.volume = 0;

    this.audio.addEventListener('play', () => this._emit());
    this.audio.addEventListener('pause', () => this._emit());

    // Attempt immediate autoplay; if blocked by browser policy, smoothly start on first interaction
    this._attemptPlay();
  }

  isEnabled() {
    return this.enabled;
  }

  isPlaying() {
    return Boolean(this.audio && !this.audio.paused && this.enabled);
  }

  setEnabled(next) {
    this.enabled = Boolean(next);
    if (!this.audio) {
      this._emit();
      return;
    }

    if (this.enabled) {
      this._removeGestureListeners();
      this._attemptPlay();
    } else {
      this._removeGestureListeners();
      this.awaitingGesture = false;
      this._fadeTo(0, 220, () => {
        if (!this.enabled && this.audio) {
          this.audio.pause();
        }
      });
    }
    this._emit();
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  _attemptPlay() {
    if (!this.audio || !this.enabled) return;
    const playPromise = this.audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          this.awaitingGesture = false;
          this._removeGestureListeners();
          this._fadeTo(this.targetVolume, 650);
          this._emit();
        })
        .catch(() => {
          // Browser blocked unmuted autoplay until first user gesture
          if (this.enabled) {
            this.awaitingGesture = true;
            this._addGestureListeners();
            this._emit();
          }
        });
    } else {
      this._fadeTo(this.targetVolume, 650);
      this._emit();
    }
  }

  _handleFirstGesture(ev) {
    // Ignore if the user's very first click was directly on the Music mute toggle
    if (ev?.target?.closest?.('#btn-music')) return;
    if (!this.enabled) {
      this._removeGestureListeners();
      return;
    }
    this._removeGestureListeners();
    this._attemptPlay();
  }

  _addGestureListeners() {
    window.addEventListener('pointerdown', this._unlockHandler, { capture: true });
    window.addEventListener('keydown', this._unlockHandler, { capture: true });
  }

  _removeGestureListeners() {
    window.removeEventListener('pointerdown', this._unlockHandler, { capture: true });
    window.removeEventListener('keydown', this._unlockHandler, { capture: true });
  }

  _fadeTo(targetVol, durationMs, onDone) {
    if (!this.audio) return;
    if (this.fadeRaf) cancelAnimationFrame(this.fadeRaf);

    const startVol = this.audio.volume;
    const delta = targetVol - startVol;
    if (Math.abs(delta) < 0.005 || durationMs <= 0) {
      this.audio.volume = targetVol;
      onDone?.();
      return;
    }

    const tStart = performance.now();
    const step = (now) => {
      if (!this.audio) return;
      const progress = Math.min(1, (now - tStart) / durationMs);
      this.audio.volume = Math.max(0, Math.min(1, startVol + delta * progress));
      if (progress < 1) {
        this.fadeRaf = requestAnimationFrame(step);
      } else {
        this.fadeRaf = null;
        onDone?.();
      }
    };
    this.fadeRaf = requestAnimationFrame(step);
  }

  _emit() {
    this._onChange?.({
      enabled: this.enabled,
      playing: this.isPlaying(),
      awaitingGesture: this.awaitingGesture,
    });
  }
}

export const paperSound = new PaperSoundEngine();
export const bgmPlayer = new BackgroundMusicPlayer('./ost.mp3', 0.36);
