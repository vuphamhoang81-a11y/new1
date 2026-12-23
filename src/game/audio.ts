import {CONFIG} from './config';

type ToneType = OscillatorType;

class AudioSystem {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: ToneType,
    volume: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    const peak = CONFIG.audio.masterGain * volume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public click(): void {
    this.playTone(CONFIG.audio.clickFreq, CONFIG.audio.clickFreq * 1.15, 0.05, 'triangle', 0.35);
  }

  public chop(): void {
    this.playTone(CONFIG.audio.chopFreq, CONFIG.audio.chopFreq * 0.45, 0.08, 'square', 0.2);
  }

  public harvest(): void {
    this.playTone(CONFIG.audio.harvestFreq, CONFIG.audio.harvestFreq * 1.25, 0.11, 'sine', 0.22);
  }

  public build(): void {
    this.playTone(CONFIG.audio.buildFreq, CONFIG.audio.buildFreq * 0.65, 0.12, 'triangle', 0.5);
    this.playTone(CONFIG.audio.buildFreq * 1.5, CONFIG.audio.buildFreq * 1.2, 0.09, 'triangle', 0.3, 0.05);
  }

  public repair(): void {
    this.playTone(CONFIG.audio.repairFreq, CONFIG.audio.repairFreq * 1.35, 0.11, 'triangle', 0.4);
  }

  public arrow(): void {
    this.playTone(CONFIG.audio.arrowFreq, CONFIG.audio.arrowFreq * 0.32, 0.075, 'sawtooth', 0.16);
  }

  public hit(): void {
    this.playTone(CONFIG.audio.hitFreq, CONFIG.audio.hitFreq * 0.5, 0.07, 'square', 0.22);
  }

  public zombieDie(): void {
    this.playTone(CONFIG.audio.zombieDieFreq, CONFIG.audio.zombieDieFreq * 0.45, 0.18, 'sawtooth', 0.28);
  }

  public wallBreak(): void {
    this.playTone(CONFIG.audio.wallBreakFreq, CONFIG.audio.wallBreakFreq * 0.38, 0.28, 'sawtooth', 0.55);
    this.playTone(CONFIG.audio.wallBreakFreq * 1.8, CONFIG.audio.wallBreakFreq * 0.6, 0.16, 'square', 0.3, 0.03);
  }

  public villagerHurt(): void {
    this.playTone(CONFIG.audio.villagerHurtFreq, CONFIG.audio.villagerHurtFreq * 0.55, 0.14, 'triangle', 0.4);
  }

  public dawn(): void {
    CONFIG.audio.dawnChord.forEach((f, idx) => {
      this.playTone(f, f * 1.01, 0.55, 'sine', 0.28, idx * 0.08);
    });
  }

  public dusk(): void {
    CONFIG.audio.duskChord.forEach((f, idx) => {
      this.playTone(f, f * 0.96, 0.62, 'triangle', 0.32, idx * 0.14);
    });
  }

  public gameOver(): void {
    CONFIG.audio.gameOverChord.forEach((f, idx) => {
      this.playTone(f, f * 0.92, 0.72, 'triangle', 0.38, idx * 0.18);
    });
  }
}

export const audio = new AudioSystem();
