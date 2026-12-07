class HolidayAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicPlaying = false;
  private intenseMode = false;
  private musicTimer: number | null = null;
  private step = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setIntense(intense: boolean) {
    this.intenseMode = intense;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    slideTo?: number,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playDing() {
    this.playTone(1046.5, 0.14, 'sine', 0.09);
    this.playTone(1567.98, 0.22, 'triangle', 0.07, undefined, 0.06);
  }

  public playCrunch() {
    this.playTone(210, 0.09, 'sawtooth', 0.07, 70);
    this.playTone(135, 0.12, 'square', 0.05, 45, 0.03);
  }

  public playHoHoHo() {
    // Festive low brass + sleigh bell chime cascade
    this.playTone(146.83, 0.16, 'triangle', 0.11, 130, 0);
    this.playTone(164.81, 0.16, 'triangle', 0.11, 145, 0.17);
    this.playTone(196.0, 0.26, 'triangle', 0.12, 174, 0.34);
    this.playTone(1318.5, 0.25, 'sine', 0.07, undefined, 0.05);
    this.playTone(1760.0, 0.3, 'sine', 0.07, undefined, 0.2);
  }

  public playBow() {
    this.playTone(540, 0.07, 'triangle', 0.04, 240);
  }

  public playBark() {
    this.playTone(260, 0.08, 'sawtooth', 0.06, 170);
    this.playTone(320, 0.09, 'sawtooth', 0.05, 190, 0.08);
  }

  public playSnap() {
    this.playTone(680, 0.06, 'square', 0.06, 110);
  }

  public playBellStun() {
    this.playTone(880, 0.35, 'sine', 0.07);
    this.playTone(1320, 0.35, 'sine', 0.05, undefined, 0.02);
  }

  public playLaser() {
    this.playTone(980, 0.38, 'sawtooth', 0.09, 180);
    this.playTone(660, 0.35, 'square', 0.05, 120, 0.05);
  }

  public playSlash() {
    this.playTone(720, 0.09, 'sawtooth', 0.06, 220);
  }

  public playGiftOpen() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.22, 'triangle', 0.08, undefined, i * 0.06);
    });
  }

  public playVictory() {
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((n, i) => {
      this.playTone(n, 0.28, 'triangle', 0.09, undefined, i * 0.1);
    });
  }

  public playDefeat() {
    const sad = [392, 349.23, 311.13, 261.63];
    sad.forEach((n, i) => {
      this.playTone(n, 0.28, 'sawtooth', 0.06, undefined, i * 0.14);
    });
  }

  public startMusic() {
    if (this.muted || this.musicPlaying) return;
    this.ensureContext();
    this.musicPlaying = true;
    // Festive winter scale (C major / Jingle-inspired gentle motif)
    const calmNotes = [659.25, 659.25, 659.25, 0, 659.25, 659.25, 659.25, 0, 659.25, 783.99, 523.25, 587.33, 659.25, 0, 0, 0];
    const epicNotes = [659.25, 783.99, 880, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 783.99, 1046.5, 987.77, 880, 783.99, 659.25, 587.33];
    const bassNotes = [130.81, 0, 196.0, 0, 146.83, 0, 196.0, 0, 164.81, 0, 130.81, 0, 174.61, 0, 196.0, 0];

    const tick = () => {
      if (!this.musicPlaying || this.muted) return;
      const idx = this.step % 16;
      const melody = this.intenseMode ? epicNotes : calmNotes;
      const note = melody[idx];
      if (note > 0) {
        this.playTone(note, this.intenseMode ? 0.18 : 0.28, this.intenseMode ? 'triangle' : 'sine', this.intenseMode ? 0.032 : 0.025);
      }
      if (this.intenseMode && bassNotes[idx] > 0) {
        this.playTone(bassNotes[idx], 0.2, 'triangle', 0.03);
      }
      this.step += 1;
      const interval = this.intenseMode ? 220 : 340;
      this.musicTimer = window.setTimeout(tick, interval);
    };

    tick();
  }

  public stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const audioEngine = new HolidayAudioEngine();
