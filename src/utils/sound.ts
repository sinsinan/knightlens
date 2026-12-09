type SoundType = 'move' | 'capture' | 'check' | 'castle' | 'gameEnd' | 'success' | 'error';

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    delay = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.65), now + duration);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public play(sound: SoundType): void {
    if (this.muted) return;
    switch (sound) {
      case 'move':
        this.tone(175, 0.065, 'triangle', 0.18);
        break;
      case 'capture':
        this.tone(240, 0.08, 'sawtooth', 0.14);
        this.tone(120, 0.07, 'triangle', 0.15, 0.015);
        break;
      case 'castle':
        this.tone(170, 0.06, 'triangle', 0.16);
        this.tone(210, 0.06, 'triangle', 0.16, 0.07);
        break;
      case 'check':
        this.tone(520, 0.11, 'sine', 0.16);
        this.tone(660, 0.12, 'triangle', 0.12, 0.04);
        break;
      case 'gameEnd':
        this.tone(392, 0.14, 'triangle', 0.15);
        this.tone(523.25, 0.18, 'triangle', 0.16, 0.1);
        this.tone(659.25, 0.25, 'triangle', 0.16, 0.2);
        break;
      case 'success':
        this.tone(523.25, 0.1, 'sine', 0.14);
        this.tone(659.25, 0.15, 'sine', 0.14, 0.08);
        break;
      case 'error':
        this.tone(190, 0.12, 'sawtooth', 0.12);
        break;
    }
  }
}

export const soundManager = new SoundManager();
