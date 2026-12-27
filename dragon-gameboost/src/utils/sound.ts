class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicMaster: GainNode | null = null;
  private isPlayingMusic = false;
  private step = 0;
  private nextNoteTime = 0;
  public soundEnabled = true;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.ctx) {
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playTone(freq: number, duration = 0.16, type: OscillatorType = 'sine', volume = 0.06) {
    if (!this.soundEnabled) return;
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + duration + 0.02);
    } catch {
      // Audio playback blocked before interaction
    }
  }

  public playSuccess() {
    this.playTone(587.33, 0.12, 'triangle', 0.06);
    setTimeout(() => this.playTone(880, 0.2, 'triangle', 0.065), 75);
  }

  public playCritical() {
    this.playTone(523.25, 0.1, 'triangle', 0.06);
    setTimeout(() => this.playTone(659.25, 0.1, 'triangle', 0.065), 70);
    setTimeout(() => this.playTone(783.99, 0.12, 'triangle', 0.07), 140);
    setTimeout(() => this.playTone(1046.5, 0.28, 'sine', 0.075), 210);
  }

  public playError() {
    this.playTone(220, 0.16, 'sawtooth', 0.045);
    setTimeout(() => this.playTone(165, 0.24, 'sawtooth', 0.045), 110);
  }

  public playWheelTick() {
    this.playTone(720, 0.04, 'triangle', 0.03);
  }

  public startMusic() {
    if (this.isPlayingMusic) return;
    const ctx = this.getContext();
    if (!ctx) return;
    if (!this.musicMaster) {
      this.musicMaster = ctx.createGain();
      this.musicMaster.gain.value = 0.28;
      this.musicMaster.connect(ctx.destination);
    }
    this.musicMaster.gain.cancelScheduledValues(ctx.currentTime);
    this.musicMaster.gain.setValueAtTime(0.28, ctx.currentTime);
    this.isPlayingMusic = true;
    this.nextNoteTime = ctx.currentTime + 0.05;

    const stepDuration = 60 / 112 / 2;
    const roots = [36, 43, 45, 41];
    const arpeggio = [24, 31, 36, 31, 28, 31, 36, 31];
    const melody: Array<number | null> = [
      72, null, 76, 79, 76, null, 74, null,
      72, null, 67, 72, 76, null, 79, null,
      81, null, 79, 76, 74, null, 72, null,
      67, null, 72, 74, 76, null, 72, null,
    ];
    const hz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);

    const scheduleNote = (note: number, start: number, dur: number, type: OscillatorType, peak: number) => {
      if (!this.musicMaster) return;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(hz(note), start);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(peak, start + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(env);
      env.connect(this.musicMaster);
      osc.start(start);
      osc.stop(start + dur + 0.03);
    };

    this.musicTimer = window.setInterval(() => {
      if (!this.isPlayingMusic || ctx.state !== 'running') return;
      while (this.nextNoteTime < ctx.currentTime + 0.2) {
        const bar = Math.floor(this.step / 8) % 4;
        const pos = this.step % 8;
        const root = roots[bar];
        if (pos % 2 === 0) {
          scheduleNote(root, this.nextNoteTime, 0.32, 'triangle', 0.16);
        }
        scheduleNote(root + arpeggio[pos], this.nextNoteTime, 0.16, 'triangle', 0.11);
        const mel = melody[this.step];
        if (mel !== null) {
          scheduleNote(mel, this.nextNoteTime, 0.2, 'square', 0.07);
        }
        this.nextNoteTime += stepDuration;
        this.step = (this.step + 1) % 32;
      }
    }, 35);
  }

  public stopMusic() {
    this.isPlayingMusic = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx && this.musicMaster) {
      try {
        this.musicMaster.gain.cancelScheduledValues(this.ctx.currentTime);
        this.musicMaster.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      } catch {
        // Ignore
      }
    }
  }
}

export const soundEngine = new SoundEngine();
