/**
 * Lightweight Web Audio synthesizer for Monsoon Inclinometer.
 * Zero external audio files required; unlocks gracefully on first user gesture.
 */
class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted || this.ctx) {
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      this.ctx = new AudioCtx();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, duration = 0.12, type = "sine", volume = 0.08, endFreq = null) {
    if (this.muted || !this.ctx) {
      return;
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playActivate() {
    this.tone(420, 0.09, "triangle", 0.06, 560);
  }

  playReverse() {
    this.tone(520, 0.12, "square", 0.05, 290);
    setTimeout(() => this.tone(360, 0.14, "triangle", 0.06, 480), 90);
  }

  playCheckpoint() {
    this.tone(523.25, 0.11, "triangle", 0.07);
    setTimeout(() => this.tone(659.25, 0.14, "triangle", 0.07), 80);
  }

  playHit() {
    this.tone(180, 0.18, "sawtooth", 0.07, 90);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, 0.22, "triangle", 0.08), i * 110);
    });
  }

  playFail() {
    this.tone(280, 0.22, "sawtooth", 0.07, 140);
    setTimeout(() => this.tone(160, 0.32, "sawtooth", 0.06, 95), 180);
  }
}
