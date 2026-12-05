/**
 * Audio engines for "The Legend of Maleu":
 *  1. paperSound  — Procedural Web Audio page-turn SFX (reliably unlocked on first gesture,
 *                   never swallowed when AudioContext is resuming)
 *  2. bgmPlayer   — Seamless looping OST player with live volume slider support, smooth
 *                   fade-in/out, and automatic autoplay unlock on first user interaction
 */
class PaperSoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.noiseBuffer = null;
    this.lastPlayedAt = 0;

    // Pre-unlock Web Audio on the very first user gesture so manual clicks/drags play immediately
    const unlock = () => {
      this._ensureContext();
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('keydown', unlock, true);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
      window.addEventListener('keydown', unlock, { capture: true, passive: true });
    }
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
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  _triggerBuffer(ctx, isCover) {
    if (!this.noiseBuffer) return;
    const t0 = ctx.currentTime;
    const duration = isCover ? 0.34 : 0.24;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(isCover ? 1.1 : 1.5, t0);
    filter.frequency.setValueAtTime(isCover ? 420 : 750, t0);
    filter.frequency.exponentialRampToValueAtTime(isCover ? 1150 : 2100, t0 + duration * 0.45);
    filter.frequency.exponentialRampToValueAtTime(isCover ? 340 : 620, t0 + duration);

    const gain = ctx.createGain();
    const peak = isCover ? 0.26 : 0.18;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + duration * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  playTurn(isCover = false) {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPlayedAt < 180) return;
    this.lastPlayedAt = nowMs;

    const ctx = this._ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (this.enabled) this._triggerBuffer(ctx, isCover);
        })
        .catch(() => {});
    } else {
      this._triggerBuffer(ctx, isCover);
    }
  }
}

class BackgroundMusicPlayer {
  constructor(src, initialVolume = 0.36) {
    this.src = src;
    this.targetVolume = initialVolume;
    this.lastNonZeroVolume = initialVolume;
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

    this._attemptPlay();
    this._emit();
  }

  isEnabled() {
    return this.enabled && this.targetVolume > 0;
  }

  isPlaying() {
    return Boolean(this.audio && !this.audio.paused && this.isEnabled());
  }

  getVolume() {
    return this.enabled ? this.targetVolume : 0;
  }

  setVolume(nextVol) {
    const clamped = Math.max(0, Math.min(1, Number(nextVol)));
    if (Number.isNaN(clamped)) return;

    if (this.fadeRaf) {
      cancelAnimationFrame(this.fadeRaf);
      this.fadeRaf = null;
    }

    if (clamped <= 0.001) {
      this.targetVolume = 0;
      this.enabled = false;
      this._removeGestureListeners();
      this.awaitingGesture = false;
      if (this.audio) {
        this.audio.volume = 0;
        this.audio.pause();
      }
      this._emit();
      return;
    }

    this.targetVolume = clamped;
    this.lastNonZeroVolume = clamped;
    const wasDisabled = !this.enabled;
    this.enabled = true;

    if (this.audio) {
      if (wasDisabled || this.audio.paused) {
        this.audio.volume = clamped;
        this._attemptPlay(true);
      } else {
        this.audio.volume = clamped;
      }
    }
    this._emit();
  }

  setEnabled(next) {
    const wantOn = Boolean(next);
    if (wantOn && this.targetVolume <= 0.001) {
      this.targetVolume = this.lastNonZeroVolume || 0.36;
    }
    this.enabled = wantOn;

    if (!this.audio) {
      this._emit();
      return;
    }

    if (this.enabled) {
      this._removeGestureListeners();
      this._attemptPlay(false);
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
    this.setEnabled(!this.isEnabled());
    return this.isEnabled();
  }

  _attemptPlay(instantVolume = false) {
    if (!this.audio || !this.enabled) return;
    const playPromise = this.audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          this.awaitingGesture = false;
          this._removeGestureListeners();
          if (instantVolume) {
            this.audio.volume = this.targetVolume;
          } else {
            this._fadeTo(this.targetVolume, 600);
          }
          this._emit();
        })
        .catch(() => {
          if (this.enabled) {
            this.awaitingGesture = true;
            this._addGestureListeners();
            this._emit();
          }
        });
    } else {
      if (instantVolume) this.audio.volume = this.targetVolume;
      else this._fadeTo(this.targetVolume, 600);
      this._emit();
    }
  }

  _handleFirstGesture(ev) {
    if (ev?.target?.closest?.('#btn-music, #bgm-volume')) return;
    if (!this.enabled) {
      this._removeGestureListeners();
      return;
    }
    this._removeGestureListeners();
    this._attemptPlay(false);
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
      enabled: this.isEnabled(),
      volume: this.getVolume(),
      playing: this.isPlaying(),
      awaitingGesture: this.awaitingGesture,
    });
  }
}

export const paperSound = new PaperSoundEngine();
export const bgmPlayer = new BackgroundMusicPlayer('./ost.mp3', 0.36);
