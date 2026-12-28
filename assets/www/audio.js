(function (root) {
  'use strict';

  let audioCtx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!audioCtx && typeof window !== 'undefined') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        audioCtx = new AC();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = 'sine', volume = 0.08, delay = 0, freqEnd = null) {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(duration, volume = 0.05, delay = 0) {
    const ctx = ensureContext();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sampleCount, 2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  function haptic(type) {
    if (
      typeof window !== 'undefined' &&
      window.AndroidBridge &&
      typeof window.AndroidBridge.haptic === 'function'
    ) {
      window.AndroidBridge.haptic(type);
    }
  }

  root.CasinoAudio = {
    setEnabled(val) {
      enabled = !!val;
    },
    isEnabled() {
      return enabled;
    },
    chip() {
      haptic('chip');
      playTone(980, 0.045, 'triangle', 0.07, 0, 1450);
    },
    card() {
      haptic('card');
      playNoise(0.06, 0.07);
    },
    tick() {
      haptic('tick');
      playTone(1250, 0.022, 'square', 0.025, 0, 700);
    },
    ballDrop() {
      haptic('chip');
      playTone(620, 0.07, 'sine', 0.07, 0, 260);
      playTone(880, 0.05, 'triangle', 0.04, 0.07, 340);
    },
    win() {
      haptic('win');
      playTone(523.25, 0.14, 'triangle', 0.09, 0);
      playTone(659.25, 0.14, 'triangle', 0.09, 0.09);
      playTone(783.99, 0.28, 'triangle', 0.1, 0.18);
    },
    blackjack() {
      haptic('win');
      playTone(523.25, 0.12, 'triangle', 0.1, 0);
      playTone(659.25, 0.12, 'triangle', 0.1, 0.08);
      playTone(783.99, 0.14, 'triangle', 0.1, 0.16);
      playTone(1046.5, 0.36, 'triangle', 0.11, 0.25);
    },
    bust() {
      haptic('bust');
      playTone(220, 0.18, 'sawtooth', 0.05, 0, 95);
    },
    push() {
      haptic('card');
      playTone(440, 0.12, 'sine', 0.05, 0, 415);
    },
    refill() {
      playTone(587.33, 0.12, 'sine', 0.07, 0);
      playTone(880, 0.22, 'sine', 0.08, 0.1);
    },
    sideBetWin() {
      haptic('win');
      playTone(659.25, 0.08, 'triangle', 0.08, 0);
      playTone(783.99, 0.08, 'triangle', 0.08, 0.06);
      playTone(1046.5, 0.18, 'triangle', 0.09, 0.12);
    },
    reelLand(col = 0) {
      if (col === 0 || col === 5) haptic('tick');
      const baseFreq = 190 + col * 18;
      playTone(baseFreq, 0.04, 'triangle', 0.04, 0, baseFreq * 0.6);
    },
    tumblePop(combo = 0) {
      haptic('chip');
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
      const f = scale[Math.min(combo, scale.length - 1)];
      playTone(f, 0.09, 'triangle', 0.085, 0, f * 1.12);
      playTone(f * 1.5, 0.11, 'sine', 0.055, 0.035);
    },
    candyBurst() {
      playNoise(0.055, 0.045);
      playTone(340, 0.065, 'sine', 0.05, 0, 160);
    },
    bombPop(mult = 2) {
      haptic('chip');
      const pitch = Math.min(1200, 420 + Math.log2(Math.max(2, mult)) * 95);
      playTone(pitch, 0.12, 'sawtooth', 0.045, 0, pitch * 1.35);
      playTone(pitch * 1.5, 0.16, 'triangle', 0.075, 0.02);
    },
    scatterTease() {
      haptic('tick');
      playTone(880, 0.11, 'sine', 0.07, 0);
      playTone(1318.5, 0.18, 'triangle', 0.07, 0.07);
    },
    mentalSlam(col = 0) {
      if (col === 0 || col === 2 || col === 4) haptic('tick');
      const base = 115 + col * 10;
      playTone(base, 0.075, 'triangle', 0.085, 0, base * 0.45);
      playNoise(0.035, 0.04);
    },
    fireIgnite() {
      haptic('chip');
      playNoise(0.16, 0.075);
      playTone(220, 0.14, 'sawtooth', 0.035, 0, 420);
    },
    xSplitSlash() {
      haptic('win');
      playTone(1450, 0.13, 'sawtooth', 0.085, 0, 140);
      playNoise(0.08, 0.06, 0.02);
    },
    spiderFlip() {
      haptic('chip');
      playTone(622.25, 0.14, 'sine', 0.065, 0, 659.25);
      playTone(880, 0.18, 'triangle', 0.055, 0.04, 830.61);
    },
    deadReveal(mult = 5) {
      haptic('win');
      const scale = Math.min(2.0, 1 + Math.log10(Math.max(5, mult)) * 0.25);
      playTone(146.83 * scale, 0.24, 'sawtooth', 0.07, 0, 110 * scale);
      playTone(207.65 * scale, 0.28, 'triangle', 0.075, 0.03);
      playTone(293.66 * scale, 0.34, 'sine', 0.08, 0.06);
    },
  };
})(typeof self !== 'undefined' ? self : this);
