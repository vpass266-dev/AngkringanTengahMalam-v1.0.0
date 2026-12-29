/**
 * COZY PROCEDURAL AUDIO ENGINE — Web Audio API + Mobile/iOS Unlock + Cozy Midnight BGM
 * Menghasilkan musik latar lo-fi malam & efek suara jernih tanpa file audio eksternal.
 */

class CozyAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.unlocked = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.rainNode = null;
    this.silentAudioEl = null;

    if (typeof document !== 'undefined') {
      ['touchstart', 'pointerdown', 'click'].forEach((evt) => {
        document.addEventListener(
          evt,
          () => {
            if (this.enabled) this.unlock();
          },
          { passive: true }
        );
      });
    }
  }

  setupMaster(ctx) {
    if (this.master) return;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    const gain = ctx.createGain();
    gain.gain.value = 0.9;
    gain.connect(comp);
    comp.connect(ctx.destination);
    this.master = gain;
  }

  unlock() {
    if (!this.enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.setupMaster(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.unlocked) {
      this.unlocked = true;
      try {
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch (_) {}
      try {
        if (!this.silentAudioEl) {
          this.silentAudioEl = new Audio(
            'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'
          );
          this.silentAudioEl.playsInline = true;
          this.silentAudioEl.volume = 0.01;
        }
        this.silentAudioEl.play().catch(() => {});
      } catch (_) {}
      this.startBgm();
    }
    return this.ctx;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (!this.enabled) {
      this.stopBgm();
      this.stopRain();
    } else {
      this.unlock();
      this.startBgm();
      this.playPerfect();
    }
  }

  ensureContext() {
    if (!this.enabled) return null;
    return this.unlock();
  }

  playTone(freq, duration = 0.14, type = 'triangle', volume = 0.24, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  startBgm() {
    if (!this.enabled || this.bgmTimer) return;
    const chords = [
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
      [164.81, 196.0, 246.94, 329.63],
    ];
    const melody = [
      523.25, 0, 659.25, 587.33, 523.25, 0, 440.0, 493.88,
      523.25, 659.25, 783.99, 0, 659.25, 587.33, 523.25, 0,
    ];

    const playStep = () => {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const step = this.bgmStep % 16;
      if (step % 4 === 0) {
        const chord = chords[(step / 4) % chords.length];
        chord.forEach((f, idx) => this.playTone(f, 1.85, 'sine', 0.042, idx * 0.03));
      }
      const note = melody[step];
      if (note > 0) this.playTone(note, 0.45, 'triangle', 0.055, 0.02);
      this.bgmStep += 1;
    };

    playStep();
    this.bgmTimer = setInterval(playStep, 520);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  playClick() {
    this.playTone(480, 0.07, 'sine', 0.18);
  }

  playBell() {
    this.playTone(784, 0.16, 'sine', 0.16, 0);
    this.playTone(1046.5, 0.24, 'triangle', 0.14, 0.08);
  }

  playCoin() {
    this.playTone(987.77, 0.11, 'sine', 0.26, 0);
    this.playTone(1318.5, 0.2, 'triangle', 0.26, 0.07);
  }

  playPerfect() {
    this.playTone(523.25, 0.14, 'triangle', 0.24, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.24, 0.07);
    this.playTone(783.99, 0.26, 'sine', 0.26, 0.14);
  }

  playBurn() {
    this.playTone(185, 0.18, 'sawtooth', 0.18, 0);
    this.playTone(130, 0.22, 'sawtooth', 0.16, 0.11);
  }

  playSizzle(duration = 0.28) {
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.value = 0.34;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
  }

  playBrewStep(stepIndex = 0) {
    const pentatonic = [392, 440, 523.25, 587.33, 659.25];
    const freq = pentatonic[stepIndex % pentatonic.length];
    this.playTone(freq, 0.14, 'sine', 0.22);
  }

  playStoryChime() {
    this.playTone(440, 0.18, 'sine', 0.2, 0);
    this.playTone(554.37, 0.2, 'sine', 0.2, 0.1);
    this.playTone(659.25, 0.3, 'triangle', 0.22, 0.2);
  }

  playPurchaseSuccess() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone(f, 0.22, 'triangle', 0.24, idx * 0.075);
    });
  }

  startRain() {
    if (!this.enabled || this.rainNode) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 950;

    const gain = ctx.createGain();
    gain.gain.value = 0.09;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start();

    this.rainNode = noise;
  }

  stopRain() {
    if (this.rainNode) {
      try {
        this.rainNode.stop();
      } catch (_) {}
      this.rainNode.disconnect();
      this.rainNode = null;
    }
  }
}

export const audio = new CozyAudio();
