/**
 * Zero-dependency Web Audio API tactile synthesizer for Echo Step.
 * Produces crisp mechanical drafting clicks, gate latches, tape rewind sweeps, and win chimes.
 */
class EchoSynth {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.08,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playStep() {
    this.tone(420, 0.055, 'triangle', 0.07, 0, 290);
  }

  playWait() {
    this.tone(680, 0.04, 'sine', 0.045, 0, 640);
  }

  playBlocked() {
    this.tone(155, 0.09, 'sawtooth', 0.05, 0, 95);
  }

  playGateOpen() {
    this.tone(523.25, 0.1, 'triangle', 0.08, 0);
    this.tone(783.99, 0.14, 'triangle', 0.08, 0.06);
  }

  playRewind() {
    this.tone(260, 0.12, 'sawtooth', 0.055, 0, 740);
    this.tone(740, 0.14, 'triangle', 0.06, 0.11, 320);
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, 0.22, 'triangle', 0.085, idx * 0.075);
    });
  }
}

export const synth = new EchoSynth();
